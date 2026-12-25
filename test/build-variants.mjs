// dist/ ships three cores: the full core, a lite core without the table editor and column
// resizing, and a full bundle with every plugin. Each must load alone and behave as documented.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

const files = fs.readdirSync(DIST);
const size = (f) => fs.statSync(path.join(DIST, f)).size;
check('the lite core is built, readable and minified', files.includes('auroradocs.lite.js') && files.includes('auroradocs.lite.min.js'));
check('the full bundle is built, readable and minified', files.includes('auroradocs.full.js') && files.includes('auroradocs.full.min.js'));
check('both variants ship source maps',
  files.includes('auroradocs.lite.min.js.map') && files.includes('auroradocs.full.min.js.map'));
check('lite is smaller than the full core', size('auroradocs.lite.min.js') < size('auroradocs.min.js'),
  size('auroradocs.lite.min.js') + ' < ' + size('auroradocs.min.js'));
check('the full bundle is larger than the core', size('auroradocs.full.min.js') > size('auroradocs.min.js'));

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins', 'manifest.json'), 'utf8'));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const pageFile = path.join(ROOT, '_build-variants-test.html');
const writePage = (script) => fs.writeFileSync(pageFile,
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>variants</title>'
  + '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body><div id="host"><p>Start</p></div>'
  + '<script src="' + script + '"></script></body></html>');

try {
  // ---------- lite ----------
  const p = await b.newPage({ viewport: { width: 1100, height: 800 } });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  writePage('/dist/auroradocs.lite.min.js');
  await p.goto(BASE + '/_build-variants-test.html', { waitUntil: 'load' });
  check('lite: core loads', await p.evaluate(() => typeof AuroraDocs === 'function'));
  check('lite: tables are not included', await p.evaluate(() => !AuroraDocs.hasTables && typeof AuroraDocs.prototype.insertTable !== 'function'));
  const lite = await p.evaluate(async () => {
    const ed = await AuroraDocs.create('#host', { initialContent: '<p>Lite</p>', iconPath: '/icons/', langPath: '/lang/' });
    ed.focus();
    const range = document.createRange();
    range.selectNodeContents(ed.editable.querySelector('p'));
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    ed.toggleInline('bold');
    return {
      ok: !!ed,
      tableButton: !!ed.root.querySelector('button[data-cmd="table"]'),
      tableCommand: ed.hasCommand('table'),
      icons: Object.keys(ed._icons).filter((n) => n.indexOf('table-') === 0),
      requests: performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /\/icons\/table-[a-z-]+\.svg$/.test(n)),
      html: ed.getHTML()
    };
  });
  check('lite: an editor starts', lite.ok);
  check('lite: the table button and command are absent', !lite.tableButton && !lite.tableCommand);
  check('lite: no contextual table icon is fetched or kept', lite.icons.length === 0 && lite.requests.length === 0,
    JSON.stringify({ kept: lite.icons, requested: lite.requests }));
  check('lite: editing and sanitising still work', /<strong>Lite<\/strong>/.test(lite.html) || /<b>Lite<\/b>/.test(lite.html), lite.html);
  check('lite: no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));

  // ---------- full bundle ----------
  const f = await b.newPage({ viewport: { width: 1100, height: 800 } });
  const ferrs = [];
  f.on('pageerror', e => ferrs.push(e.message));
  writePage('/dist/auroradocs.full.min.js');
  await f.goto(BASE + '/_build-variants-test.html', { waitUntil: 'load' });
  const bundledNames = manifest.plugins.map(p => p.name).filter(n => n !== 'example');
  const registered = await f.evaluate((names) => names.filter(n => !!AuroraDocs.getPlugin(n)), bundledNames);
  check('full: every plugin in the manifest except example is registered', registered.length === bundledNames.length,
    registered.length + '/' + bundledNames.length);
  const demoBundled = await f.evaluate(() => !!AuroraDocs.getPlugin('example'));
  check('full: the example API-demo plugin is left out', demoBundled === false, String(demoBundled));
  const full = await f.evaluate(async () => {
    // Idle prefetch warms the commands the bar does not draw, table actions included, and can land
    // before this assertion runs under load; the start-up check below is about the eager path only.
    const ed = await AuroraDocs.create('#host', {
      initialContent: '<p>Full</p>', iconPath: '/icons/', langPath: '/lang/', iconPrefetch: false,
      plugins: ['markdown', 'toc', 'footnotes']
    });
    return {
      toolbar: ['search', 'wordcount', 'toc'].filter((n) => ed.hasCommand(n) || !!ed.root.querySelector('button[data-cmd="' + n + '"]')),
      plugins: Object.keys(ed.plugins),
      icons: Object.keys(ed._icons).filter((n) => n.indexOf('table-') === 0),
      requests: performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /\/icons\/table-[a-z-]+\.svg$/.test(n)),
      html: ed.getHTML()
    };
  });
  check('full: the bundle starts an editor with plugins', full.plugins.length === 3, full.plugins.join(','));
  check('full: startup keeps the contextual table icons unloaded', full.icons.length === 0 && full.requests.length === 0,
    JSON.stringify({ kept: full.icons, requested: full.requests }));
  check('full: plugin commands reach the toolbar', full.toolbar.length >= 2, full.toolbar.join(','));
  check('full: editing works', /Full/.test(full.html));
  check('full: no page errors', ferrs.length === 0, ferrs.slice(0, 2).join(' | '));
} finally {
  try { fs.unlinkSync(pageFile); } catch (e) {}
  await b.close();
}

console.log(ok + '/' + total + ' build variant checks pass');
process.exit(ok === total ? 0 : 1);
