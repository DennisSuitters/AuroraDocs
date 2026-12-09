// The email export from the demo page, through the command a reader would use.
//
// test/templates-regress.mjs covers the document itself; this drives the surface around it on the
// real plugin page: the command's enabled state, the dialog, the preview's image block, and the
// .eml and CSV downloads. Run from test/run-all.sh, which serves the project on port 8765.
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const failed = [];
p.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) failed.push(r.status() + ' ' + r.url()); });
let ok = true;
const note = (n, pass, x = '') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  ' + x : '')); };

await p.goto(`${BASE}/plugins/templates/index.html`, { waitUntil: 'load' });
// The plugin pages create the editor themselves; `AuroraDocs.instances()` is how a page without
// the demo script finds it.
await p.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.instances().length > 0, null, { timeout: 15000 });
await p.waitForFunction(() => {
  const ed = window.AuroraDocs.get(document.getElementById('ad-demo-editor')) || window.AuroraDocs.instances()[0];
  return !!(ed && ed.getPlugin('templates') && ed.editable.querySelector('.ad-email'));
}, null, { timeout: 10000 }).catch(() => {});

// The export dialog is a chunk: a reader who only inserts templates never downloads it.
const beforeExport = await p.evaluate(() => performance.getEntriesByType('resource')
  .filter((r) => /templates-email(?:\.min)?\.js/.test(r.name)).length);
note('the export chunk is not loaded before it is needed', beforeExport === 0, String(beforeExport));

// The demo carries an email layout, so the command is enabled and its menu item can be clicked.
const started = await p.evaluate(() => {
  const ed = window.AuroraDocs.get(document.getElementById('ad-demo-editor')) || window.AuroraDocs.instances()[0];
  const button = ed.container.querySelector('[data-cmd="templatesEmailExport"]');
  const enabled = !!button && !button.disabled && !!ed.editable.querySelector('.ad-email');
  if (button && enabled) button.click();
  return { button: !!button, enabled, emailBlocks: ed.editable.querySelectorAll('.ad-email').length };
});
note('the demo page offers the export for its email layout', started.button && started.enabled && started.emailBlocks === 1,
  JSON.stringify(started));

const opened = await p.waitForSelector('.aurora-tpl-email', { timeout: 8000 }).then(() => true).catch(() => false);
note('the command opens the export dialog', opened);
const chunkAfter = await p.evaluate(() => performance.getEntriesByType('resource')
  .filter((r) => /templates-email(?:\.min)?\.js/.test(r.name)).length);
note('opening the export loads the chunk on demand', chunkAfter === 1, String(chunkAfter));
const chunkName = await p.evaluate(() => (performance.getEntriesByType('resource')
  .map((r) => r.name).find((n) => /templates-email(?:\.min)?\.js/.test(n)) || ''));
note('the chunk URL carries the build version, so a cached old chunk cannot pair with a new plugin',
  /templates-email(?:\.min)?\.js\?v=[\w.-]+$/.test(chunkName), chunkName);

if (opened) {
  const surface = await p.evaluate(() => {
    const area = document.querySelector('.aurora-tpl-email');
    const options = document.querySelector('.aurora-tpl-email-options');
    return {
      doc: /^<!doctype html/i.test(area.value) && /class="ad-mail"/.test(area.value),
      brand: options.querySelectorAll('.aurora-tpl-email-brand').length,
      images: options.querySelectorAll('.aurora-tpl-email-images').length,
      layoutChoice: options.querySelectorAll('.aurora-tpl-email-layout').length,
      csv: Array.from(document.querySelectorAll('.aurora-tpl-email-actions button'))
        .some((b) => b.textContent.trim() === 'Merge tags (CSV)'),
    };
  });
  note('the dialog holds the layout, a brand colour and the image toggle', surface.doc && surface.brand === 1 && surface.images === 1,
    JSON.stringify(surface));
  note('a single layout needs no chooser and the CSV button is offered',
    surface.layoutChoice === 0 && surface.csv === true, JSON.stringify(surface));

  // The preview blocks remote images until the reader asks for them.
  const preview = await p.evaluate(async () => {
    const button = Array.from(document.querySelectorAll('.aurora-dialog-foot button'))
      .find((b) => b.textContent.trim() === 'Preview');
    if (button) button.click();
    await new Promise((r) => setTimeout(r, 120));
    const pane = document.querySelector('.aurora-tpl-email-preview');
    const frame = pane && pane.querySelector('iframe');
    const blocked = !!frame && /Content-Security-Policy/.test(frame.getAttribute('srcdoc') || '');
    const toggle = document.querySelector('.aurora-tpl-email-images');
    if (toggle) { toggle.checked = true; toggle.dispatchEvent(new Event('change', { bubbles: true })); }
    await new Promise((r) => setTimeout(r, 80));
    const loaded = !!frame && !/Content-Security-Policy/.test(frame.getAttribute('srcdoc') || '');
    if (toggle) { toggle.checked = false; toggle.dispatchEvent(new Event('change', { bubbles: true })); }
    if (button) button.click();
    return { blocked, loaded };
  });
  note('the preview blocks remote images until asked', preview.blocked === true && preview.loaded === true,
    JSON.stringify(preview));

  // A pale brand is warned about, the dark preview applies the marker the dark rules read, and the
  // plain-text part has its own file.
  const extras = await p.evaluate(async () => {
    const brand = document.querySelector('.aurora-tpl-email-brand');
    brand.value = '#ffffff';
    brand.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 60));
    const metaEl = document.querySelector('.aurora-tpl-email-meta');
    const warned = metaEl.classList.contains('aurora-tpl-email-warn');
    const meta = metaEl.textContent;
    const previewButton = Array.from(document.querySelectorAll('.aurora-dialog-foot button'))
      .find((b) => b.textContent.trim() === 'Preview');
    previewButton.click();
    await new Promise((r) => setTimeout(r, 120));
    const dark = document.querySelector('.aurora-tpl-email-darkpreview');
    dark.checked = true;
    dark.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 60));
    const frame = document.querySelector('.aurora-tpl-email-frame');
    const darkPreview = /data-ogsc/.test(frame.getAttribute('srcdoc') || '');
    previewButton.click();
    const made = [], original = { create: URL.createObjectURL, click: HTMLAnchorElement.prototype.click };
    URL.createObjectURL = (blob) => { made.push(blob); return 'blob:txt'; };
    HTMLAnchorElement.prototype.click = function () {};
    const textButton = Array.from(document.querySelectorAll('.aurora-tpl-email-actions button'))
      .find((b) => b.textContent.trim() === 'Download .txt');
    textButton.click();
    URL.createObjectURL = original.create;
    HTMLAnchorElement.prototype.click = original.click;
    return { meta, warned, darkPreview, types: made.map((blob) => blob.type) };
  });
  note('a low-contrast brand is reported and the dark preview shows the dark rules',
    /hard to read/i.test(extras.meta) && extras.warned === true && extras.darkPreview === true,
    JSON.stringify({ tail: extras.meta.slice(-90), warned: extras.warned, dark: extras.darkPreview }));
  note('the plain-text part downloads as .txt', extras.types.some((t) => /text\/plain/.test(t)),
    JSON.stringify(extras.types));

  // Downloads: the .eml is a real multipart message with an encoded non-ASCII subject, and the CSV
  // is a file rather than a clipboard copy.
  const downloads = await p.evaluate(async () => {
    const original = { create: URL.createObjectURL, click: HTMLAnchorElement.prototype.click };
    const made = [], names = [];
    URL.createObjectURL = (blob) => { made.push(blob); return 'blob:templates-export'; };
    URL.revokeObjectURL = () => {};
    HTMLAnchorElement.prototype.click = function () { names.push(this.getAttribute('download')); };
    const subject = document.querySelector('.aurora-tpl-email-subject');
    subject.value = 'Grüße aus Berlin';
    subject.dispatchEvent(new Event('input', { bubbles: true }));
    const click = (label) => {
      const button = Array.from(document.querySelectorAll('.aurora-tpl-email-actions button'))
        .find((b) => b.textContent.trim() === label);
      if (button) button.click();
      return !!button;
    };
    const mailed = click('Download .eml');
    const tags = click('Merge tags (CSV)');
    await new Promise((r) => setTimeout(r, 100));
    const texts = await Promise.all(made.map((blob) => blob.text()));
    URL.createObjectURL = original.create;
    HTMLAnchorElement.prototype.click = original.click;
    return { mailed, tags, names, types: made.map((blob) => blob.type), eml: texts[0] || '', csv: texts[1] || '' };
  });
  note('the .eml is multipart with an RFC 2047 subject', downloads.mailed
    && /Content-Type: multipart\/alternative; boundary="aurora-/.test(downloads.eml)
    && /Subject: =\?UTF-8\?B\?/.test(downloads.eml) && /Content-Type: text\/plain/.test(downloads.eml),
    JSON.stringify(downloads.eml.slice(0, 180)));
  note('the merge-tag CSV downloads as a file', downloads.tags && /text\/csv/.test(downloads.types[1] || '')
    && /\.csv$/.test(downloads.names[1] || ''), JSON.stringify({ types: downloads.types, names: downloads.names }));

  // Both parts decode, no line breaks the 998-octet rule, and the exported style block survives a
  // real CSS parser with its dark selectors intact.
  const boundaryMatch = /boundary="([^"]+)"/.exec(downloads.eml);
  const boundary = boundaryMatch ? boundaryMatch[1] : 'none';
  const rawParts = downloads.eml.split('--' + boundary);
  const decodePart = (part) => Buffer.from(String(part || '').split('\r\n\r\n')[1] || '', 'base64').toString('utf8');
  const htmlPart = decodePart(rawParts[2] || '');
  const textPart = decodePart(rawParts[1] || '');
  const longLine = downloads.eml.split('\r\n').some((line) => line.length > 998);
  const css = await p.evaluate((html) => {
    const match = /<style>([\s\S]*?)<\/style>/i.exec(html);
    if (!match) return { rules: 0, dark: false, body: false };
    const style = document.createElement('style');
    style.textContent = match[1];
    document.head.appendChild(style);
    const sheet = style.sheet;
    const rules = sheet ? sheet.cssRules.length : 0;
    const text = sheet ? Array.from(sheet.cssRules).map((rule) => rule.cssText).join('') : '';
    style.remove();
    return { rules, dark: /data-ogsc/.test(text), body: /u \+ \.body/.test(text) };
  }, htmlPart);
  note('the .eml parts decode, keep lines short and its style block survives a CSS parser',
    /class="ad-mail"/.test(htmlPart) && textPart.trim().length > 0 && !longLine
      && /Content-Transfer-Encoding: base64/.test(downloads.eml)
      && css.rules > 0 && css.dark && css.body,
    JSON.stringify({ html: htmlPart.length, text: textPart.length, longLine, css }));
}

// A German editor gets the German tile, subject and body rather than a note saying the text is
// English. The second editor is created beside the demo one, with its own language file.
const german = await p.evaluate(async () => {
  const close = Array.from(document.querySelectorAll('.aurora-dialog-foot button'))
    .find((b) => b.textContent.trim() === 'Close');
  if (close) close.click();
  await new Promise((r) => setTimeout(r, 120));
  const host = document.createElement('div');
  host.id = 'ad-de-editor';
  host.innerHTML = '<p>Text</p>';
  document.body.appendChild(host);
  const ed = await window.AuroraDocs.create(host, {
    lang: 'de', langPath: '../../lang/', plugins: ['templates'],
    pluginOptions: { templates: { index: '../templates/content/index.json' } }
  });
  ed.runCommand('templates');
  await new Promise((r) => setTimeout(r, 350));
  const plugin = ed.getPlugin('templates');
  const tags = plugin.emailTags('{{a}}', { a: '=1+1' });
  const tagsSpace = plugin.emailTags('{{a}}', { a: ' =1+1' });
  const tagsBom = plugin.emailTags('{{a}}', { a: '\uFEFF-2+3' });
  const tile = Array.from(document.querySelectorAll('.aurora-tpl-tile'))
    .find((b) => (b.querySelector('.aurora-tpl-name') || {}).textContent === 'Beleg');
  const names = Array.from(document.querySelectorAll('.aurora-tpl-tile .aurora-tpl-name'))
    .map((b) => b.textContent);
  const noteHidden = (document.querySelector('.aurora-tpl-note') || {}).hidden;
  const badges = Array.from(document.querySelectorAll('.aurora-tpl-lang')).map((b) => b.textContent);
  if (tile) tile.click();
  return { names, found: !!tile, noteHidden, badges, tags, tagsSpace, tagsBom };
});
note('a German editor lists the German template names', german.found
  && german.names.indexOf('Produkt-E-Mail') !== -1 && german.names.indexOf('Ankündigung') !== -1
  && german.names.indexOf('Product email') === -1, JSON.stringify(german.names));
note('a German page needs no English warning', german.noteHidden === true, String(german.noteHidden));
note('every German tile carries its language label', german.badges.length === 9
  && german.badges.every((code) => code === 'DE'), JSON.stringify(german.badges));
note('a merge-tag value that starts like a formula is neutralised', german.tags === 'a,"\'=1+1"',
  JSON.stringify(german.tags));
note('whitespace and a BOM are trimmed before the formula check', german.tagsSpace === 'a,"\'=1+1"'
  && german.tagsBom === 'a,"\'-2+3"', JSON.stringify([german.tagsSpace, german.tagsBom]));

const germanReceipt = await p.waitForFunction(() => {
  const button = Array.from(document.querySelectorAll('.aurora-dialog-foot button'))
    .find((b) => b.textContent.trim() === 'E-Mail-HTML');
  if (!button || button.hidden) return false;
  button.click();
  return true;
}, null, { timeout: 5000 }).then(() => true).catch(() => false);
const germanExport = germanReceipt ? await p.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 150));
  const area = document.querySelector('.aurora-tpl-email');
  const subject = document.querySelector('.aurora-tpl-email-subject');
  return {
    subject: subject ? subject.value : '',
    body: area ? area.value : '',
    lang: area ? (/<html lang="([a-z-]+)"/i.exec(area.value) || [])[1] || '' : '',
    brand: (document.querySelector('.aurora-tpl-email-brand') || {}).value || '',
    english: area ? /\bSubtotal\b|\bTax\b|\bOrder\b/.test(area.value) : true
  };
}) : { subject: '', body: '', english: true };
note('the German receipt exports with its German labels and subject',
  germanReceipt && germanExport.subject === 'Ihr Beleg' && germanExport.lang === 'de'
  && /Zwischensumme/.test(germanExport.body) && /Bestellung/.test(germanExport.body)
  && germanExport.english === false,
  JSON.stringify({ subject: germanExport.subject, lang: germanExport.lang, english: germanExport.english }));
note('the chosen brand colour comes back the next time the dialog opens', germanExport.brand === '#ffffff',
  germanExport.brand);

// Insert the German receipt, then export from the document: its own name, subject and preview text
// have to travel with the block instead of falling back to the page title.
const identity = await p.evaluate(async () => {
  const buttons = () => Array.from(document.querySelectorAll('.aurora-dialog-foot button'));
  const close = buttons().find((b) => /^(Close|Schließen)$/.test(b.textContent.trim()));
  if (close) close.click();
  await new Promise((r) => setTimeout(r, 150));
  const insert = buttons().find((b) => b.textContent.trim() === 'Einfügen');
  const clicked = !!insert && !insert.hidden;
  if (clicked) insert.click();
  await new Promise((r) => setTimeout(r, 250));
  const ed = window.AuroraDocs.get(document.getElementById('ad-de-editor'));
  const block = ed.editable.querySelector('.ad-email');
  const stamped = block ? {
    name: block.getAttribute('data-ad-name') || '',
    subject: block.getAttribute('data-ad-subject') || '',
    preheader: block.getAttribute('data-ad-preheader') || '',
    lang: block.getAttribute('lang') || ''
  } : null;
  const germanDoc = block ? ed.getPlugin('templates').emailHTML(block.outerHTML, 'Beleg',
    { lang: 'de', subject: 'Ihr Beleg' }) : '';
  ed.runCommand('templatesEmailExport');
  await new Promise((r) => setTimeout(r, 250));
  return {
    clicked, stamped, germanDoc,
    layout: (document.querySelector('.aurora-tpl-email-layout option') || {}).textContent || '',
    subject: (document.querySelector('.aurora-tpl-email-subject') || {}).value || ''
  };
});
// The subject edited in the export is written back to the block, so a second export starts from it.
const persisted = await p.evaluate(async () => {
  const ed = window.AuroraDocs.get(document.getElementById('ad-de-editor'));
  const input = document.querySelector('.aurora-tpl-email-subject');
  if (!input) return { set: false };
  input.value = 'Ihr Beleg für März';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 550));
  Array.from(document.querySelectorAll('.aurora-dialog-foot button'))
    .find((b) => /^(Close|Schließen)$/.test(b.textContent.trim())).click();
  await new Promise((r) => setTimeout(r, 150));
  ed.runCommand('templatesEmailExport');
  await new Promise((r) => setTimeout(r, 350));
  const again = document.querySelector('.aurora-tpl-email-subject');
  const block = ed.editable.querySelector('.ad-email');
  return {
    set: true,
    value: again ? again.value : '',
    attr: block ? block.getAttribute('data-ad-subject') || '' : ''
  };
});
note('a subject edited in the export is kept on the block and comes back',
  persisted.set && persisted.value === 'Ihr Beleg für März' && persisted.attr === 'Ihr Beleg für März',
  JSON.stringify(persisted));

// Pasted HTML cannot dress itself up as a template insertion.
const spoof = await p.evaluate(async () => {
  const ed = window.AuroraDocs.get(document.getElementById('ad-de-editor'));
  Array.from(document.querySelectorAll('.aurora-dialog-foot button'))
    .find((b) => /^(Close|Schließen)$/.test(b.textContent.trim())).click();
  await new Promise((r) => setTimeout(r, 150));
  const dt = new DataTransfer();
  dt.setData('text/html', '<div class="ad-email" data-ad-name="Fake" data-ad-subject="Fake" data-ad-preheader="Fake"><p>Pasted</p></div>');
  ed.editable.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 250));
  const blocks = Array.from(ed.editable.querySelectorAll('.ad-email'));
  const last = blocks[blocks.length - 1];
  return {
    found: !!last && last.textContent.indexOf('Pasted') >= 0,
    name: last ? last.getAttribute('data-ad-name') : null,
    subject: last ? last.getAttribute('data-ad-subject') : null
  };
});
note('pasted HTML cannot claim a template identity',
  spoof.found && !spoof.name && !spoof.subject, JSON.stringify(spoof));

// A recorded German document beside the English one: the labels, the lang attribute and the
// signature of the export cannot drift back to English without a visible diff.
const GERMAN_FIXTURE = new URL('./fixtures/templates-email-de.html', import.meta.url);
const germanDoc = identity.germanDoc || '';
if (process.env.AD_WRITE_SNAPSHOT) {
  fs.writeFileSync(GERMAN_FIXTURE, germanDoc);
} else {
  const saved = fs.existsSync(GERMAN_FIXTURE) ? fs.readFileSync(GERMAN_FIXTURE, 'utf8') : '';
  note('the German export matches its recorded document', saved === germanDoc,
    saved === germanDoc ? '' : 'the export changed; re-record with AD_WRITE_SNAPSHOT=1');
}

note('an inserted layout keeps its template identity for a later export',
  identity.clicked === true && identity.stamped && identity.stamped.name === 'Beleg'
    && identity.stamped.subject === 'Ihr Beleg' && identity.stamped.lang === 'de'
    && identity.subject === 'Ihr Beleg',
  JSON.stringify(identity));

note('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
note('no failed requests', failed.length === 0, failed.slice(0, 3).join(' | '));
await b.close();
process.exit(ok ? 0 : 1);
