// A CMS panel often has overflow: hidden (and sometimes a transform). Dialogs and menus are
// appended to <body> for that reason; this checks they really escape the host and stay usable.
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

const pageFile = path.join(ROOT, '_overflow-host-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>overflow host</title>
<link rel="stylesheet" href="/css/auroradocs.css">
<style>#panel { width: 420px; height: 220px; overflow: hidden; transform: translateZ(0); border: 1px solid #ccc; }</style>
</head><body>
<div id="panel"><div id="host"><p>Clipped host</p></div></div>
<script src="/js/auroradocs.js"></script><script src="/js/aurora-format.js"></script><script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-tables.js"></script><script src="/js/aurora-col-resize.js"></script><script src="/js/aurora-ui.js"></script>
<script src="/js/aurora-modals.js"></script><script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script>
window.ready = AuroraDocs.create('#host', { id: 'overflowHost', iconPath: '/icons/', langPath: '/lang/', dialog: { engine: 'native' } })
  .then(function (ed) { window.ed = ed; return ed; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
try {
  await p.goto(BASE + '/_overflow-host-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const menu = await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<p>Menu target</p>');
    const r = document.createRange();
    r.selectNodeContents(ed.editable.querySelector('p'));
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    ed.openContextMenu(40, 40, [{ label: 'Bold', run: function () {} }]);
    const m = document.querySelector('.aurora-contextmenu');
    if (!m) return { open: false };
    const box = m.getBoundingClientRect();
    return { open: true, onBody: m.parentNode === document.body, left: box.left, top: box.top, width: box.width, height: box.height };
  });
  check('the context menu is appended to body, not the clipped host', menu.open && menu.onBody, JSON.stringify(menu));
  check('the context menu has a usable box outside the host', menu.width > 20 && menu.height > 20, JSON.stringify(menu));

  const dialog = await p.evaluate(() => {
    window.ed.openModal('image', {});
    const d = Array.from(document.querySelectorAll('dialog.aurora-dialog[open]')).pop();
    if (!d) return { open: false };
    const box = d.getBoundingClientRect();
    return { open: true, onBody: d.parentNode === document.body, width: box.width, height: box.height, top: box.top };
  });
  check('a dialog is a body child too', dialog.open && dialog.onBody, JSON.stringify(dialog));
  check('the dialog is not confined to the host panel', dialog.width > 100 && dialog.height > 50, JSON.stringify(dialog));
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(pageFile); } catch (e) {}
}
console.log(`${ok}/${total} overflow host checks pass`);
process.exit(ok === total ? 0 : 1);
