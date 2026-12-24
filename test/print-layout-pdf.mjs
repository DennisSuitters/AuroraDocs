// Print layout in a real browser print. The preview document from the print-layout plugin is
// rendered under print media, then Chromium writes a PDF; pdfinfo and pdftotext read the pages,
// size, running header/footer and content that the sheet actually carries.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const core = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurora-modals.js', 'aurora-commands.js', 'aurora-extras.js'];
const tallSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="4000" viewBox="0 0 200 4000">'
  + '<rect width="200" height="4000" fill="#0aa"/></svg>';
const pageUrl = BASE + '/_print-layout-pdf-test.html';
const pageHtml = '<!doctype html><html lang="en"><head><meta charset="utf-8">'
  + '<title>Print layout PDF</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>'
  + '<div id="host"></div>'
  + core.map((f) => '<script src="/js/' + f + '"></script>').join('')
  + '<script src="/plugins/print-layout/aurora-print-layout.js"></script>'
  + '<script>window.ready = AuroraDocs.create("#host", {'
  + ' id: "print-pdf", iconPath: "/icons/", langPath: "/lang/", title: "Quarterly review",'
  + ' plugins: ["print-layout"], initialContent: "<p>Start.</p>"'
  + '}).then(function (ed) { window.ed = ed; return true; });</script></body></html>';

const b = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox']
});
const pdfPath = path.join(os.tmpdir(), 'aurora-print-layout-' + process.pid + '.pdf');
const errs = [];
try {
  const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.route(pageUrl, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: pageHtml }));
  await p.route(BASE + '/_print-tall-test.svg', (route) =>
    route.fulfill({ status: 200, contentType: 'image/svg+xml', body: tallSvg }));
  await p.goto(pageUrl, { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const out = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('print-layout');
    const tabs = '<div class="ad-tabs"><div class="ad-tab">'
      + '<input type="radio" name="ad-tabs-1" id="ad-tabs-1-1" checked>'
      + '<label for="ad-tabs-1-1">First tab</label>'
      + '<div class="ad-tab-panel"><p>Visible tab text</p></div></div><div class="ad-tab">'
      + '<input type="radio" name="ad-tabs-1" id="ad-tabs-1-2">'
      + '<label for="ad-tabs-1-2">Second tab</label>'
      + '<div class="ad-tab-panel"><p>Hidden tab text</p></div></div></div>';
    const gallery = '<figure class="ad-gallery"><div class="ad-gallery-grid">'
      + '<figure class="ad-gallery-item"><a href="plugins/media-library/content/shape-teal.svg" target="_blank" rel="noopener noreferrer">'
      + '<img src="plugins/media-library/content/shape-teal.svg" alt="Teal shape" width="320" height="200"></a>'
      + '<figcaption>Gallery picture caption</figcaption></figure></div>'
      + '<figcaption class="ad-gallery-caption">Overall gallery caption</figcaption></figure>';
    const index = '<div class="ad-document-index"><h2>Index</h2><ul><li><strong>Aurora</strong> '
      + '<a href="#ad-idx-1">1</a></li></ul></div>';
    const figures = '<div class="ad-figures-list"><div class="ad-figures"><h2>Figures</h2><ul>'
      + '<li><a href="#ad-fig-1">Figure 1 — Teal shape</a></li></ul></div></div>';
    let body = '<h1>Quarterly review</h1>';
    for (let i = 0; i < 8; i++) {
      body += '<p>Paragraph ' + i + ' with enough words to fill a printed line on an A4 sheet.</p>';
    }
    body += tabs + '<p><span class="ad-index-term" id="ad-idx-1">Aurora</span> is the term.</p>'
      + '<figure id="ad-fig-1"><img src="plugins/media-library/content/shape-teal.svg" alt="Teal shape">'
      + '<figcaption>Teal shape</figcaption></figure>' + gallery + index + figures
      + '<hr class="page-break">';
    for (let i = 0; i < 8; i++) {
      body += '<p>Second page paragraph ' + i + ' carries the rest of the long report.</p>';
    }
    ed.setHTML(body);
    const saved = api.set({
      pageSize: 'A4',
      margin: { top: '20mm', right: '15mm', bottom: '20mm', left: '15mm' },
      header: 'Acme — {title}', footer: 'Confidential', pageNumbers: true, title: false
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
    const preview = api.preview();
    window.open = origOpen;
    return { captured, hasWindow: !!preview, saved, pager: ed._printPagerData,
      pagerSrc: AuroraDocs._printPaginate.toString() };
  });

  const doc = out.captured;
  const pagerSrc = out.pagerSrc;
  const runPager = (win, pager) => '(' + pagerSrc + ')(window, ' + JSON.stringify(pager) + ');';
  check('print-layout set applies page size, margins and page numbers to the preview document',
    out.hasWindow && out.saved.pageSize === 'A4'
      && /@page\{size:A4;margin:20mm 15mm 20mm 15mm\}/.test(doc)
      && !/<script/i.test(doc) && !/onclick=/i.test(doc)
      && out.pager && out.pager.pageNumbers === true
      && out.pager.header === 'Acme — Quarterly review' && out.pager.footer === 'Confidential',
    JSON.stringify({ saved: out.saved, pager: out.pager, head: doc.slice(0, 300) }));
  check('the preview document carries the base URL, running header and footer',
    /<base href="http:\/\/127\.0\.0\.1:\d+\/_print-layout-pdf-test\.html">/.test(doc)
      && /class="running running-top"[^>]*>Acme — Quarterly review</.test(doc)
      && /class="running running-bottom"[^>]*>Confidential</.test(doc),
    doc.slice(0, 700));

  // Render the captured preview document under print media in the browser.
  await p.setContent(doc, { waitUntil: 'load' });
  await p.emulateMedia({ media: 'print' });
  await p.addScriptTag({ content: runPager(p, out.pager) });
  await p.evaluate(() => window.dispatchEvent(new Event('load')));
  await p.waitForFunction(() => [...document.images].every((img) => img.complete), null, { timeout: 5000 }).catch(() => {});
  await p.waitForTimeout(120);
  const printed = await p.evaluate(() => {
    const top = document.querySelector('.running-top');
    const bottom = document.querySelector('.running-bottom');
    const panels = [...document.querySelectorAll('.ad-tab-panel')];
    const gallery = document.querySelector('.ad-gallery-grid');
    const img = document.querySelector('.ad-gallery-item img');
    const previewBar = document.querySelector('.preview-bar');
    const visible = (el) => {
      if (!el) return false;
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    };
    return {
      topDisplay: top ? getComputedStyle(top).display : '',
      topText: top ? top.textContent.trim() : '',
      bottomDisplay: bottom ? getComputedStyle(bottom).display : '',
      bottomText: bottom ? bottom.textContent.trim() : '',
      previewHidden: !previewBar || getComputedStyle(previewBar).display === 'none',
      panels: panels.map((el) => getComputedStyle(el).display),
      galleryDisplay: gallery ? getComputedStyle(gallery).display : '',
      imageLoaded: !!img && img.naturalWidth > 0,
      captionVisible: visible(document.querySelector('.ad-gallery-caption')),
      indexVisible: visible(document.querySelector('.ad-document-index a')),
      figureVisible: visible(document.querySelector('.ad-figures-list a'))
    };
  });
  check('print media shows the running header and footer and hides the preview bar',
    printed.topDisplay === 'block' && printed.topText === 'Acme — Quarterly review'
      && printed.bottomDisplay === 'block' && printed.bottomText === 'Confidential'
      && printed.previewHidden,
    JSON.stringify(printed));
  check('print media shows only the selected tab panel',
    printed.panels[0] === 'block' && printed.panels[1] === 'none', JSON.stringify(printed.panels));
  check('print media keeps the gallery grid, caption, image, index and figure list',
    printed.galleryDisplay === 'grid' && printed.imageLoaded && printed.captionVisible
      && printed.indexVisible && printed.figureVisible,
    JSON.stringify(printed));

  const beforePrint = await p.evaluate(() => {
    window.dispatchEvent(new Event('beforeprint'));
    const img = document.querySelector('.ad-gallery-item img');
    const top = document.querySelector('.running-top');
    const bottom = document.querySelector('.running-bottom');
    return {
      pages: document.querySelectorAll('.print-page').length,
      pageNumbers: [...document.querySelectorAll('.print-page-number')].map((el) => el.textContent.trim()),
      topText: top ? top.textContent.trim() : '',
      bottomText: bottom ? bottom.textContent.trim() : '',
      imgLoaded: !!img && img.naturalWidth > 0,
      panels: [...document.querySelectorAll('.ad-tab-panel')].map((el) => getComputedStyle(el).display),
      indexVisible: !!document.querySelector('.ad-document-index a')
    };
  });
  check('beforeprint keeps the pages, header, footer, page numbers, tabs and picture',
    beforePrint.pages >= 2
      && beforePrint.pageNumbers.every((label, i) => label === 'Page ' + (i + 1) + ' of ' + beforePrint.pages)
      && beforePrint.topText === 'Acme — Quarterly review' && beforePrint.bottomText === 'Confidential'
      && beforePrint.imgLoaded && beforePrint.panels[0] === 'block' && beforePrint.panels[1] === 'none'
      && beforePrint.indexVisible,
    JSON.stringify(beforePrint));

  // Real PDF output: page size, page count and repeated text.
  await p.pdf({ path: pdfPath, printBackground: true, preferCSSPageSize: true });
  const info = execFileSync('pdfinfo', [pdfPath], { encoding: 'utf8' });
  const sizeMatch = info.match(/Page size:\s+([\d.]+)\s+x\s+([\d.]+)\s+pts/);
  const pagesMatch = info.match(/Pages:\s+(\d+)/);
  const pages = pagesMatch ? Number(pagesMatch[1]) : 0;
  const w = sizeMatch ? Number(sizeMatch[1]) : 0;
  const h = sizeMatch ? Number(sizeMatch[2]) : 0;
  check('the PDF has at least two pages with the A4 page size from the plugin',
    pages >= 2 && Math.abs(w - 595.28) < 3 && Math.abs(h - 841.89) < 3,
    info.split('\n').filter((l) => /Pages|Page size/.test(l)).join(' | '));

  const text = execFileSync('pdftotext', ['-layout', pdfPath, '-'], { encoding: 'utf8' });
  const sheets = text.split('\f').filter((s) => s.trim());
  const headerEverywhere = sheets.length >= 2 && sheets.every((s) => /Acme — Quarterly review/.test(s));
  const footerEverywhere = sheets.length >= 2 && sheets.every((s) => /Confidential/.test(s));
  check('the running header and footer repeat on every printed page', headerEverywhere && footerEverywhere,
    sheets.map((s, i) => (i + 1) + ': ' + s.slice(0, 60).replace(/\n/g, ' | ') + ' ... '
      + s.slice(-60).replace(/\n/g, ' | ')).join(' // '));
  const numbered = sheets.length === pages && sheets.every((s, i) =>
    s.includes('Page ' + (i + 1) + ' of ' + pages));
  check('every printed page shows its page number in Chrome', numbered,
    sheets.map((s, i) => (i + 1) + ': ' + s.slice(-80).replace(/\n/g, ' | ')).join(' // '));
  const occurrences = (s, needle) => s.split(needle).length - 1;
  check('each printed page carries the header, footer and page number once',
    sheets.length >= 2 && sheets.every((s, i) => occurrences(s, 'Acme — Quarterly review') === 1
      && occurrences(s, 'Confidential') === 1
      && occurrences(s, 'Page ' + (i + 1) + ' of ' + pages) === 1),
    sheets.map((s, i) => (i + 1) + ': header=' + occurrences(s, 'Acme — Quarterly review')
      + ' footer=' + occurrences(s, 'Confidential')
      + ' number=' + occurrences(s, 'Page ' + (i + 1) + ' of ' + pages)).join(' // '));
  const kept = { tab: /Visible tab text/.test(text), gallery: /Gallery picture caption/.test(text),
    overall: /Overall gallery caption/.test(text), index: /Index/.test(text),
    figure: /Figure 1 — Teal shape/.test(text), page2: /Second page paragraph/.test(text) };
  check('the PDF keeps the selected tab, gallery, index and figure content',
    kept.tab && kept.gallery && kept.overall && kept.index && kept.figure && kept.page2,
    JSON.stringify(kept) + ' ' + text.slice(0, 400));
  check('the PDF leaves out the hidden tab panel', !/Hidden tab text/.test(text),
    text.match(/.{0,40}Hidden tab text.{0,40}/) || '');

  // Focused paginator cases: a long paragraph, a long list, a long table and a landscape page.
  const paraWords = Array.from({ length: 900 }, (_, i) => 'P' + String(i + 1).padStart(4, '0'));
  const tallItemWords = Array.from({ length: 900 }, (_, i) => 'L' + String(i + 1).padStart(4, '0'));
  const tallRowWords = Array.from({ length: 900 }, (_, i) => 'R' + String(i + 1).padStart(4, '0'));
  const listItems = Array.from({ length: 100 }, (_, i) => 'ITEM-' + String(i + 1).padStart(3, '0'));
  const tableRows = Array.from({ length: 90 }, (_, i) => ({
    code: 'ROW-' + String(i + 1).padStart(3, '0'), value: 'Value ' + (i + 1)
  }));
  const cjkText = Array.from({ length: 1200 }, (_, i) => String.fromCharCode(0x4e00 + (i % 200))).join('');
  const longToken = 'https://example.com/' + 'abcdefghij'.repeat(350);
  const orderedWords = Array.from({ length: 700 }, (_, i) => 'O' + String(i + 1).padStart(4, '0'));
  const complexWords = Array.from({ length: 500 }, (_, i) => 'C' + String(i + 1).padStart(4, '0'));
  const quoteWords = Array.from({ length: 500 }, (_, i) => 'Q' + String(i + 1).padStart(4, '0'));
  const codeLines = Array.from({ length: 140 }, (_, i) => 'LINE-' + String(i + 1).padStart(3, '0') + ' const value = ' + i + ';').join('\n');
  const headingBody = Array.from({ length: 18 }, (_, i) => '<p>Filler line ' + i + '.</p>').join('')
    + '<h2>Kept heading</h2><p>' + paraWords.join(' ') + '</p>'
    + '<figure><img src="plugins/media-library/content/shape-teal.svg" alt="Shape" width="400" height="200">'
    + '<figcaption>Kept caption</figcaption></figure>';
  const slotBody = '<p>' + paraWords.concat(paraWords).join(' ') + '</p>';
  const largeBody = Array.from({ length: 260 }, (_, i) =>
    '<p>Large paragraph ' + i + ' with enough words to fill a printed line and check the paginator timing budget.</p>').join('');
  const baseConfig = {
    pageSize: 'A4', margin: '15mm', header: 'Top {title}', footer: 'Bottom',
    pageNumbers: true, title: false
  };
  const cases = [
    { name: 'paragraph', body: '<p>' + paraWords.join(' ') + '</p>', config: baseConfig },
    { name: 'list', body: '<ul>' + listItems.map((item) => '<li>' + item + '</li>').join('') + '</ul>',
      config: baseConfig },
    { name: 'tall-item',
      body: '<ul><li>' + tallItemWords.join(' ') + '</li><li>Second item</li></ul>',
      config: baseConfig },
    { name: 'tall-row',
      body: '<table><thead><tr><th>Code</th><th>Note</th></tr></thead><tbody>'
        + '<tr><td>ROWCODE</td><td>' + tallRowWords.join(' ') + '</td></tr>'
        + '</tbody></table>',
      config: baseConfig },
    { name: 'table',
      body: '<table><thead><tr><th>Code</th><th>Value</th></tr></thead><tbody>'
        + tableRows.map((row) => '<tr><td>' + row.code + '</td><td>' + row.value + '</td></tr>').join('')
        + '</tbody></table>',
      config: baseConfig },
    { name: 'landscape', body: '<p>Landscape page check</p>',
      config: Object.assign({}, baseConfig, { pageSize: 'A4 landscape' }) },
    { name: 'headings', body: headingBody, config: baseConfig },
    { name: 'cjk', body: '<p>' + cjkText + '</p><p>' + longToken + '</p>', config: baseConfig },
    { name: 'ordered',
      body: '<ol start="5"><li>' + orderedWords.join(' ') + '</li><li>Second ordered</li>'
        + '<li value="12">Third valued</li></ol>',
      config: baseConfig },
    { name: 'tall-image',
      body: '<figure><img src="_print-tall-test.svg" alt="Tall picture" width="200" height="4000">'
        + '<figcaption>Tall caption</figcaption></figure>',
      config: baseConfig },
    { name: 'complex-table',
      body: '<table><caption>Cap</caption><thead><tr><th>A</th><th>B</th></tr></thead><tbody>'
        + '<tr><td rowspan="2">ROWCODE</td><td><p>' + complexWords.join(' ') + '</p>'
        + '<p>Second paragraph in cell</p></td></tr><tr><td>Next row</td></tr>'
        + '</tbody><tfoot><tr><td>Foot</td><td>Total</td></tr></tfoot></table>',
      config: baseConfig },
    { name: 'code-quote',
      body: '<pre>' + codeLines + '</pre><blockquote><p>' + quoteWords.join(' ') + '</p></blockquote>',
      config: baseConfig },
    { name: 'ids',
      body: '<table id="tbl-id"><thead><tr><th>Code</th><th>Value</th></tr></thead><tbody>'
        + tableRows.map((row) => '<tr><td>' + row.code + '</td><td>' + row.value + '</td></tr>').join('')
        + '</tbody></table><p><a href="#tbl-id">Jump</a></p>',
      config: baseConfig },
    { name: 'rtl', dir: 'rtl', body: '<p>Direction one</p><hr class="page-break"><p>Direction two</p>',
      config: Object.assign({}, baseConfig, {
        header: { left: 'L', center: 'C', right: 'R' }, footer: 'F', pageNumbers: true, title: false
      }) },
    { name: 'no-pager', body: '<p>Plain print</p>',
      config: Object.assign({}, baseConfig, { pageNumbers: false, header: '', footer: '', pageSize: 'auto' }) },
    { name: 'auto-paper', body: '<p>Auto paper check</p>',
      config: Object.assign({}, baseConfig, { pageSize: 'auto' }) },
    { name: 'header-no-numbers', body: '<p>' + paraWords.join(' ') + '</p>',
      config: Object.assign({}, baseConfig, { pageNumbers: false, header: 'Head only', footer: 'Foot only' }) },
    { name: 'breaks',
      body: '<p>One</p><p class="page-break-before">Two</p><p>Three</p>'
        + '<p style="break-after:page">Four</p><p>Five</p><p data-page-break="before">Six</p>',
      config: baseConfig },
    { name: 'large', body: largeBody, config: baseConfig },
    { name: 'slots', body: slotBody,
      config: Object.assign({}, baseConfig, {
        header: { left: 'Left {title}', center: 'Center', right: 'Right' },
        footer: { left: 'FL', center: 'FC', right: 'FR' },
        firstPage: { header: 'First header', footer: 'First footer', pageNumbers: false },
        evenPage: { header: 'Even header' },
        pageNumberFormat: 'Sheet {page} / {pages}', pageNumberStart: 4, author: 'Ada Lovelace'
      }) },
    { name: 'tokens', body: '<p>Token one</p><hr class="page-break"><p>Token two</p>',
      config: Object.assign({}, baseConfig, {
        header: '{author} — {date} — {url}', footer: 'By {author}',
        pageNumbers: true, pageNumberFormat: '{page} of {total} ({pages})',
        pageNumberStart: 1, firstPage: null, evenPage: null, author: 'Ada Lovelace', title: false
      }) }
  ];
  await p.emulateMedia({ media: 'screen' });
  await p.goto(BASE + '/_print-layout-pdf-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);
  const docs = await p.evaluate((items) => {
    const ed = window.ed;
    const api = ed.getPlugin('print-layout');
    const out = {};
    items.forEach((item) => {
      ed.editable.setAttribute('dir', item.dir || 'ltr');
      ed.setHTML(item.body);
      api.set(item.config);
      let captured = '';
      const origOpen = window.open;
      window.open = function () {
        return {
          focus: function () {}, print: function () {},
          document: { open: function () {}, write: function (html) { captured += html; }, close: function () {} }
        };
      };
      api.preview();
      window.open = origOpen;
      out[item.name] = { html: captured, pager: ed._printPagerData };
    });
    return out;
  }, cases);

  // Engines that support @page margin boxes would draw them beside the paginator's DOM
  // headers and page numbers, so the print document must carry no margin-box rules.
  const hasMarginBoxes = (html) =>
    /@(?:top|bottom)-(?:left|center|right)\s*\{|@(?:left|right)-(?:top|middle|bottom)\s*\{|counter\s*\(\s*pages?\s*\)/.test(html);
  const marginBoxDocs = [['initial', doc]].concat(Object.entries(docs).map(([name, item]) => [name, item.html]))
    .filter((entry) => hasMarginBoxes(entry[1])).map((entry) => entry[0]);
  check('print documents have no @page margin boxes that could repeat headers or page numbers',
    marginBoxDocs.length === 0, marginBoxDocs.join(', '));

  const show = async (item) => {
    await p.setContent(item.html, { waitUntil: 'load' });
    await p.emulateMedia({ media: 'print' });
    if (item.pager) {
      await p.addScriptTag({ content: runPager(p, item.pager) });
      await p.evaluate(() => window.dispatchEvent(new Event('load')));
    }
    await p.waitForTimeout(120);
    await p.waitForFunction(() => [...document.images].every((img) => img.complete), null, { timeout: 5000 }).catch(() => {});
    return p.evaluate(() => {
      const pages = [...document.querySelectorAll('.print-page')];
      const bodies = [...document.querySelectorAll('.print-page-body')];
      const slot = (el, cls) => {
        const part = el && el.querySelector('.' + cls);
        return part ? part.textContent.trim() : '';
      };
      return {
        pageCount: pages.length,
        sizes: pages.map((el) => {
          const r = el.getBoundingClientRect();
          return { w: r.width, h: r.height };
        }),
        pageNumbers: [...document.querySelectorAll('.print-page-number')].map((el) => el.textContent.trim()),
        overflow: bodies.map((body) => body.scrollHeight - body.clientHeight),
        paragraphs: [...document.querySelectorAll('.print-page-body p')].map((el) => el.textContent),
        lists: [...document.querySelectorAll('.print-page-body ul')]
          .map((ul) => [...ul.querySelectorAll('li')].map((li) => li.textContent.trim())),
        listItems: [...document.querySelectorAll('.print-page-body li')].map((li) => li.textContent.trim()),
        orderedLists: [...document.querySelectorAll('.print-page-body ol')].map((ol) => ({
          start: ol.getAttribute('start'),
          items: [...ol.children].filter((el) => el.tagName === 'LI').map((li) => ({
            text: li.textContent.trim(),
            hidden: /list-style\s*:\s*none/i.test(li.getAttribute('style') || ''),
            value: li.getAttribute('value')
          }))
        })),
        tables: [...document.querySelectorAll('.print-page-body table')].map((table) => ({
          heads: [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim()),
          captions: [...table.querySelectorAll('caption')].map((c) => c.textContent.trim()),
          feet: [...table.querySelectorAll('tfoot tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim()).join('|')),
          rows: [...table.querySelectorAll('tbody tr')].map((tr) => {
            const cell = tr.querySelector('td');
            return cell ? cell.textContent.trim() : '';
          })
        })),
        tableCells: [...document.querySelectorAll('.print-page-body tbody tr')]
          .map((tr) => [...tr.children].map((cell) => cell.textContent.trim())),
        allTableRows: [...document.querySelectorAll('.print-page-body tr')].length,
        tbodyRows: [...document.querySelectorAll('.print-page-body tbody tr')].length,
        orphanTableRows: [...document.querySelectorAll('.print-page-body tr')]
          .filter((tr) => !tr.closest('table') || !tr.closest('thead,tbody,tfoot')).length,
        headings: [...document.querySelectorAll('.print-page-body h1,.print-page-body h2,.print-page-body h3,.print-page-body h4,.print-page-body h5,.print-page-body h6')]
          .map((h) => {
            const body = h.closest('.print-page-body');
            const next = h.nextElementSibling;
            return { text: h.textContent.trim(), hasNextSamePage: !!(next && next.closest('.print-page-body') === body),
              endsPage: body && body.lastElementChild === h };
          }),
        pres: [...document.querySelectorAll('.print-page-body pre')].map((el) => el.textContent),
        blockquotes: [...document.querySelectorAll('.print-page-body blockquote')].map((el) => el.textContent.trim()),
        figures: [...document.querySelectorAll('.print-page-body figure')].map((fig) => ({
          captionSame: [...fig.querySelectorAll('figcaption')].every((cap) => cap.closest('.print-page-body') === fig.closest('.print-page-body')),
          imageHeight: Math.round((fig.querySelector('img') || fig).getBoundingClientRect().height)
        })),
        ids: [...document.querySelectorAll('.print-page-body [id]')].map((el) => el.id),
        pageText: bodies.map((body) => [...body.querySelectorAll('p')].map((p) => p.textContent.trim()).join(' ')),
        pageInfo: pages.map((el) => ({
          label: el.getAttribute('aria-label') || '',
          top: (el.querySelector('.running-top') || {}).textContent || '',
          bottom: (el.querySelector('.running-bottom') || {}).textContent || '',
          topLeft: slot(el.querySelector('.running-top'), 'print-slot-left'),
          topCenter: slot(el.querySelector('.running-top'), 'print-slot-center'),
          topRight: slot(el.querySelector('.running-top'), 'print-slot-right'),
          bottomLeft: slot(el.querySelector('.running-bottom'), 'print-slot-left'),
          bottomCenter: slot(el.querySelector('.running-bottom'), 'print-slot-center'),
          bottomRight: slot(el.querySelector('.running-bottom'), 'print-slot-right')
        })),
        pageRule: (document.getElementById('print-page-rule') || {}).textContent || '',
        direction: getComputedStyle(bodies[0] || pages[0] || document.body).direction,
        headerOrder: pages[0] ? [...pages[0].querySelectorAll('.running-top .print-slot')].map((el) => ({
          cls: el.classList.contains('print-slot-left') ? 'left'
            : el.classList.contains('print-slot-center') ? 'center' : 'right',
          x: Math.round(el.getBoundingClientRect().left)
        })) : []
      };
    });
  };
  const printPdf = async () => {
    await p.pdf({ path: pdfPath, printBackground: true, preferCSSPageSize: true });
    const pdfInfo = execFileSync('pdfinfo', [pdfPath], { encoding: 'utf8' });
    const pdfText = execFileSync('pdftotext', ['-layout', pdfPath, '-'], { encoding: 'utf8' });
    const pdfSize = pdfInfo.match(/Page size:\s+([\d.]+)\s+x\s+([\d.]+)\s+pts/);
    const pdfPages = pdfInfo.match(/Pages:\s+(\d+)/);
    return {
      pages: pdfPages ? Number(pdfPages[1]) : 0,
      w: pdfSize ? Number(pdfSize[1]) : 0,
      h: pdfSize ? Number(pdfSize[2]) : 0,
      info: pdfInfo,
      text: pdfText
    };
  };

  const para = await show(docs.paragraph);
  const paraPdf = await printPdf();
  const paraText = para.paragraphs.join(' ').trim().split(/\s+/).filter(Boolean);
  check('a long paragraph splits across pages with every word kept',
    para.pageCount >= 2 && para.paragraphs.length >= 2
      && para.pageNumbers.every((label, i) => label === 'Page ' + (i + 1) + ' of ' + para.pageCount)
      && para.overflow.every((n) => n <= 1)
      && paraText.length === paraWords.length && paraText.every((word, i) => word === paraWords[i])
      && paraPdf.pages === para.pageCount
      && paraPdf.text.includes(paraWords[0]) && paraPdf.text.includes(paraWords[paraWords.length - 1]),
    JSON.stringify({ pages: para.pageCount, pdfPages: paraPdf.pages, paragraphs: para.paragraphs.length,
      words: paraText.length, expected: paraWords.length, overflow: para.overflow }));

  const list = await show(docs.list);
  const listPdf = await printPdf();
  check('a long list splits across pages with every item kept once',
    list.pageCount >= 2 && list.lists.length >= 2 && list.lists.every((items) => items.length > 0)
      && list.overflow.every((n) => n <= 1)
      && list.listItems.length === listItems.length
      && list.listItems.every((item, i) => item === listItems[i])
      && listPdf.pages === list.pageCount
      && listPdf.text.includes(listItems[0]) && listPdf.text.includes(listItems[listItems.length - 1]),
    JSON.stringify({ pages: list.pageCount, pdfPages: listPdf.pages, lists: list.lists.length,
      items: list.listItems.length, expected: listItems.length, overflow: list.overflow }));

  const table = await show(docs.table);
  const tablePdf = await printPdf();
  const flatRows = table.tables.flatMap((part) => part.rows);
  check('a long table splits across pages and repeats its header',
    table.pageCount >= 2 && table.tables.length >= 2
      && table.tables.every((part) => part.heads.join('|') === 'Code|Value')
      && table.overflow.every((n) => n <= 1)
      && flatRows.length === tableRows.length && flatRows.every((code, i) => code === tableRows[i].code)
      && tablePdf.pages === table.pageCount
      && tablePdf.text.includes('ROW-001') && tablePdf.text.includes('ROW-090'),
    JSON.stringify({ pages: table.pageCount, pdfPages: tablePdf.pages, tables: table.tables.length,
      rows: flatRows.length, expected: tableRows.length,
      heads: table.tables.map((part) => part.heads), overflow: table.overflow }));

  const tallItem = await show(docs['tall-item']);
  const tallItemPdf = await printPdf();
  const tallItemTokens = tallItem.listItems.join(' ').trim().split(/\s+/).filter(Boolean);
  const expectedTallItemTokens = tallItemWords.concat(['Second', 'item']);
  check('a list item taller than a page splits inside its list wrapper',
    tallItem.pageCount >= 2 && tallItem.lists.length >= 2
      && tallItem.lists.every((items) => items.length > 0)
      && tallItem.lists.flat().length === tallItem.listItems.length
      && tallItem.overflow.every((n) => n <= 1)
      && tallItemTokens.length === expectedTallItemTokens.length
      && tallItemTokens.every((word, i) => word === expectedTallItemTokens[i])
      && tallItemPdf.pages === tallItem.pageCount
      && tallItemPdf.text.includes(tallItemWords[0])
      && tallItemPdf.text.includes(tallItemWords[tallItemWords.length - 1])
      && tallItemPdf.text.includes('Second item'),
    JSON.stringify({ pages: tallItem.pageCount, pdfPages: tallItemPdf.pages,
      lists: tallItem.lists.length, items: tallItem.listItems.length,
      wrapped: tallItem.lists.flat().length, tokens: tallItemTokens.length,
      expected: expectedTallItemTokens.length, overflow: tallItem.overflow }));

  const tallRow = await show(docs['tall-row']);
  const tallRowPdf = await printPdf();
  const tallRowTokens = tallRow.tableCells.map((cells) => cells[1] || '')
    .join(' ').trim().split(/\s+/).filter(Boolean);
  check('a table row taller than a page splits inside its table wrapper',
    tallRow.pageCount >= 2 && tallRow.tables.length >= 2
      && tallRow.tables.every((part) => part.heads.join('|') === 'Code|Note')
      && tallRow.orphanTableRows === 0 && tallRow.tbodyRows >= 2
      && tallRow.tableCells.every((cells) => cells.length === 2)
      && tallRow.tableCells[0][0] === 'ROWCODE'
      && tallRow.tableCells.slice(1).every((cells) => cells[0] === '')
      && tallRow.overflow.every((n) => n <= 1)
      && tallRowTokens.length === tallRowWords.length
      && tallRowTokens.every((word, i) => word === tallRowWords[i])
      && tallRowPdf.pages === tallRow.pageCount
      && tallRowPdf.text.includes(tallRowWords[0])
      && tallRowPdf.text.includes(tallRowWords[tallRowWords.length - 1]),
    JSON.stringify({ pages: tallRow.pageCount, pdfPages: tallRowPdf.pages,
      tables: tallRow.tables.length, heads: tallRow.tables.map((part) => part.heads),
      rows: tallRow.tableCells.length, wrapped: tallRow.tbodyRows + '/' + tallRow.allTableRows,
      orphanRows: tallRow.orphanTableRows, cellCounts: tallRow.tableCells.map((cells) => cells.length),
      tokens: tallRowTokens.length, expected: tallRowWords.length, overflow: tallRow.overflow }));

  const land = await show(docs.landscape);
  const landPdf = await printPdf();
  const landSize = land.sizes[0] || { w: 0, h: 0 };
  const landRatio = landSize.h ? landSize.w / landSize.h : 0;
  check('the landscape setting makes landscape pages on screen and in the PDF',
    land.pageCount === 1 && landSize.w > landSize.h && Math.abs(landRatio - 297 / 210) < 0.03
      && land.pageRule === '@page{size:297mm 210mm;margin:0}'
      && land.pageNumbers[0] === 'Page 1 of 1' && land.overflow.every((n) => n <= 1)
      && landPdf.pages === 1 && landPdf.w > landPdf.h
      && Math.abs(landPdf.w - 841.89) < 3 && Math.abs(landPdf.h - 595.28) < 3
      && landPdf.text.includes('Landscape page check') && landPdf.text.includes('Page 1 of 1'),
    JSON.stringify({ pages: land.pageCount, size: landSize, ratio: landRatio, rule: land.pageRule,
      pdf: { pages: landPdf.pages, w: landPdf.w, h: landPdf.h } }));

  const headings = await show(docs.headings);
  const headingsPdf = await printPdf();
  check('a heading stays with the next block and a figure keeps its caption',
    headings.headings.some((h) => h.text === 'Kept heading')
      && headings.headings.every((h) => h.hasNextSamePage && !h.endsPage)
      && headings.figures.length >= 1 && headings.figures.every((f) => f.captionSame)
      && headings.overflow.every((n) => n <= 1) && headingsPdf.pages === headings.pageCount,
    JSON.stringify({ pages: headings.pageCount, pdfPages: headingsPdf.pages,
      headings: headings.headings, figures: headings.figures, overflow: headings.overflow }));

  const cjk = await show(docs.cjk);
  const cjkPdf = await printPdf();
  check('text without spaces and long tokens split across pages without loss',
    cjk.pageCount >= 2 && cjk.overflow.every((n) => n <= 1)
      && cjk.paragraphs.join('') === cjkText + longToken
      && cjkPdf.pages === cjk.pageCount,
    JSON.stringify({ pages: cjk.pageCount, pdfPages: cjkPdf.pages,
      length: cjk.paragraphs.join('').length, expected: cjkText.length + longToken.length,
      overflow: cjk.overflow }));

  const ordered = await show(docs.ordered);
  const orderedPdf = await printPdf();
  const orderedItems = ordered.orderedLists.flatMap((ol) => ol.items);
  const visibleOrdered = orderedItems.filter((item) => !item.hidden);
  const orderedTokens = orderedItems.map((item) => item.text).join(' ').trim().split(/\s+/).filter(Boolean);
  const expectedOrdered = orderedWords.concat(['Second', 'ordered', 'Third', 'valued']);
  check('ordered lists keep numbering, hidden continuation markers and explicit values',
    ordered.pageCount >= 2 && ordered.orderedLists.length >= 2
      && ordered.orderedLists.every((ol) => ol.start) && ordered.orderedLists[0].start === '5'
      && orderedItems.some((item) => item.hidden) && visibleOrdered.length === 3
      && visibleOrdered.some((item) => item.text.includes('Second ordered'))
      && visibleOrdered.some((item) => item.text.includes('Third valued') && item.value === '12')
      && orderedTokens.length === expectedOrdered.length
      && orderedTokens.every((word, i) => word === expectedOrdered[i])
      && ordered.overflow.every((n) => n <= 1) && orderedPdf.pages === ordered.pageCount,
    JSON.stringify({ pages: ordered.pageCount, pdfPages: orderedPdf.pages,
      starts: ordered.orderedLists.map((ol) => ol.start), visible: visibleOrdered.length,
      hidden: orderedItems.filter((item) => item.hidden).length,
      tokens: orderedTokens.length, expected: expectedOrdered.length, overflow: ordered.overflow }));

  const tallImage = await show(docs['tall-image']);
  const tallImagePdf = await printPdf();
  const tallImageHeight = tallImage.figures[0] ? tallImage.figures[0].imageHeight : 0;
  check('oversized media scales to fit the page and keeps its caption',
    tallImage.pageCount === 1 && tallImage.overflow.every((n) => n <= 1)
      && tallImage.figures.length === 1 && tallImage.figures[0].captionSame
      && tallImageHeight > 0 && tallImageHeight <= tallImage.sizes[0].h
      && tallImagePdf.pages === 1,
    JSON.stringify({ pages: tallImage.pageCount, imageHeight: tallImageHeight,
      page: tallImage.sizes[0], figures: tallImage.figures, overflow: tallImage.overflow }));

  const complex = await show(docs['complex-table']);
  const complexPdf = await printPdf();
  const complexTokens = complex.paragraphs.join(' ').trim().split(/\s+/).filter(Boolean);
  const expectedComplex = complexWords.concat(['Second', 'paragraph', 'in', 'cell']);
  check('complex table rows keep captions, repeated footers, colspan and block cells',
    complex.pageCount >= 2 && complex.tables.length >= 2
      && complex.tables.every((part) => part.heads.join('|') === 'A|B'
        && part.captions.join('|') === 'Cap' && part.feet.join('|') === 'Foot|Total')
      && complex.orphanTableRows === 0
      && complexTokens.length === expectedComplex.length
      && complexTokens.every((word, i) => word === expectedComplex[i])
      && complex.overflow.every((n) => n <= 1) && complexPdf.pages === complex.pageCount,
    JSON.stringify({ pages: complex.pageCount, pdfPages: complexPdf.pages,
      tables: complex.tables.map((part) => ({ heads: part.heads, captions: part.captions, feet: part.feet })),
      tokens: complexTokens.length, expected: expectedComplex.length, overflow: complex.overflow }));

  const codeQuote = await show(docs['code-quote']);
  const codeQuotePdf = await printPdf();
  const codeJoined = codeQuote.pres.join('');
  const quoteTokens = codeQuote.blockquotes.join(' ').trim().split(/\s+/).filter(Boolean);
  check('code blocks split at lines and block quotes keep their wrapper on each page',
    codeQuote.pageCount >= 3 && codeQuote.pres.length >= 2
      && codeQuote.pres.every((textPart) => textPart.length > 0)
      && codeJoined === codeLines && codeJoined.split('\n').length === 140
      && codeQuote.blockquotes.length >= 2 && codeQuote.blockquotes.every((textPart) => textPart.length > 0)
      && quoteTokens.length === quoteWords.length
      && quoteTokens.every((word, i) => word === quoteWords[i])
      && codeQuote.overflow.every((n) => n <= 1) && codeQuotePdf.pages === codeQuote.pageCount,
    JSON.stringify({ pages: codeQuote.pageCount, pdfPages: codeQuotePdf.pages,
      pres: codeQuote.pres.length, codeLength: codeJoined.length, expectedLength: codeLines.length,
      quotes: codeQuote.blockquotes.length, tokens: quoteTokens.length, overflow: codeQuote.overflow }));

  const ids = await show(docs.ids);
  const uniqueIds = new Set(ids.ids);
  check('cloned page fragments do not duplicate IDs and anchors still resolve',
    ids.pageCount >= 2 && ids.ids.length > 1 && uniqueIds.size === ids.ids.length
      && ids.ids.includes('tbl-id')
      && ids.ids.filter((id) => id === 'tbl-id' || id.indexOf('tbl-id-') === 0).length >= 2
      && ids.overflow.every((n) => n <= 1),
    JSON.stringify({ pages: ids.pageCount, ids: ids.ids.slice(0, 12), unique: uniqueIds.size }));

  const noPager = docs['no-pager'];
  check('a print document with no page numbers, header or footer uses the plain @page path',
    noPager.pager === null && !/<script/i.test(noPager.html)
      && /@page\{size:auto;margin:15mm 15mm 15mm 15mm\}/.test(noPager.html),
    noPager.html.slice(0, 500));

  const autoPaper = await show(docs['auto-paper']);
  const autoPaperPdf = await printPdf();
  check('auto paper size uses A4 only when the paginator creates pages',
    autoPaper.pageCount === 1 && autoPaper.pageNumbers[0] === 'Page 1 of 1'
      && autoPaper.pageRule === '@page{size:210mm 297mm;margin:0}'
      && Math.abs(autoPaper.sizes[0].w / autoPaper.sizes[0].h - 210 / 297) < 0.03
      && autoPaper.overflow.every((n) => n <= 1) && autoPaperPdf.pages === 1
      && Math.abs(autoPaperPdf.w - 595.28) < 3 && Math.abs(autoPaperPdf.h - 841.89) < 3,
    JSON.stringify({ pages: autoPaper.pageCount, rule: autoPaper.pageRule,
      size: autoPaper.sizes[0], pdf: { w: autoPaperPdf.w, h: autoPaperPdf.h } }));

  const headerNoNumbers = await show(docs['header-no-numbers']);
  const headerNoNumbersPdf = await printPdf();
  check('a header and footer create page boxes even when page numbers are off',
    docs['header-no-numbers'].pager && docs['header-no-numbers'].pager.pageNumbers === false
      && docs['header-no-numbers'].pager.header === 'Head only'
      && headerNoNumbers.pageCount >= 2 && headerNoNumbers.overflow.every((n) => n <= 1)
      && headerNoNumbers.pageNumbers.every((text) => text === '')
      && headerNoNumbers.pageInfo.every((p) => p.top === 'Head only' && p.bottom === 'Foot only')
      && headerNoNumbersPdf.pages === headerNoNumbers.pageCount
      && !/Page \d+ of \d+/.test(headerNoNumbersPdf.text),
    JSON.stringify({ pages: headerNoNumbers.pageCount, pdfPages: headerNoNumbersPdf.pages,
      numbers: headerNoNumbers.pageNumbers, tops: headerNoNumbers.pageInfo.map((p) => p.top) }));

  const breaks = await show(docs.breaks);
  const breaksPdf = await printPdf();
  check('page-break classes, data attributes and inline styles start new pages',
    breaks.pageCount === 4 && breaks.pageText.length === 4
      && breaks.pageText[0] === 'One'
      && breaks.pageText[1] === 'Two Three Four'
      && breaks.pageText[2] === 'Five'
      && breaks.pageText[3] === 'Six'
      && breaks.overflow.every((n) => n <= 1) && breaksPdf.pages === 4,
    JSON.stringify({ pages: breaks.pageCount, texts: breaks.pageText, overflow: breaks.overflow }));

  const largeStart = Date.now();
  const large = await show(docs.large);
  const largeMs = Date.now() - largeStart;
  const largeSkip = await p.evaluate(() => {
    const wrap = document.querySelector('.print-pages');
    const start = performance.now();
    window.dispatchEvent(new Event('beforeprint'));
    return { same: document.querySelector('.print-pages') === wrap, ms: Math.round(performance.now() - start) };
  });
  check('a large document paginates within the time budget and reuses pages before print',
    large.pageCount >= 3 && large.overflow.every((n) => n <= 1)
      && largeMs < 5000 && largeSkip.same && largeSkip.ms < 200,
    JSON.stringify({ pages: large.pageCount, ms: largeMs, skip: largeSkip,
      overflow: large.overflow.slice(0, 6) }));

  const rtl = await show(docs.rtl);
  const rtlPdf = await printPdf();
  check('a right-to-left document keeps its direction, physical header slots and page numbers',
    /<html lang="en" dir="rtl">/.test(docs.rtl.html) && rtl.direction === 'rtl'
      && rtl.pageCount === 2 && rtl.overflow.every((n) => n <= 1)
      && rtl.headerOrder.map((slot) => slot.cls).join(',') === 'left,center,right'
      && rtl.headerOrder[0].x < rtl.headerOrder[1].x && rtl.headerOrder[1].x < rtl.headerOrder[2].x
      && rtl.pageInfo.every((p) => p.topLeft === 'L' && p.topCenter === 'C' && p.topRight === 'R')
      && rtl.pageNumbers.join(',') === 'Page 1 of 2,Page 2 of 2' && rtlPdf.pages === 2,
    JSON.stringify({ dir: /<html[^>]*>/.exec(docs.rtl.html), direction: rtl.direction,
      order: rtl.headerOrder, numbers: rtl.pageNumbers, info: rtl.pageInfo,
      pdfPages: rtlPdf.pages }));

  const tokens = await show(docs.tokens);
  const tokensPdf = await printPdf();
  const tokenTop = tokens.pageInfo[0] ? tokens.pageInfo[0].top : '';
  const expectedUrl = BASE + '/_print-layout-pdf-test.html';
  check('header and footer tokens replace author, date, URL and page count placeholders',
    tokens.pageCount === 2 && tokens.overflow.every((n) => n <= 1)
      && tokenTop.indexOf('Ada Lovelace — ') === 0
      && tokenTop.slice(-expectedUrl.length - 3) === ' — ' + expectedUrl
      && tokens.pageInfo.every((p) => p.bottom === 'By Ada Lovelace')
      && tokens.pageNumbers.join(',') === '1 of 2 (2),2 of 2 (2)'
      && tokensPdf.pages === tokens.pageCount,
    JSON.stringify({ top: tokenTop, bottoms: tokens.pageInfo.map((p) => p.bottom),
      numbers: tokens.pageNumbers, pdfPages: tokensPdf.pages }));

  const slots = await show(docs.slots);
  const slotsPdf = await printPdf();
  const slotsTotal = slots.pageCount + 3;
  check('first-page, even-page and slot headers, custom numbering and author metadata work',
    slots.pageCount >= 3 && slots.overflow.every((n) => n <= 1)
      && slots.pageInfo[0].top === 'First header' && slots.pageInfo[0].bottom === 'First footer'
      && slots.pageNumbers[0] === ''
      && slots.pageInfo[1].top === 'Even header'
      && slots.pageNumbers[1] === 'Sheet 5 / ' + slotsTotal
      && slots.pageInfo[2].topLeft === 'Left Quarterly review'
      && slots.pageInfo[2].topCenter === 'Center' && slots.pageInfo[2].topRight === 'Right'
      && slots.pageInfo[2].bottomLeft === 'FL'
      && slots.pageInfo[2].bottomCenter === 'FC' && slots.pageInfo[2].bottomRight === 'FR'
      && slots.pageNumbers[2] === 'Sheet 6 / ' + slotsTotal
      && /<meta name="author" content="Ada Lovelace">/.test(docs.slots.html)
      && /<meta name="generator" content="AuroraDocs">/.test(docs.slots.html)
      && /<title>Quarterly review<\/title>/.test(docs.slots.html)
      && /<html lang="en">/.test(docs.slots.html)
      && slots.pageInfo.every((p) => /^Page \d+ of \d+$/.test(p.label))
      && /bookmark-level:1/.test(docs.slots.html)
      && docs.slots.pager && docs.slots.pager.pageNumberFormat === 'Sheet {page} / {pages}'
      && docs.slots.pager.pageNumberStart === 4
      && slotsPdf.pages === slots.pageCount
      && slotsPdf.text.includes('Sheet 5 / ' + slotsTotal)
      && /Title:\s+Quarterly review/.test(slotsPdf.info || ''),
    JSON.stringify({ pages: slots.pageCount, pdfPages: slotsPdf.pages, total: slotsTotal,
      numbers: slots.pageNumbers, info: slots.pageInfo.slice(0, 3),
      pdfTitle: /Title:\s*(.+)/.exec(slotsPdf.info || ''), overflow: slots.overflow }));

  // The screen preview scales the pages to a narrow window; print keeps the paper size.
  const narrowCtx = await b.newContext({ viewport: { width: 480, height: 700 } });
  const narrow = await narrowCtx.newPage();
  narrow.on('pageerror', (e) => errs.push(e.message));
  await narrow.setContent(doc, { waitUntil: 'load' });
  await narrow.addScriptTag({ content: runPager(narrow, out.pager) });
  await narrow.evaluate(() => window.dispatchEvent(new Event('load')));
  await narrow.waitForFunction(() => document.querySelectorAll('.print-page').length >= 2, null, { timeout: 8000 });
  const fit = await narrow.evaluate(() => {
    const page = document.querySelector('.print-page').getBoundingClientRect();
    return { pageWidth: page.width, left: page.left, right: page.right,
      innerWidth: window.innerWidth, scrollWidth: document.documentElement.scrollWidth };
  });
  await narrowCtx.close();
  check('the screen preview scales pages to fit a narrow window',
    fit.pageWidth > 100 && fit.pageWidth <= fit.innerWidth - 20
      && fit.left >= 0 && fit.right <= fit.innerWidth + 1
      && fit.scrollWidth <= fit.innerWidth + 1,
    JSON.stringify(fit));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(pdfPath); } catch (e) { /* already gone */ }
}

console.log(ok + '/' + total + ' print layout PDF checks pass');
process.exit(ok === total ? 0 : 1);
