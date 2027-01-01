// Server-side export: DOCX, EPUB, ODT and email HTML built in Node with no DOM or npm deps.
// The ZIPs are verified entry by entry (order, stored mimetype, CRC, inflate) and the XML parts
// are parsed, so an invalid package fails here instead of in Word or a reader.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import {
  toDocx, toEpub, toOdt, toEmailHtml, toEmailText, exportBuffer,
  DOCX_MIME, EPUB_MIME, ODT_MIME
} from '../server/export.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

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
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdAt = buf.readUInt32LE(eocd + 16);
  if (cdAt + cdSize > buf.length) throw new Error('central directory past end');
  const files = new Map();
  const order = [];
  const problems = [];
  let at = cdAt;
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) throw new Error('bad central entry ' + n);
    const method = buf.readUInt16LE(at + 10);
    const crc = buf.readUInt32LE(at + 16);
    const csize = buf.readUInt32LE(at + 20);
    const usize = buf.readUInt32LE(at + 24);
    const nameLen = buf.readUInt16LE(at + 28);
    const extraLen = buf.readUInt16LE(at + 30);
    const commentLen = buf.readUInt16LE(at + 32);
    const localAt = buf.readUInt32LE(at + 42);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLen);
    at += 46 + nameLen + extraLen + commentLen;
    if (buf.readUInt32LE(localAt) !== 0x04034b50) { problems.push(name + ': bad local header'); continue; }
    const lMethod = buf.readUInt16LE(localAt + 8);
    const lCrc = buf.readUInt32LE(localAt + 14);
    const lCsize = buf.readUInt32LE(localAt + 18);
    const lUsize = buf.readUInt32LE(localAt + 22);
    const lNameLen = buf.readUInt16LE(localAt + 26);
    const lExtraLen = buf.readUInt16LE(localAt + 28);
    const dataAt = localAt + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(dataAt, dataAt + lCsize);
    let data;
    try {
      if (lMethod === 0) data = Buffer.from(raw);
      else if (lMethod === 8) data = inflateRawSync(raw);
      else { problems.push(name + ': unsupported method ' + lMethod); continue; }
    } catch (err) {
      problems.push(name + ': inflate failed: ' + err.message);
      continue;
    }
    if (method !== lMethod || lCrc !== crc || lCsize !== csize || lUsize !== usize) problems.push(name + ': header mismatch');
    if (data.length !== usize) problems.push(name + ': size mismatch');
    if (crc32(data) !== crc) problems.push(name + ': CRC mismatch');
    files.set(name, data);
    order.push({ name, method, stored: method === 0, localAt });
  }
  return { files, order, problems };
}

const parseXml = (text) => new JSDOM(String(text), { contentType: 'application/xml' }).window.document;
const textOf = (doc) => String(doc.documentElement.textContent || '').replace(/\s+/g, ' ');

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';
const FIXTURE = '<!doctype html><html><body>'
  + '<h1>Quarterly report</h1><p>Revenue rose in every region.</p>'
  + '<h2>Sales</h2><p><strong>Bold</strong>, <em>italic</em>, <u>under</u>, <s>gone</s>, <code>code</code>, '
  + '<a href="https://example.com/page">a link</a> and <a href="/local">a relative link</a>.</p>'
  + '<ul><li>North</li><li>South<ul><li>Nested</li></ul></li></ul>'
  + '<ol type="a" start="3"><li>Third</li><li>Fourth</li></ol>'
  + '<table><thead><tr><th>Name</th><th>Score</th></tr></thead><tbody><tr><td>Ada</td><td>10</td></tr></tbody></table>'
  + '<figure><img src="' + PNG + '" alt="A dot" width="20" height="20"><figcaption>A dot caption</figcaption></figure>'
  + '<blockquote><p>Quoted words.</p></blockquote>'
  + '<p><a href="button">Act now</a></p>'
  + '<pre>line one\nline two</pre>'
  + '<hr class="page-break"><p>After the break.</p>'
  + '<script>window.pwned = true</script><p onclick="alert(1)">Safe <a href="javascript:alert(1)">bad link</a>'
  + '<img src="x" onerror="alert(1)" alt="bad"></p>'
  + '</body></html>';

const OPTIONS = { title: 'The book', author: 'Ada Lovelace', lang: 'en-US', subject: 'Finance', date: '2026-12-31T10:00:00Z', version: '1.2' };

/* ---------- DOCX ---------- */

const docxBuf = await toDocx(FIXTURE, OPTIONS);
const docx = unzip(docxBuf);
check('DOCX is a ZIP with no header problems', docxBuf.subarray(0, 2).toString() === 'PK' && docx.problems.length === 0, docx.problems.join('; '));
check('DOCX holds the package parts', ['[Content_Types].xml', '_rels/.rels', 'docProps/core.xml', 'docProps/app.xml',
  'word/document.xml', 'word/styles.xml', 'word/numbering.xml', 'word/_rels/document.xml.rels',
  'word/media/image1.png'].every((n) => docx.files.has(n)), [...docx.files.keys()].join(', '));
const docxRaw = docx.files.get('word/document.xml').toString('utf8');
const docxDoc = parseXml(docxRaw);
check('word/document.xml is well-formed XML', !/parsererror/i.test(docxDoc.documentElement.nodeName) && docxDoc.documentElement.nodeName === 'w:document');
const docxText = textOf(docxDoc);
check('the document keeps the heading and paragraph text', /Quarterly report/.test(docxText) && /Revenue rose in every region\./.test(docxText));
check('headings map to Heading styles', /w:pStyle w:val="Heading1"/.test(docxRaw) && /w:pStyle w:val="Heading2"/.test(docxRaw));
check('bold, italic, underline and code runs survive', /<w:b\/>/.test(docxRaw)
  && /<w:i\/>/.test(docxRaw) && /<w:u w:val="single"\/>/.test(docxRaw)
  && /Consolas/.test(docxRaw));
check('lists use numbering', /<w:numPr>/.test(docxRaw) && /w:numId w:val="1"/.test(docxRaw)
  && /lowerLetter/.test(docx.files.get('word/numbering.xml').toString('utf8')));
check('tables map to a Word table with a header row and header shading', /<w:tbl>/.test(docxRaw)
  && /<w:tblHeader\/>/.test(docxRaw) && /w:fill="F2F2F2"/.test(docxRaw)
  && /<w:tc>/.test(docxRaw));
const docxRels = docx.files.get('word/_rels/document.xml.rels').toString('utf8');
check('links become external relationships and images embed', /Target="https:\/\/example\.com\/page" TargetMode="External"/.test(docxRels)
  && /Target="media\/image1\.png"/.test(docxRels) && /r:embed="rId/.test(docxRaw));
check('the embedded picture has PNG bytes', docx.files.get('word/media/image1.png')[0] === 0x89
  && docx.files.get('word/media/image1.png').subarray(1, 4).toString('latin1') === 'PNG');
check('figcaption, blockquote and page break map to Word constructs', /Caption/.test(docxRaw)
  && /w:pStyle w:val="Quote"/.test(docxRaw) && /w:br w:type="page"/.test(docxRaw));
check('scripts, handlers and javascript: URLs do not reach the DOCX', !/pwned|alert\(1\)|javascript:/i.test(docxRaw)
  && !/target="javascript:/i.test(docxRels));
const docxCore = parseXml(docx.files.get('docProps/core.xml').toString('utf8'));
check('core properties carry title, creator, subject and date', /The book/.test(textOf(docxCore))
  && /Ada Lovelace/.test(textOf(docxCore)) && /Finance/.test(textOf(docxCore)) && /2026-12-31T10:00:00/.test(textOf(docxCore)));
const docxAgain = await toDocx(FIXTURE, OPTIONS);
check('DOCX output is deterministic', docxBuf.equals(docxAgain));

/* ---------- EPUB ---------- */

const EPUB_OPTIONS = Object.assign({}, OPTIONS, { chapterLevel: 2 });
const epubBuf = await toEpub(FIXTURE, EPUB_OPTIONS);
const epub = unzip(epubBuf);
check('EPUB is a ZIP with no header problems', epub.problems.length === 0, epub.problems.join('; '));
check('EPUB mimetype is first, stored and correct', epub.order[0] && epub.order[0].name === 'mimetype'
  && epub.order[0].stored && epub.order[0].localAt === 0
  && epub.files.get('mimetype').toString('utf8') === 'application/epub+zip', JSON.stringify(epub.order[0]));
check('EPUB holds container, package, nav, style, chapters and images',
  ['META-INF/container.xml', 'OEBPS/content.opf', 'OEBPS/nav.xhtml', 'OEBPS/style.css',
    'OEBPS/chapter-1.xhtml', 'OEBPS/chapter-2.xhtml', 'OEBPS/images/image1.png'].every((n) => epub.files.has(n)),
  [...epub.files.keys()].join(', '));
const containerRaw = epub.files.get('META-INF/container.xml').toString('utf8');
const container = parseXml(containerRaw);
check('container.xml names OEBPS/content.opf as XML', /full-path="OEBPS\/content\.opf"/.test(containerRaw) && !/parsererror/i.test(container.documentElement.nodeName));
const opfRaw = epub.files.get('OEBPS/content.opf').toString('utf8');
const opfDoc = parseXml(opfRaw);
const opfText = opfDoc.documentElement.textContent;
check('the OPF parses and carries the metadata', !/parsererror/i.test(opfDoc.documentElement.nodeName)
  && /The book/.test(opfText) && /Ada Lovelace/.test(opfText) && /en-US/.test(opfText) && /urn:uuid:/.test(opfText)
  && /schema:version/.test(opfRaw));
check('the OPF manifest and spine name the chapters and images', /href="chapter-1\.xhtml"/.test(opfRaw)
  && /href="chapter-2\.xhtml"/.test(opfRaw) && /href="images\/image1\.png"/.test(opfRaw)
  && /href="nav\.xhtml"/.test(opfRaw) && /idref="ch1"/.test(opfRaw) && /idref="ch2"/.test(opfRaw));
const ch1Raw = epub.files.get('OEBPS/chapter-1.xhtml').toString('utf8');
const ch2Raw = epub.files.get('OEBPS/chapter-2.xhtml').toString('utf8');
const ch1 = parseXml(ch1Raw);
const ch2 = parseXml(ch2Raw);
check('chapters parse as XML with the expected heading split', !/parsererror/i.test(ch1.documentElement.nodeName)
  && !/parsererror/i.test(ch2.documentElement.nodeName) && /Quarterly report/.test(textOf(ch1))
  && /Revenue rose in every region/.test(textOf(ch1)) && /Sales/.test(textOf(ch2)) && /North/.test(textOf(ch2)));
check('the chapter keeps lists, links, table and image', /<ul>/.test(ch2Raw) && /<ol/.test(ch2Raw)
  && /href="https:\/\/example\.com\/page"/.test(ch2Raw) && /<table>/.test(ch2Raw)
  && /<img src="images\/image1\.png" alt="A dot"/.test(ch2Raw));
const navRaw = epub.files.get('OEBPS/nav.xhtml').toString('utf8');
const navDoc = parseXml(navRaw);
check('the navigation document links the chapters', !/parsererror/i.test(navDoc.documentElement.nodeName)
  && /href="chapter-1\.xhtml"/.test(navRaw) && /href="chapter-2\.xhtml"/.test(navRaw));
check('scripts and unsafe URLs do not reach the EPUB', !/pwned|alert\(1\)|javascript:/i.test(ch1Raw + ch2Raw));
check('the EPUB picture is inside the package', epub.files.get('OEBPS/images/image1.png')[0] === 0x89);
const epubAgain = await toEpub(FIXTURE, EPUB_OPTIONS);
check('EPUB output is deterministic', epubBuf.equals(epubAgain));

/* ---------- ODT ---------- */

const odtBuf = await toOdt(FIXTURE, OPTIONS);
const odt = unzip(odtBuf);
check('ODT is a ZIP with no header problems', odt.problems.length === 0, odt.problems.join('; '));
check('ODT mimetype is first, stored and correct', odt.order[0] && odt.order[0].name === 'mimetype'
  && odt.order[0].stored && odt.order[0].localAt === 0
  && odt.files.get('mimetype').toString('utf8') === ODT_MIME, JSON.stringify(odt.order[0]));
check('ODT holds its parts and pictures', ['mimetype', 'META-INF/manifest.xml', 'content.xml', 'styles.xml', 'meta.xml', 'Pictures/image1.png']
  .every((n) => odt.files.has(n)), [...odt.files.keys()].join(', '));
const odtRaw = odt.files.get('content.xml').toString('utf8');
const odtContent = parseXml(odtRaw);
const odtHtml = odtRaw;
const odtText = textOf(odtContent);
check('content.xml parses and keeps the document text', !/parsererror/i.test(odtContent.documentElement.nodeName)
  && /Quarterly report/.test(odtText) && /Revenue rose in every region\./.test(odtText));
check('headings, inline styles, links and lists map to ODF', /text:outline-level="1"/.test(odtHtml)
  && /text:style-name="Strong"/.test(odtHtml) && /text:style-name="Emphasis"/.test(odtHtml)
  && /text:a[^>]*xlink:href="https:\/\/example\.com\/page"/.test(odtHtml)
  && /text:list[^>]*text:style-name="BulletList"/.test(odtHtml) && /text:style-name="NumberList"/.test(odtHtml));
check('tables, images and captions map to ODF', /<table:table /.test(odtHtml) && /<table:table-header-rows>/.test(odtHtml)
  && /draw:image[^>]*xlink:href="Pictures\/image1\.png"/.test(odtHtml) && /text:style-name="Caption"/.test(odtHtml));
const odtManifestRaw = odt.files.get('META-INF/manifest.xml').toString('utf8');
const odtMeta = parseXml(odt.files.get('meta.xml').toString('utf8'));
const odtStyles = parseXml(odt.files.get('styles.xml').toString('utf8'));
const odtManifest = parseXml(odtManifestRaw);
check('meta, styles and manifest parse as XML', ![odtMeta, odtStyles, odtManifest].some((d) => /parsererror/i.test(d.documentElement.nodeName)));
check('the ODT metadata and manifest carry the document details', /The book/.test(textOf(odtMeta))
  && /Ada Lovelace/.test(textOf(odtMeta)) && /2026-12-31T10:00:00/.test(textOf(odtMeta))
  && /manifest:full-path="Pictures\/image1\.png"/.test(odtManifestRaw));
check('scripts and unsafe URLs do not reach the ODT', !/pwned|alert\(1\)|javascript:/i.test(odtHtml));
const odtAgain = await toOdt(FIXTURE, OPTIONS);
check('ODT output is deterministic', odtBuf.equals(odtAgain));

/* ---------- email ---------- */

const EMAIL_OPTIONS = Object.assign({}, OPTIONS, {
  subject: 'Quarterly news', preheader: 'Revenue up', baseUrl: 'https://example.com/news/',
  brandColor: '#0b7285', dark: true
});
const mail = toEmailHtml(FIXTURE, EMAIL_OPTIONS);
check('the email is a complete HTML document with a 640 px shell table', /^<!doctype html>/i.test(mail)
  && /<html lang="en-US">/.test(mail) && /width="640"/.test(mail) && /role="presentation"/.test(mail)
  && /<meta name="color-scheme" content="light dark">/.test(mail));
check('the email carries the subject, preheader and responsive/dark CSS', /<title>Quarterly news<\/title>/.test(mail)
  && /display:none[^"]*"[^>]*>Revenue up/.test(mail) && /@media \(max-width:600px\)/.test(mail)
  && /prefers-color-scheme:dark/.test(mail));
check('the email resolves relative links and images against baseUrl', /href="https:\/\/example\.com\/local"/.test(mail)
  && /href="https:\/\/example\.com\/news\/button"/.test(mail) && /href="https:\/\/example\.com\/page"/.test(mail),
  (mail.match(/href="[^"]*"/g) || []).join(', '));
check('the email inlines styles and applies the brand colour to a call-to-action link', /background-color:#0b7285/.test(mail)
  && /href="https:\/\/example\.com\/news\/button"[^>]*class="ad-email-cta"/.test(mail) || /class="ad-email-cta"[^>]*href="https:\/\/example\.com\/news\/button"/.test(mail),
  mail.slice(mail.indexOf('background-color:#0b7285') - 200, mail.indexOf('background-color:#0b7285') + 200));
check('the email is sanitised: no script, handler, class noise or javascript: link', !/pwned|onerror|onclick|javascript:/i.test(mail)
  && !/class="(?!ad-email|body)/.test(mail) && !/<script/i.test(mail));
const emailText = toEmailText(FIXTURE, OPTIONS);
check('the plain-text part keeps the readable words without markup', /Quarterly report/.test(emailText)
  && /Revenue rose in every region\./.test(emailText) && !/[<>]/.test(emailText));
check('email output is deterministic', mail === toEmailHtml(FIXTURE, EMAIL_OPTIONS));

/* ---------- shared contract and parity ---------- */

const fromBuffer = await exportBuffer('docx', FIXTURE, OPTIONS);
check('exportBuffer builds the same DOCX bytes', Buffer.compare(fromBuffer, docxBuf) === 0);
let badFormat = '';
try { await exportBuffer('pdf', FIXTURE); } catch (err) { badFormat = err.message; }
check('an unsupported format rejects with a clear error', /Unsupported export format: pdf/.test(badFormat), badFormat);
check('the exported MIME constants match the packages', DOCX_MIME === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  && EPUB_MIME === 'application/epub+zip' && ODT_MIME === 'application/vnd.oasis.opendocument.text');

// The browser plugin tests expect these package facts; a server export that keeps them can be
// opened beside a browser export with the same metadata.
const browserFacts = [
  /<dc:title>The book<\/dc:title>/.test(opfRaw),
  /<dc:creator>Ada Lovelace<\/dc:creator>/.test(opfRaw),
  /<dc:language>en-US<\/dc:language>/.test(opfRaw),
  /application\/vnd\.oasis\.opendocument\.text/.test(odt.files.get('mimetype').toString('utf8')),
  /<dc:title>The book<\/dc:title>/.test(odt.files.get('meta.xml').toString('utf8')),
  /<dc:title>The book<\/dc:title>/.test(docx.files.get('docProps/core.xml').toString('utf8')),
  /<w:document /.test(docxRaw)
];
check('the server packages match the browser export metadata and structure', browserFacts.every(Boolean), browserFacts.join(','));
check('the fixture has no sanitised payload left in any output',
  !/pwned|onerror|onclick|javascript:/i.test([...docx.files.values()].map((b) => b.toString('utf8')).join('')
    + [...epub.files.values()].map((b) => b.toString('utf8')).join('')
    + [...odt.files.values()].map((b) => b.toString('utf8')).join('') + mail));

// Assets map: a picture from the host's file store, no data: URL or network needed.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-export-'));
try {
  const pngBytes = Buffer.from(PNG.split(',')[1], 'base64');
  const html = '<p><img src="photo.png" alt="Stored photo" width="30" height="20"></p>';
  const withAsset = await exportBuffer('docx', html, { title: 'Assets', assets: { 'photo.png': pngBytes } });
  const assetZip = unzip(withAsset);
  check('an image from the assets map embeds in DOCX', assetZip.files.has('word/media/image1.png')
    && assetZip.files.get('word/media/image1.png').equals(pngBytes), [...assetZip.files.keys()].join(', '));
  const cliOut = path.join(tmp, 'out.docx');
  const inputFile = path.join(tmp, 'in.html');
  fs.writeFileSync(inputFile, '<h1>CLI</h1><p>Hello from the command line.</p>');
  execFileSync(process.execPath, [path.join(ROOT, 'examples', 'server-export.mjs'), inputFile, cliOut, '--format', 'docx', '--title', 'CLI title'], { cwd: ROOT });
  const cliZip = unzip(fs.readFileSync(cliOut));
  check('the CLI example writes a valid DOCX', cliZip.problems.length === 0 && /Hello from the command line\./.test(textOf(parseXml(cliZip.files.get('word/document.xml').toString('utf8')))));
  const epubOut = path.join(tmp, 'out.epub');
  execFileSync(process.execPath, [path.join(ROOT, 'examples', 'server-export.mjs'), inputFile, epubOut, '--title', 'CLI book', '--author', 'Ada'], { cwd: ROOT });
  check('the CLI example picks EPUB from the extension', unzip(fs.readFileSync(epubOut)).files.has('OEBPS/content.opf'));
  const mailOut = path.join(tmp, 'mail.html');
  execFileSync(process.execPath, [path.join(ROOT, 'examples', 'server-export.mjs'), inputFile, mailOut, '--subject', 'CLI mail'], { cwd: ROOT });
  check('the CLI example writes email HTML', /CLI mail/.test(fs.readFileSync(mailOut, 'utf8')) && /width="640"/.test(fs.readFileSync(mailOut, 'utf8')));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(ok + '/' + total + ' server export checks pass');
if (ok !== total) process.exitCode = 1;
