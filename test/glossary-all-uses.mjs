// The glossary dialog can mark every use of one term, not only the first: each whole-word use in
// plain text gets the definition, a heading stays plain, a second pass adds nothing, and one undo
// removes the whole pass.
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

const DEF = 'A machine that turns fuel into motion.';
const probeFile = path.join(ROOT, '_glossary-all-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>glossary all uses</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"><h2>Engine notes</h2>' +
  '<p>The engine turns. A second engine follows. The third engine stops.</p></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/plugins/glossary/aurora-glossary.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host"), { plugins: ["glossary"] })' +
  '.then(function (ed) { window.ed = ed; });</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_glossary-all-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 10000 });

  // The dialog button marks every use, not only the first.
  const marked = await p.evaluate(async (DEF) => {
    const ed = window.ed;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const before = ed.editable.textContent.replace(/\s+/g, ' ').trim();
    document.querySelector('[data-cmd="glossary"]').click();
    await sleep(250);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog opened' };
    const term = dlg.querySelector('input[type="text"]');
    const def = dlg.querySelector('textarea');
    if (!term || !def) return { error: 'the dialog has no term or definition field' };
    term.value = 'engine';
    term.dispatchEvent(new Event('input', { bubbles: true }));
    def.value = DEF;
    def.dispatchEvent(new Event('input', { bubbles: true }));
    const button = [...dlg.querySelectorAll('button')]
      .find((el) => el.textContent === 'Mark all uses');
    if (!button) return { error: 'no "Mark all uses" button' };
    button.click();
    await sleep(500);
    const spans = [...ed.editable.querySelectorAll('span.ad-term')];
    return {
      count: spans.length,
      texts: spans.map((el) => el.textContent),
      titles: spans.map((el) => el.getAttribute('title')),
      inHeading: ed.editable.querySelectorAll('h2 span.ad-term').length,
      after: ed.editable.textContent.replace(/\s+/g, ' ').trim(),
      before: before
    };
  }, DEF);
  check('the dialog has a "Mark all uses" button', !marked.error, JSON.stringify(marked));
  check('every plain use is marked', marked.count === 3, JSON.stringify(marked.texts));
  check('each mark is the term itself', (marked.texts || []).every((t) => t === 'engine'),
    JSON.stringify(marked.texts));
  check('the heading keeps its term plain', marked.inHeading === 0, String(marked.inHeading));
  check('every mark carries the definition',
    (marked.titles || []).length === 3 && marked.titles.every((t) => t === DEF), JSON.stringify(marked.titles));
  check('the text itself does not change', marked.before === marked.after, marked.after);

  // A second pass over the same text adds nothing, and one undo removes the whole first pass.
  const again = await p.evaluate(async (DEF) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    // Start from plain text: take the dialog's pass back first.
    window.ed.undo();
    await sleep(250);
    const plugin = window.ed.getPlugin('glossary');
    const plain = window.ed.editable.querySelectorAll('span.ad-term').length;
    const first = plugin.markAll('engine', DEF);
    const afterFirst = window.ed.editable.querySelectorAll('span.ad-term').length;
    const second = plugin.markAll('engine', DEF);
    const afterSecond = window.ed.editable.querySelectorAll('span.ad-term').length;
    window.ed.undo();
    await sleep(250);
    return {
      plain: plain,
      first: first,
      second: second,
      afterFirst: afterFirst,
      afterSecond: afterSecond,
      undone: window.ed.editable.querySelectorAll('span.ad-term').length
    };
  }, DEF);
  check('the API starts from plain text', again.plain === 0, JSON.stringify(again));
  check('the API marks every use and reports the count', again.first === 3, JSON.stringify(again));
  check('a second pass adds nothing', again.second === 0 && again.afterSecond === 3, JSON.stringify(again));
  check('one undo removes the whole pass', again.undone === 0, String(again.undone));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' glossary all-uses checks pass');
process.exit(ok === total ? 0 : 1);
