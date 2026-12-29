// The lorem ipsum plugin inserts placeholder paragraphs: the dialog asks for a count, the text
// starts with the classic opener, the count stays between 1 and 30, and one undo takes the whole
// insert back.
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

const probeFile = path.join(ROOT, '_lorem-ipsum-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>lorem ipsum</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"><p>Start</p></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/dist/plugins/lorem-ipsum/aurora-lorem-ipsum.min.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host"), { plugins: ["lorem-ipsum"] })' +
  '.then(function (ed) { window.ed = ed; });</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_lorem-ipsum-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 10000 });

  // The API text: the first paragraph opens with the classic words and the count is clamped.
  const api = await p.evaluate(() => {
    const plugin = window.ed.getPlugin('lorem-ipsum');
    const two = plugin.paragraphs(2);
    return {
      two: two,
      html: plugin.html(2),
      low: plugin.paragraphs(0).length,
      high: plugin.paragraphs(99).length
    };
  });
  check('two paragraphs come back as two strings', api.two.length === 2, JSON.stringify(api.two));
  check('the first paragraph starts with the classic opener',
    /^Lorem ipsum dolor sit amet, consectetur adipiscing elit\./.test(api.two[0]), api.two[0] && api.two[0].slice(0, 60));
  check('every paragraph is a sentence that ends with a full stop',
    api.two.every((text) => /\.$/.test(text) && text.length > 40), JSON.stringify(api.two.map((t) => t.length)));
  check('the two paragraphs differ', api.two[0] !== api.two[1]);
  check('the markup is plain paragraphs', api.html === '<p>' + api.two[0] + '</p><p>' + api.two[1] + '</p>',
    api.html.slice(0, 80));
  check('the count stays between 1 and 30', api.low === 1 && api.high === 30, api.low + ' / ' + api.high);

  // The dialog opens with the default count and inserts what it says.
  const dialog = await p.evaluate(async () => {
    const button = document.querySelector('[data-cmd="loremIpsum"]');
    if (!button) return { error: 'no lorem ipsum button' };
    button.click();
    await new Promise((r) => setTimeout(r, 250));
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog opened' };
    const input = dlg.querySelector('input[type="number"]');
    if (!input) return { error: 'the dialog has no count field' };
    const initial = input.value;
    input.value = '2';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    dlg.querySelector('.aurora-primary').click();
    await new Promise((r) => setTimeout(r, 400));
    const tpl = document.createElement('template');
    tpl.innerHTML = window.ed.getHTML();
    const all = [...tpl.content.querySelectorAll('p')].map((el) => el.textContent.trim());
    return { initial: initial, all: all };
  });
  check('the dialog opens with the default count', dialog.initial === '3', String(dialog.initial));
  check('the dialog does not report an error', !dialog.error, JSON.stringify(dialog));
  const added = (dialog.all || []).filter((text) => text !== 'Start' && text !== '');
  check('the chosen count of paragraphs is inserted', added.length === 2, JSON.stringify(dialog.all));
  check('only the first inserted paragraph carries the opener',
    added.filter((text) => /^Lorem ipsum/.test(text)).length === 1, JSON.stringify(added));
  check('the paragraph that was on the page is still there',
    (dialog.all || []).includes('Start'), JSON.stringify(dialog.all));

  // One undo: the whole insert goes back, not one paragraph of it.
  const undone = await p.evaluate(async () => {
    window.ed.undo();
    await new Promise((r) => setTimeout(r, 150));
    const tpl = document.createElement('template');
    tpl.innerHTML = window.ed.getHTML();
    return [...tpl.content.querySelectorAll('p')].map((el) => el.textContent.trim());
  });
  check('one undo removes every inserted paragraph',
    undone.filter((text) => text !== '').join('|') === 'Start', JSON.stringify(undone));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' lorem ipsum checks pass');
process.exit(ok === total ? 0 : 1);
