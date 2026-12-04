import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
await p.evaluate(async () => {
  const h = document.createElement('div'); h.id = 'fix-host'; document.body.appendChild(h);
  window.g = await AuroraDocs.create('#fix-host', { iconPath: 'icons/', langPath: 'lang/', initialContent: '<p>Hello world</p>', locked: true, toolbarMenus: true });
});
await p.waitForTimeout(300);
const html = () => p.evaluate(() => window.g.getHTML());
// setReadOnly(false) must not unlock
await p.evaluate(() => window.g.setReadOnly(false));
const s1 = await p.evaluate(() => ({ ce: window.g.editable.getAttribute('contenteditable'), locked: window.g.isLocked() }));
note('setReadOnly(false) does not unlock', s1.ce === 'false' && s1.locked === true, JSON.stringify(s1));
// setReadOnly(true) on a locked editor must not change state either
await p.evaluate(() => window.g.setReadOnly(true));
note('setReadOnly(true) leaves lock unchanged', await p.evaluate(() => window.g.isLocked()) === true);
// Drop
const before = await html();
await p.evaluate(async () => {
  const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array([137,80,78,71])], 'a.png', { type: 'image/png' }));
  window.g.editable.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 400));
});
note('drop of an image leaves content unchanged', (await html()) === before);
// Paste
await p.evaluate(() => {
  const dt = new DataTransfer(); dt.setData('text/html', '<p>PASTED</p>'); dt.setData('text/plain', 'PASTED');
  window.g.editable.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
});
await p.waitForTimeout(300);
note('paste leaves content unchanged', (await html()) === before, (await html()).slice(0,60));
// Search: find still works, replace does not
await p.evaluate(() => { window.g.editable.focus(); });
await p.evaluate(() => { const r = document.createRange(); r.selectNodeContents(window.g.editable); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
const opened = await p.evaluate(() => { const b = window.g.toolbar.querySelector('[data-cmd="search"]') || document.querySelector('#fix-host [data-cmd="search"]'); if (b) b.click(); return !!b; });
await p.waitForTimeout(300);
const found = await p.evaluate(() => { const i = document.querySelector('#fix-host .aurora-search-input, #fix-host input[type=search], #fix-host .aurora-search input'); if (!i) return 'no-input'; i.value = 'Hello'; i.dispatchEvent(new Event('input', { bubbles: true })); return 'typed'; });
await p.waitForTimeout(300);
const rep = await p.evaluate(() => { const r = document.querySelector('#fix-host .aurora-search-replace, #fix-host input[placeholder*="epl"]'); if (r) { r.value = 'BYE'; r.dispatchEvent(new Event('input', { bubbles: true })); } const btn = [...document.querySelectorAll('#fix-host button')].find(x => /^(Alle|All)$/.test(x.textContent.trim())); if (btn) btn.click(); return { input: !!r, btn: !!btn }; });
await p.waitForTimeout(300);
const txt = await p.evaluate(() => window.g.editable.textContent);
note('search replace-all does not change a locked editor', txt === 'Hello world', 'text=' + txt + ' open=' + opened + ' ' + found + ' ' + JSON.stringify(rep));
note('no page errors', errs.length === 0, errs.slice(0,2).join(' | '));
console.log(ok ? 'LOCK FIX CHECK PASSED' : 'LOCK FIX CHECK FAILED');
await b.close(); process.exitCode = ok ? 0 : 1;
