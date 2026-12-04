// Embedding in a CMS: the host stylesheet loads after the editor's and targets bare elements
// (input, button, dialog, div) plus the editor's own classes with an id. The editor's isolation
// layer must keep dialog fields and the image resize chrome usable.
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
  dialog { display: none; }
  #cms .aurora-img-overlay { display: none; position: static; border: 0; }
  #cms div { position: relative; }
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
  check('a dialog field keeps the editor height, not the host 48px', parseFloat(dialog.height) < 40, dialog.height);
  check('a dialog field keeps a 1px border, not the host 8px red', dialog.borderTop === '1px', dialog.borderTop);
  check('a dialog field keeps its own background', !/255,\s*255,\s*0/.test(dialog.background), dialog.background);
  check('a dialog field keeps its own font size', parseFloat(dialog.fontSize) < 18, dialog.fontSize);
  check('a dialog field is not upper-cased by the host', dialog.transform === 'none', dialog.transform);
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
  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} css isolation checks pass`);
process.exit(ok === total ? 0 : 1);
