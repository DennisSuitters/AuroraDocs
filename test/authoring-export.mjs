// The twelve authoring plugins write their own markup, and the EPUB/ODT export is the one reader
// that must carry all of it: a callout, a collapsible block, a chart picture with its data table,
// a footnote, a figure reference and the glossary. Each plugin has a test of its own; this one
// puts the markup in one document and reads the archive bytes back. It also checks that the
// properties table fills the book metadata when the export options are empty.
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';
import { JSDOM } from 'jsdom';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

/* ---------- ZIP reading (the same small parser as test/ebook-export.mjs) ---------- */

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c;
  }
  return table;
})();
function crc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function unzip(buf) {
  const eocd = (() => {
    for (let i = buf.length - 22; i >= 0; i--) if (buf.readUInt32LE(i) === 0x06054b50) return i;
    return -1;
  })();
  if (eocd < 0) throw new Error('no end-of-central-directory record');
  const count = buf.readUInt16LE(eocd + 10);
  const cdAt = buf.readUInt32LE(eocd + 16);
  const files = new Map();
  const problems = [];
  let at = cdAt;
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) throw new Error('bad central directory entry ' + n);
    const method = buf.readUInt16LE(at + 10);
    const crc = buf.readUInt32LE(at + 16);
    const compressed = buf.readUInt32LE(at + 20);
    const plain = buf.readUInt32LE(at + 24);
    const nameLen = buf.readUInt16LE(at + 28);
    const extraLen = buf.readUInt16LE(at + 30);
    const commentLen = buf.readUInt16LE(at + 32);
    const localAt = buf.readUInt32LE(at + 42);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLen);
    at += 46 + nameLen + extraLen + commentLen;
    if (buf.readUInt32LE(localAt) !== 0x04034b50) { problems.push(name + ': no local header'); continue; }
    const dataAt = localAt + 30 + buf.readUInt16LE(localAt + 26) + buf.readUInt16LE(localAt + 28);
    const raw = buf.subarray(dataAt, dataAt + compressed);
    let data;
    try {
      data = method === 0 ? Buffer.from(raw) : (method === 8 ? zlib.inflateRawSync(raw) : null);
    } catch (err) {
      problems.push(name + ': ' + err.message);
      continue;
    }
    if (data === null) { problems.push(name + ': method ' + method); continue; }
    if (data.length !== plain) problems.push(name + ': ' + data.length + ' bytes, header says ' + plain);
    if (crc32(data) !== crc) problems.push(name + ': CRC mismatch');
    files.set(name, data);
  }
  return { files, problems };
}

const xml = (buffer) => new JSDOM(String(buffer), { contentType: 'text/xml' }).window.document;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const pageFile = path.join(ROOT, '_authoring-export-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Page title</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body><div id="host"></div>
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
<script src="/plugins/document-properties/aurora-document-properties.js"></script>
<script src="/plugins/ebook-export/aurora-ebook-export.js"></script>
<script>
window.ready = AuroraDocs.create('#host', {
  id: 'authoring-export', plugins: ['document-properties', 'ebook-export']
}).then(function (ed) { window.ed = ed; return true; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1000, height: 900 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_authoring-export-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  await p.evaluate((img) => {
    const ed = window.ed;
    ed.setHTML(
      '<h1>The set</h1>' +
      '<p>A figure is below. <a class="ad-xref" href="#ad-fig-1">Figure 1</a> and a note' +
      '<sup class="footnote-ref"><a href="#fn-1" id="fnref-1" data-note="The note.">1</a></sup>.</p>' +
      '<div class="ad-callout ad-callout-note"><p class="ad-callout-title">Note</p>' +
      '<p>Keep the table with the picture.</p></div>' +
      '<details class="ad-collapsible"><summary>Details</summary><p>Hidden text.</p></details>' +
      '<div class="ad-chart-block"><img class="ad-chart-img" src="' + img + '" alt="Sales by quarter" ' +
      'width="20" height="20"><table class="ad-chart-data"><thead><tr>' +
      '<th scope="col">Label</th><th scope="col">Value</th></tr></thead><tbody>' +
      '<tr><td>Q1</td><td>120</td></tr><tr><td>Q2</td><td>140</td></tr></tbody></table></div>' +
      '<figure id="ad-fig-1"><figcaption>A figure</figcaption></figure>' +
      '<div class="ad-glossary"><h2>Glossary</h2><ul><li><strong>AuroraDocs</strong> — ' +
      'A plain JavaScript editor.</li></ul></div>');

    // The properties table the documentation plugin writes: the values live in the title
    // attribute, which is the only part the export reads.
    const table = document.createElement('table');
    table.className = 'ad-props';
    table.setAttribute('title', JSON.stringify({
      title: 'The set', author: 'Ada Lovelace', date: '2026-01-02', version: '2.3'
    }));
    const tbody = document.createElement('tbody');
    table.appendChild(tbody);
    ed.editable.appendChild(table);
  }, PNG);
  await p.waitForTimeout(150);

  const saved = await p.evaluate(() => window.ed.getHTML());
  check('the edited document keeps the callout, the chart table and the details',
    /ad-callout/.test(saved) && /ad-chart-data/.test(saved) && /<details/.test(saved), saved.slice(0, 400));

  const bytesOf = async (kind) => Buffer.from(await p.evaluate(async (kind) => {
    const bytes = kind === 'odt'
      ? await window.ed.getPlugin('ebook-export').buildOdt()
      : await window.ed.getPlugin('ebook-export').buildEpub();
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }, kind), 'base64');

  const epub = unzip(await bytesOf('epub'));
  check('the EPUB is a sound ZIP', epub.problems.length === 0, epub.problems.join(', '));

  const chapterName = [...epub.files.keys()].find((n) => /^OEBPS\/chapter-\d+\.xhtml$/.test(n));
  const chapter = chapterName ? xml(epub.files.get(chapterName)) : null;
  check('the chapter parses as XML', !!chapter && !/parsererror/i.test(chapter.documentElement.nodeName),
    chapterName && String(epub.files.get(chapterName)).slice(0, 200));

  check('the callout and its title survive',
    !!chapter && !!chapter.querySelector('.ad-callout') && !!chapter.querySelector('.ad-callout-title'),
    chapter && String(chapter.documentElement.textContent).slice(0, 200));
  check('the collapsible block keeps details, summary and text',
    !!chapter && !!chapter.querySelector('details') && !!chapter.querySelector('summary') &&
    /Hidden text/.test(chapter.documentElement.textContent));

  const chartTable = chapter && chapter.querySelector('table.ad-chart-data');
  const chartHead = chartTable && chartTable.querySelectorAll('th');
  const chartRows = chartTable && chartTable.querySelectorAll('tbody tr');
  check('the chart data table keeps its header cells and rows',
    !!chartTable && chartHead.length === 2 && chartRows.length === 2 &&
    /Q1/.test(chartTable.textContent) && /140/.test(chartTable.textContent),
    chartTable && chartTable.textContent.slice(0, 120));
  check('the chart header cells keep scope="col"',
    !!chartHead && Array.prototype.every.call(chartHead, (th) => th.getAttribute('scope') === 'col'),
    chartHead && Array.prototype.map.call(chartHead, (th) => th.getAttribute('scope')).join(','));
  check('the chart picture is renamed to a file inside the book',
    !!chapter && !!chapter.querySelector('img.ad-chart-img') &&
    /^images\/.+\.png$/.test(chapter.querySelector('img.ad-chart-img').getAttribute('src')),
    chapter && chapter.querySelector('img') && chapter.querySelector('img').getAttribute('src'));

  check('the footnote reference keeps its sup, link and number',
    !!chapter && !!chapter.querySelector('sup a[href="#fn-1"]') &&
    chapter.querySelector('sup a').textContent === '1');
  check('the figure reference keeps its link and text',
    !!chapter && !!chapter.querySelector('a.ad-xref[href="#ad-fig-1"]') &&
    /Figure 1/.test(chapter.querySelector('a.ad-xref').textContent));
  check('the glossary is in the book',
    !!chapter && /Glossary/.test(chapter.documentElement.textContent) &&
    /A plain JavaScript editor/.test(chapter.documentElement.textContent));

  const opf = String(epub.files.get('OEBPS/content.opf') || '');
  check('the manifest lists the chart picture',
    /media-type="image\/png"/.test(opf) && /href="images\/.+\.png"/.test(opf), opf.slice(0, 500));
  check('the properties table fills the title and the author',
    /<dc:title>The set<\/dc:title>/.test(opf) && /<dc:creator>Ada Lovelace<\/dc:creator>/.test(opf),
    opf.slice(0, 500));
  check('the properties table fills the date and the version',
    /<dc:date>2026-01-02<\/dc:date>/.test(opf) &&
    /<meta property="schema:version" content="2.3"\/>/.test(opf), opf.slice(0, 700));

  const imageName = [...epub.files.keys()].find((n) => /^OEBPS\/images\/.+\.png$/.test(n));
  check('the picture bytes travel in the archive',
    !!imageName && epub.files.get(imageName)[0] === 0x89, imageName);

  const odt = unzip(await bytesOf('odt'));
  check('the ODT is a sound ZIP', odt.problems.length === 0, odt.problems.join(', '));
  const content = odt.files.get('content.xml');
  const contentDoc = content ? xml(content) : null;
  const contentText = contentDoc ? contentDoc.documentElement.textContent : '';
  check('content.xml keeps the callout, the details text and the glossary',
    !!contentDoc && /Keep the table with the picture/.test(contentText) &&
    /Hidden text/.test(contentText) && /A plain JavaScript editor/.test(contentText),
    contentText.slice(0, 300));
  check('content.xml keeps the chart table cells', /Q1/.test(contentText) && /140/.test(contentText),
    contentText.slice(0, 300));

  const meta = String(odt.files.get('meta.xml') || '');
  check('the ODT meta carries the properties date and version',
    /<dc:date>2026-01-02<\/dc:date>/.test(meta) &&
    /<meta:user-defined meta:name="Version">2\.3<\/meta:user-defined>/.test(meta), meta.slice(0, 600));
  check('the ODT meta carries the title and the author',
    /<dc:title>The set<\/dc:title>/.test(meta) && /Ada Lovelace/.test(meta), meta.slice(0, 400));

  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(pageFile); } catch (err) { /* already gone */ }
}

console.log(ok + '/' + total + ' authoring export checks pass');
process.exit(ok === total ? 0 : 1);
