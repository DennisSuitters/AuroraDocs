// EPUB and ODT export: the bytes, not the code. Nothing else in the suite opens the file the
// plugin writes, so a wrong ZIP order or a `mimetype` entry that is not stored first would ship
// silently. The reader below is a small ZIP parser, independent of the writer in the plugin.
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
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

/* ---------- ZIP reading ---------- */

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

/**
 * Reads a stored or deflated ZIP into Map(name -> Buffer), in the order the local headers are.
 * `problems` collects entries whose header disagrees with their data, instead of throwing, so the
 * check can name every bad entry at once.
 */
function unzip(buf) {
  const eocd = (() => {
    for (let i = buf.length - 22; i >= 0; i--) if (buf.readUInt32LE(i) === 0x06054b50) return i;
    return -1;
  })();
  if (eocd < 0) throw new Error('no end-of-central-directory record');
  const count = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdAt = buf.readUInt32LE(eocd + 16);
  if (cdAt + cdSize > buf.length) throw new Error('central directory runs past the end of the file');
  const files = new Map();
  const order = [];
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
    order.push({ name, method, stored: method === 0, localAt });
  }
  return { files, order, problems };
}

const xml = (buffer) => new JSDOM(String(buffer), { contentType: 'text/xml' }).window.document;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const pageFile = path.join(ROOT, '_ebook-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>The book</title>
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
<script src="/plugins/ebook-export/aurora-ebook-export.js"></script>
<script>
window.ready = AuroraDocs.create('#host', {
  id: 'ebook', plugins: ['ebook-export'],
  pluginOptions: { 'ebook-export': { title: 'The book', author: 'Ada Lovelace' } }
}).then(function (ed) { window.ed = ed; return true; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_ebook-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  await p.evaluate((img) => {
    window.ed.setHTML('<h1>' + 'Quarterly report' + '</h1>' +
      '<h2>Sales</h2><p>Revenue rose in every region.</p>' +
      '<ul><li>North</li><li>South</li></ul>' +
      '<p><a href="https://example.com/">A link</a> and <strong>bold</strong>.</p>' +
      '<figure><img src="' + img + '" alt="A dot" width="20" height="20"><figcaption>A dot</figcaption></figure>');
  }, PNG);
  await p.waitForTimeout(150);

  const bytesOf = async (kind) => Buffer.from(await p.evaluate(async (kind) => {
    const bytes = kind === 'odt'
      ? await window.ed.getPlugin('ebook-export').buildOdt()
      : await window.ed.getPlugin('ebook-export').buildEpub();
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }, kind), 'base64');

  const epub = unzip(await bytesOf('epub'));
  const names = [...epub.files.keys()];
  check('the EPUB is a ZIP and holds the package files', epub.files.size >= 6, names.join(', '));
  check('mimetype is the first entry in the file', epub.order[0] && epub.order[0].name === 'mimetype' &&
    epub.order[0].localAt === 0, JSON.stringify(epub.order.slice(0, 2)));
  check('mimetype is stored, not deflated', epub.order[0] && epub.order[0].stored);
  check('mimetype says application/epub+zip',
    epub.files.has('mimetype') && String(epub.files.get('mimetype')) === 'application/epub+zip',
    epub.files.get('mimetype') && String(epub.files.get('mimetype')));
  check('every entry inflates and its CRC, size and header agree', epub.problems.length === 0,
    epub.problems.join(', '));

  const container = epub.files.get('META-INF/container.xml');
  check('container.xml names the package document',
    !!container && /full-path="OEBPS\/content\.opf"/.test(String(container)), container && String(container).slice(0, 160));
  const opf = epub.files.get('OEBPS/content.opf');
  check('the package document has the title, the author and the language',
    !!opf && /<dc:title>The book<\/dc:title>/.test(String(opf)) &&
    /<dc:creator>Ada Lovelace<\/dc:creator>/.test(String(opf)) && /<dc:language>en<\/dc:language>/.test(String(opf)),
    opf && String(opf).slice(0, 400));

  const chapterName = names.find((n) => /^OEBPS\/chapter-\d+\.xhtml$/.test(n));
  const chapterDoc = chapterName ? xml(epub.files.get(chapterName)) : null;
  const chapterBody = chapterDoc ? chapterDoc.querySelector('body') : null;
  const bodyText = chapterBody ? chapterBody.textContent.replace(/\s+/g, ' ') : '';
  check('the chapter parses as XML', !!chapterDoc && !/parsererror/i.test(chapterDoc.documentElement.nodeName),
    chapterName && String(epub.files.get(chapterName)).slice(0, 160));
  check('the chapter carries the heading and the paragraph',
    bodyText.indexOf('Quarterly report') >= 0 && bodyText.indexOf('Revenue rose in every region.') >= 0, bodyText.slice(0, 160));
  check('the chapter keeps the list and the link',
    !!chapterDoc && chapterDoc.querySelectorAll('li').length === 2 &&
    chapterDoc.querySelector('a') && chapterDoc.querySelector('a').getAttribute('href') === 'https://example.com/');

  const imageName = names.find((n) => /^OEBPS\/images\/.+\.png$/.test(n));
  const imageBytes = imageName ? epub.files.get(imageName) : null;
  check('the picture travels inside the book',
    !!imageBytes && imageBytes.length > 50 && imageBytes[0] === 0x89 && imageBytes.toString('latin1', 1, 4) === 'PNG',
    imageName);
  check('the chapter points at the picture inside the book',
    !!chapterDoc && !!chapterDoc.querySelector('img') &&
    /^images\/.+\.png$/.test(chapterDoc.querySelector('img').getAttribute('src')),
    chapterDoc && chapterDoc.querySelector('img') && chapterDoc.querySelector('img').getAttribute('src'));
  const nav = epub.files.get('OEBPS/nav.xhtml');
  check('the navigation document links the chapter',
    !!nav && !!chapterName && String(nav).indexOf(chapterName.replace('OEBPS/', '')) >= 0,
    nav && String(nav).slice(0, 160));

  const odt = unzip(await bytesOf('odt'));
  const odtNames = [...odt.files.keys()];
  check('the ODT is a ZIP with its four parts',
    ['mimetype', 'content.xml', 'styles.xml', 'meta.xml', 'META-INF/manifest.xml'].every((n) => odt.files.has(n)),
    odtNames.join(', '));
  check('the ODT mimetype is first and stored', odt.order[0] && odt.order[0].name === 'mimetype' &&
    odt.order[0].stored && odt.order[0].localAt === 0, JSON.stringify(odt.order.slice(0, 2)));
  check('the ODT mimetype says application/vnd.oasis.opendocument.text',
    String(odt.files.get('mimetype')) === 'application/vnd.oasis.opendocument.text', String(odt.files.get('mimetype')));
  check('every ODT entry inflates and its CRC, size and header agree', odt.problems.length === 0, odt.problems.join(', '));
  const content = odt.files.get('content.xml');
  const contentDoc = content ? xml(content) : null;
  check('content.xml parses as XML', !!contentDoc && !/parsererror/i.test(contentDoc.documentElement.nodeName),
    content && String(content).slice(0, 160));
  check('content.xml carries the heading and the paragraph',
    !!contentDoc && String(contentDoc.documentElement.textContent).indexOf('Quarterly report') >= 0 &&
    String(contentDoc.documentElement.textContent).indexOf('Revenue rose in every region.') >= 0);
  const manifest = odt.files.get('META-INF/manifest.xml');
  check('the ODT manifest names content.xml',
    !!manifest && /manifest:full-path="content\.xml"/.test(String(manifest)));
  check('the ODT keeps the picture in Pictures/',
    odtNames.some((n) => /^Pictures\/.+\.png$/.test(n)));

  // An empty document is refused before anything is written; the notice carries the reason.
  const empty = await p.evaluate(async () => {
    window.ed.setHTML('<p>   </p>');
    const out = {};
    for (const kind of ['epub', 'odt']) {
      try {
        await window.ed.getPlugin('ebook-export')[kind === 'epub' ? 'buildEpub' : 'buildOdt']();
        out[kind] = 'built';
      } catch (err) { out[kind] = (err && err.message) || 'rejected'; }
    }
    return out;
  });
  check('an empty document is refused for both kinds',
    /empty/i.test(empty.epub) && /empty/i.test(empty.odt), JSON.stringify(empty));

  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(pageFile); } catch (err) { /* already gone */ }
}

console.log(ok + '/' + total + ' ebook export checks pass');
process.exit(ok === total ? 0 : 1);
