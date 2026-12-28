// Focused checks for Office review paste, .docx page setup and ebook metadata/options.
// Uses the source scripts through a virtual page; no build step is needed.
import zlib from 'node:zlib';
import { chromium } from 'playwright-core';
import { JSDOM } from 'jsdom';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};
function unzip(buf) {
  const files = {};
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return files;
  const count = buf.readUInt16LE(eocd + 10);
  let at = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    const method = buf.readUInt16LE(at + 10);
    const compressed = buf.readUInt32LE(at + 20);
    const nameLen = buf.readUInt16LE(at + 28);
    const extraLen = buf.readUInt16LE(at + 30);
    const commentLen = buf.readUInt16LE(at + 32);
    const localAt = buf.readUInt32LE(at + 42);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLen);
    at += 46 + nameLen + extraLen + commentLen;
    const dataAt = localAt + 30 + buf.readUInt16LE(localAt + 26) + buf.readUInt16LE(localAt + 28);
    const raw = buf.subarray(dataAt, dataAt + compressed);
    files[name] = method === 0 ? Buffer.from(raw) : zlib.inflateRawSync(raw);
  }
  return files;
}

function xmlOk(text) {
  const doc = new JSDOM(String(text), { contentType: 'text/xml' }).window.document;
  return !!doc && !/parsererror/i.test(doc.documentElement.nodeName);
}

const core = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
const page = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>authoring-b</title>' +
  '<link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="office"></div><div id="docx"></div><div id="ebook"></div><div id="book2"></div>' +
  core.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/plugins/office-paste/aurora-office-paste.js"></script>' +
  '<script src="/plugins/comments/aurora-comments.js"></script>' +
  '<script src="/plugins/track-changes/aurora-track-changes.js"></script>' +
  '<script src="/plugins/docx/aurora-docx.js"></script>' +
  '<script src="/plugins/ebook-export/aurora-ebook-export.js"></script>' +
  '<script>window.ready = Promise.all([' +
  'AuroraDocs.create("#office", { id:"o", iconPath:"/icons/", langPath:"/lang/", initialContent:"<p>Start</p>", plugins:["office-paste","comments","track-changes"] }),' +
  'AuroraDocs.create("#docx", { id:"d", iconPath:"/icons/", langPath:"/lang/", title:"Doc Title", initialContent:"<p>Start</p>", plugins:["docx"] }),' +
  'AuroraDocs.create("#ebook", { id:"e", iconPath:"/icons/", langPath:"/lang/", initialContent:"<p>Start</p>", plugins:["ebook-export"], pluginOptions:{"ebook-export":{title:"The Book", author:"Ada", chapterLevel:1, tocDepth:2}} }),' +
  'AuroraDocs.create("#book2", { id:"e2", iconPath:"/icons/", langPath:"/lang/", initialContent:"<p>Start</p>", plugins:["ebook-export"], pluginOptions:{"ebook-export":{chapterLevel:2, tocDepth:3}} })' +
  ']).then(function (eds) { window.eds = eds; return true; });</script></body></html>';

const WORD = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">' +
  '<head><meta name=ProgId content=Word.Document></head><body>' +
  '<p class=MsoNormal>Hello <span style="mso-comment-reference:S1_1;mso-comment-date:20260101T000000">commented text</span>' +
  '<span class=MsoCommentReference><a class=msocomanchor href="#_msocom_1">[A1]</a></span> and ' +
  '<w:ins w:author="Ada">added</w:ins> <w:del w:author="Ada">removed</w:del>.</p>' +
  '<div style="mso-element:comment-list"><div style="mso-element:comment"><div id="_com_1" class=msocomtxt>' +
  '<span style="mso-comment-author:\'Ada\'">Ada</span><p class=MsoCommentText>Please check this.</p></div></div></div>' +
  '</body></html>';
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1100, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
try {
  await p.route(BASE + '/__authoring_b_test.html', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: page }));
  await p.goto(BASE + '/__authoring_b_test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  // ---------- Office paste: track changes and comments ----------
  const converted = await p.evaluate((word) => {
    const ed = window.eds[0];
    const out = ed.getPlugin('office-paste').convert(word, { headings: true, lists: true, tables: true, styles: true, links: true, images: true });
    ed.setHTML('<p></p>'); ed.focus();
    const r = document.createRange(); r.selectNodeContents(ed.editable.querySelector('p')); r.collapse(true);
    ed._setSelectionRange && ed._setSelectionRange(r);
    const dt = new DataTransfer(); dt.setData('text/html', word); dt.setData('text/plain', 'Hello commented text and added removed.');
    ed.editable.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    return out;
  }, WORD);
  check('office convert keeps tracked changes and comment anchors', /class="docx-ins"/.test(converted) && /class="docx-del"/.test(converted) &&
    /class="[^"]*docx-comment/.test(converted) && /Please check this\./.test(converted), converted);
  check('office convert drops Word comment markers and comment body text', !/MsoCommentReference|msocomanchor/.test(converted) &&
    !/MsoCommentText/.test(converted), converted);
  await p.waitForTimeout(400);
  const pasted = await p.evaluate(() => {
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { opened: false };
    const insert = [...dlg.querySelectorAll('button')].find((btn) => /Insert|Einfügen/i.test(btn.textContent));
    if (!insert) return { opened: true, inserted: false };
    insert.click();
    return { opened: true, inserted: true };
  });
  await p.waitForTimeout(500);
  const office = await p.evaluate(() => {
    const ed = window.eds[0];
    return {
      comments: ed.getPlugin('comments').list(),
      anchors: [...ed.editable.querySelectorAll('.aurora-comment')].map((s) => s.textContent.trim()),
      ins: [...ed.editable.querySelectorAll('ins')].map((el) => el.textContent),
      del: [...ed.editable.querySelectorAll('del')].map((el) => el.textContent),
      changes: ed.getPlugin('track-changes').changes().length,
      leftOverSpans: ed.editable.querySelectorAll('span.docx-comment').length
    };
  });
  check('the Office dialog inserts the reviewed content', pasted.opened && pasted.inserted, JSON.stringify(pasted));
  check('Word comments become Comments plugin notes and anchors',
    office.comments.length === 1 && /Please check this\./.test(office.comments[0].text) &&
      office.anchors.length === 1 && office.anchors[0] === 'commented text' && office.leftOverSpans === 0,
    JSON.stringify(office));
  check('Word insertions and deletions are visible to Track changes',
    office.changes === 2 && office.ins.join('') === 'added' && office.del.join('') === 'removed', JSON.stringify(office));

  // ---------- DOCX page setup ----------
  const docx = await p.evaluate(async () => {
    const ed = window.eds[1];
    ed.setData('printLayout', { pageSize: 'Letter landscape', margin: '10mm 20mm 30mm 40mm',
      header: 'Draft {title}', footer: 'Footer', firstPage: { header: 'First page' },
      evenPage: { footer: 'Even footer' }, title: false, author: 'Ada Lovelace' });
    const encode = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); };
    const layout = await ed.getPlugin('docx').exportBuffer();
    const override = await ed.getPlugin('docx').exportBuffer({ pageSetup: {
      pageSize: '148mm 210mm', margin: { top: '1in', right: '2cm', bottom: '10mm', left: '0' },
      mirrorMargins: true, gutter: '5mm' } });
    return { layout: encode(layout), override: encode(override) };
  });
  const z1 = unzip(Buffer.from(docx.layout, 'base64'));
  const doc1 = String(z1['word/document.xml'] || '');
  check('docx export uses the print-layout page size and margins',
    /<w:pgSz w:w="15840" w:h="12240" w:orient="landscape"\/>/.test(doc1) &&
      /<w:pgMar w:top="567" w:right="1134" w:bottom="1701" w:left="2268"/.test(doc1) && /<w:titlePg\/>/.test(doc1), doc1.slice(0, 500));
  check('docx export writes running, first and even header/footer parts',
    String(z1['word/header1.xml'] || '').includes('Draft Doc Title') &&
      String(z1['word/header2.xml'] || '').includes('First page') &&
      Object.keys(z1).some((name) => /^word\/footer\d+\.xml$/.test(name) && String(z1[name]).includes('Even footer')) &&
      String(z1['word/settings.xml'] || '').includes('evenAndOddHeaders'), Object.keys(z1).join(', '));
  check('docx export keeps the print author metadata', String(z1['docProps/core.xml'] || '').includes('Ada Lovelace'));
  check('docx export XML parts parse',
    ['word/document.xml', 'word/settings.xml', 'word/header1.xml', 'word/header2.xml', 'word/_rels/document.xml.rels']
      .every((name) => z1[name] && xmlOk(z1[name])), Object.keys(z1).join(', '));
  const z2 = unzip(Buffer.from(docx.override, 'base64'));
  const doc2 = String(z2['word/document.xml'] || '');
  check('docx export accepts CSS page sizes, an object margin and mirror margins',
    /<w:pgSz w:w="8391" w:h="11906"\/>/.test(doc2) &&
      /<w:pgMar w:top="1440" w:right="1134" w:bottom="567" w:left="0"/.test(doc2) &&
      /w:gutter="283"/.test(doc2) && /<w:mirrorMargins\/>/.test(String(z2['word/settings.xml'] || '')), doc2.slice(0, 500));

  // ---------- Ebook metadata and options ----------
  const ebook = await p.evaluate(async (png) => {
    const ed = window.eds[2];
    ed.setData('cms.meta', { slug: 'the-book', excerpt: 'A short summary.', canonical: 'https://example.com/the-book',
      socialImage: png, tags: ['News', 'Guide'] });
    ed.setHTML('<h1>Chapter One</h1><p>Intro.</p><h2>Section A</h2><p>A.</p><h1>Chapter Two</h1><h2>Section B</h2><p>B.</p>');
    const encode = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); };
    const epub = await ed.getPlugin('ebook-export').buildEpub();
    const odt = await ed.getPlugin('ebook-export').buildOdt();
    return { epub: encode(epub), odt: encode(odt) };
  }, PNG);
  const ez = unzip(Buffer.from(ebook.epub, 'base64'));
  const opf = String(ez['OEBPS/content.opf'] || '');
  const nav = String(ez['OEBPS/nav.xhtml'] || '');
  const chapter1 = String(ez['OEBPS/chapter-1.xhtml'] || '');
  const chapter2 = String(ez['OEBPS/chapter-2.xhtml'] || '');
  check('ebook metadata comes from Content metadata',
    opf.includes('<dc:description>A short summary.</dc:description>') &&
      opf.includes('<dc:identifier id="pub-id">https://example.com/the-book</dc:identifier>') &&
      /<dc:subject>News<\/dc:subject>/.test(opf) && /<dc:subject>Guide<\/dc:subject>/.test(opf), opf.slice(0, 700));
  check('Content metadata social image is the cover fallback',
    !!ez['OEBPS/cover.xhtml'] && !!ez['OEBPS/images/cover.png'] && /properties="cover-image"/.test(opf), Object.keys(ez).join(', '));
  check('ebook tocDepth adds heading links and ids',
    nav.includes('Section A') && nav.includes('Section B') &&
      /id="ad-toc-1-1"/.test(chapter1) && /id="ad-toc-2-1"/.test(chapter2) && xmlOk(nav) && xmlOk(opf),
    nav.slice(0, 500));
  const oz = unzip(Buffer.from(ebook.odt, 'base64'));
  const om = String(oz['meta.xml'] || '');
  check('ODT metadata carries the description, subjects and identifier',
    om.includes('<dc:description>A short summary.</dc:description>') && om.includes('<dc:subject>News</dc:subject>') &&
      om.includes('https://example.com/the-book') && xmlOk(om), om.slice(0, 500));

  const book2 = await p.evaluate(async () => {
    const ed = window.eds[3];
    ed.setHTML('<h1>Book</h1><p>Intro.</p><h2>Part One</h2><p>One.</p><h2>Part Two</h2><h3>Detail</h3><p>Two.</p>');
    const bytes = await ed.getPlugin('ebook-export').buildEpub();
    let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  });
  const z3 = unzip(Buffer.from(book2, 'base64'));
  check('chapterLevel splits chapters and tocDepth lists deeper headings',
    !!z3['OEBPS/chapter-3.xhtml'] && String(z3['OEBPS/nav.xhtml'] || '').includes('Detail') &&
      String(z3['OEBPS/nav.xhtml'] || '').includes('Part Two'), Object.keys(z3).join(', '));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
}
console.log(ok + '/' + total + ' authoring-b checks pass');
process.exit(ok === total ? 0 : 1);
