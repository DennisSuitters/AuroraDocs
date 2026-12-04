import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('snippets'), null, { timeout: 15000 });
// Put the caret in the middle of the second paragraph.
await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML('<p>First</p><p>Middle text here</p><p>Last</p>');
  e.focus();
  const p2 = e.editable.querySelectorAll('p')[1].firstChild;
  const r = document.createRange(); r.setStart(p2, 7); r.collapse(true);
  e._setSelectionRange(r); e._savedRange = r.cloneRange();
});
// Open the dialog (this moves focus into the modal), then insert a block with no placeholders.
await p.evaluate(() => window.auroraEditors.top.openModal('snippets', { title: 'snippetsTitle' }));
await p.waitForTimeout(500);
await p.locator('dialog[open] .aurora-snippet-tile[data-id="card"]').last().click();
await p.waitForTimeout(300);
await p.evaluate(() => { const i = [...document.querySelectorAll('dialog[open] button')].filter(x => !x.hidden).find(x => /^(Insert|Einfügen)$/.test(x.textContent.trim())); i && i.click(); });
await p.waitForTimeout(500);
const direct = await p.evaluate(() => {
  const ps = [...window.auroraEditors.top.editable.children].map(n => n.tagName + ':' + n.textContent.trim().slice(0, 14));
  return ps;
});
console.log('after direct insert:', JSON.stringify(direct));
const footerIndex = direct.findIndex(x => /^DIV|^FOOTER/.test(x));
note('a direct insert lands after the caret paragraph, not at the end', footerIndex === 2 || footerIndex === 3, 'index=' + footerIndex);
const between = direct.findIndex(x => x.indexOf('P:Middle') === 0) < footerIndex && footerIndex < direct.findIndex(x => x.indexOf('P:Last') === 0);
note('the block sits between the caret paragraph and the last paragraph', between, JSON.stringify(direct));
// Form path: reset the caret, open the form for a placeholder block, and insert.
await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML('<p>First</p><p>Middle text here</p><p>Last</p>');
  e.focus();
  const p2 = e.editable.querySelectorAll('p')[1].firstChild;
  const r = document.createRange(); r.setStart(p2, 7); r.collapse(true);
  e._setSelectionRange(r); e._savedRange = r.cloneRange();
});
await p.evaluate(() => window.auroraEditors.top.openModal('snippets', { title: 'snippetsTitle' }));
await p.waitForTimeout(500);
await p.locator('dialog[open] .aurora-snippet-tile[data-id="byline"]').last().click();
await p.waitForTimeout(400);
await p.fill('input[data-placeholder="author_name"]', 'Ada');
await p.evaluate(() => { const i = [...document.querySelectorAll('dialog[open] button')].filter(x => !x.hidden).find(x => /^(Insert|Einfügen)$/.test(x.textContent.trim())); i && i.click(); });
await p.waitForTimeout(500);
const formOrder = await p.evaluate(() => [...window.auroraEditors.top.editable.children].map(n => n.tagName + ':' + n.textContent.trim().slice(0, 12)));
console.log('after form insert:', JSON.stringify(formOrder));
const fIdx = formOrder.findIndex(x => /^DIV/.test(x));
const fBetween = formOrder.findIndex(x => x.indexOf('P:Middle') === 0) < fIdx && fIdx < formOrder.findIndex(x => x.indexOf('P:Last') === 0);
note('a form insert also lands at the caret, between the paragraphs', fBetween, JSON.stringify(formOrder));
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS caret position' : 'FAIL caret position');
await b.close(); process.exit(ok ? 0 : 1);
