// Toolbar dropdowns scroll only when they reach the bottom of the screen.
// The Insert dropdown is the longest top-toolbar menu: at a tall viewport it must show all its items
// without a scrollbar, and at a short viewport it must scroll and stay inside the screen.
import { chromium } from 'playwright-core';
const base = process.env.AD_BASE || process.env.AURORA_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
let pass = 0, fail = 0;
const check = (ok, label) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + label); };

async function measure(height) {
  const p = await b.newPage({ viewport: { width: 1280, height } });
  await p.goto(base + '/index.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('markdown'));
  await p.locator('#editor-top button[data-cmd="insertMenu"]').first().click();
  await p.waitForSelector('.aurora-popover', { timeout: 5000 });
  await p.waitForTimeout(150);
  const m = await p.evaluate(() => {
    const pop = document.querySelector('.aurora-popover');
    const r = pop.getBoundingClientRect();
    return { scrolls: pop.scrollHeight > pop.clientHeight + 1, top: r.top, bottom: r.bottom, vh: innerHeight, full: pop.scrollHeight, shown: pop.clientHeight };
  });
  await p.close();
  return m;
}

const tall = await measure(1000);
check(!tall.scrolls, 'tall screen: Insert dropdown shows every item with no scrollbar');
check(tall.shown >= tall.full - 2, 'tall screen: Insert dropdown is its full height');
check(tall.top >= 0 && tall.bottom <= tall.vh, 'tall screen: Insert dropdown is inside the viewport');

const short = await measure(500);
check(short.scrolls, 'short screen: Insert dropdown scrolls when it would reach the bottom');
check(short.top >= 0 && short.bottom <= short.vh, 'short screen: Insert dropdown stays inside the viewport');

console.log(`--- ${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
