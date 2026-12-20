// Print output: @page setup, running header/footer, PDF bookmarks, page-break marks and the
// page-break command. The print window is stubbed, so the generated document can be inspected.
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 320) : ''));
};

const pageUrl = BASE + '/_print-page-test.html';
const pageHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>print</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="host"></div>
<button id="open-preview" type="button">Open preview</button>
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
</script></body></html>`;

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.route(pageUrl, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: pageHtml }));
  await p.goto(pageUrl, { waitUntil: 'load' });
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

    return { captured, message, html, breaks, lang: document.documentElement.lang, pager: window.ed._printPagerData };
  });

  const doc = out.captured;
  check('the print window receives a document', doc.length > 200 && /<!doctype html>/i.test(doc), String(doc).slice(0, 80));
  check('the page size and margins come from the print options', /@page\{size:A4;margin:20mm 15mm 20mm 15mm\}/.test(doc), doc.slice(0, 300));
  check('a running header replaces its tokens', /class="running running-top"[^>]*>Acme Ltd — Quarterly review</.test(doc), doc.slice(0, 600));
  check('a running footer is printed', /class="running running-bottom"[^>]*>Confidential</.test(doc), doc);
  check('page numbers, headers and footers are in the pager configuration',
    out.pager && out.pager.pageNumbers === true
      && out.pager.pageNumberFormat === 'Page {page} of {pages}'
      && out.pager.header === 'Acme Ltd — Quarterly review' && out.pager.footer === 'Confidential'
      && !/<script/i.test(doc) && !/onclick=/i.test(doc),
    JSON.stringify({ pager: out.pager, hasScript: /<script/i.test(doc), hasOnclick: /onclick=/i.test(doc) }));
  check('headings carry PDF bookmark levels', /h1\{bookmark-level:1\}/.test(doc) && /h2\{bookmark-level:2\}/.test(doc), doc.slice(0, 400));
  check('the document language reaches the printed page', /<html lang="en">/.test(doc), doc.slice(0, 120));
  check('a page break becomes a print break', /hr\.page-break\{border:0;break-after:page/.test(doc), doc.slice(0, 500));
  check('the page-break command inserts an editable break', out.breaks === 1 && /page-break/.test(out.html), JSON.stringify({ breaks: out.breaks, html: out.html }));
  check('footnote notes print with their line breaks, no back arrows and may split between items',
    /\.footnotes\{[^}]*break-inside:auto/.test(doc)
      && /\.footnotes li\{[^}]*break-inside:avoid;white-space:pre-line\}/.test(doc)
      && /\.footnotes li a\[href\^="#fnref-"\]\{display:none\}/.test(doc), doc.slice(0, 800));

  const blocked = await p.evaluate(() => {
    const ed = window.ed;
    const notices = [];
    const origNotify = ed.notify, origOpen = window.open;
    ed.notify = function (msg, kind) { notices.push({ msg: msg, kind: kind }); };
    window.open = function () { return null; };
    let prev, printed;
    try { prev = ed.printPreview(); printed = ed.print(); } finally {
      window.open = origOpen; ed.notify = origNotify;
    }
    return { prev: prev, printed: printed, notices: notices };
  });
  check('a blocked print pop-up reports the problem instead of throwing',
    blocked.prev === null && blocked.printed === undefined && blocked.notices.length === 2
      && blocked.notices.every((n) => n.kind === 'error' && /Pop-up blocked/.test(n.msg)),
    JSON.stringify(blocked));

  const deferred = await p.evaluate(() => new Promise((resolve) => {
    const ed = window.ed;
    ed.setHTML('<p><img src="/icons/bold.svg" alt="Picture"></p>');
    ed.options.print = { pageSize: 'A4', margin: '15mm', pageNumbers: true, title: false };
    let printed = 0, listener = null;
    const doc = { open: function () {}, write: function () {}, close: function () {},
      readyState: 'loading', images: [{ complete: false }] };
    const win = { focus: function () {}, print: function () { printed++; },
      addEventListener: function (type, fn) { if (type === 'load') listener = fn; }, document: doc };
    const origOpen = window.open;
    window.open = function () { return win; };
    let error = '';
    try { ed.print(); } catch (e) { error = String(e && e.message); }
    window.open = origOpen;
    const before = printed;
    doc.readyState = 'complete';
    const stillLoading = printed;
    doc.images[0].complete = true;
    if (listener) listener();
    setTimeout(() => resolve({ error: error, before: before, stillLoading: stillLoading,
      after: printed, hasListener: !!listener }), 80);
  }));
  check('print waits for the page load and its pictures before it prints',
    deferred.error === '' && deferred.before === 0 && deferred.stillLoading === 0
      && deferred.after === 1 && deferred.hasListener,
    JSON.stringify(deferred));

  // A real preview window from a click gesture: opener is cut and the Print button works.
  await p.evaluate(() => {
    window.ed.setHTML('<p>Preview one</p><hr class="page-break"><p>Preview two</p>');
    window.ed.options.print = { pageSize: 'A4', margin: '15mm', header: '', footer: '', pageNumbers: true, title: false };
    document.getElementById('open-preview').addEventListener('click', function () { window.ed.printPreview(); });
  });
  const popupPromise = p.waitForEvent('popup');
  await p.click('#open-preview');
  const preview = await popupPromise;
  preview.on('pageerror', (e) => errs.push(e.message));
  await preview.waitForFunction(() => {
    const pages = document.querySelectorAll('.print-page').length;
    return pages >= 2 && document.querySelectorAll('.print-page-number').length === pages;
  }, null, { timeout: 8000 });
  const real = await preview.evaluate(() => ({
    openerNull: window.opener === null,
    button: (document.getElementById('print-preview-button') || {}).textContent || ''
  }));
  await preview.evaluate(() => { window.__printed = 0; window.print = function () { window.__printed++; }; });
  await preview.click('#print-preview-button');
  const clicks = await preview.evaluate(() => window.__printed);
  await preview.close();
  check('the real preview window has no opener and prints from its button',
    real.openerNull && real.button === 'Print' && clicks === 1,
    JSON.stringify({ real: real, clicks: clicks }));

  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
}

console.log(`${ok}/${total} print page checks pass`);
process.exit(ok === total ? 0 : 1);
