import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
await p.waitForTimeout(300);
const menus = await p.evaluate(() => [...window.auroraEditors.top.toolbar.querySelectorAll('.aurora-menubtn')].map(b => ({ cmd: b.dataset.cmd, key: b.dataset.accessKey, text: b.textContent.trim(), icon: !!b.querySelector('svg'), u: (b.querySelector('u.aurora-mnemonic')||{}).textContent })));
console.log(JSON.stringify(menus));
note('four text menus on the top bar', menus.length === 4, 'count=' + menus.length);
note('each menu has an icon and an underlined access letter', menus.length === 4 && menus.every(m => m.icon && m.u && m.u.toLowerCase() === m.key), JSON.stringify(menus.map(m => [m.text, m.u, m.icon])));
const decoration = await p.evaluate(() => { const u = window.auroraEditors.top.toolbar.querySelector('.aurora-menubtn u.aurora-mnemonic'); return u ? getComputedStyle(u).textDecorationLine : 'none'; });
note('the access letter is underlined', decoration.includes('underline'), decoration);
// Grouped commands are not still on the bar as icon buttons.
const iconBtnMenus = await p.evaluate(() => ['insertMenu','reviewMenu','viewMenu','moreMenu'].map(n => !!window.auroraEditors.top.toolbar.querySelector('.aurora-btn[data-cmd="'+n+'"]')));
note('no icon-button copies of the menus remain on the bar', iconBtnMenus.every(x => !x));
// The bar keeps text-level commands and the one-click view tools; insert and plugin commands are in menus.
const barCommands = await p.evaluate(() => {
  const ed = window.auroraEditors.top;
  return [...ed.toolbar.querySelectorAll('[data-cmd]')].map((b) => b.getAttribute('data-cmd'));
});
const offBar = ['link', 'image', 'video', 'audio', 'table', 'cell-style', 'code-lang', 'pageBreak', 'save', 'exampleNote', 'exampleStyle'];
note('image, link, table-cell, page-break, save and plugin commands stay off the bar', offBar.every((n) => !barCommands.includes(n)), JSON.stringify(barCommands.filter((n) => offBar.includes(n))));
note('the bar keeps text formatting, history and the direct view tools', ['bold', 'italic', 'blockType', 'undo', 'redo', 'justify', 'direction', 'code', 'fullscreen', 'search'].every((n) => barCommands.includes(n)), JSON.stringify(barCommands));
// Alt+letter is not a text-menu key any more: it would clash with the editor's Ctrl+Alt shortcuts
// and with browser and Mac character keys. Pressing it must not open a menu.
await p.evaluate(() => window.auroraEditors.top.editable.focus());
await p.keyboard.press('Alt+i'); await p.waitForTimeout(250);
const altOpen = await p.evaluate(() => document.querySelectorAll('.aurora-menubtn[aria-expanded="true"]').length);
note('Alt+I no longer opens a menu', altOpen === 0, 'open=' + altOpen);
// The menu's underlined letter works while the menu bar has focus. Insert lists its grouped items.
await p.evaluate(() => window.auroraEditors.top.toolbar.querySelector('.aurora-menubtn[data-access-key="i"]').focus());
await p.keyboard.press('i'); await p.waitForTimeout(300);
const ins = await p.evaluate(() => { const pop = document.querySelector('.aurora-popover'); return pop ? [...pop.querySelectorAll('button')].map(x => x.textContent.trim()) : null; });
note('the underlined I opens the Insert dropdown when the bar has focus', !!ins && ins.some(t => /link/i.test(t)) && ins.some(t => /table/i.test(t)), JSON.stringify(ins && ins.slice(0,4)));
note('the Insert dropdown holds the image and table-cell commands taken off the bar',
  !!ins && ins.some(t => /image/i.test(t)) && ins.some(t => /cell style/i.test(t)) && ins.some(t => /page break/i.test(t)), JSON.stringify(ins));
// Right arrow from inside an open menu moves to the next menu and closes this one.
await p.keyboard.press('ArrowRight'); await p.waitForTimeout(250);
const afterRight = await p.evaluate(() => [...document.querySelectorAll('.aurora-menubtn[aria-expanded="true"]')].map(b => b.getAttribute('data-access-key')));
note('Right arrow opens the next menu and closes the previous one', afterRight.length === 1 && afterRight[0] === 'r', JSON.stringify(afterRight));
await p.keyboard.press('Escape'); await p.waitForTimeout(150);
// Typing a letter in the document must not open a menu (the bar keys only work when it has focus).
await p.evaluate(() => window.auroraEditors.top.editable.focus());
await p.keyboard.press('i'); await p.waitForTimeout(200);
const typedOpen = await p.evaluate(() => document.querySelectorAll('.aurora-menubtn[aria-expanded="true"]').length);
note('a letter typed in the document does not open a menu', typedOpen === 0, 'open=' + typedOpen);
await p.keyboard.press('Escape'); await p.waitForTimeout(150);
// Mouse: with a menu open, moving the pointer onto another menu switches to it.
const centre = (k) => p.evaluate((k) => { const r = document.querySelector('.aurora-menubtn[data-access-key="' + k + '"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, k);
const openKeys = () => p.evaluate(() => [...document.querySelectorAll('.aurora-menubtn[aria-expanded="true"]')].map(b => b.getAttribute('data-access-key')));
let ci = await centre('i');
await p.mouse.move(ci.x, ci.y); await p.waitForTimeout(200);
note('hovering a menu with none open opens nothing', (await openKeys()).length === 0);
await p.mouse.click(ci.x, ci.y); await p.waitForTimeout(250);
const cr = await centre('r');
await p.mouse.move(cr.x, cr.y, { steps: 6 }); await p.waitForTimeout(300);
const hovered = await openKeys();
note('hovering Review with Insert open switches to Review', hovered.length === 1 && hovered[0] === 'r', JSON.stringify(hovered));
await p.keyboard.press('Escape'); await p.waitForTimeout(150);
// Clicking a menu opens the same dropdown.
await p.click('.aurora-menubtn[data-cmd="moreMenu"]'); await p.waitForTimeout(250);
const more = await p.evaluate(() => { const pop = document.querySelector('.aurora-popover'); return pop ? [...pop.querySelectorAll('button')].map((b) => b.textContent.trim()) : null; });
note('clicking More opens its dropdown', !!more, more && more.slice(0, 3));
note('the More dropdown holds the file and help commands', !!more && more.some(t => /save|print/i.test(t)) && more.some(t => /about|help/i.test(t)), JSON.stringify(more));
await p.keyboard.press('Escape'); await p.waitForTimeout(150);
// Other editors keep icon buttons (the bottom demo editor has no text style).
const others = await p.evaluate(() => Object.entries(window.auroraEditors).filter(([k]) => k !== 'top').map(([k, e]) => [k, e.options.toolbarStyle || 'icons', e.toolbar.querySelectorAll('.aurora-menubtn').length]));
note('other editors keep the icon style', others.every(([,s,n]) => s === 'icons' && n === 0), JSON.stringify(others));
// Dark theme: menu text readable and themed.
await p.evaluate(() => window.auroraEditors.top.setTheme ? window.auroraEditors.top.setTheme('dark') : window.auroraEditors.top.root.classList.add('aurora-theme-dark'));
await p.waitForTimeout(200);
const col = await p.evaluate(() => getComputedStyle(window.auroraEditors.top.toolbar.querySelector('.aurora-menubtn .aurora-menu-label')).color);
note('menu text follows the dark theme', col !== 'rgb(0, 0, 0)', col);
note('no page errors', errs.length === 0, errs.slice(0,2).join(' | '));
console.log(ok ? 'TEXT MENU CHECK PASSED' : 'TEXT MENU CHECK FAILED');
await b.close(); process.exitCode = ok ? 0 : 1;
