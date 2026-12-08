// The email export from the demo page, through the command a reader would use.
//
// test/templates-regress.mjs covers the document itself; this drives the surface around it on the
// real plugin page: the command's enabled state, the dialog, the preview's image block, and the
// .eml and CSV downloads. Run from test/run-all.sh, which serves the project on port 8765.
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
  ed._runCommand(ed.commands.get('templates'), null);
  await new Promise((r) => setTimeout(r, 350));
  const tile = Array.from(document.querySelectorAll('.aurora-tpl-tile'))
    .find((b) => b.getAttribute('aria-label') === 'Beleg');
  const names = Array.from(document.querySelectorAll('.aurora-tpl-tile'))
    .map((b) => b.getAttribute('aria-label'));
  const noteHidden = (document.querySelector('.aurora-tpl-note') || {}).hidden;
  if (tile) tile.click();
  return { names, found: !!tile, noteHidden };
});
note('a German editor lists the German template names', german.found
  && german.names.indexOf('Produkt-E-Mail') !== -1 && german.names.indexOf('Ankündigung') !== -1
  && german.names.indexOf('Product email') === -1, JSON.stringify(german.names));
note('a German page needs no English warning', german.noteHidden === true, String(german.noteHidden));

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
    english: area ? /\bSubtotal\b|\bTax\b|\bOrder\b/.test(area.value) : true
  };
}) : { subject: '', body: '', english: true };
note('the German receipt exports with its German labels and subject',
  germanReceipt && germanExport.subject === 'Ihr Beleg' && germanExport.lang === 'de'
  && /Zwischensumme/.test(germanExport.body) && /Bestellung/.test(germanExport.body)
  && germanExport.english === false,
  JSON.stringify({ subject: germanExport.subject, lang: germanExport.lang, english: germanExport.english }));

note('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
note('no failed requests', failed.length === 0, failed.slice(0, 3).join(' | '));
await b.close();
process.exit(ok ? 0 : 1);
