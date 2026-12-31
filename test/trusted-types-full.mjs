// Full editor paths under an enforcing Trusted Types policy.
//
// test/trusted-types.mjs proves the basic editor and paginator can run when the page forbids plain
// HTML string writes. This check runs the paths where plugin code parses or injects HTML too:
// setHTML/insertHTML, save payload, page preview, markdown import, templates picker and live
// preview (normal and sandboxed), email export preview, forms, print preview and restore. Any
// Trusted Types sink that is handed a plain string fails as a page error, console error or
// securitypolicyviolation, and the check fails.
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
  + "img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-src 'self' data:; "
  + "worker-src 'self'; object-src 'none'; base-uri 'self'; "
  + "require-trusted-types-for 'script'; trusted-types auroradocs";
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json',
  '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff'
};
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name
    + (pass || detail === undefined ? '' : '  ' + String(detail).slice(0, 400)));
};

const templateHtml = '<div class="ad-email"><h2>Hello {{name}}</h2><p>Newsletter for {{name}}</p>'
  + '<p><a href="https://example.com">Read more</a></p></div>';
const pageHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>tt full</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="host"><h1>Initial</h1><p>Start</p></div>
<div id="safe-host"></div>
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
<script src="/js/aurora-field.js"></script>
<script src="/plugins/math/aurora-math.js"></script>
<script src="/plugins/markdown-core/aurora-markdown-core.js"></script>
<script src="/plugins/markdown/aurora-markdown.js"></script>
<script src="/plugins/content-index/aurora-content-index.js"></script>
<script src="/plugins/preview/aurora-preview.js"></script>
<script src="/plugins/templates/aurora-templates.js"></script>
<script src="/plugins/templates/templates-email.js"></script>
<script src="/plugins/forms-runtime/aurora-forms-runtime.js"></script>
<script src="/plugins/forms/aurora-forms.js"></script>
<script>
window.ready = AuroraDocs.create('#host', {
  id: 'tt-full', title: 'TT full document', ribbon: true,
  iconPath: '/icons/', langPath: '/lang/',
  initialContent: '<h1>Initial</h1><p>Start text</p>',
  save: { url: '/tt-save', method: 'POST', ifNoneMatch: '*' },
  plugins: ['math', 'markdown', 'preview', 'templates', 'forms'],
  pluginOptions: {
    templates: {
      safePreview: false,
      templates: [{ id: 'tt-template', name: 'TT template', file: '/__tt-template.html', required: ['name'] }]
    }
  }
}).then(function (ed) { window.ed = ed; return true; });
</script></body></html>`;

const savedUploads = [];
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  if (rel === '__tt-template.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(templateHtml);
    return;
  }
  if (rel === '__tt-full-test.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': CSP });
    res.end(pageHtml);
    return;
  }
  if (rel === '__tt-chunk.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    res.end("window.__ttChunk = 'loaded';");
    return;
  }
  if (rel === 'tt-save') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      savedUploads.push({ headers: req.headers, body: Buffer.concat(chunks).toString('utf8') });
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'ETag': '"sha256:tt-test"',
        'X-Aurora-Checksum': 'sha256:tt-test'
      });
      res.end(JSON.stringify({ ok: true, checksum: 'sha256:tt-test' }));
    });
    return;
  }
  const file = path.resolve(ROOT, rel);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404).end('not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const BASE = 'http://127.0.0.1:' + server.address().port;

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox']
});
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  const errs = [], consoleErrors = [], violations = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  await page.addInitScript(() => {
    window.__ttViolations = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__ttViolations.push({
        violated: e.violatedDirective,
        effective: e.effectiveDirective,
        blocked: e.blockedURI,
        sample: String(e.sample || '').slice(0, 200)
      });
    });
  });

  await page.goto(BASE + '/__tt-full-test.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await page.evaluate(() => window.ready);
  await page.waitForTimeout(150);

  const work = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (fn, ms) => {
      const end = Date.now() + (ms || 4000);
      while (Date.now() < end) {
        const value = fn();
        if (value) return value;
        await wait(30);
      }
      return null;
    };
    const ed = window.ed;
    const out = {};
    out.trusted = typeof TrustedHTML === 'function' ? AuroraDocs.html('<b>x</b>') instanceof TrustedHTML : null;

    ed.setHTML('<h2>Typed</h2><p>Body <strong>bold</strong> and $x^2$</p>');
    ed.insertHTML('<p>Inserted paragraph</p>');
    out.setInsert = /Typed/.test(ed.editable.textContent) && /Inserted paragraph/.test(ed.editable.textContent);

    // Save: the AJAX path builds FormData and posts the sanitised HTML.
    const saveResult = await ed.save();
    out.saved = /Inserted paragraph/.test(ed.getHTML()) && /Inserted paragraph/.test(String(saveResult || ''));

    // Syntax highlight, markdown import and math decoration (DOMParser / innerHTML paths).
    const md = ed.getPlugin('markdown');
    const converted = md.fromMarkdown('**Bold** and $x^2$');
    out.markdownConverted = /<strong>|<b>/.test(converted);
    md.importMarkdown('## Imported heading\n\nMarkdown paragraph');
    await wait(60);
    out.markdownInserted = /Imported heading/.test(ed.editable.textContent);

    // Forms plugin renders and inserts a form.
    const forms = ed.getPlugin('forms');
    forms.insertForm({ elements: [{ type: 'text', label: 'Name', name: 'name', required: true }] });
    await wait(50);
    out.formInserted = !!ed.editable.querySelector('form.ad-form input[name="name"]');

    // Page preview in a sandboxed iframe.
    ed.getPlugin('preview').open();
    const previewFrame = await until(() => document.querySelector('.aurora-preview-frame'));
    out.preview = !!previewFrame && /Imported heading/.test(previewFrame.srcdoc || '')
    ed.closeModals();
    await wait(40);

    // Templates picker with a live preview in the editor DOM.
    ed.getPlugin('templates').open();
    const tile = await until(() => document.querySelector('.aurora-tpl-tile'));
    if (tile) tile.click();
    const field = await until(() => document.querySelector('.aurora-tpl-form .aurora-field input'));
    if (field) {
      field.value = 'Ada & Co';
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
    await wait(120);
    const live = document.querySelector('.aurora-tpl-live');
    out.templateLive = !!live && /Ada & Co/.test(live.textContent || '') && /Ada &amp; Co/.test(live.innerHTML || '');
    ed.closeModals();
    await wait(40);

    // Save a selection as a custom template (reads innerHTML from a temporary holder).
    const p = ed.editable.querySelector('p');
    if (p) {
      const range = document.createRange();
      range.selectNodeContents(p);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
    const selectionSaved = ed.getPlugin('templates').saveSelection('TT selection');
    out.selectionSaved = !!(selectionSaved && selectionSaved.id);
    getSelection().removeAllRanges();
    ed.closeModals();

    // Email export dialog: opening renders the email document and report; Preview assigns srcdoc.
    ed.setHTML('<div class="ad-email"><h2>Newsletter</h2><p>Email body text</p>'
      + '<p><a href="https://example.com">Read more</a></p></div>');
    ed.runCommand('templatesEmailExport');
    const emailFrame = await until(() => document.querySelector('.aurora-tpl-email-frame'), 6000);
    if (emailFrame) {
      const buttons = Array.from(document.querySelectorAll('.aurora-dialog button'));
      const previewBtn = buttons.find((b) => /^Preview$|^Vorschau$/.test((b.textContent || '').trim()));
      if (previewBtn) previewBtn.click();
      await wait(120);
      out.emailPreview = /Newsletter/.test(emailFrame.srcdoc || '') && /Email body text/.test(emailFrame.srcdoc || '');
    }
    ed.closeModals();
    await wait(40);

    // Second editor: templates safePreview uses a sandboxed iframe srcdoc.
    const safeHost = document.getElementById('safe-host');
    const safeEd = await AuroraDocs.create(safeHost, {
      id: 'tt-safe', iconPath: '/icons/', langPath: '/lang/',
      initialContent: '<p>Safe template start</p>',
      plugins: ['templates'],
      pluginOptions: {
        templates: {
          safePreview: true,
          templates: [{ id: 'tt-safe-template', name: 'TT safe template', file: '/__tt-template.html', required: ['name'] }]
        }
      }
    });
    safeEd.getPlugin('templates').open();
    const safeTile = await until(() => {
      const tiles = document.querySelectorAll('.aurora-tpl-tile');
      return tiles && tiles.length ? tiles[tiles.length - 1] : null;
    });
    if (safeTile) safeTile.click();
    const safeField = await until(() => {
      const inputs = document.querySelectorAll('.aurora-tpl-form .aurora-field input');
      return inputs && inputs.length ? inputs[inputs.length - 1] : null;
    });
    if (safeField) {
      safeField.value = 'Safe & Co';
      safeField.dispatchEvent(new Event('input', { bubbles: true }));
      safeField.dispatchEvent(new Event('change', { bubbles: true }));
    }
    await wait(150);
    const safeLive = document.querySelector('.aurora-tpl-live-safe');
    out.safePreview = !!safeLive && /Safe &amp; Co/.test(safeLive.srcdoc || '');
    safeEd.closeModals();
    safeEd.destroy();
    safeHost.remove();

    // Lazy chunk loader: script.src is a TrustedScriptURL sink under Trusted Types.
    try {
      out.chunk = (await AuroraDocs.loadChunk('/__tt-chunk.js', '__ttChunk', 2000)) === 'loaded';
    } catch (err) {
      out.chunk = false;
      out.chunkError = String((err && err.message) || err);
    }

    // Print document probe and paginator in a fresh frame.
    const printDoc = ed._printDocument(true);
    const printFrame = document.createElement('iframe');
    printFrame.style.cssText = 'position:absolute;left:-10000px;top:0;width:700px;height:900px;border:0';
    document.body.appendChild(printFrame);
    let pager = false;
    try {
      const frameDoc = printFrame.contentDocument;
      frameDoc.open();
      frameDoc.write(AuroraDocs.html(ed._printDocument(true)));
      frameDoc.close();
      ed._applyPrintPager(printFrame.contentWindow);
      pager = !!frameDoc.querySelector('.print-page') && /Newsletter/.test(frameDoc.body.textContent || '');
    } catch (err) {
      out.printError = String((err && err.message) || err);
    }
    printFrame.remove();
    out.print = /print-content/.test(printDoc) && /Newsletter/.test(printDoc);
    out.printPager = pager;

    // Restore on destroy writes the host content under the same policy.
    const restoreHost = document.createElement('div');
    const kept = document.createElement('input');
    kept.name = 'kept';
    restoreHost.appendChild(kept);
    document.body.appendChild(restoreHost);
    const restoreEd = await AuroraDocs.create(restoreHost, {
      id: 'tt-restore', iconPath: '/icons/', langPath: '/lang/',
      initialContent: '<p>Restore text</p>'
    });
    restoreEd.destroy({ restore: true });
    out.restore = /Restore text/.test(restoreHost.textContent) && !!restoreHost.querySelector('input[name="kept"]');
    restoreHost.remove();

    await wait(120);
    out.violations = (window.__ttViolations || []).slice();
    return out;
  });

  // Real preview popup from a click: printPreview opens a new window and writes its document.
  await page.evaluate(() => {
    window.ed.options.print = { pageSize: 'A4', margin: '15mm', header: 'Head {title}', pageNumbers: true };
    window.ed.setHTML('<p>Popup page one</p><hr class="page-break"><p>Popup page two</p>');
  });
  let popupViolations = [], popupErrs = [];
  const popupPromise = page.waitForEvent('popup');
  await page.evaluate(() => window.ed.printPreview());
  const popup = await popupPromise;
  popup.on('pageerror', (e) => popupErrs.push(e.message));
  await popup.waitForFunction(() => {
    const pages = document.querySelectorAll('.print-page').length;
    return pages >= 2 && document.querySelectorAll('.print-page-number').length === pages;
  }, null, { timeout: 8000 });
  popupViolations = await popup.evaluate(() => (window.__ttViolations || []).slice());
  const popupInfo = await popup.evaluate(() => ({
    pages: document.querySelectorAll('.print-page').length,
    text: document.body.textContent || '',
    openerNull: window.opener === null
  }));
  await popup.close();

  const allViolations = work.violations.concat(popupViolations);
  const ttViolations = allViolations.filter((v) =>
    /trusted-types/i.test(v.effective || '') || /trusted-types/i.test(v.violated || ''));
  const ttConsole = consoleErrors.concat(popupErrs).filter((text) =>
    /trusted ?types|trustedhtml|trustedscript|trusted-types|createPolicy/i.test(String(text)));
  check('AuroraDocs.html returns TrustedHTML under the enforcing policy', work.trusted === true, String(work.trusted));
  check('setHTML and insertHTML work', work.setInsert === true, String(work.setInsert));
  check('save posts the sanitised HTML without a Trusted Types error',
    work.saved === true && savedUploads.length === 1
      && /Inserted paragraph/.test(savedUploads[0].body)
      && !/trusted-types|TrustedHTML/i.test(savedUploads[0].body),
    JSON.stringify({ saved: work.saved, uploads: savedUploads.length }));
  check('markdown converts and imports under Trusted Types',
    work.markdownConverted === true && work.markdownInserted === true,
    JSON.stringify({ converted: work.markdownConverted, inserted: work.markdownInserted }));
  check('forms render and insert under Trusted Types', work.formInserted === true, String(work.formInserted));
  check('page preview opens with the document', work.preview === true, String(work.preview));
  check('templates live preview renders in the editor DOM', work.templateLive === true, String(work.templateLive));
  check('a template saved from the selection works', work.selectionSaved === true, String(work.selectionSaved));
  check('email export opens and its preview srcdoc is filled', work.emailPreview === true, String(work.emailPreview));
  check('templates safePreview renders in a sandboxed iframe', work.safePreview === true, String(work.safePreview));
  check('lazy plugin chunks load under Trusted Types', work.chunk === true, work.chunkError || String(work.chunk));
  check('print document and paginator work in a fresh frame',
    work.print === true && work.printPager === true && !work.printError,
    JSON.stringify({ print: work.print, pager: work.printPager, err: work.printError }));
  check('print preview popup works under Trusted Types',
    popupInfo.pages >= 2 && popupInfo.openerNull && /Popup page one/.test(popupInfo.text),
    JSON.stringify(popupInfo));
  check('restore on destroy writes the document', work.restore === true, String(work.restore));
  check('no Trusted Types CSP violations were reported', ttViolations.length === 0, JSON.stringify(ttViolations));
  check('no Trusted Types console errors were reported', ttConsole.length === 0,
    JSON.stringify(consoleErrors.concat(popupErrs).slice(0, 5)));
  check('no other CSP violations were reported', allViolations.length === 0, JSON.stringify(allViolations.slice(0, 5)));
  check('no page errors', errs.length === 0 && popupErrs.length === 0,
    JSON.stringify(errs.concat(popupErrs).slice(0, 4)));
} finally {
  await browser.close();
  server.close();
}

console.log(`${ok}/${total} full Trusted Types checks pass`);
process.exit(ok === total ? 0 : 1);
