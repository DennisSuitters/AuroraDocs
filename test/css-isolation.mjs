// Embedding in a CMS: the host stylesheet loads after the editor's and targets bare elements
// (input, button, dialog, div) plus the editor's own classes with an id. Dialog form fields are
// meant to take that form styling, so the isolation layer must keep the dialog and the image
// resize chrome usable without pinning the fields to the editor's own skin.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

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
<script src="/js/aurora-tables.js"></script><script src="/js/aurora-col-resize.js"></script><script src="/js/aurora-ui.js"></script>
<script src="/js/aurora-modals.js"></script><script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script><script src="/js/aurora-image-resize.js"></script>
<script>
window.ready = AuroraDocs.create('#host', { id: 'cssIsolation', iconPath: '/icons/', langPath: '/lang/', dialog: { engine: 'native' } })
  .then(function (ed) { window.ed = ed; window.readyEd = true; return ed; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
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
      buttonShadow: bs.boxShadow
    };
  });

  check('the dialog is not hidden by a host dialog rule', dialog.dialogDisplay === 'block', dialog.dialogDisplay);
  check('a dialog field takes the host height, so the CMS form style applies', parseFloat(dialog.height) >= 48, dialog.height);
  check('a dialog field takes the host 8px border', dialog.borderTop === '8px', dialog.borderTop);
  check('a dialog field takes the host background', /255,\s*255,\s*0/.test(dialog.background), dialog.background);
  check('a dialog field takes the host font size', parseFloat(dialog.fontSize) >= 22, dialog.fontSize);
  check('a dialog field takes the host upper-casing', dialog.transform === 'uppercase', dialog.transform);
  check('dialog buttons are not upper-cased or letter-spaced', dialog.buttonTransform === 'none' && dialog.buttonShadow === 'none', JSON.stringify(dialog));

  const chrome = await p.evaluate(() => {
    const ed = window.ed;
    document.querySelector('dialog.aurora-dialog[open] .aurora-close').click();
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

  // The same dialog rendered inside the .aurora root (an inline panel, or a host mounting it there)
  // must take the host form styles too. The probe sheet is a bare-element, non-important CMS rule
  // placed BEFORE the editor stylesheet, so only zero-specificity editor defaults let it through;
  // the narrow viewport and coarse pointer turn on the mobile and touch field rules as well.
  await p.setViewportSize({ width: 600, height: 700 });
  // Touch emulation is what makes (pointer: coarse) match in Chromium; setEmulatedMedia does not.
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  const embedded = await p.evaluate(() => {
    document.getElementById('host-css').disabled = true;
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
  check('the narrow viewport and coarse pointer rules are active', embedded.narrow === true && embedded.coarse === true, JSON.stringify({ narrow: embedded.narrow, coarse: embedded.coarse }));
  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} css isolation checks pass`);
process.exit(ok === total ? 0 : 1);
