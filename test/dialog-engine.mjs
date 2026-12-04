// AuroraDocs dialog engines. With AuroraBox loaded (vendor/), editor dialogs run in
// AuroraBox's inline panel; options.dialog.engine:'native' keeps the built-in <dialog>.
// Run from test/run-all.sh, which serves the project on port 8765.
import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const URL = `${BASE}/index.html`;
const b = await chromium.launch({ executablePath: process.env.CHROME || process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x = '') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  ' + x : '')); };

await p.goto(URL, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });
note('AuroraBox is loaded on the demo page', await p.evaluate(() => !!(window.AuroraBox && AuroraBox.version)));

// A probe editor with no plugins, for clean dialog checks.
await p.evaluate(async () => {
  const host = document.createElement('div'); host.id = 'probe-dialogs'; document.body.appendChild(host);
  window.__probe = await AuroraDocs.create(host, { plugins: [] });
});

// 1. AuroraBox engine: the dialog lives inside AuroraBox's dialog, deep-link hash suppressed.
const opened = await p.evaluate(async () => {
  const ed = window.__probe;
  ed.editable.focus();
  ed.setHTML('<p>hello</p>');
  const sel = window.getSelection(); const r = document.createRange();
  r.selectNodeContents(ed.editable); r.collapse(false);
  sel.removeAllRanges(); sel.addRange(r);
  window.__api = ed.openModal('link', {});
  await new Promise(res => setTimeout(res, 400));
  const abDlg = document.querySelector('dialog.aurorabox[open]');
  const shell = document.querySelector('.aurora-dialog[data-modal="link"]');
  return {
    auroraOpen: !!abDlg,
    insideAurora: !!(shell && shell.closest && shell.closest('dialog.aurorabox')),
    sameNode: !!(window.__api && shell && window.__api.dialog === shell),
    hasBody: !!(shell && shell.querySelector('.aurora-dialog-body input')),
    hash: location.hash
  };
});
note('dialog opens in the AuroraBox dialog', opened.auroraOpen && opened.insideAurora, JSON.stringify(opened));
note('api.dialog is the live, listener-carrying element', opened.sameNode);
note('dialog body fields exist', opened.hasBody);
note('AuroraBox writes its inline deep-link hash', opened.hash.indexOf('#aurorabox=') === 0, opened.hash);

// 2. The builder's event listeners survive (the original node was moved in, not the clone).
const linked = await p.evaluate(async () => {
  const dlg = document.querySelector('dialog.aurorabox');
  dlg.querySelector('input[aria-label="Text"]').value = 'click me';
  dlg.querySelector('input[aria-label="URL"]').value = 'https://example.com/aurora';
  dlg.querySelector('.aurora-dialog-foot button.aurora-primary').click();
  await new Promise(res => setTimeout(res, 500));
  return {
    html: window.__probe.getHTML(),
    stillOpen: !!document.querySelector('dialog.aurorabox[open]'),
    focused: document.activeElement === window.__probe.editable
  };
});
note('OK button works: the link is inserted', /<a href="https:\/\/example\.com\/aurora"/.test(linked.html), linked.html.slice(0, 120));
note('the AuroraBox session closed', !linked.stillOpen);
note('focus returned to the editable', linked.focused);
note("the editor's own hash is restored after close", (await p.evaluate(() => location.hash)) === '');

// 3. Esc closes through AuroraBox, and the close event reaches the editor state.
const esc = await p.evaluate(async () => {
  const ed = window.__probe;
  ed.openModal('table', {});
  await new Promise(res => setTimeout(res, 400));
  return document.querySelector('dialog.aurorabox[open]') != null;
});
await p.keyboard.press('Escape');
await p.waitForFunction(() => !document.querySelector('dialog.aurorabox[open]'), null, { timeout: 3000 }).catch(() => {});
const escClosed = await p.evaluate(() => ({
  closed: !document.querySelector('dialog.aurorabox[open]'),
  shells: document.querySelectorAll('.aurora-dialog[data-modal="table"]').length,
  tracked: window.__probe._modals.length
}));
note('a dialog is open before Esc', esc);
note('Esc closes the AuroraBox dialog', escClosed.closed);
note('no dialog markup is left behind', escClosed.shells === 0 && escClosed.tracked === 0, JSON.stringify(escClosed));

// 4. Native fallback: engine:'native' builds the built-in <dialog> even with AuroraBox loaded.
const nat = await p.evaluate(async () => {
  const ed = window.__probe;
  window.__natApi = ed.openModal('link', { dialog: { engine: 'native' } });
  await new Promise(res => setTimeout(res, 300));
  const dlg = document.querySelector('dialog.aurora-dialog[data-modal="link"]');
  return {
    isNative: !!(dlg && dlg.open && dlg.tagName === 'DIALOG'),
    notInAurora: !(dlg && dlg.closest('dialog.aurorabox')),
    sameNode: window.__natApi.dialog === dlg
  };
});
note("engine:'native' opens the built-in <dialog>", nat.isNative && nat.notInAurora && nat.sameNode, JSON.stringify(nat));
await p.evaluate(() => window.__natApi.close());
await p.waitForFunction(() => !document.querySelector('dialog.aurora-dialog[data-modal="link"]'), null, { timeout: 3000 }).catch(() => {});
note('native dialog closes and is removed', await p.evaluate(() => !document.querySelector('dialog.aurora-dialog[data-modal="link"]')));

// 5. When AuroraBox is missing entirely, the engine falls back automatically.
const auto = await p.evaluate(async () => {
  const saved = window.AuroraBox; delete window.AuroraBox;
  const ed = window.__probe;
  let api;
  try { api = ed.openModal('about', {}); } catch (e) { window.AuroraBox = saved; return { err: String(e) }; }
  await new Promise(res => setTimeout(res, 300));
  const dlg = document.querySelector('dialog.aurora-dialog[data-modal="about"]');
  const out = { fallbackNative: !!(dlg && dlg.open), inAurora: !!(dlg && dlg.closest('dialog.aurorabox')) };
  api.close();
  await new Promise(res => setTimeout(res, 400));
  window.AuroraBox = saved;
  out.removed = !document.querySelector('dialog.aurora-dialog[data-modal="about"]');
  return out;
});
note('without AuroraBox the native engine is used', auto.fallbackNative && !auto.inAurora, JSON.stringify(auto));
note('fallback dialog closes and is removed', auto.removed);

// 6. closeModals() tears down an AuroraBox-engine modal: one cleanup run, onClose once.
const bulk = await p.evaluate(async () => {
  const ed = window.__probe;
  let closeCalls = 0;
  ed.openModal('link', { onClose: function () { closeCalls++; } });
  await new Promise(res => setTimeout(res, 400));
  ed.closeModals();
  await new Promise(res => setTimeout(res, 500));
  return {
    closeCalls,
    boxClosed: !document.querySelector('dialog.aurorabox[open]'),
    shells: document.querySelectorAll('.aurora-dialog[data-modal="link"]').length,
    tracked: ed._modals.length,
    hash: location.hash
  };
});
note('closeModals() closes the AuroraBox dialog once', bulk.boxClosed && bulk.closeCalls === 1 && bulk.shells === 0 && bulk.tracked === 0, JSON.stringify(bulk));

// 7. A page hash the page had before opening is restored, not wiped.
const keepHash = await p.evaluate(async () => {
  location.hash = '#section';
  const ed = window.__probe;
  const api = ed.openModal('about', {});
  await new Promise(res => setTimeout(res, 400));
  const during = { opened: !!document.querySelector('dialog.aurorabox[open]'), wroteBoxHash: location.hash.indexOf('#aurorabox=') === 0 };
  api.close();
  await new Promise(res => setTimeout(res, 500));
  return { during, after: location.hash };
});
note('the dialog opens and AuroraBox writes its own hash', keepHash.during.opened && keepHash.during.wroteBoxHash, JSON.stringify(keepHash.during));
note("the page's own hash (#section) is restored after close", keepHash.after === '#section', keepHash.after);

note('no page errors', errs.length === 0, errs.join(' | '));

console.log(ok ? 'PASS dialog engines (AuroraBox + native fallback)' : 'FAIL dialog engines');
await b.close(); process.exit(ok ? 0 : 1);
