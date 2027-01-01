// WCAG 2.2 AA checks for the editor interface beyond the existing axe runs.
//
// The checks cover the 2.2 additions that automation can verify: target size (2.5.8), focus
// visible (2.4.7), focus not obscured (2.4.11), dragging alternatives (2.5.7), reflow (1.4.10),
// the editor chrome, popovers, the command palette, the context menu, core and plugin dialogs,
// the forms builder and the table/image resize controls. Screen-reader passes stay manual; see
// docs/A11Y-TESTING.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, startServer, openPage, createChecker } from './lib/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const axeSrc = fs.readFileSync(path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');
const AXE_TAGS = { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } };

const { check, finish } = createChecker();
const server = await startServer();
const browser = await launchBrowser();

const injectAxe = (page) => page.addScriptTag({ content: axeSrc });

const axeScan = (page, selector) => page.evaluate(async ({ selector, tags }) => {
  const scope = selector ? document.querySelector(selector) : document.body;
  if (!scope) return [{ id: 'missing-scope', nodes: 1, help: 'missing ' + selector }];
  const res = await axe.run(scope, tags);
  return res.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help,
    targets: v.nodes.slice(0, 3).map((n) => n.target) }));
}, { selector, tags: AXE_TAGS }).catch((err) => [{ id: 'axe-error', nodes: 1, help: err.message }]);

// Elements whose pointer target is smaller than 24x24 CSS px. Exemptions follow WCAG 2.5.8:
// inline links in prose, user-agent checkboxes wrapped in a 24 px label, visually hidden inputs
// and disabled/aria-hidden decoration. Author content in the editing surface is out of scope.
const targetAudit = (page, selector) => page.evaluate((selector) => {
  const scope = selector ? document.querySelector(selector) : document.body;
  if (!scope) return [{ tag: 'missing', cls: selector, w: 0, h: 0 }];
  const sel = 'button, [role="button"], select, textarea, a[href], [role="menuitem"], [role="menuitemradio"], '
    + '[role="option"], [role="tab"], [role="separator"][tabindex], input:not([type="hidden"]):not([type="color"]):not([type="range"])';
  const out = [];
  for (const el of scope.querySelectorAll(sel)) {
    if (el.closest('.aurora-editable') && !el.closest('[data-aurora-ui]')) continue;
    if (el.closest('.aurora-hidden-file, .aurora-sr-only')) continue;
    if (el.disabled) continue;
    if (el.getAttribute('aria-hidden') === 'true') continue;
    if (el.tabIndex < 0) continue;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) === 0) continue;
    let r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (el.tagName === 'INPUT' && (type === 'checkbox' || type === 'radio')) {
      const label = el.closest('label');
      if (label) {
        const lr = label.getBoundingClientRect();
        if (lr.width >= 24 && lr.height >= 24) continue;
      }
    }
    if (el.tagName === 'A' && el.closest('p, li, td, th, figcaption, label, .aurora-editable')) continue;
    if (r.width < 23.5 || r.height < 23.5) {
      out.push({
        tag: el.tagName, cls: String(el.className || '').slice(0, 60),
        role: el.getAttribute('role') || '', type,
        w: Math.round(r.width), h: Math.round(r.height),
        label: el.getAttribute('aria-label') || (el.textContent || '').trim().slice(0, 24)
      });
    }
  }
  return out;
}, selector);

// True when the focused element draws a visible focus indicator (outline, ring or UA focus style).
const activeFocus = (page) => page.evaluate(() => {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const s = getComputedStyle(el);
  const outline = s.outlineStyle === 'auto'
    || (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0);
  const shadow = !!s.boxShadow && s.boxShadow !== 'none';
  return { tag: el.tagName, cls: String(el.className || '').slice(0, 60), outline, shadow,
    label: el.getAttribute('aria-label') || (el.textContent || '').trim().slice(0, 20) };
});

try {
  /* ---------- index page: editor chrome, popovers, palette, context menu ---------- */
  const main = await openPage(browser, server.base, '/index.html', { viewport: { width: 1280, height: 900 } });
  const p = main.page;
  await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });
  await p.waitForTimeout(400);
  await injectAxe(p);

  const rootViolations = await axeScan(p, '.aurora[data-aurora-instance], .aurora');
  check('the editor has no WCAG 2.2 AA axe violations', rootViolations.length === 0, JSON.stringify(rootViolations));
  const pageViolations = await axeScan(p, 'body');
  check('the editor page has no WCAG 2.2 AA axe violations', pageViolations.length === 0, JSON.stringify(pageViolations));

  const chromeSmall = await targetAudit(p, '.aurora[data-aurora-instance], .aurora');
  check('every visible editor chrome control is at least 24x24 px', chromeSmall.length === 0, JSON.stringify(chromeSmall));

  // Arrow through the toolbar (its arrow-key path) and check that each focused control shows a
  // visible indicator. Tab alone leaves the toolbar after its first stop by design.
  await p.evaluate(() => {
    const ed = window.auroraEditors.top;
    const first = ed.toolbar.querySelector('button');
    if (first) first.focus();
  });
  const focusFailures = [];
  let focusChecked = 0;
  for (let i = 0; i < 16; i++) {
    await p.keyboard.press('ArrowRight');
    const info = await activeFocus(p);
    const insideToolbar = await p.evaluate(() => {
      const ed = window.auroraEditors.top;
      return !!document.activeElement && ed.toolbar.contains(document.activeElement);
    });
    if (!insideToolbar || !info) continue;
    focusChecked++;
    if (!info.outline && !info.shadow) focusFailures.push(info);
  }
  check('every focused toolbar control shows a visible focus indicator',
    focusChecked >= 10 && focusFailures.length === 0,
    focusChecked + ' checked; failed: ' + JSON.stringify(focusFailures));

  // Block-type menu opened from the keyboard: items are 24 px high, focused, and ringed.
  await p.evaluate(() => window.auroraEditors.top.toolbar.querySelector('[data-cmd="blockType"]').focus());
  await p.keyboard.press('Enter');
  await p.waitForSelector('.aurora-popover[role="menu"]', { timeout: 2000 });
  const menuFocus = await activeFocus(p);
  const menuSmall = await targetAudit(p, '.aurora-popover');
  const menuAxe = await axeScan(p, '.aurora-popover');
  check('the paragraph-style menu focuses its first item with a visible ring',
    !!menuFocus && (menuFocus.outline || menuFocus.shadow), JSON.stringify(menuFocus));
  check('the paragraph-style menu items are at least 24 px and pass axe',
    menuSmall.length === 0 && menuAxe.length === 0, JSON.stringify({ menuSmall, menuAxe }));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(150);

  // Colour picker popover: 24 px swatches, visible ring, axe clean.
  await p.evaluate(() => window.auroraEditors.top.toolbar.querySelector('[data-cmd="foreColor"]').focus());
  await p.keyboard.press('Enter');
  await p.waitForSelector('.aurora-popover .aurora-swatch', { timeout: 2000 });
  const swatchFocus = await activeFocus(p);
  const swatchSmall = await targetAudit(p, '.aurora-popover');
  const swatchAxe = await axeScan(p, '.aurora-popover');
  check('the colour picker focuses a swatch with a visible ring',
    !!swatchFocus && (swatchFocus.outline || swatchFocus.shadow), JSON.stringify(swatchFocus));
  check('colour swatches are at least 24x24 px and pass axe',
    swatchSmall.length === 0 && swatchAxe.length === 0, JSON.stringify({ swatchSmall, swatchAxe }));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(150);

  // Command palette: input focus ring, 24 px rows, axe clean, Escape closes and returns focus.
  await p.evaluate(() => window.auroraEditors.top.openCommandPalette());
  await p.waitForSelector('.aurora-command-search', { timeout: 2000 });
  await p.waitForTimeout(150);
  const palette = await p.evaluate(async () => {
    const input = document.querySelector('.aurora-command-search');
    const s = input ? getComputedStyle(input) : null;
    return {
      focused: document.activeElement === input,
      ring: !!s && (s.boxShadow !== 'none' || (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0))
    };
  });
  const paletteSmall = await targetAudit(p, '.aurora-command-palette');
  const paletteAxe = await axeScan(p, '.aurora-command-palette');
  check('the command palette search keeps focus and a visible ring', palette.focused && palette.ring, JSON.stringify(palette));
  check('command palette rows are at least 24 px and pass axe',
    paletteSmall.length === 0 && paletteAxe.length === 0, JSON.stringify({ paletteSmall, paletteAxe }));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);

  // Context menu on content: buttons are 24 px, axe clean.
  await p.evaluate(() => {
    const ed = window.auroraEditors.top;
    ed.setHTML('<p id="ctx-target">Right click this text.</p>');
  });
  await p.waitForTimeout(200);
  const targetBox = await p.evaluate(() => {
    const r = document.querySelector('#ctx-target').getBoundingClientRect();
    return { x: r.left + 20, y: r.top + Math.min(10, r.height / 2) };
  });
  await p.mouse.click(targetBox.x, targetBox.y, { button: 'right' });
  await p.waitForSelector('.aurora-contextmenu', { timeout: 2000 }).catch(() => {});
  const contextInfo = await p.evaluate(() => {
    const m = document.querySelector('.aurora-contextmenu');
    return { present: !!m, buttons: m ? [...m.querySelectorAll('button')].map((b) => {
      const r = b.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height) };
    }) : [] };
  });
  const contextSmall = await targetAudit(p, '.aurora-contextmenu');
  const contextAxe = await axeScan(p, '.aurora-contextmenu');
  check('the context menu opens with 24 px buttons and passes axe',
    contextInfo.present && contextInfo.buttons.length > 0 && contextSmall.length === 0 && contextAxe.length === 0,
    JSON.stringify({ contextInfo: { present: contextInfo.present, buttons: contextInfo.buttons.slice(0, 3) }, contextSmall, contextAxe }));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(150);

  // Side-toolbar variant: the collapsed rail and its panel buttons are 24 px and named.
  const side = await p.evaluate(async () => {
    const host = document.createElement('div');
    host.id = 'a11y-side';
    document.body.appendChild(host);
    const ed = await AuroraDocs.create('#a11y-side', {
      id: 'a11y-side', iconPath: '/icons/', langPath: '/lang/', placement: 'right',
      sideToolbar: 'collapsed', autoHideToolbar: false
    });
    const rail = ed.root.querySelector('.aurora-side-rail');
    if (rail) rail.click();
    await new Promise((r) => setTimeout(r, 200));
    window.__a11ySide = ed;
    // Opening the panel moves the toolbar to <body>, so look for the panel in the document.
    const panel = document.querySelector('.aurora-side-panel');
    const small = [];
    const scope = (panel || ed.root).querySelectorAll(panel ? 'button' : '.aurora-side-rail');
    for (const el of scope) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.width < 23.5 || r.height < 23.5) small.push({ cls: el.className, w: Math.round(r.width), h: Math.round(r.height) });
    }
    const unnamed = [...scope].filter((el) => !(el.getAttribute('aria-label') || (el.textContent || '').trim())).length;
    const railState = rail ? {
      expanded: rail.getAttribute('aria-expanded'), label: rail.getAttribute('aria-label') || ''
    } : null;
    const report = { rail: railState, opened: !!panel, small, unnamed };
    // Close the panel and remove this extra editor so its document-level Escape handler cannot
    // interfere with the dialog focus check below.
    if (ed.closeToolbar) ed.closeToolbar();
    ed.destroy();
    host.remove();
    return report;
  });
  check('the collapsed side toolbar opens from a 24 px, named rail control',
    !!side.rail && side.rail.expanded === 'true' && side.rail.label.length > 0
      && side.opened && side.small.length === 0 && side.unnamed === 0, JSON.stringify(side));

  // Dragging alternative (2.5.7): table column width changes from the keyboard.
  const colResize = await p.evaluate(async () => {
    const ed = window.auroraEditors.top;
    ed.setHTML('<table><thead><tr><th>Name</th><th>Role</th><th>City</th></tr></thead>'
      + '<tbody><tr><td>Ada</td><td>Engineer</td><td>London</td></tr></tbody></table>');
    await new Promise((r) => setTimeout(r, 250));
    const table = ed.editable.querySelector('table');
    const handle = table.querySelector('.aurora-col-handle');
    if (!handle) return { missing: true };
    const rect = handle.getBoundingClientRect();
    const info = {
      role: handle.getAttribute('role'), tabindex: handle.getAttribute('tabindex'),
      orientation: handle.getAttribute('aria-orientation'),
      label: handle.getAttribute('aria-label') || '', now: handle.getAttribute('aria-valuenow'),
      min: handle.getAttribute('aria-valuemin'), max: handle.getAttribute('aria-valuemax'),
      width: Math.round(rect.width), height: Math.round(rect.height)
    };
    handle.focus();
    const firstTh = () => Math.round(table.querySelector('th').getBoundingClientRect().width);
    const before = firstTh();
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 80));
    const afterStep = firstTh();
    const focusedAfter = document.activeElement && document.activeElement.classList.contains('aurora-col-handle');
    const next = document.activeElement;
    const afterValue = next ? Number(next.getAttribute('aria-valuenow')) : null;
    if (next) next.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 80));
    const afterFine = firstTh();
    const cur = document.activeElement;
    if (cur) cur.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 80));
    const afterBack = firstTh();
    const saved = ed.getHTML();
    return { info, before, afterStep, afterFine, afterBack, focusedAfter, afterValue,
      stillHandle: !!document.activeElement && document.activeElement.classList.contains('aurora-col-handle'),
      savedClean: !/aurora-col-handle/.test(saved) };
  });
  check('table column handles are 24 px focusable separators with a name and value',
    !colResize.missing && colResize.info.role === 'separator' && colResize.info.tabindex === '0'
      && colResize.info.orientation === 'vertical' && colResize.info.label.length > 0
      && Number(colResize.info.now) > 0 && Number(colResize.info.min) === 40
      && colResize.info.width >= 24 && colResize.info.height >= 24,
    JSON.stringify(colResize.info || colResize));
  check('Right/Left and Shift+Right resize a column from the keyboard and keep focus',
    colResize.afterStep >= colResize.before + 10 && colResize.afterFine === colResize.afterStep + 1
      && colResize.afterBack === colResize.afterFine - 10 && colResize.afterValue === colResize.afterStep
      && colResize.focusedAfter && colResize.stillHandle && colResize.savedClean,
    JSON.stringify(colResize));

  // Dragging alternative (2.5.7): the image resize handle already answers arrow keys.
  const imgResize = await p.evaluate(async () => {
    const ed = window.auroraEditors.top;
    ed.setHTML('<p>Picture</p><img src="/favicon.svg" alt="Logo" width="48" height="48">');
    await new Promise((r) => setTimeout(r, 150));
    const img = ed.editable.querySelector('img');
    ed.selectImage(img);
    await new Promise((r) => setTimeout(r, 100));
    const focused = ed.focusImageHandle();
    const before = img.getBoundingClientRect().width;
    const handle = document.activeElement;
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 80));
    const after = img.getBoundingClientRect().width;
    return { focused, before: Math.round(before), after: Math.round(after),
      handle: handle && handle.classList.contains('aurora-img-resize') };
  });
  check('the image resize handle is keyboard reachable and widens the image with ArrowRight',
    imgResize.focused && imgResize.handle && imgResize.after >= imgResize.before + 9, JSON.stringify(imgResize));

  // A core dialog: axe clean, 24 px controls, focus stays inside and is not hidden.
  await p.evaluate(async () => {
    window.auroraEditors.top.closeModals && window.auroraEditors.top.closeModals();
    window.auroraEditors.top.focus();
    await window.auroraEditors.top.openModal('link');
  });
  await p.waitForSelector('dialog[open], .aurora-dialog[open]', { timeout: 5000 });
  await p.waitForTimeout(350);
  const dialogSel = 'dialog[open], .aurora-dialog[open]';
  const dialogAxe = await axeScan(p, dialogSel);
  const dialogSmall = await targetAudit(p, dialogSel);
  check('the link dialog passes axe and has 24 px targets',
    dialogAxe.length === 0 && dialogSmall.length === 0, JSON.stringify({ dialogAxe, dialogSmall }));
  const obscured = [];
  let dialogStops = 0;
  for (let i = 0; i < 10; i++) {
    await p.keyboard.press('Tab');
    const stop = await p.evaluate(() => {
      const dlg = document.querySelector('dialog[open], .aurora-dialog[open]');
      const el = document.activeElement;
      if (!dlg || !el) return null;
      const r = el.getBoundingClientRect();
      const cx = Math.min(window.innerWidth - 1, Math.max(0, r.left + r.width / 2));
      const cy = Math.min(window.innerHeight - 1, Math.max(0, r.top + r.height / 2));
      const hit = document.elementFromPoint(cx, cy);
      const inside = r.left >= -1 && r.top >= -1 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1;
      const notCovered = !hit || hit === el || el.contains(hit) || hit.contains(el);
      return { insideDialog: dlg.contains(el), insideViewport: inside, notCovered,
        tag: el.tagName, label: el.getAttribute('aria-label') || (el.textContent || '').trim().slice(0, 20) };
    });
    if (!stop) continue;
    dialogStops++;
    if (!stop.insideDialog || !stop.insideViewport || !stop.notCovered) obscured.push(stop);
  }
  check('Tab in a dialog keeps focus inside, on screen and not covered',
    dialogStops >= 5 && obscured.length === 0, dialogStops + ' stops; ' + JSON.stringify(obscured));
  await p.keyboard.press('Escape');
  const dialogClosed = await p.waitForFunction(() => !document.querySelector('dialog[open], .aurora-dialog[open]'), null, { timeout: 2000 })
    .then(() => true).catch(() => false);
  check('Escape closes the dialog', dialogClosed, String(dialogClosed));

  check('the editor page raises no runtime errors', main.errors.length === 0, main.errors.slice(0, 3).join(' | '));
  await main.context.close();

  /* ---------- reflow at 320 CSS px and a dialog on the narrow page ---------- */
  const narrow = await browser.newContext({ viewport: { width: 320, height: 640 } });
  const np = await narrow.newPage();
  const narrowErrors = [];
  np.on('pageerror', (e) => narrowErrors.push(e.message));
  await np.route(server.base + '/_a11y-wcag22-reflow.html', (route) => route.fulfill({
    status: 200, contentType: 'text/html',
    body: '<!doctype html><html lang="en"><head><meta charset="utf-8">'
      + '<meta name="viewport" content="width=device-width, initial-scale=1"><title>reflow</title>'
      + '<link rel="stylesheet" href="/dist/auroradocs.min.css"><style>body{margin:0}</style></head>'
      + '<body><div id="host"><p>Start</p></div><script src="/dist/auroradocs.min.js"></script>'
      + '<script>AuroraDocs.create("#host", { id: "reflow", iconPath: "/icons/", langPath: "/lang/" })'
      + '.then(function (ed) { window.ed = ed; });</script></body></html>'
  }));
  await np.goto(server.base + '/_a11y-wcag22-reflow.html', { waitUntil: 'load' });
  await np.waitForFunction(() => window.ed, null, { timeout: 10000 });
  await np.waitForTimeout(250);
  const reflow = await np.evaluate(() => {
    const root = window.ed.root.getBoundingClientRect();
    return {
      inner: window.innerWidth,
      docScroll: document.documentElement.scrollWidth,
      bodyScroll: document.body.scrollWidth,
      rootLeft: Math.round(root.left), rootRight: Math.round(root.right),
      rootWidth: Math.round(root.width)
    };
  });
  check('the editor reflows at 320 CSS px with no horizontal page scroll',
    reflow.inner === 320 && reflow.docScroll <= 321 && reflow.bodyScroll <= 321
      && reflow.rootLeft >= -1 && reflow.rootRight <= 321, JSON.stringify(reflow));
  const narrowSmall = await targetAudit(np, '.aurora[data-aurora-instance], .aurora');
  check('toolbar targets stay at least 24 px at 320 CSS px', narrowSmall.length === 0, JSON.stringify(narrowSmall));
  await np.evaluate(async () => { window.ed.focus(); await window.ed.openModal('link'); });
  await np.waitForSelector('dialog[open], .aurora-dialog[open]', { timeout: 5000 });
  await np.waitForTimeout(350);
  const narrowDialog = await np.evaluate(() => {
    const dlg = document.querySelector('dialog[open], .aurora-dialog[open]');
    const box = dlg ? (dlg.querySelector('.aurora-dialog-box') || dlg) : null;
    if (!box) return null;
    const r = box.getBoundingClientRect();
    return { left: Math.round(r.left), right: Math.round(r.right), vw: window.innerWidth,
      boxOverflow: box.scrollWidth - box.clientWidth };
  });
  check('a dialog fits inside a 320 px page without horizontal overflow',
    !!narrowDialog && narrowDialog.left >= -1 && narrowDialog.right <= narrowDialog.vw + 1
      && narrowDialog.boxOverflow <= 1, JSON.stringify(narrowDialog));
  check('the narrow page raises no runtime errors', narrowErrors.length === 0, narrowErrors.slice(0, 3).join(' | '));
  await narrow.close();

  /* ---------- authoring dialogs and the forms builder ---------- */
  const dialogs = await openPage(browser, server.base, '/examples/dialogs.html', { viewport: { width: 1280, height: 900 } });
  const dp = dialogs.page;
  await dp.waitForFunction(() => window.ed, null, { timeout: 20000 });
  await dp.waitForTimeout(500);
  await injectAxe(dp);
  const dialogCount = await dp.evaluate(() => document.querySelectorAll('#dialogs [data-cmd]').length);
  const dialogFails = [];
  for (let i = 0; i < dialogCount; i++) {
    const label = await dp.evaluate((i) => document.querySelectorAll('#dialogs [data-cmd]')[i].textContent.trim(), i);
    await dp.evaluate((i) => document.querySelectorAll('#dialogs [data-cmd]')[i].click(), i);
    await dp.waitForTimeout(350);
    const state = await dp.evaluate(() => {
      const dlg = document.querySelector('dialog[open], .aurora-dialog[open]');
      if (!dlg) return { missing: true };
      return {
        title: (dlg.querySelector('.aurora-dialog-title, h1, h2, h3') || {}).textContent || '',
        focusInside: dlg.contains(document.activeElement)
      };
    });
    if (state.missing) { dialogFails.push({ label, missing: true }); }
    else {
      const violations = await axeScan(dp, 'dialog[open], .aurora-dialog[open]');
      const small = await targetAudit(dp, 'dialog[open], .aurora-dialog[open]');
      if (violations.length || small.length || !state.focusInside) {
        dialogFails.push({ label, violations: violations.slice(0, 2), small: small.slice(0, 3), focusInside: state.focusInside });
      }
    }
    await dp.keyboard.press('Escape');
    await dp.waitForTimeout(150);
    for (let k = 0; k < 12 && await dp.evaluate(() => !!document.querySelector('dialog[open], .aurora-dialog[open]')); k++) {
      await dp.keyboard.press('Escape');
      await dp.waitForTimeout(60);
    }
  }
  check('all ' + dialogCount + ' authoring dialogs pass axe, 24 px targets and focus inside',
    dialogCount >= 20 && dialogFails.length === 0, JSON.stringify(dialogFails).slice(0, 1200));
  check('the authoring-dialog page raises no runtime errors', dialogs.errors.length === 0, dialogs.errors.slice(0, 2).join(' | '));
  await dialogs.context.close();

  const forms = await openPage(browser, server.base, '/plugins/forms/index.html', { viewport: { width: 1280, height: 900 } });
  const fp = forms.page;
  await fp.waitForFunction(() => window.adDemoEditor, null, { timeout: 20000 });
  await fp.waitForTimeout(300);
  await injectAxe(fp);
  await fp.evaluate(async () => {
    const ed = window.adDemoEditor;
    const plugin = ed.getPlugin('forms');
    if (plugin && plugin.openBuilder) await plugin.openBuilder();
  });
  const builderReady = await fp.waitForSelector('dialog[open], .aurora-dialog[open]', { timeout: 8000 }).then(() => true).catch(() => false);
  let formsAxe = [];
  let formsSmall = [];
  let builderInfo = null;
  if (builderReady) {
    await fp.waitForTimeout(700);
    builderInfo = await fp.evaluate(() => {
      const dlg = document.querySelector('dialog[open], .aurora-dialog[open]');
      return dlg ? { focused: dlg.contains(document.activeElement), controls: dlg.querySelectorAll('button, input, select, textarea').length } : null;
    });
    formsAxe = await axeScan(fp, 'dialog[open], .aurora-dialog[open]');
    formsSmall = await targetAudit(fp, 'dialog[open], .aurora-dialog[open]');
  }
  check('the forms builder dialog opens with focus, passes axe and has 24 px targets',
    builderReady && !!builderInfo && builderInfo.controls > 0 && builderInfo.focused
      && formsAxe.length === 0 && formsSmall.length === 0,
    JSON.stringify({ builderReady, builderInfo, formsAxe, formsSmall }));
  check('the forms demo raises no runtime errors', forms.errors.length === 0, forms.errors.slice(0, 2).join(' | '));
  await forms.context.close();
} finally {
  await browser.close();
  await server.close();
}

const passed = finish('WCAG 2.2 accessibility checks');
process.exit(passed ? 0 : 1);
