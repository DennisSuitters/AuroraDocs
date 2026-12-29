// The bundle builder: builder.html must be current with the build, its sizes must match the files
// on disk, dependencies must select themselves, and the generated snippet must name real files.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 200) : ''));
};
const kb = (bytes) => (bytes / 1024).toFixed(1);
const size = (rel) => fs.statSync(path.join(ROOT, rel)).size;

try {
  execFileSync(process.execPath, ['scripts/build-builder.mjs', '--check'], { cwd: ROOT, stdio: 'pipe' });
  check('builder.html is current with the build', true);
} catch (err) {
  check('builder.html is current with the build', false, String(err.stdout || err.message));
}

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/manifest.json'), 'utf8'));
const entries = (manifest.modules || []).concat(manifest.plugins || []);
const coreKB = kb(size('dist/auroradocs.min.js'));
const markdownKB = kb(size('dist/plugins/markdown/aurora-markdown.min.js'));
const markdownCoreKB = kb(size('dist/plugins/markdown-core/aurora-markdown-core.min.js'));
const withUnit = (n) => n + ' KB';

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await b.newContext();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/builder.html', { waitUntil: 'load' });
  await p.waitForSelector('#pick-markdown');

  check('the page lists every manifest entry', (await p.locator('input[type=checkbox]').count()) === entries.length,
    String(await p.locator('input[type=checkbox]').count()) + ' for ' + entries.length);
  check('the module is shown but cannot be chosen on its own', await p.isDisabled('#pick-markdown-core'));
  check('nothing but the core is selected at first', (await p.locator('input[type=checkbox]:checked').count()) === 0);

  check('the starting total is the core alone', (await p.textContent('#total')) === withUnit(coreKB), await p.textContent('#total'));
  check('the starting snippet loads the core and its CSS', await p.evaluate(() => {
    const t = document.getElementById('code').value;
    return t.indexOf('<link rel="stylesheet" href="dist/auroradocs.min.css">') === 0 &&
      /<script src="dist\/auroradocs\.min\.js">/.test(t) && !/plugins\//.test(t);
  }));

  await p.click('#pick-markdown');
  check('ticking the markdown plugin selects its module', await p.isChecked('#pick-markdown-core'));
  const builderData = await p.evaluate(() => JSON.parse(document.getElementById('bundle-data').textContent));
  check('the builder data carries compressed sizes', builderData.core.brotli > 0
    && builderData.entries.every((e) => e.brotli > 0 && e.brotli < e.bytes && e.gzip >= e.brotli), '');
  const entry = (name) => builderData.entries.find((e) => e.name === name);
  const expectedBrotli = builderData.core.brotli + entry('markdown').brotli + entry('markdown-core').brotli;
  check('the transfer estimate sums the compressed files',
    (await p.textContent('#transfer')).includes(kb(expectedBrotli)), await p.textContent('#transfer'));
  const bothKB = kb(size('dist/auroradocs.min.js') + size('dist/plugins/markdown/aurora-markdown.min.js') + size('dist/plugins/markdown-core/aurora-markdown-core.min.js'));
  check('the total adds both files', (await p.textContent('#total')) === withUnit(bothKB),
    (await p.textContent('#total')) + ' vs ' + bothKB);
  const code = await p.inputValue('#code');
  check('the snippet loads the module before the plugin',
    code.indexOf('aurora-markdown-core.min.js') >= 0 && code.indexOf('aurora-markdown-core.min.js') < code.indexOf('aurora-markdown.min.js'), code);
  check('every file in the snippet exists',
    [...code.matchAll(/src="([^"]+)"/g)].every((m) => fs.existsSync(path.join(ROOT, m[1]))), code);
  check('the snippet is ordered core, then module, then plugins',
    /dist\/auroradocs\.min\.js[\s\S]*aurora-markdown-core\.min\.js[\s\S]*aurora-markdown\.min\.js/.test(code));

  await p.click('#pick-markdown');
  check('unticking the plugin releases its module', !(await p.isChecked('#pick-markdown-core')));
  check('the total goes back to the core', (await p.textContent('#total')) === withUnit(coreKB), await p.textContent('#total'));

  await p.click('#pick-markdown');
  await p.click('#copy');
  await p.waitForFunction(() => document.getElementById('copied').textContent.length > 0, null, { timeout: 3000 });
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  check('Copy puts the snippet on the clipboard', clip === (await p.inputValue('#code')), clip.slice(0, 80));
  check('the copy button reports success', (await p.textContent('#copied')) === 'Copied');

  // The authoring preset is the one place the authoring plugins are named together, and the
  // size it reports has to be the set's, not the core's.
  await p.click('#preset-clear');
  await p.click('#preset-authoring');
  const presetPicked = await p.evaluate(() => [...document.querySelectorAll('input[type=checkbox]:checked')]
    .map((input) => input.id.replace('pick-', '')));
  const authoring = ['chart', 'callouts', 'collapsible', 'cross-references', 'citations', 'merge-fields',
    'ebook-export', 'glossary', 'code-highlight', 'document-properties', 'style-check', 'version-compare',
    'lorem-ipsum'];
  check('the authoring preset ticks exactly its plugins',
    presetPicked.length === authoring.length && authoring.every((name) => presetPicked.includes(name)), presetPicked.join(', '));
  check('the preset reports the set size', (await p.textContent('#count')) === 'core + ' + authoring.length + ' add-ons', await p.textContent('#count'));
  await p.click('#preset-clear');
  check('Clear returns to the core alone', (await p.textContent('#total')) === withUnit(coreKB), await p.textContent('#total'));

  check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
} finally {
  await b.close();
}

console.log(ok + '/' + total + ' bundle builder checks pass');
process.exit(ok === total ? 0 : 1);
