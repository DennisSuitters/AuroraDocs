// Pictures that belong to a widget opt out of the resize overlay with data-aurora-no-resize. The
// map plugin marks its tiles with it, so clicking a map never shows resize/rotate handles.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { launchBrowser, freshPage } from './helpers/browser.mjs';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + detail : ''));
};

const pageFile = path.join(ROOT, '_image-no-resize-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>no resize</title>
<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>
<div id="host"></div>
<script src="/dist/auroradocs.min.js"></script>
<script src="/plugins/map/aurora-map.js"></script>
<script>
window.ready = AuroraDocs.create('#host', {
  iconPath: '/icons/', langPath: '/lang/', plugins: ['map'], imageResize: { enabled: true },
  initialContent: '<p>Before</p><img id="plain" src="/favicon.svg" width="100" height="100" alt="logo">'
    + '<img id="locked" src="/favicon.svg" width="100" height="100" alt="widget" data-aurora-no-resize>'
}).then(function (ed) { window.ed = ed; return true; });
</script></body></html>`);

const b = await launchBrowser();
const { page: p } = await freshPage(b, { width: 1000, height: 760 });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
try {
  await p.goto(BASE + '/_image-no-resize-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 15000 });

  const r = await p.evaluate(async () => {
    const ed = window.ed;
    const overlay = () => ed.root.querySelector('.aurora-img-overlay');
    const visible = () => !!overlay() && overlay().style.display === 'block';
    const plain = document.getElementById('plain');
    const locked = document.getElementById('locked');

    // The plain picture still selects normally.
    ed.selectImage(plain);
    const plainSelected = visible();

    // The marked one cannot be selected, by the API or by a click.
    ed.selectImage(locked);
    const lockedSelected = visible();
    locked.click();
    const clickSelected = visible();

    // Its explicit methods refuse too, and leave the size alone.
    const widthBefore = locked.getAttribute('width');
    const resized = ed.resizeImage(locked, 240);
    const rotated = ed.rotateImage(locked, 45);
    const widthAfter = locked.getAttribute('width');
    const rotateAttr = locked.getAttribute('data-rotate');

    // The attribute is part of the saved document (the sanitiser keeps it).
    const saved = ed.getHTML();

    // The map plugin's saved figure marks every tile.
    ed.getPlugin('map').insertMap(52.52, 13.405, { width: 240, height: 160 });
    const tiles = Array.prototype.slice.call(ed.editable.querySelectorAll('img.osm-map-tile'));
    const marked = tiles.filter((t) => t.hasAttribute('data-aurora-no-resize')).length;
    ed.selectImage(tiles[0]);
    const tileSelected = visible();
    const tileResize = ed.resizeImage(tiles[0], 300);

    return {
      plainSelected, lockedSelected, clickSelected,
      resized, rotated, widthBefore, widthAfter, rotateAttr: rotateAttr,
      saved, tileCount: tiles.length, marked, tileSelected, tileResize
    };
  });

  check('a normal image still shows the overlay', r.plainSelected, JSON.stringify(r));
  check('data-aurora-no-resize images cannot be selected by the API', !r.lockedSelected);
  check('clicking a marked image does not show the overlay', !r.clickSelected);
  check('the resize/rotate methods refuse a marked image',
    r.resized === null && r.rotated === null && r.widthBefore === r.widthAfter && r.rotateAttr === null,
    JSON.stringify({ resized: r.resized, rotated: r.rotated, before: r.widthBefore, after: r.widthAfter }));
  check('the opt-out attribute survives getHTML()', /data-aurora-no-resize/.test(r.saved));
  check('every map tile carries the opt-out attribute', r.tileCount > 0 && r.marked === r.tileCount,
    r.marked + '/' + r.tileCount);
  check('clicking a map tile does not show the overlay', !r.tileSelected);
  check('a map tile cannot be resized', r.tileResize === null, JSON.stringify(r.tileResize));
  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already gone */ }
}
console.log(`${ok}/${total} checks pass`);
if (ok !== total) process.exitCode = 1;
