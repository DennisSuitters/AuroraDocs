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
  await new Promise((resolve) => setTimeout(resolve, 0));
  const field = document.querySelector('.aurora-tpl-form .aurora-field');
  const span = field && field.querySelector('span');
  const input = field && field.querySelector('input');
  const formBox = document.querySelector('.aurora-tpl-form').getBoundingClientRect();
  const fieldBox = field.getBoundingClientRect();
  const controls = Array.from(document.querySelectorAll('.aurora-tpl-form input, .aurora-tpl-form select, .aurora-tpl-form textarea'));
  return field ? {
    display: getComputedStyle(field).display,
    direction: getComputedStyle(field).flexDirection,
    labelTop: span.getBoundingClientRect().top,
    inputTop: input.getBoundingClientRect().top,
    fieldWidth: fieldBox.width, formWidth: formBox.width,
    fields: document.querySelectorAll('.aurora-tpl-form .aurora-field').length,
    hooked: controls.length > 0 && controls.every((control) => control.classList.contains('aurora-field-input')),
  } : { missing: true };
});
note('a template form shows one field per placeholder', form.fields === 9, JSON.stringify(form));
note('a template form stacks the label above its control', form.display === 'flex' && form.direction === 'column' && form.inputTop > form.labelTop, JSON.stringify(form));
note('a template form field fills the form width', form.fieldWidth > form.formWidth * 0.9, JSON.stringify(form));
note('template fields created after the dialog builder carry the field hook', form.hooked === true, JSON.stringify(form));

const imagePicker = await p.evaluate(() => {
  const ed = window.auroraEditors.top;
  const input = document.querySelector('input[data-placeholder="product_image"]');
  const control = input && input.parentNode;
  const button = control && control.querySelector('button');
  let mode = null;
  const original = ed.openFileManager;
  ed.openFileManager = function (opts) {
    mode = opts.mode;
    opts.onPick('/vendor/uploads/card.png', {});
  };
  if (button) button.click();
  ed.openFileManager = original;
  return {
    hasButton: !!button,
    label: button && button.textContent,
    mode,
    value: input && input.value,
    row: !!button && Math.abs(input.getBoundingClientRect().top - button.getBoundingClientRect().top) < 12,
  };
});
note('an image placeholder offers a file picker', imagePicker.hasButton && imagePicker.label === 'Choose image' && imagePicker.row, JSON.stringify(imagePicker));
note('the file picker fills the image placeholder', imagePicker.mode === 'image' && imagePicker.value === '/vendor/uploads/card.png', JSON.stringify(imagePicker));

const cards = await p.evaluate(async () => {
  const ed = window.auroraEditors.top;
  const before = ed.getHTML();
  document.querySelectorAll('.aurora-tpl-form input[data-placeholder]').forEach((input) => {
    if (!input.value) input.value = 'Sample';
  });
  const insert = document.querySelector('.aurora-dialog-foot .aurora-primary:not([hidden])');
  if (insert) insert.click();
  const started = Date.now();
  while (!ed.editable.querySelector('.ad-email') && Date.now() - started < 8000) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const root = ed.editable.querySelector('.ad-email');
  const card = ed.editable.querySelector('.ad-email-card');
  const cta = ed.editable.querySelector('.ad-email a');
  const image = ed.editable.querySelector('.ad-email-media img');
  const out = root ? {
    rootClass: root.className,
    cardClass: card && card.className,
    maxWidth: getComputedStyle(root).maxWidth,
    cardBorder: card && getComputedStyle(card).borderTopWidth,
    mediaBg: image && getComputedStyle(image.parentNode).backgroundColor,
    ctaBg: cta && getComputedStyle(cta).backgroundColor,
    imageSrc: image && image.getAttribute('src'),
  } : { missing: true };
  ed.setHTML(before);
  return out;
});
note('the inserted email keeps its sanitiser-safe card classes', cards.rootClass === 'ad-email' && cards.cardClass === 'ad-email-card', JSON.stringify(cards));
note('the inserted email picks up the card styling', cards.maxWidth === '640px' && cards.cardBorder === '1px' && cards.ctaBg !== 'rgba(0, 0, 0, 0)', JSON.stringify(cards));
note('the email media cell keeps its background', cards.mediaBg !== 'rgba(0, 0, 0, 0)', JSON.stringify(cards));
note('the picked image reaches the inserted card', cards.imageSrc === '/vendor/uploads/card.png', JSON.stringify(cards));

// The `.ad-email td` reset outranked `.ad-email-card`, so a grid card lost its border and
// background. Insert the grid and read what the card actually computes to.
const gridCard = await p.evaluate(async () => {
  const ed = window.auroraEditors.top;
  const before = ed.getHTML();
  ed.openModal('templates');
  const opened = Date.now();
  while (!document.querySelector('.aurora-tpl-tile') && Date.now() - opened < 8000) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const tiles = Array.from(document.querySelectorAll('.aurora-tpl-tile'));
  const tile = tiles.find((el) => el.getAttribute('aria-label') === 'Product grid') || tiles[6];
  if (tile) tile.click();
  const started = Date.now();
  while (!document.querySelector('.aurora-tpl-form .aurora-field') && Date.now() - started < 8000) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  document.querySelectorAll('.aurora-tpl-form input[data-placeholder]').forEach((input) => {
    if (!input.value) input.value = 'Sample';
  });
  const insert = document.querySelector('.aurora-dialog-foot .aurora-primary:not([hidden])');
  if (insert) insert.click();
  const inserted = Date.now();
  while (!ed.editable.querySelector('.ad-email-grid td.ad-email-card') && Date.now() - inserted < 8000) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const card = ed.editable.querySelector('.ad-email-grid td.ad-email-card');
  const out = card ? {
    border: getComputedStyle(card).borderTopWidth + ' ' + getComputedStyle(card).borderTopStyle,
    bg: getComputedStyle(card).backgroundColor,
    radius: getComputedStyle(card).borderTopLeftRadius,
  } : { missing: true };
  ed.setHTML(before);
  return out;
});
note('a product grid card keeps its border and background', gridCard.border === '1px solid' && gridCard.bg !== 'rgba(0, 0, 0, 0)', JSON.stringify(gridCard));

const content = await p.evaluate(async () => {
  const index = await (await fetch('/plugins/templates/content/index.json')).json();
  const grid = await (await fetch('/plugins/templates/content/product-grid.html')).text();
  const news = await (await fetch('/plugins/templates/content/newsletter.html')).text();
  const emails = await Promise.all(['product-email', 'product-grid', 'newsletter', 'announcement']
    .map(async (name) => (await fetch('/plugins/templates/content/' + name + '.html')).text()));
  return {
    count: index.length,
    thumbs: index.every((tpl) => tpl.thumb && tpl.file),
    products: (grid.match(/product_(one|two|three)_price/g) || []).length,
    columns: (news.match(/story_(one|two)_title/g) || []).length,
    wrapped: emails.every((html) => html.startsWith('<div class="ad-email">')),
    safeClasses: !/class="[^"]*aurora-/.test(emails.join('\n')),
    gridCards: (grid.match(/ad-email-card/g) || []).length,
  };
});
note('the index lists every template with a thumbnail', content.count === 8 && content.thumbs, JSON.stringify(content));
note('the product grid carries three product cards', content.products === 3, JSON.stringify(content));
note('the newsletter carries two side-by-side stories', content.columns === 2, JSON.stringify(content));
note('all four email layouts use a sanitizer-safe card wrapper', content.wrapped && content.safeClasses && content.gridCards === 3, JSON.stringify(content));
note('a repeated name gets one field, in first-appearance order', JSON.stringify(r.repeated) === '["a","b"]', JSON.stringify(r.repeated));
note('a template with no placeholders has no fields', r.none.length === 0);
note('spaces inside braces still match', JSON.stringify(r.spaced) === '["a"]', JSON.stringify(r.spaced));
note('fill escapes markup in a value', r.fill === '<p>&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;</p>', r.fill);
note('a placeholder with no value becomes empty', r.missing === '<p>[]</p>', r.missing);
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS templates regression' : 'FAIL templates regression');
await b.close(); process.exit(ok ? 0 : 1);
