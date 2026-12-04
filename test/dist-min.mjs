// The distribution is the readable core, its minified twin and an ES module of the same core,
// plus the minified stylesheet and source maps. Plugins stay separate. This loads the minified
// pair the way an integrator would and starts an editor with nothing else on the page.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

// 1. dist/ holds one unminified script, one minified script, and the minified stylesheet.
const files = fs.existsSync(DIST) ? fs.readdirSync(DIST).sort() : [];
check('dist contains the readable core script', files.includes('auroradocs.js'));
check('dist contains its minified twin', files.includes('auroradocs.min.js'));
check('dist contains the minified stylesheet', files.includes('auroradocs.min.css'));
check('dist holds the core, the ES module, the lite core and the full bundle',
  files.filter(f => f.endsWith('.js')).join(',') === 'auroradocs.esm.js,auroradocs.full.js,auroradocs.full.min.js,auroradocs.js,auroradocs.lite.js,auroradocs.lite.min.js,auroradocs.min.js',
  files.filter(f => f.endsWith('.js')).join(', '));
check('the build writes a readable lite core and full bundle',
  files.includes('auroradocs.lite.js') && files.includes('auroradocs.full.js'));
check('dist ships source maps for the minified core and stylesheet',
  files.includes('auroradocs.min.js.map') && files.includes('auroradocs.min.css.map'));
let mapOk = true;
try { JSON.parse(fs.readFileSync(path.join(DIST, 'auroradocs.min.js.map'), 'utf8')); } catch (e) { mapOk = false; }
check('the core source map is valid JSON', mapOk);
check('the superseded bundle/combined files are gone',
  !files.includes('auroradocs.bundle.js') && !files.includes('auroradocs.min.combined.js'));

// 2. The readable script really is every core file, and no plugin or demo glue.
const core = fs.readFileSync(path.join(DIST, 'auroradocs.js'), 'utf8');
const coreFiles = [...core.matchAll(/\/\* ===== ([\w-]+)\.js ===== \*\//g)].map(m => m[1]);
const expected = ['auroradocs', 'aurora-sanitize', 'aurora-format', 'aurora-tables',
  'aurora-col-resize', 'aurora-search', 'aurora-wordcount', 'aurora-image-resize', 'aurora-image-slots',
  'aurora-alt-prompt', 'aurora-ui', 'aurora-modals', 'aurora-commands', 'aurora-extras', 'aurora-field',
  'aurora-diff'];
const missing = expected.filter(n => !coreFiles.includes(n));
check('the core script bundles every core module', missing.length === 0, missing.join(', '));
check('the core script leaves plugins out', !coreFiles.some(n => /plugin|aurora-demo|aurora-toc/.test(n)), coreFiles.join(', '));
check('the minified twin is smaller than the readable script',
  fs.statSync(path.join(DIST, 'auroradocs.min.js')).size < fs.statSync(path.join(DIST, 'auroradocs.js')).size);

// 3. It works: load the two files alone and start an editor.
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on('pageerror', e => errs.push(e.message));
const pageFile = path.join(ROOT, '_dist-min-test.html');
fs.writeFileSync(pageFile, '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>dist</title>'
  + '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head>'
  + '<body><div id="host"><p>Hello</p></div><script src="/dist/auroradocs.min.js"></script></body></html>');
try {
  await p.goto(BASE + '/_dist-min-test.html', { waitUntil: 'load' });
  check('the minified script defines AuroraDocs on its own', await p.evaluate(() => typeof AuroraDocs === 'function'));
  const ed = await p.evaluate(async () => {
    const e = await AuroraDocs.create('#host', { initialContent: '<p>Hi</p>', iconPath: '/icons/', langPath: '/lang/' });
    return { ok: !!e, toolbar: !!e.toolbar, html: e.getHTML() };
  });
  check('an editor starts from the minified pair', ed.ok && ed.toolbar, JSON.stringify({ ok: ed.ok, toolbar: ed.toolbar }));
  const display = await p.evaluate(() => getComputedStyle(document.querySelector('.aurora-toolbar')).display);
  check('the minified stylesheet applies (toolbar is laid out)', display !== 'none', 'display=' + display);
  check('the sanitiser is inside the bundle', await p.evaluate(() => AuroraDocs.sanitize('<script>x</script><p>ok</p>') === '<p>ok</p>'));
  const esm = await p.evaluate(async () => {
    const m = await import('/dist/auroradocs.esm.js');
    return { def: typeof m.default, named: typeof m.AuroraDocs, version: m.default && m.default.VERSION };
  });
  check('the ES module build exports the editor', esm.def === 'function' && esm.named === 'function', JSON.stringify(esm));
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} finally {
  try { fs.unlinkSync(pageFile); } catch (e) {}
}
console.log(ok + '/' + total + ' distribution checks pass');
await b.close();
process.exit(ok === total ? 0 : 1);
