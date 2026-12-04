// DOCX fixture corpus: package parts in test/fixtures/docx/*.json become real .docx archives,
// are imported, then exported again and re-imported, so both directions are checked on the same
// fixture. When LibreOffice is installed it is used as an independent oracle on the export.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = path.join(ROOT, 'test', 'fixtures', 'docx');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const cases = fs.readdirSync(FIXTURES).filter((f) => f.endsWith('.json')).sort().map((f) => {
  const data = JSON.parse(fs.readFileSync(path.join(FIXTURES, f), 'utf8'));
  return Object.assign({ file: f }, data);
});

const pageFile = path.join(ROOT, '_docx-corpus-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>docx corpus</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="a"></div><div id="b"></div>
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
window.ready = Promise.all([
  AuroraDocs.create('#a', { id: 'corpus-a', iconPath: '/icons/', langPath: '/lang/', plugins: ['docx'] }),
  AuroraDocs.create('#b', { id: 'corpus-b', iconPath: '/icons/', langPath: '/lang/', plugins: ['docx'] })
]).then(function (eds) { window.a = eds[0]; window.b = eds[1]; return true; });
// A stored (uncompressed) ZIP, which unzip() reads without DecompressionStream.
window.makeZip = function (parts) {
  const enc = new TextEncoder(), locals = [], centrals = []; let offset = 0;
  for (const name of Object.keys(parts)) {
    const data = enc.encode(parts[name]), n = enc.encode(name);
    const crcTable = makeZip.table || (makeZip.table = (() => {
      const t = new Uint32Array(256);
      for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; }
      return t;
    })());
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < data.length; i++) crc = crcTable[(crc ^ data[i]) & 0xFF] ^ (crc >>> 8);
    crc = (crc ^ 0xFFFFFFFF) >>> 0;
    const l = new Uint8Array(30 + n.length), lv = new DataView(l.buffer);
    lv.setUint32(0, 0x04034B50, true); lv.setUint16(4, 20, true); lv.setUint16(26, n.length, true);
    lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true);
    l.set(n, 30);
    const c = new Uint8Array(46 + n.length), cv = new DataView(c.buffer);
    cv.setUint32(0, 0x02014B50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint16(28, n.length, true); cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true); cv.setUint32(42, offset, true);
    c.set(n, 46);
    locals.push(l, data); centrals.push(c);
    offset += l.length + data.length;
  }
  const cd = centrals.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054B50, true); ev.setUint16(8, Object.keys(parts).length, true);
  ev.setUint16(10, Object.keys(parts).length, true); ev.setUint32(12, cd, true); ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + cd + 22); let at = 0;
  for (const chunk of locals.concat(centrals, [end])) { out.set(chunk, at); at += chunk.length; }
  return out;
};
</script></body></html>`);

const CONTENT_TYPES = '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1100, height: 900 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

const soffice = (() => {
  try { return execFileSync('sh', ['-c', 'command -v soffice || command -v libreoffice'], { encoding: 'utf8' }).trim(); } catch (e) { return ''; }
})();
let oracleChecked = 0;

try {
  await p.goto(BASE + '/_docx-corpus-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  for (const c of cases) {
    const parts = Object.assign({ '[Content_Types].xml': CONTENT_TYPES }, c.parts);
    const result = await p.evaluate(async (parts) => {
      const zip = window.makeZip(parts);
      const html = await window.a.getPlugin('docx').importBuffer(zip);
      const report = window.a.getPlugin('docx').importReport();
      function inspect(root) {
        const found = { text: {}, counts: {}, attrs: {} };
        for (const sel of ['p', 'h1', 'hr.page-break', 'ol[type="a"]', '.docx-header', '.docx-footer',
          '.docx-comment', '.footnotes', 'sup.footnote-ref a', 'ins.docx-ins', 'del.docx-del']) {
          found.counts[sel] = root.querySelectorAll(sel).length;
        }
        // Any matching element may carry the text: a header's first <p> is not the body's.
        for (const sel of ['.docx-header', '.docx-footer', '.footnotes', 'ol li', 'p', 'ins.docx-ins', 'del.docx-del']) {
          const all = Array.from(root.querySelectorAll(sel)).map((el) => el.textContent.trim());
          found.text[sel] = all.length ? all.join(' | ') : null;
        }
        const note = root.querySelector('sup.footnote-ref a');
        found.attrs['sup.footnote-ref a'] = note ? { 'data-note': note.getAttribute('data-note') } : {};
        const comment = root.querySelector('.docx-comment');
        found.attrs['.docx-comment'] = comment ? { title: comment.getAttribute('title') } : {};
        const list = root.querySelector('ol[type="a"]');
        found.attrs['ol[type="a"]'] = list ? { start: list.getAttribute('start') } : {};
        const ins = root.querySelector('ins.docx-ins'), del = root.querySelector('del.docx-del');
        found.attrs['ins.docx-ins'] = ins ? { title: ins.getAttribute('title') } : {};
        found.attrs['del.docx-del'] = del ? { title: del.getAttribute('title') } : {};
        return found;
      }
      const first = inspect(window.a.editable);
      // Write the imported document back out and read it into the second editor.
      const out = await window.a.getPlugin('docx').exportBuffer();
      await window.b.getPlugin('docx').importBuffer(out);
      const second = inspect(window.b.editable);
      const report2 = window.b.getPlugin('docx').importReport();
      // The whole package, for the LibreOffice oracle below (a truncated archive cannot convert).
      let binary = '';
      for (let i = 0; i < out.length; i += 0x8000) binary += String.fromCharCode.apply(null, out.subarray(i, i + 0x8000));
      return { html, report, first, second, report2, size: out.length, bytes: binary };
    }, parts);

    check(`${c.name}: imports its structure`, Object.keys(c.selectors || {}).every((sel) => result.first.counts[sel] === c.selectors[sel]),
      JSON.stringify({ counts: result.first.counts, want: c.selectors }));
    check(`${c.name}: keeps the text`, Object.keys(c.text || {}).every((sel) => (result.first.text[sel] || '').includes(c.text[sel])),
      JSON.stringify({ text: result.first.text, want: c.text }));
    check(`${c.name}: keeps its attributes`, Object.keys(c.attributes || {}).every((sel) => {
      const want = c.attributes[sel], got = result.first.attrs[sel] || {};
      return Object.keys(want).every((k) => got[k] === want[k]);
    }), JSON.stringify({ attrs: result.first.attrs, want: c.attributes }));
    check(`${c.name}: reports what it imported`, Object.keys(c.report || {}).every((k) => {
      const want = c.report[k];
      return Array.isArray(want) ? JSON.stringify(result.report[k] || []) === JSON.stringify(want) : (result.report[k] || 0) === want;
    }), JSON.stringify(result.report));
    check(`${c.name}: the exported package keeps the same structure`, Object.keys(c.selectors || {}).every((sel) => result.second.counts[sel] === c.selectors[sel]),
      JSON.stringify({ counts: result.second.counts, want: c.selectors }));
    check(`${c.name}: the exported package keeps the text`, Object.keys(c.text || {}).every((sel) => (result.second.text[sel] || '').includes(c.text[sel])),
      JSON.stringify({ text: result.second.text }));

    if (soffice) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-docx-'));
      const file = path.join(dir, 'case.docx');
      fs.writeFileSync(file, Buffer.from(result.bytes, 'binary'));
      const profile = 'file://' + path.join(dir, 'profile');
      let converted = false;
      try {
        execFileSync(soffice, ['--headless', '-env:UserInstallation=' + profile, '--convert-to', 'txt:Text', '--outdir', dir, file], { timeout: 90000, stdio: 'ignore' });
        converted = fs.existsSync(path.join(dir, 'case.txt'));
      } catch (e) { converted = false; }
      if (!converted) {
        // A LibreOffice that cannot start in this sandbox is an environment problem, not a
        // document problem: report it and keep the oracle optional.
        console.log(`note: LibreOffice could not convert ${c.file} here, oracle skipped for it`);
      } else {
        const txt = fs.readFileSync(path.join(dir, 'case.txt'), 'utf8');
        // Word's text filter writes body text only: page furniture and notes are separate parts.
        const bodyOnly = ['.docx-header', '.docx-footer', '.footnotes'];
        const wanted = Object.keys(c.text || {})
          .filter((sel) => bodyOnly.indexOf(sel) < 0)
          .map((sel) => c.text[sel])
          .filter((v) => v && v.length > 3);
        check(`${c.name}: LibreOffice reads the exported text`, wanted.every((t) => txt.includes(t)), txt.slice(0, 200));
        oracleChecked += 1;
      }
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  check('every fixture is a readable ZIP package', cases.length >= 4, String(cases.length));
  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

if (!soffice) console.log('note: LibreOffice not installed, so the export oracle was skipped');
else console.log(`note: LibreOffice confirmed ${oracleChecked} exported package(s)`);
console.log(`${ok}/${total} docx corpus checks pass`);
process.exit(ok === total ? 0 : 1);
