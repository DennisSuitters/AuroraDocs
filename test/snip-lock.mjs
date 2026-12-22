import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('snippets'), null, { timeout: 15000 });
await p.evaluate(async () => { const e = window.auroraEditors.top; e.setHTML('<p>Before</p>'); e.focus(); await e.getPlugin('snippets').insert('card'); });
await p.waitForTimeout(300);
const wrappers = () => p.evaluate(() => window.auroraEditors.top.editable.querySelectorAll('[data-aurora-snippet]').length);
note('one locked block is in the document', (await wrappers()) === 1);

// Typing inside the body is allowed and stays inside the block.
await p.click('.snippet-body h3');
await p.keyboard.press('End');
await p.keyboard.type(' edited');
await p.waitForTimeout(200);
const afterType = await p.evaluate(() => { const w = window.auroraEditors.top.editable.querySelector('[data-aurora-snippet]'); return { count: window.auroraEditors.top.editable.querySelectorAll('[data-aurora-snippet]').length, h3: w && w.querySelector('h3') ? w.querySelector('h3').textContent : null, inside: !!(w && w.querySelector('h3')) }; });
note('typing inside the body keeps one block', afterType.count === 1, JSON.stringify(afterType));
note('the typed text stays inside the block', afterType.h3 && /edited/.test(afterType.h3), afterType.h3);

// Deleting the block removes it as one unit, leaving the other content.
await p.evaluate(() => { const w = window.auroraEditors.top.editable.querySelector('[data-aurora-snippet]'); w.parentNode.removeChild(w); });
const rest = await p.evaluate(() => window.auroraEditors.top.getHTML());
note('removing the block leaves the surrounding content', /Before/.test(rest) && !/data-aurora-snippet/.test(rest), rest.slice(0, 120));

// Loading saved markup through setHTML also gives the locked body its editable flag back.
const loaded = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML('<div data-aurora-snippet="card" contenteditable="false"><div class="snippet-body"><h3>Loaded</h3></div></div>');
  const w = e.editable.querySelector('[data-aurora-snippet="card"]');
  const body = w && w.querySelector('.snippet-body');
  return { wrapper: w ? w.getAttribute('contenteditable') : null, body: body ? body.getAttribute('contenteditable') : null };
});
note('setHTML restores the editable body of a locked block',
  loaded.wrapper === 'false' && loaded.body === 'true', JSON.stringify(loaded));
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS locked block stays whole' : 'FAIL locked block');
await b.close(); process.exit(ok ? 0 : 1);
