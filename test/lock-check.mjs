import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = true; const note = (n, pass, x = '') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  ' + x : '')); };
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
// Build a separate locked editor from the same page, so the demo stays unchanged.
await p.evaluate(async () => {
  const host = document.createElement('div'); host.id = 'lock-host'; document.body.appendChild(host);
  window.lockEd = await AuroraDocs.create('#lock-host', { iconPath: 'icons/', langPath: 'lang/', initialContent: '<p>Read me.</p>', locked: true, autoHideToolbar: true, toolbarMenus: true });
});
await p.waitForTimeout(400);
const L = () => p.evaluate(() => { const e = window.lockEd; const tb = e.toolbar; return { cls: e.root.classList.contains('aurora-locked'), hidden: tb.hidden, shown: tb.classList.contains('aurora-tb-show'), disp: getComputedStyle(tb).display, ce: e.editable.getAttribute('contenteditable') }; });
let s = await L();
note('locked at init: the editable is not editable', s.ce === 'false', 'contenteditable=' + s.ce);
note('locked at init: the toolbar is hidden', s.hidden === true && s.disp === 'none', 'display=' + s.disp);
// Hover and focus must not reveal it.
await p.hover('#lock-host .aurora-editable'); await p.waitForTimeout(200);
await p.evaluate(() => window.lockEd.editable.focus()); await p.waitForTimeout(200);
s = await L();
s = await L();
note('hover and focus do not show the locked toolbar', s.disp === 'none' && !s.shown, 'display=' + s.disp + ' shown=' + s.shown);
// The pin must not show it either.
const pinExists = await p.evaluate(() => !!document.querySelector('#lock-host .aurora-tb-pin'));
const pinClick = await p.evaluate(() => { const pin = document.querySelector('#lock-host .aurora-tb-pin'); if (pin) { pin.click(); } return !!pin; });
s = await L();
note('the pin cannot show the locked toolbar', s.disp === 'none', 'display=' + s.disp + ' pinPresent=' + pinExists);
// Typing and a bold shortcut change nothing.
const before = await p.evaluate(() => window.lockEd.getHTML());
await p.evaluate(() => window.lockEd.editable.focus());
await p.keyboard.press('End'); await p.keyboard.type(' typed'); await p.keyboard.press('Control+b'); await p.keyboard.type('X');
await p.waitForTimeout(200);
const after = await p.evaluate(() => window.lockEd.getHTML());
note('typing and shortcuts leave the content unchanged', before === after, after.slice(0, 80));
// Context menu: only Print and Fullscreen.
await p.click('#lock-host .aurora-editable', { button: 'right' }); await p.waitForTimeout(250);
// Read each item's label only: an item may also show its keyboard shortcut (for example Ctrl+P).
const menu = await p.evaluate(() => [...document.querySelectorAll('.aurora-contextmenu button, .aurora-contextmenu [role=menuitem], .aurora-contextmenu .aurora-cm-item')].map(x => ((x.querySelector('.aurora-cm-label') || x).textContent || '').trim()).filter(Boolean));
note('context menu offers only Print and Fullscreen', JSON.stringify(menu) === JSON.stringify(['Print','Fullscreen']), JSON.stringify(menu));
await p.keyboard.press('Escape'); await p.waitForTimeout(150);
// Unlock: back to normal, toolbar shown again on focus.
await p.evaluate(() => window.lockEd.setLocked(false));
s = await L();
note('unlocking makes the editable editable again', s.ce === 'true', 'contenteditable=' + s.ce);
note('unlocking removes the hidden state', s.disp !== 'none', 'display=' + s.disp);
note('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
console.log(ok ? 'LOCK CHECK PASSED' : 'LOCK CHECK FAILED');
await b.close(); process.exitCode = ok ? 0 : 1;
