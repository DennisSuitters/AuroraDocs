// Mobile/touch mode: toolbar placement, large targets, floating Format action and bottom-sheet menu.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

const pageFile = path.join(ROOT, '_mobile-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>mobile</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="host"><p>Touch this sentence and format it.</p></div><div id="auto"><p>Ribbon phone mode.</p></div>
<script src="/js/auroradocs.js"></script>
<script src="/js/aurora-format.js"></script>
<script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-tables.js"></script>
<script src="/js/aurora-col-resize.js"></script>
<script src="/js/aurora-ui.js"></script>

<script src="/js/aurorabox.min.js"></script>
<script src="/js/aurora-modals.js"></script>
<script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script>
window.ready = Promise.all([
  AuroraDocs.create('#host', { id: 'mobile', mobileToolbar: 'auto', iconPath: '/icons/', langPath: '/lang/' }),
  AuroraDocs.create('#auto', { id: 'auto', ribbon: { autoMinimize: true }, iconPath: '/icons/', langPath: '/lang/' })
]).then(function (eds) { window.ed = eds[0]; window.autoEd = eds[1]; return true; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_mobile-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const mode = await p.evaluate(() => {
    const tb = window.ed.toolbar;
    const btn = tb.querySelector('button');
    return {
      coarse: matchMedia('(pointer: coarse)').matches,
      bottom: window.ed.root.classList.contains('aurora-mobile-bottom'),
      order: getComputedStyle(tb).order,
      height: btn ? Math.round(btn.getBoundingClientRect().height) : 0
    };
  });
  check('a coarse pointer gets the phone layout', mode.coarse && mode.bottom && mode.order === '2', JSON.stringify(mode));
  check('toolbar targets are at least 44px', mode.height >= 44, JSON.stringify(mode));
  const auto = await p.evaluate(() => ({ minimized: window.autoEd.getUIState().minimized, collapsed: window.autoEd.toolbar.classList.contains('aurora-ribbon-minimized') }));
  check('ribbon.autoMinimize starts a phone ribbon minimized', auto.minimized && auto.collapsed, JSON.stringify(auto));

  const touch = await p.evaluate(async () => {
    const ed = window.ed;
    const text = ed.editable.querySelector('p').firstChild;
    const r = document.createRange(); r.setStart(text, 0); r.setEnd(text, 5);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    document.dispatchEvent(new Event('selectionchange'));
    await new Promise((res) => setTimeout(res, 50));
    const btn = ed.root.querySelector('.aurora-touch-selection');
    if (!btn) return { found: false };
    const before = { hidden: btn.hidden };
    btn.click();
    await new Promise((res) => setTimeout(res, 30));
    const menu = document.querySelector('.aurora-contextmenu');
    const box = menu && menu.getBoundingClientRect();
    return {
      found: true, hidden: before.hidden, menu: !!menu,
      sheet: !!menu && getComputedStyle(menu).position === 'fixed' && Math.abs(window.innerHeight - box.bottom) < 2 && Math.round(box.width) === window.innerWidth,
      pos: menu && getComputedStyle(menu).position, bottom: box && Math.round(box.bottom), innerHeight: window.innerHeight,
      width: box && Math.round(box.width), innerWidth: window.innerWidth, left: box && Math.round(box.left)
    };
  });
  check('a selection shows the floating Format action', touch.found && !touch.hidden, JSON.stringify(touch));
  check('the Format action opens a full-width bottom sheet', touch.sheet, JSON.stringify(touch));

  const bold = await p.evaluate(async () => {
    const row = Array.from(document.querySelectorAll('.aurora-contextmenu button')).find((b) => /Bold/.test(b.textContent));
    if (!row) return { found: false };
    row.click();
    await new Promise((res) => setTimeout(res, 30));
    return { found: true, strong: window.ed.editable.querySelector('strong')?.textContent, menuClosed: !document.querySelector('.aurora-contextmenu') };
  });
  check('the bottom sheet applies formatting to the selection', bold.found && bold.strong === 'Touch' && bold.menuClosed, JSON.stringify(bold));

  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await ctx.close();
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} mobile checks pass`);
process.exit(ok === total ? 0 : 1);
