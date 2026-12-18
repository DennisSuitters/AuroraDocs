// The content the seven new authoring plugins insert, checked where readers meet it: at 360 px in
// the editor and on a published page, under print media, with the keyboard and through an axe
// scan. Tabs must switch with the arrow keys and links must reach their targets.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AXE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../node_modules/axe-core/axe.min.js');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 500) : ''));
};

const core = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurora-modals.js', 'aurora-commands.js', 'aurora-extras.js'];
const plugins = [
  'content-index/aurora-content-index.js',
  'special-chars/aurora-special-chars.js',
  'tabs/aurora-tabs.js',
  'document-index/aurora-document-index.js',
  'table-of-figures/aurora-table-of-figures.js',
  'gallery/aurora-gallery.js',
  'anchors/aurora-anchors.js',
  'print-layout/aurora-print-layout.js'
];
const pageFile = path.join(ROOT, '_plugin-output-test.html');
const publishedFile = path.join(ROOT, '_plugin-output-published.html');
fs.writeFileSync(pageFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">'
  + '<meta name="viewport" content="width=device-width, initial-scale=1"><title>Plugin output</title>'
  + '<link rel="stylesheet" href="/css/auroradocs.css"></head><body>'
  + '<div id="host"></div>'
  + core.map((f) => '<script src="/js/' + f + '"></script>').join('')
  + '<script src="/vendor/aurorabox.min.js"></script>'
  + plugins.map((f) => '<script src="/plugins/' + f + '"></script>').join('')
  + '<script>window.ready = AuroraDocs.create("#host", {'
  + ' id: "plugin-output", iconPath: "/icons/", langPath: "/lang/", title: "Plugin output test",'
  + ' plugins: ["special-chars", "tabs", "document-index", "table-of-figures", "gallery", "anchors", "print-layout"],'
  + ' pluginOptions: { gallery: { items: ['
  + '   { id: "teal", name: "Teal shapes", src: "shape-teal.svg", alt: "Teal alt", caption: "Teal caption", width: 320, height: 200 },'
  + '   { id: "orange", name: "Orange rings", src: "shape-orange.svg", alt: "Orange alt", caption: "Orange caption", width: 320, height: 200 }'
  + ' ] } },'
  + ' initialContent: "<p>Start.</p>"'
  + '}).then(function (ed) { window.ed = ed; return true; });</script></body></html>');

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox']
});
const errs = [];
try {
  const p = await browser.newPage({ viewport: { width: 360, height: 640 } });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_plugin-output-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const built = await p.evaluate(async () => {
    const ed = window.ed;
    ed.setHTML('<h2 id="intro">Intro</h2>'
      + '<p id="end">Start text with a term and a marker at the end. </p>'
      + '<figure id="logo-figure"><img src="/favicon.svg" alt="Logo alt"><figcaption>Logo caption</figcaption></figure>'
      + '<table><caption>Revenue table</caption><tbody><tr><td>Q1</td><td>120</td></tr></tbody></table>');
    const atEnd = () => {
      const para = ed.editable.querySelector('#end');
      const r = document.createRange();
      r.setStart(para, para.childNodes.length);
      r.collapse(true);
      ed._setSelectionRange(r);
    };
    atEnd();
    ed.getPlugin('tabs').insert([
      { title: 'First tab', body: 'Visible tab body' },
      { title: 'Second tab', body: 'Hidden tab body' }
    ]);
    atEnd();
    await ed.getPlugin('gallery').insert(['orange', 'teal'], 'Overall gallery caption');
    atEnd();
    ed.getPlugin('special-chars').insert('€');
    ed.getPlugin('document-index').markAll('term');
    ed.getPlugin('document-index').build();
    ed.getPlugin('table-of-figures').build();
    atEnd();
    ed.getPlugin('anchors').insert('section-two');
    atEnd();
    ed.getPlugin('anchors').link('intro', 'Jump to intro');
    ed.getPlugin('print-layout').set({
      pageSize: 'A5', margin: '12mm', header: 'Head {title}', footer: 'Foot', pageNumbers: true, title: false
    });
    return { saved: ed.getHTML() };
  });
  const saved = built.saved;
  check('the document carries every new plugin block',
    /class="ad-tabs"/.test(saved) && /Visible tab body/.test(saved) && /Hidden tab body/.test(saved)
      && /class="ad-gallery"/.test(saved) && /alt="Teal alt"/.test(saved)
      && /class="ad-document-index"/.test(saved) && /class="ad-index-term"/.test(saved)
      && /class="ad-figures-list"/.test(saved) && /class="ad-anchor"/.test(saved)
      && /Jump to intro/.test(saved) && /€/.test(saved),
    saved.slice(0, 500));

  // Narrow width in the editor: nothing inserted may push the editable or the page sideways.
  const blocks = ['.ad-tabs', '.ad-gallery', '.ad-gallery-item img', '.ad-document-index', '.ad-figures-list', '#end a'];
  const editorLayout = await p.evaluate((selectors) => {
    const ed = window.ed.editable;
    const er = ed.getBoundingClientRect();
    const out = { pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      editableOverflow: ed.scrollWidth - ed.clientWidth, vw: window.innerWidth, blocks: {} };
    selectors.forEach((sel) => {
      const els = [...document.querySelectorAll(sel)];
      out.blocks[sel] = els.map((el) => {
        const r = el.getBoundingClientRect();
        return {
          left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width),
          shown: r.width > 0 && r.height > 0,
          inside: r.left >= er.left - 1 && r.right <= er.right + 1,
          onScreen: r.left >= -1 && r.right <= window.innerWidth + 1
        };
      });
    });
    return out;
  }, blocks);
  const editorBlocksOk = Object.values(editorLayout.blocks).every((list) =>
    list.every((b) => !b.shown || (b.inside && b.onScreen)));
  check('at 360 px the editor keeps every inserted block inside the column and on screen',
    editorLayout.pageOverflow <= 1 && editorLayout.editableOverflow <= 1
      && editorBlocksOk && Object.values(editorLayout.blocks).every((list) => list.length > 0),
    JSON.stringify(editorLayout));

  await p.evaluate(() => window.ed.closeModals());
  const content = await p.evaluate(() => window.ed.editable.innerHTML);
  fs.writeFileSync(publishedFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1"><title>Published plugin output</title>'
    + '<link rel="stylesheet" href="/plugins/tabs/aurora-tabs.css">'
    + '<link rel="stylesheet" href="/plugins/gallery/aurora-gallery.css">'
    + '<style>body{margin:0;padding:12px;font:16px/1.5 system-ui,sans-serif}#published{max-width:100%;}</style>'
    + '</head><body><main id="published">' + content + '</main></body></html>');

  const pub = await browser.newPage({ viewport: { width: 360, height: 640 } });
  pub.on('pageerror', (e) => errs.push(e.message));
  await pub.goto(BASE + '/_plugin-output-published.html', { waitUntil: 'load' });
  await pub.waitForFunction(() => [...document.images].every((img) => img.complete), null, { timeout: 5000 })
    .catch(() => {});

  const pubLayout = await pub.evaluate((selectors) => {
    const out = {
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      vw: window.innerWidth, blocks: {}
    };
    selectors.forEach((sel) => {
      out.blocks[sel] = [...document.querySelectorAll(sel)].map((el) => {
        const r = el.getBoundingClientRect();
        return {
          left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width),
          shown: r.width > 0 && r.height > 0,
          onScreen: r.left >= -1 && r.right <= window.innerWidth + 1
        };
      });
    });
    out.imagesLoaded = [...document.images].every((img) => img.naturalWidth > 0);
    out.targets = [...document.querySelectorAll('#published a[href^="#"]')].map((a) => ({
      href: a.getAttribute('href'),
      exists: !!document.getElementById(a.getAttribute('href').slice(1))
    }));
    return out;
  }, blocks);
  const pubBlocksOk = Object.values(pubLayout.blocks).every((list) =>
    list.every((b) => !b.shown || b.onScreen));
  check('at 360 px the published page keeps every inserted block on screen with loaded images',
    pubLayout.pageOverflow <= 1 && pubBlocksOk && pubLayout.imagesLoaded
      && Object.values(pubLayout.blocks).every((list) => list.length > 0),
    JSON.stringify(pubLayout));
  check('every link the index, the figure list and the anchors insert reaches a real target',
    pubLayout.targets.length >= 4 && pubLayout.targets.every((t) => t.exists),
    JSON.stringify(pubLayout.targets));

  // Print media on the published page: the selected tab prints, links and lists stay visible.
  await pub.emulateMedia({ media: 'print' });
  const printed = await pub.evaluate(() => {
    const visible = (el) => {
      if (!el) return false;
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    };
    const panels = [...document.querySelectorAll('.ad-tab-panel')];
    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    return {
      panels: panels.map((el) => getComputedStyle(el).display),
      tabsVisible: visible(document.querySelector('.ad-tabs')),
      galleryVisible: visible(document.querySelector('.ad-gallery')),
      captionVisible: visible(document.querySelector('.ad-gallery-item figcaption')),
      indexVisible: visible(document.querySelector('.ad-document-index a')),
      figuresVisible: visible(document.querySelector('.ad-figures-list a')),
      anchorLinkVisible: visible(document.querySelector('#end a')),
      overflow
    };
  });
  check('print media shows the selected tab and keeps the gallery, lists and anchor link',
    printed.panels.length === 2 && printed.panels[0] === 'block' && printed.panels[1] === 'none'
      && printed.tabsVisible && printed.galleryVisible && printed.captionVisible
      && printed.indexVisible && printed.figuresVisible && printed.anchorLinkVisible
      && printed.overflow <= 1,
    JSON.stringify(printed));
  await pub.emulateMedia({ media: 'screen' });

  // Keyboard: the radio controls switch tabs with the arrow keys and show a focus ring.
  await pub.evaluate(() => { window.scrollTo(0, 0); if (document.activeElement) document.activeElement.blur(); });
  let focusedRadio = null;
  for (let i = 0; i < 20 && !focusedRadio; i++) {
    await pub.keyboard.press('Tab');
    const now = await pub.evaluate(() => {
      const a = document.activeElement;
      return a && a.tagName === 'INPUT' && a.type === 'radio' && a.closest('.ad-tabs')
        ? { id: a.id, checked: a.checked, label: (document.querySelector('label[for="' + CSS.escape(a.id) + '"]') || {}).textContent || '' }
        : null;
    });
    if (now) focusedRadio = now;
  }
  check('Tab reaches the tab controls and each radio has a label', !!focusedRadio && !!focusedRadio.label.trim(),
    JSON.stringify(focusedRadio));
  const afterArrow = await (async () => {
    if (!focusedRadio) return null;
    await pub.keyboard.press('ArrowRight');
    await pub.waitForTimeout(40);
    return pub.evaluate(() => {
      const inputs = [...document.querySelectorAll('.ad-tabs input[type="radio"]')];
      const panels = [...document.querySelectorAll('.ad-tab-panel')];
      const labels = [...document.querySelectorAll('.ad-tabs label')];
      const focus = document.activeElement;
      const focusedIndex = inputs.indexOf(focus);
      return {
        checked: inputs.map((i) => i.checked),
        panels: panels.map((p) => getComputedStyle(p).display),
        focusedIndex,
        labelTexts: labels.map((l) => l.textContent.trim()),
        outline: focusedIndex >= 0 ? getComputedStyle(labels[focusedIndex]).outlineStyle : '',
        backgrounds: labels.map((l) => getComputedStyle(l).backgroundColor)
      };
    });
  })();
  check('ArrowRight moves the tab selection, panel and focus ring',
    !!afterArrow && afterArrow.checked.join(',') === 'false,true'
      && afterArrow.panels.join(',') === 'none,block'
      && afterArrow.focusedIndex === 1 && afterArrow.outline !== 'none'
      && afterArrow.backgrounds[1] !== afterArrow.backgrounds[0],
    JSON.stringify(afterArrow));
  const afterLeft = await (async () => {
    if (!focusedRadio) return null;
    await pub.keyboard.press('ArrowLeft');
    await pub.waitForTimeout(40);
    return pub.evaluate(() => {
      const inputs = [...document.querySelectorAll('.ad-tabs input[type="radio"]')];
      const panels = [...document.querySelectorAll('.ad-tab-panel')];
      return { checked: inputs.map((i) => i.checked), panels: panels.map((p) => getComputedStyle(p).display) };
    });
  })();
  check('ArrowLeft returns to the first tab panel',
    !!afterLeft && afterLeft.checked.join(',') === 'true,false'
      && afterLeft.panels.join(',') === 'block,none',
    JSON.stringify(afterLeft));

  // Screen-reader surface: names on controls, links and images, plus an axe scan of the page root.
  const names = await pub.evaluate(() => {
    const root = document.getElementById('published');
    const text = (el) => (el.textContent || '').trim();
    const radios = [...root.querySelectorAll('.ad-tabs input[type="radio"]')];
    const labels = radios.map((input) => {
      const label = input.id && document.querySelector('label[for="' + CSS.escape(input.id) + '"]');
      return label ? text(label) : input.getAttribute('aria-label') || '';
    });
    const imgs = [...root.querySelectorAll('img')].map((img) => img.getAttribute('alt') || '');
    const links = [...root.querySelectorAll('a')].map((a) => {
      const fromImg = a.querySelector('img');
      return text(a) || (fromImg && fromImg.getAttribute('alt')) || a.getAttribute('aria-label') || '';
    });
    return {
      radios: radios.length, labels, imgs, links,
      unnamedLinks: links.filter((name) => !name).length,
      unnamedImages: imgs.filter((alt) => !alt).length,
      groupText: text(root).length
    };
  });
  check('tabs, gallery images and links carry accessible names',
    names.radios === 2 && names.labels.every((l) => l.length > 0)
      && names.unnamedImages === 0 && names.unnamedLinks === 0 && names.groupText > 40,
    JSON.stringify(names));

  await pub.addScriptTag({ path: AXE });
  const scan = await pub.evaluate(async () => {
    const root = document.getElementById('published');
    const res = await axe.run(root, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } });
    return res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
  });
  check('the published plugin output has no serious axe violations', scan.length === 0,
    scan.map((v) => v.id + '×' + v.nodes).join(', '));

  // Clicking an index link moves to its marked term.
  const linked = await pub.evaluate(() => {
    const a = document.querySelector('.ad-document-index a');
    if (!a) return null;
    a.click();
    return { href: a.getAttribute('href'), hash: location.hash };
  });
  check('an index link jumps to the marked term', !!linked && linked.hash === linked.href,
    JSON.stringify(linked));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already gone */ }
  try { fs.unlinkSync(publishedFile); } catch (e) { /* already gone */ }
}

console.log(ok + '/' + total + ' plugin output checks pass');
process.exit(ok === total ? 0 : 1);
