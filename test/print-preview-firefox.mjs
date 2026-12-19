// Focused Firefox print-preview check. The print-layout plugin builds the preview document, and this
// check opens that document in Playwright's Firefox under print media. It verifies the A4 page
// boxes, the repeated running header, and "Page N of M" on every page. A machine without
// Playwright's Firefox skips instead of failing, like test/cross-browser.mjs.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { firefox } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const core = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurora-modals.js', 'aurora-commands.js', 'aurora-extras.js'];
const pageFile = path.join(ROOT, '_print-preview-firefox-test.html');
fs.writeFileSync(pageFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">'
  + '<title>Print preview Firefox</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>'
  + '<div id="host"></div>'
  + core.map((f) => '<script src="/js/' + f + '"></script>').join('')
  + '<script src="/plugins/print-layout/aurora-print-layout.js"></script>'
  + '<script>window.ready = AuroraDocs.create("#host", {'
  + ' id: "print-firefox", iconPath: "/icons/", langPath: "/lang/", title: "Quarterly review",'
  + ' plugins: ["print-layout"], initialContent: "<p>Start.</p>"'
  + '}).then(function (ed) { window.ed = ed; return true; });</script></body></html>');

let browser;
const errs = [];
try {
  try {
    browser = await firefox.launch();
  } catch (err) {
    if (/Executable doesn't exist|ENOENT/i.test(String(err))) {
      console.log('SKIP print-preview-firefox (Playwright Firefox is not installed; run npx playwright install firefox)');
      process.exit(0);
    }
    throw err;
  }

  const p = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_print-preview-firefox-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const doc = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('print-layout');
    ed.setHTML('<h1>Quarterly review</h1>'
      + '<p>The first page opens with the report heading and a short summary.</p>'
      + '<p>A second paragraph fills the first page before the break.</p>'
      + '<hr class="page-break">'
      + '<p>The second page starts after an explicit page break.</p>'
      + '<p>It also carries enough text to show the repeated running header.</p>'
      + '<hr class="page-break">'
      + '<p>The third page closes the report with a final note.</p>');
    api.set({
      pageSize: 'A4', margin: '15mm', header: 'Acme — {title}', pageNumbers: true, title: false
    });
    let captured = '';
    const origOpen = window.open;
    window.open = function () {
      return {
        focus: function () {}, print: function () {},
        document: {
          open: function () {},
          write: function (html) { captured += html; },
          close: function () {}
        }
      };
    };
    api.preview();
    window.open = origOpen;
    return captured;
  });
  await p.close();
  if (!doc) throw new Error('the print-layout preview produced no document in Firefox');

  // Open that preview document under print media in Firefox.
  const pp = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  pp.on('pageerror', (e) => errs.push(e.message));
  await pp.setContent(doc, { waitUntil: 'load' });
  await pp.emulateMedia({ media: 'print' });
  await pp.waitForFunction(() => {
    const pages = document.querySelectorAll('.print-page').length;
    return pages >= 2 && document.querySelectorAll('.print-page-number').length === pages;
  }, null, { timeout: 10000 });
  await pp.waitForTimeout(120);
  const preview = await pp.evaluate(() => {
    const visible = (el) => {
      if (!el) return false;
      const style = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden'
        && box.width > 0 && box.height > 0;
    };
    const pages = [...document.querySelectorAll('.print-page')];
    return {
      pages: pages.length,
      boxes: pages.map((page) => {
        const box = page.getBoundingClientRect();
        const top = page.querySelector('.running-top');
        const number = page.querySelector('.print-page-number');
        const body = page.querySelector('.print-page-body');
        const inside = (el) => {
          if (!el) return false;
          const part = el.getBoundingClientRect();
          return part.top >= box.top - 1 && part.bottom <= box.bottom + 1
            && part.left >= box.left - 1 && part.right <= box.right + 1;
        };
        return {
          w: box.width, h: box.height,
          top: top ? top.textContent.trim() : '', topVisible: visible(top),
          topInside: inside(top),
          number: number ? number.textContent.trim() : '', numberVisible: visible(number),
          numberInside: inside(number),
          bodyOverflow: body ? body.scrollHeight - body.clientHeight : 0,
          text: body ? body.textContent.trim() : ''
        };
      })
    };
  });
  await pp.close();

  const expectedW = 210 * 96 / 25.4;
  const expectedH = 297 * 96 / 25.4;
  const boxesOk = preview.pages >= 2 && preview.pages === preview.boxes.length
    && preview.boxes.every((box) =>
      box.w > 0 && box.h > 0
        && Math.abs(box.w - expectedW) < 3 && Math.abs(box.h - expectedH) < 3
        && box.bodyOverflow <= 1 && box.text.length > 0);
  check('the preview document has A4 page boxes with no overflow', boxesOk,
    JSON.stringify({ pages: preview.pages, boxes: preview.boxes.map((b) => ({
      w: b.w, h: b.h, overflow: b.bodyOverflow, text: b.text.slice(0, 40)
    })) }));

  const headersOk = preview.pages >= 2 && preview.boxes.every((box) =>
    box.topVisible && box.topInside && box.top === 'Acme — Quarterly review');
  check('every page box repeats the running header inside its header slot', headersOk,
    JSON.stringify(preview.boxes.map((b) => ({
      top: b.top, visible: b.topVisible, inside: b.topInside
    }))));

  const numbersOk = preview.pages >= 2 && preview.boxes.every((box, i) =>
    box.numberVisible && box.numberInside && box.number === 'Page ' + (i + 1) + ' of ' + preview.pages);
  check('every page box shows its page number', numbersOk,
    JSON.stringify(preview.boxes.map((b) => ({
      number: b.number, visible: b.numberVisible, inside: b.numberInside
    }))));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  if (browser) await browser.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already gone */ }
}

console.log(ok + '/' + total + ' Firefox print preview checks pass');
process.exit(ok === total ? 0 : 1);
