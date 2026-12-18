// Print layout in a real browser print. The preview document from the print-layout plugin is
// rendered under print media, then Chromium writes a PDF; pdfinfo and pdftotext read the pages,
// size, running header/footer and content that the sheet actually carries.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const core = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurora-modals.js', 'aurora-commands.js', 'aurora-extras.js'];
const pageFile = path.join(ROOT, '_print-layout-pdf-test.html');
fs.writeFileSync(pageFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">'
  + '<title>Print layout PDF</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>'
  + '<div id="host"></div>'
  + core.map((f) => '<script src="/js/' + f + '"></script>').join('')
  + '<script src="/plugins/print-layout/aurora-print-layout.js"></script>'
  + '<script>window.ready = AuroraDocs.create("#host", {'
  + ' id: "print-pdf", iconPath: "/icons/", langPath: "/lang/", title: "Quarterly review",'
  + ' plugins: ["print-layout"], initialContent: "<p>Start.</p>"'
  + '}).then(function (ed) { window.ed = ed; return true; });</script></body></html>');

const b = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox']
});
const pdfPath = path.join(os.tmpdir(), 'aurora-print-layout-' + process.pid + '.pdf');
const errs = [];
try {
  const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_print-layout-pdf-test.html', { waitUntil: 'load' });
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
    for (let i = 0; i < 30; i++) {
      body += '<p>Paragraph ' + i + ' with enough words to fill a printed line on an A4 sheet.</p>';
    }
    body += tabs + '<p><span class="ad-index-term" id="ad-idx-1">Aurora</span> is the term.</p>'
      + '<figure id="ad-fig-1"><img src="plugins/media-library/content/shape-teal.svg" alt="Teal shape">'
      + '<figcaption>Teal shape</figcaption></figure>' + gallery + index + figures
      + '<hr class="page-break">';
    for (let i = 0; i < 32; i++) {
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
    const paragraphCount = ed.editable.querySelectorAll('p').length;
    return { captured, hasWindow: !!preview, saved, paragraphCount };
  });

  const doc = out.captured;
  check('print-layout set applies to the print preview document',
    out.hasWindow && out.saved.pageSize === 'A4' && out.paragraphCount > 60
      && /@page\{size:A4;margin:20mm 15mm 20mm 15mm\}/.test(doc),
    JSON.stringify({ saved: out.saved, paragraphs: out.paragraphCount, head: doc.slice(0, 260) }));
  check('the preview document carries the base URL, running header and footer',
    /<base href="http:\/\/127\.0\.0\.1:\d+\/_print-layout-pdf-test\.html">/.test(doc)
      && /class="running running-top"[^>]*>Acme — Quarterly review</.test(doc)
      && /class="running running-bottom"[^>]*>Confidential</.test(doc),
    doc.slice(0, 700));
  check('page numbers are written as an @page margin box for browsers that support it',
    /@page\{@bottom-center\{content:"Page " counter\(page\) " of " counter\(pages\)/.test(doc),
    doc.slice(0, 500));
  check('plugin blocks are in the print document markup',
    /class="ad-tabs"/.test(doc) && /class="ad-gallery"/.test(doc)
      && /class="ad-document-index"/.test(doc) && /class="ad-figures-list"/.test(doc),
    doc.slice(0, 300));

  // Render the captured preview document under print media in the browser.
  await p.setContent(doc, { waitUntil: 'load' });
  await p.emulateMedia({ media: 'print' });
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
  check('the running header repeats on every printed page', headerEverywhere,
    sheets.map((s, i) => i + 1 + ': ' + s.slice(0, 80).replace(/\n/g, ' | ')).join(' // '));
  check('the running footer repeats on every printed page', footerEverywhere,
    sheets.map((s, i) => i + 1 + ': ' + s.slice(-90).replace(/\n/g, ' | ')).join(' // '));
  check('the PDF keeps the selected tab, gallery, index and figure content',
    /Visible tab text/.test(text) && /Gallery picture caption/.test(text)
      && /Overall gallery caption/.test(text) && /Index/.test(text)
      && /Figure 1 — Teal shape/.test(text) && /Second page paragraph/.test(text),
    text.slice(0, 400));
  check('the PDF leaves out the hidden tab panel', !/Hidden tab text/.test(text),
    text.match(/.{0,40}Hidden tab text.{0,40}/) || '');
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already gone */ }
  try { fs.unlinkSync(pdfPath); } catch (e) { /* already gone */ }
}

console.log(ok + '/' + total + ' print layout PDF checks pass');
process.exit(ok === total ? 0 : 1);
