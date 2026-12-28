// Track changes: formatting edits while tracking is on. Bold, italic, alignment and block type
// changes are marked on the changed element (class ad-fmt-mark + JSON title) so a reviewer can
// accept (keep the format) or reject (restore the previous format). Self-contained: serves the
// project from its own in-process HTTP server and loads the unminified core and plugin sources.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || !detail ? '' : '  ' + String(detail).slice(0, 900)));
};

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml'
};
const send = (res, status, body, type) => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
};
const scripts = ['auroradocs.js', 'aurora-sanitize.js', 'aurora-format.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-search.js', 'aurora-wordcount.js', 'aurora-ui.js',
  'aurorabox.min.js', 'aurora-modals.js', 'aurora-commands.js', 'aurora-extras.js'];
const pageHtml = '<!doctype html><html lang="en"><head><meta charset="utf-8">'
  + '<title>Track formatting</title><link rel="stylesheet" href="/css/auroradocs.css"></head>'
  + '<body><div id="ed"></div>'
  + scripts.map((f) => '<script src="/js/' + f + '"></script>').join('')
  + '<script src="/plugins/track-changes/aurora-track-changes.js"></script>'
  + '<script>'
  + 'window.__sel = function (node, a, b) {'
  + '  var r = document.createRange(); r.setStart(node, a); r.setEnd(node, b === undefined ? a : b);'
  + '  var s = getSelection(); s.removeAllRanges(); s.addRange(r);'
  + '  window.ed._savedRange = r.cloneRange();'
  + '};'
  + 'window.ready = AuroraDocs.create("#ed", { id: "track-format", iconPath: "/icons/",'
  + '  langPath: "/lang/", initialContent: "<p>Hello world</p>", plugins: ["track-changes"],'
  + '  pluginOptions: { "track-changes": { enabled: true, author: "Ada" } } })'
  + '  .then(function (editor) { window.ed = editor; window.api = editor.getPlugin("track-changes"); return true; });'
  + '</script></body></html>';

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
  catch (e) { return send(res, 400, 'bad request', 'text/plain'); }
  if (pathname === '/__track-format.html') return send(res, 200, pageHtml, MIME['.html']);
  const file = path.join(ROOT, pathname);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    return send(res, 404, 'not found', 'text/plain');
  }
  return send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] || 'application/octet-stream');
});

let browser = null;
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox']
  });
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + '/__track-format.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  // ---------- Bold: added, metadata, persistence, reject, accept ----------
  const boldAdd = await p.evaluate(() => {
    const ed = window.ed, api = window.api;
    api.setEnabled(true);
    ed.setHTML('<p>Hello world</p>');
    window.__sel(ed.editable.querySelector('p').firstChild, 0, 5);
    ed.toggleInline('bold');
    const live = ed.editable.innerHTML;
    const saved = ed.getHTML();
    const tpl = document.createElement('template'); tpl.innerHTML = saved;
    const strong = tpl.content.querySelector('strong');
    let meta = null;
    try { meta = strong ? JSON.parse(strong.getAttribute('title')) : null; } catch (e) { meta = null; }
    const changes = api.changes();
    const authors = api.authors();
    const ada = api.changes('Ada').length;
    const nobody = api.changes('Nobody').length;
    // A sanitised save and reload keeps the mark and its author.
    ed.setHTML(saved);
    const reloaded = { count: api.changes().length, authors: api.authors(), text: ed.getText() };
    return { live, saved, hasStrong: !!strong, cls: strong ? strong.className : '', meta,
      changes: changes.length, authors, ada, nobody, reloaded };
  });
  check('bold adds a strong wrapper marked as a tracked format change',
    boldAdd.hasStrong && /\bad-fmt-mark\b/.test(boldAdd.cls)
      && boldAdd.meta && boldAdd.meta.t === 'fmt' && boldAdd.meta.author === 'Ada'
      && boldAdd.meta.changes.length === 1
      && boldAdd.meta.changes[0].kind === 'inline' && boldAdd.meta.changes[0].format === 'bold'
      && boldAdd.meta.changes[0].action === 'added',
    JSON.stringify(boldAdd));
  check('the saved HTML keeps the format mark and its title metadata',
    /<strong[^>]*class="[^"]*ad-fmt-mark/.test(boldAdd.saved)
      && /<strong[^>]*title="[^"]*&quot;bold&quot;/.test(boldAdd.saved),
    boldAdd.saved);
  check('changes(), changes(author) and authors() include formatting marks',
    boldAdd.changes === 1 && boldAdd.authors.length === 1
      && boldAdd.authors[0].author === 'Ada' && boldAdd.authors[0].count === 1
      && boldAdd.ada === 1 && boldAdd.nobody === 0,
    JSON.stringify({ changes: boldAdd.changes, authors: boldAdd.authors, ada: boldAdd.ada }));
  check('author metadata survives a sanitised save and reload',
    boldAdd.reloaded.count === 1 && boldAdd.reloaded.authors.length === 1
      && boldAdd.reloaded.authors[0].author === 'Ada' && boldAdd.reloaded.text === 'Hello world',
    JSON.stringify(boldAdd.reloaded));

  const boldOutcomes = await p.evaluate(() => {
    const ed = window.ed, api = window.api;
    api.setEnabled(true);
    ed.setHTML('<p>Hello world</p>');
    window.__sel(ed.editable.querySelector('p').firstChild, 0, 5);
    ed.toggleInline('bold');
    api.reject(ed.editable.querySelector('strong.ad-fmt-mark'));
    const rejected = { html: ed.editable.innerHTML, changes: api.changes().length };

    ed.setHTML('<p>Hello world</p>');
    window.__sel(ed.editable.querySelector('p').firstChild, 0, 5);
    ed.toggleInline('bold');
    api.accept(ed.editable.querySelector('strong.ad-fmt-mark'));
    const accepted = {
      html: ed.editable.innerHTML,
      changes: api.changes().length,
      classLeft: !!ed.editable.querySelector('strong[class]'),
      titleLeft: !!ed.editable.querySelector('strong[title]')
    };
    return { rejected, accepted };
  });
  check('rejecting a bold addition removes the bold formatting and the mark',
    boldOutcomes.rejected.changes === 0
      && !/<strong|<em/.test(boldOutcomes.rejected.html)
      && /Hello world/.test(boldOutcomes.rejected.html),
    JSON.stringify(boldOutcomes.rejected));
  check('accepting a bold addition keeps the bold formatting and clears the mark',
    boldOutcomes.accepted.changes === 0
      && /<strong>Hello<\/strong> world/.test(boldOutcomes.accepted.html)
      && !boldOutcomes.accepted.classLeft && !boldOutcomes.accepted.titleLeft,
    JSON.stringify(boldOutcomes.accepted));

  // ---------- Italic: added and removed ----------
  const italic = await p.evaluate(() => {
    const ed = window.ed, api = window.api;
    api.setEnabled(true);
    ed.setHTML('<p>Hello world</p>');
    window.__sel(ed.editable.querySelector('p').firstChild, 0, 5);
    ed.toggleInline('italic');
    const em = ed.editable.querySelector('em.ad-fmt-mark');
    let meta = null;
    try { meta = em ? JSON.parse(em.getAttribute('title')) : null; } catch (e) { meta = null; }
    const added = { hasEm: !!em, meta, saved: ed.getHTML() };
    api.reject(em);
    const afterReject = ed.editable.innerHTML;

    // Removing italic from text that was italic before tracking started.
    ed.setHTML('<p><em>Hello</em> world</p>');
    const text = ed.editable.querySelector('em').firstChild;
    window.__sel(text, 0, 5);
    ed.toggleInline('italic');
    const span = ed.editable.querySelector('span.ad-fmt-mark');
    let removedMeta = null;
    try { removedMeta = span ? JSON.parse(span.getAttribute('title')) : null; } catch (e) { removedMeta = null; }
    const removed = { hasEm: !!ed.editable.querySelector('em'), hasSpan: !!span, removedMeta,
      saved: ed.getHTML(), text: ed.getText() };

    // Reject puts the em back; a fresh removal accepted leaves plain text.
    api.reject(span);
    const rejectHtml = ed.editable.innerHTML;
    ed.setHTML(removed.saved);
    api.accept(ed.editable.querySelector('span.ad-fmt-mark'));
    const acceptHtml = ed.editable.innerHTML;
    return { added, afterReject, removed, rejectHtml, acceptHtml };
  });
  check('italic adds an em wrapper marked as a tracked format change',
    italic.added.hasEm && italic.added.meta && italic.added.meta.changes[0].format === 'italic'
      && italic.added.meta.changes[0].action === 'added'
      && /<em[^>]*ad-fmt-mark/.test(italic.added.saved),
    JSON.stringify(italic.added));
  check('rejecting an italic addition removes the em and keeps the text',
    !/<\/?em/.test(italic.afterReject) && /Hello world/.test(italic.afterReject), italic.afterReject);
  check('removing italic wraps the text in a removed-format marker instead of leaving no record',
    !italic.removed.hasEm && italic.removed.hasSpan && italic.removed.removedMeta
      && italic.removed.removedMeta.changes[0].action === 'removed'
      && italic.removed.removedMeta.changes[0].format === 'italic'
      && italic.removed.removedMeta.changes[0].tag === 'em'
      && /<span[^>]*ad-fmt-mark/.test(italic.removed.saved) && italic.removed.text === 'Hello world',
    JSON.stringify(italic.removed));
  check('accept and reject of a removed italic format do the right thing',
    /<em>Hello<\/em> world/.test(italic.rejectHtml) && !/ad-fmt-mark/.test(italic.rejectHtml)
      && !/<\/?em/.test(italic.acceptHtml) && /Hello world/.test(italic.acceptHtml)
      && !/ad-fmt-mark/.test(italic.acceptHtml),
    JSON.stringify({ rejectHtml: italic.rejectHtml, acceptHtml: italic.acceptHtml }));

  // ---------- Alignment ----------
  const align = await p.evaluate(() => {
    const ed = window.ed, api = window.api;
    api.setEnabled(true);
    ed.setHTML('<p>Hello</p>');
    const p = ed.editable.querySelector('p');
    window.__sel(p.firstChild, 0, 0);
    ed.setAlign('center');
    const block = ed.editable.querySelector('p');
    let meta = null;
    try { meta = JSON.parse(block.getAttribute('title')); } catch (e) { meta = null; }
    const added = { align: block.style.textAlign, cls: block.className, meta, saved: ed.getHTML() };
    api.reject(block);
    const rejected = {
      align: ed.editable.querySelector('p').style.textAlign,
      cls: ed.editable.querySelector('p').className,
      title: ed.editable.querySelector('p').getAttribute('title'),
      html: ed.editable.innerHTML
    };

    ed.setHTML('<p>Hello</p>');
    window.__sel(ed.editable.querySelector('p').firstChild, 0, 0);
    ed.setAlign('center');
    api.accept(ed.editable.querySelector('p'));
    const accepted = { align: ed.editable.querySelector('p').style.textAlign,
      cls: ed.editable.querySelector('p').className, changes: api.changes().length };

    ed.setHTML('<p style="text-align:right">Hi</p>');
    window.__sel(ed.editable.querySelector('p').firstChild, 0, 0);
    ed.setAlign('center');
    const prev = ed.editable.querySelector('p');
    let prevMeta = null;
    try { prevMeta = JSON.parse(prev.getAttribute('title')); } catch (e) { prevMeta = null; }
    api.reject(prev);
    const restored = { align: ed.editable.querySelector('p').style.textAlign,
      html: ed.editable.innerHTML, changes: api.changes().length };
    return { added, rejected, accepted, prevMeta, restored };
  });
  check('alignment change marks the block with previous and new alignment',
    align.added.align === 'center' && /\bad-fmt-mark\b/.test(align.added.cls)
      && align.added.meta && align.added.meta.changes[0].kind === 'align'
      && align.added.meta.changes[0].from === '' && align.added.meta.changes[0].to === 'center'
      && /text-align:\s*center/.test(align.added.saved) && /ad-fmt-mark/.test(align.added.saved),
    JSON.stringify(align.added));
  check('rejecting alignment restores the previous alignment and clears the mark',
    align.rejected.align === '' && !/text-align/.test(align.rejected.html)
      && !/ad-fmt-mark/.test(align.rejected.html) && !align.rejected.cls && !align.rejected.title,
    JSON.stringify(align.rejected));
  check('accepting alignment keeps it and removes the mark',
    align.accepted.align === 'center' && /ad-fmt-mark/.test(align.accepted.cls) === false
      && align.accepted.changes === 0,
    JSON.stringify(align.accepted));
  check('rejecting an alignment change restores a previous right alignment',
    align.prevMeta && align.prevMeta.changes[0].from === 'right'
      && align.restored.align === 'right' && align.restored.changes === 0
      && !/ad-fmt-mark/.test(align.restored.html),
    JSON.stringify({ prevMeta: align.prevMeta, restored: align.restored }));

  // ---------- Block type and blockquote ----------
  const block = await p.evaluate(() => {
    const ed = window.ed, api = window.api;
    api.setEnabled(true);
    ed.setHTML('<p>Hello</p>');
    window.__sel(ed.editable.querySelector('p').firstChild, 0, 0);
    ed.setBlockType('h2');
    const h2 = ed.editable.querySelector('h2');
    let meta = null;
    try { meta = h2 ? JSON.parse(h2.getAttribute('title')) : null; } catch (e) { meta = null; }
    const added = { tag: h2 ? h2.nodeName : '', cls: h2 ? h2.className : '', meta, saved: ed.getHTML() };
    api.reject(h2);
    const rejected = { tag: ed.editable.firstElementChild ? ed.editable.firstElementChild.nodeName : '',
      html: ed.editable.innerHTML, changes: api.changes().length };

    ed.setHTML('<p>Hello</p>');
    window.__sel(ed.editable.querySelector('p').firstChild, 0, 0);
    ed.setBlockType('h2');
    api.accept(ed.editable.querySelector('h2'));
    const accepted = { tag: ed.editable.firstElementChild.nodeName,
      cls: ed.editable.firstElementChild.className, changes: api.changes().length };

    ed.setHTML('<p>Hello</p>');
    window.__sel(ed.editable.querySelector('p').firstChild, 0, 0);
    ed.setBlockType('blockquote');
    const p = ed.editable.querySelector('p');
    let quoteMeta = null;
    try { quoteMeta = p ? JSON.parse(p.getAttribute('title')) : null; } catch (e) { quoteMeta = null; }
    const quoted = { hasQuote: !!ed.editable.querySelector('blockquote'), cls: p ? p.className : '',
      meta: quoteMeta, saved: ed.getHTML() };
    api.reject(p);
    const unquoted = { hasQuote: !!ed.editable.querySelector('blockquote'),
      html: ed.editable.innerHTML, changes: api.changes().length };
    ed.setHTML(quoted.saved);
    api.accept(ed.editable.querySelector('p'));
    const quoteAccepted = { hasQuote: !!ed.editable.querySelector('blockquote'),
      cls: ed.editable.querySelector('p').className, changes: api.changes().length };
    return { added, rejected, accepted, quoted, unquoted, quoteAccepted };
  });
  check('block type change marks the new heading with the previous tag',
    block.added.tag === 'H2' && /\bad-fmt-mark\b/.test(block.added.cls)
      && block.added.meta && block.added.meta.changes[0].kind === 'block'
      && block.added.meta.changes[0].fromTag === 'p' && block.added.meta.changes[0].toTag === 'h2'
      && /<h2[^>]*ad-fmt-mark/.test(block.added.saved),
    JSON.stringify(block.added));
  check('rejecting a block type change converts the heading back to a paragraph',
    block.rejected.tag === 'P' && block.rejected.changes === 0
      && !/ad-fmt-mark|<h2/.test(block.rejected.html) && /Hello/.test(block.rejected.html),
    JSON.stringify(block.rejected));
  check('accepting a block type change keeps the heading and clears the mark',
    block.accepted.tag === 'H2' && !/ad-fmt-mark/.test(block.accepted.cls)
      && block.accepted.changes === 0,
    JSON.stringify(block.accepted));
  check('a blockquote change records the quote state and reject restores the plain block',
    block.quoted.hasQuote && block.quoted.meta
      && block.quoted.meta.changes[0].fromQuote === false && block.quoted.meta.changes[0].toQuote === true
      && !block.unquoted.hasQuote && block.unquoted.changes === 0
      && !/ad-fmt-mark/.test(block.unquoted.html),
    JSON.stringify({ quoted: block.quoted, unquoted: block.unquoted }));
  check('accepting a blockquote change keeps the quote and clears the mark',
    block.quoteAccepted.hasQuote && !/ad-fmt-mark/.test(block.quoteAccepted.cls)
      && block.quoteAccepted.changes === 0,
    JSON.stringify(block.quoteAccepted));

  // ---------- acceptAll / rejectAll across two format changes ----------
  const all = await p.evaluate(() => {
    const ed = window.ed, api = window.api;
    api.setEnabled(true);
    const setup = () => {
      ed.setHTML('<p>Hello world</p>');
      window.__sel(ed.editable.querySelector('p').firstChild, 0, 5);
      ed.toggleInline('bold');
      window.__sel(ed.editable.querySelector('p').firstChild, 0, 0);
      ed.setAlign('center');
    };
    setup();
    const count = api.changes().length;
    api.rejectAll();
    const rejected = { html: ed.editable.innerHTML, changes: api.changes().length, text: ed.getText() };
    setup();
    api.acceptAll();
    const accepted = { html: ed.editable.innerHTML, changes: api.changes().length, text: ed.getText() };
    return { count, rejected, accepted };
  });
  check('acceptAll and rejectAll handle formatting marks together',
    all.count === 2
      && all.rejected.changes === 0 && !/strong|text-align|ad-fmt-mark/.test(all.rejected.html)
      && /Hello world/.test(all.rejected.text)
      && all.accepted.changes === 0 && /<strong>Hello<\/strong>/.test(all.accepted.html)
      && /text-align:\s*center/.test(all.accepted.html) && !/ad-fmt-mark/.test(all.accepted.html),
    JSON.stringify(all));

  // ---------- One undo step for a tracked format change ----------
  const undo = await p.evaluate(() => {
    const ed = window.ed, api = window.api;
    api.setEnabled(true);
    ed.setHTML('<p>Hello world</p>');
    window.__sel(ed.editable.querySelector('p').firstChild, 0, 5);
    ed.toggleInline('bold');
    const before = ed.editable.innerHTML;
    ed.undo();
    const afterUndo = { html: ed.editable.innerHTML, changes: api.changes().length };
    ed.redo();
    const afterRedo = { html: ed.editable.innerHTML, changes: api.changes().length };
    return { before, afterUndo, afterRedo };
  });
  check('undo reverts a formatting change and redo brings the mark back',
    /<strong[^>]*ad-fmt-mark/.test(undo.before)
      && !/strong|ad-fmt-mark/.test(undo.afterUndo.html) && undo.afterUndo.changes === 0
      && /<strong[^>]*ad-fmt-mark/.test(undo.afterRedo.html) && undo.afterRedo.changes === 1,
    JSON.stringify(undo));

  // ---------- Tracking off: no marks; tracking on: typing still tracked ----------
  const off = await p.evaluate(() => {
    const ed = window.ed, api = window.api;
    api.setEnabled(false);
    ed.setHTML('<p>Hello</p>');
    window.__sel(ed.editable.querySelector('p').firstChild, 0, 5);
    ed.toggleInline('bold');
    ed.setAlign('center');
    const html = ed.editable.innerHTML;
    const changes = api.changes().length;
    api.setEnabled(true);
    ed.setHTML('<p>Hi</p>');
    ed.editable.focus();
    window.__sel(ed.editable.querySelector('p').firstChild, 2, 2);
    return { html, changes };
  });
  check('with tracking off formatting is left unmarked and adds no change',
    /<strong[^>]*>Hello<\/strong>/.test(off.html) && /text-align:\s*center/.test(off.html)
      && !/ad-fmt-mark/.test(off.html) && off.changes === 0,
    JSON.stringify(off));

  await p.keyboard.type('!!');
  await p.waitForTimeout(150);
  const typed = await p.evaluate(() => ({
    html: window.ed.editable.innerHTML,
    text: window.ed.getText(),
    changes: window.api.changes().length,
    marked: window.api.changes().some((el) => el.nodeName === 'INS')
  }));
  check('typed text is still recorded as an ins while formatting tracking is on',
    typed.text === 'Hi!!' && /<ins[^>]*>.*!!/.test(typed.html) && typed.marked && !/ad-fmt-mark/.test(typed.html),
    JSON.stringify(typed));

  check('no page errors', errs.length === 0, errs.join('; '));
} catch (err) {
  check('the track format test completes without throwing', false, err && err.stack ? err.stack : String(err));
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
console.log(ok + '/' + total + ' track format checks pass');
process.exit(ok === total ? 0 : 1);
