import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.evaluate(async () => {
  const host = document.createElement('div'); host.id = 'un-host'; document.body.appendChild(host);
  window.__un = await AuroraDocs.create(host, { lang: 'en', toolbar: 'top', plugins: [] });
  window.__un.setHTML('<table><thead><tr><th>Name</th><th>Qty</th><th>Price</th></tr></thead><tbody><tr><td>Pen</td><td>2</td><td>1.50</td></tr></tbody></table>');
});
await p.waitForTimeout(300);
await p.evaluate(() => document.querySelector('#un-host table').scrollIntoView({ block: 'center' }));
await p.waitForTimeout(200);
const h = await p.evaluate(() => { const el = document.querySelector('#un-host .aurora-col-handle'); const r = el.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; });
await p.mouse.move(h.x, h.y); await p.mouse.down(); await p.mouse.move(h.x + 60, h.y, { steps: 6 }); await p.mouse.up();
await p.waitForTimeout(200);
// Record a history snapshot the way an edit does, then undo.
// Record the table as an undo step, then make a real change after it, as an editor session does.
await p.evaluate(() => window.__un._pushHistory());
await p.evaluate(() => { window.__un.editable.insertAdjacentHTML('beforeend', '<p>after table</p>'); window.__un._pushHistory(); });
const widthBefore = await p.evaluate(() => document.querySelector('#un-host table').getAttribute('style') || '');
note('saved content has no handles after a resize', !/aurora-col-handle/.test(await p.evaluate(() => window.__un.getHTML())));
await p.evaluate(() => window.__un.undo && window.__un.undo());
await p.waitForTimeout(200);
note('undo leaves no handle markup in saved content', !/aurora-col-handle/.test(await p.evaluate(() => window.__un.getHTML())));
const handlesAfterUndo = await p.evaluate(() => document.querySelectorAll('#un-host .aurora-col-handle').length);
note('handles are rebuilt after undo', handlesAfterUndo === 3, 'handles=' + handlesAfterUndo);
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS undo keeps handles out of saved content' : 'FAIL');
await b.close(); process.exit(ok && errs.length === 0 ? 0 : 1);
