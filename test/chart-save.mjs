// The chart dialog can add the numbers under the picture as a table in the same block. That block
// is made by the plugin, but getHTML() runs every saved string through the sanitiser: a table or
// wrapper that the policy drops would look right in the editor and be gone from the saved page.
// This check inserts a chart with the table box ticked, then reads the saved HTML and its parsed
// DOM back.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

// A probe page of its own: the demo pages do not expose their editor, and the full bundle can hold
// an older copy of the plugin than the file in the plugin folder.
const probeFile = path.join(ROOT, '_chart-save-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>chart save</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/dist/plugins/chart/aurora-chart.min.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host"), { plugins: ["chart"] })' +
  '.then(function (ed) { window.ed = ed; });</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_chart-save-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 10000 });

  // The toolbar button, then the data box and the table checkbox, as a user would.
  const filled = await p.evaluate(async () => {
    const ed = window.ed;
    const button = ed.editable.parentNode.querySelector('[data-cmd="chart"]') ||
      document.querySelector('[data-cmd="chart"]');
    if (!button) return { error: 'no chart button' };
    button.click();
    await new Promise((r) => setTimeout(r, 250));
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog opened' };
    const data = dlg.querySelector('textarea');
    const box = dlg.querySelector('.aurora-field-check input[type="checkbox"]');
    if (!data || !box) return { error: 'dialog is missing the data box or the table box' };
    const initial = box.checked;
    data.value = 'Q1, 120\nQ2, 140';
    data.dispatchEvent(new Event('input', { bubbles: true }));
    // The table box starts on; turn it off and on again so the click path still works.
    box.click();
    const off = box.checked;
    box.click();
    dlg.querySelector('.aurora-primary').click();
    await new Promise((r) => setTimeout(r, 400));
    return { initial, off, checked: box.checked };
  });
  check('the table box is on by default and toggles off and on when the chart is inserted',
    filled.initial === true && filled.off === false && filled.checked === true, JSON.stringify(filled));

  const saved = await p.evaluate(() => window.ed.getHTML());
  check('the saved HTML keeps the wrapper block', /<div class="ad-chart-block">/.test(saved), saved.slice(0, 300));
  check('the saved HTML keeps the data table', /<table class="ad-chart-data">/.test(saved), saved.slice(0, 300));
  check('the picture comes before the table', saved.indexOf('ad-chart-img') >= 0 &&
    saved.indexOf('ad-chart-img') < saved.indexOf('ad-chart-data'));

  // Parse the saved string again: the shape matters, not just the class names.
  const shape = await p.evaluate((html) => {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    const block = tpl.content.querySelector('div.ad-chart-block');
    const table = block && block.querySelector('table.ad-chart-data');
    if (!table) return { error: 'no table in the saved block' };
    const heads = [...table.querySelectorAll('thead th')];
    const rows = [...table.querySelectorAll('tbody tr')].map((tr) =>
      [...tr.children].map((td) => td.textContent.trim()));
    return {
      blocks: tpl.content.querySelectorAll('div.ad-chart-block').length,
      hasImg: !!block.querySelector('img.ad-chart-img'),
      heads: heads.map((th) => ({ text: th.textContent.trim(), scope: th.getAttribute('scope') })),
      rows: rows
    };
  }, saved);
  check('the saved block has one picture and one table', !shape.error && shape.blocks === 1 && shape.hasImg,
    JSON.stringify(shape));
  check('the saved table has two column headers', (shape.heads || []).length === 2,
    JSON.stringify(shape.heads));
  check('the saved headers name the label and the value',
    (shape.heads || []).every((h) => h.scope === 'col') &&
    (shape.heads || []).map((h) => h.text).join('/') === 'Label/Value', JSON.stringify(shape.heads));
  check('the saved table has one row per value', JSON.stringify(shape.rows) ===
    JSON.stringify([['Q1', '120'], ['Q2', '140']]), JSON.stringify(shape.rows));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' chart save checks pass');
process.exit(ok === total ? 0 : 1);
