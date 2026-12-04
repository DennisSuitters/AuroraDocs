// AuroraDocs file manager adoption: editor.openFileManager() goes through AuroraFM.
// AuroraFM itself is stubbed with its documented contract (open() -> Promise<FmAsset|FmAsset[]|null>,
// mount() -> handle with getSelection()/destroy()), so no fm.php backend is needed here.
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
await p.evaluate(async () => {
  const host = document.createElement('div'); host.id = 'probe-fm'; document.body.appendChild(host);
  window.__probe = await AuroraDocs.create(host, { plugins: [] });
});

// 1. AuroraFM.open() is used when no editor dialog is open; the resolved assets go to onPick.
const mapped = await p.evaluate(async () => {
  const ed = window.__probe;
  const calls = { open: 0, mount: 0 };
  const asset = { type: 'image', provider: 'local', filename: 'a.png', title: 'a', alt: '', src: 'https://example.com/a.png' };
  const real = window.AuroraFM;
  window.AuroraFM = {
    open: function (o) { calls.open++; calls.openOpts = o; return Promise.resolve([asset]); },
    mount: function () { calls.mount++; return { getSelection: () => [], destroy() {}, on() {} }; }
  };
  let pickUrl = null, pickAsset = null;
  await new Promise(res => {
    ed.openFileManager({ mode: 'image', onPick: function (url, a) { pickUrl = url; pickAsset = a; res(); } });
  });
  window.AuroraFM = real;
  return { calls, pickUrl, sameAsset: pickAsset === asset, tabs: calls.openOpts && calls.openOpts.tabs, accept: calls.openOpts && calls.openOpts.accept, theme: calls.openOpts && calls.openOpts.theme };
});
note('AuroraFM.open() is called, not mount()', mapped.calls.open === 1 && mapped.calls.mount === 0, JSON.stringify(mapped.calls));
note('onPick gets (src, asset)', mapped.pickUrl === 'https://example.com/a.png' && mapped.sameAsset);
note("mode 'image' maps to image accept and no tabs override (AuroraFM picks the tabs)", mapped.accept === 'image/*' && !('tabs' in (mapped.calls.openOpts || {})), JSON.stringify(mapped));
note('editor dark/light maps to the manager theme', mapped.theme === 'light', String(mapped.theme));

// 2. A dismissed picker (open() resolves null) reaches onCancel.
const cancelled = await p.evaluate(async () => {
  const ed = window.__probe;
  const real = window.AuroraFM;
  window.AuroraFM = { open: function () { return Promise.resolve(null); } };
  let pick = false, cancel = false;
  await new Promise(res => {
    ed.openFileManager({ mode: 'any', onPick: function () { pick = true; res(); }, onCancel: function () { cancel = true; res(); } });
  });
  window.AuroraFM = real;
  return { pick, cancel };
});
note('a dismissed picker calls onCancel, not onPick', cancelled.cancel && !cancelled.pick, JSON.stringify(cancelled));

// 2b. The vendored build resolves single-pick open() with ONE asset object, not an array
//     (the typings only mention the array); onPick must still run.
const single = await p.evaluate(async () => {
  const ed = window.__probe;
  const real = window.AuroraFM;
  const asset = { type: 'image', provider: 'local', filename: 'one.png', title: 'one', alt: '', src: 'https://example.com/one.png' };
  window.AuroraFM = { open: function () { return Promise.resolve(asset); } };
  let pick = null;
  await new Promise(res => { ed.openFileManager({ mode: 'any', onPick: function (u, a) { pick = { u, same: a === asset }; res(); }, onCancel: function () { res(); } }); });
  window.AuroraFM = real;
  return pick;
});
note('a single-asset resolve (single pick) reaches onPick', single && single.u === 'https://example.com/one.png' && single.same, JSON.stringify(single));

// 3. Stacking: with an editor dialog open in the AuroraBox engine, the manager is mounted
//    into a native <dialog> stacked above the AuroraBox session (AuroraBox hosts one dialog).
//    It mounts in AuroraFM's modal mode (_modal), so the manager carries its own styling
//    and controls; the editor shell stays invisible around it.
const stacked = await p.evaluate(async () => {
  const ed = window.__probe;
  ed.editable.focus(); ed.setHTML('<p>x</p>');
  const sel = window.getSelection(); const r = document.createRange();
  r.selectNodeContents(ed.editable); r.collapse(false);
  sel.removeAllRanges(); sel.addRange(r);
  const modal = ed.openModal('link', {});
  await new Promise(res => setTimeout(res, 400));
  const real = window.AuroraFM;
  let destroyed = false, mountOpts = null;
  window.AuroraFM = {
    open: function () { return Promise.resolve(null); },
    mount: function (el, o) { mountOpts = o; return { getSelection: () => [{ src: 'https://example.com/stacked.png' }], destroy() { destroyed = true; }, on() {} }; }
  };
  let pickUrl = null, cancel = false;
  const done = new Promise(res => {
    ed.openFileManager({
      mode: 'image',
      onPick: function (url) { pickUrl = url; res(); },
      onCancel: function () { cancel = true; res(); }
    });
  });
  await new Promise(res => setTimeout(res, 400));
  const nativeDlg = document.querySelector('dialog.aurora-dialog[data-modal="filemanager"]');
  const aboveBox = !!(nativeDlg && nativeDlg.open && nativeDlg.closest('dialog.aurorabox') === null);
  const boxStillOpen = !!document.querySelector('dialog.aurorabox[open]');
  const chrome = {
    modalMode: !!(mountOpts && mountOpts._modal),
    ownHead: !!(nativeDlg && nativeDlg.querySelector('.aurora-dialog-head')),
    ownFoot: !!(nativeDlg && nativeDlg.querySelector('.aurora-dialog-foot'))
  };
  // The manager's own Insert control resolves through onSelect (one asset object
  // in single-pick mode or an array in multiple mode).
  if (mountOpts && mountOpts.onSelect) mountOpts.onSelect([{ src: 'https://example.com/stacked.png' }]);
  await done;
  await new Promise(res => setTimeout(res, 400));
  const cleanup = {
    fmDialogGone: !document.querySelector('dialog.aurora-dialog[data-modal="filemanager"]'),
    boxStillOpen: !!document.querySelector('dialog.aurorabox[open]'),
    destroyed
  };
  window.AuroraFM = real;
  modal.close();
  await new Promise(res => setTimeout(res, 400));
  return { aboveBox, boxStillOpen, pickUrl, cancel, chrome, cleanup };
});
note('the manager mounts in a native dialog above the AuroraBox session', stacked.aboveBox && stacked.boxStillOpen, JSON.stringify({ aboveBox: stacked.aboveBox, box: stacked.boxStillOpen }));
note('the manager mounts in its own modal mode, without editor chrome', stacked.chrome.modalMode && !stacked.chrome.ownHead && !stacked.chrome.ownFoot, JSON.stringify(stacked.chrome));
note('Insert passes the selection through onPick and destroys the manager', stacked.pickUrl === 'https://example.com/stacked.png' && stacked.cleanup.destroyed, JSON.stringify(stacked.cleanup));
note('the AuroraBox dialog underneath stays open', stacked.cleanup.boxStillOpen);

// 4. Without AuroraFM loaded, a clear error notification appears.
const missing = await p.evaluate(async () => {
  const ed = window.__probe;
  const real = window.AuroraFM; delete window.AuroraFM;
  ed.openFileManager({ mode: 'image', onPick: function () {} });
  await new Promise(res => setTimeout(res, 200));
  const msg = ed.getStatus ? ed.getStatus() : ed.root.textContent;
  window.AuroraFM = real;
  return { says: /AuroraFM/.test(msg) };
});
note('a missing library is reported in the status bar', missing.says);

// 5. multiple mode: Insert resolves with the whole array and onPick runs per asset.
const multi = await p.evaluate(async () => {
  const ed = window.__probe;
  const real = window.AuroraFM;
  const a1 = { type: 'image', src: 'https://example.com/one.png' };
  const a2 = { type: 'image', src: 'https://example.com/two.png' };
  window.AuroraFM = { open: function () { return Promise.resolve([a1, a2]); } };
  const picks = [];
  await new Promise(res => {
    ed.openFileManager({ mode: 'any', multiple: true,
      onPick: function (u, a) { picks.push({ u, a }); if (picks.length === 2) res(); },
      onCancel: function () { res(); } });
  });
  window.AuroraFM = real;
  return { n: picks.length, urls: picks.map(x => x.u), assets: picks.every(x => x.a === a1 || x.a === a2) };
});
note('multiple mode calls onPick once per asset', JSON.stringify(multi.urls) === JSON.stringify(['https://example.com/one.png', 'https://example.com/two.png']) && multi.assets, JSON.stringify(multi));

// 6. In the stacked manager, the close button (onSelect null) cancels, not picks.
const closeX = await p.evaluate(async () => {
  const ed = window.__probe;
  const real = window.AuroraFM;
  let mountOpts = null;
  window.AuroraFM = { open: function () { return Promise.resolve(null); }, mount: function (host, o) { mountOpts = o; return { getSelection: () => [], destroy() { window.__fmDestroyed = true; }, on() {} }; } };
  const imgModal = ed.openModal('image', {});
  await new Promise(r => setTimeout(r, 300));
  let pick = false, cancel = false;
  const done = new Promise(res => {
    ed.openFileManager({ mode: 'image', onPick: function () { pick = true; res(); }, onCancel: function () { cancel = true; res(); } });
  });
  await new Promise(r => setTimeout(r, 500));
  if (mountOpts && mountOpts.onSelect) mountOpts.onSelect(null);
  await done;
  await new Promise(r => setTimeout(r, 300));
  window.AuroraFM = real;
  imgModal.close();
  await new Promise(r => setTimeout(r, 300));
  return { pick, cancel, destroyed: window.__fmDestroyed === true };
});
note('closing the stacked manager cancels and destroys it', closeX.cancel && !closeX.pick && closeX.destroyed, JSON.stringify(closeX));

// 7. The editor's dialog button reset must not reach an embedded manager. AuroraFM styles its own
//    toolbar, and the dialog's generic `button:not(...)` rule would otherwise win on specificity and
//    repaint every control inside the manager (height, padding, radius and hover).
const leak = await p.evaluate(() => {
  const dlg = document.createElement('dialog');
  dlg.className = 'aurora-dialog aurora-theme-light';
  dlg.innerHTML = '<div class="aurora-dialog-box"><div class="aurora-dialog-body">'
    + '<div class="aurora-fm-host"><div class="fm"><div class="fm-toolbar">'
    + '<button id="fm-btn" type="button">x</button></div></div></div>'
    + '<button id="ed-btn" type="button">y</button></div></div>';
  document.body.appendChild(dlg);
  dlg.showModal();
  const fm = getComputedStyle(document.getElementById('fm-btn'));
  const ed = getComputedStyle(document.getElementById('ed-btn'));
  const out = { fmRadius: fm.borderRadius, fmPadding: fm.padding, edRadius: ed.borderRadius, edPadding: ed.padding };
  dlg.close();
  dlg.remove();
  return out;
});
note('the dialog button style does not leak into an embedded AuroraFM',
  leak.fmPadding !== '5px 12px' && leak.fmRadius !== '4px'
    && leak.edPadding === '5px 12px' && leak.edRadius === '4px', JSON.stringify(leak));

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS openFileManager uses AuroraFM' : 'FAIL openFileManager');
await b.close(); process.exit(ok ? 0 : 1);
