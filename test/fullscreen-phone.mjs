// Fullscreen on a phone: the toolbar folds to a 44 px grip until the editor is touched, a command
// folds it again, the grip and the exit button stay in reach, a wider window brings it back, a
// browser print leaves fullscreen and returns to it, and leaving the mode takes the fold off the
// page. The last part repeats the selection bar on a touch screen.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
// The folded strip is a 44 px tap target; the 3 px grip line sits in the middle of it.
const FOLDED_TOP = 46;
const FOLDED_BOTTOM = 40;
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
  '<meta name="viewport" content="width=device-width, initial-scale=1">' +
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

  const corners = await p.evaluate(() => {
    const tb = document.querySelector('.aurora-toolbar');
    const g = tb.querySelector('.aurora-fs-grip');
    const x = tb.querySelector('.aurora-fs-exit');
    const box = (n) => n && { w: Math.round(n.getBoundingClientRect().width), h: Math.round(n.getBoundingClientRect().height) };
    return { strip: Math.round(tb.getBoundingClientRect().height), grip: box(g), exit: box(x),
      exitLabel: x && x.getAttribute('aria-label'), exitText: x && x.textContent,
      overlap: !!(g && x && g.getBoundingClientRect().right > x.getBoundingClientRect().left + 1) };
  });
  check('the folded strip is a 44 px tap target', corners.strip >= FOLDED_BOTTOM && corners.strip <= FOLDED_TOP,
    JSON.stringify(corners));
  check('the grip and the exit button each fill their half of the strip',
    corners.grip && corners.exit && corners.grip.h >= 40 && corners.exit.w >= 44 && corners.exit.h >= 44 && !corners.overlap,
    JSON.stringify(corners));
  check('the exit button says what it does', corners.exitLabel === 'Exit fullscreen' && corners.exitText === '×',
    JSON.stringify(corners));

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

  const openBar = await p.evaluate(() => {
    const tb = document.querySelector('.aurora-toolbar');
    const more = tb.querySelector('.aurora-toolbar-more');
    return { height: Math.round(tb.getBoundingClientRect().height),
      fits: tb.scrollWidth <= tb.clientWidth + 1,
      rows: new Set([...tb.querySelectorAll('.aurora-btn')].filter((n) => n.getClientRects().length)
        .map((n) => Math.round(n.getBoundingClientRect().top))).size,
      more: !!more && more.getClientRects().length > 0 };
  });
  check('the open bar on a phone is one row that fits the screen',
    openBar.height <= 60 && openBar.fits && openBar.rows <= 1, JSON.stringify(openBar));
  check('the commands that do not fit wait behind More', openBar.more, JSON.stringify(openBar));

  // A command chosen from the open bar folds it again, so the text keeps the room, and the page
  // does not jump under the writer when the bar shortens.
  const afterCommand = await p.evaluate(async () => {
    const tb = document.querySelector('.aurora-toolbar');
    const ed = document.querySelector('.aurora-editable');
    for (let i = 0; i < 60; i++) {
      const para = document.createElement('p');
      para.textContent = 'Line ' + i + ' of a page long enough to scroll.';
      ed.appendChild(para);
    }
    ed.scrollTop = 120;
    const before = ed.scrollTop;
    const btn = tb.querySelector('[data-cmd="bold"]');
    btn.click();
    await new Promise((r) => setTimeout(r, 200));
    return { shown: tb.classList.contains('aurora-tb-show'), height: Math.round(tb.getBoundingClientRect().height),
      before: before, scroll: ed.scrollTop, full: !!window.ed._fullscreen };
  });
  check('a command folds the bar again and leaves the page where it was',
    !afterCommand.shown && afterCommand.height <= FOLDED_TOP && afterCommand.full && afterCommand.before > 0 &&
    afterCommand.scroll === afterCommand.before, JSON.stringify(afterCommand));

  await p.click('.aurora-editable p');
  await p.waitForTimeout(200);
  const reopened = await p.evaluate(() => document.querySelector('.aurora-toolbar').classList.contains('aurora-tb-show'));
  check('a touch opens the bar again after a command', reopened === true, String(reopened));
  await p.click('.aurora-editable p');
  await p.waitForTimeout(200);
  const foldedAgain = await p.evaluate(() => {
    const tb = document.querySelector('.aurora-toolbar');
    return { shown: tb.classList.contains('aurora-tb-show'), height: Math.round(tb.getBoundingClientRect().height) };
  });
  check('a second touch on the text folds the bar again', !foldedAgain.shown && foldedAgain.height <= FOLDED_TOP,
    JSON.stringify(foldedAgain));

  const grip = await p.evaluate(() => {
    const g = document.querySelector('.aurora-fs-grip');
    return {
      exists: !!g, visible: !!(g && g.getClientRects().length),
      label: g && g.getAttribute('aria-label'), expanded: g && g.getAttribute('aria-expanded')
    };
  });
  check('the folded bar has a grip a reader can tab to', grip.exists && grip.visible &&
    grip.label === 'Show the toolbar' && grip.expanded === 'false', JSON.stringify(grip));

  // The bar holds two focus stops, the grip and the exit button, and focus alone must not open it.
  await p.focus('.aurora-editable');
  await p.keyboard.press('Shift+Tab');
  const cornerFocus = await p.evaluate(() => {
    const tb = document.querySelector('.aurora-toolbar');
    return { active: document.activeElement.className, shown: tb.classList.contains('aurora-tb-show'),
      height: Math.round(tb.getBoundingClientRect().height) };
  });
  check('focus reaches the exit button and leaves the bar folded',
    String(cornerFocus.active).includes('aurora-fs-exit') && !cornerFocus.shown && cornerFocus.height <= FOLDED_TOP,
    JSON.stringify(cornerFocus));

  await p.keyboard.press('Shift+Tab');
  const gripFocus = await p.evaluate(() => {
    const tb = document.querySelector('.aurora-toolbar');
    return { active: document.activeElement.className, shown: tb.classList.contains('aurora-tb-show'),
      height: Math.round(tb.getBoundingClientRect().height) };
  });
  check('focus reaches the grip and leaves the bar folded', String(gripFocus.active).includes('aurora-fs-grip') &&
    !gripFocus.shown && gripFocus.height <= FOLDED_TOP, JSON.stringify(gripFocus));

  await p.keyboard.press('Enter');
  await p.waitForTimeout(150);
  const openedByKey = await p.evaluate(() => {
    const tb = document.querySelector('.aurora-toolbar');
    return { shown: tb.classList.contains('aurora-tb-show'),
      height: Math.round(tb.getBoundingClientRect().height),
      active: document.activeElement.getAttribute('data-cmd') };
  });
  check('Enter on the grip opens the bar and reaches a command', openedByKey.shown &&
    openedByKey.height > FOLDED_TOP && !!openedByKey.active, JSON.stringify(openedByKey));

  await p.keyboard.press('Escape');
  await p.waitForTimeout(150);
  const closedByKey = await p.evaluate(() => {
    const tb = document.querySelector('.aurora-toolbar');
    return { shown: tb.classList.contains('aurora-tb-show'),
      height: Math.round(tb.getBoundingClientRect().height),
      active: document.activeElement.className };
  });
  check('Escape folds the bar back to the grip', !closedByKey.shown && closedByKey.height <= FOLDED_TOP &&
    String(closedByKey.active).includes('aurora-fs-grip'), JSON.stringify(closedByKey));

  // Alt+F10 is the desktop program gesture for the same trip.
  await p.focus('.aurora-editable');
  await p.keyboard.press('Alt+F10');
  await p.waitForTimeout(150);
  const altF10 = await p.evaluate(() => {
    const tb = document.querySelector('.aurora-toolbar');
    return { shown: tb.classList.contains('aurora-tb-show'),
      active: document.activeElement.getAttribute('data-cmd') };
  });
  check('Alt+F10 opens the folded bar and puts the keyboard on it', altF10.shown && !!altF10.active,
    JSON.stringify(altF10));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(150);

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

  // A phone held sideways is short, not narrow: the fold follows the visible area, not the width.
  await p.setViewportSize({ width: 640, height: 360 });
  await p.evaluate(() => window.dispatchEvent(new Event('resize')));
  await p.waitForTimeout(150);
  const landscape = await p.evaluate(() => document.querySelector('.aurora').classList.contains('aurora-fs-compact'));
  check('a landscape phone folds the bar too', landscape === true, String(landscape));
  await p.setViewportSize({ width: 360, height: 640 });
  await p.evaluate(() => window.dispatchEvent(new Event('resize')));
  await p.waitForTimeout(150);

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

  // A real print of a long document must page, not print one viewport-tall box.
  await p.evaluate(() => {
    const ed = document.querySelector('.aurora-editable');
    for (let i = 0; i < 80; i++) {
      const para = document.createElement('p');
      para.textContent = 'Paragraph ' + i + ' with enough text to fill a line on the printed page.';
      ed.appendChild(para);
    }
  });
  const pdf = await p.pdf({ format: 'A4' });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  check('a real print of a fullscreen editor has more than one page', pages > 1, 'pages ' + pages);

  // The exit button is the way out from the folded bar, with no trip through the More menu.
  await p.click('.aurora-fs-exit');
  await p.waitForTimeout(200);
  const off = await p.evaluate(() => {
    const tb = document.querySelector('.aurora-toolbar');
    return {
      full: !!window.ed._fullscreen,
      autoHide: tb.classList.contains('aurora-tb-autohide'),
      compact: document.querySelector('.aurora').classList.contains('aurora-fs-compact'),
      exit: !!document.querySelector('.aurora-fs-exit'),
      overflow: document.documentElement.style.overflow,
      active: document.activeElement.className
    };
  });
  check('the exit button leaves the mode, takes the fold off the page and unlocks it',
    !off.full && !off.autoHide && !off.compact && !off.exit && off.overflow === '', JSON.stringify(off));
  check('the text has the focus again after the exit', String(off.active).includes('aurora-editable'),
    JSON.stringify(off));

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
    byButton.full && !byButton.shown && byButton.height <= FOLDED_TOP, JSON.stringify(byButton));

  const gone = await p.evaluate(async () => {
    if (!window.ed._fullscreen) window.ed.toggleFullscreen();
    await new Promise((r) => setTimeout(r, 150));
    window.ed.destroy();
    return { overflow: document.documentElement.style.overflow };
  });
  check('destroying a fullscreen editor unlocks the page', gone.overflow === '', JSON.stringify(gone));

  // The selection bar is not only for a mouse. A touch selection gets the same bar, with 44 px
  // targets, and the Format action moves below it instead of sitting on top of it.
  const tctx = await b.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const t = await tctx.newPage();
  t.on('pageerror', (e) => errs.push(e.message));
  await t.goto(BASE + '/_fullscreen-phone-test.html', { waitUntil: 'load' });
  await t.waitForFunction(() => window.ed, null, { timeout: 10000 });
  const touchBar = await t.evaluate(async () => {
    const ed = document.querySelector('.aurora-editable');
    const range = document.createRange();
    range.selectNodeContents(ed.querySelector('p'));
    document.getSelection().removeAllRanges();
    document.getSelection().addRange(range);
    await new Promise((r) => setTimeout(r, 250));
    const bar = document.querySelector('.aurora-selection-toolbar');
    const pill = document.querySelector('.aurora-touch-selection');
    if (!bar) return { missing: true };
    const btns = [...bar.querySelectorAll('.aurora-btn')];
    return {
      hidden: bar.hidden,
      cmds: btns.map((x) => x.getAttribute('data-cmd')),
      btnHeight: btns.map((x) => Math.round(x.getBoundingClientRect().height)),
      pillTop: pill && !pill.hidden ? Math.round(pill.getBoundingClientRect().top) : null,
      barBottom: Math.round(bar.getBoundingClientRect().bottom),
      coarse: window.matchMedia('(pointer: coarse)').matches
    };
  });
  check('a touch selection gets the format bar', !touchBar.missing && !touchBar.hidden &&
    touchBar.coarse === true && touchBar.cmds.join(',') === 'bold,italic,underline,link,clear',
    JSON.stringify(touchBar));
  check('the touch format bar has 44 px targets', !touchBar.missing &&
    touchBar.btnHeight.every((h) => h >= 44), JSON.stringify(touchBar));
  check('the Format action sits below the format bar, not on it',
    !touchBar.missing && (touchBar.pillTop === null || touchBar.pillTop >= touchBar.barBottom - 1),
    JSON.stringify(touchBar));
  const touchTap = await t.evaluate(async () => {
    const bar = document.querySelector('.aurora-selection-toolbar');
    const btn = bar && bar.querySelector('[data-cmd="bold"]');
    if (btn) btn.click();
    await new Promise((r) => setTimeout(r, 200));
    return { bold: !!document.querySelector('.aurora-editable b, .aurora-editable strong') };
  });
  check('a tap on the format bar formats the selected text', touchTap.bold === true, JSON.stringify(touchTap));

  // A phone that puts the toolbar below the text folds to the bottom edge, with both corner
  // controls still in reach.
  const bottomBar = await t.evaluate(async () => {
    window.ed.destroy();
    window.ed = await AuroraDocs.create(document.getElementById('host'), { plugins: [], mobileToolbar: 'bottom' });
    window.ed.toggleFullscreen();
    await new Promise((r) => setTimeout(r, 250));
    const tb = document.querySelector('.aurora-toolbar');
    const g = tb.querySelector('.aurora-fs-grip');
    const x = tb.querySelector('.aurora-fs-exit');
    const r = tb.getBoundingClientRect();
    return {
      compact: document.querySelector('.aurora').classList.contains('aurora-fs-compact'),
      // The status bar keeps the last row, so the strip sits just above it.
      atBottom: r.bottom > window.innerHeight * 0.75 && r.top > window.innerHeight / 2,
      height: Math.round(r.height),
      grip: !!(g && g.getClientRects().length), exit: !!(x && x.getClientRects().length)
    };
  });
  check('a bottom toolbar folds in the lower half and keeps both controls',
    bottomBar.compact && bottomBar.atBottom && bottomBar.height <= FOLDED_TOP && bottomBar.grip && bottomBar.exit,
    JSON.stringify(bottomBar));
  await tctx.close();

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' fullscreen phone checks pass');
process.exit(ok === total ? 0 : 1);
