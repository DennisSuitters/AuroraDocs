// Fullscreen on a phone: the toolbar folds to a grip until the editor is touched, a wider window
// brings it back, a browser print leaves fullscreen and returns to it, and leaving the mode takes
// the fold off the page.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const probeFile = path.join(ROOT, '_fullscreen-phone-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>fullscreen phone</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"><p>Start</p></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script>AuroraDocs.create(document.getElementById("host"), { plugins: [] })' +
  '.then(function (ed) { window.ed = ed; });</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 360, height: 640 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_fullscreen-phone-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 10000 });

  const folded = await p.evaluate(async () => {
    window.ed.toggleFullscreen();
    await new Promise((r) => setTimeout(r, 200));
    const tb = document.querySelector('.aurora-toolbar');
    const btn = tb.querySelector('.aurora-btn');
    return {
      full: document.querySelector('.aurora').classList.contains('aurora-fullscreen'),
      compact: document.querySelector('.aurora').classList.contains('aurora-fs-compact'),
      autoHide: tb.classList.contains('aurora-tb-autohide'),
      shown: tb.classList.contains('aurora-tb-show'),
      // A hidden ancestor leaves the button's own display alone, so count the boxes instead.
      buttonHidden: !btn || btn.getClientRects().length === 0
    };
  });
  check('fullscreen is on', folded.full, JSON.stringify(folded));
  check('a 360 px window folds the toolbar', folded.compact && folded.autoHide && !folded.shown, JSON.stringify(folded));
  check('the toolbar buttons are out of sight until the text is touched', folded.buttonHidden, JSON.stringify(folded));

  const locked = await p.evaluate(() => ({
    html: document.documentElement.style.overflow,
    body: document.body.style.overflow
  }));
  check('the page behind the mode cannot scroll', locked.html === 'hidden' && locked.body === 'hidden',
    JSON.stringify(locked));

  // A real click: the pointer enters the editor, goes down and focuses the text, in that order.
  await p.click('.aurora-editable p');
  await p.waitForTimeout(200);
  const touched = await p.evaluate(() => {
    const tb = document.querySelector('.aurora-toolbar');
    const btn = tb.querySelector('.aurora-btn');
    return { shown: tb.classList.contains('aurora-tb-show'), buttonShown: btn && btn.getClientRects().length > 0 };
  });
  check('touching the editor shows the toolbar again', touched.shown && touched.buttonShown, JSON.stringify(touched));

  await p.click('.aurora-editable p');
  await p.waitForTimeout(200);
  const foldedAgain = await p.evaluate(() => {
    const tb = document.querySelector('.aurora-toolbar');
    return { shown: tb.classList.contains('aurora-tb-show'), height: Math.round(tb.getBoundingClientRect().height) };
  });
  check('a second touch on the text folds the bar again', !foldedAgain.shown && foldedAgain.height <= 14,
    JSON.stringify(foldedAgain));

  await p.setViewportSize({ width: 900, height: 640 });
  await p.evaluate(() => window.dispatchEvent(new Event('resize')));
  await p.waitForTimeout(150);
  const wide = await p.evaluate(() => document.querySelector('.aurora').classList.contains('aurora-fs-compact'));
  check('a wider window brings the whole toolbar back', wide === false, String(wide));

  await p.setViewportSize({ width: 360, height: 640 });
  await p.evaluate(() => window.dispatchEvent(new Event('resize')));
  await p.waitForTimeout(150);
  const narrowAgain = await p.evaluate(() => document.querySelector('.aurora').classList.contains('aurora-fs-compact'));
  check('a narrow window folds it again', narrowAgain === true, String(narrowAgain));

  const printed = await p.evaluate(async () => {
    window.dispatchEvent(new Event('beforeprint'));
    await new Promise((r) => setTimeout(r, 150));
    const left = {
      full: !!window.ed._fullscreen,
      cls: document.querySelector('.aurora').classList.contains('aurora-fullscreen'),
      overflow: document.documentElement.style.overflow
    };
    window.dispatchEvent(new Event('afterprint'));
    await new Promise((r) => setTimeout(r, 150));
    return { left: left, back: !!window.ed._fullscreen, overflow: document.documentElement.style.overflow };
  });
  check('a browser print leaves fullscreen first and lets the page scroll',
    !printed.left.full && !printed.left.cls && printed.left.overflow === '', JSON.stringify(printed));
  check('fullscreen comes back after the print, with the page locked',
    printed.back === true && printed.overflow === 'hidden', JSON.stringify(printed));

  const off = await p.evaluate(async () => {
    window.ed.toggleFullscreen();
    await new Promise((r) => setTimeout(r, 150));
    const tb = document.querySelector('.aurora-toolbar');
    return {
      full: !!window.ed._fullscreen,
      autoHide: tb.classList.contains('aurora-tb-autohide'),
      compact: document.querySelector('.aurora').classList.contains('aurora-fs-compact'),
      overflow: document.documentElement.style.overflow
    };
  });
  check('leaving the mode takes the fold off the page and unlocks it',
    !off.full && !off.autoHide && !off.compact && off.overflow === '', JSON.stringify(off));

  // A real tap on the fullscreen button leaves focus inside the editor, which used to keep the
  // whole bar open and hide the fold.
  const byButton = await p.evaluate(async () => {
    const btn = document.querySelector('[data-cmd="fullscreen"]');
    btn.focus();
    btn.click();
    await new Promise((r) => setTimeout(r, 200));
    const tb = document.querySelector('.aurora-toolbar');
    return {
      full: !!window.ed._fullscreen,
      shown: tb.classList.contains('aurora-tb-show'),
      height: Math.round(tb.getBoundingClientRect().height),
      active: document.activeElement.tagName + '.' + document.activeElement.className
    };
  });
  check('the button that turns the mode on leaves the bar folded',
    byButton.full && !byButton.shown && byButton.height <= 14, JSON.stringify(byButton));

  const gone = await p.evaluate(async () => {
    if (!window.ed._fullscreen) window.ed.toggleFullscreen();
    await new Promise((r) => setTimeout(r, 150));
    window.ed.destroy();
    return { overflow: document.documentElement.style.overflow };
  });
  check('destroying a fullscreen editor unlocks the page', gone.overflow === '', JSON.stringify(gone));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' fullscreen phone checks pass');
process.exit(ok === total ? 0 : 1);
