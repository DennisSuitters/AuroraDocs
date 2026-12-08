// The real AuroraFM picker, opened from a template image field.
//
// The Templates dialog runs in the AuroraBox engine, which can host only one dialog, so
// openFileManager mounts AuroraFM in a native <dialog> stacked above it. This drives that whole
// path with the vendored manager (vendor/fm.min.js); only its backend calls are fulfilled here, so
// the check needs no PHP server, no uploads folder and no network.
// Run from test/run-all.sh, which serves the project on port 8765.
import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x = '') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  ' + x : '')); };

const ASSET = '/vendor/uploads/sunrise.svg';
const actions = [];
await p.route('**/fm.php**', (route) => {
  const action = new URL(route.request().url()).searchParams.get('action') || '';
  actions.push(action);
  const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  if (action === 'config') return json({
    ok: true,
    // Only the local files tab: the stock/Commons tabs would reach the network.
    services: { commons: false, google: false, unsplash: false, pixabay: false, youtube: false, import_url: false, versions: 0 },
    csrf: null, sess: null, sess_exp: 0, exif_strip: false, rate_limit: 0, chunk: 0, dedupe: true,
    maintenance: false, role: '', upload_rate: 0,
    perms: { upload: true, delete: true, rename: true, move: true, newdir: true, edit: true }
  });
  if (action === 'list') return json({
    ok: true, cwd: '', dirs: [],
    results: [{
      type: 'image', provider: 'local', filename: 'sunrise.svg', title: 'sunrise', alt: '',
      src: ASSET, thumb: ASSET, dir: ''
    }],
    total: 1
  });
  return json({ ok: true });
});

await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top
  && window.auroraEditors.top.getPlugin('templates') && window.AuroraFM, null, { timeout: 15000 });

// Templates -> Product email, whose form carries the image placeholder.
await p.evaluate(() => window.auroraEditors.top.openModal('templates'));
await p.waitForSelector('.aurora-tpl-tile', { timeout: 10000 });
await p.evaluate(() => {
  const tile = [...document.querySelectorAll('.aurora-tpl-tile')]
    .find((el) => el.getAttribute('aria-label') === 'Product email');
  (tile || document.querySelectorAll('.aurora-tpl-tile')[4]).click();
});
await p.waitForSelector('input[data-placeholder="product_image"]', { timeout: 8000 });
const opened = await p.evaluate(() => {
  const input = document.querySelector('input[data-placeholder="product_image"]');
  const button = [...input.parentNode.querySelectorAll('button')].find((b) => b.textContent === 'Choose image');
  return { button: !!button, boxOpen: !!document.querySelector('dialog.aurorabox[open]') };
});
note('a template image field offers the picker inside the Templates dialog', opened.button && opened.boxOpen, JSON.stringify(opened));
if (opened.button) await p.evaluate(() => {
  const input = document.querySelector('input[data-placeholder="product_image"]');
  [...input.parentNode.querySelectorAll('button')].find((b) => b.textContent === 'Choose image').click();
});

await p.waitForSelector('dialog.aurora-dialog[data-modal="filemanager"] .fm-item', { timeout: 8000 });
const stacked = await p.evaluate(() => {
  const fm = document.querySelector('dialog.aurora-dialog[data-modal="filemanager"]');
  const box = document.querySelector('dialog.aurorabox[open]');
  const r = fm.getBoundingClientRect();
  // Hit-testing the middle of the picker says which dialog is painted on top: the native
  // <dialog> was shown after the AuroraBox session, so it owns the top layer.
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  const insert = document.querySelector('.fm-insert');
  return {
    fmOpen: fm.open,
    boxOpen: !!(box && box.open),
    realManager: !!(fm.querySelector('.aurora-fm-host .fm') && document.querySelectorAll('.fm-item').length),
    items: [...document.querySelectorAll('.fm-item')].map((el) => el.textContent.trim()),
    onTop: !!hit && fm.contains(hit) && !(box && box.contains(hit)),
    insertLabel: insert && insert.getAttribute('aria-label'),
    insertDisabled: insert && insert.disabled
  };
});
note('the real AuroraFM picker lists the backend asset', stacked.realManager && stacked.items.some((t) => /sunrise\.svg/.test(t)), JSON.stringify(stacked.items));
note('the picker stacks above the Templates dialog, which stays open', stacked.fmOpen && stacked.boxOpen && stacked.onTop, JSON.stringify({ fm: stacked.fmOpen, box: stacked.boxOpen, onTop: stacked.onTop }));
note('Insert waits for a selection', stacked.insertLabel === 'Insert' && stacked.insertDisabled === true, JSON.stringify({ label: stacked.insertLabel, disabled: stacked.insertDisabled }));
note('the picker asks the backend for config and a listing', actions.includes('config') && actions.includes('list'), JSON.stringify(actions));

await p.click('.fm-item');
await p.waitForFunction(() => {
  const insert = document.querySelector('.fm-insert');
  return !!(insert && !insert.disabled);
}, null, { timeout: 5000 }).catch(() => {});
const selected = await p.evaluate(() => {
  const insert = document.querySelector('.fm-insert');
  return { enabled: !!(insert && !insert.disabled) };
});
note('selecting an asset enables Insert', selected.enabled, JSON.stringify(selected));
if (selected.enabled) await p.click('.fm-insert');
await p.waitForFunction(() => !document.querySelector('dialog.aurora-dialog[data-modal="filemanager"]'), null, { timeout: 8000 }).catch(() => {});

const filled = await p.evaluate((asset) => {
  const input = document.querySelector('input[data-placeholder="product_image"]');
  return {
    value: input && input.value,
    focused: document.activeElement === input,
    pickerGone: !document.querySelector('dialog.aurora-dialog[data-modal="filemanager"]'),
    templatesOpen: !!document.querySelector('dialog.aurorabox[open]'),
    formStill: !!document.querySelector('.aurora-tpl-form input[data-placeholder="product_image"]'),
    asset
  };
}, ASSET);
note('the picked asset fills the template image field', filled.value === ASSET && filled.focused, JSON.stringify({ value: filled.value, focused: filled.focused }));
note('the picker closes and the Templates dialog is still there', filled.pickerGone && filled.templatesOpen && filled.formStill, JSON.stringify(filled));

// Reopen and dismiss: the templates form and the value already chosen must survive it.
await p.evaluate(() => {
  const input = document.querySelector('input[data-placeholder="product_image"]');
  [...input.parentNode.querySelectorAll('button')].find((b) => b.textContent === 'Choose image').click();
});
await p.waitForSelector('dialog.aurora-dialog[data-modal="filemanager"] .fm-closebtn', { timeout: 8000 });
await p.click('dialog.aurora-dialog[data-modal="filemanager"] .fm-closebtn');
await p.waitForFunction(() => !document.querySelector('dialog.aurora-dialog[data-modal="filemanager"]'), null, { timeout: 8000 }).catch(() => {});
const dismissed = await p.evaluate((asset) => {
  const input = document.querySelector('input[data-placeholder="product_image"]');
  return {
    value: input && input.value,
    templatesOpen: !!document.querySelector('dialog.aurorabox[open]'),
    formStill: !!document.querySelector('.aurora-tpl-form input[data-placeholder="product_image"]'),
    pickerGone: !document.querySelector('dialog.aurora-dialog[data-modal="filemanager"]')
  };
}, ASSET);
note('dismissing the picker keeps the value and the Templates dialog',
  dismissed.value === ASSET && dismissed.templatesOpen && dismissed.formStill && dismissed.pickerGone, JSON.stringify(dismissed));

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS template image field uses the real picker' : 'FAIL template image field picker');
await b.close(); process.exit(ok ? 0 : 1);
