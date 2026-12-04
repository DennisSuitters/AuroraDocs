// Large-document budgets: 50,000 words (1,000 paragraphs) through the paths a big document hits.
// Budgets are deliberately loose — three to five times the measurement on the development
// machine — so machine variance does not fail the check while a real regression does.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUDGET = {
  setHTML: 6000,
  getHTML: 3000,
  docxExport: 20000,
  outline: 3000,
  historyUndo: 1500
};
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

const pageFile = path.join(ROOT, '_perf-large-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>large</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="host"></div>
<script src="/js/auroradocs.js"></script>
<script src="/js/aurora-format.js"></script>
<script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-tables.js"></script>
<script src="/js/aurora-col-resize.js"></script>
<script src="/js/aurora-ui.js"></script>

<script src="/js/aurorabox.min.js"></script>
<script src="/js/aurora-modals.js"></script>
<script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script src="/plugins/outline/aurora-outline.js"></script>
<script src="/plugins/docx/aurora-docx.js"></script>
<script>
window.ready = AuroraDocs.create('#host', { id: 'large', iconPath: '/icons/', langPath: '/lang/', plugins: ['outline', 'docx'] })
  .then(function (ed) { window.ed = ed; return true; });
window.bigDocument = function (paragraphs, wordsPer) {
  var out = '';
  for (var i = 0; i < paragraphs; i++) {
    var text = [];
    for (var w = 0; w < wordsPer; w++) text.push('word' + ((i * wordsPer + w) % 97));
    out += (i % 25 === 0 ? '<h2>Section ' + (i / 25 + 1) + '</h2>' : '') + '<p>' + text.join(' ') + '</p>';
  }
  return out;
};
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_perf-large-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const result = await p.evaluate(async () => {
    const ed = window.ed;
    const html = window.bigDocument(1000, 50);
    const words = html.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length;

    let t = performance.now();
    ed.setHTML(html);
    const setHTML = performance.now() - t;
    const paragraphs = ed.editable.querySelectorAll('p').length;
    const headings = ed.editable.querySelectorAll('h2').length;

    t = performance.now();
    const saved = ed.getHTML();
    const getHTML = performance.now() - t;

    t = performance.now();
    const buf = await ed.getPlugin('docx').exportBuffer({ gate: 'off' });
    const docxExport = performance.now() - t;

    t = performance.now();
    ed.getPlugin('outline').open();
    const outline = performance.now() - t;
    const outlineItems = ed.root.querySelectorAll('.aurora-outline-item').length;

    t = performance.now();
    ed._pushHistory();
    ed.editable.querySelector('p').textContent = 'changed text';
    ed._pushHistory();
    ed.undo();
    const historyUndo = performance.now() - t;

    return {
      words, paragraphs, headings, outlineItems, savedBytes: saved.length, docxBytes: buf.length,
      timings: { setHTML, getHTML, docxExport, outline, historyUndo }
    };
  });

  const t = result.timings;
  console.log('  measured: ' + Object.keys(t).map((k) => k + ' ' + Math.round(t[k]) + 'ms').join(', '));
  check('the 50k-word document loads completely', result.words >= 49000 && result.paragraphs === 1000 && result.headings === 40,
    JSON.stringify({ words: result.words, paragraphs: result.paragraphs, headings: result.headings }));
  check(`setting 1,000 paragraphs stays under ${BUDGET.setHTML}ms`, t.setHTML < BUDGET.setHTML, Math.round(t.setHTML) + 'ms');
  check(`saving that document stays under ${BUDGET.getHTML}ms`, t.getHTML < BUDGET.getHTML && result.savedBytes > 200000,
    Math.round(t.getHTML) + 'ms, ' + result.savedBytes + ' bytes');
  check(`exporting it to .docx stays under ${BUDGET.docxExport}ms`, t.docxExport < BUDGET.docxExport && result.docxBytes > 50000,
    Math.round(t.docxExport) + 'ms, ' + result.docxBytes + ' bytes');
  check(`the outline of 40 headings renders under ${BUDGET.outline}ms`, t.outline < BUDGET.outline && result.outlineItems >= 40,
    Math.round(t.outline) + 'ms, ' + result.outlineItems + ' items');
  check(`undo on a large document stays under ${BUDGET.historyUndo}ms`, t.historyUndo < BUDGET.historyUndo, Math.round(t.historyUndo) + 'ms');
  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} large-document budget checks pass`);
process.exit(ok === total ? 0 : 1);
