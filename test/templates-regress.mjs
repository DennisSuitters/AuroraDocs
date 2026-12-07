import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('templates'), null, { timeout: 15000 });
// Pure functions: one field per unique name, in order of first appearance.
const r = await p.evaluate(() => {
  const t = window.auroraEditors.top.getPlugin('templates');
  return {
    repeated: t.placeholders('<p>{{a}} {{b}} {{a}}</p>'),
    none: t.placeholders('<p>no fields here</p>'),
    spaced: t.placeholders('<p>{{ a }}</p>'),
    fill: t.fill('<p>{{name}}</p>', { name: '<b>x</b> & "y"' }),
    missing: t.fill('<p>[{{gone}}]</p>', {}),
  };
});
console.log(JSON.stringify(r));
// The picker lays its tiles out as a grid, and the chosen template's form stacks each label above
// its control. Both were flat before: the grid container had no display:grid, and four competing
// .aurora-field rules left the form in the host's two-column field grid.
await p.evaluate(() => window.auroraEditors.top.openModal('templates'));
await p.waitForSelector('.aurora-tpl-tile', { timeout: 10000 });
const picker = await p.evaluate(() => {
  const g = document.querySelector('.aurora-tpl-grid');
  const tiles = Array.from(document.querySelectorAll('.aurora-tpl-tile'));
  return {
    count: tiles.length,
    display: getComputedStyle(g).display,
    columns: getComputedStyle(g).gridTemplateColumns.split(' ').filter(Boolean).length,
    xs: new Set(tiles.map((tile) => Math.round(tile.getBoundingClientRect().left))).size,
  };
});
note('the picker offers the original four plus four email/newsletter layouts', picker.count === 8, JSON.stringify(picker));
note('the picker lays tiles out in a grid', picker.display === 'grid' && picker.columns > 1 && picker.xs > 1, JSON.stringify(picker));

const form = await p.evaluate(async () => {
  const tiles = document.querySelectorAll('.aurora-tpl-tile');
  tiles[4].click(); // Product email
  const started = Date.now();
  while (!document.querySelector('.aurora-tpl-form .aurora-field') && Date.now() - started < 8000) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const field = document.querySelector('.aurora-tpl-form .aurora-field');
  const span = field && field.querySelector('span');
  const input = field && field.querySelector('input');
  const formBox = document.querySelector('.aurora-tpl-form').getBoundingClientRect();
  const fieldBox = field.getBoundingClientRect();
  return field ? {
    display: getComputedStyle(field).display,
    direction: getComputedStyle(field).flexDirection,
    labelTop: span.getBoundingClientRect().top,
    inputTop: input.getBoundingClientRect().top,
    fieldWidth: fieldBox.width, formWidth: formBox.width,
    fields: document.querySelectorAll('.aurora-tpl-form .aurora-field').length,
  } : { missing: true };
});
note('a template form shows one field per placeholder', form.fields === 9, JSON.stringify(form));
note('a template form stacks the label above its control', form.display === 'flex' && form.direction === 'column' && form.inputTop > form.labelTop, JSON.stringify(form));
note('a template form field fills the form width', form.fieldWidth > form.formWidth * 0.9, JSON.stringify(form));

const content = await p.evaluate(async () => {
  const index = await (await fetch('/plugins/templates/content/index.json')).json();
  const grid = await (await fetch('/plugins/templates/content/product-grid.html')).text();
  const news = await (await fetch('/plugins/templates/content/newsletter.html')).text();
  return {
    count: index.length,
    thumbs: index.every((tpl) => tpl.thumb && tpl.file),
    products: (grid.match(/product_(one|two|three)_price/g) || []).length,
    columns: (news.match(/story_(one|two)_title/g) || []).length,
  };
});
note('the index lists every template with a thumbnail', content.count === 8 && content.thumbs, JSON.stringify(content));
note('the product grid carries three product cards', content.products === 3, JSON.stringify(content));
note('the newsletter carries two side-by-side stories', content.columns === 2, JSON.stringify(content));
note('a repeated name gets one field, in first-appearance order', JSON.stringify(r.repeated) === '["a","b"]', JSON.stringify(r.repeated));
note('a template with no placeholders has no fields', r.none.length === 0);
note('spaces inside braces still match', JSON.stringify(r.spaced) === '["a"]', JSON.stringify(r.spaced));
note('fill escapes markup in a value', r.fill === '<p>&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;</p>', r.fill);
note('a placeholder with no value becomes empty', r.missing === '<p>[]</p>', r.missing);
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS templates regression' : 'FAIL templates regression');
await b.close(); process.exit(ok ? 0 : 1);
