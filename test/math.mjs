// Maths plugin: TeX subset rendering, sanitiser survival and the OMML round trip.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

const pageFile = path.join(ROOT, '_math-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>math</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="a"></div><div id="b"></div>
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
<script src="/plugins/math/aurora-math.js"></script>
<script src="/plugins/docx/aurora-docx.js"></script>
<script>
window.ready = Promise.all([
  AuroraDocs.create('#a', { id: 'math-a', iconPath: '/icons/', langPath: '/lang/', plugins: ['math', 'docx'] }),
  AuroraDocs.create('#b', { id: 'math-b', iconPath: '/icons/', langPath: '/lang/', plugins: ['math', 'docx'] })
]).then(function (eds) { window.a = eds[0]; window.b = eds[1]; return true; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_math-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const rendered = await p.evaluate(() => {
    const api = window.a.getPlugin('math');
    window.a.setHTML('<p>Area</p>');
    window.a.editable.focus();
    const r = document.createRange();
    r.selectNodeContents(window.a.editable.querySelector('p'));
    r.collapse(false);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    api.insert('\\frac{a+b}{2}');
    api.insert('x_i^2 + \\sqrt{y}');
    api.insert('\\alpha \\times \\beta');
    const html = window.a.getHTML();
    const span = window.a.editable.querySelector('.math');
    return {
      html,
      title: span && span.getAttribute('title'),
      frac: !!span && !!span.querySelector('.math-frac'),
      num: span && span.querySelector('.math-num') && span.querySelector('.math-num').textContent,
      scripts: window.a.editable.querySelectorAll('.math-script').length,
      sqrt: window.a.editable.querySelectorAll('.math-sqrt').length,
      greek: window.a.editable.textContent.includes('α') && window.a.editable.textContent.includes('×'),
      sanitized: AuroraDocs.sanitize('<span class="math" title="\\frac{a}{b}">x</span>')
    };
  });
  check('insererting an equation stores its TeX on the element', rendered.title === '\\frac{a+b}{2}', JSON.stringify(rendered.title));
  check('a fraction renders as a numerator over a denominator', rendered.frac && rendered.num === 'a+b', JSON.stringify(rendered));
  check('superscripts, subscripts and roots render', rendered.scripts === 1 && rendered.sqrt === 1, JSON.stringify(rendered));
  check('Greek letters and operators become symbols', rendered.greek, JSON.stringify(rendered));
  check('the sanitiser keeps the equation markup', /class="math"/.test(rendered.sanitized || '') && /title=/.test(rendered.sanitized || ''), rendered.sanitized);

  const roundtrip = await p.evaluate(async () => {
    const source = window.a.getHTML();
    const out = await window.a.getPlugin('docx').exportBuffer();
    await window.b.getPlugin('docx').importBuffer(out);
    const span = window.b.editable.querySelector('.math');
    return {
      title: span && span.getAttribute('title'),
      frac: !!span && !!span.querySelector('.math-frac'),
      all: window.b.editable.querySelectorAll('.math').length,
      source: source,
      report: window.b.getPlugin('docx').importReport()
    };
  });
  check('a .docx round trip keeps all three equations', roundtrip.all === 3, JSON.stringify(roundtrip));
  check('the imported equation is still editable TeX', /frac\{a\+b\}\{2\}/.test(roundtrip.title || '') && roundtrip.frac, JSON.stringify(roundtrip.title));
  check('the import reports the equations it converted', roundtrip.report && roundtrip.report.equations === 3, JSON.stringify(roundtrip.report));

  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} maths checks pass`);
process.exit(ok === total ? 0 : 1);
