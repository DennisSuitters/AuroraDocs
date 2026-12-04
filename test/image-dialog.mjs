// The image dialog must edit one picture at a time. Sharing a <figure> with another picture,
// keeping that picture's caption, making the dialog's size win over the resizer's inline style,
// marking an image decorative, and removing it are all checked here.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 500) : ''));
};

const pageFile = path.join(ROOT, '_image-dialog-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>image dialog</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="host"><p>Body</p></div>
<script src="/js/auroradocs.js"></script><script src="/js/aurora-format.js"></script><script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-tables.js"></script><script src="/js/aurora-col-resize.js"></script><script src="/js/aurora-ui.js"></script>
<script src="/js/aurora-modals.js"></script><script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script>
window.ready = AuroraDocs.create('#host', { id: 'imageDialog', iconPath: '/icons/', langPath: '/lang/', dialog: { engine: 'native' } })
  .then(function (ed) { window.ed = ed; window.readyEd = true; return ed; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1000, height: 700 } });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_image-dialog-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.readyEd, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const result = await p.evaluate(() => {
    const ed = window.ed;
    const out = {};
    // Dialogs close with an animation, so the previous one can still be [open] while the next
    // is built. The newest one is the dialog under test.
    const dlg = () => Array.from(document.querySelectorAll('dialog.aurora-dialog[open]')).pop();
    const ctl = (label) => dlg().querySelector('[aria-label="' + label + '"]');
    const box = (text) => Array.from(dlg().querySelectorAll('.aurora-field-check'))
      .find((el) => el.textContent.trim() === text).querySelector('input');
    const apply = () => dlg().querySelector('.aurora-primary').click();
    const open = (img) => ed.openModal('image', img ? { target: img } : {});

    // 1. Editing one picture in a shared figure keeps its sibling and that sibling's caption.
    ed.setHTML('<figure><img alt="A" src="/icons/bold.svg"><figcaption>A caption</figcaption>'
      + '<img alt="B" src="/icons/italic.svg"><figcaption>B caption</figcaption></figure>');
    open(ed.editable.querySelector('img'));
    ctl('Caption').value = 'A caption, edited';
    apply();
    out.shared = {
      figures: ed.editable.querySelectorAll('figure').length,
      alts: Array.from(ed.editable.querySelectorAll('img')).map((i) => i.getAttribute('alt')),
      captions: Array.from(ed.editable.querySelectorAll('figcaption')).map((c) => c.textContent),
      html: ed.getHTML()
    };

    // 2. Unchecking the figure moves only this picture out; the figure keeps the other one.
    ed.setHTML('<figure><img alt="A" src="/icons/bold.svg"><figcaption>A caption</figcaption>'
      + '<img alt="B" src="/icons/italic.svg"><figcaption>B caption</figcaption></figure>');
    const a2 = ed.editable.querySelector('img');
    open(a2);
    box('Wrap in figure').click();
    apply();
    out.unwrap = {
      figures: ed.editable.querySelectorAll('figure').length,
      aInFigure: !!a2.closest('figure'),
      bInFigure: !!ed.editable.querySelector('img[alt="B"]').closest('figure'),
      captions: Array.from(ed.editable.querySelectorAll('figcaption')).map((c) => c.textContent)
    };

    // 3. The dialog's width wins over the inline size the resizer writes.
    ed.setHTML('<p><img alt="Sized" src="/icons/bold.svg" width="300" height="120" style="width:300px;height:120px"></p>');
    const sized = ed.editable.querySelector('img');
    open(sized);
    ctl('Width').value = '500';
    apply();
    out.size = { style: sized.style.width, attr: sized.getAttribute('width'), inlineHeight: sized.style.height };

    // 4. Decorative: alt="" plus the flag, with the alt field disabled while checked.
    ed.setHTML('<p><img alt="Old" src="/icons/bold.svg"></p>');
    const decImg = ed.editable.querySelector('img');
    open(decImg);
    const dec = box('Decorative image');
    dec.click();
    out.altDisabled = ctl('Alt text').disabled;
    apply();
    out.decorative = { alt: decImg.getAttribute('alt'), flag: decImg.getAttribute('data-decorative') };

    // 5. An unchanged caption keeps its markup: only the caption text is ever rewritten.
    ed.setHTML('<figure><img alt="Rich" src="/icons/bold.svg"><figcaption>Photo by <em>Ada</em></figcaption></figure>');
    const rich = ed.editable.querySelector('img');
    open(rich);
    ctl('Title').value = 'A title';
    apply();
    out.richCaption = ed.editable.querySelector('figcaption').innerHTML;

    // 6. The caption field is disabled with the figure box, so a caption cannot be typed and lost.
    ed.setHTML('<p><img alt="Opt" src="/icons/bold.svg"></p>');
    open(ed.editable.querySelector('img'));
    out.captionInitialDisabled = ctl('Caption').disabled;   // no figure: nothing to caption
    box('Wrap in figure').click();
    out.captionEnabled = !ctl('Caption').disabled;
    box('Wrap in figure').click();
    out.captionDisabled = ctl('Caption').disabled;
    apply();

    // 7. The dialog can remove the picture and leaves the caret inside the editor.
    ed.setHTML('<figure><img alt="Gone" src="/icons/bold.svg"><figcaption>Gone caption</figcaption></figure>');
    const gone = ed.editable.querySelector('img');
    open(gone);
    dlg().querySelector('.aurora-img-remove').click();
    const sel = window.getSelection();
    out.removed = {
      figures: ed.editable.querySelectorAll('figure').length,
      imgs: ed.editable.querySelectorAll('img').length,
      captions: ed.editable.querySelectorAll('figcaption').length,
      caretInside: !!(sel.anchorNode && ed.editable.contains(sel.anchorNode))
    };

    // 8. Responsive markup survives the editor's own sanitiser; an unsafe srcset candidate does not.
    out.responsive = ed.sanitize('<picture><source srcset="/a-2x.jpg 2x"><img alt="A" src="/a.jpg" srcset="/a.jpg 1x" loading="lazy"></picture>');
    out.unsafeSrcset = ed.sanitize('<img alt="B" src="/b.jpg" srcset="javascript:alert(1) 1x">');
    out.badDescriptors = ['/a.jpg 0w', '/a.jpg 2q', '/a.jpg 1x, /b.jpg 1x', '/a.jpg 1x 2x']
      .map((s) => /srcset=/.test(ed.sanitize('<img alt="D" src="/d.jpg" srcset="' + s + '">')));
    out.goodDescriptors = ed.sanitize('<img alt="G" src="/g.jpg" srcset="/g-15.jpg 1.5x, /g-800.jpg 800w">');

    // 8b. A <picture>'s sources are visible in the dialog, editable, and removable.
    ed.setHTML('<picture><source srcset="/old.webp" media="(min-width: 700px)" type="image/webp"><img alt="Resp" src="/p.jpg"></picture>');
    const resp = ed.editable.querySelector('img');
    open(resp);
    const rows = dlg().querySelectorAll('.aurora-img-source');
    out.pictureRows = {
      count: rows.length,
      media: rows[0] && rows[0].querySelector('input[aria-label="Media condition"]').value,
      type: rows[0] && rows[0].querySelector('input[aria-label="Type"]').value
    };
    rows[0].querySelector('input[aria-label="Srcset"]').value = '/new.webp 2x';
    Array.from(dlg().querySelectorAll('button')).find((b) => b.textContent.trim() === 'Add source').click();
    const added = dlg().querySelectorAll('.aurora-img-source');
    added[added.length - 1].querySelector('input[aria-label="Srcset"]').value = '/small.webp';
    apply();
    out.pictureEdited = {
      sources: Array.from(ed.editable.querySelectorAll('picture source')).map((s) => s.getAttribute('srcset')),
      media: ed.editable.querySelector('picture source').getAttribute('media'),
      imgInside: !!ed.editable.querySelector('picture img[alt="Resp"]')
    };
    open(ed.editable.querySelector('img'));
    Array.from(dlg().querySelectorAll('.aurora-img-source-remove')).forEach((b) => b.click());
    apply();
    out.pictureUnwrapped = {
      pictures: ed.editable.querySelectorAll('picture').length,
      imgs: ed.editable.querySelectorAll('img').length
    };

    // 9. A dropped file over the embed limit is refused, with a message, and nothing is inserted.
    ed.setHTML('<p>Drop target</p>');
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array(5 * 1024 * 1024)], 'big.png', { type: 'image/png' }));
    ed.editable.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    out.bigDrop = { images: ed.editable.querySelectorAll('img').length, status: ed.statusLeft.textContent };

    // 10. A new picture is not wrapped unless the author asks for a figure.
    ed.setHTML('<p>Start</p>');
    const para = ed.editable.querySelector('p');
    const r = document.createRange(); r.selectNodeContents(para); r.collapse(false);
    const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    open(null);
    out.newFigureDefault = box('Wrap in figure').checked;
    ctl('Caption').value = '';
    dlg().querySelectorAll('.aurora-field input[type="text"]')[0].value = '/icons/bold.svg';
    apply();
    out.newImage = { figures: ed.editable.querySelectorAll('figure').length, imgs: ed.editable.querySelectorAll('img').length };

    // 11. Wrapping a picture that sits in a paragraph moves the figure out of the paragraph:
    // a <figure> inside <p> is invalid and the browser would re-parse it on the next load.
    ed.setHTML('<p><img alt="InP" src="/icons/bold.svg"></p>');
    const inP = ed.editable.querySelector('img');
    open(inP);
    box('Wrap in figure').click();
    apply();
    const wrappedFig = ed.editable.querySelector('figure');
    out.wrapInParagraph = {
      figureParent: wrappedFig && wrappedFig.parentNode === ed.editable ? 'EDITABLE' : (wrappedFig && wrappedFig.parentNode.nodeName),
      imgInFigure: !!inP.closest('figure'),
      paragraphs: ed.editable.querySelectorAll('p').length,
      html: ed.getHTML()
    };
    return out;
  });

  check('editing one picture keeps the other picture in its figure', result.shared.figures === 1 && result.shared.alts.join() === 'A,B', JSON.stringify(result.shared));
  check('and keeps the other picture\'s caption; only its own changes', result.shared.captions.join('|') === 'A caption, edited|B caption', JSON.stringify(result.shared));
  check('unchecking the figure moves only that picture out', result.unwrap.figures === 1 && !result.unwrap.aInFigure && result.unwrap.bInFigure, JSON.stringify(result.unwrap));
  check('the unwrapped picture takes its caption, the other keeps its own', result.unwrap.captions.join('|') === 'B caption', JSON.stringify(result.unwrap));
  check('the dialog width replaces the resizer\'s inline width', result.size.style === '500px' && result.size.attr === '500', JSON.stringify(result.size));
  check('a decorative image gets alt="" and the flag', result.decorative.alt === '' && result.decorative.flag === 'true', JSON.stringify(result.decorative));
  check('the alt field is disabled while decorative is checked', result.altDisabled === true, String(result.altDisabled));
  check('an unchanged caption keeps its markup', /<em>Ada<\/em>/.test(result.richCaption), result.richCaption);
  check('the caption field follows the figure box', result.captionInitialDisabled === true && result.captionEnabled === true && result.captionDisabled === true, JSON.stringify([result.captionInitialDisabled, result.captionEnabled, result.captionDisabled]));
  check('the remove action deletes the picture, frame and caption', result.removed.figures === 0 && result.removed.imgs === 0 && result.removed.captions === 0, JSON.stringify(result.removed));
  check('the caret stays inside the editor after removal', result.removed.caretInside === true, JSON.stringify(result.removed));
  check('responsive picture markup survives the sanitiser', /<picture>/.test(result.responsive) && /srcset=/.test(result.responsive) && /loading="lazy"/.test(result.responsive), result.responsive);
  check('an unsafe srcset candidate is dropped', !/srcset=/.test(result.unsafeSrcset), result.unsafeSrcset);
  check('a bad or duplicate srcset descriptor is dropped', result.badDescriptors.every((kept) => !kept), JSON.stringify(result.badDescriptors));
  check('valid width and density descriptors survive', /srcset=/.test(result.goodDescriptors), result.goodDescriptors);
  check('the dialog shows a picture\'s source rows with media and type', result.pictureRows.count === 1 && result.pictureRows.media === '(min-width: 700px)' && result.pictureRows.type === 'image/webp', JSON.stringify(result.pictureRows));
  check('sources can be edited and added from the dialog', result.pictureEdited.sources.length === 2 && result.pictureEdited.sources[0] === '/new.webp 2x' && result.pictureEdited.imgInside, JSON.stringify(result.pictureEdited));
  check('removing every source unwraps the picture', result.pictureUnwrapped.pictures === 0 && result.pictureUnwrapped.imgs === 1, JSON.stringify(result.pictureUnwrapped));
  check('a dropped 5 MB image is refused with a message', result.bigDrop.images === 0 && /too large/i.test(result.bigDrop.status), JSON.stringify(result.bigDrop));
  check('a new picture defaults to no figure', result.newFigureDefault === false, String(result.newFigureDefault));
  check('inserting it adds just the picture', result.newImage.figures === 0 && result.newImage.imgs === 1, JSON.stringify(result.newImage));
  check('wrapping a picture in a paragraph moves the figure to block level', result.wrapInParagraph.figureParent === 'EDITABLE' && result.wrapInParagraph.imgInFigure === true, JSON.stringify(result.wrapInParagraph));
  check('the emptied paragraph does not stay behind', result.wrapInParagraph.paragraphs === 0, JSON.stringify(result.wrapInParagraph));
  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} image dialog checks pass`);
process.exit(ok === total ? 0 : 1);
