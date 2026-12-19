// Engine print-preview check. The print-layout plugin builds the preview document, and this check
// opens that document in Playwright's Firefox or WebKit under print media. It verifies the page
// boxes, repeated running header, page numbers, automatic pagination of long paragraphs, tables
// and tall pictures, and that the screen preview fits a narrow window. A machine without that
// Playwright browser skips instead of failing, like test/cross-browser.mjs.
//   AD_BROWSER=firefox|webkit|chromium (default firefox)
import { chromium, firefox, webkit } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ENGINE = String(process.env.AD_BROWSER || 'firefox').toLowerCase();
const ENGINES = { firefox, webkit, chromium };
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};
if (!ENGINES[ENGINE]) {
  console.error('FAIL print-preview: AD_BROWSER must be firefox, webkit or chromium');
  process.exit(1);
}

const core = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurora-modals.js', 'aurora-commands.js', 'aurora-extras.js'];
const pageUrl = BASE + '/_print-preview-test.html';
const pageHtml = '<!doctype html><html lang="en"><head><meta charset="utf-8">'
  + '<title>Print preview ' + ENGINE + '</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>'
  + '<div id="host"></div>'
  + core.map((f) => '<script src="/js/' + f + '"></script>').join('')
  + '<script src="/plugins/print-layout/aurora-print-layout.js"></script>'
  + '<script>window.ready = AuroraDocs.create("#host", {'
  + ' id: "print-' + ENGINE + '", iconPath: "/icons/", langPath: "/lang/", title: "Quarterly review",'
  + ' plugins: ["print-layout"], initialContent: "<p>Start.</p>"'
  + '}).then(function (ed) { window.ed = ed; return true; });</script></body></html>';
const tallSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="4000" viewBox="0 0 200 4000">'
  + '<rect width="200" height="4000" fill="#0aa"/></svg>';

const forcedBody = '<h1>Quarterly review</h1>'
  + '<p>The first page opens with the report heading and a short summary.</p>'
  + '<p>A second paragraph fills the first page before the break.</p>'
  + '<hr class="page-break">'
  + '<p>The second page starts after an explicit page break.</p>'
  + '<p>It also carries enough text to show the repeated running header.</p>'
  + '<hr class="page-break">'
  + '<p>The third page closes the report with a final note.</p>';
const autoWords = Array.from({ length: 900 }, (_, i) => 'W' + String(i + 1).padStart(4, '0'));
const autoCodes = Array.from({ length: 90 }, (_, i) => 'ROW-' + String(i + 1).padStart(3, '0'));
const autoBody = '<h1>Automatic pagination</h1><p>' + autoWords.join(' ') + '</p>'
  + '<table><thead><tr><th>Code</th><th>Value</th></tr></thead><tbody>'
  + autoCodes.map((code, i) => '<tr><td>' + code + '</td><td>Value ' + (i + 1) + '</td></tr>').join('')
  + '</tbody></table>'
  + '<figure><img src="_print-tall-test.svg" alt="Tall picture" width="200" height="4000">'
  + '<figcaption>Tall caption</figcaption></figure>';

let browser;
const errs = [];
let pp = null;
try {
  try {
    const options = {};
    if (ENGINE === 'chromium' && process.env.CHROME) options.executablePath = process.env.CHROME;
    if (ENGINE === 'chromium') options.args = ['--no-sandbox'];
    browser = await ENGINES[ENGINE].launch(options);
  } catch (err) {
    if (/Executable doesn't exist|ENOENT/i.test(String(err))) {
      console.log('SKIP print-preview (Playwright ' + ENGINE + ' is not installed; run npx playwright install ' + ENGINE + ')');
      process.exit(0);
    }
    throw err;
  }

  const p = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.route(pageUrl, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: pageHtml }));
  await p.goto(pageUrl, { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const capture = async (body) => p.evaluate((bodyHtml) => {
    const ed = window.ed;
    const api = ed.getPlugin('print-layout');
    ed.setHTML(bodyHtml);
    api.set({ pageSize: 'A4', margin: '15mm', header: 'Acme — {title}', pageNumbers: true, title: false });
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
    return { html: captured, pager: ed._printPagerData, src: AuroraDocs._printPaginate.toString() };
  }, body);
  const forced = await capture(forcedBody);
  const auto = await capture(autoBody);
  await p.close();
  if (!forced.html || !auto.html) throw new Error('the print-layout preview produced no document in ' + ENGINE);

  const openPreview = async (item, media, viewport) => {
    pp = await browser.newPage({ viewport: viewport || { width: 1000, height: 800 } });
    pp.on('pageerror', (e) => errs.push(e.message));
    await pp.route(BASE + '/_print-tall-test.svg', (route) =>
      route.fulfill({ status: 200, contentType: 'image/svg+xml', body: tallSvg }));
    await pp.setContent(item.html, { waitUntil: 'load' });
    await pp.emulateMedia({ media });
    await pp.addScriptTag({ content: '(' + item.src + ')(window, ' + JSON.stringify(item.pager) + ');' });
    await pp.evaluate(() => window.dispatchEvent(new Event('load')));
    await pp.waitForFunction(() => {
      const pages = document.querySelectorAll('.print-page').length;
      return pages >= 1 && document.querySelectorAll('.print-page-number').length === pages;
    }, null, { timeout: 10000 });
    await pp.waitForTimeout(120);
    return pp;
  };
  const measure = (page) => page.evaluate(() => {
    const visible = (el) => {
      if (!el) return false;
      const style = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && box.width > 0 && box.height > 0;
    };
    const pages = [...document.querySelectorAll('.print-page')];
    const boxes = pages.map((page) => {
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
        top: top ? top.textContent.trim() : '', topVisible: visible(top), topInside: inside(top),
        number: number ? number.textContent.trim() : '', numberVisible: visible(number),
        numberInside: inside(number),
        bodyOverflow: body ? body.scrollHeight - body.clientHeight : 0,
        text: body ? body.textContent.trim() : ''
      };
    });
    const figures = [...document.querySelectorAll('.print-page-body figure')].map((fig) => ({
      captionSame: [...fig.querySelectorAll('figcaption')].every((cap) =>
        cap.closest('.print-page-body') === fig.closest('.print-page-body')),
      imageHeight: Math.round((fig.querySelector('img') || fig).getBoundingClientRect().height)
    }));
    const tables = [...document.querySelectorAll('.print-page-body table')].map((table) => ({
      heads: [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim()),
      rows: [...table.querySelectorAll('tbody tr')].map((tr) => {
        const cell = tr.querySelector('td');
        return cell ? cell.textContent.trim() : '';
      })
    }));
    const wrap = document.querySelector('.print-pages');
    const pageCount = pages.length;
    window.dispatchEvent(new Event('beforeprint'));
    return {
      pages: pageCount,
      boxes,
      paragraphTokens: [...document.querySelectorAll('.print-page-body p')]
        .map((p) => p.textContent).join(' ').trim().split(/\s+/).filter(Boolean),
      tables,
      figures,
      beforeprintSame: document.querySelector('.print-pages') === wrap
        && document.querySelectorAll('.print-page').length === pageCount,
      screen: {
        innerWidth: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        pageWidths: pages.map((page) => page.getBoundingClientRect().width)
      }
    };
  });

  await openPreview(forced, 'print');
  const preview = await measure(pp);
  await pp.close();
  pp = null;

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

  await openPreview(auto, 'print');
  const autoOut = await measure(pp);
  await pp.close();
  pp = null;

  const wordsOk = autoOut.paragraphTokens.length === autoWords.length
    && autoOut.paragraphTokens.every((word, i) => word === autoWords[i]);
  const flatRows = autoOut.tables.flatMap((part) => part.rows);
  const tableOk = autoOut.tables.length >= 2
    && autoOut.tables.every((part) => part.heads.join('|') === 'Code|Value')
    && flatRows.length === autoCodes.length
    && flatRows.every((code, i) => code === autoCodes[i]);
  const autoBoxesOk = autoOut.pages >= 2 && autoOut.boxes.every((box) =>
    box.w > 0 && Math.abs(box.w - expectedW) < 3 && Math.abs(box.h - expectedH) < 3
      && box.bodyOverflow <= 1 && box.topVisible && box.top === 'Acme — Quarterly review'
      && box.numberVisible && box.number === 'Page ' + (autoOut.boxes.indexOf(box) + 1) + ' of ' + autoOut.pages);
  check('automatic pagination splits a long paragraph and table with all content kept',
    wordsOk && tableOk && autoBoxesOk,
    JSON.stringify({ pages: autoOut.pages, words: autoOut.paragraphTokens.length, expectedWords: autoWords.length,
      tables: autoOut.tables.map((part) => ({ heads: part.heads, rows: part.rows.length })),
      rows: flatRows.length, expectedRows: autoCodes.length,
      overflow: autoOut.boxes.map((box) => box.bodyOverflow) }));

  const image = autoOut.figures[0];
  const figureOk = autoOut.figures.length === 1 && autoOut.figures[0].captionSame
    && image.imageHeight > 0 && image.imageHeight <= autoOut.boxes[0].h;
  check('an oversized picture scales to the page, keeps its caption and reuses pages before print',
    figureOk && autoOut.beforeprintSame,
    JSON.stringify({ figures: autoOut.figures, page: autoOut.boxes[0] && autoOut.boxes[0].h,
      beforeprintSame: autoOut.beforeprintSame }));

  await openPreview(forced, 'screen', { width: 480, height: 800 });
  const narrow = await measure(pp);
  await pp.close();
  pp = null;
  const narrowPage = narrow.screen.pageWidths[0] || 0;
  check('the screen preview scales pages to fit a narrow window',
    narrow.pages >= 2 && narrowPage > 100 && narrowPage <= narrow.screen.innerWidth - 20
      && narrow.screen.scrollWidth <= narrow.screen.innerWidth + 1,
    JSON.stringify({ pages: narrow.pages, pageWidths: narrow.screen.pageWidths,
      innerWidth: narrow.screen.innerWidth, scrollWidth: narrow.screen.scrollWidth }));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  if (pp) await pp.close().catch(() => {});
  if (browser) await browser.close();
}

console.log(ok + '/' + total + ' ' + ENGINE + ' print preview checks pass');
process.exit(ok === total ? 0 : 1);
