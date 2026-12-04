// The slash list must show which item the arrow keys have selected. Checks the computed background,
// not just aria-selected, because the highlight is what the user sees.
import { chromium } from 'playwright-core';
const base = process.env.AD_BASE || process.env.AURORA_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
let pass = 0, fail = 0;
const check = (ok, label) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + label); };
async function run(path, setup, name) {
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(base + path, { waitUntil: 'load' });
  await p.waitForSelector('.aurora-editable', { timeout: 8000 });
  await p.waitForTimeout(300);
  await p.locator('.aurora-editable').first().click();
  await p.evaluate(setup);
  await p.keyboard.type('/'); await p.waitForTimeout(250);
  const highlighted = () => p.evaluate(() => [...document.querySelectorAll('.aurora-slash-list .aurora-popover-item')]
    .filter(b => getComputedStyle(b).backgroundColor !== 'rgba(0, 0, 0, 0)').map(b => b.textContent.trim().slice(0, 14)));
  const before = await highlighted();
  await p.keyboard.press('ArrowDown'); await p.waitForTimeout(150);
  const after = await highlighted();
  check(before.length === 1 && before[0] === 'Paragraph', `${name}: first item is highlighted when the list opens (${JSON.stringify(before)})`);
  check(after.length === 1 && after[0] === 'Heading 1', `${name}: ArrowDown moves the visible highlight to Heading 1 (${JSON.stringify(after)})`);
  check(errs.length === 0, `${name}: no page errors (${errs.length})`);
  await p.close();
}
await run('/index.html', () => window.auroraEditors && Object.values(window.auroraEditors)[0] && (() => { const e = Object.values(window.auroraEditors)[0]; e.setHTML('<p><br></p>'); e.focus(); })(), 'top editor');
await run('/examples/new-plugins.html', () => { window.editor.setHTML('<p><br></p>'); window.editor.focus(); }, 'new-plugins page');
console.log(`--- ${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
