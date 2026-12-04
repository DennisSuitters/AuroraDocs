import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
// Stub the file manager's listing so the picker shows one image, with no PHP needed.
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top._imageSlots, null, { timeout: 15000 });
const state = () => p.evaluate(() => { const e = window.auroraEditors.top; return { dirty: e._dirty, html: e.getHTML() }; });
// Insert the hero block with the caret in a fresh editor.
await p.evaluate(() => {
  const e = window.auroraEditors.top; e.setHTML('<p>Start</p>'); e.focus();
  e.openModal('snippets', { title: 'snippetsTitle' });
});
await p.waitForTimeout(500);
await p.evaluate(() => { const t = [...document.querySelectorAll('dialog[open] .aurora-snippet-tile')].find(x => /Hero|Bild/i.test(x.textContent)); t && t.click(); });
await p.waitForTimeout(400);
await p.fill('input[data-placeholder="caption"]', 'Sunset over the bay');
await p.evaluate(() => { const i = [...document.querySelectorAll('dialog[open] button')].filter(x => !x.hidden).find(x => /^(Insert|Einfügen)$/.test(x.textContent.trim())); i && i.click(); });
await p.waitForTimeout(500);
const slots = await p.evaluate(() => window.auroraEditors.top.imageSlots());
note('the hero block inserted a slot named hero', JSON.stringify(slots) === '["hero"]', JSON.stringify(slots));
// Reset the dirty flag, then check the outline and tooltip are on.
await p.evaluate(() => window.auroraEditors.top._setDirty(false));
const marked = await p.evaluate(() => { const i = window.auroraEditors.top.editable.querySelector('img[data-aurora-slot="hero"]'); return { cls: i.classList.contains('aurora-slot-mark'), title: i.getAttribute('title') || '' }; });
note('the slot shows the marker class', marked.cls);
note('the slot has a tooltip', marked.title.length > 0, marked.title);
// Click the slot: the AuroraFM picker is requested in image mode. AuroraFM is stubbed
// with its documented contract (open() -> Promise<FmAsset|FmAsset[]|null>), so no fm.php is needed.
await p.evaluate(() => {
  const real = window.AuroraFM;
  let resolveOpen = null;
  window.__fm = {
    real,
    calls: [],
    open: function (opts) {
      this.calls.push(opts);
      return new Promise(res => { resolveOpen = res; });
    },
    resolve: function (assets) { if (resolveOpen) { const r = resolveOpen; resolveOpen = null; r(assets); } }
  };
  window.AuroraFM = window.__fm;
});
await p.click('img[data-aurora-slot="hero"]');
await p.waitForTimeout(400);
const fmOpen = await p.evaluate(() => window.__fm.calls.length === 1 && window.__fm.calls[0].accept === 'image/*');
note('clicking the slot opens the AuroraFM picker in image mode', fmOpen);
// The pick comes back as AuroraFM's resolved selection payload.
await p.evaluate(() => window.__fm.resolve([
  { type: 'image', provider: 'local', filename: 'sunrise.jpg', title: 'sunrise', alt: '', src: 'filemanager/files/sunrise.jpg' }
]));
await p.waitForTimeout(800);
const after = await p.evaluate(() => { const e = window.auroraEditors.top; const i = e.editable.querySelector('img[data-aurora-slot="hero"]'); return { src: i && i.getAttribute('src'), dirty: e._dirty, html: e.getHTML() }; });
note('the picked image replaces the slot source', /sunrise\.jpg/.test(after.src || ''), after.src);
note('the editor is marked changed', after.dirty === true);
note('the saved HTML keeps the slot marker', /data-aurora-slot="hero"/.test(after.html));
note('the saved HTML has the new source', /sunrise\.jpg/.test(after.html));
note('the outline is not in the saved HTML', !/aurora-slot-mark/.test(after.html));
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS image slots' : 'FAIL image slots');
await b.close(); process.exit(ok ? 0 : 1);
