import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
await p.evaluate(async () => {
  const host = document.createElement('div'); host.id = 'mg-host'; document.body.appendChild(host);
  window.__mg = await AuroraDocs.create(host, { lang: 'en', toolbar: 'top', plugins: [] });
  window.__mg.setHTML('<table><thead><tr><th colspan="2">Wide header</th><th>Price</th></tr></thead><tbody><tr><td>a</td><td>b</td><td>c</td></tr></tbody></table>');
});
await p.waitForTimeout(300);
await p.evaluate(() => document.querySelector('#mg-host table').scrollIntoView({ block: 'center' }));
await p.waitForTimeout(200);
// Column widths measured from the body row, which has one cell per grid column.
const widths = () => p.evaluate(() => [...document.querySelectorAll('#mg-host tbody tr td')].map(td => Math.round(td.getBoundingClientRect().width)));
const before = await widths();
const h = await p.evaluate(() => { const el = document.querySelectorAll('#mg-host .aurora-col-handle')[0]; const r = el.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; });
await p.mouse.move(h.x, h.y); await p.mouse.down(); await p.mouse.move(h.x + 60, h.y, { steps: 6 }); await p.mouse.up();
await p.waitForTimeout(200);
const after = await widths();
console.log('before', JSON.stringify(before), 'after', JSON.stringify(after));
// The handle is on the right edge of the spanning header, so the second column should grow, the first stay.
const second = after[1] > before[1] + 30, firstSame = Math.abs(after[0] - before[0]) < 5;
console.log(second && firstSame ? 'PASS merged header handle widens the column its edge is on' : 'FAIL');
console.log('errors:', errs.length);
await b.close(); process.exit(second && firstSame && errs.length === 0 ? 0 : 1);
