// Save, clean and export round trips for the fourteen new authoring plugins. The same document goes
// through the browser, Node and PHP cleaners, the email export and the EPUB/ODT archives, and every
// reader must still find the tabs, gallery, index, figure list, anchors, special character, watermark,
// QR code, timeline, reading badge exclusion, sign-off and table of authorities.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { JSDOM } from 'jsdom';
import { sanitize as nodeSanitize } from '../server/render.mjs';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 500) : ''));
};

/* ---------- ZIP reading (same small parser as test/authoring-export.mjs) ---------- */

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

/* ---------- the editor page ---------- */

const core = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurora-modals.js', 'aurora-commands.js', 'aurora-extras.js'];
const plugins = [
  'content-index/aurora-content-index.js',
  'templates/aurora-templates.js',
  'ebook-export/aurora-ebook-export.js',
  'special-chars/aurora-special-chars.js',
  'tabs/aurora-tabs.js',
  'document-index/aurora-document-index.js',
  'table-of-figures/aurora-table-of-figures.js',
  'gallery/aurora-gallery.js',
  'anchors/aurora-anchors.js',
  'print-layout/aurora-print-layout.js',
  'watermark/aurora-watermark.js',
  'qr-code/aurora-qr-code.js',
  'timeline/aurora-timeline.js',
  'reading-time/aurora-reading-time.js',
  'text-to-speech/aurora-text-to-speech.js',
  'sign-off/aurora-sign-off.js',
  'table-of-authorities/aurora-table-of-authorities.js'
];
const pageFile = path.join(ROOT, '_plugin-roundtrip-test.html');
fs.writeFileSync(pageFile, '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Round trip</title>'
  + '<link rel="stylesheet" href="/css/auroradocs.css"></head><body><div id="host"></div>'
  + core.map((f) => '<script src="/js/' + f + '"></script>').join('')
  + plugins.map((f) => '<script src="/plugins/' + f + '"></script>').join('')
  + '<script>window.ready = AuroraDocs.create("#host", {'
  + ' id: "roundtrip", iconPath: "/icons/", langPath: "/lang/", title: "Round trip",'
  + ' plugins: ["templates", "ebook-export", "special-chars", "tabs", "document-index", "table-of-figures", "gallery", "anchors", "print-layout", "watermark", "qr-code", "timeline", "reading-time", "text-to-speech", "sign-off", "table-of-authorities"],'
  + ' pluginOptions: { gallery: { items: ['
  + '   { id: "teal", name: "Teal shapes", src: "shape-teal.svg", alt: "Teal alt", caption: "Teal caption", width: 320, height: 200 },'
  + '   { id: "orange", name: "Orange rings", src: "shape-orange.svg", alt: "Orange alt", caption: "Orange caption", width: 320, height: 200 }'
  + ' ] } },'
  + ' initialContent: "<p>Start.</p>"'
  + '}).then(function (ed) { window.ed = ed; return true; });</script></body></html>');

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox']
});
const errs = [];
try {
  const p = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_plugin-roundtrip-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const built = await p.evaluate(async () => {
    const ed = window.ed;
    ed.setHTML('<h2 id="intro">Round trip document</h2>'
      + '<p id="end">Start text with a term and a marker at the end. '
      + '<span class="ad-authority" id="ad-miranda">Miranda v. Arizona</span> </p>'
      + '<figure id="logo-figure"><img src="/favicon.svg" alt="Logo alt"><figcaption>Logo caption</figcaption></figure>'
      + '<table><caption>Revenue table</caption><tbody><tr><td>Q1</td><td>120</td></tr></tbody></table>');
    const atEnd = () => {
      const para = ed.editable.querySelector('#end');
      const r = document.createRange();
      r.setStart(para, para.childNodes.length);
      r.collapse(true);
      ed._setSelectionRange(r);
    };
    atEnd();
    ed.getPlugin('tabs').insert([
      { title: 'First tab', body: 'Visible tab body' },
      { title: 'Second tab', body: 'Hidden tab body' }
    ]);
    atEnd();
    await ed.getPlugin('gallery').insert(['teal', 'orange'], 'Gallery caption');
    atEnd();
    ed.getPlugin('special-chars').insert('€');
    atEnd();
    ed.getPlugin('anchors').insert('section-two');
    ed.getPlugin('anchors').link('intro', 'Jump to intro');
    ed.getPlugin('document-index').markAll('term');
    ed.getPlugin('document-index').build();
    ed.getPlugin('table-of-figures').build();
    atEnd();
    ed.getPlugin('timeline').insert([
      { date: '2025', title: 'After', body: 'Second event body.' },
      { date: '2024', title: 'Before', body: 'First event body.' }
    ], { heading: 'Roadmap', sort: true });
    atEnd();
    ed.getPlugin('sign-off').insert({
      name: 'Ada Lovelace', role: 'Engineer', date: '2026-12-21', note: 'Approved.'
    });
    atEnd();
    ed.getPlugin('qr-code').insert('https://example.com/roundtrip', {
      caption: 'Round trip QR', size: 160, level: 'M'
    });
    ed.getPlugin('table-of-authorities').build();
    ed.getPlugin('watermark').set('DRAFT', { opacity: 0.33, repeat: true });
    ed.getPlugin('reading-time').show();
    ed.getPlugin('text-to-speech').open();
    const printConfig = ed.getPlugin('print-layout').set({
      pageSize: 'A5', margin: '12mm', header: 'Head {title}', footer: 'Foot', pageNumbers: true, title: false
    });
    const saved = ed.getHTML();
    const templates = ed.getPlugin('templates');
    const ebook = ed.getPlugin('ebook-export');
    const epubBytes = await ebook.buildEpub();
    const odtBytes = await ebook.buildOdt();
    const b64 = (bytes) => {
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      return btoa(binary);
    };
    return {
      saved,
      browserClean: AuroraDocs.sanitize(saved),
      printConfig,
      storedPrint: ed.getData('printLayout'),
      emailHtml: templates.emailHTML(saved, 'Round trip'),
      emailText: templates.emailText(saved),
      epub: b64(epubBytes),
      odt: b64(odtBytes)
    };
  });

  const saved = built.saved;
  check('the saved document carries all fourteen plugin results and no editor chrome',
    /class="ad-tabs"/.test(saved) && /Visible tab body/.test(saved) && /Hidden tab body/.test(saved)
      && /class="ad-gallery"/.test(saved) && /alt="Teal alt"/.test(saved) && /Gallery caption/.test(saved)
      && /class="ad-document-index"/.test(saved) && /class="ad-index-term"/.test(saved)
      && /class="ad-figures-list"/.test(saved) && /href="#intro"/.test(saved)
      && /class="ad-anchor"/.test(saved) && /Jump to intro/.test(saved) && /€/.test(saved)
      && /class="ad-watermark ad-watermark-repeat"/.test(saved) && /class="ad-qr"/.test(saved)
      && /data-ad-qr="https:\/\/example\.com\/roundtrip"/.test(saved) && /data-ad-qr-level="M"/.test(saved)
      && /<ol[^>]*class="ad-timeline"/.test(saved) && /class="ad-signoff"/.test(saved)
      && /<time[^>]*datetime="2026-12-21"/.test(saved) && /class="ad-authorities"/.test(saved)
      && !/ad-reading-time/.test(saved) && !/ad-tts-panel/.test(saved),
    saved.slice(0, 800));
  check('print layout settings are stored as document data for the host',
    built.storedPrint && built.storedPrint.pageSize === 'A5' && built.storedPrint.header === 'Head {title}'
      && built.storedPrint.footer === 'Foot' && built.printConfig.pageNumbers === true,
    JSON.stringify({ stored: built.storedPrint, returned: built.printConfig }));

  function domFeatures(html) {
    const d = new JSDOM('<!doctype html><body>' + html + '</body>').window.document;
    const q = (sel) => d.querySelector(sel);
    const qa = (sel) => [...d.querySelectorAll(sel)];
    const text = (el) => (el && el.textContent ? el.textContent : '').trim();
    const targets = qa('.ad-document-index a, .ad-figures-list a').map((a) => a.getAttribute('href'));
    const galleryLink = q('.ad-gallery-item a');
    const timeline = q('ol.ad-timeline');
    const qrFigure = q('figure.ad-qr');
    return {
      tabs: !!q('.ad-tabs'),
      radios: qa('.ad-tab input[type="radio"]').length,
      labels: qa('.ad-tab label').map(text),
      panels: qa('.ad-tab-panel').map(text),
      gallery: !!q('figure.ad-gallery'),
      galleryItems: qa('figure.ad-gallery .ad-gallery-item').length,
      galleryAlts: qa('.ad-gallery-item img').map((i) => i.getAttribute('alt')),
      galleryCaptions: qa('.ad-gallery-item figcaption').map(text),
      galleryOverall: text(q('figure.ad-gallery > figcaption.ad-gallery-caption')),
      galleryHref: galleryLink ? galleryLink.getAttribute('href') : '',
      anchorIds: qa('span.ad-anchor').map((s) => s.id),
      anchorLink: text(q('a[href="#intro"]')),
      intro: !!q('#intro'),
      index: !!q('.ad-document-index'),
      indexTerms: qa('span.ad-index-term').length,
      indexLinks: qa('.ad-document-index a').length,
      figureList: !!q('.ad-figures-list'),
      figureLinks: qa('.ad-figures-list a').length,
      linksReachTargets: targets.length >= 3 && targets.every((href) => {
        const id = String(href || '').replace(/^#/, '');
        return !!id && !!d.getElementById(id);
      }),
      euro: /€/.test(d.body.textContent),
      watermark: !!q('.ad-watermark.ad-watermark-repeat')
        && /opacity:\s*0\.33/.test((q('.ad-watermark') && q('.ad-watermark').getAttribute('style')) || '')
        && qa('.ad-watermark-text').length === 9,
      qr: !!qrFigure && qrFigure.getAttribute('data-ad-qr') === 'https://example.com/roundtrip'
        && qrFigure.getAttribute('data-ad-qr-level') === 'M'
        && text(qrFigure.querySelector('figcaption')) === 'Round trip QR'
        && !!qrFigure.querySelector('img[alt="QR code for https://example.com/roundtrip"]'),
      timeline: !!timeline && timeline.querySelectorAll('li.ad-timeline-item').length === 2
        && !timeline.hasAttribute('style') && !timeline.querySelector('[style]')
        && qa('.ad-timeline-text').length >= 2
        && qa('.ad-timeline-date').map(text).join(',') === '2024,2025'
        && /Before/.test(text(timeline)) && /After/.test(text(timeline)),
      signoff: text(q('.ad-signoff .ad-signoff-name')) === 'Ada Lovelace'
        && text(q('.ad-signoff .ad-signoff-role')) === 'Engineer'
        && text(q('.ad-signoff time.ad-signoff-date')) === '21 December 2026'
        && q('.ad-signoff time.ad-signoff-date').getAttribute('datetime') === '2026-12-21',
      toa: !!q('.ad-authorities') && /Table of Authorities/.test(text(q('.ad-authorities')))
        && /Miranda v\. Arizona/.test(text(q('.ad-authorities'))),
      noChrome: !q('.ad-reading-time') && !q('.ad-tts-panel')
    };
  }
  const featuresOk = (f) => f.tabs && f.radios === 2
    && f.labels.join(',') === 'First tab,Second tab'
    && f.panels.some((p) => p.includes('Visible tab body')) && f.panels.some((p) => p.includes('Hidden tab body'))
    && f.gallery && f.galleryItems === 2
    && f.galleryAlts.join(',') === 'Teal alt,Orange alt'
    && f.galleryCaptions.join(',') === 'Teal caption,Orange caption'
    && f.galleryOverall === 'Gallery caption'
    && /shape-teal\.svg$/.test(f.galleryHref)
    && f.anchorIds.includes('section-two') && f.anchorLink === 'Jump to intro' && f.intro
    && f.index && f.indexTerms >= 1 && f.indexLinks >= 1
    && f.figureList && f.figureLinks === 2 && f.linksReachTargets && f.euro
    && f.watermark && f.qr && f.timeline && f.signoff && f.toa && f.noChrome;

  const phpOut = JSON.parse(execFileSync('php', [path.join(ROOT, 'sanitizer/sanitize.php')], {
    input: JSON.stringify({ cases: [{ html: saved }] }), maxBuffer: 64 * 1024 * 1024
  }).toString()).results[0].html;
  const cleaners = [
    ['browser', built.browserClean],
    ['Node', nodeSanitize(saved)],
    ['PHP', phpOut]
  ];
  for (const [name, html] of cleaners) {
    const f = domFeatures(html);
    check(name + ' cleaner keeps every plugin block and target', featuresOk(f), JSON.stringify(f));
  }

  // EPUB: the chapter keeps the text, the gallery pictures with alt text, links and the euro sign.
  const epub = unzip(Buffer.from(built.epub, 'base64'));
  check('the EPUB is a sound ZIP', epub.problems.length === 0, epub.problems.join(', '));
  const chapterName = [...epub.files.keys()].find((n) => /^OEBPS\/chapter-\d+\.xhtml$/.test(n));
  const chapter = chapterName ? xml(epub.files.get(chapterName)) : null;
  const chapterText = chapter ? chapter.documentElement.textContent.replace(/\s+/g, ' ') : '';
  check('the EPUB chapter parses as XML', !!chapter && !/parsererror/i.test(chapter.documentElement.nodeName),
    chapterName || 'missing chapter');
  check('the EPUB keeps the tab text, euro sign and both lists',
    /Visible tab body/.test(chapterText) && /Hidden tab body/.test(chapterText)
      && /€/.test(chapterText) && /Jump to intro/.test(chapterText)
      && /Figure 1/.test(chapterText) && /Tables/.test(chapterText) && /Revenue table/.test(chapterText),
    chapterText.slice(0, 500));
  const chapterImgs = chapter ? [...chapter.querySelectorAll('img')].map((img) => img.getAttribute('alt')) : [];
  check('the EPUB keeps the gallery pictures with their captions and alt text',
    /Gallery caption/.test(chapterText) && /Teal caption/.test(chapterText) && /Orange caption/.test(chapterText)
      && chapterImgs.includes('Teal alt') && chapterImgs.includes('Orange alt'),
    JSON.stringify({ alts: chapterImgs, text: chapterText.slice(0, 400) }));
  check('the EPUB keeps the watermark, QR, timeline, sign-off and authorities text',
    /DRAFT/.test(chapterText) && /Round trip QR/.test(chapterText)
      && chapterImgs.includes('QR code for https://example.com/roundtrip')
      && /Before/.test(chapterText) && /After/.test(chapterText)
      && /Ada Lovelace/.test(chapterText) && /21 December 2026/.test(chapterText)
      && /Table of Authorities/.test(chapterText) && /Miranda v\. Arizona/.test(chapterText),
    JSON.stringify({ chapterText: chapterText.slice(0, 1000), chapterImgs }));
  const chapterLinks = chapter ? [...chapter.querySelectorAll('a')].map((a) => a.getAttribute('href')) : [];
  check('the EPUB keeps the anchor and index links',
    chapterLinks.includes('#intro') && chapterLinks.some((h) => /^#ad-idx-/.test(h || '')),
    JSON.stringify(chapterLinks.slice(0, 12)));

  // ODT: content.xml keeps all visible text.
  const odt = unzip(Buffer.from(built.odt, 'base64'));
  check('the ODT is a sound ZIP', odt.problems.length === 0, odt.problems.join(', '));
  const contentXml = odt.files.get('content.xml');
  const contentDoc = contentXml ? xml(contentXml) : null;
  const contentText = contentDoc ? contentDoc.documentElement.textContent.replace(/\s+/g, ' ') : '';
  check('the ODT keeps the tabs, gallery captions, lists, anchor link and euro sign',
    !!contentDoc && /Visible tab body/.test(contentText) && /Hidden tab body/.test(contentText)
      && /Gallery caption/.test(contentText) && /Teal caption/.test(contentText) && /Orange caption/.test(contentText)
      && /Jump to intro/.test(contentText) && /Figure 1/.test(contentText)
      && /Revenue table/.test(contentText) && /€/.test(contentText),
    contentText.slice(0, 500));
  check('the ODT keeps the watermark, QR, timeline, sign-off and authorities text',
    /DRAFT/.test(contentText) && /Round trip QR/.test(contentText)
      && /Before/.test(contentText) && /After/.test(contentText)
      && /Ada Lovelace/.test(contentText) && /21 December 2026/.test(contentText)
      && /Table of Authorities/.test(contentText) && /Miranda v\. Arizona/.test(contentText),
    contentText.slice(0, 1000));

  // Email: the message keeps the text, links and captions (the email client strips classes, so the
  // content matters, not the tab controls).
  const email = new JSDOM(built.emailHtml).window.document;
  const emailText = email.body.textContent.replace(/\s+/g, ' ');
  const emailAlts = [...email.querySelectorAll('img')].map((img) => img.getAttribute('alt'));
  const emailLinks = [...email.querySelectorAll('a')].map((a) => a.getAttribute('href'));
  check('the email export keeps the tab text, gallery captions and euro sign',
    /Visible tab body/.test(emailText) && /Hidden tab body/.test(emailText)
      && /Gallery caption/.test(emailText) && /Teal caption/.test(emailText)
      && /Orange caption/.test(emailText) && /Jump to intro/.test(emailText)
      && /Figure 1/.test(emailText) && /€/.test(emailText),
    emailText.slice(0, 500));
  check('the email export keeps the gallery alt text and links',
    emailAlts.includes('Teal alt') && emailAlts.includes('Orange alt')
      && emailLinks.some((h) => /#intro$/.test(h || ''))
      && emailLinks.some((h) => /#ad-idx-/.test(h || '')),
    JSON.stringify({ alts: emailAlts, links: emailLinks.slice(0, 12) }));
  check('the email export keeps the watermark, QR, timeline, sign-off and authorities text',
    /DRAFT/.test(emailText) && /Round trip QR/.test(emailText) && /Before/.test(emailText)
      && /After/.test(emailText) && /Ada Lovelace/.test(emailText)
      && /21 December 2026/.test(emailText) && /Table of Authorities/.test(emailText)
      && /Miranda v\. Arizona/.test(emailText) && emailAlts.includes('QR code for https://example.com/roundtrip'),
    JSON.stringify({ text: emailText.slice(0, 1000), alts: emailAlts }));
  check('the plain-text part keeps the same words',
    /Visible tab body/.test(built.emailText) && /Hidden tab body/.test(built.emailText)
      && /Gallery caption/.test(built.emailText) && /Jump to intro/.test(built.emailText)
      && /€/.test(built.emailText) && /DRAFT/.test(built.emailText)
      && /Round trip QR/.test(built.emailText) && /Ada Lovelace/.test(built.emailText)
      && /Table of Authorities/.test(built.emailText) && /Miranda v\. Arizona/.test(built.emailText),
    built.emailText.slice(0, 400));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already gone */ }
}

console.log(ok + '/' + total + ' plugin round-trip checks pass');
process.exit(ok === total ? 0 : 1);
