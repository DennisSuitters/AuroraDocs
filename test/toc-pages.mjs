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
  const openPreview = async (minPages = 3) => {
    const popupPromise = page.waitForEvent('popup');
    await page.click('#open-preview');
    const win = await popupPromise;
    win.on('pageerror', (e) => errors.push('preview: ' + e.message));
    await win.waitForFunction((count) => {
      const pages = document.querySelectorAll('.print-page').length;
      const spans = Array.from(document.querySelectorAll('.ad-toc-page'));
      return pages >= count && spans.length > 0 && spans.every((s) => s.textContent.trim() !== '');
    }, minPages, { timeout: 10000 });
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

  // Edge cases: existing ids, block-boundary placement, undo and heading-level indentation.
  const edges = await page.evaluate(async () => {
    const ed = window.ed;
    const toc = ed.getPlugin('toc');
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const set = async (html) => { ed.setHTML(html); await sleep(70); };
    const caret = (node, offset) => {
      const r = document.createRange();
      r.setStart(node, offset || 0);
      r.collapse(true);
      ed._setSelectionRange(r);
    };
    await set('<p id="intro">Intro paragraph</p><h1>Intro</h1><p id="section-a">Existing</p><h2>Section A</h2>');
    const ids = toc.entries().map((e) => ({ text: e.text, id: e.id }));

    await set('<p>Body text</p><h1>Head</h1>');
    const startRange = document.createRange();
    startRange.selectNodeContents(ed.editable);
    startRange.collapse(true);
    ed._setSelectionRange(startRange);
    toc.insert();
    await sleep(40);
    const start = {
      firstToc: !!(ed.editable.firstElementChild && ed.editable.firstElementChild.classList.contains('ad-toc')),
      secondP: !!(ed.editable.firstElementChild && ed.editable.firstElementChild.nextElementSibling
        && ed.editable.firstElementChild.nextElementSibling.tagName === 'P'),
      blocks: ed.editable.querySelectorAll('.ad-toc').length
    };

    await set('<ul><li>One</li><li>Two words</li></ul><table><tbody><tr><td>Cell words</td></tr></tbody></table><h1>Head</h1>');
    const liTwo = Array.from(ed.editable.querySelectorAll('li'))[1];
    caret(liTwo.firstChild, liTwo.firstChild.nodeValue.length);
    toc.insert();
    await sleep(40);
    const children = () => Array.from(ed.editable.children);
    const tocIdx = children().findIndex((el) => el.classList && el.classList.contains('ad-toc'));
    const listIdx = children().findIndex((el) => el.tagName === 'UL');
    const listPlacement = { tocIdx, listIdx, topLevel: tocIdx >= 0 && children()[tocIdx].parentNode === ed.editable };
    toc.remove();
    await sleep(30);
    const cell = ed.editable.querySelector('td');
    caret(cell.firstChild, cell.firstChild.nodeValue.length);
    toc.insert();
    await sleep(40);
    const tocIdx2 = children().findIndex((el) => el.classList && el.classList.contains('ad-toc'));
    const tableIdx = children().findIndex((el) => el.tagName === 'TABLE');
    const tablePlacement = { tocIdx: tocIdx2, tableIdx, topLevel: tocIdx2 >= 0 && children()[tocIdx2].parentNode === ed.editable };

    await set('<h1>First</h1><p>Body</p>');
    const body = ed.editable.querySelector('p');
    caret(body.firstChild, body.firstChild.nodeValue.length);
    toc.insert();
    await sleep(50);
    const insertedBlocks = ed.editable.querySelectorAll('.ad-toc').length;
    const heading = ed.editable.querySelector('h1');
    heading.firstChild.nodeValue = 'Renamed';
    ed.afterEdit();
    await sleep(90);
    const syncedName = Array.from(ed.editable.querySelectorAll('.ad-toc a')).map((a) => a.textContent);
    ed.undo();
    await sleep(130);
    const headingUndo = {
      heading: ed.editable.querySelector('h1').textContent,
      toc: Array.from(ed.editable.querySelectorAll('.ad-toc a')).map((a) => a.textContent),
      blocks: ed.editable.querySelectorAll('.ad-toc').length
    };
    ed.redo();
    await sleep(130);
    const removed = toc.remove();
    await sleep(40);
    const blocksAfterRemove = ed.editable.querySelectorAll('.ad-toc').length;
    ed.undo();
    await sleep(130);
    const removeUndo = {
      removed,
      blocksBeforeUndo: blocksAfterRemove,
      blocks: ed.editable.querySelectorAll('.ad-toc').length,
      toc: Array.from(ed.editable.querySelectorAll('.ad-toc a')).map((a) => a.textContent),
      heading: ed.editable.querySelector('h1').textContent
    };

    await set('<h1>Top</h1><p>Body</p><h2>Middle</h2><h3>Deep</h3>');
    const para = ed.editable.querySelector('p');
    caret(para.firstChild, para.firstChild.nodeValue.length);
    toc.insert();
    await sleep(50);
    const editorIndent = Array.from(ed.editable.querySelectorAll('.ad-toc-list li')).map((li) => ({
      text: li.querySelector('a').textContent,
      pad: li.style.paddingLeft
    }));
    return { ids, start, listPlacement, tablePlacement, insertedBlocks, syncedName,
      headingUndo, removeUndo, editorIndent };
  });
  check('new heading ids do not collide with ids on non-heading elements',
    edges.ids.length === 2 && edges.ids[0].id === 'intro-2' && edges.ids[1].id === 'section-a-2',
    JSON.stringify(edges.ids));
  check('inserting at the document start puts the TOC before the first block',
    edges.start.firstToc && edges.start.secondP && edges.start.blocks === 1, JSON.stringify(edges.start));
  check('inserting inside a list or table cell keeps the TOC at the top level after that block',
    edges.listPlacement.topLevel && edges.listPlacement.tocIdx === edges.listPlacement.listIdx + 1
      && edges.tablePlacement.topLevel && edges.tablePlacement.tocIdx === edges.tablePlacement.tableIdx + 1,
    JSON.stringify({ list: edges.listPlacement, table: edges.tablePlacement }));
  check('editing a heading and undoing restores both the heading and the live TOC entry',
    edges.insertedBlocks === 1 && JSON.stringify(edges.syncedName) === JSON.stringify(['Renamed'])
      && edges.headingUndo.heading === 'First' && JSON.stringify(edges.headingUndo.toc) === JSON.stringify(['First'])
      && edges.headingUndo.blocks === 1, JSON.stringify(edges.headingUndo));
  check('removing the TOC block is undoable in one step',
    edges.removeUndo.removed === 1 && edges.removeUndo.blocksBeforeUndo === 0
      && edges.removeUndo.blocks === 1 && JSON.stringify(edges.removeUndo.toc) === JSON.stringify(['Renamed']),
    JSON.stringify(edges.removeUndo));
  check('TOC entries carry heading-level indentation relative to minLevel',
    JSON.stringify(edges.editorIndent) === JSON.stringify([
      { text: 'Top', pad: '0px' }, { text: 'Middle', pad: '12px' }, { text: 'Deep', pad: '24px' }
    ]), JSON.stringify(edges.editorIndent));

  preview = await openPreview(1);
  const printedIndent = await preview.evaluate(() => Array.from(document.querySelectorAll('.ad-toc-list li')).map((li) => {
    const a = li.querySelector('a');
    return { text: a ? a.textContent : '', left: a ? a.getBoundingClientRect().left : 0,
      pad: li.style.paddingLeft };
  }));
  check('printed TOC entries keep their heading-level indentation',
    printedIndent.length === 3 && printedIndent[0].text === 'Top' && printedIndent[1].text === 'Middle'
      && printedIndent[2].text === 'Deep' && printedIndent[0].left < printedIndent[1].left
      && printedIndent[1].left < printedIndent[2].left,
    JSON.stringify(printedIndent));
  await preview.close();
  preview = null;

  check('no page errors', errors.length === 0, errors.join(' | '));
} finally {
  try { if (preview) await preview.close(); } catch (e) { /* closed */ }
  try { if (preview2) await preview2.close(); } catch (e) { /* closed */ }
  try { if (page) await page.close(); } catch (e) { /* closed */ }
  await browser.close();
  await server.close();
}

process.exit(finish('toc pages checks') ? 0 : 1);
