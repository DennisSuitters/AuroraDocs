// The forms builder is a lazy chunk: the plugin loads forms-builder(.min).js the first time a
// builder or element dialog opens, so a page that only inserts, validates or quick-edits a form
// never downloads it. The full bundle inlines the chunk, so a bundled page fetches nothing.
//
// Run standalone (starts its own server) with: node test/forms-chunk.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, launchBrowser, createChecker } from './lib/browser.mjs';
import { minPluginPath } from '../scripts/plugin-paths.mjs';

const BASE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN = path.join(BASE_DIR, 'plugins/forms/aurora-forms.js');
const CHUNK = path.join(BASE_DIR, 'plugins/forms/forms-builder.js');
const MIN_CHUNK = path.join(BASE_DIR, minPluginPath('forms/forms-builder.js'));

const { check, finish } = createChecker();
const mainSource = fs.readFileSync(PLUGIN, 'utf8');
const chunkSource = fs.readFileSync(CHUNK, 'utf8');

/* ---------- source split ---------- */
check('the builder chunk exists as source and as a minified twin',
  fs.existsSync(CHUNK) && fs.existsSync(MIN_CHUNK)
    && fs.statSync(MIN_CHUNK).size < fs.statSync(CHUNK).size,
  fs.existsSync(CHUNK) ? Math.round(fs.statSync(CHUNK).size / 1024) + ' KB' : 'missing');
check('the builder dialogs live in the chunk, not in the main plugin',
  /registerModal\('forms'/.test(chunkSource) && /registerModal\('forms-element'/.test(chunkSource)
    && /ad-form-builder/.test(chunkSource)
    && !/registerModal\('forms'/.test(mainSource) && !/ad-form-builder/.test(mainSource));
check('the main plugin names the chunk and its global, and the chunk defines that global',
  /forms-builder(?:\.min)?\.js/.test(mainSource) && /AuroraFormsBuilder/.test(mainSource)
    && /window\.AuroraFormsBuilder\s*=\s*\{\s*register\s*:/.test(chunkSource)
    && !/AuroraDocs\.registerPlugin/.test(chunkSource));
check('the full bundle carries the chunk global inline',
  fs.readFileSync(path.join(BASE_DIR, 'dist/auroradocs.full.js'), 'utf8').includes('window.AuroraFormsBuilder'));

/* ---------- browser pages ---------- */
const pageFile = path.join(BASE_DIR, '_forms-chunk-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>forms chunk</title>
<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>
<div id="cd-host"></div>
<script src="/dist/auroradocs.min.js"></script>
<script src="/plugins/forms-runtime/aurora-forms-runtime.js"></script>
<script src="/plugins/forms/aurora-forms.js"></script>
<script>
window.ready = AuroraDocs.create('#cd-host', { id: 'forms-chunk', iconPath: '/icons/', langPath: '/lang/',
  plugins: ['forms'], initialContent: '<p>Before the form.</p>' }).then(function (ed) {
  window.ed = ed; window.forms = ed.getPlugin('forms'); return true;
});
</script></body></html>`);
const fullPageFile = path.join(BASE_DIR, '_forms-chunk-full-test.html');
fs.writeFileSync(fullPageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>forms chunk full</title>
<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>
<div id="cd-full"></div>
<script src="/dist/auroradocs.full.min.js"></script>
<script>
window.ready = AuroraDocs.create('#cd-full', { id: 'forms-chunk-full', iconPath: '/icons/', langPath: '/lang/',
  plugins: ['forms'], initialContent: '<p>Full bundle.</p>' }).then(function (ed) {
  window.ed = ed; window.forms = ed.getPlugin('forms'); return true;
});
</script></body></html>`);

const server = await startServer();
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

const builderRequests = () => page.evaluate(() => performance.getEntriesByType('resource')
  .map((r) => r.name).filter((n) => /forms-builder(?:\.min)?\.js/.test(n)));

try {
  await page.goto(server.base + '/_forms-chunk-test.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.ed && window.forms, null, { timeout: 15000 });

  check('no builder chunk is requested while the page and editor load',
    (await builderRequests()).length === 0);

  // Non-builder API works before the chunk exists: insert, read and validate a form.
  const before = await page.evaluate(() => {
    var form = window.forms.insertForm({
      elements: [
        { type: 'text', label: 'Name', name: 'name', required: false },
        { type: 'submit', label: 'Send', name: 'submit' }
      ]
    });
    var read = form ? window.forms.readForm(form) : null;
    var checked = form ? window.forms.validate(form) : null;
    return {
      inserted: !!form && window.forms.forms().length === 1,
      name: read && read.elements && read.elements[0] && read.elements[0].name,
      checked: checked && checked.valid,
      chunkLoaded: !!window.AuroraFormsBuilder
    };
  });
  check('insertForm(), readForm() and validate() work without the chunk',
    before.inserted && before.name === 'name' && before.checked === true && before.chunkLoaded === false,
    JSON.stringify(before));
  check('the builder chunk is still not requested after the API calls',
    (await builderRequests()).length === 0);

  // First builder open: one chunk request, carrying the build version.
  await page.evaluate(() => window.ed.exec('forms'));
  await page.locator('.aurora-dialog[data-modal="forms"]').waitFor({ state: 'visible', timeout: 8000 });
  const afterOpen = await builderRequests();
  check('opening the builder requests the chunk once', afterOpen.length === 1, JSON.stringify(afterOpen));
  check('the chunk URL carries the build version',
    afterOpen.length === 1 && /forms-builder(?:\.min)?\.js\?v=[\w.-]+$/.test(afterOpen[0]),
    afterOpen[0] || 'none');

  const builder = await page.evaluate(() => {
    var dlg = document.querySelector('.aurora-dialog[data-modal="forms"]');
    return {
      built: !!(dlg && dlg.querySelector('.ad-form-builder')),
      rows: dlg ? dlg.querySelectorAll('[data-forms-element]').length : -1
    };
  });
  check('the builder dialog renders from the chunk', builder.built && builder.rows === 2,
    JSON.stringify(builder));

  // Insert a form from the builder.
  await page.locator('.aurora-dialog[data-modal="forms"] [data-forms-action="insert-form"]').click();
  await page.locator('.aurora-dialog[data-modal="forms"]').waitFor({ state: 'detached', timeout: 5000 });
  check('a form inserted from the builder is in the document',
    await page.evaluate(() => window.forms.forms().length === 2));

  // Closing and reopening the builder must not fetch the chunk again.
  await page.evaluate(() => window.ed.exec('forms'));
  await page.locator('.aurora-dialog[data-modal="forms"]').waitFor({ state: 'visible', timeout: 5000 });
  await page.keyboard.press('Escape');
  await page.locator('.aurora-dialog[data-modal="forms"]').waitFor({ state: 'detached', timeout: 5000 });
  const afterReopen = await builderRequests();
  check('reopening the builder does not fetch the chunk twice',
    afterReopen.length === 1, JSON.stringify(afterReopen));

  // The public builder API has one contract: every path resolves a boolean.
  const apiContract = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const dialogOpen = () => !!document.querySelector('.aurora-dialog[data-modal="forms"]');
    const close = async () => {
      window.ed.closeModals();
      for (let i = 0; i < 40 && dialogOpen(); i++) await sleep(25);
    };
    const p1 = window.forms.openBuilder();
    const promise = !!(p1 && typeof p1.then === 'function');
    const open = await p1;
    const openDialog = dialogOpen();
    await close();
    const bogus = document.createElement('form');
    const p2 = window.forms.openBuilder(bogus);
    const invalidPromise = !!(p2 && typeof p2.then === 'function');
    const invalid = await p2;
    const invalidDialog = dialogOpen();
    await close();
    const p3 = window.forms.editForm(window.forms.forms()[0]);
    const editPromise = !!(p3 && typeof p3.then === 'function');
    const edit = await p3;
    const editDialog = dialogOpen();
    await close();
    const p4 = window.forms.editForm(null);
    const missing = await p4;
    return { promise, open, openDialog, invalidPromise, invalid, invalidDialog,
      editPromise, edit, editDialog, missing };
  });
  check('openBuilder(), editForm() and invalid forms all resolve a boolean',
    apiContract.promise && apiContract.open === true && apiContract.openDialog
      && apiContract.invalidPromise && apiContract.invalid === false && !apiContract.invalidDialog
      && apiContract.editPromise && apiContract.edit === true && apiContract.editDialog
      && apiContract.missing === false, JSON.stringify(apiContract));

  check('no page errors on the plugin page', errors.length === 0, errors.slice(0, 3).join(' | '));

  // A failed chunk request clears its script tag and lets the next open retry the load.
  const retry = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const retryErrors = [];
  retry.on('pageerror', (e) => retryErrors.push(e.message));
  let chunkFailures = 1;
  await retry.route('**/forms-builder*', (route) => {
    if (chunkFailures > 0) { chunkFailures -= 1; return route.abort(); }
    return route.continue();
  });
  try {
    await retry.goto(server.base + '/_forms-chunk-test.html', { waitUntil: 'load' });
    await retry.waitForFunction(() => window.ed && window.forms, null, { timeout: 15000 });
    const failed = await retry.evaluate(async () => {
      const result = await window.forms.openBuilder();
      await new Promise((r) => setTimeout(r, 80));
      return {
        result: result,
        dialog: !!document.querySelector('.aurora-dialog[data-modal="forms"]'),
        global: !!window.AuroraFormsBuilder,
        scripts: document.querySelectorAll('script[src*="forms-builder"]').length
      };
    });
    check('a failed chunk request resolves false, shows no dialog and removes the script tag',
      failed.result === false && !failed.dialog && !failed.global && failed.scripts === 0,
      JSON.stringify(failed));
    const retried = await retry.evaluate(async () => {
      const result = await window.forms.openBuilder();
      await new Promise((r) => setTimeout(r, 120));
      const dlg = document.querySelector('.aurora-dialog[data-modal="forms"]');
      return {
        result: result,
        built: !!(dlg && dlg.querySelector('.ad-form-builder')),
        global: !!window.AuroraFormsBuilder,
        scripts: document.querySelectorAll('script[src*="forms-builder"]').length
      };
    });
    check('retrying after a failed chunk request loads the chunk and opens the builder',
      retried.result === true && retried.built && retried.global && retried.scripts === 1,
      JSON.stringify(retried));
    check('no page errors after a failed chunk request', retryErrors.length === 0,
      retryErrors.slice(0, 3).join(' | '));
  } finally {
    await retry.close();
  }

  // The full bundle carries the chunk global and opens the builder with no chunk request.
  const full = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const fullErrors = [];
  full.on('pageerror', (e) => fullErrors.push(e.message));
  await full.goto(server.base + '/_forms-chunk-full-test.html', { waitUntil: 'load' });
  await full.waitForFunction(() => window.ed && window.forms, null, { timeout: 15000 });
  const fullState = await full.evaluate(() => ({ global: !!window.AuroraFormsBuilder }));
  await full.evaluate(() => window.ed.exec('forms'));
  await full.locator('.aurora-dialog[data-modal="forms"]').waitFor({ state: 'visible', timeout: 5000 });
  const fullResult = await full.evaluate(() => {
    var dlg = document.querySelector('.aurora-dialog[data-modal="forms"]');
    var requests = performance.getEntriesByType('resource').map((r) => r.name)
      .filter((n) => /forms-builder(?:\.min)?\.js/.test(n));
    return { built: !!(dlg && dlg.querySelector('.ad-form-builder')), requests: requests };
  });
  check('the full bundle page has the chunk global and opens the builder from it',
    fullState.global && fullResult.built, JSON.stringify({ fullState, fullResult }));
  check('the full bundle page makes no chunk request',
    fullResult.requests.length === 0, JSON.stringify(fullResult.requests));
  check('no page errors on the full bundle page', fullErrors.length === 0,
    fullErrors.slice(0, 3).join(' | '));
  await full.close();
} finally {
  await browser.close();
  await server.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already gone */ }
  try { fs.unlinkSync(fullPageFile); } catch (e) { /* already gone */ }
}

process.exit(finish('forms chunk checks') ? 0 : 1);
