// Print output: @page setup, running header/footer, PDF bookmarks, page-break marks and the
// page-break command. The print window is stubbed, so the generated document can be inspected.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 320) : ''));
};

const pageFile = path.join(ROOT, '_print-page-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>print</title>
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
<script>
window.ready = AuroraDocs.create('#host', {
  id: 'print', iconPath: '/icons/', langPath: '/lang/', title: 'Quarterly review',
  print: { pageSize: 'A4', margin: { top: '20mm', right: '15mm', bottom: '20mm', left: '15mm' },
    header: 'Acme Ltd — {title}', footer: 'Confidential', pageNumbers: true },
  initialContent: '<h1>Opening</h1><p>One</p><h2>Details</h2><p>Two</p>'
}).then(function (ed) { window.ed = ed; return true; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_print-page-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const out = await p.evaluate(() => {
    let captured = '';
    const realOpen = window.open;
    window.open = function () {
      return {
        focus: function () {},
        print: function () {},
        document: { open: function () {}, write: function (html) { captured += html; }, close: function () {} }
      };
    };
    let message = null;
    try { message = window.ed.print({ preview: true }); } catch (e) { message = String(e && e.message); }
    window.open = realOpen;

    // A page break inserted through the editor command.
    window.ed.setHTML('<p>Before</p>');
    window.ed.insertPageBreak();
    const html = window.ed.getHTML();
    const breaks = window.ed.editable.querySelectorAll('hr.page-break').length;

    return { captured, message, html, breaks, lang: document.documentElement.lang };
  });

  const doc = out.captured;
  check('the print window receives a document', doc.length > 200 && /<!doctype html>/i.test(doc), String(doc).slice(0, 80));
  check('the page size and margins come from the print options', /@page\{size:A4;margin:20mm 15mm 20mm 15mm\}/.test(doc), doc.slice(0, 300));
  check('a running header replaces its tokens', /class="running running-top"[^>]*>Acme Ltd — Quarterly review</.test(doc), doc.slice(0, 600));
  check('a running footer is printed', /class="running running-bottom"[^>]*>Confidential</.test(doc), doc);
  check('page numbers use the print page counter', /Page " counter\(page\) " of " counter\(pages\)/.test(doc), doc.slice(0, 400));
  check('headings carry PDF bookmark levels', /h1\{bookmark-level:1\}/.test(doc) && /h2\{bookmark-level:2\}/.test(doc), doc.slice(0, 400));
  check('the document language reaches the printed page', /<html lang="en">/.test(doc), doc.slice(0, 120));
  check('a page break becomes a print break', /hr\.page-break\{border:0;break-after:page/.test(doc), doc.slice(0, 500));
  check('the page-break command inserts an editable break', out.breaks === 1 && /page-break/.test(out.html), JSON.stringify({ breaks: out.breaks, html: out.html }));
  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} print page checks pass`);
process.exit(ok === total ? 0 : 1);
