// Search/replace bar layout: the Match case checkbox keeps a small label, and the close button stays
// on the same row as the controls at desktop and tablet widths (it wrapped underneath before).
import { chromium } from 'playwright-core';
const base = process.env.AD_BASE || process.env.AURORA_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
let pass = 0, fail = 0;
const check = (ok, label) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + label); };
for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 800 }, { width: 768, height: 900 }, { width: 375, height: 812 }]) {
  const p = await b.newPage({ viewport: vp });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(base + '/index.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && typeof window.auroraEditors.top.openSearch === 'function', null, { timeout: 15000 });
  // Open the bar directly: on narrow widths the toolbar folds its commands into More.
  await p.evaluate(() => window.auroraEditors.top.openSearch());
  await p.waitForTimeout(400);
  const m = await p.evaluate(() => {
    const bar = document.querySelector('.aurora-search-bar');
    const label = bar.querySelector('label');
    const close = [...bar.querySelectorAll('button')].find(b => b.textContent.trim() === '×');
    const replace = [...bar.querySelectorAll('button')].find(b => b.textContent.trim() === 'Replace' || b.textContent.trim() === 'Ersetzen');
    const labelW = Math.round(label.getBoundingClientRect().width);
    const closeTop = Math.round(close.getBoundingClientRect().top), replaceTop = Math.round(replace.getBoundingClientRect().top);
    return { labelW, sameRow: closeTop === replaceTop, scrollW: document.documentElement.scrollWidth, W: window.innerWidth };
  });
  const tag = vp.width + 'px';
  check(m.labelW <= 120, `${tag}: Match case label is compact (${m.labelW}px)`);
  // Desktop and tablet keep the close button on the controls row; phone wraps the bar by design.
  if (vp.width >= 1024) check(m.sameRow, `${tag}: close button stays on the controls row`);
  check(m.scrollW <= m.W + 1, `${tag}: no sideways page overflow`);
  check(errors.length === 0, `${tag}: no page errors ${errors.length ? JSON.stringify(errors) : ''}`);
  await p.close();
}
console.log(`--- ${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
