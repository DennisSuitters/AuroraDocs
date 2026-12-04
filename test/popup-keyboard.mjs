// Keyboard use for the context menu and the slash and mention lists.
// Context menu: arrows, Home and End move focus between its enabled items, wrapping at the ends.
// Slash and mention: Tab picks the highlighted item, and Tab still indents when no list is open.
import { chromium } from 'playwright-core';
const base = process.env.AD_BASE || process.env.AURORA_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
let pass = 0, fail = 0;
const check = (ok, label) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + label); };
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(base + '/index.html', { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('markdown'));
const fresh = (h) => p.evaluate((h) => { const e = window.auroraEditors.top; e.setHTML(h); e.focus(); }, h);
const html = () => p.evaluate(() => window.auroraEditors.top.editable.innerHTML);
const focused = () => p.evaluate(() => document.activeElement && document.activeElement.textContent.trim());

// --- Context menu arrow keys
await fresh('<p>plain text here</p>');
const box = await p.locator('.aurora-editable p').first().boundingBox();
await p.mouse.click(box.x + 20, box.y + 5, { button: 'right' });
await p.waitForSelector('.aurora-contextmenu', { timeout: 5000 }); await p.waitForTimeout(120);
const n = await p.evaluate(() => document.querySelectorAll('.aurora-contextmenu button:not([disabled])').length);
const first = await focused();
await p.keyboard.press('ArrowDown'); const second = await focused();
check(second !== first, 'context menu: ArrowDown moves focus to the next item');
await p.keyboard.press('ArrowUp'); check((await focused()) === first, 'context menu: ArrowUp moves focus back');
await p.keyboard.press('End'); const last = await focused();
await p.keyboard.press('ArrowDown'); check((await focused()) === first, 'context menu: ArrowDown at the end wraps to the first item');
await p.keyboard.press('Home'); check((await focused()) === first, 'context menu: Home goes to the first item');
await p.keyboard.press('ArrowUp'); check((await focused()) === last, 'context menu: ArrowUp at the start wraps to the last item');
check(n >= 2, `context menu: has at least two enabled items to move between (found ${n})`);
await p.keyboard.press('Escape'); await p.waitForTimeout(120);
check(!(await p.evaluate(() => document.querySelector('.aurora-contextmenu'))), 'context menu: Escape closes it');

// --- Slash menu: Tab picks the highlighted item
await fresh('<p><br></p>'); await p.keyboard.type('/'); await p.waitForTimeout(150);
await p.keyboard.press('ArrowDown'); await p.keyboard.press('Tab'); await p.waitForTimeout(150);
check((await html()).includes('<h1'), 'slash: Tab after ArrowDown picks Heading 1');

// --- Mention: Tab picks the highlighted item
await fresh('<p><br></p>'); await p.keyboard.type('@'); await p.waitForTimeout(150);
await p.keyboard.press('ArrowDown'); await p.keyboard.press('Tab'); await p.waitForTimeout(150);
check((await html()).includes('data-mention'), 'mention: Tab after ArrowDown inserts a mention');

// --- No list open: Tab still indents
await fresh('<p><br></p>'); await p.keyboard.type('plain'); await p.keyboard.press('Tab'); await p.waitForTimeout(100);
check((await html()).includes('\u00a0\u00a0\u00a0\u00a0') || (await html()).includes('&nbsp;&nbsp;&nbsp;&nbsp;'), 'no list open: Tab still indents with four spaces');

check(errs.length === 0, 'no page errors (' + errs.length + ')');
console.log(`--- ${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
