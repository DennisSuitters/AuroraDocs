import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
await p.evaluate(async () => {
  const h = document.createElement('div'); h.id = 'sl-host'; document.body.appendChild(h);
  window.g = await AuroraDocs.create('#sl-host', { iconPath: 'icons/', langPath: 'lang/', initialContent: '<p>Hello world</p>', locked: true });
});
await p.waitForTimeout(300);
// Open the built-in find bar directly.
await p.evaluate(() => { if (typeof window.g.openSearch !== 'function') throw new Error('no search api'); window.g.openSearch(); });
await p.waitForTimeout(300);
const found = await p.evaluate(() => { const bar = document.querySelector('#sl-host .aurora-search-bar'); return { bar: !!bar, inputs: bar ? bar.querySelectorAll('input[type=text],input:not([type]),input[type=search]').length : 0 }; });
note('search bar is open on the locked editor', found.bar, JSON.stringify(found));
// Type into find, then replace field
await p.evaluate(() => { const bar = document.querySelector('#sl-host .aurora-search-bar'); const ins = bar.querySelectorAll('input:not([type=checkbox])'); ins[0].value = 'Hello'; ins[0].dispatchEvent(new Event('input', { bubbles: true })); ins[1].value = 'BYE'; ins[1].dispatchEvent(new Event('input', { bubbles: true })); });
await p.waitForTimeout(250);
const matches = await p.evaluate(() => document.querySelector('#sl-host .aurora-search-bar').textContent);
note('find still finds matches on the locked editor', /1|Treffer|match/i.test(matches), matches.slice(0,60));
// Click All
await p.evaluate(() => { const bar = document.querySelector('#sl-host .aurora-search-bar'); const all = [...bar.querySelectorAll('button')].find(x => x.textContent.trim() === 'All' || x.textContent.trim() === 'Alle'); if (all) all.click(); });
await p.waitForTimeout(300);
const txt = await p.evaluate(() => window.g.editable.textContent);
note('replace-all leaves the locked editor unchanged', txt === 'Hello world', 'text=' + txt);
// Click the single Replace too
await p.evaluate(() => { const bar = document.querySelector('#sl-host .aurora-search-bar'); const r = [...bar.querySelectorAll('button')].find(x => /^(Replace|Ersetzen)$/.test(x.textContent.trim())); if (r) r.click(); });
await p.waitForTimeout(300);
const txt2 = await p.evaluate(() => window.g.editable.textContent);
note('single replace leaves the locked editor unchanged', txt2 === 'Hello world', 'text=' + txt2);
note('no page errors', errs.length === 0, errs.slice(0,2).join(' | '));
console.log(ok ? 'SEARCH LOCK CHECK PASSED' : 'SEARCH LOCK CHECK FAILED');
await b.close(); process.exitCode = ok ? 0 : 1;
