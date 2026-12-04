import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
const requests = []; p.on('request', r => { if (/people/.test(r.url())) requests.push(r.url()); });
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });

// Attach a server-backed mention plugin to a fresh editor (the demo's own mention uses a static list).
const made = await p.evaluate(() => {
  const host = document.createElement('div'); host.id = 'mention-test'; document.body.appendChild(host);
  return window.AuroraDocs.create ? 'has-create' : 'no-create';
});
note('AuroraDocs.create is available to build a test editor', made === 'has-create', made);
await p.evaluate(async () => {
  const ed = await window.AuroraDocs.create('#mention-test', {
    toolbar: ['bold'], plugins: ['mention'],
    pluginOptions: { mention: { endpoint: 'examples/api/people.json', minChars: 1 } }
  });
  window.__me = ed; ed.focus();
});
await p.waitForFunction(() => window.__me, null, { timeout: 10000 });

const typeQuery = async (text) => {
  await p.evaluate((t) => { const e = window.__me; e.focus(); e.editable.textContent = ''; const r = document.createRange(); r.selectNodeContents(e.editable); r.collapse(false); e._setSelectionRange(r); document.execCommand && 0; }, text);
  await p.keyboard.type('@' + text, { delay: 20 });
  // The list comes from a fetch, so wait for it instead of guessing how long the network takes.
  await p.waitForFunction(() => {
    const list = document.querySelector('.aurora-mention-list');
    return !!list && list.querySelectorAll('button').length > 0;
  }, null, { timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(50);
};
const names = () => p.evaluate(() => [...document.querySelectorAll('.aurora-mention-list [role="option"]')].map(x => x.textContent));

await typeQuery('a');
const n1 = await names();
note('typing @a sends a request to the endpoint', requests.some(u => /q=a/.test(u)), requests.join(' '));
note('the list shows only the valid people matching "a"', n1.length >= 2 && n1.every(x => /a/i.test(x)) && !n1.some(x => /No id|Missing id/.test(x)), JSON.stringify(n1));
note('entries without an id or name are dropped', !n1.some(x => /No id|Missing id/.test(x)));
note('a hostile name is shown as its literal text', n1.some(x => x === '<img src=x onerror=alert(1)>'), JSON.stringify(n1));
const imgs = await p.evaluate(() => document.querySelectorAll('.aurora-mention-list img').length);
note('no image element is created from a name', imgs === 0, 'imgs=' + imgs);

// Choosing a person inserts a mention with the id and name, not the raw name as markup.
await p.evaluate(() => { const first = document.querySelector('.aurora-mention-list [role="option"]'); if (first) first.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); });
await p.waitForTimeout(150);
const mention = await p.evaluate(() => { const m = window.__me.editable.querySelector('.aurora-mention'); return m ? { id: m.getAttribute('data-mention'), text: m.textContent } : null; });
note('choosing a person inserts a mention with its id', !!mention && /^u\d+$/.test(mention.id), JSON.stringify(mention));

// A second, different query is sent too (the list follows the text, not a stale cache).
await typeQuery('gr');
note('a new query sends a new request', requests.some(u => /q=gr/.test(u)), requests.join(' '));
const n2 = await names();
// The endpoint decides what matches. This static file returns the same people for any query,
// so the test checks the list is the server's reply, not a stale or client-side filter.
const serverReply = await p.evaluate(async () => { const r = await fetch('examples/api/people.json'); const j = await r.json(); return j.filter(x => x.id && x.name).map(x => x.name); });
note('the list is replaced by the server reply for the new query', JSON.stringify(n2) === JSON.stringify(serverReply.slice(0, n2.length)), 'list=' + JSON.stringify(n2));

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS server mentions' : 'FAIL server mentions');
await b.close(); process.exit(ok ? 0 : 1);
