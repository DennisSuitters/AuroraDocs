// Word .docx round trip: export a document and import it through a second editor.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

const pageFile = path.join(ROOT, '_docx-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>docx</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="src"></div><div id="out"></div>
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
<script src="/plugins/docx/aurora-docx.js"></script>
<script>
var IMG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';
var IMG2 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
window.ready = Promise.all([
  AuroraDocs.create('#src', { id: 'docx-src', iconPath: '/icons/', langPath: '/lang/', plugins: ['docx'] }),
  AuroraDocs.create('#out', { id: 'docx-out', iconPath: '/icons/', langPath: '/lang/', plugins: ['docx'] })
]).then(function (eds) {
  window.src = eds[0]; window.out = eds[1];
  window.src.setHTML('<div class="docx-header"><p>Acme quarterly report</p></div>' +
    '<h1>Report</h1><p><strong>Bold</strong> and <em>italic</em> and <a href="https://example.com/">a link</a>.</p>' +
    '<p>Text<sup class="footnote-ref"><a href="#fn-1" data-note="A footnote">1</a></sup> ' +
    '<span class="docx-comment" title="A reviewer note">commented</span> ' +
    '<ins class="docx-ins" title="Ada">added</ins> <del class="docx-del" title="Ada">removed</del></p>' +
    '<hr class="page-break">' +
    '<ul><li>One</li><li>Two<ul><li>Nested</li></ul></li></ul>' +
    '<ol><li>First</li><li>Second</li></ol>' +
    '<ol type="a" start="3"><li>Third</li><li>Fourth</li></ol>' +
    '<table><thead><tr><th>Name</th><th>Score</th></tr></thead><tbody><tr><td>Ada</td><td>10</td></tr></tbody></table>' +
    '<p><img src="' + IMG + '" alt="dot" width="20" height="20"></p>' +
    '<figure><img src="' + IMG2 + '" alt="Framed dot" width="20" height="20"><figcaption>Framed caption</figcaption></figure>' +
    '<div class="docx-footer"><p>Confidential</p></div>');
  return true;
});
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_docx-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const result = await p.evaluate(async () => {
    const api = window.src.getPlugin('docx');
    const buf = await api.exportBuffer();
    const sig = Array.from(buf.slice(0, 4));
    const html = await window.out.getPlugin('docx').importBuffer(buf);
    const report = window.out.getPlugin('docx').importReport();
    let rejected = false, unsafe = false, tooMany = false;
    try { await window.out.getPlugin('docx').importBuffer(new Uint8Array([1, 2, 3, 4])); } catch (e) { rejected = true; }
    const makeZip = (names) => {
      const enc = new TextEncoder(), locals = [], centrals = []; let offset = 0;
      for (const name of names) {
        const n = enc.encode(name);
        const l = new Uint8Array(30 + n.length), lv = new DataView(l.buffer);
        lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(26, n.length, true);
        l.set(n, 30); locals.push(l);
        const c = new Uint8Array(46 + n.length), cv = new DataView(c.buffer);
        cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
        cv.setUint16(28, n.length, true); cv.setUint32(42, offset, true); c.set(n, 46); centrals.push(c);
        offset += l.length;
      }
      const cd = centrals.reduce((a, c) => a + c.length, 0);
      const end = new Uint8Array(22), ev = new DataView(end.buffer);
      ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, names.length, true); ev.setUint16(10, names.length, true);
      ev.setUint32(12, cd, true); ev.setUint32(16, offset, true);
      const out = new Uint8Array(offset + cd + 22); let p = 0;
      for (const x of locals.concat(centrals, [end])) { out.set(x, p); p += x.length; }
      return out;
    };
    try { await window.out.getPlugin('docx').importBuffer(makeZip(['../evil'])); } catch (e) { unsafe = true; }
    try { await window.out.getPlugin('docx').importBuffer(makeZip(Array.from({ length: 513 }, (_, i) => 'f' + i))); } catch (e) { tooMany = true; }
    const out = window.out.editable;
    return { report, rejected, unsafe, tooMany,
      sig, size: buf.length, html,
      heading: out.querySelector('h1') && out.querySelector('h1').textContent,
      strong: out.querySelector('strong') && out.querySelector('strong').textContent,
      em: out.querySelector('em') && out.querySelector('em').textContent,
      link: out.querySelector('a') && out.querySelector('a').getAttribute('href'),
      // The footnote notes list is not part of the body list count.
      lis: Array.from(out.querySelectorAll('li')).filter((li) => !li.closest('.footnotes')).length,
      nested: out.querySelectorAll('li ul li').length,
      ol: Array.from(out.querySelectorAll('ol li')).filter((li) => !li.closest('.footnotes')).length,
      table: !!out.querySelector('table'),
      th: out.querySelectorAll('th').length,
      img: out.querySelector('img') && out.querySelector('img').getAttribute('src').slice(0, 20),
      imgW: out.querySelector('img') && out.querySelector('img').getAttribute('width'),
      header: (out.querySelector('.docx-header') || {}).textContent,
      footer: (out.querySelector('.docx-footer') || {}).textContent,
      headerFirst: out.firstElementChild && out.firstElementChild.className,
      footnote: out.querySelector('sup.footnote-ref a') && out.querySelector('sup.footnote-ref a').getAttribute('data-note'),
      noteList: out.querySelector('.footnotes') && out.querySelector('.footnotes').textContent,
      comment: out.querySelector('.docx-comment') && out.querySelector('.docx-comment').getAttribute('title'),
      ins: out.querySelector('ins.docx-ins') && out.querySelector('ins.docx-ins').getAttribute('title'),
      del: out.querySelector('del.docx-del') && out.querySelector('del.docx-del').getAttribute('title'),
      pageBreak: !!out.querySelector('hr.page-break'),
      lettered: out.querySelector('ol[type="a"]') && out.querySelector('ol[type="a"]').getAttribute('start'),
      framedAlt: !!out.querySelector('img[alt="Framed dot"]'),
      captionParagraph: Array.from(out.querySelectorAll('p')).some((p) => p.textContent.trim() === 'Framed caption')
    };
  });
  check('exports a ZIP docx package', result.sig[0] === 0x50 && result.sig[1] === 0x4b && result.size > 1000, JSON.stringify(result.sig));
  check('imports headings and inline formatting', result.heading === 'Report' && result.strong === 'Bold' && result.em === 'italic', JSON.stringify(result));
  check('imports hyperlinks', result.link === 'https://example.com/', result.link);
  check('imports ordered, unordered and nested lists', result.lis === 7 && result.nested === 1 && result.ol === 4,
    JSON.stringify({ lis: result.lis, nested: result.nested, ol: result.ol }));
  check('imports tables and header cells', result.table && result.th === 2, JSON.stringify(result));
  check('imports embedded images', !!result.img && result.imgW === '20', JSON.stringify(result));
  check('a figure caption exports as its own paragraph beside its picture', result.framedAlt && result.captionParagraph, JSON.stringify({ alt: result.framedAlt, caption: result.captionParagraph }));
  check('imports headers and footers as editable blocks', /Acme quarterly report/.test(result.header || '') && /Confidential/.test(result.footer || '') && result.headerFirst === 'docx-header', JSON.stringify({ h: result.header, f: result.footer, first: result.headerFirst }));
  check('imports footnotes with their text', result.footnote === 'A footnote' && /A footnote/.test(result.noteList || ''), JSON.stringify({ ref: result.footnote, list: result.noteList }));
  check('imports comments as anchored notes', result.comment === 'A reviewer note', result.comment);
  check('imports tracked insertions and deletions', result.ins === 'Ada' && result.del === 'Ada', JSON.stringify({ ins: result.ins, del: result.del }));
  check('imports page breaks', result.pageBreak, JSON.stringify(result.pageBreak));
  check('imports list numbering formats and start values', result.lettered === '3', JSON.stringify(result.lettered));
  check('reports what was imported', result.report && result.report.headings === 1 && result.report.tables === 1 && result.report.images === 2 && result.report.lists >= 5 && result.report.footnotes === 1 && result.report.comments === 1 && result.report.headers === 1 && result.report.footers === 1 && result.report.dropped.length === 0, JSON.stringify(result.report));
  check('rejects a non-ZIP or truncated package', result.rejected, JSON.stringify(result.rejected));
  check('rejects a package with a traversing path', result.unsafe, JSON.stringify(result.unsafe));
  check('rejects a package with too many files', result.tooMany, JSON.stringify(result.tooMany));

  const a11y = await p.evaluate(async () => {
    const ed = window.out;
    ed.setHTML('<h1>Report</h1><p><img src="data:image/png;base64,iVBORw0KGgo=" alt=""></p>');
    const api = ed.getPlugin('docx');
    const report = api.exportReport();
    let blocked = false, allowed = true;
    try { await api.exportBuffer({ gate: 'block' }); } catch (e) { blocked = /accessibility/i.test(String(e && e.message)); }
    try { await api.exportBuffer({ gate: 'off' }); } catch (e) { allowed = false; }
    ed.setHTML('<h1>Report</h1><p><img src="data:image/png;base64,iVBORw0KGgo=" alt="A chart"></p>');
    const clean = api.exportReport();
    const passed = await api.exportBuffer({ gate: 'block' }).then(() => true, () => false);
    ed.setHTML('<h1>Report</h1><p><img src="data:image/png;base64,iVBORw0KGgo=" alt="holiday-photo.png"></p>');
    const filename = api.exportReport();
    return { errors: report.issues.filter((i) => i.level === 'error').length, lang: report.lang, blocked, allowed, cleanErrors: clean.issues.length, passed,
      filenameWarning: filename.issues.some((i) => i.level === 'warning' && /file name/i.test(i.message)) };
  });
  check('the export report finds images without alt text', a11y.errors === 1 && a11y.lang === 'en-GB', JSON.stringify(a11y));
  check('a blocking gate refuses an inaccessible export', a11y.blocked && a11y.allowed === true, JSON.stringify(a11y));
  check('a document with alt text passes the gate', a11y.cleanErrors === 0 && a11y.passed === true, JSON.stringify(a11y));
  check('a file name as alt text is reported as a warning', a11y.filenameWarning === true, JSON.stringify(a11y));

  const nonImage = await p.evaluate(async () => {
    const ed = window.src;
    ed.setHTML('<h1>Report</h1><p><img src="/package.json" alt="Not an image"></p>');
    const buf = await ed.getPlugin('docx').exportBuffer();
    await window.out.getPlugin('docx').importBuffer(buf);
    return { images: window.out.editable.querySelectorAll('img').length };
  });
  check('a non-image URL is not embedded in the document', nonImage.images === 0, JSON.stringify(nonImage));
  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} docx checks pass`);
process.exit(ok === total ? 0 : 1);
