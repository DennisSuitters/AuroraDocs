// Large-document budgets: 50,000 words (1,000 paragraphs) and 100,000 words (2,000 paragraphs)
// through the paths a big document hits, including typing in the middle of a long document,
// pasting a large chunk, saving (getHTML plus sanitise), creating an editor with large initial
// content, exporting and outline work.
//
// Budgets are deliberately loose — three to five times the measurement on the development
// machine — so machine variance does not fail the check while a real regression does. The
// timings are also recorded in a JSON file (perf-large-latest.json by default, PERF_LARGE_OUT to
// change it) with the same environment block as test/perf-budget.mjs, so scripts/perf-summary.mjs
// (or scripts/perf-large-summary.mjs) can compare the trend across runs.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUDGET = {
  setHTML50k: 1500,
  getHTML50k: 800,
  save50k: 800,
  type50k: 150,
  createInitial50k: 1500,
  paste200p: 800,
  docxExport: 3000,
  outline: 500,
  historyUndo: 500,
  setHTML100k: 3000,
  getHTML100k: 1500,
  save100k: 1500,
  type100k: 200
};
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};
const METRICS = {};
const metric = (name, value) => {
  METRICS[name] = Math.round(value * 100) / 100;
  return METRICS[name];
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

let result = null;
try {
  await p.goto(BASE + '/_perf-large-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  result = await p.evaluate(async () => {
    const ed = window.ed;
    const html50 = window.bigDocument(1000, 50);
    const html100 = window.bigDocument(2000, 50);
    const wordsOf = (html) => html.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length;
    const round = (ms) => Math.round(ms * 100) / 100;

    // A single typed character goes through the editor's input listener and afterEdit(), the
    // same synchronous path a real keystroke takes.
    const typeAt = (paragraph, atStart) => {
      const runs = [];
      for (let i = 0; i < 5; i++) {
        ed.focus();
        const r = document.createRange();
        r.selectNodeContents(paragraph);
        r.collapse(!!atStart);
        const sel = getSelection();
        sel.removeAllRanges();
        sel.addRange(r);
        ed._setSelectionRange(r);
        const text = document.createTextNode('x');
        const t0 = performance.now();
        if (atStart && paragraph.firstChild) paragraph.insertBefore(text, paragraph.firstChild);
        else paragraph.appendChild(text);
        ed.editable.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: 'x' }));
        runs.push(performance.now() - t0);
        text.remove();
      }
      runs.sort((a, b) => a - b);
      return round(runs[2]); // median of five
    };

    // Save is the HTML serialisation plus the server-side-equivalent sanitise pass.
    const saveTiming = () => {
      const t0 = performance.now();
      const html = ed.getHTML();
      const clean = AuroraDocs.sanitize(html, {});
      const ms = performance.now() - t0;
      return { ms: round(ms), bytes: html.length, cleanBytes: clean.length };
    };

    // 50k-word document: load, type, save, export, outline, undo.
    let t = performance.now();
    ed.setHTML(html50);
    const setHTML50 = performance.now() - t;
    const paragraphs = ed.editable.querySelectorAll('p').length;
    const headings = ed.editable.querySelectorAll('h2').length;

    t = performance.now();
    const saved = ed.getHTML();
    const getHTML50 = performance.now() - t;

    const paragraphs50 = [...ed.editable.querySelectorAll('p')];
    const middle50 = paragraphs50[Math.floor(paragraphs50.length / 2)];
    const typeMiddle50 = typeAt(middle50, false);
    const typeEnd50 = typeAt(paragraphs50[paragraphs50.length - 1], false);
    const save50 = saveTiming();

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

    // Creating an editor whose initial content is the 50k-word document: the page-load path for a
    // large saved document.
    const loadHost = document.createElement('div');
    loadHost.id = 'perf-large-load';
    loadHost.style.cssText = 'position:absolute;left:-9999px;top:0;width:600px';
    document.body.appendChild(loadHost);
    t = performance.now();
    const loaded = await window.AuroraDocs.create(loadHost, {
      id: 'large-load', iconPath: '/icons/', langPath: '/lang/', plugins: ['outline', 'docx'],
      initialContent: html50
    });
    const createInitial50 = performance.now() - t;
    const loadedParagraphs = loaded.editable.querySelectorAll('p').length;
    loaded.destroy();
    loadHost.remove();

    // Pasting 200 paragraphs into the 50k-word document through the real paste event path.
    const pasteHtml = window.bigDocument(200, 50);
    ed.setHTML(html50);
    ed.focus();
    const lastP = ed.editable.lastElementChild;
    const pasteRange = document.createRange();
    pasteRange.selectNodeContents(lastP);
    pasteRange.collapse(false);
    const pasteSel = getSelection();
    pasteSel.removeAllRanges();
    pasteSel.addRange(pasteRange);
    ed._setSelectionRange(pasteRange);
    const dt = new DataTransfer();
    dt.setData('text/html', pasteHtml);
    dt.setData('text/plain', pasteHtml.replace(/<[^>]+>/g, ' '));
    t = performance.now();
    ed.editable.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
    const paste200p = performance.now() - t;
    const pastedParagraphs = ed.editable.querySelectorAll('p').length;

    // 100k-word document: load, save and type at the end.
    t = performance.now();
    ed.setHTML(html100);
    const setHTML100 = performance.now() - t;
    const paragraphs100 = ed.editable.querySelectorAll('p').length;

    t = performance.now();
    const saved100 = ed.getHTML();
    const getHTML100 = performance.now() - t;
    const save100 = saveTiming();

    const last100 = ed.editable.querySelectorAll('p');
    const typeEnd100 = typeAt(last100[last100.length - 1], false);

    return {
      words50: wordsOf(html50), words100: wordsOf(html100),
      paragraphs, headings, outlineItems,
      paragraphs100, loadedParagraphs, pastedParagraphs,
      savedBytes: saved.length, docxBytes: buf.length, saved100Bytes: saved100.length,
      save50, save100,
      timings: {
        setHTML50, getHTML50, typeMiddle50, typeEnd50, docxExport, outline, historyUndo,
        createInitial50, paste200p, setHTML100, getHTML100, typeEnd100
      }
    };
  });

  const t = result.timings;
  console.log('  measured: ' + Object.entries(t).map(([k, v]) => k + ' ' + v + 'ms').join(', ')
    + ', save50 ' + result.save50.ms + 'ms, save100 ' + result.save100.ms + 'ms');

  check('the 50k-word document loads completely', result.words50 >= 49000 && result.paragraphs === 1000 && result.headings === 40,
    JSON.stringify({ words: result.words50, paragraphs: result.paragraphs, headings: result.headings }));
  check('the 100k-word document loads completely', result.words100 >= 99000 && result.paragraphs100 === 2000,
    JSON.stringify({ words: result.words100, paragraphs: result.paragraphs100 }));

  const m = (name, value) => metric(name, value);
  check(`setting 1,000 paragraphs (50k words) stays under ${BUDGET.setHTML50k}ms`, m('setHTML-50k', t.setHTML50) < BUDGET.setHTML50k,
    m('setHTML-50k', t.setHTML50) + 'ms');
  check(`saving that document (getHTML) stays under ${BUDGET.getHTML50k}ms`,
    m('getHTML-50k', t.getHTML50) < BUDGET.getHTML50k && result.savedBytes > 200000,
    m('getHTML-50k', t.getHTML50) + 'ms, ' + result.savedBytes + ' bytes');
  check(`saving (getHTML + sanitise) the 50k-word document stays under ${BUDGET.save50k}ms`,
    m('save-50k', result.save50.ms) < BUDGET.save50k && result.save50.cleanBytes > 100000,
    m('save-50k', result.save50.ms) + 'ms, ' + result.save50.bytes + ' -> ' + result.save50.cleanBytes + ' bytes');
  check(`typing in the middle of the 50k-word document stays under ${BUDGET.type50k}ms`,
    m('type-middle-50k', t.typeMiddle50) < BUDGET.type50k, m('type-middle-50k', t.typeMiddle50) + 'ms');
  check(`typing at the end of the 50k-word document stays under ${BUDGET.type50k}ms`,
    m('type-end-50k', t.typeEnd50) < BUDGET.type50k, m('type-end-50k', t.typeEnd50) + 'ms');
  check(`exporting it to .docx stays under ${BUDGET.docxExport}ms`,
    m('docxExport-50k', t.docxExport) < BUDGET.docxExport && result.docxBytes > 50000,
    m('docxExport-50k', t.docxExport) + 'ms, ' + result.docxBytes + ' bytes');
  check(`the outline of 40 headings renders under ${BUDGET.outline}ms`,
    m('outline-50k', t.outline) < BUDGET.outline && result.outlineItems >= 40,
    m('outline-50k', t.outline) + 'ms, ' + result.outlineItems + ' items');
  check(`undo on a large document stays under ${BUDGET.historyUndo}ms`,
    m('historyUndo-50k', t.historyUndo) < BUDGET.historyUndo, m('historyUndo-50k', t.historyUndo) + 'ms');
  check(`creating an editor with 50k words of initial content stays under ${BUDGET.createInitial50k}ms`,
    m('createInitial-50k', t.createInitial50) < BUDGET.createInitial50k && result.loadedParagraphs === 1000,
    m('createInitial-50k', t.createInitial50) + 'ms, ' + result.loadedParagraphs + ' paragraphs');
  check(`pasting 200 paragraphs into the 50k-word document stays under ${BUDGET.paste200p}ms`,
    m('paste-200p', t.paste200p) < BUDGET.paste200p && result.pastedParagraphs >= 1200,
    m('paste-200p', t.paste200p) + 'ms, ' + result.pastedParagraphs + ' paragraphs');
  check(`setting 2,000 paragraphs (100k words) stays under ${BUDGET.setHTML100k}ms`,
    m('setHTML-100k', t.setHTML100) < BUDGET.setHTML100k, m('setHTML-100k', t.setHTML100) + 'ms');
  check(`saving that document (getHTML) stays under ${BUDGET.getHTML100k}ms`,
    m('getHTML-100k', t.getHTML100) < BUDGET.getHTML100k && result.saved100Bytes > 400000,
    m('getHTML-100k', t.getHTML100) + 'ms, ' + result.saved100Bytes + ' bytes');
  check(`saving (getHTML + sanitise) the 100k-word document stays under ${BUDGET.save100k}ms`,
    m('save-100k', result.save100.ms) < BUDGET.save100k && result.save100.cleanBytes > 200000,
    m('save-100k', result.save100.ms) + 'ms, ' + result.save100.bytes + ' -> ' + result.save100.cleanBytes + ' bytes');
  check(`typing at the end of the 100k-word document stays under ${BUDGET.type100k}ms`,
    m('type-end-100k', t.typeEnd100) < BUDGET.type100k, m('type-end-100k', t.typeEnd100) + 'ms');
  check('no page errors', errs.length === 0, errs.join('; '));

  // The readings are kept so the trend can compare one run with the next. The file is ignored by
  // git and uploaded by CI; scripts/perf-large-summary.mjs or scripts/perf-summary.mjs compares it.
  const perfOut = process.env.PERF_LARGE_OUT || path.join(ROOT, 'perf-large-latest.json');
  fs.writeFileSync(perfOut, JSON.stringify({
    environment: {
      class: process.env.CI ? 'ci' : 'local',
      node: process.versions.node,
      platform: process.platform + '-' + process.arch,
      cpus: os.cpus().length,
    },
    metrics: Object.fromEntries(Object.entries(METRICS).sort(([a], [b]) => a.localeCompare(b))),
  }, null, 2) + '\n');
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} large-document budget checks pass`);
process.exit(ok === total ? 0 : 1);
