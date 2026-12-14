// The chart plugin edits the picture it finds at the caret: the dialog opens with the saved
// type, title, rows and alt text, and confirming replaces that one picture (and its data table)
// where it stands. One undo puts the old chart back.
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

const probeFile = path.join(ROOT, '_chart-edit-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>chart edit</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"><h2>Sales</h2><p>Text.</p></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/plugins/chart/aurora-chart.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host"), { plugins: ["chart"] })' +
  '.then(function (ed) { window.ed = ed; });</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_chart-edit-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 10000 });

  // Insert a chart through the dialog, with the numbers kept as a table beside the picture.
  const inserted = await p.evaluate(async () => {
    const ed = window.ed;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    document.querySelector('[data-cmd="chart"]').click();
    await sleep(250);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog opened' };
    const inputs = dlg.querySelectorAll('input[type="text"]');
    const title = inputs[0];
    const data = dlg.querySelector('textarea');
    if (!title || !data) return { error: 'the dialog has no title or data field' };
    title.value = 'Sales';
    title.dispatchEvent(new Event('input', { bubbles: true }));
    data.value = 'Q1, 120\nQ2, 140\nQ3, 110';
    data.dispatchEvent(new Event('input', { bubbles: true }));
    const box = dlg.querySelector('input[type="checkbox"]');
    box.checked = true;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    const primary = dlg.querySelector('.aurora-primary');
    const label = primary.textContent;
    primary.click();
    await sleep(600);
    const live = ed.editable.querySelectorAll('img.ad-chart-img');
    const tpl = document.createElement('template');
    tpl.innerHTML = ed.getHTML();
    const saved = tpl.content.querySelector('img.ad-chart-img');
    let savedTitle = null;
    try { savedTitle = saved ? JSON.parse(saved.getAttribute('title')) : null; } catch (e) { savedTitle = null; }
    return {
      label: label,
      live: live.length,
      src: saved ? String(saved.getAttribute('src')) : '',
      title: savedTitle,
      tables: tpl.content.querySelectorAll('table.ad-chart-data').length
    };
  });
  check('the chart dialog inserts one picture', inserted.live === 1, JSON.stringify(inserted));
  check('the data is a PNG picture, not inline markup',
    String(inserted.src).indexOf('data:image/png;base64,') === 0, String(inserted.src).slice(0, 40));
  check('the picture keeps its title and rows', inserted.title && inserted.title.title === 'Sales' &&
    inserted.title.rows.length === 3 && inserted.title.rows[0].value === 120, JSON.stringify(inserted.title));
  check('the numbers sit beside it as a table', inserted.tables === 1, String(inserted.tables));
  check('a new chart says "Insert chart"', inserted.label === 'Insert chart', inserted.label);

  // The chart button on the picture opens it for editing, with its saved values.
  const edited = await p.evaluate(async () => {
    const ed = window.ed;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const img = ed.editable.querySelector('img.ad-chart-img');
    const range = document.createRange();
    range.selectNode(img);
    ed._setSelectionRange(range);
    document.querySelector('[data-cmd="chart"]').click();
    await sleep(300);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'the picture did not open a dialog' };
    const inputs = dlg.querySelectorAll('input[type="text"]');
    const title = inputs[0];
    const data = dlg.querySelector('textarea');
    const primary = dlg.querySelector('.aurora-primary');
    const box = dlg.querySelector('input[type="checkbox"]');
    const state = {
      label: primary.textContent,
      title: title.value,
      first: data.value.split('\n')[0],
      checked: box.checked
    };
    title.value = 'Sales 2024';
    title.dispatchEvent(new Event('input', { bubbles: true }));
    data.value = 'Q1, 150\nQ2, 140\nQ3, 110';
    data.dispatchEvent(new Event('input', { bubbles: true }));
    primary.click();
    await sleep(600);
    const live = ed.editable.querySelectorAll('img.ad-chart-img');
    const tpl = document.createElement('template');
    tpl.innerHTML = ed.getHTML();
    const saved = tpl.content.querySelector('img.ad-chart-img');
    let savedTitle = null;
    try { savedTitle = saved ? JSON.parse(saved.getAttribute('title')) : null; } catch (e) { savedTitle = null; }
    const rows = tpl.content.querySelectorAll('table.ad-chart-data tbody tr');
    return {
      state: state,
      live: live.length,
      title: savedTitle && savedTitle.title,
      value: savedTitle && savedTitle.rows[0].value,
      alt: saved ? saved.getAttribute('alt') : '',
      tables: tpl.content.querySelectorAll('table.ad-chart-data').length,
      cell: rows[0] ? rows[0].children[1].textContent : ''
    };
  });
  check('the chart button on a picture opens it for editing', !edited.error && edited.state, JSON.stringify(edited));
  check('the edit dialog says "Update chart"', edited.state && edited.state.label === 'Update chart',
    edited.state && edited.state.label);
  check('the saved title and rows fill the dialog', edited.state && edited.state.title === 'Sales' &&
    edited.state.first === 'Q1, 120', JSON.stringify(edited.state));
  check('the table box is already ticked for a chart block', edited.state && edited.state.checked === true,
    edited.state && String(edited.state.checked));
  check('confirming replaces the same picture', edited.live === 1, String(edited.live));
  check('the new title is on the picture', edited.title === 'Sales 2024', String(edited.title));
  check('the new value is on the picture', edited.value === 150, String(edited.value));
  check('the alt text names the new title', String(edited.alt).indexOf('Sales 2024') === 0, String(edited.alt));
  check('the data table shows the new value', edited.cell === '150' && edited.tables === 1,
    edited.cell + ' / ' + edited.tables);

  // One undo: the chart goes back to the picture it was before the edit.
  const undone = await p.evaluate(async () => {
    window.ed.undo();
    await new Promise((r) => setTimeout(r, 250));
    const tpl = document.createElement('template');
    tpl.innerHTML = window.ed.getHTML();
    const saved = tpl.content.querySelector('img.ad-chart-img');
    let parsed = null;
    try { parsed = saved ? JSON.parse(saved.getAttribute('title')) : null; } catch (e) { parsed = null; }
    return {
      live: window.ed.editable.querySelectorAll('img.ad-chart-img').length,
      title: parsed && parsed.title,
      value: parsed && parsed.rows[0].value
    };
  });
  check('one undo brings the old chart back',
    undone.live === 1 && undone.title === 'Sales' && undone.value === 120, JSON.stringify(undone));

  // A chart that sits in a paragraph must not gain a div inside it: the block goes after the
  // paragraph, which keeps its text and loses only the picture.
  const wrapped = await p.evaluate(async () => {
    const ed = window.ed;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const src = ed.editable.querySelector('img.ad-chart-img').getAttribute('src');
    const title = JSON.stringify({ type: 'bar', title: '', rows: [{ label: 'Q1', value: 5 }] });
    ed.setHTML('<p>Text <img class="ad-chart-img" alt="A chart" src="' + src + '" title=\'' +
      title + '\'> after.</p>');
    const img = ed.editable.querySelector('img.ad-chart-img');
    const range = document.createRange();
    range.selectNode(img);
    ed._setSelectionRange(range);
    document.querySelector('[data-cmd="chart"]').click();
    await sleep(250);
    const dlg = document.querySelector('dialog[open]');
    const box = dlg.querySelector('input[type="checkbox"]');
    const checkedBefore = box.checked;
    box.checked = true;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    dlg.querySelector('.aurora-primary').click();
    await sleep(500);
    const tpl = document.createElement('template');
    tpl.innerHTML = ed.getHTML();
    const block = tpl.content.querySelector('div.ad-chart-block');
    const p = tpl.content.querySelector('p');
    return {
      checkedBefore: checkedBefore,
      blocks: tpl.content.querySelectorAll('div.ad-chart-block').length,
      nested: !!tpl.content.querySelector('p div.ad-chart-block'),
      images: tpl.content.querySelectorAll('img.ad-chart-img').length,
      tables: tpl.content.querySelectorAll('table.ad-chart-data').length,
      inBlock: !!(block && block.querySelector('img.ad-chart-img')),
      text: p ? p.textContent.trim() : ''
    };
  });
  check('a chart in a paragraph starts without a table', wrapped.checkedBefore === false,
    JSON.stringify(wrapped));
  check('adding a table moves the picture to a block beside the paragraph',
    wrapped.blocks === 1 && wrapped.inBlock && wrapped.nested === false &&
    wrapped.images === 1 && wrapped.tables === 1, JSON.stringify(wrapped));
  check('the paragraph keeps its text', wrapped.text.indexOf('Text') === 0, wrapped.text);

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' chart edit checks pass');
process.exit(ok === total ? 0 : 1);
