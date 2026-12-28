// Templates plugin: portable custom templates (export/import as JSON) and required fields on
// custom templates. Loads the readable plugin source directly and uses an inline empty index so
// no template fetch is needed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || !detail ? '' : '  ' + String(detail).slice(0, 800)));
};

const probeFile = path.join(ROOT, '_templates-portable-test.html');
const scripts = ['auroradocs.js', 'aurora-sanitize.js', 'aurora-format.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-search.js', 'aurora-wordcount.js', 'aurora-ui.js',
  'aurorabox.min.js', 'aurora-modals.js', 'aurora-commands.js', 'aurora-extras.js', 'aurora-field.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>templates portable</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/plugins/templates/aurora-templates.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host"), { id: "templates-portable",' +
  ' iconPath: "/icons/", langPath: "/lang/", plugins: ["templates"],' +
  ' pluginOptions: { templates: { templates: [], storageKey: "templates-portable" } },' +
  ' initialContent: "<p>Hello {{name}}, total {{total}}</p>" })' +
  '.then(function (ed) { window.ed = ed; window.tpl = ed.getPlugin("templates"); });' +
  '</script></body></html>');

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox']
});
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(BASE + '/_templates-portable-test.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.tpl, null, { timeout: 15000 });
  await page.evaluate(() => localStorage.removeItem('aurora-templates:templates-portable'));

  const saved = await page.evaluate(async () => {
    const ed = window.ed, api = window.tpl;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    ed.setHTML('<p>Hello {{name}}, total {{total}}</p>');
    const p = ed.editable.querySelector('p');
    const range = document.createRange();
    range.selectNodeContents(p);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
    ed._savedRange = range.cloneRange();
    api.open();
    await sleep(150);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog' };
    const nameBox = dlg.querySelector('.aurora-tpl-save-name');
    nameBox.value = 'Greeting';
    nameBox.dispatchEvent(new Event('input', { bubbles: true }));
    const saveRow = nameBox.parentNode;
    const saveBtn = [...saveRow.querySelectorAll('button')][0];
    saveBtn.click();
    await sleep(100);
    const reqRow = dlg.querySelector('.aurora-tpl-save-required');
    const labels = [...reqRow.querySelectorAll('label')].map((l) => l.textContent.trim());
    const nameLabel = [...reqRow.querySelectorAll('label')].find((l) => /Name/.test(l.textContent));
    if (nameLabel) nameLabel.querySelector('input').click();
    const confirm = reqRow.querySelector('.aurora-tpl-save-confirm');
    const reqVisible = !reqRow.hidden && labels.length === 2;
    if (confirm) confirm.click();
    await sleep(250);
    const listed = api.customTemplates();
    const tile = [...dlg.querySelectorAll('.aurora-tpl-tile')].map((el) => el.getAttribute('aria-label'));
    return { reqVisible, labels, listed, tile, status: dlg.querySelector('.aurora-tpl-status').textContent };
  });
  check('saving a selection shows its placeholders as required-field choices',
    saved.reqVisible && saved.labels.length === 2 && /Name/.test(saved.labels.join(' ')) && /Total/.test(saved.labels.join(' ')),
    JSON.stringify(saved));
  check('the custom template stores its required fields and appears in the picker',
    saved.listed.length === 1 && saved.listed[0].name === 'Greeting'
      && JSON.stringify(saved.listed[0].required) === JSON.stringify(['name'])
      && (saved.tile || []).some((l) => /Greeting/.test(l || '')),
    JSON.stringify(saved));

  const insertCheck = await page.evaluate(async () => {
    const ed = window.ed;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const dlg = document.querySelector('dialog[open]');
    const tile = [...dlg.querySelectorAll('.aurora-tpl-tile')].find((el) => /Greeting/.test(el.getAttribute('aria-label') || ''));
    if (!tile) return { error: 'custom tile missing' };
    tile.click();
    await sleep(150);
    const input = dlg.querySelector('input[data-placeholder="name"]');
    if (!input) return { error: 'name field missing' };
    const requiredAttr = input.required && input.getAttribute('aria-required') === 'true';
    const before = ed.getHTML();
    dlg.querySelector('.aurora-primary').click();
    await sleep(100);
    const blockedStatus = dlg.querySelector('.aurora-tpl-status').textContent;
    const afterBlocked = ed.getHTML();
    input.value = 'Grace';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    dlg.querySelector('.aurora-primary').click();
    await sleep(200);
    return { requiredAttr, blockedStatus, unchanged: before === afterBlocked, blockedHtml: afterBlocked,
      html: ed.getHTML(), dialogClosed: !document.querySelector('dialog[open]') };
  });
  check('a required placeholder on a custom template is marked and enforced',
    insertCheck.requiredAttr && /Name is required/i.test(insertCheck.blockedStatus || '')
      && insertCheck.unchanged && !(insertCheck.blockedHtml || '').includes('Grace'),
    JSON.stringify(insertCheck));
  check('filling the required field inserts the custom template',
    insertCheck.dialogClosed && /Hello Grace, total/.test(insertCheck.html || ''),
    JSON.stringify(insertCheck));

  const apiCheck = await page.evaluate(() => {
    const api = window.tpl;
    const exported = api.exportCustom();
    const id = exported.templates[0] && exported.templates[0].id;
    const removed = api.removeCustom(id);
    const emptyAfterRemove = api.customTemplates().length;
    const first = api.importCustom(JSON.stringify(exported));
    const restored = api.customTemplates();
    const second = api.importCustom(JSON.stringify(exported));
    const afterSecond = api.customTemplates().length;
    // Same id, different body: the id collision gets a fresh id instead of overwriting.
    const changed = JSON.parse(JSON.stringify(exported));
    changed.templates[0].html = '<p>Other {{name}}</p>';
    const third = api.importCustom(changed);
    const afterThird = api.customTemplates();
    // Bad input never throws and leaves the store unchanged.
    const badText = api.importCustom('not json at all');
    const badShape = api.importCustom({ version: 1, templates: { nope: true } });
    const oversized = api.importCustom({ version: 1, templates: [{ id: 'x', name: 'x'.repeat(81), html: '<p>x</p>', required: [] }] });
    const script = api.importCustom({ version: 1, templates: [{ id: 'bad', name: 'Bad', html: '<p>Hi</p><script>window.pwned=1</script>', required: [] }] });
    const handler = api.importCustom({ version: 1, templates: [{ id: 'bad2', name: 'Bad2', html: '<p onclick="window.pwned=2">Hi</p>', required: [] }] });
    const badRequired = api.importCustom({ version: 1, templates: [{ id: 'bad3', name: 'Bad3', html: '<p>{{a}}</p>', required: ['a', 'bad name!'] }] });
    const afterBad = api.customTemplates().length;
    return { exported, removed, emptyAfterRemove, first, restored, second, afterSecond,
      third, afterThird, badText, badShape, oversized, script, handler, badRequired, afterBad };
  });
  check('export returns a portable object with version, time and required fields',
    apiCheck.exported && apiCheck.exported.version === 1 && typeof apiCheck.exported.exportedAt === 'string'
      && apiCheck.exported.templates.length === 1 && apiCheck.exported.templates[0].name === 'Greeting'
      && JSON.stringify(apiCheck.exported.templates[0].required) === JSON.stringify(['name'])
      && /\{\{name\}\}/.test(apiCheck.exported.templates[0].html),
    JSON.stringify(apiCheck.exported));
  check('remove and import restore a custom template with its required fields',
    apiCheck.removed && apiCheck.emptyAfterRemove === 0 && apiCheck.first.imported === 1
      && apiCheck.restored.length === 1 && JSON.stringify(apiCheck.restored[0].required) === JSON.stringify(['name']),
    JSON.stringify(apiCheck));
  check('importing the same export again skips the duplicate',
    apiCheck.second.imported === 0 && apiCheck.second.skipped === 1 && apiCheck.afterSecond === 1,
    JSON.stringify({ second: apiCheck.second, afterSecond: apiCheck.afterSecond }));
  check('a colliding id with a different body gets a new id',
    apiCheck.third.imported === 1 && apiCheck.afterThird.length === 2
      && new Set(apiCheck.afterThird.map((x) => x.id)).size === 2,
    JSON.stringify(apiCheck.afterThird));
  check('malformed, oversized, script-bearing and invalid-field imports are refused safely',
    apiCheck.badText.error === 'templatesImportError' && apiCheck.badShape.error === 'templatesImportError'
      && apiCheck.oversized.imported === 0 && apiCheck.oversized.skipped === 1
      && apiCheck.script.imported === 0 && apiCheck.script.skipped === 1
      && apiCheck.handler.imported === 0 && apiCheck.handler.skipped === 1
      && apiCheck.badRequired.imported === 0 && apiCheck.badRequired.skipped === 1
      && apiCheck.afterBad === 2,
    JSON.stringify(apiCheck));
  const pwned = await page.evaluate(() => !!window.pwned);
  check('script-bearing imports never execute', pwned === false, String(pwned));

  const capCheck = await page.evaluate(() => {
    const api = window.tpl;
    const key = 'aurora-templates:templates-portable';
    const full = [];
    for (let i = 0; i < 40; i++) full.push({ id: 'seed-' + i, name: 'Seed ' + i, html: '<p>' + i + '</p>', required: [] });
    localStorage.setItem(key, JSON.stringify(full));
    const result = api.importCustom({ version: 1, templates: [{ id: 'over', name: 'Over', html: '<p>over</p>', required: [] }] });
    const stored = JSON.parse(localStorage.getItem(key) || '[]').length;
    localStorage.removeItem(key);
    return { result, stored };
  });
  check('import never stores more than 40 custom templates',
    capCheck.result.imported === 0 && capCheck.result.skipped === 1 && capCheck.stored === 40,
    JSON.stringify(capCheck));

  // UI export with no templates shows a notice; UI export with templates downloads JSON.
  const emptyExport = await page.evaluate(async () => {
    window.tpl.open();
    await new Promise((r) => setTimeout(r, 150));
    const dlg = document.querySelector('dialog[open]');
    const btn = dlg && dlg.querySelector('.aurora-tpl-save-portable button');
    if (!btn) return { error: 'export button missing' };
    btn.click();
    return { status: dlg.querySelector('.aurora-tpl-status').textContent };
  });
  check('exporting with no custom templates shows a notice instead of downloading',
    /no custom templates/i.test(emptyExport.status || ''), JSON.stringify(emptyExport));

  // Restore one template through the API, then import it through the real file input.
  const importJson = await page.evaluate(() => {
    window.tpl.importCustom({ version: 1, templates: [{ id: 'ui-1', name: 'UI Import', html: '<p>{{who}}</p>', required: ['who'] }] });
    return JSON.stringify(window.tpl.exportCustom());
  });
  const uiImport = await page.evaluate(async (json) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    localStorage.removeItem('aurora-templates:templates-portable');
    // Reopen to refresh the grid after the storage change.
    const dlgOpen = document.querySelector('dialog[open]');
    if (dlgOpen) dlgOpen.querySelector('.aurora-secondary') && document.querySelector('dialog[open]').close();
    await sleep(100);
    window.tpl.open();
    await sleep(200);
    const dlg = document.querySelector('dialog[open]');
    const input = dlg.querySelector('.aurora-tpl-save-portable input[type="file"]');
    if (!input) return { error: 'file input missing' };
    const dt = new DataTransfer();
    dt.items.add(new File([json], 'aurora-templates.json', { type: 'application/json' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await sleep(300);
    const dlg2 = document.querySelector('dialog[open]');
    const status = dlg2 ? dlg2.querySelector('.aurora-tpl-status').textContent : '';
    const tiles = dlg2 ? [...dlg2.querySelectorAll('.aurora-tpl-tile')].map((el) => el.getAttribute('aria-label')) : [];
    return { status, tiles, listed: window.tpl.customTemplates() };
  }, importJson);
  check('importing through the file input restores the template and reports the count',
    /1 templates imported/i.test(uiImport.status || '')
      && (uiImport.tiles || []).some((l) => /UI Import/.test(l || ''))
      && uiImport.listed && uiImport.listed.length === 1
      && JSON.stringify(uiImport.listed[0].required) === JSON.stringify(['who']),
    JSON.stringify(uiImport));

  // Real download from the Export button.
  let downloaded = null;
  try {
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 4000 }),
      page.click('.aurora-tpl-save-portable button')
    ]);
    const file = await download.path();
    downloaded = { name: download.suggestedFilename(), data: JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch (e) { downloaded = { error: String(e && e.message ? e.message : e) }; }
  check('the Export button downloads a JSON file with the custom templates',
    downloaded && downloaded.name === 'aurora-templates.json'
      && downloaded.data && downloaded.data.version === 1
      && Array.isArray(downloaded.data.templates) && downloaded.data.templates.length === 1
      && downloaded.data.templates[0].name === 'UI Import',
    JSON.stringify(downloaded));

  check('no page errors', errors.length === 0, errors.join(' | '));
} catch (err) {
  check('the templates portable check completes without throwing', false, err && err.stack ? err.stack : String(err));
} finally {
  await browser.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* already removed */ }
}
console.log(`${ok}/${total} templates portable checks pass`);
process.exit(ok === total ? 0 : 1);
