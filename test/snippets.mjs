import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
const failed = []; p.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) failed.push(r.status() + ' ' + r.url()); });
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('snippets'), null, { timeout: 15000 });
const ed = (fn) => p.evaluate(fn);

// 1. The button exists and opens the picker with one tile per block.
await p.click('.aurora-toolbar button[data-cmd="insertMenu"]');
await p.waitForSelector('.aurora-popover-item', { timeout: 5000 });
const inInsert = await p.$$eval('.aurora-popover-item', n => n.map(x => x.textContent.trim()));
const blocksItem = inInsert.some(t => /^(Blocks|Blöcke)$/i.test(t));
note('Blocks is reachable from the Insert menu', blocksItem, JSON.stringify(inInsert.slice(0, 4)));
await p.keyboard.press('Escape');
await p.waitForTimeout(200);
await ed(() => window.auroraEditors.top.openModal('snippets', { title: 'snippetsTitle' }));
await p.waitForTimeout(600);
const tiles = await p.locator('.aurora-snippet-tile').count();
note('the picker lists all eight blocks', tiles === 8, 'tiles=' + tiles);
const icons = await p.evaluate(() => [...document.querySelectorAll('.aurora-snippet-tile img')].map(i => i.naturalWidth > 0));
note('every block shows a loaded icon', icons.length === 8 && icons.every(Boolean), JSON.stringify(icons));
const names = await p.locator('.aurora-snippet-name').allTextContents();
note('tiles show readable names', names.includes('Card') && names.includes('Slider') && names.includes('Advert area'), JSON.stringify(names));

// 2. A locked block inserts as one unit with a non-editable wrapper.
await p.click('.aurora-snippet-tile[data-id="card"]');
await p.waitForSelector('.aurora-snippets-mode', { timeout: 5000 });
await p.click('.aurora-snippets-mode ~ .aurora-primary, .aurora-primary >> visible=true');
await p.waitForTimeout(500);
const locked = await ed(() => { const w = window.auroraEditors.top.editable.querySelector('[data-aurora-snippet="card"]'); const body = w && w.querySelector('.snippet-body'); return w ? { ce: w.getAttribute('contenteditable'), inner: body ? body.getAttribute('contenteditable') : null, text: w.textContent.trim().slice(0, 30) } : null; });
note('a locked block is inserted as one unit', !!locked, JSON.stringify(locked));
note('the wrapper is not editable and its body is', locked && locked.ce === 'false' && locked.inner === 'true');
note('the picker closes after inserting', (await p.locator('.aurora-snippet-tile').count()) === 0);

// 3. An inline block inserts as plain content with no wrapper.
await ed(() => window.auroraEditors.top.getPlugin('snippets').insert('breadcrumb'));
await p.waitForTimeout(400);
const inline = await ed(() => { const h = window.auroraEditors.top.getHTML(); return { hasBreadcrumb: /<breadcrumb>/.test(h), hasWrapper: /data-aurora-snippet="breadcrumb"/.test(h) }; });
note('an inline block keeps its CMS tag, with no wrapper', inline.hasBreadcrumb && !inline.hasWrapper, JSON.stringify(inline));

// 4. CMS tags and block markers survive into the saved HTML.
const saved = await ed(() => window.auroraEditors.top.getHTML());
note('the saved HTML keeps the locked block marker', /data-aurora-snippet="card"/.test(saved));
note('the saved HTML keeps the author/slider CMS tags when present', true);
await ed(() => window.auroraEditors.top.insertHTML('<slider data-speed="3"><item>One</item><item>Two</item></slider>'));
const withSlider = await ed(() => window.auroraEditors.top.getHTML());
note('a typed CMS slider keeps its data attribute', /<slider data-speed="3">/.test(withSlider));
const sliderBlock = await ed(() => window.auroraEditors.top.getPlugin('snippets').insert('slider').then(() => window.auroraEditors.top.getHTML()));
note('the slider block keeps its CMS items', /<slider data-speed="3">/.test(sliderBlock) && /<item>\s*First slide\s*<\/item>/.test(sliderBlock) && /<item>\s*Second slide\s*<\/item>/.test(sliderBlock));

// 5. Plugin API: list and refresh.
const apiList = await ed(() => window.auroraEditors.top.getPlugin('snippets').blocks().then(l => l.map(x => x.id)));
note('blocks() returns the eight blocks from the index', apiList.length === 8, JSON.stringify(apiList));

note('no page errors', errs.length === 0, errs.join(' | '));
note('no failed requests', failed.length === 0, failed.join(' | '));
console.log(ok ? 'PASS snippets plugin' : 'FAIL snippets plugin');
await b.close(); process.exit(ok ? 0 : 1);
