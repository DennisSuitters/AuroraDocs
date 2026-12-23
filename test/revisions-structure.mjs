// Focused checks for the revision structure/formatting diff and the safe side-by-side view.
// Runs against the real core and revisions plugin in Chromium, on a small in-process server.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || !detail ? '' : '  ' + String(detail).slice(0, 1800)));
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

const PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Revision structure</title>'
  + '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>'
  + '<div id="host"></div><div id="evil"></div>'
  + '<script src="/dist/auroradocs.js"></script>'
  + '<script src="/plugins/revisions/aurora-revisions.js"></script>'
  + '</body></html>';

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); } catch {
    res.writeHead(400, { 'content-type': 'text/plain' }); res.end('bad request'); return;
  }
  if (pathname === '/__revisions-structure.html') {
    res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
    res.end(PAGE);
    return;
  }
  const file = path.join(ROOT, pathname);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found'); return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(fs.readFileSync(file));
});

let browser = null;
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/__revisions-structure.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.diffHTML, null, { timeout: 10000 });

  const created = await page.evaluate(async () => {
    const ed = await AuroraDocs.create(document.getElementById('host'), {
      id: 'revisions-structure-test',
      iconPath: '/icons/',
      langPath: '/lang/',
      plugins: ['revisions'],
      initialContent: '<p>Hello world</p>'
    });
    window.__ed = ed;
    await ed.getPlugin('revisions').ready;
    return { hasDiff: !!AuroraDocs.diffHTML, hasPlugin: !!ed.getPlugin('revisions') };
  });
  check('the editor, diff module and revisions plugin load', created.hasDiff && created.hasPlugin, JSON.stringify(created));

  // 1. Formatting-only change: the text diff is unchanged, but structure.formatting names strong.
  const formatting = await page.evaluate(async () => {
    const ed = window.__ed;
    const rev = ed.getPlugin('revisions');
    const snap = rev.snapshot('plain');
    ed.setHTML('<p>Hello <strong>world</strong></p>');
    const result = await rev.compare(snap.id, 'current');
    const panel = document.querySelector('.aurora-rev-diff');
    const cols = panel ? Array.from(panel.querySelectorAll('.aurora-rev-side-col')) : [];
    const bodies = cols.map((col) => {
      const body = col.querySelector('.aurora-rev-side-body');
      return body ? body.innerHTML : '';
    });
    return {
      added: result.added,
      removed: result.removed,
      types: result.segments.map((s) => s.type),
      structure: result.structure,
      columns: cols.length,
      bodies: bodies,
      titles: panel ? Array.from(panel.querySelectorAll('.aurora-rev-side-title')).map((n) => n.textContent) : [],
      summary: panel && panel.querySelector('.aurora-rev-struct') ? panel.querySelector('.aurora-rev-struct').textContent : ''
    };
  });
  check('formatting-only compare keeps the word diff unchanged',
    formatting.added === 0 && formatting.removed === 0 && formatting.types.length > 0
      && formatting.types.every((t) => t === 'same'), JSON.stringify(formatting));
  const strongChange = formatting.structure && formatting.structure.formatting
    ? formatting.structure.formatting.find((c) => c.tag === 'strong') : null;
  check('formatting-only compare names the changed strong tag',
    !!strongChange && strongChange.before === 0 && strongChange.after === 1,
    JSON.stringify(formatting.structure));
  check('the structure summary is shown in the panel',
    /strong\s+0\u21921/.test(formatting.summary || ''), formatting.summary);
  check('the panel has two labelled side-by-side columns',
    formatting.columns === 2 && formatting.titles[0] === 'Before' && formatting.titles[1] === 'After',
    JSON.stringify(formatting.titles));
  check('the before column renders the old plain text and the after column renders strong',
    !!formatting.bodies[0] && formatting.bodies[0].indexOf('Hello world') >= 0
      && formatting.bodies[0].indexOf('<strong>') < 0
      && formatting.bodies[1].indexOf('<strong>world</strong>') >= 0,
    JSON.stringify(formatting.bodies));

  // 2. Block structure and text changes keep the existing word diff and list changed blocks.
  const structural = await page.evaluate(async () => {
    const ed = window.__ed;
    const rev = ed.getPlugin('revisions');
    const snap = rev.snapshot('bold');
    ed.setHTML('<h2>Hello there</h2><p>More words</p><p>Extra words</p>');
    const result = await rev.compare(snap.id, 'current');
    const panel = document.querySelector('.aurora-rev-diff');
    const cols = panel ? Array.from(panel.querySelectorAll('.aurora-rev-side-body')) : [];
    return {
      added: result.added,
      removed: result.removed,
      blocks: result.structure ? result.structure.blocks : null,
      formatting: result.structure ? result.structure.formatting : null,
      panel: !!panel,
      ins: panel ? panel.querySelectorAll('.aurora-rev-diff-body ins').length : 0,
      del: panel ? panel.querySelectorAll('.aurora-rev-diff-body del').length : 0,
      before: cols[0] ? cols[0].innerHTML : '',
      after: cols[1] ? cols[1].innerHTML : ''
    };
  });
  const blockTags = (structural.blocks || []).map((c) => c.tag);
  check('block changes list the changed headings and paragraphs',
    blockTags.indexOf('h2') >= 0 && blockTags.indexOf('p') >= 0, JSON.stringify(structural.blocks));
  const pChange = (structural.blocks || []).find((c) => c.tag === 'p');
  check('the paragraph count records the before and after values',
    !!pChange && pChange.before === 1 && pChange.after === 2, JSON.stringify(pChange));
  check('the word diff still reports added words and marks ins in the body',
    structural.added > 0 && structural.ins >= 1, JSON.stringify(structural));
  check('the side-by-side columns show the old paragraph and the new heading',
    structural.before.indexOf('<p>') >= 0 && structural.after.indexOf('<h2>Hello there</h2>') >= 0,
    JSON.stringify({ before: structural.before, after: structural.after }));

  // 3. Hostile revision HTML is sanitised before the preview is built, and controls cannot act.
  const evilHTML = '<p>Old <a href="javascript:window.__pwn=3">link</a></p>'
    + '<script>window.__pwn=1</script><p onclick="window.__pwn=2">Click</p>'
    + '<form action="/x"><button type="submit">Go</button></form>';
  const hostile = await page.evaluate(async (html) => {
    const ed = await AuroraDocs.create(document.getElementById('evil'), {
      id: 'revisions-evil-test',
      iconPath: '/icons/',
      langPath: '/lang/',
      plugins: ['revisions'],
      initialContent: '<p>Current</p>',
      pluginOptions: {
        revisions: {
          docId: 'evil',
          storage: {
            load: function () {
              return [{ id: 1, label: 'old', at: Date.now(), html: html }];
            },
            save: function () { /* test keeps the list in memory */ }
          }
        }
      }
    });
    const rev = ed.getPlugin('revisions');
    await rev.ready;
    await rev.compare(1, 'current');
    const panel = document.querySelectorAll('.aurora-rev-diff');
    const box = panel[panel.length - 1];
    const cols = box ? Array.from(box.querySelectorAll('.aurora-rev-side-body')) : [];
    const oldCol = cols[0] || null;
    const markup = oldCol ? oldCol.innerHTML : '';
    const link = oldCol ? oldCol.querySelector('a') : null;
    const button = oldCol ? oldCol.querySelector('button') : null;
    if (link) link.click();
    if (button) button.click();
    return {
      hasPanel: !!box,
      columns: cols.length,
      html: markup,
      ran: window.__pwn,
      hasScript: /<script/i.test(markup),
      hasHandler: /\son[a-z]+\s*=/i.test(markup),
      hasJsUrl: /javascript:/i.test(markup),
      hasForm: /<form/i.test(html),
      linkTabindex: link ? link.getAttribute('tabindex') : null,
      buttonDisabled: button ? button.disabled : null
    };
  }, evilHTML);
  check('a hostile revision is sanitised in the side-by-side preview',
    hostile.hasPanel && hostile.columns === 2 && !hostile.hasScript && !hostile.hasHandler && !hostile.hasJsUrl,
    JSON.stringify(hostile));
  check('preview markup does not run scripts or inline handlers',
    hostile.ran === undefined, 'ran=' + hostile.ran);
  check('preview controls are inert and cannot submit or navigate',
    hostile.hasForm && hostile.linkTabindex === '-1' && hostile.buttonDisabled === true,
    JSON.stringify(hostile));

  check('no page errors', errors.length === 0, errors.join(' | '));
} catch (err) {
  check('the revision structure test completes without throwing', false, err && err.stack ? err.stack : String(err));
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

console.log(ok + '/' + total + ' revision structure checks pass');
process.exit(ok === total ? 0 : 1);
