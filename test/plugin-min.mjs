// The demo page as an integrator would load it, but with every plugin switched to its
// minified twin. This is the only test that runs every minified plugin file in a browser;
// build-min.mjs --check proves they are current.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';
import { pluginFiles, pluginChunkFiles } from '../scripts/plugin-files.mjs';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGINS = path.join(ROOT, 'plugins');
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

// Every source plugin has a twin, and the twins are smaller.
// Only shipped plugins have minified twins; plugins/_template/plugin.js is authoring documentation.
const sources = pluginFiles(ROOT);
const missing = sources.filter(f => !fs.existsSync(path.join(PLUGINS, f.replace(/\.js$/, '.min.js'))));
const bigger = sources.filter(f => {
  const min = path.join(PLUGINS, f.replace(/\.js$/, '.min.js'));
  return fs.existsSync(min) && fs.statSync(min).size >= fs.statSync(path.join(PLUGINS, f)).size;
});
check('every plugin has a minified twin', missing.length === 0, missing.join(', '));
check('every minified twin is smaller than its source', bigger.length === 0, bigger.join(', '));
const mirrored = pluginFiles(ROOT).concat(pluginChunkFiles(ROOT))
  .map(f => f.replace(/\.js$/, '.min.js'));
const missingMirror = mirrored.filter(f => !fs.existsSync(path.join(ROOT, 'dist', 'plugins', f)));
check('every minified plugin is mirrored in dist/plugins', missingMirror.length === 0, missingMirror.join(', '));

// The demo page, with each plugin tag pointed at the .min.js file.
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  .replace(/(["'])plugins\/([\w-]+)\/aurora-([\w-]+)\.js\1/g, (m, q, dir, name) => q + 'plugins/' + dir + '/aurora-' + name + '.min.js' + q);
const refs = [...new Set(html.match(/plugins\/[\w-]+\/aurora-[\w-]+\.min\.js/g) || [])];
// The demo names the plugins it starts: everything else on the page loads eagerly but never registers.
const demoPlugins = (fs.readFileSync(path.join(ROOT, 'js/aurora-demo.js'), 'utf8')
  .match(/plugins:\s*\[([^\]]*)\]/) || [, ''])[1].split(',').map((n) => n.trim().replace(/^'|'$/g, '')).filter(Boolean);
const absent = refs.filter(r => !fs.existsSync(path.join(ROOT, r)));
check('every minified plugin the page loads exists', absent.length === 0, absent.join(', '));

const pageFile = path.join(ROOT, '_plugin-min-test.html');
fs.writeFileSync(pageFile, html);
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [], bad = [];
p.on('pageerror', e => errs.push(e.message));
p.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
try {
  await p.goto(BASE + '/_plugin-min-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 20000 });
  const state = await p.evaluate(() => {
    const ed = window.auroraEditors.top;
    return {
      plugins: Object.keys(ed.plugins || {}).length,
      toolbar: !!document.querySelector('.aurora-toolbar'),
      loaded: performance.getEntriesByType('resource')
        .filter(r => /\/plugins\/[\w-]+\/aurora-[\w-]+\.min\.js$/.test(r.name)).length
    };
  });
  check('all ' + refs.length + ' minified plugin scripts load', state.loaded >= refs.length, 'loaded ' + state.loaded);
  check('the editor starts with the minified plugins', state.toolbar && state.plugins === demoPlugins.length,
    state.plugins + ' of ' + demoPlugins.length + ' named plugins');
  check('the sanitiser still works', await p.evaluate(() => AuroraDocs.sanitize('<script>x</script><p>ok</p>') === '<p>ok</p>'));
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('no missing files', bad.length === 0, bad.slice(0, 3).join(' | '));
} finally {
  try { fs.unlinkSync(pageFile); } catch (e) {}
  await b.close();
}
console.log(ok + '/' + total + ' minified plugin checks pass');
process.exit(ok === total ? 0 : 1);
