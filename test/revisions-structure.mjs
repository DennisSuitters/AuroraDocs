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
    ed.setHTML('<p>Hello <strong>brave</strong> world</p>');
    const snap = rev.snapshot('bold');
    ed.setHTML('<h2>Hello new world</h2><p>More words</p><p>Extra words</p>');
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
      after: cols[1] ? cols[1].innerHTML : '',
      beforeText: cols[0] ? cols[0].textContent : '',
      afterText: cols[1] ? cols[1].textContent : '',
      sideDel: cols[0] ? cols[0].querySelectorAll('del').length : 0,
      sideIns: cols[1] ? cols[1].querySelectorAll('ins').length : 0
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
    structural.before.indexOf('<p>') >= 0 && structural.beforeText.indexOf('Hello brave world') >= 0
      && structural.afterText.indexOf('Hello new world') >= 0
      && structural.after.indexOf('<h2>') >= 0,
    JSON.stringify({ before: structural.before, after: structural.after, beforeText: structural.beforeText, afterText: structural.afterText }));
  check('the side-by-side columns mark deleted and added words',
    structural.sideDel >= 1 && structural.sideIns >= 1
      && structural.before.indexOf('<del') >= 0 && structural.after.indexOf('<ins') >= 0,
    JSON.stringify({ sideDel: structural.sideDel, sideIns: structural.sideIns }));

  // 2b. Attribute-only changes are listed even when the text and tags are the same.
  const attributes = await page.evaluate(async () => {
    const ed = window.__ed;
    const rev = ed.getPlugin('revisions');
    ed.setHTML('<p><img src="/favicon.svg" alt="Old alt"></p><p><a href="https://old.example/">Old link</a></p>');
    const snap = rev.snapshot('attrs');
    ed.setHTML('<p><img src="/favicon.svg" alt="New alt"></p><p><a href="https://new.example/">Old link</a></p>');
    const result = await rev.compare(snap.id, 'current');
    const panel = document.querySelector('.aurora-rev-diff');
    return {
      attributes: result.structure ? result.structure.attributes : null,
      added: result.added,
      removed: result.removed,
      summary: panel && panel.querySelector('.aurora-rev-struct') ? panel.querySelector('.aurora-rev-struct').textContent : ''
    };
  });
  const imgAlt = (attributes.attributes || []).find((a) => a.tag === 'img' && a.attribute === 'alt');
  const linkHref = (attributes.attributes || []).find((a) => a.tag === 'a' && a.attribute === 'href');
  check('attribute-only compare lists the changed image alt text',
    attributes.added === 0 && attributes.removed === 0 && !!imgAlt
      && imgAlt.before === 'Old alt' && imgAlt.after === 'New alt',
    JSON.stringify(attributes));
  check('attribute-only compare lists the changed link address',
    !!linkHref && linkHref.before === 'https://old.example/' && linkHref.after === 'https://new.example/',
    JSON.stringify(attributes));
  check('the structure summary shows the attribute changes',
    /img alt Old alt\u2192New alt/.test(attributes.summary || '')
      && /a href https:\/\/old\.example\/\u2192https:\/\/new\.example\//.test(attributes.summary || ''),
    attributes.summary);

  // 2c. An insertion before existing elements and a deletion do not shift attribute pairing.
  const aligned = await page.evaluate(async () => {
    const ed = window.__ed;
    const rev = ed.getPlugin('revisions');
    ed.setHTML('<p><img src="/favicon.svg" alt="Old alt"><a href="https://keep.example/">Keep</a><a href="https://gone.example/">Gone</a></p>');
    const snap = rev.snapshot('aligned');
    ed.setHTML('<p><img src="/inserted.svg" alt="Inserted"><img src="/favicon.svg" alt="Old alt"><a href="https://keep.example/">Keep</a></p>');
    const result = await rev.compare(snap.id, 'current');
    const panel = document.querySelector('.aurora-rev-diff');
    return {
      attributes: result.structure ? result.structure.attributes : null,
      summary: panel && panel.querySelector('.aurora-rev-struct') ? panel.querySelector('.aurora-rev-struct').textContent : ''
    };
  });
  const alignedAttrs = aligned.attributes || [];
  const insertedSrc = alignedAttrs.find((a) => a.tag === 'img' && a.attribute === 'src' && a.after === '/inserted.svg');
  const insertedAlt = alignedAttrs.find((a) => a.tag === 'img' && a.attribute === 'alt' && a.after === 'Inserted');
  const deletedHref = alignedAttrs.find((a) => a.tag === 'a' && a.attribute === 'href' && a.before === 'https://gone.example/');
  check('an inserted element before existing images and links reports added attributes with null before',
    !!insertedSrc && insertedSrc.before === null
      && !!insertedAlt && insertedAlt.before === null
      && !alignedAttrs.some((a) => a.tag === 'img' && a.before === '/favicon.svg' && a.after === '/inserted.svg')
      && !alignedAttrs.some((a) => a.tag === 'img' && a.attribute === 'alt' && a.before === 'Old alt' && a.after === 'Inserted')
      && !alignedAttrs.some((a) => a.tag === 'a' && a.before === 'https://keep.example/' && a.after !== 'https://keep.example/'),
    JSON.stringify(aligned));
  check('a deleted element reports removed attributes with null after',
    !!deletedHref && deletedHref.after === null
      && !alignedAttrs.some((a) => a.tag === 'a' && a.before === 'https://keep.example/' && a.after === 'https://gone.example/'),
    JSON.stringify(aligned));
  check('the structure summary labels added and removed attributes',
    aligned.summary.includes('img src Added /inserted.svg')
      && aligned.summary.includes('img alt Added Inserted')
      && aligned.summary.includes('a href Removed https://gone.example/'),
    aligned.summary);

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

  // 3b. Compare panel and diff highlights follow the light, dark and high-contrast themes.
  const themeColors = await page.evaluate(async () => {
    const ed = window.__ed;
    const rev = ed.getPlugin('revisions');
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const rgb = (value) => {
      const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(value || '');
      return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null;
    };
    const lum = (c) => {
      const channel = (v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
      return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
    };
    const contrast = (fg, bg) => {
      const a = rgb(fg), b = rgb(bg);
      if (!a || !b) return 0;
      const la = lum(a), lb = lum(b);
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    };
    const out = {};
    for (const theme of ['light', 'dark', 'hc']) {
      ed.setTheme(theme);
      await wait(40);
      ed.setHTML('<p>Hello old world</p>');
      const snap = rev.snapshot('theme-' + theme);
      ed.setHTML('<p>Hello new world</p>');
      await rev.compare(snap.id, 'current');
      const panel = ed.root.querySelector('.aurora-rev-diff');
      const col = panel && panel.querySelector('.aurora-rev-side-col');
      const sideIns = panel && panel.querySelector('.aurora-rev-side-body ins');
      const sideDel = panel && panel.querySelector('.aurora-rev-side-body del');
      const bodyIns = panel && panel.querySelector('.aurora-rev-diff-body ins');
      const bodyDel = panel && panel.querySelector('.aurora-rev-diff-body del');
      const rootStyle = getComputedStyle(ed.root);
      const colStyle = col ? getComputedStyle(col) : null;
      const pick = (el) => {
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { bg: cs.backgroundColor, fg: cs.color };
      };
      const sideInsStyle = pick(sideIns), sideDelStyle = pick(sideDel);
      const bodyInsStyle = pick(bodyIns), bodyDelStyle = pick(bodyDel);
      out[theme] = {
        rootClass: ed.root.className,
        rootBg: rootStyle.backgroundColor, rootBorder: rootStyle.borderTopColor,
        colBg: colStyle && colStyle.backgroundColor, colFg: colStyle && colStyle.color,
        colBorder: colStyle && colStyle.borderTopColor,
        colContrast: colStyle ? contrast(colStyle.color, colStyle.backgroundColor) : 0,
        sideIns: sideInsStyle, sideDel: sideDelStyle,
        sideInsContrast: sideInsStyle ? contrast(sideInsStyle.fg, sideInsStyle.bg) : 0,
        sideDelContrast: sideDelStyle ? contrast(sideDelStyle.fg, sideDelStyle.bg) : 0,
        bodyIns: bodyInsStyle, bodyDel: bodyDelStyle,
        bodyInsContrast: bodyInsStyle ? contrast(bodyInsStyle.fg, bodyInsStyle.bg) : 0,
        bodyDelContrast: bodyDelStyle ? contrast(bodyDelStyle.fg, bodyDelStyle.bg) : 0
      };
    }
    ed.setTheme('light');
    return out;
  });
  const themeNames = ['light', 'dark', 'hc'];
  check('the compare panel and diff highlights use theme colours with readable contrast',
    themeNames.every((name) => {
      const t = themeColors[name];
      return t && t.colBg === t.rootBg && t.colBorder === t.rootBorder
        && t.colContrast >= 4.5 && t.sideInsContrast >= 4.5 && t.sideDelContrast >= 4.5
        && t.bodyInsContrast >= 4.5 && t.bodyDelContrast >= 4.5
        && t.sideIns && t.sideDel && t.bodyIns && t.bodyDel;
    }),
    JSON.stringify(themeColors));
  check('the compare panel changes colours in dark and high-contrast themes',
    themeColors.dark.colBg !== themeColors.light.colBg
      && themeColors.dark.colFg !== themeColors.light.colFg
      && /aurora-theme-hc/.test(themeColors.hc.rootClass || '')
      && themeColors.hc.colBg !== themeColors.dark.colBg
      && themeColors.hc.sideIns.bg !== themeColors.light.sideIns.bg
      && themeColors.hc.sideIns.fg !== themeColors.dark.sideIns.fg,
    JSON.stringify({ light: themeColors.light, dark: themeColors.dark, hc: themeColors.hc }));

  // 4. Two editors own separate compare panels; Escape and Close keep the right focus.
  const multi = await page.evaluate(async () => {
    Array.from(document.querySelectorAll('.aurora-rev-diff')).forEach(function (p) { p.parentNode.removeChild(p); });
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const edA = window.__ed;
    const revA = edA.getPlugin('revisions');
    edA.setHTML('<p>Alpha old</p>');
    const snapA = revA.snapshot('multi-a');
    edA.setHTML('<p>Alpha new</p>');
    const triggerA = edA.root.querySelector('[data-cmd="revisions"]');
    await revA.compare(snapA.id, 'current', triggerA);
    const panelA = edA.root.querySelector('.aurora-rev-diff');

    const hostB = document.createElement('div');
    hostB.id = 'revisions-second-editor';
    document.body.appendChild(hostB);
    const edB = await AuroraDocs.create(hostB, {
      id: 'revisions-multi-b', iconPath: '/icons/', langPath: '/lang/', plugins: ['revisions'],
      initialContent: '<p>Beta old</p>'
    });
    const revB = edB.getPlugin('revisions');
    await revB.ready;
    edB.setHTML('<p>Beta new</p>');
    const snapB = revB.snapshot('multi-b');
    edB.setHTML('<p>Beta even newer</p>');
    const triggerB = edB.root.querySelector('[data-cmd="revisions"]');
    await revB.compare(snapB.id, 'current', triggerB);
    const panelB = edB.root.querySelector('.aurora-rev-diff');
    const both = {
      a: !!(panelA && panelA.isConnected), b: !!(panelB && panelB.isConnected),
      aInA: !!(panelA && panelA.parentNode === edA.root), bInB: !!(panelB && panelB.parentNode === edB.root),
      count: document.querySelectorAll('.aurora-rev-diff').length,
      idA: panelA ? panelA.getAttribute('aria-labelledby') : '',
      idB: panelB ? panelB.getAttribute('aria-labelledby') : ''
    };
    const closeB = panelB ? panelB.querySelector('button') : null;
    if (closeB) closeB.focus();
    const focusedB = !!(closeB && document.activeElement === closeB);
    if (closeB) closeB.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    const afterEscape = {
      bGone: !edB.root.querySelector('.aurora-rev-diff'),
      aKept: edA.root.querySelector('.aurora-rev-diff') === panelA,
      focusOnBTrigger: document.activeElement === triggerB
    };
    const closeA = panelA ? panelA.querySelector('button') : null;
    if (closeA) closeA.click();
    const afterCloseA = {
      aGone: !edA.root.querySelector('.aurora-rev-diff'),
      focusOnATrigger: document.activeElement === triggerA
    };
    await revB.compare(snapB.id, 'current', triggerB);
    const panelB2 = edB.root.querySelector('.aurora-rev-diff');
    await revA.compare(snapA.id, 'current', triggerA);
    const replaced = {
      a: !!edA.root.querySelector('.aurora-rev-diff'),
      bKept: edB.root.querySelector('.aurora-rev-diff') === panelB2,
      count: document.querySelectorAll('.aurora-rev-diff').length
    };
    return { both, focusedB, afterEscape, afterCloseA, replaced };
  });
  check('each editor shows its own compare panel with unique labelled-by ids',
    multi.both.a && multi.both.b && multi.both.aInA && multi.both.bInB && multi.both.count === 2
      && multi.both.idA && multi.both.idB && multi.both.idA !== multi.both.idB,
    JSON.stringify(multi.both));
  check('Escape closes only the focused editor panel and returns focus to its trigger',
    multi.focusedB && multi.afterEscape.bGone && multi.afterEscape.aKept && multi.afterEscape.focusOnBTrigger,
    JSON.stringify(multi));
  check('the Close button removes the panel and returns focus to its trigger',
    multi.afterCloseA.aGone && multi.afterCloseA.focusOnATrigger, JSON.stringify(multi.afterCloseA));
  check('a compare in one editor keeps the panel in the other editor',
    multi.replaced.a && multi.replaced.bKept && multi.replaced.count === 2,
    JSON.stringify(multi.replaced));

  check('no page errors', errors.length === 0, errors.join(' | '));
} catch (err) {
  check('the revision structure test completes without throwing', false, err && err.stack ? err.stack : String(err));
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

console.log(ok + '/' + total + ' revision structure checks pass');
process.exit(ok === total ? 0 : 1);
