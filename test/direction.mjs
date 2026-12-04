import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('direction'), null, { timeout: 10000 });
const put = (h) => p.evaluate((x) => { const e = window.auroraEditors.top; e.setHTML(x); e.focus(); const t = e.editable.querySelector('p, h1, h2, li'); const r = document.createRange(); r.selectNodeContents(t); r.collapse(true); e._setSelectionRange(r); }, h);

// Block direction on a paragraph.
await put('<p>مرحبا بالعالم</p><p>Hello</p>');
await p.evaluate(() => window.auroraEditors.top.getPlugin('direction').setBlockDir('rtl'));
const dirs = await p.evaluate(() => [...window.auroraEditors.top.editable.querySelectorAll('p')].map(x => x.getAttribute('dir')));
note('setting rtl on the caret block writes dir="rtl"', dirs[0] === 'rtl' && dirs[1] === null, JSON.stringify(dirs));
const saved = await p.evaluate(() => window.auroraEditors.top.getHTML());
note('saved HTML keeps the block dir', /<p dir="rtl">مرحبا/.test(saved), saved.slice(0, 80));
await p.evaluate(() => window.auroraEditors.top.getPlugin('direction').setBlockDir(null));
const cleared = await p.evaluate(() => window.auroraEditors.top.editable.querySelector('p').getAttribute('dir'));
note('clearing the block direction removes dir', cleared === null);

// Auto detection on a heading.
await put('<h2>Titel</h2>');
await p.evaluate(() => window.auroraEditors.top.getPlugin('direction').setBlockDir('auto'));
const h = await p.evaluate(() => window.auroraEditors.top.editable.querySelector('h2').getAttribute('dir'));
note('auto is written as dir="auto" on a heading', h === 'auto', h);

// Invalid values are refused, not written.
await put('<p>x</p>');
await p.evaluate(() => window.auroraEditors.top.getPlugin('direction').setBlockDir('sideways'));
const bad = await p.evaluate(() => window.auroraEditors.top.editable.querySelector('p').getAttribute('dir'));
note('an invalid direction is refused (no dir written)', bad === null, bad);

// The direction control is a dropdown on the toolbar; its RTL option applies rtl to the block.
await put('<p>Text</p>');
const hasDirBtn = await p.locator('.aurora-toolbar button[data-cmd="direction"]').count();
note('the Text direction dropdown is on the toolbar', hasDirBtn >= 1, 'count=' + hasDirBtn);
await p.click('.aurora-toolbar button[data-cmd="direction"]');
await p.waitForSelector('.aurora-popover-item', { timeout: 5000 });
const opts = await p.$$eval('.aurora-popover-item', n => n.map(x => ({ t: x.textContent.trim(), icon: !!x.querySelector('svg') })));
note('the dropdown lists four options, each with an icon', opts.length === 4 && opts.every(o => o.icon), JSON.stringify(opts.map(o => o.t)));
const rtlIdx = opts.findIndex(o => /right to left|rechts nach links/i.test(o.t));
await p.click('.aurora-popover-item >> nth=' + (rtlIdx >= 0 ? rtlIdx : 1));
await p.waitForTimeout(200);
const afterBtn = await p.evaluate(() => window.auroraEditors.top.editable.querySelector('p').getAttribute('dir'));
note('choosing Right to left applies rtl to the block', afterBtn === 'rtl', afterBtn);

// Document direction is stored as data (not in the saved HTML), applied to the editable, and restored.
await p.evaluate(() => window.auroraEditors.top.getPlugin('direction').setDocumentDir('rtl'));
const ed1 = await p.evaluate(() => window.auroraEditors.top.editable.getAttribute('dir'));
const data1 = await p.evaluate(() => window.auroraEditors.top.getData('dir'));
note('document direction is applied to the editable', ed1 === 'rtl', ed1);
note('document direction is kept in the data store', data1 === 'rtl', data1);
const html2 = await p.evaluate(() => window.auroraEditors.top.getHTML());
note('document direction is not written into the saved HTML', !/<div dir=|<section dir=|contenteditable.*dir=/.test(html2) && !/<body|<html/.test(html2), html2.slice(0, 80));
// Restore: a fresh setData reapplies the stored direction to the editable.
await p.evaluate(() => { const e = window.auroraEditors.top; e.editable.removeAttribute('dir'); e.setData('dir', 'rtl'); });
const restored = await p.evaluate(() => window.auroraEditors.top.editable.getAttribute('dir'));
note('the stored direction is restored onto the editable', restored === 'rtl', restored);

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS text direction' : 'FAIL text direction');
await b.close(); process.exit(ok ? 0 : 1);
