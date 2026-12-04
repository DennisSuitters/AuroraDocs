import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('snippets'), null, { timeout: 15000 });
await p.evaluate(() => { const e = window.auroraEditors.top; e.setHTML('<p>Start</p><p>End</p>'); e.focus(); });
await p.evaluate(() => window.auroraEditors.top.openModal('snippets', { title: 'snippetsTitle' }));
await p.waitForTimeout(500);

// 1. A block with placeholders opens the form, with one field per unique name.
await p.click('.aurora-snippet-tile[data-id="byline"]');
await p.waitForTimeout(400);
const fields = await p.evaluate(() => [...document.querySelectorAll('.aurora-snippets-form input[data-placeholder]')].map(i => i.getAttribute('data-placeholder')));
note('a block with placeholders shows a form with one field per unique name', JSON.stringify(fields) === JSON.stringify(['author_name', 'author_bio', 'author_url']), JSON.stringify(fields));
note('the picker is hidden while the form is shown', await p.evaluate(() => document.querySelector('.aurora-snippets-grid').hidden === true));

// 2. Back returns to the picker without inserting.
await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Back|Zurück/.test(x.textContent)); b && b.click(); });
await p.waitForTimeout(300);
const backToPicker = await p.evaluate(() => !document.querySelector('.aurora-snippets-grid').hidden);
note('Back returns to the picker', backToPicker);
const notInserted = await p.evaluate(() => !window.auroraEditors.top.getHTML().includes('data-aurora-snippet="byline"'));
note('Back does not insert the block', notInserted);

// 3. Fill in values, including hostile text, then Insert.
await p.click('.aurora-snippet-tile[data-id="byline"]');
await p.waitForTimeout(400);
await p.fill('input[data-placeholder="author_name"]', 'Ada <b>Lovelace</b>');
await p.fill('input[data-placeholder="author_bio"]', 'Wrote the first program & "notes".');
await p.fill('input[data-placeholder="author_url"]', '/authors/ada');
await p.evaluate(() => { const i = [...document.querySelectorAll('dialog[open] button')].filter(x => !x.hidden).find(x => /^(Insert|Einfügen)$/.test(x.textContent.trim())); i && i.click(); });
await p.waitForTimeout(400);
const html = await p.evaluate(() => window.auroraEditors.top.getHTML());
note('Insert adds the filled block', /data-aurora-snippet="byline"/.test(html) && /Ada/.test(html), html.slice(0, 120));
note('the typed markup is escaped, not inserted as a tag', /Ada &lt;b&gt;Lovelace&lt;\/b&gt;/.test(html) && !/<b>Lovelace/.test(html), html.match(/Ada[^<]*/)?.[0] || '');
note('the ampersand is escaped and the quotes stay as text', /program &amp; "notes"\./.test(html), (html.match(/program[^<]*/) || [''])[0]);
note('the URL placeholder is filled', /href="\/authors\/ada"/.test(html));
await p.waitForTimeout(600);
note('the dialog closes after Insert', await p.evaluate(() => { const d = document.querySelector('dialog[data-modal="snippets"]'); return !d || !d.open; }));

// 4. A block with no placeholders: the Insert/Replace choice comes first, then Insert adds it. No text fields.
await p.evaluate(() => window.auroraEditors.top.openModal('snippets', { title: 'snippetsTitle' }));
await p.waitForTimeout(600);
await p.locator('dialog[open] .aurora-snippet-tile[data-id="card"]').last().click();
await p.waitForTimeout(400);
const notYetInserted = await p.evaluate(() => !window.auroraEditors.top.getHTML().includes('data-aurora-snippet="card"'));
note('choosing a block with no placeholders waits for Insert', notYetInserted);
note('no placeholder text fields are shown for it', (await p.locator('.aurora-snippets-form input[data-placeholder]').count()) === 0);
await p.evaluate(() => { const i = [...document.querySelectorAll('dialog[open] button')].filter(x => !x.hidden).find(x => /^(Insert|Einfügen)$/.test(x.textContent.trim())) || document.querySelector('dialog[open] .aurora-snippets-form button[type=submit], dialog[open] button.aurora-snippet-insert'); i && i.click(); });
await p.waitForTimeout(400);
const footer = await p.evaluate(() => window.auroraEditors.top.getHTML());
note('Insert adds the block with no placeholders', /data-aurora-snippet="card"/.test(footer));
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS snippet placeholder form' : 'FAIL snippet placeholder form');
await b.close(); process.exit(ok ? 0 : 1);
