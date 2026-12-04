import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
await p.waitForTimeout(400);
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };

// Open the link dialog from the top editor and read its fields and our search box.
await p.evaluate(() => {
  const ed = window.auroraEditors.top;
  ed.focus(); ed.setHTML('<p>Read the pricing page today.</p>');
  // Select the word "pricing" so the link dialog has text to work with.
  const txt = ed.editable.querySelector('p').firstChild; const r = document.createRange();
  const i = txt.textContent.indexOf('pricing'); r.setStart(txt, i); r.setEnd(txt, i + 7);
  const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
  ed._savedRange = r.cloneRange();
  ed.openModal('link', {});
});
// With the AuroraBox engine the dialog content is injected asynchronously.
await p.waitForSelector('.aurora-dialog[data-modal="link"]', { timeout: 5000 });
note('link dialog opens', true);
note('search box is present in the link dialog', await p.locator('.aurora-dialog[data-modal="link"] .aurora-link-suggest input').count() === 1);

const search = p.locator('.aurora-dialog[data-modal="link"] .aurora-link-suggest input');
await search.fill('pri');
await p.waitForTimeout(300);
const items = await p.locator('.aurora-dialog[data-modal="link"] .aurora-link-suggest-item').allTextContents();
note('typing filters the index to matching pages', items.length === 1 && /Pricing/.test(items[0]), JSON.stringify(items));
await p.locator('.aurora-dialog[data-modal="link"] .aurora-link-suggest-item').first().click();
await p.waitForTimeout(200);
const url = await p.locator('.aurora-dialog[data-modal="link"] input[type="url"]').inputValue();
const text = await p.locator('.aurora-dialog[data-modal="link"] input[aria-label="Text"]').inputValue();
note('picking a page fills the URL', url === '/pricing', 'url=' + url);
note('picking keeps the selected link text', text.trim().length > 0, 'text=' + text);

// Unsafe entries in the index must never reach the URL field.
const safe = await p.evaluate(() => {
  const api = window.auroraEditors.top.getPlugin('link-suggest');
  return api.search('').then(list => list.map(x => x.url));
});
note('search returns only site/http addresses for the demo index', safe.every(u => /^(https?:\/\/|\/|#)/.test(u)), JSON.stringify(safe));
const bad = await p.evaluate(() => {
  const api = window.auroraEditors.top.getPlugin('link-suggest');
  api.setPages([{ title: 'Evil', url: 'javascript:alert(1)' }, { title: 'Data', url: 'data:text/html,x' }, { title: 'Ok', url: '/ok' }]);
  return api.search('').then(list => list.map(x => x.url));
});
note('javascript: and data: index entries are rejected', JSON.stringify(bad) === JSON.stringify(['/ok']), JSON.stringify(bad));
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS link suggestions' : 'FAIL link suggestions');
await b.close(); process.exit(ok ? 0 : 1);
