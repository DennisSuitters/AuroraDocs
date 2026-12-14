// A CSV sheet with more than one data row can make one copy per row. The dialog offers the
// choice, each copy carries its own values, a reference list is not copied, and one undo takes
// every copy back. The plugin API is checked first, then the dialog.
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

const DOC = '<p>Dear {{name}}, order {{order}} is ready.</p>' +
  '<div class="ad-refs"><h2>References</h2><ol><li id="ad-ref-1">One source</li></ol></div>';

const probeFile = path.join(ROOT, '_merge-rows-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>merge rows</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/plugins/merge-fields/aurora-merge-fields.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host"), { plugins: ["merge-fields"] })' +
  '.then(function (ed) { ed.setHTML(' + JSON.stringify(DOC) + '); window.ed = ed; });</script>' +
  '</body></html>');

const CSV = 'name,order\nAda,A-1\nGrace,G-2\nLinus,L-3';

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_merge-rows-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 10000 });

  const api = await p.evaluate((csv) => {
    const plugin = window.ed.getPlugin('merge-fields');
    if (!plugin) return { error: 'no merge-fields plugin' };
    return {
      csv: plugin.rows(csv),
      json: plugin.rows('[{"name":"Ada"},{"name":"Grace"}]'),
      one: plugin.rows('{"name":"Ada"}'),
      hasFillAll: typeof plugin.fillAll === 'function'
    };
  }, CSV);
  check('a CSV sheet gives one row per data row', !api.error && api.csv.length === 3,
    JSON.stringify(api).slice(0, 300));
  check('each CSV row keeps its own values',
    api.csv && api.csv[0].name === 'Ada' && api.csv[1].order === 'G-2' && api.csv[2].name === 'Linus',
    JSON.stringify(api.csv));
  check('a JSON array gives one row per object',
    api.json && api.json.length === 2 && api.json[1].name === 'Grace', JSON.stringify(api.json));
  check('a JSON object is one row', api.one && api.one.length === 1 && api.one[0].name === 'Ada',
    JSON.stringify(api.one));
  check('the plugin has fillAll', api.hasFillAll === true, JSON.stringify(api.hasFillAll));

  const copies = await p.evaluate(() => {
    const ed = window.ed;
    const plugin = ed.getPlugin('merge-fields');
    const stats = plugin.fillAll([
      { name: 'Ada', order: 'A-1' },
      { name: 'Grace', order: 'G-2' },
      { name: 'Linus', order: 'L-3' }
    ]);
    const tpl = document.createElement('template');
    tpl.innerHTML = ed.getHTML();
    const paras = [...tpl.content.querySelectorAll('p')].map((el) => el.textContent);
    return {
      stats,
      paras,
      refs: tpl.content.querySelectorAll('.ad-refs').length,
      breaks: tpl.content.querySelectorAll('hr.page-break').length
    };
  });
  check('every row makes one copy', copies.stats && copies.stats.copies === 3, JSON.stringify(copies.stats));
  const named = copies.paras.filter((text) => /^Dear (Ada|Grace|Linus),/.test(text));
  check('every copy holds its own values',
    named.length === 3 && named[0].indexOf('A-1') >= 0 && named[1].indexOf('G-2') >= 0 &&
    named[2].indexOf('L-3') >= 0 && named.every((text) => text.indexOf('{{') < 0),
    JSON.stringify(named));
  check('the original keeps its placeholders',
    copies.paras[0] === 'Dear {{name}}, order {{order}} is ready.', JSON.stringify(copies.paras[0]));
  check('the original paragraph is still in place',
    copies.paras.filter((text) => text.indexOf('Dear') === 0).length === 4, JSON.stringify(copies.paras));
  check('a copy starts after a page break', copies.breaks === 3, String(copies.breaks));
  check('the reference list is not copied', copies.refs === 1, String(copies.refs));

  const undone = await p.evaluate(() => {
    window.ed.undo();
    const tpl = document.createElement('template');
    tpl.innerHTML = window.ed.getHTML();
    return [...tpl.content.querySelectorAll('p')].map((el) => el.textContent);
  });
  check('one undo removes every copy',
    undone.filter((text) => text.indexOf('Dear') === 0).length === 1 &&
    undone.join('|').indexOf('{{name}}') >= 0, JSON.stringify(undone));

  // The dialog: the checkbox appears for a sheet with more than one row and drives the fill.
  const dialog = await p.evaluate(async (csv) => {
    const ed = window.ed;
    ed.setHTML('<p>Dear {{name}}, order {{order}} is ready.</p>');
    const button = document.querySelector('[data-cmd="mergeData"]');
    if (!button) return { error: 'no fill button' };
    button.click();
    await new Promise((r) => setTimeout(r, 300));
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog' };
    const box = dlg.querySelector('textarea');
    box.value = csv;
    box.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 100));
    const copyRow = dlg.querySelector('.ad-merge-copy');
    const rowBox = copyRow && copyRow.querySelector('input[type="checkbox"]');
    const shown = !!rowBox && copyRow.hidden === false;
    const primary = dlg.querySelector('.aurora-primary');
    if (!primary) return { error: 'no primary button', shown };
    primary.click();
    await new Promise((r) => setTimeout(r, 500));
    const tpl = document.createElement('template');
    tpl.innerHTML = ed.getHTML();
    const paras = [...tpl.content.querySelectorAll('p')].map((el) => el.textContent);
    return { shown, paras, closed: document.querySelectorAll('dialog[open]').length };
  }, CSV);
  check('the dialog shows the copy choice for a sheet with three rows',
    !dialog.error && dialog.shown === true, JSON.stringify(dialog).slice(0, 300));
  check('the fill button adds a copy per row', dialog.paras &&
    dialog.paras.filter((text) => /^Dear (Ada|Grace|Linus),/.test(text)).length === 3,
    JSON.stringify(dialog.paras));
  check('the dialog closes after the fill', dialog.closed === 0, String(dialog.closed));

  const single = await p.evaluate(async () => {
    const ed = window.ed;
    ed.setHTML('<p>Dear {{name}}, order {{order}} is ready.</p>');
    document.querySelector('[data-cmd="mergeData"]').click();
    await new Promise((r) => setTimeout(r, 300));
    const dlg = document.querySelector('dialog[open]');
    const box = dlg.querySelector('textarea');
    box.value = 'name,order\nAda,A-1';
    box.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 100));
    const copyRow = dlg.querySelector('.ad-merge-copy');
    const shown = !!(copyRow && copyRow.querySelector('input[type="checkbox"]')) && copyRow.hidden === false;
    dlg.querySelector('.aurora-primary').click();
    await new Promise((r) => setTimeout(r, 400));
    const tpl = document.createElement('template');
    tpl.innerHTML = ed.getHTML();
    return { shown, paras: [...tpl.content.querySelectorAll('p')].map((el) => el.textContent) };
  });
  check('a sheet with one row hides the copy choice', single.shown === false, JSON.stringify(single));
  check('a sheet with one row fills in place',
    single.paras && single.paras.length === 1 && single.paras[0].indexOf('Ada') >= 0,
    JSON.stringify(single.paras));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' merge rows checks pass');
process.exit(ok === total ? 0 : 1);
