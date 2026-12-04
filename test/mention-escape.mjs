// Escape on an open mention list removes the typed @ and its query, so a following / opens the slash menu.
// Escape with no list open leaves the text alone, and Enter still inserts a mention.
import { chromium } from 'playwright-core';
const base = process.env.AD_BASE || process.env.AURORA_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
let pass = 0, fail = 0;
const check = (ok, label) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + label); };
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(base + '/index.html', { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('markdown'));
const text = () => p.evaluate(() => window.auroraEditors.top.editable.textContent);
const html = () => p.evaluate(() => window.auroraEditors.top.editable.innerHTML);
const mentionOpen = () => p.evaluate(() => !!document.querySelector('.aurora-mention-list'));
const slashOpen = () => p.evaluate(() => !!document.querySelector('.aurora-slash-list'));
const slashSel = () => p.evaluate(() => [...document.querySelectorAll('.aurora-slash-list [aria-selected="true"]')].map(x => x.textContent.trim()));
const fresh = (h = '<p><br></p>') => p.evaluate((h) => { const e = window.auroraEditors.top; e.setHTML(h); e.focus(); }, h);

await fresh(); await p.keyboard.type('@'); await p.waitForTimeout(250);
check(await mentionOpen(), 'typing @ opens the mention list');
await p.keyboard.press('Escape'); await p.waitForTimeout(150);
check((await text()) === '', 'Escape removes the typed @');
check(!(await mentionOpen()), 'Escape closes the mention list');
await p.keyboard.type('/'); await p.waitForTimeout(250);
check(await slashOpen(), 'a / typed after the cancelled @ opens the slash menu');
await p.keyboard.press('ArrowDown'); await p.waitForTimeout(120);
check(JSON.stringify(await slashSel()) === JSON.stringify(['Heading 1']), 'ArrowDown then moves the slash selection to Heading 1');

// &nbsp; keeps the space before the @: the trigger only opens after whitespace, and the sanitiser trims plain trailing spaces.
await fresh('<p>hello&nbsp;</p>'); await p.keyboard.press('End'); await p.keyboard.type('@Al'); await p.waitForTimeout(250);
check(await mentionOpen(), 'a partial @Al after a space opens the mention list');
await p.keyboard.press('Escape'); await p.waitForTimeout(150);
check((await text()).replace(/\u00a0/g, ' ') === 'hello ', 'Escape with a partial query removes only the @ and its query');

await fresh(); await p.keyboard.type('keep me'); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
check((await text()) === 'keep me', 'Escape with no list open leaves the text alone');

await fresh(); await p.keyboard.type('@'); await p.waitForTimeout(250); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
check((await html()).includes('data-mention'), 'Enter still inserts the selected mention');

check(errs.length === 0, 'no page errors (' + errs.length + ')');
console.log(`--- ${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
