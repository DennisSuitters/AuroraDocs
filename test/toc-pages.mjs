// Printed table of contents: the toc plugin inserts a .ad-toc block that follows the headings,
// and the core print pager fills each entry's page number from the page its heading lands on.
// The pager then runs for a document with a TOC even when no header, footer or page number is set.
import { startServer, launchBrowser, createChecker } from './lib/browser.mjs';

const server = await startServer();
const browser = await launchBrowser();
const { check, finish } = createChecker();
const errors = [];
let page = null;
let preview = null;
let preview2 = null;

try {
  page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  page.on('pageerror', (e) => errors.push('page: ' + e.message));
  const pageUrl = server.base + '/_toc-pages-test.html';
  const core = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
    'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
    'aurora-commands.js', 'aurora-extras.js'];
  const pageHtml = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>TOC pages</title>'
    + '<link rel="stylesheet" href="/css/auroradocs.css"></head><body>'
    + '<div id="host"></div><button id="open-preview" type="button">Open preview</button>'
    + core.map((f) => '<script src="/js/' + f + '"></script>').join('')
    + '<script src="/plugins/toc/aurora-toc.js"></script>'
    + '<script>window.ready = AuroraDocs.create("#host", {'
    + ' id: "toc-pages", iconPath: "/icons/", langPath: "/lang/", plugins: ["toc"],'
    + ' print: { pageSize: "A4", margin: "15mm", header: "", footer: "", pageNumbers: false, title: false },'
    + ' initialContent: "<h1>Chapter One</h1><p>Opening text.</p><hr class=\\"page-break\\">'
    + '<h2>Section A</h2><p>Text A.</p><hr class=\\"page-break\\"><h1>Chapter Two</h1><p>Text B.</p>"'
    + '}).then(function (ed) { window.ed = ed; return true; });'
    + 'document.getElementById("open-preview").addEventListener("click", function () { window.ed.printPreview(); });'
    + '</script></body></html>';
  await page.route(pageUrl, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: pageHtml }));
  await page.goto(pageUrl, { waitUntil: 'load' });
  await page.waitForFunction(() => window.ready, null, { timeout: 20000 });
  await page.evaluate(() => window.ready);

  // The print configuration sets no header, footer, title or page number, so a plain document
  // does not need the pager at all.
  const before = await page.evaluate(() => {
    window.ed._printDocument(true);
    return window.ed._printPagerData;
  });
  check('a document without a TOC uses no pager when no header, footer or page number is set',
    before === null, JSON.stringify(before));

  const inserted = await page.evaluate(() => {
    const ed = window.ed;
    const p = ed.editable.querySelector('p');
    const r = document.createRange();
    r.setStart(p.firstChild, 0);
    r.collapse(true);
    ed._setSelectionRange(r);
    ed.runCommand('insertToc');
    const toc = ed.editable.querySelector('.ad-toc');
    const html = ed.getHTML();
    const probe = document.createElement('div');
    probe.innerHTML = html;
    const kept = probe.querySelector('.ad-toc');
    ed._printDocument(true);
    return {
      exists: !!toc,
      blocks: ed.editable.querySelectorAll('.ad-toc').length,
      title: toc && toc.querySelector('.ad-toc-title') ? toc.querySelector('.ad-toc-title').textContent : '',
      items: toc ? Array.from(toc.querySelectorAll('ol a')).map((a) => ({
        text: a.textContent, href: a.getAttribute('href')
      })) : [],
      spansEmpty: toc ? Array.from(toc.querySelectorAll('.ad-toc-page')).every((s) => s.textContent === '') : false,
      roundTrip: kept ? {
        items: kept.querySelectorAll('li').length,
        spans: kept.querySelectorAll('.ad-toc-page').length,
        firstHref: kept.querySelector('a') ? kept.querySelector('a').getAttribute('href') : ''
      } : null,
      hasHtmlClass: /<div[^>]*class="ad-toc"/.test(html),
      pager: ed._printPagerData
    };
  });
  check('insertToc inserts one .ad-toc block with a localised title and one entry per heading',
    inserted.exists && inserted.blocks === 1 && inserted.title === 'Contents'
      && JSON.stringify(inserted.items) === JSON.stringify([
        { text: 'Chapter One', href: '#chapter-one' },
        { text: 'Section A', href: '#section-a' },
        { text: 'Chapter Two', href: '#chapter-two' }
      ]) && inserted.spansEmpty,
    JSON.stringify(inserted));
  check('the sanitised HTML keeps the TOC block, its entries and their page spans',
    inserted.hasHtmlClass && inserted.roundTrip && inserted.roundTrip.items === 3
      && inserted.roundTrip.spans === 3 && inserted.roundTrip.firstHref === '#chapter-one',
    JSON.stringify(inserted.roundTrip));
  check('a TOC block switches the pager on without any header, footer or page number',
    !!inserted.pager && inserted.pager.pageNumbers === false && inserted.pager.header === ''
      && inserted.pager.footer === '',
    JSON.stringify(inserted.pager));

  // Editing the headings updates the block: a new heading appears, a renamed heading follows,
  // and the editor's own page spans stay empty until print.
  await page.evaluate(() => {
    const ed = window.ed;
    const secA = Array.from(ed.editable.querySelectorAll('h2')).find((h) => !h.closest('.ad-toc'));
    const add = document.createElement('h2');
    add.textContent = 'Section B';
    const extra = document.createElement('p');
    extra.textContent = 'Extra text.';
    secA.parentNode.insertBefore(add, secA.nextSibling);
    secA.parentNode.insertBefore(extra, add.nextSibling);
    secA.firstChild.nodeValue = 'Section Alpha';
    ed.afterEdit();
  });
  let synced = null;
  try {
    await page.waitForFunction(() => {
      const ed = window.ed;
      const links = Array.from(ed.editable.querySelectorAll('.ad-toc ol a')).map((a) => a.textContent);
      return links.length === 4 && links[1] === 'Section Alpha' && links[2] === 'Section B';
    }, null, { timeout: 5000 });
  } catch (e) { /* read below and report the mismatch */ }
  synced = await page.evaluate(() => {
    const ed = window.ed;
    const toc = ed.editable.querySelector('.ad-toc');
    return {
      blocks: ed.editable.querySelectorAll('.ad-toc').length,
      items: toc ? Array.from(toc.querySelectorAll('ol a')).map((a) => ({
        text: a.textContent, href: a.getAttribute('href')
      })) : [],
      editorPagesEmpty: Array.from(ed.editable.querySelectorAll('.ad-toc-page')).every((s) => s.textContent === ''),
      entries: ed.getPlugin('toc').entries().map((e) => e.text)
    };
  });
  check('the inserted block follows added and renamed headings without duplicating itself',
    synced.blocks === 1 && JSON.stringify(synced.items) === JSON.stringify([
      { text: 'Chapter One', href: '#chapter-one' },
      { text: 'Section Alpha', href: '#section-a' },
      { text: 'Section B', href: '#section-b' },
      { text: 'Chapter Two', href: '#chapter-two' }
    ]) && synced.editorPagesEmpty && JSON.stringify(synced.entries) === JSON.stringify(
      ['Chapter One', 'Section Alpha', 'Section B', 'Chapter Two']),
    JSON.stringify(synced));

  // Open the real print preview. The two page breaks place Chapter One and the TOC on page 1,
  // Section Alpha and Section B on page 2, and Chapter Two on page 3.
  const openPreview = async () => {
    const popupPromise = page.waitForEvent('popup');
    await page.click('#open-preview');
    const win = await popupPromise;
    win.on('pageerror', (e) => errors.push('preview: ' + e.message));
    await win.waitForFunction(() => {
      const pages = document.querySelectorAll('.print-page').length;
      const spans = Array.from(document.querySelectorAll('.ad-toc-page'));
      return pages >= 3 && spans.length >= 4 && spans.every((s) => s.textContent.trim() !== '');
    }, null, { timeout: 10000 });
    await win.waitForTimeout(120);
    return win;
  };
  const readPreview = (win) => win.evaluate(() => {
    const pages = Array.from(document.querySelectorAll('.print-page'));
    const headingPage = {};
    pages.forEach((pg, i) => {
      pg.querySelectorAll('.print-page-body h1, .print-page-body h2, .print-page-body h3').forEach((h) => {
        if (h.closest('.ad-toc') || h.classList.contains('ad-toc-title')) return;
        if (h.id && !(h.id in headingPage)) headingPage[h.id] = i;   // 0-based page index
      });
    });
    const entries = Array.from(document.querySelectorAll('.ad-toc-page')).map((span) => {
      const a = span.parentNode.querySelector('a');
      const box = span.getBoundingClientRect();
      return {
        text: span.textContent.trim(),
        href: a ? a.getAttribute('href') : '',
        visible: getComputedStyle(span).display !== 'none' && box.width > 0 && box.height > 0
      };
    });
    return {
      pageCount: pages.length,
      headingPage,
      entries,
      footerNumbers: pages.map((pg) => pg.querySelector('.print-page-number').textContent.trim()).filter(Boolean),
      layoutRows: Array.from(document.querySelectorAll('.ad-toc-list li')).map((li) => {
        const a = li.querySelector('a'), span = li.querySelector('.ad-toc-page');
        if (!a || !span) return null;
        return span.getBoundingClientRect().left >= a.getBoundingClientRect().left;
      })
    };
  });

  preview = await openPreview();
  const first = await readPreview(preview);
  const ids = ['chapter-one', 'section-a', 'section-b', 'chapter-two'];
  const firstOk = first.entries.length === 4 && ids.every((id) => Number.isInteger(first.headingPage[id]))
    && first.entries.every((entry, i) => {
      const id = ids[i];
      return entry.href === '#' + id && entry.text === String(first.headingPage[id] + 1) && entry.visible;
    });
  check('each printed TOC entry shows the page its heading lands on',
    first.pageCount >= 3 && firstOk
      && first.headingPage['chapter-one'] === 0 && first.headingPage['section-a'] === 1
      && first.headingPage['section-b'] === 1 && first.headingPage['chapter-two'] === 2,
    JSON.stringify(first));
  check('the TOC pager keeps page numbers off the page footers when they are turned off, and lays out title left and number right',
    first.footerNumbers.length === 0
      && first.layoutRows.length === 4 && first.layoutRows.every((ok) => ok === true),
    JSON.stringify({ numbers: first.footerNumbers, rows: first.layoutRows }));
  await preview.close();
  preview = null;

  // pageNumberStart moves the printed TOC numbers by the same rule as the footer numbers.
  await page.evaluate(() => {
    window.ed.options.print = Object.assign({}, window.ed.options.print, { pageNumberStart: 5 });
  });
  preview2 = await openPreview();
  const second = await readPreview(preview2);
  const secondOk = second.entries.length === 4 && ids.every((id) => Number.isInteger(second.headingPage[id]))
    && second.entries.every((entry, i) => {
      const id = ids[i];
      return entry.href === '#' + id && entry.text === String(5 + second.headingPage[id]);
    });
  check('the TOC page numbers follow pageNumberStart', secondOk, JSON.stringify(second));
  const stillEmpty = await page.evaluate(() => Array.from(window.ed.editable.querySelectorAll('.ad-toc-page'))
    .every((s) => s.textContent === ''));
  check('the editor document keeps its TOC page spans empty after printing', stillEmpty);
  await preview2.close();
  preview2 = null;

  check('no page errors', errors.length === 0, errors.join(' | '));
} finally {
  try { if (preview) await preview.close(); } catch (e) { /* closed */ }
  try { if (preview2) await preview2.close(); } catch (e) { /* closed */ }
  try { if (page) await page.close(); } catch (e) { /* closed */ }
  await browser.close();
  await server.close();
}

process.exit(finish('toc pages checks') ? 0 : 1);
