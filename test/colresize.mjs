import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
// Make a 3-column table with a header row in a fresh editor, and put the caret in it.
await p.evaluate(async () => {
  const host = document.createElement('div'); host.id = 'cr-host'; document.body.appendChild(host);
  window.__cr = await AuroraDocs.create(host, { lang: 'en', toolbar: 'top', plugins: [] });
  window.__cr.setHTML('<table><thead><tr><th>Name</th><th>Qty</th><th>Price</th></tr></thead><tbody><tr><td>Pen</td><td>2</td><td>1.50</td></tr></tbody></table>');
});
await p.waitForTimeout(300);
await p.evaluate(() => document.querySelector('#cr-host table').scrollIntoView({ block: 'center' }));
await p.waitForTimeout(200);
const handles = await p.evaluate(() => document.querySelectorAll('#cr-host .aurora-col-handle').length);
note('a handle appears on each header cell', handles === 3, 'handles=' + handles);
// Drag the first column's handle right by 80px and read the real width change.
const box = await p.evaluate(() => { const h = document.querySelector('#cr-host .aurora-col-handle'); const r = h.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; });
const before = await p.evaluate(() => document.querySelector('#cr-host th').getBoundingClientRect().width);
await p.mouse.move(box.x, box.y); await p.mouse.down(); await p.mouse.move(box.x + 40, box.y, { steps: 4 }); await p.mouse.move(box.x + 80, box.y, { steps: 4 }); await p.mouse.up();
await p.waitForTimeout(200);
const after = await p.evaluate(() => document.querySelector('#cr-host th').getBoundingClientRect().width);
note('dragging the handle widens the column', after > before + 40, `before=${Math.round(before)} after=${Math.round(after)}`);
const html = await p.evaluate(() => window.__cr.getHTML());
note('the width is saved in the content', /<col[^>]*width/i.test(html), html.match(/<colgroup[\s\S]*?<\/colgroup>/i)?.[0] || 'no colgroup');
note('the handles are not saved', !/aurora-col-handle/.test(html));
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS column resize' : 'FAIL column resize');
await b.close(); process.exit(ok ? 0 : 1);
