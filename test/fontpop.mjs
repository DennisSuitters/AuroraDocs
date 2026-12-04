import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForSelector('#editor-top .aurora-editable', { timeout: 15000 }); await p.waitForTimeout(50);
await p.locator('#editor-top button[aria-label="Font: System UI"]').first().click(); await p.waitForTimeout(300);
console.log(JSON.stringify(await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover'); if (!pop) return 'NO POPOVER';
  const rr = document.getElementById('editor-top').getBoundingClientRect(); const pr = pop.getBoundingClientRect();
  return { inside: pr.bottom <= rr.bottom + 1 && pr.top >= rr.top - 1, panelH: Math.round(pr.height), items: pop.querySelectorAll('button').length };
})));
console.log('page errors:', errs.length);
await b.close();
