// Embedding in a CMS: the host stylesheet targets bare elements (input, button, dialog, div) plus the
// editor's own classes with an id, and is exercised both after and before the editor's stylesheet. Dialog form fields are
// meant to take that form styling, so the isolation layer must keep the dialog and the image
// resize chrome usable without pinning the fields to the editor's own skin.
//
// AD_BROWSER picks the engine, like test/cross-browser.mjs: chromium (default), firefox or webkit.
// The cascade-layer behaviour is the same in all three, so CI's cross-browser job covers it; a
// local run without that engine installed skips instead of failing.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium, firefox, webkit } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = process.env.AD_BROWSER || 'chromium';
const engines = { chromium, firefox, webkit };
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const distPageFile = path.join(ROOT, '_css-isolation-dist.html');
fs.writeFileSync(distPageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>dist isolation</title>
<link rel="stylesheet" href="/dist/auroradocs.min.css">
<style>input:not([type=checkbox]), select, textarea { height: 48px !important; padding: 12px !important; border: 8px solid #ff0000 !important; background: #ffff00 !important; }</style>
</head><body><div id="host"><p>One</p></div><div id="host2"><p>Two</p></div>
<script src="/dist/auroradocs.min.js"></script>
<script>
window.ready = Promise.all(['#host', '#host2'].map(function (sel) {
  return AuroraDocs.create(sel, { iconPath: '/icons/', langPath: '/lang/', dialog: { engine: 'native' } });
})).then(function (eds) { window.eds = eds; window.readyEd = true; return eds; });
</script></body></html>`);

const pageFile = path.join(ROOT, '_css-isolation-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>css isolation</title>
<link rel="stylesheet" href="/css/auroradocs.css">
<style id="host-css">
  /* A stand-in for a CMS stylesheet, loaded after the editor's. */
  input:not([type=checkbox]), select, textarea { height: 48px !important; padding: 12px !important; border: 8px solid #ff0000 !important; background: #ffff00 !important; font-size: 22px !important; text-transform: uppercase !important; }
  button { text-transform: uppercase; letter-spacing: 3px; font-size: 20px; }
  #cms .aurora-img-overlay { display: none; position: static; border: 0; }
  #cms div { position: relative; }
</style>
<style id="host-dialog-hide">
  dialog { display: none; }
</style></head><body>
<div id="cms"><div id="host"><p>Body</p></div></div>
<script src="/js/auroradocs.js"></script><script src="/js/aurora-format.js"></script><script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-tables.js"></script><script src="/js/aurora-col-resize.js"></script><script src="/js/aurora-search.js"></script><script src="/js/aurora-ui.js"></script>
<script src="/js/aurora-modals.js"></script><script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script><script src="/js/aurora-image-resize.js"></script>
<script>
window.ready = AuroraDocs.create('#host', { id: 'cssIsolation', iconPath: '/icons/', langPath: '/lang/', dialog: { engine: 'native' } })
  .then(function (ed) { window.ed = ed; window.readyEd = true; return ed; });
</script></body></html>`);

const options = ENGINE === 'chromium'
  ? { executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] }
  : {};
let b;
try {
  b = await engines[ENGINE].launch(options);
} catch (err) {
  if (ENGINE !== 'chromium' && /Executable doesn't exist/i.test(String(err))) {
    console.log('SKIP ' + ENGINE + ' is not installed (npx playwright install ' + ENGINE + ')');
    process.exit(0);
  }
  throw err;
}
const ctx = await b.newContext({ viewport: { width: 1000, height: 700 } });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_css-isolation-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.readyEd, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const dialog = await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<p><img alt="Isolated" src="/icons/bold.svg" width="120" height="120"></p>');
    ed.openModal('image', { target: ed.editable.querySelector('img') });
    const d = document.querySelector('dialog.aurora-dialog[open]');
    const input = d.querySelector('.aurora-field input[type="text"]');
    const select = d.querySelector('.aurora-field select');
    const btn = d.querySelector('.aurora-primary');
    const cs = getComputedStyle(input);
    const bs = getComputedStyle(btn);
    return {
      dialogDisplay: getComputedStyle(d).display,
      height: cs.height,
      borderTop: cs.borderTopWidth,
      background: cs.backgroundColor,
      fontSize: cs.fontSize,
      transform: cs.textTransform,
      buttonTransform: bs.textTransform,
      buttonShadow: bs.boxShadow,
      hook: input.classList.contains('aurora-field-input') && select.classList.contains('aurora-field-input')
    };
  });

  check('the dialog is not hidden by a host dialog rule', dialog.dialogDisplay === 'block', dialog.dialogDisplay);
  check('a dialog field takes the host height, so the CMS form style applies', parseFloat(dialog.height) >= 48, dialog.height);
  check('a dialog field takes the host 8px border', dialog.borderTop === '8px', dialog.borderTop);
  check('a dialog field takes the host background', /255,\s*255,\s*0/.test(dialog.background), dialog.background);
  check('a dialog field takes the host font size', parseFloat(dialog.fontSize) >= 22, dialog.fontSize);
  check('a dialog field takes the host upper-casing', dialog.transform === 'uppercase', dialog.transform);
  check('dialog buttons are not upper-cased or letter-spaced', dialog.buttonTransform === 'none' && dialog.buttonShadow === 'none', JSON.stringify(dialog));
  check('every field control carries the aurora-field-input hook', dialog.hook === true, JSON.stringify(dialog));

  // Registry sweep: every built-in dialog builds its controls through the shared hook, not only the
  // image dialog above. The sweep opens each one, so a new dialog that forgets it fails here.
  const sweep = await p.evaluate(async () => {
    const ed = window.ed;
    ed.closeModals();
    await new Promise((resolve) => setTimeout(resolve, 250));
    const out = [];
    for (const type of ['link', 'video', 'audio', 'table', 'help', 'about']) {
      ed.openModal(type);
      await new Promise((resolve) => setTimeout(resolve, 40));
      const open = document.querySelectorAll('dialog.aurora-dialog[open]');
      const d = open[open.length - 1];
      const controls = d ? Array.from(d.querySelectorAll('.aurora-dialog-body input, .aurora-dialog-body select, .aurora-dialog-body textarea')) : [];
      out.push({ type, controls: controls.length, unmarked: controls.filter((c) => !c.classList.contains('aurora-field-input')).length });
      if (d) d.querySelector('.aurora-close').click();
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    return out;
  });
  const swept = sweep.filter((entry) => entry.controls > 0);
  check('several built-in dialogs expose fields to the sweep', swept.length >= 3, JSON.stringify(sweep));
  check('every control in every swept dialog carries the hook', sweep.every((entry) => entry.unmarked === 0), JSON.stringify(sweep));

  // A plugin may build its form after the builder returns (the Templates picker does). The body
  // observer has to pick those controls up without the plugin calling a marking API.
  const late = await p.evaluate(async () => {
    const ed = window.ed;
    ed.openModal('link');
    await new Promise((resolve) => setTimeout(resolve, 40));
    const open = document.querySelectorAll('dialog.aurora-dialog[open]');
    const d = open[open.length - 1];
    const box = document.createElement('div');
    const input = document.createElement('input');
    input.type = 'text';
    input.value = 'late';
    box.appendChild(input);
    d.querySelector('.aurora-dialog-body').appendChild(box);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const hooked = input.classList.contains('aurora-field-input');
    d.querySelector('.aurora-close').click();
    await new Promise((resolve) => setTimeout(resolve, 250));
    return { hooked };
  });
  check('a control added after the dialog builder carries the hook', late.hooked === true, JSON.stringify(late));

  // Chrome harness: a host's bare `input` rule must not resize or recolour the editor's own search
  // bar, which the isolation layer re-asserts with higher specificity and !important.
  const chromeBar = await p.evaluate(() => {
    window.ed.openSearch('needle');
    const input = document.querySelector('.aurora-search-bar input:not([type="checkbox"])');
    if (!input) return { missing: true };
    const cs = getComputedStyle(input);
    return { height: cs.height, borderTop: cs.borderTopWidth, transform: cs.textTransform, fontSize: cs.fontSize };
  });
  check('the editor search bar keeps its own size under a hostile host input rule',
    !chromeBar.missing && parseFloat(chromeBar.height) !== 48 && chromeBar.borderTop === '1px' && chromeBar.transform === 'none', JSON.stringify(chromeBar));

  // dialog: { formStyles: 'editor' } pins the editor's skin even with that hostile sheet loaded.
  const pinned = await p.evaluate(async () => {
    window.ed.closeModals();
    // The previous dialog animates out; wait for it to leave before opening the pinned one.
    await new Promise((resolve) => setTimeout(resolve, 300));
    const ed = window.ed;
    ed.openModal('image', { target: ed.editable.querySelector('img'), dialog: { formStyles: 'editor' } });
    const open = document.querySelectorAll('dialog.aurora-dialog[open]');
    const d = open[open.length - 1];
    const input = d.querySelector('.aurora-field input[type="text"]');
    const cs = getComputedStyle(input);
    // The opt-out covers a plugin field too, not only the built-in .aurora-field markup.
    const wrap = document.createElement('div');
    wrap.className = 'ad-form-builder';
    wrap.innerHTML = '<input class="ad-form-input" type="text" value="p">';
    d.querySelector('.aurora-dialog-body').appendChild(wrap);
    const plugin = getComputedStyle(wrap.querySelector('input'));
    return {
      classed: d.classList.contains('aurora-form-styles-editor'),
      height: cs.height, borderTop: cs.borderTopWidth, background: cs.backgroundColor,
      transform: cs.textTransform, fontSize: cs.fontSize,
      pluginBorder: plugin.borderTopWidth, pluginBackground: plugin.backgroundColor, pluginTransform: plugin.textTransform
    };
  });
  check('formStyles: editor marks the dialog', pinned.classed === true, JSON.stringify(pinned));
  check('formStyles: editor keeps the editor height and border', parseFloat(pinned.height) < 48 && pinned.borderTop === '1px', JSON.stringify(pinned));
  check('formStyles: editor keeps the editor colours and casing',
    /255,\s*255,\s*255/.test(pinned.background) && pinned.transform === 'none' && parseFloat(pinned.fontSize) < 22, JSON.stringify(pinned));
  check('formStyles: editor also pins a plugin dialog field',
    pinned.pluginBorder === '1px' && /255,\s*255,\s*255/.test(pinned.pluginBackground) && pinned.pluginTransform === 'none', JSON.stringify(pinned));
  // Changing the option restyles the dialog that is already open, on both engines.
  const live = await p.evaluate(async () => {
    const ed = window.ed;
    ed.setDialogFormStyles('host');
    await new Promise((resolve) => setTimeout(resolve, 30));
    const d = document.querySelector('dialog.aurora-dialog[open]');
    const cs = getComputedStyle(d.querySelector('.aurora-field input[type="text"]'));
    const released = !d.classList.contains('aurora-form-styles-editor') && /255,\s*255,\s*0/.test(cs.backgroundColor);
    ed.setDialogFormStyles('editor');
    await new Promise((resolve) => setTimeout(resolve, 30));
    const pinned = d.classList.contains('aurora-form-styles-editor') && /255,\s*255,\s*255/.test(cs.backgroundColor);
    return { released, pinned };
  });
  check('setDialogFormStyles restyles an open dialog both ways', live.released && live.pinned, JSON.stringify(live));
  await p.evaluate(async () => {
    // Leave the editor-wide option at its default: the next cases open dialogs without their own
    // options and check that the host sheet still wins.
    window.ed.setDialogFormStyles('host');
    window.ed.closeModals();
    await new Promise((resolve) => setTimeout(resolve, 300));
  });

  const chrome = await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<p><img alt="Handles" src="/icons/bold.svg" width="120" height="120"></p>');
    ed.editable.querySelector('img').click();
    const ov = document.querySelector('.aurora-img-overlay');
    const res = document.querySelector('.aurora-img-resize');
    const rot = document.querySelector('.aurora-img-rotate');
    if (!ov) return { missing: true };
    const o = getComputedStyle(ov), r = getComputedStyle(res);
    return {
      display: o.display,
      position: o.position,
      borderWidth: o.borderTopWidth,
      handleDisplay: r.display,
      handleWidth: r.width,
      rotateVisible: !!rot && getComputedStyle(rot).display !== 'none',
      hidden: ov.hidden
    };
  });

  check('the image overlay is visible despite a host .aurora-img-overlay rule', chrome.display === 'block' && chrome.hidden === false, JSON.stringify(chrome));
  check('the overlay stays absolutely positioned', chrome.position === 'absolute', chrome.position);
  check('the overlay keeps its dashed frame', parseFloat(chrome.borderWidth) >= 2, chrome.borderWidth);
  check('the resize handle is visible and 14px', chrome.handleDisplay === 'block' && chrome.handleWidth === '14px', JSON.stringify(chrome));
  check('the rotate handle is visible', chrome.rotateVisible === true, JSON.stringify(chrome));

  // A host sheet that loads BEFORE the editor's. Its rules are unlayered and only zero-specificity
  // (`:where`), so they would tie with the editor's old :where defaults and lose on order; the
  // editor's defaults live in a cascade layer now, which any unlayered declaration outranks.
  const hostFirst = await p.evaluate(() => {
    const ed = window.ed;
    // The !important sheet from the first case would outrank everything; this case is about order.
    document.getElementById('host-css').disabled = true;
    const link = document.querySelector('link[rel="stylesheet"]');
    const sheet = document.createElement('style');
    sheet.id = 'host-first';
    sheet.textContent = ':where(input:not([type=checkbox]):not([type=radio])), :where(select), :where(textarea) { height: 34px; min-height: 0; padding: 3px; border: 0; background: rgb(0, 0, 128); color: rgb(255, 255, 255); font-size: 12px; text-transform: lowercase; }' +
      ' :where(.aurora-field) { grid-template-columns: 90px 120px; }' +
      ' :where(.aurora-field-check) { grid-column: 1; }' +
      ' :where(input[type=checkbox]) { width: 24px; height: 24px; margin: 3px; flex: 0 0 auto; }' +
      ' :where(.aurora-field-row > input) { flex: 0 0 90px; }';
    document.head.insertBefore(sheet, link);
    const precedes = !!(link.compareDocumentPosition(sheet) & Node.DOCUMENT_POSITION_PRECEDING);
    ed.setHTML('<p><img alt="Order" src="/icons/bold.svg" width="120" height="120"></p>');
    ed.openModal('image', { target: ed.editable.querySelector('img') });
    const open = document.querySelectorAll('dialog.aurora-dialog[open]');
    const d = open[open.length - 1];
    const cs = getComputedStyle(d.querySelector('.aurora-field input[type="text"]'));
    const fc = getComputedStyle(d.querySelector('.aurora-field'));
    const kc = getComputedStyle(d.querySelector('.aurora-field-check'));
    const k = getComputedStyle(d.querySelector('.aurora-field-check input'));
    const r = getComputedStyle(d.querySelector('.aurora-field-row input'));
    return {
      precedes,
      gridColumns: fc.gridTemplateColumns,
      checkColumn: kc.gridColumnStart,
      checkWidth: k.width,
      checkHeight: k.height,
      checkMargin: k.marginTop,
      rowWidth: r.width,
      rowFlexGrow: r.flexGrow,
      height: cs.height,
      borderTop: cs.borderTopWidth,
      padding: cs.paddingTop,
      background: cs.backgroundColor,
      color: cs.color,
      fontSize: cs.fontSize,
      transform: cs.textTransform
    };
  });

  check('the host stylesheet precedes the editor stylesheet', hostFirst.precedes === true, JSON.stringify(hostFirst));
  check('a first-loaded host rule sets the dialog field height and padding', hostFirst.height === '34px' && hostFirst.padding === '3px', JSON.stringify(hostFirst));
  check('a first-loaded host rule drops the editor border', hostFirst.borderTop === '0px', hostFirst.borderTop);
  check('a first-loaded host rule sets the dialog field background and colour', /0,\s*0,\s*128/.test(hostFirst.background) && /255,\s*255,\s*255/.test(hostFirst.color), JSON.stringify(hostFirst));
  check('a first-loaded host rule sets the dialog field font and upper/lower-casing', parseFloat(hostFirst.fontSize) === 12 && hostFirst.transform === 'lowercase', JSON.stringify(hostFirst));
  check('a first-loaded host rule sets the label column width', hostFirst.gridColumns === '90px 120px', hostFirst.gridColumns);
  check('a first-loaded host rule moves the checkbox out of the label column', hostFirst.checkColumn === '1', hostFirst.checkColumn);
  check('a first-loaded host rule sizes and spaces a dialog checkbox', hostFirst.checkWidth === '24px' && hostFirst.checkHeight === '24px' && hostFirst.checkMargin === '3px', JSON.stringify(hostFirst));
  check('a first-loaded host rule sets a field-row input width through flex', hostFirst.rowWidth === '90px' && hostFirst.rowFlexGrow === '0', JSON.stringify({ width: hostFirst.rowWidth, grow: hostFirst.rowFlexGrow }));

  // The same dialog rendered inside the .aurora root (an inline panel, or a host mounting it there)
  // must take the host form styles too. The probe sheet is a bare-element, non-important CMS rule
  // placed BEFORE the editor stylesheet, so only zero-specificity editor defaults let it through;
  // the narrow viewport and coarse pointer turn on the mobile and touch field rules as well.
  await p.setViewportSize({ width: 600, height: 700 });
  // Touch emulation is what makes (pointer: coarse) match in Chromium; setEmulatedMedia does not.
  const coarseEmulated = ENGINE === 'chromium';
  if (coarseEmulated) {
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  }
  const embedded = await p.evaluate(() => {
    document.getElementById('host-css').disabled = true;
    const firstSheet = document.getElementById('host-first');
    if (firstSheet) firstSheet.remove();
    const probe = document.createElement('style');
    probe.textContent = 'dialog input, dialog select, dialog textarea { height: 26px; min-height: 0; padding: 1px; border: 0; background: rgb(0, 128, 0); font-size: 11px; text-transform: lowercase; }';
    document.head.insertBefore(probe, document.querySelector('link[rel="stylesheet"]'));
    const d = document.createElement('dialog');
    d.className = 'aurora-dialog aurora-theme-light';
    d.open = true;
    d.innerHTML = '<div class="aurora-dialog-box"><div class="aurora-dialog-body">' +
      '<div class="aurora-field"><label>Field</label><input type="text" value="x"></div>' +
      '<div class="aurora-field-row"><input type="text" value="y"><select><option>a</option></select></div>' +
      '</div></div>';
    window.ed.root.appendChild(d);
    const f = getComputedStyle(d.querySelector('.aurora-field input'));
    const r = getComputedStyle(d.querySelector('.aurora-field-row input'));
    const s = getComputedStyle(d.querySelector('.aurora-field-row select'));
    return {
      coarse: matchMedia('(pointer: coarse)').matches,
      narrow: matchMedia('(max-width: 640px)').matches,
      inRoot: !!d.closest('.aurora'),
      display: getComputedStyle(d).display,
      height: f.height, minHeight: f.minHeight, borderTop: f.borderTopWidth,
      background: f.backgroundColor, fontSize: f.fontSize, transform: f.textTransform,
      rowBackground: r.backgroundColor, rowHeight: r.height,
      selectBackground: s.backgroundColor, selectHeight: s.height
    };
  });

  check('the dialog is rendered inside the .aurora root', embedded.inRoot === true, JSON.stringify(embedded));
  check('an embedded dialog is not hidden by a host dialog rule', embedded.display === 'block', embedded.display);
  check('an embedded dialog field takes the host height, not the touch minimum', embedded.height === '26px' && embedded.minHeight === '0px', JSON.stringify(embedded));
  check('an embedded dialog field takes the host font size, not the mobile 16px', parseFloat(embedded.fontSize) === 11, embedded.fontSize);
  check('an embedded dialog field takes the host background and border', /0,\s*128,\s*0/.test(embedded.background) && embedded.borderTop === '0px', JSON.stringify(embedded));
  check('an embedded dialog field takes the host text-transform', embedded.transform === 'lowercase', embedded.transform);
  check('an embedded field-row input and select take the host form style', /0,\s*128,\s*0/.test(embedded.rowBackground) && /0,\s*128,\s*0/.test(embedded.selectBackground) && embedded.rowHeight === '26px' && embedded.selectHeight === '26px', JSON.stringify(embedded));
  check('the narrow viewport is active', embedded.narrow === true, JSON.stringify(embedded));
  check('the coarse pointer rules are active (or emulation is unavailable on this engine)',
    embedded.coarse === true || !coarseEmulated, JSON.stringify({ coarse: embedded.coarse, emulated: coarseEmulated }));

  // Plugin dialog fields: the forms builder, the map search and the coordinate boxes carry their
  // own classes, so their skins moved into aurora.fields with the built-in ones.
  await p.setViewportSize({ width: 1000, height: 700 });
  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => window.readyEd, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);
  const pluginFields = await p.evaluate(() => {
    document.getElementById('host-css').disabled = true;
    const host = document.createElement('style');
    host.id = 'host-plugin';
    host.textContent = 'input { height: 30px; min-height: 0; padding: 2px; border: 0; background: rgb(0, 128, 0); color: rgb(255, 255, 255); font-size: 12px; }';
    document.head.appendChild(host);
    const d = document.createElement('dialog');
    d.className = 'aurora-dialog aurora-theme-light';
    d.open = true;
    d.innerHTML = '<div class="aurora-dialog-box"><div class="aurora-dialog-body">' +
      '<div class="ad-form-builder"><input class="ad-form-input" type="text" value="x"></div>' +
      '<div class="osm-map-find-box"><input type="text" value="y"></div>' +
      '</div></div>';
    document.body.appendChild(d);
    const a = getComputedStyle(d.querySelector('.ad-form-input'));
    const m = getComputedStyle(d.querySelector('.osm-map-find-box input'));
    return {
      formHeight: a.height, formBorder: a.borderTopWidth, formBackground: a.backgroundColor, formFont: a.fontSize,
      mapHeight: m.height, mapBorder: m.borderTopWidth, mapBackground: m.backgroundColor
    };
  });
  check('a host form rule restyles the forms builder field',
    pluginFields.formHeight === '30px' && pluginFields.formBorder === '0px' && /0,\s*128,\s*0/.test(pluginFields.formBackground) && parseFloat(pluginFields.formFont) === 12,
    JSON.stringify(pluginFields));
  check('a host form rule restyles the map search field',
    pluginFields.mapHeight === '30px' && pluginFields.mapBorder === '0px' && /0,\s*128,\s*0/.test(pluginFields.mapBackground),
    JSON.stringify(pluginFields));

  // The documented layer-order fix, and the caveat it fixes. Both load the host sheet BEFORE the
  // editor's, wrapped in `@layer cms`.
  const caveat = await p.evaluate(() => {
    for (const id of ['host-plugin', 'host-layer', 'host-layer-fix']) {
      const old = document.getElementById(id); if (old) old.remove();
    }
    const host = document.createElement('style');
    host.id = 'host-layer';
    host.textContent = '@layer cms { input { height: 30px; background: rgb(0, 0, 128); border: 0; } }';
    document.head.insertBefore(host, document.querySelector('link[rel="stylesheet"]'));
    const d = document.createElement('dialog');
    d.className = 'aurora-dialog aurora-theme-light';
    d.open = true;
    d.innerHTML = '<div class="aurora-dialog-box"><div class="aurora-dialog-body">' +
      '<div class="aurora-field"><label>Field</label><input type="text" value="x"></div></div></div>';
    document.body.appendChild(d);
    const cs = getComputedStyle(d.querySelector('.aurora-field input'));
    return { background: cs.backgroundColor, borderTop: cs.borderTopWidth };
  });
  check('a host layer declared before aurora.fields loses (the documented caveat)',
    /255,\s*255,\s*255/.test(caveat.background) && caveat.borderTop === '1px', JSON.stringify(caveat));

  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => window.readyEd, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);
  const fixed = await p.evaluate(() => {
    document.getElementById('host-css').disabled = true;
    const host = document.createElement('style');
    host.id = 'host-layer-fix';
    host.textContent = '@layer aurora.fields, cms; @layer cms { input { height: 30px; background: rgb(0, 0, 128); border: 0; } }';
    document.head.insertBefore(host, document.querySelector('link[rel="stylesheet"]'));
    const d = document.createElement('dialog');
    d.className = 'aurora-dialog aurora-theme-light';
    d.open = true;
    d.innerHTML = '<div class="aurora-dialog-box"><div class="aurora-dialog-body">' +
      '<div class="aurora-field"><label>Field</label><input type="text" value="x"></div></div></div>';
    document.body.appendChild(d);
    const cs = getComputedStyle(d.querySelector('.aurora-field input'));
    return { background: cs.backgroundColor, borderTop: cs.borderTopWidth };
  });
  check('the documented @layer aurora.fields, cms fix makes a layered host rule win',
    /0,\s*0,\s*128/.test(fixed.background) && fixed.borderTop === '0px', JSON.stringify(fixed));

  // Contrast guard: the editor's own field defaults (the label and the control text) stay readable
  // in the light and dark themes, so a dialog with no host form CSS is still usable.
  const contrast = await p.evaluate(() => {
    document.getElementById('host-css').disabled = true;
    for (const id of ['host-plugin', 'host-layer', 'host-layer-fix']) {
      const old = document.getElementById(id); if (old) old.remove();
    }
    const lum = (color) => {
      const [r, g, b] = (color.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map((v) => {
        v = Number(v) / 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a, b) => {
      const [hi, lo] = lum(a) > lum(b) ? [lum(a), lum(b)] : [lum(b), lum(a)];
      return (hi + 0.05) / (lo + 0.05);
    };
    const out = {};
    for (const theme of ['light', 'dark', 'hc']) {
      const d = document.createElement('dialog');
      d.className = 'aurora-dialog aurora-theme-' + theme;
      d.open = true;
      d.innerHTML = '<div class="aurora-dialog-box"><div class="aurora-dialog-body">' +
        '<div class="aurora-field"><label>Field</label><input type="text" value="x"></div></div></div>';
      document.body.appendChild(d);
      const input = getComputedStyle(d.querySelector('input'));
      const label = getComputedStyle(d.querySelector('label'));
      // getComputedStyle is live: read the values before the dialog leaves the document.
      const colors = { text: input.color, background: input.backgroundColor, label: label.color };
      d.remove();
      out[theme] = {
        text: Number(ratio(colors.text, colors.background).toFixed(2)),
        label: Number(ratio(colors.label, colors.background).toFixed(2)),
        colors
      };
    }
    return out;
  });
  for (const theme of ['light', 'dark', 'hc']) {
    check('field text keeps 4.5:1 contrast in the ' + theme + ' theme',
      contrast[theme].text >= 4.5, JSON.stringify(contrast[theme]));
    check('field labels keep 4.5:1 contrast in the ' + theme + ' theme',
      contrast[theme].label >= 4.5, JSON.stringify(contrast[theme]));
  }

  // The built bundle and stylesheet, not the source files: a minifier that drops the layer would
  // pass every source check above and fail here. Two editors on one page also prove the shared
  // layer order does not make the first dialog win over the second.
  await p.goto(BASE + '/_css-isolation-dist.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.readyEd, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);
  const distDialog = await p.evaluate(async () => {
    const out = [];
    for (const ed of window.eds) {
      ed.openModal('link');
      await new Promise((resolve) => setTimeout(resolve, 40));
      const open = document.querySelectorAll('dialog.aurora-dialog[open]');
      const d = open[open.length - 1];
      const input = d.querySelector('.aurora-dialog-body input');
      const cs = getComputedStyle(input);
      out.push({
        background: cs.backgroundColor, borderTop: cs.borderTopWidth, height: cs.height,
        hook: input.classList.contains('aurora-field-input'),
        layers: document.querySelectorAll('dialog.aurora-no-layers').length, supported: CSS.supports('background', 'revert-layer')
      });
    }
    return out;
  });
  check('the built stylesheet leaves dialog fields to the host',
    distDialog.every((d) => /255,\s*255,\s*0/.test(d.background) && d.borderTop === '8px'), JSON.stringify(distDialog));
  check('the built script marks dialog fields and detects layers',
    distDialog.every((d) => d.hook && d.layers === (d.supported ? 0 : 2)), JSON.stringify(distDialog));
  check('two editors on one page each keep the host field style', distDialog.length === 2, JSON.stringify(distDialog));

  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
  fs.unlinkSync(distPageFile);
}

console.log(`${ok}/${total} css isolation checks pass`);
process.exit(ok === total ? 0 : 1);
