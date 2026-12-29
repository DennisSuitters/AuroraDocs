// The chart data box takes pasted CSV: a header row, quoted labels and a tab, comma or semicolon
// between the cells. This checks the parse through the real dialog, the alt text option and the
// contrast of the default palette, because a colour that fails 4.5:1 makes the values hard to read.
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

// The palette is in the plugin source, so read the values that actually ship.
const source = fs.readFileSync(path.join(ROOT, 'plugins/chart/aurora-chart.js'), 'utf8');
const found = /var COLORS = \[([^\]]+)\]/.exec(source);
const palette = found ? found[1].split(',').map((s) => s.trim().replace(/^'|'$/g, '')) : [];
const luminance = (hex) => {
  const parts = hex.slice(1).match(/../g).map((h) => parseInt(h, 16) / 255)
    .map((v) => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2];
};
const contrast = (hex) => 1.05 / (luminance(hex) + 0.05);
check('the default palette has five colours', palette.length === 5, JSON.stringify(palette));
check('every default colour is 4.5:1 or better against white',
  palette.every((hex) => /^#[0-9a-f]{6}$/i.test(hex) && contrast(hex) >= 4.5),
  palette.map((hex) => hex + ' ' + contrast(hex).toFixed(2)).join(', '));

const probeFile = path.join(ROOT, '_chart-csv-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>chart csv</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/dist/plugins/chart/aurora-chart.min.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host"), { plugins: ["chart"],' +
  ' pluginOptions: { chart: { alt: "Sales by quarter" } } })' +
  '.then(function (ed) { window.ed = ed; });</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_chart-csv-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 10000 });

  const run = async (text) => p.evaluate(async (value) => {
    const ed = window.ed;
    const button = [...document.querySelectorAll('[data-cmd="chart"]')].pop();
    if (!button) return { error: 'no chart button' };
    button.click();
    await new Promise((r) => setTimeout(r, 250));
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog opened' };
    const data = dlg.querySelector('textarea');
    const box = dlg.querySelector('.aurora-field-check input[type="checkbox"]');
    const alt = dlg.querySelector('input[type="text"][id$="-alt"]');
    if (!data || !box) return { error: 'dialog is missing the data box or the table box' };
    data.value = value;
    data.dispatchEvent(new Event('input', { bubbles: true }));
    if (!box.checked) box.click();
    if (alt) { alt.value = 'From the dialog'; alt.dispatchEvent(new Event('input', { bubbles: true })); }
    dlg.querySelector('.aurora-primary').click();
    await new Promise((r) => setTimeout(r, 400));
    return { alt: alt ? alt.value : null, checked: box.checked };
  }, text);

  const first = await run('Month,Value\n"Q1, north",120\nQ2,140');
  check('the dialog reads a CSV with a header row', !first.error, JSON.stringify(first));

  const shape = await p.evaluate(() => {
    const tpl = document.createElement('template');
    tpl.innerHTML = window.ed.getHTML();
    const tables = [...tpl.content.querySelectorAll('table.ad-chart-data')];
    const table = tables[tables.length - 1];
    const img = [...tpl.content.querySelectorAll('img.ad-chart-img')].pop();
    return {
      tables: tables.length,
      rows: table ? [...table.querySelectorAll('tbody tr')].map((tr) =>
        [...tr.children].map((td) => td.textContent.trim())) : null,
      alt: img ? img.getAttribute('alt') : null
    };
  });
  check('the chart is inserted with its data table', shape.tables === 1, JSON.stringify(shape.tables));
  check('the header row is not a data row, and the quoted label keeps its comma',
    JSON.stringify(shape.rows) === JSON.stringify([['Q1, north', '120'], ['Q2', '140']]),
    JSON.stringify(shape.rows));
  check('the alt text from the option replaces the generated one', shape.alt === 'From the dialog',
    String(shape.alt));

  // A fresh page for the second file: at the same caret the insert replaces the block.
  await p.goto(BASE + '/_chart-csv-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 10000 });
  await run('A;10\nB;20');
  const semi = await p.evaluate(() => {
    const tpl = document.createElement('template');
    tpl.innerHTML = window.ed.getHTML();
    const tables = [...tpl.content.querySelectorAll('table.ad-chart-data')];
    const table = tables[tables.length - 1];
    return table ? [...table.querySelectorAll('tbody tr')].map((tr) =>
      [...tr.children].map((td) => td.textContent.trim())) : null;
  });
  check('a semicolon file reads the same way', JSON.stringify(semi) ===
    JSON.stringify([['A', '10'], ['B', '20']]), JSON.stringify(semi));

  // A bare number is not a value by itself: the dialog says what a line needs, and names the
  // label when a later value is not a number.
  const messages = await p.evaluate(async () => {
    const ed = window.ed;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    ed.setHTML('<p>Chart messages.</p>');
    [...document.querySelectorAll('[data-cmd="chart"]')].pop().click();
    await sleep(250);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog opened' };
    const data = dlg.querySelector('textarea');
    const primary = dlg.querySelector('.aurora-primary');
    const alert = dlg.querySelector('[role="alert"]');
    const describedBy = data.getAttribute('aria-describedby');
    const hint = describedBy ? document.getElementById(describedBy) : null;
    const out = { hint: hint ? hint.textContent : '' };
    const submit = async (value) => {
      data.value = value;
      primary.click();
      await sleep(150);
      return { open: !!document.querySelector('dialog[open]'), message: alert ? alert.textContent : '' };
    };
    out.single = await submit('120');
    const ref = document.createElement('p');
    ref.className = 'aurora-field-error';
    dlg.querySelector('.aurora-dialog-body').appendChild(ref);
    const want = getComputedStyle(ref);
    const got = getComputedStyle(alert);
    const hr = hint ? hint.getBoundingClientRect() : null;
    const er = alert ? alert.getBoundingClientRect() : null;
    out.place = {
      errorClass: alert ? alert.className : '',
      styled: got.color === want.color && got.fontSize === want.fontSize,
      hintLeft: hr ? Math.round(hr.left) : null,
      errorLeft: er ? Math.round(er.left) : null,
      hintBottom: hr ? Math.round(hr.bottom) : null,
      errorTop: er ? Math.round(er.top) : null,
      afterHint: !!(hint && alert && hint.nextElementSibling === alert),
      inField: !!(alert && hint && alert.parentNode === hint.parentNode && alert.closest('.aurora-field')),
      hidden: alert ? alert.hidden : null,
      ariaInvalid: data.getAttribute('aria-invalid'),
      ariaError: !!(alert && data.getAttribute('aria-errormessage') === alert.id),
      described: (data.getAttribute('aria-describedby') || '').split(/\s+/),
      hintId: hint ? hint.id : '',
      errorId: alert ? alert.id : ''
    };
    ref.remove();
    out.badNumber = await submit('Q1, 120\nQ2, nope');
    await submit('Q1, 120');
    await sleep(400);
    out.images = ed.editable.querySelectorAll('img.ad-chart-img').length;
    return out;
  });
  check('the chart dialog explains the one-label-one-number-per-line format',
    /One label and one number per line/.test(messages.hint) && /Q1, 120/.test(messages.hint)
      && /20 rows/.test(messages.hint), JSON.stringify(messages));
  check('a bare number asks for a label and number instead of calling it a bad number',
    messages.single && messages.single.open && /One label and one number per line/.test(messages.single.message)
      && !/not a number/i.test(messages.single.message), JSON.stringify(messages.single));
  check('a bad value names the row label',
    messages.badNumber && messages.badNumber.open && /Q2/.test(messages.badNumber.message)
      && /not a number/i.test(messages.badNumber.message), JSON.stringify(messages.badNumber));
  check('the chart error uses the field error style and sits under the hint',
    messages.place && /(^|\s)aurora-field-error(\s|$)/.test(messages.place.errorClass)
      && messages.place.styled && !messages.place.hidden && messages.place.afterHint
      && messages.place.inField && messages.place.errorTop >= messages.place.hintBottom
      && messages.place.errorLeft === messages.place.hintLeft,
    JSON.stringify(messages.place));
  check('the chart error marks the data box invalid for screen readers',
    messages.place && messages.place.ariaInvalid === 'true' && messages.place.ariaError
      && messages.place.errorId && messages.place.described.includes(messages.place.hintId)
      && messages.place.described.includes(messages.place.errorId)
      && messages.place.described.length === 2,
    JSON.stringify(messages.place));
  check('valid rows still insert the chart', messages.images === 1, String(messages.images));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' chart csv checks pass');
process.exit(ok === total ? 0 : 1);
