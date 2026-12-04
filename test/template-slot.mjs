import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
p.on('pageerror', e => errors.push(e.message));
const failed = [];
p.on('requestfailed', r => failed.push(r.url()));
p.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) failed.push(r.status() + ' ' + r.url()); });
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? '  ' + detail : '')); };

// Open the Templates picker and choose the letter-head template.
await p.evaluate(() => window.auroraEditors.top.focus());
await p.click('.aurora-toolbar button[data-cmd="insertMenu"]'); await p.waitForTimeout(250); await p.locator('.aurora-popover-item', { hasText: /^Templates$/ }).first().click();
await p.waitForSelector('dialog[open] button.aurora-tpl-tile', { timeout: 5000 });
const tiles = await p.$$eval('dialog[open] button.aurora-tpl-tile', els => els.map(e => e.textContent.trim()));
check('the letter-head template is listed in the picker', tiles.some(t => /logo/i.test(t)), JSON.stringify(tiles));
await p.evaluate(() => { const t = [...document.querySelectorAll('dialog[open] button.aurora-tpl-tile')].find(x => /logo/i.test(x.textContent)); t && t.click(); });
await p.waitForSelector('dialog[open] input[data-placeholder="recipient_name"]', { timeout: 5000 });

// Fill the placeholders and insert.
await p.evaluate(() => {
  const set = (n, v) => { const i = document.querySelector('dialog[open] [data-placeholder="' + n + '"]'); if (i) i.value = v; };
  set('recipient_name', 'Ada'); set('subject', 'your order'); set('sender_name', 'Sam');
  const d = document.querySelector('dialog[open] input[data-placeholder="date"]');
  if (d) d.value = '2026-11-10';
});
await p.evaluate(() => { const i = [...document.querySelectorAll('dialog[open] button')].filter(x => !x.hidden).find(x => /^(Insert|Einfügen)$/.test(x.textContent.trim())); i && i.click(); });
await p.waitForTimeout(400);

const html = await p.evaluate(() => window.auroraEditors.top.getHTML());
check('the slot is in the inserted content', /data-aurora-slot="logo"/.test(html));
check('the placeholders were filled', /Dear Ada/.test(html) && /Kind regards,<br>Sam/.test(html));
const slotImg = await p.evaluate(() => {
  const img = window.auroraEditors.top.editable.querySelector('img[data-aurora-slot="logo"]');
  return img ? { loaded: img.complete && img.naturalWidth > 0, w: img.naturalWidth } : null;
});
check('the logo image loads (no broken image)', !!slotImg && slotImg.loaded, JSON.stringify(slotImg));
// A real click: the slot should open the file manager in image mode, and a pick should replace the logo.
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
  const img = window.auroraEditors.top.editable.querySelector('img[data-aurora-slot="logo"]');
  window.__slotPickedBefore = img.getAttribute('src');
  img.click();
});
await p.waitForTimeout(400);
const fmOpen = await p.evaluate(() => window.__fm.calls.length === 1 && window.__fm.calls[0].accept === 'image/*');
check('clicking the logo slot opens the AuroraFM picker in image mode', fmOpen);
const picked = await p.evaluate(() => {
  return typeof window.auroraEditors.top.pickImageSlot === 'function' ? 'api' : 'none';
});
check('the editor exposes a slot pick API', picked === 'api', picked);
// Pick a file through the plugin's own API, then check the logo's source changed.
await p.evaluate(() => window.auroraEditors.top.setDirty ? window.auroraEditors.top.setDirty(false) : window.auroraEditors.top._setDirty(false));
const beforeSrc = await p.evaluate(() => window.auroraEditors.top.editable.querySelector('img[data-aurora-slot="logo"]').getAttribute('src'));
await p.evaluate(() => window.__fm.resolve([
  { type: 'image', provider: 'local', filename: 'sunrise.svg', title: 'sunrise', alt: '', src: 'filemanager/files/sunrise.svg' }
]));
await p.waitForTimeout(500);
const afterSrc = await p.evaluate(() => window.auroraEditors.top.editable.querySelector('img[data-aurora-slot="logo"]').getAttribute('src'));
const dirtyAfter = await p.evaluate(() => window.auroraEditors.top.isDirty());
check('the pick marks the editor changed', dirtyAfter === true, 'isDirty=' + dirtyAfter);
check('a pick replaces the logo source', afterSrc !== beforeSrc && /sunrise\.svg/.test(afterSrc), '"' + afterSrc.slice(0, 50) + '"');
check('no page errors', errors.length === 0, errors.length ? errors.join(' | ') : '');
check('no failed requests (apart from favicon)', failed.length === 0, failed.length ? failed.join(' | ') : '');
console.log(ok + '/' + total + ' template-slot checks pass');
await b.close();
process.exit(ok === total ? 0 : 1);
