// Image resizer overlay: it stays under the sticky toolbar when the content scrolls,
// the resize and rotate handles still work, and the Insert dropdown is still under its button.
import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = []; p.on('pageerror', e => errors.push(e.message));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });

// Put a tall picture at the start of the top editor, then add filler so the page can scroll.
await p.evaluate(() => {
  const ed = window.auroraEditors.top.editable;
  ed.insertAdjacentHTML('afterbegin', '<p><img id="ov-tall" src="../images/photo1.svg" alt="x" style="width:300px;height:300px;display:block"></p>');
  for (let i = 0; i < 25; i++) ed.insertAdjacentHTML('beforeend', '<p>Filler paragraph for scrolling.</p>');
});
await p.waitForTimeout(200);

const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + '  ' + (detail === undefined ? '' : JSON.stringify(detail))); };

await p.locator('#ov-tall').click(); await p.waitForTimeout(250);
const parent = await p.evaluate(() => document.querySelector('.aurora-img-overlay').parentElement.className);
check('overlay is inside the editor root, not on body', /aurora-tb-top|aurora /.test(parent) && !parent.includes('aurora-img-overlay'), parent);

// 1. Scroll the page so the picture passes under the sticky toolbar.
await p.evaluate(() => window.scrollTo(0, 320)); await p.waitForTimeout(300);
const under = await p.evaluate(() => {
  const tb = document.querySelector('.aurora-toolbar').getBoundingClientRect();
  const ov = document.querySelector('.aurora-img-overlay').getBoundingClientRect();
  const img = document.querySelector('#ov-tall').getBoundingClientRect();
  const x = Math.round(img.left + img.width / 2), y = Math.round(tb.top + tb.height / 2);
  const top = document.elementFromPoint(x, y);
  return { overlapsBand: ov.top < tb.bottom && ov.bottom > tb.top, toolbarOnTop: !!(top && top.closest('.aurora-toolbar')) };
});
check('toolbar stays above the overlay when the content scrolls under it', under.toolbarOnTop, under);
check('the overlay really does pass under the toolbar band (test is meaningful)', under.overlapsBand, under);

// 2. Resize handle grows the picture.
await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(250);
await p.locator('#ov-tall').click(); await p.waitForTimeout(250);
const w0 = await p.evaluate(() => Math.round(document.querySelector('#ov-tall').getBoundingClientRect().width));
const h = await p.evaluate(() => { const r = document.querySelector('.aurora-img-resize').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
await p.mouse.move(h.x, h.y); await p.mouse.down(); await p.mouse.move(h.x + 60, h.y + 60, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(200);
const w1 = await p.evaluate(() => Math.round(document.querySelector('#ov-tall').getBoundingClientRect().width));
check('resize handle grows the picture on screen', w1 > w0 + 20, { before: w0, after: w1 });

// 3. Rotate handle turns the picture.
await p.locator('#ov-tall').click(); await p.waitForTimeout(250);
const r0 = await p.evaluate(() => document.querySelector('#ov-tall').getAttribute('data-rotate'));
const rh = await p.evaluate(() => { const r = document.querySelector('.aurora-img-rotate').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
const ic = await p.evaluate(() => { const r = document.querySelector('#ov-tall').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
await p.mouse.move(rh.x, rh.y); await p.mouse.down();
await p.mouse.move(ic.x + 120, ic.y, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(200);
const r1 = await p.evaluate(() => document.querySelector('#ov-tall').getAttribute('data-rotate'));
check('rotate handle changes the picture rotation', r1 !== null && r1 !== r0, { before: r0, after: r1 });

// 4. Insert dropdown still sits directly under its button after the page scrolls.
await p.evaluate(() => { const tb = document.querySelector('.aurora-toolbar'); window.scrollTo(0, tb.getBoundingClientRect().top + window.scrollY); }); await p.waitForTimeout(200);
await p.locator('.aurora-menubtn[data-access-key="i"]').first().click(); await p.waitForTimeout(250);
const gap = await p.evaluate(() => {
  const btn = document.querySelector('.aurora-menubtn[data-access-key="i"]').getBoundingClientRect();
  const pops = [...document.querySelectorAll('body > .aurora-popover')]; const pr = pops[pops.length - 1].getBoundingClientRect();
  return Math.round(pr.top - btn.bottom);
});
check('Insert dropdown opens directly under its button (gap 0 to 8px)', gap >= 0 && gap <= 8, { gap });

check('no page errors', errors.length === 0, errors);
await b.close();
const failed = results.filter(x => !x).length;
console.log(failed ? 'IMAGE OVERLAY CHECK FAILED' : 'IMAGE OVERLAY CHECK PASSED (' + results.length + ' checks)');
process.exit(failed ? 1 : 0);
