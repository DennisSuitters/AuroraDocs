// The pre-export check names what a reader would trip over, and a cover picture becomes a real
// cover page. The ZIP is read back here with a parser that is independent of the writer, so a
// cover entry that is on the manifest but not in the file shows up as a failed check.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

/** Every entry of a stored ZIP, in file order. */
function unzip(buf) {
  const files = new Map(), order = [];
  let at = 0;
  while (at + 30 <= buf.length && buf.readUInt32LE(at) === 0x04034b50) {
    const method = buf.readUInt16LE(at + 8);
    const size = buf.readUInt32LE(at + 18);
    const nameLen = buf.readUInt16LE(at + 26);
    const extraLen = buf.readUInt16LE(at + 28);
    const name = buf.toString('utf8', at + 30, at + 30 + nameLen);
    const dataAt = at + 30 + nameLen + extraLen;
    files.set(name, buf.subarray(dataAt, dataAt + size));
    order.push({ name, method });
    at = dataAt + size;
  }
  return { files, order };
}

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];

const probeFile = path.join(ROOT, '_ebook-qa-test.html');
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>Ebook check</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="plain"></div><div id="covered"></div><div id="broken"></div>' +
  '<div id="badcover"></div><div id="badurl"></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/plugins/ebook-export/aurora-ebook-export.js"></script>' +
  '<script>' +
  'window.ready = Promise.all([' +
  'AuroraDocs.create("#plain", { id: "plain", plugins: ["ebook-export"],' +
  ' pluginOptions: { "ebook-export": { title: "The book", author: "Ada Lovelace" } } }),' +
  'AuroraDocs.create("#covered", { id: "covered", plugins: ["ebook-export"],' +
  ' pluginOptions: { "ebook-export": { title: "Covered book", cover: ' + JSON.stringify(PNG) + ' } } }),' +
  'AuroraDocs.create("#broken", { id: "broken", plugins: ["ebook-export"],' +
  ' pluginOptions: { "ebook-export": { title: "Broken cover", cover: "https://127.0.0.1:1/none.png" } } }),' +
  'AuroraDocs.create("#badcover", { id: "badcover", plugins: ["ebook-export"],' +
  ' pluginOptions: { "ebook-export": { title: "Bad cover", cover: "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==" } } }),' +
  'AuroraDocs.create("#badurl", { id: "badurl", plugins: ["ebook-export"],' +
  ' pluginOptions: { "ebook-export": { title: "Bad cover URL", cover: "/package.json" } } })' +
  ']).then(function (list) { window.eds = list; return true; });' +
  '</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_ebook-qa-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  // A document with the three faults the panel names: no alt, a skipped heading, a bad link.
  const doc = '<h1>Quarterly report</h1><h3>Sales</h3>' +
    '<p><img src="' + PNG + '"><a href="/local/page">A local link</a></p>';
  const qa = await p.evaluate((html) => {
    const ed = window.eds[0];
    ed.setHTML(html);
    return ed.getPlugin('ebook-export').qa();
  }, doc);
  check('the check reports a picture without alt text',
    qa.some((item) => item.kind === 'alt'), JSON.stringify(qa));
  check('the check reports the skipped heading level',
    qa.some((item) => item.kind === 'heading' && /h1/.test(item.message) && /h3/.test(item.message)), JSON.stringify(qa));
  check('the check reports a link that is not http, mailto, tel or a section',
    qa.some((item) => item.kind === 'link'), JSON.stringify(qa));
  check('every item carries a translated message', qa.every((item) => !!item.message));

  const panel = await p.evaluate(async () => {
    const ed = window.eds[0];
    ed.setHTML('<h1>Quarterly report</h1><h3>Sales</h3><p><img src="' +
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' +
      '"></p>');
    await new Promise((r) => setTimeout(r, 100));
    const button = document.querySelector('#plain [data-cmd="exportCheck"]');
    if (!button) return { error: 'no check button' };
    button.click();
    await new Promise((r) => setTimeout(r, 250));
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog' };
    return {
      items: dlg.querySelectorAll('li').length,
      epub: dlg.textContent.indexOf('EPUB') >= 0,
      cancel: [...dlg.querySelectorAll('button')].some((el) => /Cancel|Abbrechen/.test(el.textContent)),
      downloads: 0
    };
  });
  check('the panel lists the problems', !panel.error && panel.items >= 2, JSON.stringify(panel));
  check('the panel offers an EPUB button and a cancel button', !panel.error && panel.epub && panel.cancel, JSON.stringify(panel));

  const clean = await p.evaluate(async () => {
    const ed = window.eds[0];
    ed.setHTML('<h1>Report</h1><h2>Sales</h2><p>All good.</p>');
    document.querySelector('dialog[open]') && document.querySelector('dialog[open]').close();
    await new Promise((r) => setTimeout(r, 100));
    const button = document.querySelector('#plain [data-cmd="exportCheck"]');
    button.click();
    await new Promise((r) => setTimeout(r, 250));
    const dlg = document.querySelector('dialog[open]');
    const text = dlg ? dlg.textContent : '';
    return { ready: /ready to export|bereit zum Export/.test(text), items: dlg ? dlg.querySelectorAll('li').length : -1 };
  });
  check('a clean document says it is ready and lists nothing', clean.ready && clean.items === 0, JSON.stringify(clean));

  const build = (index) => p.evaluate(async (index) => {
    const ed = window.eds[index];
    const plugin = ed.getPlugin('ebook-export');
    const bytes = await plugin.buildEpub();
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return { base64: btoa(binary) };
  }, index);

  const plain = await build(0);
  const plainZip = unzip(Buffer.from(plain.base64, 'base64'));
  check('a plain build has no cover page', !plainZip.files.has('OEBPS/cover.xhtml'));

  // The cover builds only when the document has content; give every editor the same text.
  await p.evaluate(() => {
    window.eds.forEach((ed) => ed.setHTML('<h1>Report</h1><p>The text.</p>'));
  });
  const covered = await build(1);
  const zip = unzip(Buffer.from(covered.base64, 'base64'));
  check('the archive holds a cover page', zip.files.has('OEBPS/cover.xhtml'));
  check('the cover picture is stored in the archive',
    [...zip.files.keys()].some((name) => /^OEBPS\/images\/cover\.png$/.test(name)));
  const opf = String(zip.files.get('OEBPS/content.opf') || '');
  check('the manifest marks the cover picture', /properties="cover-image"/.test(opf), opf.slice(0, 400));
  check('the reading order starts with the cover', /<spine><itemref idref="cover"/.test(opf),
    opf.slice(opf.indexOf('<spine>')));
  check('the package keeps the legacy cover meta', /<meta name="cover" content="cover-image"\/>/.test(opf));
  const nav = String(zip.files.get('OEBPS/nav.xhtml') || '');
  check('the contents list the cover first', /<ol><li><a href="cover\.xhtml">/.test(nav), nav.slice(0, 400));
  const coverPage = String(zip.files.get('OEBPS/cover.xhtml') || '');
  check('the cover page shows the picture', /<img src="images\/cover\.png"/.test(coverPage), coverPage.slice(0, 300));

  const broken = await build(2);
  check('an unreadable cover does not stop the file', broken.base64.length > 100, String(broken.base64.length));
  const brokenZip = unzip(Buffer.from(broken.base64, 'base64'));
  check('an unreadable cover leaves no cover page', !brokenZip.files.has('OEBPS/cover.xhtml'));

  const badCoverZip = unzip(Buffer.from((await build(3)).base64, 'base64'));
  check('a non-image data URL cover is refused', !badCoverZip.files.has('OEBPS/cover.xhtml'));
  const badUrlZip = unzip(Buffer.from((await build(4)).base64, 'base64'));
  check('a non-image remote cover is refused', !badUrlZip.files.has('OEBPS/cover.xhtml'));

  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (err) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' ebook check and cover checks pass');
process.exit(ok === total ? 0 : 1);
