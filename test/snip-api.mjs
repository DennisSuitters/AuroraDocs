import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('snippets'), null, { timeout: 15000 });
const unknown = await p.evaluate(() => window.auroraEditors.top.getPlugin('snippets').insert('no-such-block'));
note('insert() of an unknown id resolves to false', unknown === false, String(unknown));
const known = await p.evaluate(() => window.auroraEditors.top.getPlugin('snippets').insert('footer'));
note('insert() of a known id resolves to true', known === true, String(known));
// A missing index must give an empty list, not an error.
const p2 = await b.newPage();
await p2.route('**/plugins/blocks/content/index.json', r => r.fulfill({ status: 404, body: 'nope' }));
await p2.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p2.waitForFunction(() => window.AuroraDocs, null, { timeout: 10000 });
const missing = await p2.evaluate(async () => {
  const host = document.createElement('div'); host.id = 'missing-index'; document.body.appendChild(host);
  const e = await window.AuroraDocs.create('#missing-index', { toolbar: ['bold'], plugins: ['snippets'] }).catch(() => null);
  if (!e) return { created: false };
  const list = await e.getPlugin('snippets').blocks();
  return { created: true, list };
});
note('blocks() gives an empty list when the index is missing', missing.created && Array.isArray(missing.list) && missing.list.length === 0, JSON.stringify(missing));
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS snippets API' : 'FAIL snippets API');
await b.close(); process.exit(ok ? 0 : 1);
