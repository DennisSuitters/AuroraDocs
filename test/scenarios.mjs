// Real-document scenarios: typing in a long document, pasting a large table, and saving and
// reloading a 1 MB document. These are budgets, not benchmarks: generous enough not to fail on a
// slow machine, tight enough to catch a change that turns an edit into a full-document rewrite.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const pageFile = path.join(ROOT, '_scenarios-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>scenarios</title>
<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body><div id="host"></div>
<script src="/dist/auroradocs.min.js"></script>
<script src="/js/aurora-sanitize.js"></script>
<script>
window.setup = function () {
  var paras = '';
  for (var i = 0; i < 200; i++) {
    paras += '<h2>Section ' + i + '</h2><p>Paragraph ' + i + ' with <strong>bold</strong>, <em>italic</em> and a <a href="https://example.com/' + i + '">link</a>. ' +
      'The quick brown fox jumps over the lazy dog, again and again, so the document has realistic length. </p>';
  }
  return AuroraDocs.create('#host', { iconPath: '/icons/', langPath: '/lang/', initialContent: paras, save: { url: null } });
};
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_scenarios-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => typeof window.setup === 'function', null, { timeout: 15000 });
  const created = await p.evaluate(async () => {
    window.ed = await window.setup();
    return { length: window.ed.getHTML().length, paragraphs: window.ed.editable.querySelectorAll('p').length };
  });
  check('a 200-section document loads', created.paragraphs >= 200, JSON.stringify(created));

  // Typing: real key events, so the browser's own insertion path is measured, not a simulation.
  const text = 'Typing latency measured on a long document, sixty characters.';
  await p.evaluate(() => {
    const ed = window.ed;
    const first = ed.editable.querySelector('p');
    const range = document.createRange();
    range.selectNodeContents(first);
    range.collapse(false);
    const sel = window.getSelection();
    sel.removeAllRanges(); sel.addRange(range);
    ed.focus();
  });
  const started = Date.now();
  await p.keyboard.type(text, { delay: 0 });
  const typingMs = Date.now() - started;
  const typed = await p.evaluate((needle) => window.ed.getHTML().includes(needle), text.slice(0, 24));
  const perKey = typingMs / text.length;
  check('typing lands in the document', typed);
  check('each keystroke stays under 60 ms including automation overhead', perKey < 60, perKey.toFixed(1) + ' ms/key over ' + text.length + ' keys');

  // A big table is the worst case for the sanitiser and the block walker.
  const table = await p.evaluate(() => {
    const rows = [];
    for (let i = 0; i < 5000; i++) rows.push('<tr><td>Row ' + i + '</td><td>' + (i * 2) + '</td><td>cell</td></tr>');
    const html = '<table><tbody>' + rows.join('') + '</tbody></table>';
    const ed = window.ed;
    const start = performance.now();
    ed.setHTML(html);
    const ms = performance.now() - start;
    const out = ed.getHTML();
    return { ms, rows: (out.match(/<tr>/g) || []).length, length: out.length };
  });
  check('a 5,000-row table is kept whole', table.rows === 5000, String(table.rows));
  check('a 5,000-row table loads under 5 s', table.ms < 5000, table.ms.toFixed(0) + ' ms for ' + Math.round(table.length / 1024) + ' KB');

  // A 1 MB document through set -> get -> set, which is what a save and reload does.
  const big = await p.evaluate(() => {
    const ed = window.ed;
    const chunk = '<p>' + 'AuroraDocs performance paragraph. '.repeat(12) + '</p>';
    const html = '<h1>Large document</h1>' + chunk.repeat(Math.ceil(1024 * 1024 / chunk.length));
    let start = performance.now();
    ed.setHTML(html);
    const loadMs = performance.now() - start;
    start = performance.now();
    const out = ed.getHTML();
    const sanitizeMs = performance.now() - start;
    start = performance.now();
    ed.setHTML(out);
    const reloadMs = performance.now() - start;
    return { bytes: out.length, loadMs, sanitizeMs, reloadMs, text: ed.getText() };
  });
  check('a 1 MB document round-trips with its text', big.bytes > 1000000 && /AuroraDocs performance paragraph/.test(big.text), JSON.stringify({ bytes: big.bytes, text: big.text.slice(0, 40) }));
  check('a 1 MB document loads under 5 s', big.loadMs < 5000, big.loadMs.toFixed(0) + ' ms');
  check('a 1 MB document saves under 5 s', big.sanitizeMs < 5000, big.sanitizeMs.toFixed(0) + ' ms');
  check('a 1 MB document reloads under 5 s', big.reloadMs < 5000, big.reloadMs.toFixed(0) + ' ms');
  check('the page reported no errors', errs.length === 0, errs.slice(0, 2).join(' | '));
} finally {
  try { fs.unlinkSync(pageFile); } catch (e) {}
}

console.log(ok + '/' + total + ' scenario checks pass');
await b.close();
process.exit(ok === total ? 0 : 1);
