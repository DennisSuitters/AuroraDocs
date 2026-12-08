import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
    headings: Array.from(document.querySelectorAll('.aurora-tpl-group')).map((h) => h.textContent),
  };
});
note('the picker offers the office templates, the email layouts and a receipt', picker.count === 9, JSON.stringify(picker));
note('the picker lays tiles out in a grid', picker.display === 'grid' && picker.columns > 1 && picker.xs > 1, JSON.stringify(picker));
note('the picker groups documents and email layouts',
  picker.headings.join('|') === 'Documents|Email layouts', JSON.stringify(picker.headings));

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
    searchHidden: document.querySelector('.aurora-tpl-search').hidden === true,
  } : { missing: true };
});
note('a template form shows one field per placeholder', form.fields === 16, JSON.stringify(form));
note('a template form stacks the label above its control', form.display === 'flex' && form.direction === 'column' && form.inputTop > form.labelTop, JSON.stringify(form));
note('a template form field fills the form width', form.fieldWidth > form.formWidth * 0.9, JSON.stringify(form));
note('template fields created after the dialog builder carry the field hook', form.hooked === true, JSON.stringify(form));
note('the picker search hides while the placeholder form is open', form.searchHidden === true, JSON.stringify(form));

// The picker separates documents from email layouts, says the template text is English, and draws
// the filled layout under the fields as they are typed.
const grouped = await p.evaluate(() => {
  const headings = Array.from(document.querySelectorAll('.aurora-tpl-group')).map((h) => h.textContent);
  const live = document.querySelector('.aurora-tpl-live');
  const input = document.querySelector('input[data-placeholder="headline"]');
  if (input) {
    input.value = 'Live headline';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  return { headings, live: !!live, liveText: live && /Live headline/.test(live.textContent || ''),
    noteHidden: document.querySelector('.aurora-tpl-note').hidden };
});
note('the template form previews the filled layout as it is typed',
  grouped.live === true && grouped.liveText === true, JSON.stringify(grouped));
note('the English-template note stays hidden on an English page',
  grouped.noteHidden === true, String(grouped.noteHidden));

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

const imagePreview = await p.evaluate(() => {
  const input = document.querySelector('input[data-placeholder="product_image"]');
  const preview = input.parentNode.querySelector('.aurora-tpl-preview');
  const clear = input.parentNode.querySelector('.aurora-tpl-clear');
  const shown = { hasPreview: !!preview, hasClear: !!clear, src: preview && preview.getAttribute('src'), hidden: preview && preview.hidden };
  if (clear) clear.click();
  const after = { value: input.value, hidden: preview && preview.hidden, focused: document.activeElement === input };
  return { shown, after };
});
note('a picked image shows a thumbnail and a clear button',
  imagePreview.shown.hasPreview && imagePreview.shown.hasClear && imagePreview.shown.src === '/vendor/uploads/card.png'
    && imagePreview.shown.hidden === false, JSON.stringify(imagePreview.shown));
note('clearing the image empties the field and hides the thumbnail',
  imagePreview.after.value === '' && imagePreview.after.hidden === true, JSON.stringify(imagePreview.after));

// A picked asset carries its own alt text and provider: the alt field is filled, and an external
// host warns because an email image should be an asset the author owns.
const pickedAsset = await p.evaluate(() => {
  const ed = window.auroraEditors.top;
  const input = document.querySelector('input[data-placeholder="product_image"]');
  const alt = document.querySelector('input[data-placeholder="product_image_alt"]');
  const original = ed.openFileManager;
  ed.openFileManager = function (opts) {
    opts.onPick('/vendor/uploads/stock.jpg', { provider: 'unsplash', alt: 'A jacket on a rail' });
  };
  input.parentNode.querySelector('button.aurora-secondary').click();
  ed.openFileManager = original;
  const out = { value: input.value, alt: alt && alt.value, status: ed.root.textContent || '' };
  // Restore the field for the insert checks below.
  input.value = '/vendor/uploads/card.png';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return out;
});
note('a picked asset fills the matching alt field', pickedAsset.value === '/vendor/uploads/stock.jpg' && pickedAsset.alt === 'A jacket on a rail', JSON.stringify(pickedAsset));
note('an asset hosted elsewhere warns in the status bar', /hosted elsewhere/.test(pickedAsset.status), JSON.stringify(pickedAsset.status));

// The email export: clients strip classes, so the filled layout must carry the card, media and CTA
// styles inline, put the shell and the button in tables for Outlook, and leave no class behind.
const exportDoc = await p.evaluate(async () => {
  const button = Array.from(document.querySelectorAll('.aurora-dialog-foot button'))
    .find((b) => b.textContent.trim() === 'Email HTML' && b.offsetParent !== null);
  const visible = !!button && button.hidden === false;
  if (button) button.click();
  const started = Date.now();
  while (!document.querySelector('.aurora-tpl-email') && Date.now() - started < 8000) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const area = document.querySelector('.aurora-tpl-email');
  const html = area ? area.value : '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  // The preview-text line sits before the shell, so the shell is the last body element.
  const shell = doc.body.lastElementChild;
  const tables = doc.querySelectorAll('table');
  const card = tables[1];
  const media = card && card.rows[0].cells[0];
  const cta = doc.querySelector('a');
  const img = doc.querySelector('img');
  const style = (el) => (el && el.getAttribute('style')) || '';
  const meta = document.querySelector('.aurora-tpl-email-meta');
  // The footer link is the last one in the layout; its text is a placeholder until it is filled.
  const links = doc.querySelectorAll('a');
  const footer = links[links.length - 1];
  return {
    visible,
    doctype: html.slice(0, 14).toLowerCase(),
    charset: /<meta charset="utf-8">/i.test(html),
    colourScheme: /name="color-scheme" content="light dark"/i.test(html),
    classes: doc.querySelectorAll('[class]').length,
    classList: Array.from(doc.querySelectorAll('[class]')).map((el) => el.getAttribute('class')),
    styles: doc.querySelectorAll('style').length,
    cssMedia: /@media \(max-width:600px\)/.test(html),
    cssDark: /prefers-color-scheme:dark/.test(html),
    mso: /mso-padding-alt/.test(html),
    imgWidth: img && img.getAttribute('width'),
    subjectValue: (document.querySelector('.aurora-tpl-email-subject') || {}).value,
    previewHidden: (document.querySelector('.aurora-tpl-email-preview') || {}).hidden,
    shellTag: shell && shell.tagName,
    shellAttrs: shell && [shell.getAttribute('role'), shell.getAttribute('width'), shell.getAttribute('align')].join('/'),
    shell: style(shell), shellCell: shell && style(shell.querySelector('td')),
    card: style(card), media: style(media),
    cta: style(cta), ctaCell: cta && cta.parentElement.tagName + ' ' + style(cta.parentElement),
    cardAttrs: card && [card.getAttribute('cellpadding'), card.getAttribute('cellspacing'), card.getAttribute('border')].join('/'),
    imgBorder: img && img.getAttribute('border'),
    src: img && img.getAttribute('src'),
    meta: meta && meta.textContent,
    optionFields: document.querySelectorAll('.aurora-tpl-email-options input').length,
    brands: document.querySelectorAll('.aurora-tpl-email-brand').length,
    imageToggle: document.querySelectorAll('.aurora-tpl-email-images').length,
    footerLink: footer && { parent: footer.parentElement.tagName, style: style(footer) },
    // The shell and every layout table are presentational; the body carries the class the Gmail
    // app's dark-mode marker selects.
    bodyClass: doc.body.getAttribute('class') || '',
    roles: Array.from(tables).map((el) => el.getAttribute('role')),
    ogsc: /\[data-ogsc\]/.test(html), gmailDark: /u \+ \.body/.test(html),
  };
});
note('an email layout offers the Email HTML export', exportDoc.visible === true, String(exportDoc.visible));
note('the export is a complete document', exportDoc.doctype === '<!doctype html' && exportDoc.charset === true
  && exportDoc.colourScheme === true,
  JSON.stringify({ doctype: exportDoc.doctype, charset: exportDoc.charset, scheme: exportDoc.colourScheme }));
note('the export keeps only the layout hooks and one style block',
  exportDoc.styles === 1
    && exportDoc.classList.every((list) => list.split(/\s+/).every((c) => c === 'body' || /^ad-(email|mail)/.test(c)))
    && exportDoc.classList.some((list) => list === 'ad-mail')
    && exportDoc.classList.some((list) => /ad-email-card/.test(list)),
  JSON.stringify({ classes: exportDoc.classList, styles: exportDoc.styles }));
note('layout tables are presentational and the shell is marked too',
  exportDoc.roles.length > 1 && exportDoc.roles.every((r) => r === 'presentation' || r === null)
    && exportDoc.roles.filter((r) => r === 'presentation').length >= 3,
  JSON.stringify(exportDoc.roles));
note('the dark rules reach the attribute and marker transports as well',
  exportDoc.ogsc === true && exportDoc.gmailDark === true && exportDoc.bodyClass === 'body',
  JSON.stringify({ ogsc: exportDoc.ogsc, gmail: exportDoc.gmailDark, body: exportDoc.bodyClass }));
note('the style block carries the narrow and the dark rules',
  exportDoc.cssMedia === true && exportDoc.cssDark === true,
  JSON.stringify({ media: exportDoc.cssMedia, dark: exportDoc.cssDark }));
note('the shell is a fixed-width table Outlook can size',
  exportDoc.shellTag === 'TABLE' && exportDoc.shellAttrs === 'presentation/640/center'
    && /max-width:640px/.test(exportDoc.shell) && /background-color:#ffffff/.test(exportDoc.shell)
    && /padding:24px/.test(exportDoc.shellCell),
  JSON.stringify({ tag: exportDoc.shellTag, attrs: exportDoc.shellAttrs, style: exportDoc.shell }));
note('the export inlines the card and media styles',
  /background-color:#f3f4f6/.test(exportDoc.card) && /border-radius:10px/.test(exportDoc.card)
    && /border-collapse:separate/.test(exportDoc.card)
    && /width:42%/.test(exportDoc.media) && /text-align:center/.test(exportDoc.media),
  JSON.stringify({ card: exportDoc.card, media: exportDoc.media }));
note('the call to action sits in a coloured table cell',
  /^TD /.test(exportDoc.ctaCell) && /background-color:#4f46e5/.test(exportDoc.ctaCell)
    && /border-radius:6px/.test(exportDoc.ctaCell) && exportDoc.mso === true
    && /background-color:#4f46e5/.test(exportDoc.cta) && /padding:9px 16px/.test(exportDoc.cta)
    && /text-decoration:none/.test(exportDoc.cta),
  JSON.stringify({ cell: exportDoc.ctaCell, link: exportDoc.cta, mso: exportDoc.mso }));
note('email tables and images carry the client attributes',
  exportDoc.cardAttrs === '0/0/0' && exportDoc.imgBorder === '0' && exportDoc.imgWidth === '220',
  JSON.stringify({ attrs: exportDoc.cardAttrs, img: exportDoc.imgBorder, width: exportDoc.imgWidth }));
note('the filled values reach the export',
  /^https?:/.test(exportDoc.src) && /\/vendor\/uploads\/card\.png$/.test(exportDoc.src), String(exportDoc.src));
note('an empty field is exported as a merge tag and reported',
  /\{\{\s*cta_label\s*\}\}|\{\{\s*headline\s*\}\}/.test(exportDoc.meta) === false
    && /merge tags/.test(exportDoc.meta || '') && /\d+\.\d KB/.test(exportDoc.meta || ''),
  JSON.stringify(exportDoc.meta));
note('the footer link keeps its plain text style',
  exportDoc.footerLink && exportDoc.footerLink.parent === 'P'
    && /text-decoration:underline/.test(exportDoc.footerLink.style)
    && /background-color:transparent/.test(exportDoc.footerLink.style)
    && /display:inline/.test(exportDoc.footerLink.style),
  JSON.stringify(exportDoc.footerLink));
note('the export dialog offers subject, preview text, palette, brand and image loading',
  exportDoc.optionFields === 5 && exportDoc.subjectValue === 'New in store'
    && exportDoc.previewHidden === true && exportDoc.brands === 1 && exportDoc.imageToggle === 1,
  JSON.stringify({ options: exportDoc.optionFields, brand: exportDoc.brands,
    images: exportDoc.imageToggle, preview: exportDoc.previewHidden }));

// The export options rebuild the document: a dark palette, a subject and a preview-text line
// before the shell, padded so the first body line cannot follow it in the inbox list.
const exportOptions = await p.evaluate(async () => {
  const field = (cls) => document.querySelector('.' + cls);
  const subject = field('aurora-tpl-email-subject');
  const preheader = field('aurora-tpl-email-preheader');
  const dark = field('aurora-tpl-email-dark');
  const area = field('aurora-tpl-email');
  const read = () => new DOMParser().parseFromString(area.value, 'text/html');
  subject.value = 'Autumn picks';
  subject.dispatchEvent(new Event('input', { bubbles: true }));
  preheader.value = 'New jackets, in store now';
  preheader.dispatchEvent(new Event('input', { bubbles: true }));
  dark.checked = true;
  dark.dispatchEvent(new Event('change', { bubbles: true }));
  const darkDoc = read();
  const shell = darkDoc.body.lastElementChild;
  const preheaderLine = shell && shell.previousElementSibling;
  const out = {
    title: darkDoc.querySelector('title').textContent,
    preheader: !!preheaderLine && /New jackets, in store now/.test(preheaderLine.textContent || ''),
    filler: !!preheaderLine && /\u200b/.test(preheaderLine.textContent || ''),
    darkShell: /background-color:#1b1e24/.test((shell && shell.getAttribute('style')) || ''),
    darkText: /color:#e6e8ec/.test((shell && shell.querySelector('td').getAttribute('style')) || ''),
    darkBody: /background-color:#14171c/.test(darkDoc.body.getAttribute('style') || ''),
    darkStrong: /#a5b4fc/.test((darkDoc.querySelector('strong') || {}).getAttribute
      ? darkDoc.querySelector('strong').getAttribute('style') : ''),
    darkBlock: /prefers-color-scheme:dark/.test(area.value),
  };
  // Reset the dialog so the checks that follow see the light document again.
  dark.checked = false; dark.dispatchEvent(new Event('change', { bubbles: true }));
  subject.value = ''; subject.dispatchEvent(new Event('input', { bubbles: true }));
  preheader.value = ''; preheader.dispatchEvent(new Event('input', { bubbles: true }));
  return Object.assign(out, {
    media: /@media \(max-width:600px\)/.test(area.value),
    darkRule: /prefers-color-scheme:dark/.test(area.value),
  });
});
note('the export takes its own subject and preview text', exportOptions.title === 'Autumn picks',
  JSON.stringify({ title: exportOptions.title, preheader: exportOptions.preheader }));
note('the preview text is padded so body text cannot follow it', exportOptions.filler === true, String(exportOptions.filler));
note('the dark palette reaches the shell, the type and the body',
  exportOptions.darkShell === true && exportOptions.darkText === true && exportOptions.darkBody === true
    && exportOptions.darkStrong === true,
  JSON.stringify({ shell: exportOptions.darkShell, text: exportOptions.darkText, body: exportOptions.darkBody }));
note('the light export keeps the narrow rules and wins back from a dark client',
  exportOptions.media === true && exportOptions.darkRule === true && exportOptions.darkBlock === false,
  JSON.stringify({ media: exportOptions.media, darkRule: exportOptions.darkRule, inDarkDoc: exportOptions.darkBlock }));

// The brand colour moves the accent and the call to action, and the text on the button follows so a
// pale brand does not ship white on white.
const brand = await p.evaluate(async () => {
  const input = document.querySelector('.aurora-tpl-email-brand');
  const area = document.querySelector('.aurora-tpl-email');
  input.value = '#ffe600';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  const doc = new DOMParser().parseFromString(area.value, 'text/html');
  const cta = doc.querySelector('a');
  const cell = cta && cta.parentElement;
  const out = { cell: cell && cell.getAttribute('style'), link: cta && cta.getAttribute('style') };
  input.value = '#4f46e5';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return out;
});
note('a brand colour repaints the button and keeps its label readable',
  /background-color:#ffe600/.test(brand.cell || '') && /color:#111111/.test(brand.link || ''),
  JSON.stringify(brand));

// Download, the .eml and the merge-tag list hand the same document out in the shapes a sender
// needs: a file, something a mail client opens, and the names to type into the sending tool.
const delivery = await p.evaluate(async () => {
  const original = { create: URL.createObjectURL, click: HTMLAnchorElement.prototype.click,
    write: navigator.clipboard.writeText };
  const made = [], names = [], clips = [];
  URL.createObjectURL = (blob) => { made.push(blob); return 'blob:templates-email'; };
  URL.revokeObjectURL = () => {};
  HTMLAnchorElement.prototype.click = function () { names.push(this.getAttribute('download')); };
  navigator.clipboard.writeText = (text) => { clips.push(text); return Promise.resolve(); };
  const click = (label) => {
    const b = Array.from(document.querySelectorAll('.aurora-tpl-email-actions button'))
      .find((x) => x.textContent.trim() === label && x.offsetParent !== null);
    if (b) b.click();
    return !!b;
  };
  const downloaded = click('Download');
  const mailed = click('Download .eml');
  const tagList = click('Merge tags');
  const tagFile = click('Merge tags (CSV)');
  await new Promise((resolve) => setTimeout(resolve, 80));
  const texts = await Promise.all(made.map((blob) => blob.text()));
  URL.createObjectURL = original.create;
  HTMLAnchorElement.prototype.click = original.click;
  navigator.clipboard.writeText = original.write;
  return { downloaded, mailed, tagList, tagFile, names, blobCount: made.length,
    types: made.map((blob) => blob.type), header: (texts[1] || '').slice(0, 160),
    eml: texts[1] || '', csv: texts[2] || '', tags: clips[0] || '' };
});
note('the export downloads as an .html file', delivery.downloaded === true
  && delivery.names.indexOf('product-email.html') !== -1 && delivery.blobCount >= 1
  && /text\/html/.test(delivery.types[0] || ''),
  JSON.stringify({ names: delivery.names, types: delivery.types }));
note('the export also downloads an .eml a mail client can open', delivery.mailed === true
  && delivery.names.indexOf('product-email.eml') !== -1
  && /message\/rfc822/.test(delivery.types[1] || '')
  && /^Subject: /m.test(delivery.header) && /MIME-Version: 1\.0/.test(delivery.header),
  JSON.stringify({ names: delivery.names, header: delivery.header }));
note('the .eml is a multipart message with the plain-text part beside the HTML',
  /Content-Type: multipart\/alternative; boundary="aurora-[^"\s]+"/.test(delivery.eml)
    && /Content-Type: text\/plain; charset=utf-8/.test(delivery.eml)
    && /Content-Type: text\/html; charset=utf-8/.test(delivery.eml)
    && /--aurora-[^\s]+--\r\n$/.test(delivery.eml),
  JSON.stringify(delivery.eml.slice(0, 220)));
note('the merge tags also download as a CSV file', delivery.tagFile === true
  && /text\/csv/.test(delivery.types[2] || '') && delivery.names.indexOf('product-email.csv') !== -1
  && /^headline,"Live headline"$/m.test(delivery.csv),
  JSON.stringify({ types: delivery.types, names: delivery.names }));
note('the merge-tag list is CSV with the typed values', delivery.tagList === true
  && /^headline,"Live headline"$/m.test(delivery.tags)
  && /^cta_url,"\{\{cta_url\}\}"$/m.test(delivery.tags)
  && delivery.tags.split('\n').length === 16,
  JSON.stringify(delivery.tags.split('\n').slice(0, 4).join(' | ')));

// The preview renders inside the dialog at a phone and a desktop width, so the narrow rules can be
// seen without a mail client.
const previewPane = await p.evaluate(async () => {
  const btn = Array.from(document.querySelectorAll('.aurora-dialog-foot button'))
    .find((b) => b.textContent.trim() === 'Preview' && b.offsetParent !== null);
  if (btn) btn.click();
  await new Promise((resolve) => setTimeout(resolve, 150));
  const pane = document.querySelector('.aurora-tpl-email-preview');
  const frame = pane.querySelector('iframe');
  const phone = pane.querySelectorAll('.aurora-tpl-email-width')[0];
  const wide = { hidden: pane.hidden, width: frame.style.width, src: frame.getAttribute('srcdoc') };
  phone.click();
  const csp = /Content-Security-Policy/.test(wide.src || '') && /img-src data:/.test(wide.src || '');
  // The image toggle re-renders the frame: a message must not tell the sender it was opened.
  const images = pane.parentNode.querySelector('.aurora-tpl-email-images');
  images.checked = true;
  images.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 60));
  const after = frame.getAttribute('srcdoc') || '';
  images.checked = false;
  images.dispatchEvent(new Event('change', { bubbles: true }));
  const out = { hidden: wide.hidden, desktop: wide.width, hasDoc: /<!doctype/i.test(wide.src || ''),
    phone: frame.style.width, pressed: phone.getAttribute('aria-pressed'),
    csp: csp, loaded: !/Content-Security-Policy/.test(after) };
  if (btn) btn.click();
  return out;
});
note('the preview renders in the dialog at a phone and a desktop width',
  previewPane.hidden === false && previewPane.desktop === '640px' && previewPane.phone === '320px'
    && previewPane.hasDoc === true && previewPane.pressed === 'true', JSON.stringify(previewPane));
note('the preview blocks remote images until they are asked for',
  previewPane.csp === true && previewPane.loaded === true, JSON.stringify(previewPane));

// The plain-text part keeps the words and spells out where each link goes.
const plain = await p.evaluate(async () => {
  const plugin = window.auroraEditors.top.getPlugin('templates');
  const raw = await (await fetch('/plugins/templates/content/announcement.html')).text();
  const filled = plugin.fill(raw, { announcement_title: 'Launch', announcement_text: 'Doors open.',
    event_date: '14 November 2026', event_location: 'Berlin', cta_label: 'Register',
    cta_url: 'https://example.test/register', signature: 'The team',
    footer_note: 'You signed up.', unsubscribe: 'Unsubscribe', unsubscribe_url: 'https://example.test/u' });
  const text = plugin.emailText(plugin.emailHTML(filled, 'Announcement'));
  return { hasTitle: /Launch/.test(text), hasLink: /Register <https:\/\/example\.test\/register>/.test(text),
    hasFooter: /Unsubscribe <https:\/\/example\.test\/u>/.test(text), startsWithDoctype: /^<!doctype/.test(text) };
});
note('the plain-text part keeps the words and the link targets',
  plain.hasTitle && plain.hasLink && plain.hasFooter && plain.startsWithDoctype === false,
  JSON.stringify(plain));

// A receipt is read as text first, so its rows have to read as a label and a value rather than as
// two cells joined by a space.
const receiptText = await p.evaluate(async () => {
  const plugin = window.auroraEditors.top.getPlugin('templates');
  const raw = await (await fetch('/plugins/templates/content/receipt.html')).text();
  const filled = plugin.fill(raw, { receipt_title: 'Receipt', order_number: 'A-1041',
    date: '1 December 2026', payment_method: 'Card', item_one: 'Jacket', item_one_price: '120.00',
    item_two: 'Tee', item_two_price: '25.00', subtotal: '145.00', tax: '27.55', total: '172.55',
    currency: 'EUR', signature: 'Aurora', cta_label: 'Track order',
    cta_url: 'https://example.test/order', pdf_label: 'Download PDF', pdf_url: 'https://example.test/o.pdf',
    footer_note: 'Thanks.', browser: 'View in browser', browser_url: 'https://example.test/b',
    address: 'Aurora, 1 Main Street', unsubscribe: 'Unsubscribe', unsubscribe_url: 'https://example.test/u' });
  const text = plugin.emailText(plugin.emailHTML(filled, 'Receipt'));
  return { order: /Order: A-1041/.test(text), price: /Jacket: 120\.00/.test(text),
    total: /Total: 172\.55 EUR/.test(text) };
});
note('the receipt plain text writes each row as a label and a value',
  receiptText.order && receiptText.price && receiptText.total, JSON.stringify(receiptText));

// The merge-tag handoff: the names and the values typed, as CSV rows for the sending tool.
const tagCsv = await p.evaluate(() => window.auroraEditors.top.getPlugin('templates')
  .emailTags('<p>{{a}} {{b}}</p>', { a: 'One "quoted"', b: '' }));
note('the merge-tag helper writes CSV rows with quoted values',
  tagCsv === 'a,"One ""quoted"""\nb,"{{b}}"', JSON.stringify(tagCsv));

// The writer's own formatting and a link inside a sentence are the two things the first version of
// the export dropped: the palette replaced the inline style, and every anchor became a button.
const fidelity = await p.evaluate(() => {
  const plugin = window.auroraEditors.top.getPlugin('templates');
  const html = '<div class="ad-email"><p style="text-align:center">Centred line</p>'
    + '<p>Read the <a href="https://example.test/faq">FAQ</a> before you go.</p>'
    + '<p><a href="https://example.test/go">Just this</a></p></div>';
  const doc = new DOMParser().parseFromString(plugin.emailHTML(html, 'Fidelity'), 'text/html');
  const ps = Array.from(doc.querySelectorAll('p'));
  return {
    centred: /text-align:center/.test(ps[0].getAttribute('style') || ''),
    sentence: ps[1].textContent.trim(),
    sentenceLink: !!ps[1].querySelector('a'),
    tablesInP: doc.querySelectorAll('p table').length,
    linkStyle: ps[1].querySelector('a') && ps[1].querySelector('a').getAttribute('style'),
    buttonCells: doc.querySelectorAll('td > a').length,
    shellClass: doc.body.querySelector('td').className,
  };
});
note('the export keeps the alignment the writer set', fidelity.centred === true, JSON.stringify(fidelity));
note('a link in a sentence stays a link and its paragraph stays whole',
  /^Read the FAQ before you go\.$/.test(fidelity.sentence) && fidelity.sentenceLink === true
    && fidelity.tablesInP === 0 && /text-decoration:underline/.test(fidelity.linkStyle || ''),
  JSON.stringify({ text: fidelity.sentence, tables: fidelity.tablesInP, style: fidelity.linkStyle }));
note('only a paragraph that is just the link becomes a button',
  fidelity.buttonCells === 1 && fidelity.shellClass === 'ad-mail',
  JSON.stringify({ cells: fidelity.buttonCells, shell: fidelity.shellClass }));


const closed = await p.evaluate(async () => {
  const close = Array.from(document.querySelectorAll('.aurora-dialog-foot button'))
    .find((b) => b.textContent.trim() === 'Close' && b.offsetParent !== null);
  if (close) close.click();
  const started = Date.now();
  while (document.querySelector('.aurora-tpl-email') && Date.now() - started < 5000) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const form = document.querySelector('.aurora-tpl-form');
  return { closed: !document.querySelector('.aurora-tpl-email'), form: !!form && form.hidden === false };
});
note('closing the export leaves the template form open',
  closed.closed === true && closed.form === true, JSON.stringify(closed));

// The other layouts get the same treatment; these are read from the plugin API rather than through
// the dialog. The shell is the first table, so a layout table is the second one.
const otherLayouts = await p.evaluate(async () => {
  const plugin = window.auroraEditors.top.getPlugin('templates');
  const read = async (name) => (await (await fetch('/plugins/templates/content/' + name + '.html')).text());
  const asDoc = async (name, title) => new DOMParser().parseFromString(plugin.emailHTML(await read(name), title), 'text/html');
  const grid = await asDoc('product-grid', 'Product grid');
  const news = await asDoc('newsletter', 'Newsletter');
  const ann = await asDoc('announcement', 'Announcement');
  const receipt = await asDoc('receipt', 'Receipt');
  const style = (el) => (el && el.getAttribute('style')) || '';
  const tables = (doc) => doc.querySelectorAll('table');
  const gridTable = tables(grid)[1], newsTable = tables(news)[1], annTable = tables(ann)[1];
  const receiptTable = tables(receipt)[1];
  return {
    gridTable: style(gridTable),
    gridCell: style(gridTable.rows[0].cells[0]),
    gridImg: style(gridTable.querySelector('img')),
    gridImgWidth: gridTable.querySelector('img') && gridTable.querySelector('img').getAttribute('width'),
    column: style(newsTable.rows[0].cells[0]), columnLast: style(newsTable.rows[0].cells[1]),
    th: style(annTable.querySelector('th')),
    firstTd: style(annTable.rows[0].cells[1]),
    lastTd: style(annTable.rows[annTable.rows.length - 1].cells[1]),
    footer: style(ann.querySelector('p:last-of-type')),
    receiptTables: tables(receipt).length,
    receiptTh: style(receiptTable && receiptTable.querySelector('th')),
    receiptStrong: style(receipt.querySelector('strong')),
    classOffenders: [grid, news, ann, receipt].reduce((n, doc) => n + Array.from(doc.querySelectorAll('[class]'))
      .filter((el) => Array.from(el.classList).some((c) => c !== 'body' && !/^ad-(email|mail)/.test(c))).length, 0),
    detailsRole: (ann.querySelector('table.ad-email-details') || {}).getAttribute
      ? ann.querySelector('table.ad-email-details').getAttribute('role') : 'missing',
    detailsTh: !!ann.querySelector('table.ad-email-details th'),
  };
});
note('the product grid inlines its three-column cards and images',
  /width:33.33%/.test(otherLayouts.gridCell) && /padding:12px/.test(otherLayouts.gridCell)
    && /border-spacing:12px/.test(otherLayouts.gridTable) && /background-color:#f3f4f6/.test(otherLayouts.gridCell)
    && /max-width:240px/.test(otherLayouts.gridImg) && otherLayouts.gridImgWidth === '180',
  JSON.stringify({ cell: otherLayouts.gridCell, img: otherLayouts.gridImg, width: otherLayouts.gridImgWidth }));
note('the newsletter columns inline their widths and divider',
  /width:50%/.test(otherLayouts.column) && /width:50%/.test(otherLayouts.columnLast)
    && /padding:0 0 0 16px/.test(otherLayouts.columnLast) && /border-left:1px solid #cbd5e1/.test(otherLayouts.columnLast),
  JSON.stringify({ first: otherLayouts.column, second: otherLayouts.columnLast }));
note('the event details inline their headers and last-row rule',
  /width:30%/.test(otherLayouts.th) && /color:#5f6673/.test(otherLayouts.th)
    && /border-bottom:1px solid #cbd5e1/.test(otherLayouts.firstTd) && /border-bottom:0/.test(otherLayouts.lastTd),
  JSON.stringify({ th: otherLayouts.th, first: otherLayouts.firstTd, last: otherLayouts.lastTd }));
note('the exported footer keeps its rule and its plain link',
  /border-top:1px solid #cbd5e1/.test(otherLayouts.footer) && /color:#5f6673/.test(otherLayouts.footer)
    && /font-size:13px/.test(otherLayouts.footer),
  otherLayouts.footer);
note('the receipt layout exports its order, item and total tables and both buttons',
  otherLayouts.receiptTables === 5 && /width:30%/.test(otherLayouts.receiptTh)
    && /color:#4f46e5/.test(otherLayouts.receiptStrong),
  JSON.stringify({ tables: otherLayouts.receiptTables, th: otherLayouts.receiptTh, total: otherLayouts.receiptStrong }));
note('every layout keeps only its own classes in the export',
  otherLayouts.classOffenders === 0, String(otherLayouts.classOffenders));
note('the details table keeps its header semantics while the layout is presentational',
  otherLayouts.detailsRole === null && otherLayouts.detailsTh === true,
  JSON.stringify({ role: otherLayouts.detailsRole, th: otherLayouts.detailsTh }));

// Every layout, in both palettes, gets a recorded hash: a change to the grid or the receipt shows
// up as a diff even though only the announcement keeps a full document snapshot.
const matrixFile = new URL('./fixtures/templates-email-hashes.json', import.meta.url);
const matrix = await p.evaluate(async () => {
  const plugin = window.auroraEditors.top.getPlugin('templates');
  const out = {};
  const sha = async (text) => {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  };
  for (const name of ['product-email', 'product-grid', 'newsletter', 'announcement', 'receipt']) {
    const raw = await (await fetch('/plugins/templates/content/' + name + '.html')).text();
    out[name] = { light: await sha(plugin.emailHTML(raw, name)),
      dark: await sha(plugin.emailHTML(raw, name, { dark: true })) };
  }
  return out;
});
let recordedMatrix = existsSync(matrixFile) ? JSON.parse(readFileSync(matrixFile, 'utf8')) : null;
if (process.env.AD_WRITE_SNAPSHOT) {
  mkdirSync(new URL('./fixtures/', import.meta.url), { recursive: true });
  writeFileSync(matrixFile, JSON.stringify(matrix, null, 1) + '\n');
  recordedMatrix = matrix;
}
note('every email layout exports the same document as the last recorded run',
  recordedMatrix !== null && JSON.stringify(recordedMatrix) === JSON.stringify(matrix),
  recordedMatrix === null ? 'no hashes yet: AD_WRITE_SNAPSHOT=1 node test/templates-regress.mjs'
    : (JSON.stringify(recordedMatrix) === JSON.stringify(matrix) ? '' : 'export changed'));

// The inline styles duplicate declarations from the stylesheet, so keep the two in step: every
// class the email layouts use must have a rule there and an entry in the export.
const drift = await p.evaluate(async () => {
  const plugin = window.auroraEditors.top.getPlugin('templates');
  const used = {};
  for (const name of ['product-email', 'product-grid', 'newsletter', 'announcement', 'receipt']) {
    const html = await (await fetch('/plugins/templates/content/' + name + '.html')).text();
    html.replace(/class="([^"]+)"/g, (all, list) => {
      list.split(/\s+/).forEach((c) => { if (c.indexOf('ad-') === 0) used[c] = true; });
      return all;
    });
  }
  const css = await (await fetch('/css/auroradocs.css')).text();
  const names = Object.keys(used);
  return {
    names,
    noCss: names.filter((c) => !new RegExp('\\.' + c + '\\b').test(css)),
    noExport: names.filter((c) => plugin.emailClasses.indexOf(c) === -1),
  };
});
note('every email class has a stylesheet rule and an inline export style',
  drift.names.length === 7 && drift.noCss.length === 0 && drift.noExport.length === 0, JSON.stringify(drift));

// Class coverage alone would not notice a changed value: retune the shell padding and every class
// is still covered while the export keeps inlining the old number. So compare each palette entry
// with what the stylesheet computes for the element it dresses, in the render scope, and check
// that nothing the stylesheet paints is left out of the export.
const valueDrift = await p.evaluate(async () => {
  const plugin = window.auroraEditors.top.getPlugin('templates');
  const styles = plugin.emailStyles('light');
  const SIDES = ['top', 'right', 'bottom', 'left'];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const FAMILY = /^(color|background|background-color|border|border-(top|right|bottom|left|radius)|border-(top|right|bottom|left)-(width|style|color)|padding|padding-(top|right|bottom|left))$/;
  const probe = document.createElement('span');
  probe.style.cssText = 'position:fixed;left:-9999px;top:0';
  document.body.appendChild(probe);
  const colour = (value) => {
    probe.style.color = '';
    probe.style.color = value;
    return probe.style.color === '' ? null : getComputedStyle(probe).color;
  };
  const sameColour = (a, b) => colour(a) !== null && colour(a) === colour(b);
  const px = (value) => {
    const n = parseFloat(value);
    return isNaN(n) ? null : n;
  };
  const samePx = (a, b) => (a === null || b === null ? a === b : Math.abs(a - b) < 0.5);
  const box = (list) => (list.length === 1 ? [list[0], list[0], list[0], list[0]]
    : list.length === 2 ? [list[0], list[1], list[0], list[1]]
    : list.length === 3 ? [list[0], list[1], list[2], list[1]] : list.slice(0, 4));
  const borderParts = (value) => {
    const out = { width: null, style: null, color: null };
    value.split(/\s+/).forEach((token) => {
      if (/^(0|thin|medium|thick|[-\d.]+[a-z%]*)$/.test(token)) out.width = token;
      else if (/^(none|hidden|solid|dashed|dotted|double|groove|ridge|inset|outset)$/.test(token)) out.style = token;
      else out.color = token;
    });
    return out;
  };
  const emptyBorder = { width: null, style: null, color: null };
  // A declaration map expanded into the padding box, the four border sides and the four radii, so a
  // shorthand and a longhand that follows it end up where CSS puts them.
  const expand = (decls) => {
    const out = { padding: [null, null, null, null], radius: [null, null, null, null],
      border: SIDES.map(() => Object.assign({}, emptyBorder)), background: null, color: null };
    Object.keys(decls).forEach((prop) => {
      const value = String(decls[prop]);
      if (!FAMILY.test(prop)) return;
      const side = (rest) => SIDES.indexOf(/^border-(top|right|bottom|left)/.exec(rest)[1]);
      if (prop === 'padding') box(value.split(/\s+/)).forEach((v, i) => { out.padding[i] = v; });
      else if (/^padding-(top|right|bottom|left)$/.test(prop)) out.padding[SIDES.indexOf(prop.slice(8))] = value;
      else if (prop === 'border') out.border = SIDES.map(() => borderParts(value));
      else if (/^border-(top|right|bottom|left)$/.test(prop)) out.border[side(prop)] = borderParts(value);
      else if (/^border-(top|right|bottom|left)-(width|style|color)$/.test(prop)) {
        out.border[side(prop)][prop.slice(prop.lastIndexOf('-') + 1)] = value;
      }
      else if (prop === 'border-radius') box(value.split(/\s+/)).forEach((v, i) => { out.radius[i] = v; });
      else if (prop === 'background' || prop === 'background-color') out.background = value;
      else if (prop === 'color') out.color = value;
    });
    return out;
  };
  const borderSide = (want, cs, side) => {
    const named = { thin: 1, medium: 3, thick: 5 }[want.width];
    const width = named !== undefined ? named : px(want.width);
    const computed = px(cs['border' + side + 'Width']);
    // A zero-width border shows no style or colour, so only the widths have to agree there.
    if (!(width > 0) && !(computed > 0)) return true;
    if (!samePx(width, computed)) return 'width ' + want.width + ' vs ' + cs['border' + side + 'Width'];
    if (want.style && want.style !== 'none' && cs['border' + side + 'Style'] !== want.style) {
      return 'style ' + want.style + ' vs ' + cs['border' + side + 'Style'];
    }
    if (want.color && !sameColour(want.color, cs['border' + side + 'Color'])) {
      return 'colour ' + want.color + ' vs ' + cs['border' + side + 'Color'];
    }
    return true;
  };
  const mismatches = [], uncovered = [];
  let pairs = 0;

  const host = document.createElement('div');
  host.className = 'aurora-render';
  host.style.cssText = 'position:fixed;left:-9999px;top:0;width:720px;background:#fff';
  document.body.appendChild(host);
  const cache = {};
  const load = async (name) => {
    if (!cache[name]) cache[name] = await (await fetch('/plugins/templates/content/' + name + '.html')).text();
    return cache[name];
  };
  // Each row names the exported part, a template that contains it, the element that the stylesheet
  // dresses with the same declarations, and the palette entries that make it up.
  const ROLES = [
    ['shell', 'announcement', '.ad-email', ['font', 'shell']],
    ['cardCell', 'product-email', '.ad-email-card td:not(.ad-email-media)', ['font', 'cell', 'cardCell']],
    ['card', 'product-email', '.ad-email-card', ['card']],
    ['media', 'product-email', '.ad-email-media', ['font', 'cell', 'media']],
    ['mediaImg', 'product-email', '.ad-email-media img', ['img', 'mediaImg']],
    ['gridCard', 'product-grid', '.ad-email-grid td.ad-email-card', ['font', 'cell', 'card', 'gridCard']],
    ['gridImg', 'product-grid', '.ad-email-grid img', ['img', 'gridImg']],
    ['gridH3', 'product-grid', '.ad-email-grid h3', ['gridH3']],
    ['column', 'newsletter', '.ad-email-columns td', ['font', 'cell', 'column']],
    ['columnLast', 'newsletter', '.ad-email-columns td + td', ['font', 'cell', 'column', 'columnLast']],
    ['detailsTh', 'announcement', '.ad-email-details th', ['font', 'cell', 'detailsTh']],
    ['detailsTd', 'announcement', '.ad-email-details td', ['font', 'cell', 'detailsTd']],
    ['cta', 'announcement', '.ad-email p:not(.ad-email-footer) > a', ['cta']],
    ['strong', 'product-email', '.ad-email strong', ['strong']],
    ['rule', 'newsletter', '.ad-email hr', ['rule']],
    ['footer', 'announcement', '.ad-email-footer', ['footer']],
    ['footerLink', 'announcement', '.ad-email-footer a', ['footerLink']],
  ];
  for (const role of ROLES) {
    const label = role[0];
    host.innerHTML = await load(role[1]);
    const el = host.querySelector(role[2]);
    if (!el) { mismatches.push(label + ': no element matches ' + role[2]); continue; }
    const decls = {};
    role[3].forEach((key) => Object.assign(decls, styles[key]));
    const want = expand(decls);
    const cs = getComputedStyle(el);
    if (want.padding.some((v) => v !== null)) {
      want.padding.forEach((v, s) => {
        if (v === null) return;
        pairs++;
        const computed = cs['padding' + cap(SIDES[s])];
        if (!samePx(px(v), px(computed))) mismatches.push(label + ' padding-' + SIDES[s] + ' ' + v + ' vs ' + computed);
      });
    }
    const bordered = want.border.some((b) => b.width !== null || b.style !== null || b.color !== null);
    if (bordered) {
      want.border.forEach((b, s) => {
        if (b.width === null && b.style === null && b.color === null) return;
        pairs++;
        const bad = borderSide(b, cs, cap(SIDES[s]));
        if (bad !== true) mismatches.push(label + ' border-' + SIDES[s] + ' ' + bad);
      });
    }
    if (want.radius.some((v) => v !== null)) {
      const corners = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'];
      want.radius.forEach((v, s) => {
        if (v === null) return;
        pairs++;
        const computed = cs['border' + corners[s] + 'Radius'];
        if (!samePx(px(v), px(computed))) mismatches.push(label + ' radius ' + corners[s] + ' ' + v + ' vs ' + computed);
      });
    }
    if (want.background) {
      pairs++;
      if (!sameColour(want.background, cs.backgroundColor)) {
        mismatches.push(label + ' background ' + want.background + ' vs ' + cs.backgroundColor);
      }
    }
    if (want.color) {
      pairs++;
      if (!sameColour(want.color, cs.color)) mismatches.push(label + ' colour ' + want.color + ' vs ' + cs.color);
    }
    // The other direction: a rule the palette never learned about. A transparent background and a
    // zero border, padding or radius are what the export leaves unset, so only a real paint counts.
    const painted = (side, prop) => px(cs['border' + cap(side) + prop]) > 0;
    if (!want.padding.some((v) => v !== null) && SIDES.some((s) => px(cs['padding' + cap(s)]) > 0)) {
      uncovered.push(label + ' padding ' + cs.padding);
    }
    if (!bordered && SIDES.some((s) => painted(s, 'Width'))) uncovered.push(label + ' border ' + cs.borderTopWidth);
    if (!want.radius.some((v) => v !== null) && px(cs.borderTopLeftRadius) > 0) {
      uncovered.push(label + ' radius ' + cs.borderTopLeftRadius);
    }
    if (!want.background && !/^rgba?\(0, 0, 0, 0\)$/.test(cs.backgroundColor)) {
      uncovered.push(label + ' background ' + cs.backgroundColor);
    }
  }
  document.body.removeChild(host);
  document.body.removeChild(probe);
  return { pairs, mismatches, uncovered };
});
note('the email export inlines the values the stylesheet computes',
  valueDrift.mismatches.length === 0 && valueDrift.pairs > 100,
  JSON.stringify(valueDrift.mismatches.slice(0, 6)));
note('the stylesheet paints nothing the email export leaves out',
  valueDrift.uncovered.length === 0, JSON.stringify(valueDrift.uncovered.slice(0, 6)));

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

// The dark theme needs its own emphasis colour: the light accent (#4f46e5) is 1.85:1 on the dark
// card. This reads what a dark editor actually computes instead of trusting the rule's presence.
const darkPrice = await p.evaluate(async () => {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-9999px;top:0;width:720px';
  document.body.appendChild(host);
  const ed = await AuroraDocs.create(host, { plugins: [], theme: 'dark' });
  ed.setHTML(await (await fetch('/plugins/templates/content/product-grid.html')).text());
  const strong = ed.editable.querySelector('.ad-email-card strong');
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    const v = m[1].split(',').map(Number);
    return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 };
  };
  // Walk up to the first painted background: that is what the price is read against.
  const elementBg = (el) => {
    let node = el;
    while (node && node.nodeType === 1) {
      const c = parse(getComputedStyle(node).backgroundColor);
      if (c.a > 0.01) return c;
      node = node.parentElement;
    }
    return { r: 255, g: 255, b: 255 };
  };
  const luminance = (c) => {
    const lin = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
    return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  };
  const out = strong ? (() => {
    const fg = parse(getComputedStyle(strong).color);
    const bg = elementBg(strong);
    const a = luminance(fg), b = luminance(bg);
    return {
      theme: ed.root.className,
      fg: [fg.r, fg.g, fg.b], bg: [bg.r, bg.g, bg.b],
      ratio: Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100
    };
  })() : { missing: true };
  try { ed.destroy(); } catch (e) {}
  host.remove();
  return out;
});
note('a dark-theme email price keeps 4.5:1 contrast on its card',
  typeof darkPrice.ratio === 'number' && darkPrice.ratio >= 4.5
    && /aurora-theme-dark/.test(darkPrice.theme || '')
    && darkPrice.bg.reduce((sum, v) => sum + v, 0) < 300,
  JSON.stringify(darkPrice));

// The high-contrast theme uses the editor accent too; its emphasis text must stay readable.
const hcPrice = await p.evaluate(async () => {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-9999px;top:0;width:720px';
  document.body.appendChild(host);
  const ed = await AuroraDocs.create(host, { plugins: [], theme: 'hc' });
  ed.setHTML(await (await fetch('/plugins/templates/content/product-email.html')).text());
  const strong = ed.editable.querySelector('.ad-email-card strong');
  const color = strong && getComputedStyle(strong).color;
  try { ed.destroy(); } catch (e) {}
  host.remove();
  return { color };
});
note('high-contrast emphasis text stays black on white', hcPrice.color === 'rgb(0, 0, 0)', JSON.stringify(hcPrice));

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
    roles: emails.every((html) => Array.from(new DOMParser().parseFromString(html, 'text/html').querySelectorAll('table'))
      .every((table) => (table.classList.contains('ad-email-details')
        ? Array.from(table.querySelectorAll('th')).every((th) => th.getAttribute('scope') === 'row')
        : table.getAttribute('role') === 'presentation'))),
  };
});
note('the index lists every template with a thumbnail', content.count === 9 && content.thumbs, JSON.stringify(content));
note('the product grid carries three product cards', content.products === 3, JSON.stringify(content));
note('the newsletter carries two side-by-side stories', content.columns === 2, JSON.stringify(content));
note('all four email layouts use a sanitizer-safe card wrapper', content.wrapped && content.safeClasses && content.gridCards === 3, JSON.stringify(content));
note('layout tables are presentational and the details table keeps row headers', content.roles === true, JSON.stringify(content.roles));

// Narrow panes: the grid and the newsletter columns stack instead of squeezing three cards into
// the viewport. Rendered output is enough: the rules are shared with the editor.
await p.setViewportSize({ width: 360, height: 800 });
const narrow = await p.evaluate(async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  AuroraDocs.render(host, await (await fetch('/plugins/templates/content/product-grid.html')).text());
  AuroraDocs.render(host, await (await fetch('/plugins/templates/content/newsletter.html')).text());
  const card = host.querySelector('td.ad-email-card');
  const column = host.querySelectorAll('.ad-email-columns td')[1];
  const out = {
    card: card && getComputedStyle(card).display,
    cardWidth: card && Math.round(card.getBoundingClientRect().width),
    column: column && getComputedStyle(column).display,
  };
  host.remove();
  return out;
});
await p.setViewportSize({ width: 1280, height: 800 });
const wide = await p.evaluate(async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  AuroraDocs.render(host, await (await fetch('/plugins/templates/content/product-grid.html')).text());
  const card = host.querySelector('td.ad-email-card');
  const out = { card: card && getComputedStyle(card).display };
  host.remove();
  return out;
});
note('a narrow viewport stacks the product grid and newsletter columns',
  narrow.card === 'block' && narrow.column === 'block' && narrow.cardWidth > 280, JSON.stringify(narrow));
note('a wide viewport keeps the table columns', wide.card === 'table-cell', JSON.stringify(wide));

// Print: background colours are dropped by default, so the CTA must not print white on white.
await p.emulateMedia({ media: 'print' });
const printed = await p.evaluate(async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  AuroraDocs.render(host, await (await fetch('/plugins/templates/content/product-email.html')).text());
  const cta = host.querySelector('.ad-email a');
  const card = host.querySelector('.ad-email-card');
  const out = {
    ctaBg: cta && getComputedStyle(cta).backgroundColor,
    ctaColor: cta && getComputedStyle(cta).color,
    cardBg: card && getComputedStyle(card).backgroundColor,
  };
  host.remove();
  return out;
});
await p.emulateMedia({ media: 'screen' });
note('printing falls back to an outlined CTA and no card fills',
  printed.ctaBg === 'rgba(0, 0, 0, 0)' && printed.ctaColor === 'rgb(0, 0, 0)' && printed.cardBg === 'rgba(0, 0, 0, 0)', JSON.stringify(printed));

// Field labels: English used to fall through to humanize(), which produced "Cta label".
const labels = await p.evaluate(() => {
  const t = window.auroraEditors.top.t.bind(window.auroraEditors.top);
  return { cta: t('fieldLabel_cta_label'), name: t('fieldLabel_product_name'), missing: t('fieldLabel_nope') };
});
note('template field labels are spelled out rather than humanized',
  labels.cta === 'Call-to-action label' && labels.name === 'Product name' && labels.missing === 'fieldLabel_nope', JSON.stringify(labels));

// Any image-named placeholder gets the picker, not only names ending in _image.
const genericPicker = await p.evaluate(async () => {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-9999px;top:0;width:640px';
  document.body.appendChild(host);
  const file = 'data:text/html,' + encodeURIComponent('<div><img src="{{logo}}" alt=""><p>{{headline}}</p></div>');
  const ed = await AuroraDocs.create(host, {
    plugins: ['templates'],
    pluginOptions: { templates: { templates: [{ id: 'logo-check', name: 'Logo check', file: file }] } }
  });
  ed.openModal('templates');
  const started = Date.now();
  while (!document.querySelector('.aurora-tpl-tile') && Date.now() - started < 8000) await new Promise((r) => setTimeout(r, 50));
  document.querySelector('.aurora-tpl-tile').click();
  const loaded = Date.now();
  while (!document.querySelector('input[data-placeholder="logo"]') && Date.now() - loaded < 8000) await new Promise((r) => setTimeout(r, 50));
  const logo = document.querySelector('input[data-placeholder="logo"]');
  const headline = document.querySelector('input[data-placeholder="headline"]');
  const out = {
    logo: !!(logo && logo.parentNode.querySelector('button.aurora-secondary')),
    headline: !!(headline && headline.parentNode.querySelector('button.aurora-secondary')),
  };
  try { ed.destroy(); } catch (e) {}
  host.remove();
  return out;
});
note('any image-named placeholder gets the picker, a text one does not', genericPicker.logo === true && genericPicker.headline === false, JSON.stringify(genericPicker));

// The picker gets a search box and arrow-key movement once the list is long enough.
await p.evaluate(() => window.auroraEditors.top.openModal('templates'));
await p.waitForSelector('.aurora-tpl-search:not([hidden])', { timeout: 8000 });
const searchBox = await p.evaluate(() => {
  const box = document.querySelector('.aurora-tpl-search');
  const before = document.querySelectorAll('.aurora-tpl-tile:not([hidden])').length;
  box.value = 'grid';
  box.dispatchEvent(new Event('input', { bubbles: true }));
  const hits = Array.from(document.querySelectorAll('.aurora-tpl-tile:not([hidden])')).map((el) => el.getAttribute('aria-label'));
  box.value = '';
  box.dispatchEvent(new Event('input', { bubbles: true }));
  return { before, hits, after: document.querySelectorAll('.aurora-tpl-tile:not([hidden])').length };
});
note('the picker search filters templates by name', searchBox.before === 9 && JSON.stringify(searchBox.hits) === '["Product grid"]' && searchBox.after === 9, JSON.stringify(searchBox));
await p.evaluate(() => { document.querySelectorAll('.aurora-tpl-tile:not([hidden])')[0].focus(); });
await p.keyboard.press('ArrowRight');
const arrow = await p.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label'));
note('arrow keys move through the thumbnails', arrow === 'Letter', String(arrow));
await p.evaluate(() => window.auroraEditors.top.closeModals());

// The office templates are documents, not email layouts: inline styles would be noise there.
const officeForm = await p.evaluate(async () => {
  const ed = window.auroraEditors.top;
  ed.openModal('templates');
  const wait = async (fn) => { const started = Date.now(); while (!fn() && Date.now() - started < 8000) await new Promise((r) => setTimeout(r, 50)); };
  await wait(() => document.querySelector('.aurora-tpl-tile'));
  const tile = Array.from(document.querySelectorAll('.aurora-tpl-tile')).find((el) => el.getAttribute('aria-label') === 'Invoice');
  if (tile) tile.click();
  await wait(() => document.querySelector('.aurora-tpl-form .aurora-field'));
  const email = Array.from(document.querySelectorAll('.aurora-dialog-foot button'))
    .find((b) => b.textContent.trim() === 'Email HTML');
  const out = { hidden: !!email && email.hidden === true, fields: document.querySelectorAll('.aurora-tpl-form .aurora-field').length };
  ed.closeModals();
  return out;
});
note('an office template does not offer the email export',
  officeForm.hidden === true && officeForm.fields > 0, JSON.stringify(officeForm));
note('a repeated name gets one field, in first-appearance order', JSON.stringify(r.repeated) === '["a","b"]', JSON.stringify(r.repeated));
note('a template with no placeholders has no fields', r.none.length === 0);
note('spaces inside braces still match', JSON.stringify(r.spaced) === '["a"]', JSON.stringify(r.spaced));
note('fill escapes markup in a value', r.fill === '<p>&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;</p>', r.fill);
note('a placeholder with no value becomes empty', r.missing === '<p>[]</p>', r.missing);
// The layout is usually edited after insertion, so the toolbar export must take the document copy.
const editedExport = await p.evaluate(async () => {
  const ed = window.auroraEditors.top;
  const before = ed.getHTML();
  const plugin = ed.getPlugin('templates');
  const raw = await (await fetch('/plugins/templates/content/product-email.html')).text();
  ed.setHTML(plugin.fill(raw, { headline: 'Edited in the document', intro: 'Second draft',
    product_name: 'Jacket', product_text: 'Warm', product_price: '120 EUR',
    cta_label: 'Shop', cta_url: 'https://example.test/shop', signature: 'Team',
    footer_note: 'Signed up.', unsubscribe: 'Unsubscribe', unsubscribe_url: 'https://example.test/u' }));
  // Plugin commands live in the More menu, so that is also the path a reader takes.
  const more = document.querySelector('[data-cmd="moreMenu"]');
  if (more) more.click();
  await new Promise((resolve) => setTimeout(resolve, 150));
  const items = Array.from(document.querySelectorAll('[role="menuitemradio"], [role="menuitem"]'));
  const target = items.find((b) => /Email HTML/.test(b.textContent));
  const enabled = !!target && target.getAttribute('aria-disabled') !== 'true';
  if (target) target.click();
  const started = Date.now();
  while (!document.querySelector('.aurora-tpl-email') && Date.now() - started < 8000) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const area = document.querySelector('.aurora-tpl-email');
  const value = area ? area.value : '';
  const out = { enabled, opened: !!area, edited: /Edited in the document/.test(value),
    complete: /^<!doctype html/i.test(value), shell: /width="640"/.test(value) };
  const close = Array.from(document.querySelectorAll('.aurora-dialog-foot button'))
    .find((b) => b.textContent.trim() === 'Close' && b.offsetParent !== null);
  if (close) close.click();
  ed.setHTML(before);
  return out;
});
note('the toolbar exports the edited email layout',
  editedExport.enabled === true && editedExport.opened === true && editedExport.edited === true
    && editedExport.complete === true && editedExport.shell === true,
  JSON.stringify(editedExport));

// A recorded export: a structural change has to show up as a diff rather than slip past the string
// checks. Re-record with AD_WRITE_SNAPSHOT=1 node test/templates-regress.mjs.
const snapshotHTML = await p.evaluate(async () => {
  const plugin = window.auroraEditors.top.getPlugin('templates');
  const raw = await (await fetch('/plugins/templates/content/announcement.html')).text();
  return plugin.emailHTML(plugin.fill(raw, {
    announcement_title: 'Launch', announcement_text: 'Doors open at nine.',
    event_date: '14 November 2026', event_location: 'Berlin',
    cta_label: 'Register', cta_url: 'https://example.test/register',
    signature: 'The team', footer_note: 'You signed up.',
    unsubscribe: 'Unsubscribe', unsubscribe_url: 'https://example.test/u'
  }), 'Announcement', { subject: 'Launch night' });
});
const fixtures = new URL('./fixtures/', import.meta.url);
const snapshotFile = new URL('./fixtures/templates-email.html', import.meta.url);
if (process.env.AD_WRITE_SNAPSHOT === '1') {
  mkdirSync(fixtures, { recursive: true });
  writeFileSync(snapshotFile, snapshotHTML);
}
const recorded = existsSync(snapshotFile) ? readFileSync(snapshotFile, 'utf8') : '';
note('the announcement export matches its recorded snapshot', recorded !== '' && snapshotHTML === recorded,
  recorded === '' ? 'no snapshot yet: AD_WRITE_SNAPSHOT=1 node test/templates-regress.mjs'
    : (snapshotHTML === recorded ? '' : 'export changed'));

// A document with more than one layout asks which one to export; the report names a link that only
// works on the sender's machine, and the palette override reaches the API as well as the dialog.
const extra = await p.evaluate(async () => {
  const ed = window.auroraEditors.top;
  const plugin = ed.getPlugin('templates');
  const layouts = [
    { name: 'First layout', html: '<div class="ad-email"><p>One</p><p><a href="https://example.test/go">Go</a></p></div>' },
    { name: 'Second layout', html: '<div class="ad-email"><p>Two</p></div>' }
  ];
  ed.openModal('templates-email', { title: 'templatesEmailTitle', layouts: layouts });
  const started = Date.now();
  while (!document.querySelector('.aurora-tpl-email-layout') && Date.now() - started < 5000) {
    await new Promise((r) => setTimeout(r, 50));
  }
  const pick = document.querySelector('.aurora-tpl-email-layout');
  const area = () => document.querySelector('.aurora-tpl-email');
  const out = { options: pick ? pick.options.length : 0, first: /One/.test(area().value) };
  if (pick) {
    pick.value = '1';
    pick.dispatchEvent(new Event('change', { bubbles: true }));
  }
  await new Promise((r) => setTimeout(r, 80));
  out.second = /Two/.test(area().value);
  const report = plugin.emailReport('<!doctype html><html><body>'
    + '<img src="http://127.0.0.1/a.png" alt="x"><a href="/rel">r</a>'
    + '<a href="https://example.test/x">ok</a></body></html>');
  const branded = new DOMParser().parseFromString(
    plugin.emailHTML(layouts[0].html, 'Brand', { palette: { accent: '#0055ff' } }), 'text/html');
  const brandedCta = branded.querySelector('a');
  out.local = report.local; out.links = report.links;
  out.apiAccent = plugin.emailStyles('light', { accent: '#0055ff' }).cta['background-color'];
  out.apiText = brandedCta ? brandedCta.getAttribute('style') : '';
  const close = Array.from(document.querySelectorAll('.aurora-dialog-foot button'))
    .find((b) => b.textContent.trim() === 'Close' && b.offsetParent !== null);
  if (close) close.click();
  return out;
});
note('a document with several layouts asks which one to export',
  extra.options === 2 && extra.first === true && extra.second === true,
  JSON.stringify({ options: extra.options, first: extra.first, second: extra.second }));
note('the report names links and images a recipient cannot reach',
  extra.local === 2 && extra.links === 1, JSON.stringify({ local: extra.local, links: extra.links }));
note('the palette override reaches the API and the exported button',
  /background-color:#0055ff/.test(extra.apiText || '') && extra.apiAccent === '#0055ff',
  JSON.stringify({ accent: extra.apiAccent, link: extra.apiText }));

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS templates regression' : 'FAIL templates regression');
await b.close(); process.exit(ok ? 0 : 1);
