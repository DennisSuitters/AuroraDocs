import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail === undefined ? '' : '  ' + JSON.stringify(detail))); };
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = []; p.on('pageerror', e => errors.push(e.message));
await p.goto(`${BASE}/examples/collapsed-side-toolbar.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.editorLeft && window.editorRight, null, { timeout: 15000 });
await p.waitForTimeout(400);

const state = (id) => p.evaluate((id) => {
  const root = document.querySelector('#' + id + ' .aurora');
  const ed = id === 'editor-left' ? window.editorLeft : window.editorRight;
  const tb = ed.toolbar;
  const rail = ed.railButton;
  const r = tb.getBoundingClientRect();
  return { railVisible: !!rail && rail.getBoundingClientRect().width > 0, toolbarOpen: tb.classList.contains('aurora-side-panel'), toolbarInBody: tb.parentNode === document.body, tbLeft: Math.round(r.left), tbTop: Math.round(r.top), tbW: Math.round(r.width), tbH: Math.round(r.height), inViewport: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, expanded: rail ? rail.getAttribute('aria-expanded') : null, focusOnRail: document.activeElement === rail };
}, id);

// Left: collapsed, closed at rest.
let s = await state('editor-left');
check('left: rail shown, toolbar closed', s.railVisible && !s.toolbarOpen, s);

// Measure the text area before opening the panel, so the open panel can be checked against it.
// Compare the text area's offset from the editor root, so a page scroll cannot change the result.
const textBox = () => p.evaluate(() => {
  const root = document.querySelector('#editor-left .aurora').getBoundingClientRect();
  const r = document.querySelector('#editor-left .aurora-editable').getBoundingClientRect();
  return { dx: Math.round(r.left - root.left), dy: Math.round(r.top - root.top), w: Math.round(r.width), h: Math.round(r.height) };
});
await p.locator('#editor-left .aurora').scrollIntoViewIfNeeded();
await p.waitForTimeout(150);
const before = await textBox();
// Open with the rail.
await p.locator('#editor-left .aurora-side-rail').click();
await p.waitForTimeout(200);
const during = await textBox();
check('left: text area did not move when the panel opened', JSON.stringify(before) === JSON.stringify(during), { before, during });
s = await state('editor-left');
check('left: rail opens the toolbar as a panel on body', s.toolbarOpen && s.toolbarInBody, s);
check('left: panel stays inside the viewport', s.inViewport, s);
check('left: panel sits right of the rail', s.tbLeft > 0 && s.expanded === 'true', s);

// Escape closes and returns focus to the rail.
await p.keyboard.press('Escape');
await p.waitForTimeout(150);
s = await state('editor-left');
check('left: Escape closes the panel', !s.toolbarOpen && s.expanded === 'false', s);
check('left: focus returns to the rail after Escape', s.focusOnRail, s);

// Reopen, then close by clicking outside.
await p.locator('#editor-left .aurora-side-rail').click();
await p.waitForTimeout(150);
await p.mouse.click(900, 700);
await p.waitForTimeout(150);
s = await state('editor-left');
check('left: a click outside closes the panel', !s.toolbarOpen, s);

// Reopen, then choose a command: the panel closes.
await p.locator('#editor-left .aurora-side-rail').click();
await p.waitForTimeout(150);
await p.locator('.aurora-side-panel [data-cmd="bold"]').click();
await p.waitForTimeout(200);
s = await state('editor-left');
check('left: choosing a command closes the panel', !s.toolbarOpen, s);

// Right editor collapsed: rail on the right, panel opens to its left.
const r = await state('editor-right');
check('right: rail shown, toolbar closed', r.railVisible && !r.toolbarOpen, r);
await p.locator('#editor-right .aurora-side-rail').click();
await p.waitForTimeout(200);
const r2 = await state('editor-right');
check('right: panel opens inside the viewport', r2.toolbarOpen && r2.inViewport, r2);
await p.keyboard.press('Escape');

// Expanded left editor: rail hidden, toolbar in layout, unchanged behaviour.
const e = await p.evaluate(() => { const root = document.querySelector('#editor-expanded .aurora'); const rail = root.querySelector('.aurora-side-rail'); const tb = window.editorExpanded ? window.editorExpanded.toolbar : root.querySelector('.aurora-toolbar'); return { railHidden: !rail || rail.getBoundingClientRect().width === 0, toolbarInLayout: tb.parentNode === root.querySelector('.aurora-main'), toolbarVisible: tb.getBoundingClientRect().width > 0 }; });
check('expanded: no rail, toolbar stays in the layout', e.railHidden && e.toolbarInLayout && e.toolbarVisible, e);

check('no page errors', errors.length === 0, errors);
await b.close();
const failed = results.filter(x => !x).length;
console.log(failed ? 'SIDE TOOLBAR CHECK FAILED (' + failed + ')' : 'SIDE TOOLBAR CHECK PASSED (' + results.length + ')');
process.exit(failed ? 1 : 0);
