// The forms builder's layout regression check: at phone, tablet and desktop widths, in light,
// dark and right-to-left presentation, nothing overflows its dialog, row actions stay in their
// row, the footer stays reachable, and the narrow layout keeps the fixed footer.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { launchBrowser, freshPage } from './helpers/browser.mjs';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (!pass && detail ? '  ' + String(detail).slice(0, 600) : ''));
};

const pageFile = path.join(ROOT, '_forms-layout-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>forms layout</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body><div id="host"></div>
<script src="/dist/auroradocs.min.js"></script>
<script src="/plugins/forms-runtime/aurora-forms-runtime.js"></script>
<script src="/plugins/forms/aurora-forms.js"></script>
<script>
window.ready = AuroraDocs.create('#host', { id: 'forms-layout', iconPath: '/icons/', langPath: '/lang/',
  plugins: ['forms'], theme: 'light', initialContent: '<p>Before the form.</p>' }).then(function (ed) {
  window.ed = ed; window.forms = ed.getPlugin('forms'); return true;
});
</script></body></html>`);

// Geometry of the open builder, measured in the page so every number is a real box.
const measureBuilder = (selector) => {
  const dialog = document.querySelector(selector);
  if (!dialog) return null;
  const boxEl = dialog.querySelector('.aurora-dialog-box');
  if (!boxEl) return null;
  const box = boxEl.getBoundingClientRect();
  const view = { width: window.innerWidth, height: window.innerHeight };
  // Only controls the open dialog shows: a type-specific row is hidden, not moved off-box.
  const inputs = Array.from(boxEl.querySelectorAll('.ad-form-input'))
    .filter((input) => input.getClientRects().length > 0);
  const overflowing = inputs.filter((input) => {
    const r = input.getBoundingClientRect();
    return r.left < box.left - 1 || r.right > box.right + 1;
  }).map((input) => {
    const r = input.getBoundingClientRect();
    return { field: input.getAttribute('data-forms-field') || input.type, left: r.left, right: r.right, boxRight: box.right };
  });
  const inputsInside = overflowing.length === 0 && inputs.length > 0;
  const rows = Array.from(boxEl.querySelectorAll('[data-forms-element]'));
  const actionsInside = rows.every((row) => {
    const rr = row.getBoundingClientRect();
    return Array.from(row.querySelectorAll('.ad-form-row-actions button')).every((button) => {
      const br = button.getBoundingClientRect();
      return br.left >= rr.left - 1 && br.right <= rr.right + 1;
    });
  });
  const foot = Array.from(boxEl.querySelectorAll('.ad-form-modal-foot button')).map((b) => b.getBoundingClientRect());
  const footInside = foot.length > 0 && foot.every((r) =>
    r.left >= box.left - 1 && r.right <= box.right + 1 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1);
  return {
    box: { left: box.left, right: box.right, top: box.top, bottom: box.bottom },
    view,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    // A 4 px bottom tolerance covers the dialog's border and its rounded corner rounding; a real
    // clipped footer or a box taller than the viewport is still far outside it.
    inside: box.left >= -1 && box.right <= view.width + 1 && box.top >= -1 && box.bottom <= view.height + 4,
    inputsInside,
    actionsInside,
    footInside,
    rows: rows.length,
    overflowing: overflowing,
    footerPosition: getComputedStyle(boxEl.querySelector('.ad-form-modal-foot')).position
  };
};

const b = await launchBrowser();
const { context, page: p } = await freshPage(b, { width: 1280, height: 900 });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
const dialog = (type) => p.locator(`.aurora-dialog[data-modal="${type}"]`);
const cancel = () => p.locator('.aurora-dialog[data-modal="forms"] .ad-form-modal-foot .aurora-btn').click();

try {
  await p.goto(BASE + '/_forms-layout-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.forms && window.ed, null, { timeout: 15000 });

  for (const [name, width, height] of [['phone', 320, 720], ['tablet', 768, 900], ['desktop', 1280, 900]]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => window.ed.setTheme('light'));
    await p.evaluate(() => window.ed.exec('forms'));
    await dialog('forms').waitFor({ state: 'visible', timeout: 5000 });
    await p.locator('[data-forms-field="template"]').selectOption('survey');
    await p.locator('[data-forms-action="apply-template"]').click();
    const m = await p.evaluate(measureBuilder, '.aurora-dialog[data-modal="forms"]');
    check(`${name}: the builder stays inside the viewport`, !!m && m.inside && m.overflow <= 1,
      JSON.stringify(m && { box: m.box, view: m.view, overflow: m.overflow }));
    check(`${name}: every builder input fits its dialog`, !!m && m.inputsInside, JSON.stringify(m && m.box));
    check(`${name}: row actions stay inside their row`, !!m && m.actionsInside, JSON.stringify(m && m.rows));
    check(`${name}: the footer buttons stay reachable`, !!m && m.footInside, JSON.stringify(m && m.box));
    if (name === 'phone') {
      check('phone: the modal footer is fixed to the narrow dialog', m && m.footerPosition === 'sticky', m && m.footerPosition);
      check('phone: the template adds all five survey fields', m && m.rows === 5, m && m.rows);
    }
    await cancel();
    await dialog('forms').waitFor({ state: 'detached', timeout: 5000 });
  }

  // Dark mode keeps the builder readable, not a white panel on a dark editor.
  await p.setViewportSize({ width: 320, height: 720 });
  await p.evaluate(() => window.ed.setTheme('dark'));
  await p.evaluate(() => window.ed.exec('forms'));
  await dialog('forms').waitFor({ state: 'visible', timeout: 5000 });
  const dark = await p.evaluate(() => {
    const input = document.querySelector('.ad-form-builder .ad-form-input');
    const rgb = getComputedStyle(input).backgroundColor.match(/\d+/g).map(Number);
    return { rgb, luminance: (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255 };
  });
  check('dark: builder inputs use the dark surface', dark.luminance < 0.4, JSON.stringify(dark));
  await cancel();
  await dialog('forms').waitFor({ state: 'detached', timeout: 5000 });

  // The element editor has the widest control group; it must fit at phone width too.
  await p.evaluate(() => window.ed.setTheme('light'));
  await p.evaluate(() => window.ed.exec('forms'));
  await dialog('forms').waitFor({ state: 'visible', timeout: 5000 });
  await p.locator('.ad-form-element-row').first().locator('button[aria-label="Edit"]').first().click();
  await dialog('forms-element').waitFor({ state: 'visible', timeout: 5000 });
  const element = await p.evaluate(measureBuilder, '.aurora-dialog[data-modal="forms-element"]');
  check('phone: the element editor fits the viewport', !!element && element.inside && element.overflow <= 1,
    JSON.stringify(element && { box: element.box, view: element.view, overflow: element.overflow }));
  check('phone: the element editor keeps its inputs inside', !!element && element.inputsInside,
    JSON.stringify(element && { box: element.box, overflowing: element.overflowing }));
  await p.locator('.aurora-dialog[data-modal="forms-element"] .ad-form-modal-foot .aurora-btn').click();
  await dialog('forms-element').waitFor({ state: 'detached', timeout: 5000 });
  await cancel();
  await dialog('forms').waitFor({ state: 'detached', timeout: 5000 });

  // Right to left: at the two-column row width the actions move to the other edge and nothing
  // leaves the dialog. Phone width stacks them under the label, which the phone checks cover.
  await p.setViewportSize({ width: 768, height: 900 });
  await p.evaluate(() => { document.documentElement.dir = 'rtl'; window.ed.setTheme('light'); window.ed.exec('forms'); });
  await dialog('forms').waitFor({ state: 'visible', timeout: 5000 });
  await p.locator('[data-forms-field="template"]').selectOption('survey');
  await p.locator('[data-forms-action="apply-template"]').click();
  const rtl = await p.evaluate(() => {
    const row = document.querySelector('.ad-form-element-row');
    const main = row.querySelector('.ad-form-element-main').getBoundingClientRect();
    const actions = row.querySelector('.ad-form-row-actions').getBoundingClientRect();
    const box = document.querySelector('.aurora-dialog[data-modal="forms"] .aurora-dialog-box').getBoundingClientRect();
    return {
      box: { left: box.left, right: box.right },
      view: window.innerWidth,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      actionsOnTheLeft: actions.left < main.left - 1,
      actionsInsideRow: actions.left >= row.getBoundingClientRect().left - 1
        && actions.right <= row.getBoundingClientRect().right + 1
    };
  });
  check('rtl: the row actions move to the left edge', rtl.actionsOnTheLeft === true, JSON.stringify(rtl));
  check('rtl: the builder still fits the viewport', rtl.overflow <= 1 && rtl.box.right <= rtl.view + 1,
    JSON.stringify(rtl));
  check('rtl: the row actions stay inside the row', rtl.actionsInsideRow === true, JSON.stringify(rtl));
  await cancel();
  await dialog('forms').waitFor({ state: 'detached', timeout: 5000 });
  await p.evaluate(() => { document.documentElement.dir = 'ltr'; });
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already gone */ }
}

console.log(`${ok}/${total} forms layout checks pass`);
if (ok !== total) process.exitCode = 1;
