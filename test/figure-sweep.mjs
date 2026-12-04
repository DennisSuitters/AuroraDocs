// Removing a picture must not leave its frame behind: a <figure> that held only that picture and
// its caption goes whole, while a figure with other images keeps them and their captions. The
// cleanup runs for the image command, the context menu's remove item and a native Backspace.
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

const pageFile = path.join(ROOT, '_figure-sweep-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>figure sweep</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="host"><p>Body</p></div>
<script src="/js/auroradocs.js"></script><script src="/js/aurora-format.js"></script><script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-tables.js"></script><script src="/js/aurora-col-resize.js"></script><script src="/js/aurora-ui.js"></script>
<script src="/js/aurora-modals.js"></script><script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script>
window.ready = AuroraDocs.create('#host', { id: 'figureSweep', iconPath: '/icons/', langPath: '/lang/' })
  .then(function (ed) { window.ed = ed; window.readyEd = true; return ed; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1000, height: 700 } });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_figure-sweep-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.readyEd, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  // The image command: one picture in its figure, caption and all.
  const command = await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<figure><img src="/icons/bold.svg" alt="One"><figcaption>One</figcaption></figure>');
    const img = ed.editable.querySelector('img');
    const r = document.createRange(); r.selectNode(img);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    ed.exec('imageRemove');
    return { figures: ed.editable.querySelectorAll('figure').length, captions: ed.editable.querySelectorAll('figcaption').length, html: ed.getHTML() };
  });
  check('the image command removes the empty figure', command.figures === 0, JSON.stringify(command));
  check('its figcaption goes with it', command.captions === 0, command.html);

  // Two pictures in one figure: only the removed picture and its caption go.
  const shared = await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<figure><img src="/icons/bold.svg" alt="A"><figcaption>A</figcaption>'
      + '<img src="/icons/italic.svg" alt="B"><figcaption>B</figcaption></figure>');
    const img = ed.editable.querySelector('img');
    const r = document.createRange(); r.selectNode(img);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    ed.exec('imageRemove');
    return {
      figures: ed.editable.querySelectorAll('figure').length,
      alts: Array.from(ed.editable.querySelectorAll('img')).map((i) => i.getAttribute('alt')),
      captions: Array.from(ed.editable.querySelectorAll('figcaption')).map((c) => c.textContent)
    };
  });
  check('a figure with another image stays', shared.figures === 1 && shared.alts.join() === 'B', JSON.stringify(shared));
  check('the removed picture takes its caption only', shared.captions.join() === 'B', JSON.stringify(shared));

  // A native delete (Backspace in the page) leaves the same frame; the input sweep clears it.
  const native = await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<figure><img src="/icons/bold.svg" alt="C"><figcaption>Gone</figcaption></figure>');
    ed.editable.querySelector('img').remove();
    ed.editable.dispatchEvent(new Event('input', { bubbles: true }));
    return { figures: ed.editable.querySelectorAll('figure').length, html: ed.getHTML() };
  });
  check('a native delete also clears the empty figure', native.figures === 0, JSON.stringify(native));

  // The browser sometimes leaves an empty paragraph behind instead of nothing at all.
  const wrapper = await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<figure><p><img src="/icons/bold.svg" alt="E"></p><figcaption>E</figcaption></figure>');
    ed.editable.querySelector('img').remove();
    ed.editable.dispatchEvent(new Event('input', { bubbles: true }));
    return { figures: ed.editable.querySelectorAll('figure').length, html: ed.getHTML() };
  });
  check('an empty wrapper left by the browser does not keep the frame', wrapper.figures === 0, JSON.stringify(wrapper));

  // A figure with text is content, not a picture frame: it survives an edit.
  const textFigure = await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<figure><blockquote>Quoted passage</blockquote><figcaption>Source</figcaption></figure>');
    ed.editable.dispatchEvent(new Event('input', { bubbles: true }));
    return { figures: ed.editable.querySelectorAll('figure').length, caption: !!ed.editable.querySelector('figcaption') };
  });
  check('a text figure keeps its content and caption', textFigure.figures === 1 && textFigure.caption, JSON.stringify(textFigure));

  // A picture with its caption is left alone by an ordinary edit.
  const kept = await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<figure><img src="/icons/bold.svg" alt="D"><figcaption>Still here</figcaption></figure>');
    ed.editable.dispatchEvent(new Event('input', { bubbles: true }));
    return { figures: ed.editable.querySelectorAll('figure').length, captions: ed.editable.querySelectorAll('figcaption').length };
  });
  check('an intact figure and caption are untouched', kept.figures === 1 && kept.captions === 1, JSON.stringify(kept));

  // A picture wrapped in a link keeps the caption that follows the link. Deleting another
  // picture in the document runs the sweep, which must not treat this caption as orphaned.
  const linked = await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<figure><a href="#x"><img src="/icons/bold.svg" alt="L"></a><figcaption>Linked</figcaption></figure>'
      + '<p><img src="/icons/italic.svg" alt="Other"></p>');
    ed._removeImage(ed.editable.querySelector('img[alt="Other"]'));
    return {
      figures: ed.editable.querySelectorAll('figure').length,
      captions: Array.from(ed.editable.querySelectorAll('figcaption')).map((c) => c.textContent)
    };
  });
  check('a link-wrapped picture keeps its caption through a sweep', linked.figures === 1 && linked.captions.join() === 'Linked', JSON.stringify(linked));

  // The right-click Remove item takes the same path: the frame and caption go with the picture.
  const menu = await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<figure><img src="/icons/bold.svg" alt="M"><figcaption>Menu</figcaption></figure>');
    const img = ed.editable.querySelector('img');
    ed._onContextMenu({ preventDefault: function () {}, target: img, clientX: 20, clientY: 20 });
    const items = Array.from(document.querySelectorAll('.aurora-contextmenu button'));
    const remove = items.find((b) => /remove|entfernen/i.test(b.textContent));
    if (remove) remove.click();
    return {
      found: !!remove,
      figures: ed.editable.querySelectorAll('figure').length,
      captions: ed.editable.querySelectorAll('figcaption').length
    };
  });
  check('the context menu offers Remove for an image', menu.found === true, JSON.stringify(menu));
  check('the context menu removal clears the frame and caption', menu.figures === 0 && menu.captions === 0, JSON.stringify(menu));

  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} figure sweep checks pass`);
process.exit(ok === total ? 0 : 1);
