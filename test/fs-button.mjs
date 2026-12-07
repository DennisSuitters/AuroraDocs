import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
const btn = () => p.evaluate(() => { const e = window.auroraEditors.top; const b = e.toolbar.querySelector('[data-cmd="fullscreen"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, onBar: b.closest('.aurora-toolbar') === e.toolbar, hidden: b.hidden || getComputedStyle(b).display === 'none' }; });
const isFs = () => p.evaluate(() => window.auroraEditors.top.root.classList.contains('aurora-fullscreen'));
const menuHas = () => p.evaluate(() => { const e = window.auroraEditors.top; const v = [...e.toolbar.querySelectorAll('button')].find(b => b.getAttribute('data-cmd') === 'viewMenu'); if (!v) return 'no view'; v.click(); return null; });
const bt = await btn();
note('Fullscreen is a direct button on the top bar', bt && bt.onBar && !bt.hidden, JSON.stringify(bt));
// View menu must not list Fullscreen.
await p.evaluate(() => { const e = window.auroraEditors.top; const v = [...e.toolbar.querySelectorAll('button')].find(b => b.getAttribute('data-cmd') === 'viewMenu'); v.click(); });
await p.waitForTimeout(250);
const viewItems = await p.evaluate(() => { const pop = document.querySelector('.aurora-popover'); return pop ? [...pop.querySelectorAll('button,[role=menuitem]')].map(x => x.textContent.trim()) : []; });
note('View menu no longer lists Fullscreen', !viewItems.some(t => /^Fullscreen/.test(t)), JSON.stringify(viewItems));
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
// Enter with a real click on the button, then exit with a real click on the same button.
let c = await btn(); await p.mouse.click(c.x, c.y); await p.waitForTimeout(300);
note('clicking the button enters fullscreen', await isFs());
c = await btn(); await p.mouse.click(c.x, c.y); await p.waitForTimeout(300);
note('clicking the button again exits fullscreen', !(await isFs()));
// Shortcut F11 toggles too.
await p.evaluate(() => window.auroraEditors.top.editable.focus()); await p.keyboard.press('F11'); await p.waitForTimeout(250);
const afterF11 = await isFs();
await p.keyboard.press('F11'); await p.waitForTimeout(250);
note('F11 enters and leaves fullscreen', afterF11 && !(await isFs()), 'entered=' + afterF11);

// An ancestor with a transform is the containing block for a fixed child. Fullscreen has to leave
// that ancestor to cover the viewport, and return to it on exit.
const breakout = await p.evaluate(async () => {
  const ed = window.auroraEditors.top;
  const root = ed.root;
  const original = root.parentNode;
  const theme = document.createElement('style');
  theme.id = 'fs-host-theme';
  theme.textContent = '#fs-parent { --fs-brand: #0f766e; }' +
    '#fs-parent .aurora { border-color: var(--fs-brand); }' +
    '#fs-parent .aurora-editable { background-color: #fef3c7; }' +
    '#fs-parent .aurora-toolbar { border-bottom-color: var(--fs-brand); }';
  document.head.appendChild(theme);
  const wrap = document.createElement('div');
  wrap.id = 'fs-parent';
  wrap.style.cssText = 'transform: translateZ(0); width: 320px; height: 220px; overflow: hidden;';
  original.insertBefore(wrap, root);
  wrap.appendChild(root);
  ed.toggleFullscreen();
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const r = root.getBoundingClientRect();
  const escaped = root.parentNode !== wrap && document.body.contains(root) && wrap.contains(root) === false;
  const rc = getComputedStyle(root);
  const shown = {
    brand: rc.getPropertyValue('--fs-brand').trim().toLowerCase(),
    border: rc.borderTopColor,
    editableBg: getComputedStyle(ed.editable).backgroundColor,
    toolbarBorder: getComputedStyle(ed.toolbar).borderBottomColor,
  };
  ed.toggleFullscreen();
  await new Promise((resolve) => setTimeout(resolve, 40));
  const afterBorder = getComputedStyle(root).borderTopColor;
  theme.remove();
  return {
    x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
    inner: [innerWidth, innerHeight], escaped, restored: root.parentNode === wrap, shown, afterBorder,
  };
});
note('fullscreen escapes a transformed parent to cover the viewport',
  breakout.escaped && breakout.x === 0 && breakout.y === 0 && breakout.w === breakout.inner[0] && breakout.h === breakout.inner[1],
  JSON.stringify(breakout));
note('fullscreen keeps inherited host custom properties',
  breakout.shown.brand === '#0f766e' || /15,\s*118,\s*110/.test(breakout.shown.brand), JSON.stringify(breakout.shown));
note('fullscreen keeps ancestor-scoped styling on the editor and its chrome',
  /15,\s*118,\s*110/.test(breakout.shown.border)
  && /254,\s*243,\s*199/.test(breakout.shown.editableBg)
  && /15,\s*118,\s*110/.test(breakout.shown.toolbarBorder), JSON.stringify(breakout.shown));
note('leaving fullscreen restores the transformed parent and its styling',
  breakout.restored && /15,\s*118,\s*110/.test(breakout.afterBorder), JSON.stringify(breakout));
await p.evaluate(() => {
  const root = window.auroraEditors.top.root;
  const wrap = document.getElementById('fs-parent');
  if (wrap && wrap.parentNode) wrap.parentNode.replaceChild(root, wrap);
});
note('no page errors', errs.length === 0, errs.slice(0,2).join(' | '));
console.log(ok ? 'FULLSCREEN BUTTON CHECK PASSED' : 'FULLSCREEN BUTTON CHECK FAILED');
await b.close(); process.exitCode = ok ? 0 : 1;
