// Focused checks for the seven writing and layout plugins: tabs markup survives the sanitiser,
// document index marks and builds an index, table of figures assigns stable ids, gallery inserts
// chosen media, anchors insert, link and remove, print layout stores its settings and special
// characters insert as text.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name
    + (detail && !pass ? '  ' + String(detail).slice(0, 500) : ''));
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
const pageFile = path.join(ROOT, '_plugin-tools-test.html');
fs.writeFileSync(pageFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">'
  + '<title>Plugin tools</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>'
  + '<div id="host"></div>'
  + core.map((f) => '<script src="/js/' + f + '"></script>').join('')
  + '<script src="/vendor/aurorabox.min.js"></script>'
  + plugins.map((f) => '<script src="/plugins/' + f + '"></script>').join('')
  + '<script>window.ready = AuroraDocs.create("#host", {'
  + ' id: "plugin-tools", iconPath: "/icons/", langPath: "/lang/", title: "Plugin tools test",'
  + ' plugins: ["special-chars", "tabs", "document-index", "table-of-figures", "gallery", "anchors", "print-layout"],'
  + ' pluginOptions: { gallery: { index: "/gallery-fixture/index.json", items: ['
  + '   { id: "teal-box", name: "Teal shapes", src: "shape-teal.svg", alt: "Teal alt", caption: "Teal caption", width: 320, height: 200 },'
  + '   { id: "orange-rings", name: "Orange rings", src: "shape-orange.svg", alt: "Orange alt", width: 320, height: 200 },'
  + '   { id: "bad id", name: "Bad id", src: "shape.svg", alt: "Bad id" },'
  + '   { id: "bad-src", name: "Bad src", src: "../escape.svg", alt: "Bad src" }'
  + ' ] } },'
  + ' print: { pageSize: "Letter", margin: "12mm", header: "Old header", footer: "Old footer", pageNumbers: false, title: true },'
  + ' initialContent: "<p>Start.</p>"'
  + '}).then(function (ed) { window.ed = ed; return true; });</script>'
  + '<script>window.makeAlt = function (config) {'
  + ' var host = document.createElement("div"); document.body.appendChild(host);'
  + ' return AuroraDocs.create(host, Object.assign({ iconPath: "/icons/", langPath: "/lang/" }, config))'
  + '   .then(function (ed) { return { ed: ed, host: host }; });'
  + '}; window.dropAlt = function (pair) { pair.ed.destroy(); pair.host.remove(); };</script></body></html>');

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--ignore-certificate-errors']
});
const errs = [];
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_plugin-tools-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  // 1. Tabs: script-free radio markup and a sanitiser round trip.
  const tabs = await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<p>Before</p>');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.setStart(para.firstChild, para.firstChild.length);
    r.collapse(true);
    ed._setSelectionRange(r);
    const api = ed.getPlugin('tabs');
    const made = api.insert([
      { title: 'One', body: 'Alpha\nBeta' },
      { title: 'Two', body: 'Gamma' }
    ]);
    const live = ed.editable.querySelector('.ad-tabs');
    const saved = ed.getHTML();
    const clean = AuroraDocs.sanitize(saved);
    const tpl = document.createElement('template');
    tpl.innerHTML = clean;
    const round = tpl.content.querySelector('.ad-tabs');
    const capped = api.insert(Array.from({ length: 8 }, (_, i) => ({ title: 'T' + i, body: 'B' + i })));
    const last = ed.editable.querySelectorAll('.ad-tabs');
    function describe(root) {
      if (!root) return null;
      const inputs = Array.from(root.querySelectorAll('.ad-tab input[type="radio"]'));
      return {
        tabs: root.querySelectorAll('.ad-tab').length,
        names: inputs.map((i) => i.name),
        ids: inputs.map((i) => i.id),
        labels: Array.from(root.querySelectorAll('.ad-tab label')).map((l) => l.getAttribute('for')),
        titles: Array.from(root.querySelectorAll('.ad-tab label')).map((l) => l.textContent),
        panels: Array.from(root.querySelectorAll('.ad-tab-panel')).map((p) => p.textContent),
        checked: inputs.map((i) => i.checked),
        auroraClass: /class="[^"]*aurora-/.test(root.outerHTML)
      };
    }
    return {
      direct: describe(made),
      live: describe(live),
      saved,
      clean,
      round: describe(round),
      max: api.maxTabs,
      cappedTabs: last[last.length - 1].querySelectorAll('.ad-tab').length,
      cappedCount: last.length,
      cappedDirect: capped.querySelectorAll('.ad-tab').length
    };
  });
  const tabsMarkupOk = tabs.live
    && tabs.live.tabs === 2
    && tabs.live.names.every((n) => n === 'ad-tabs-1')
    && tabs.live.ids.join(',') === 'ad-tabs-1-1,ad-tabs-1-2'
    && tabs.live.labels.join(',') === tabs.live.ids.join(',')
    && tabs.live.titles.join(',') === 'One,Two'
    && tabs.live.checked.join(',') === 'true,false'
    && tabs.live.panels[0].indexOf('Alpha') >= 0 && tabs.live.panels[0].indexOf('Beta') >= 0
    && tabs.live.panels[1] === 'Gamma'
    && !tabs.live.auroraClass;
  check('tabs insert radio markup, labels and editable panels', tabsMarkupOk, JSON.stringify(tabs.live));
  check('tabs markup survives the sanitiser unchanged',
    tabs.saved === tabs.clean && JSON.stringify(tabs.round) === JSON.stringify(tabs.live),
    JSON.stringify({ saved: tabs.saved, clean: tabs.clean, round: tabs.round }));
  check('tabs are limited to six per block',
    tabs.max === 6 && tabs.cappedDirect === 6 && tabs.cappedTabs === 6 && tabs.cappedCount === 2,
    JSON.stringify({ max: tabs.max, direct: tabs.cappedDirect, live: tabs.cappedTabs, blocks: tabs.cappedCount }));

  // 2. Document index: mark-all skips headings and partial words, then builds a linked index.
  const index = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('document-index');
    ed.setHTML('<h2>Aurora heading</h2><p>Aurora here. Another aurora and AuroraDocs. Aurora.</p><p>Beta beta.</p>');
    const first = api.markAll('aurora');
    const again = api.markAll('aurora');
    const second = api.markAll('beta');
    const spans = Array.from(ed.editable.querySelectorAll('span.ad-index-term'))
      .map((s) => ({ id: s.id, text: s.textContent }));
    const entries = api.entries();
    const built = api.build();
    const sections = ed.editable.querySelectorAll('.ad-document-index').length;
    const section = ed.editable.querySelector('.ad-document-index');
    const headings = section
      ? Array.from(section.querySelectorAll('li strong')).map((x) => x.textContent) : [];
    const links = section
      ? Array.from(section.querySelectorAll('a')).map((a) => ({ href: a.getAttribute('href'), text: a.textContent })) : [];
    const rebuilt = api.build();
    const sectionsAfter = ed.editable.querySelectorAll('.ad-document-index').length;
    const html = ed.getHTML();
    return {
      first, again, second, spans,
      entries: entries.map((e) => ({ term: e.term, count: e.count, ids: e.ids })),
      built, sections, headings, links, rebuilt, sectionsAfter, html
    };
  });
  check('mark-all marks whole words in body text only',
    index.first === 3 && index.again === 0 && index.second === 2 && index.spans.length === 5,
    JSON.stringify({ first: index.first, again: index.again, second: index.second, spans: index.spans }));
  check('marked terms have unique ids',
    new Set(index.spans.map((s) => s.id)).size === 5
      && index.spans.every((s) => /^ad-idx-\d+$/.test(s.id)),
    JSON.stringify(index.spans));
  check('entries group case-insensitively and sort by term',
    index.entries.length === 2
      && index.entries[0].term.toLowerCase() === 'aurora' && index.entries[0].count === 3
      && index.entries[0].ids.length === 3
      && index.entries[1].term.toLowerCase() === 'beta' && index.entries[1].count === 2,
    JSON.stringify(index.entries));
  check('build adds one linked index section and rebuilds it in place',
    index.built === true && index.rebuilt === true
      && index.sections === 1 && index.sectionsAfter === 1
      && index.headings.join(',') === 'Aurora,Beta'
      && index.links.length === 5
      && index.links[0].href === '#' + index.entries[0].ids[0]
      && /class="ad-document-index"/.test(index.html),
    JSON.stringify({ built: index.built, rebuilt: index.rebuilt, sections: index.sections,
      headings: index.headings, links: index.links, html: index.html.slice(0, 240) }));

  // 3. Table of figures: stable ids for figures and tables, skipping galleries and itself.
  const tof = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('table-of-figures');
    ed.setHTML(
      '<p>Intro</p>'
      + '<figure id="keep-me"><img src="/favicon.svg" alt="Logo"><figcaption>Logo</figcaption></figure>'
      + '<figure><img src="/favicon.svg" alt="Chart"><figcaption>Sales over time</figcaption></figure>'
      + '<figure class="ad-gallery"><img src="/favicon.svg" alt="Gallery"><figcaption>Gallery picture</figcaption></figure>'
      + '<table><caption>Totals</caption><tbody><tr><td>1</td></tr></tbody></table>'
      + '<table><tbody><tr><td>2</td></tr></tbody></table>'
    );
    const entries = api.entries();
    const figureIds = Array.from(ed.editable.querySelectorAll('figure'))
      .map((f) => ({ id: f.id, cls: f.className }));
    const tableIds = Array.from(ed.editable.querySelectorAll('table')).map((t) => t.id);
    const built = api.build();
    const list = ed.editable.querySelector('.ad-figures-list');
    const headings = list ? Array.from(list.querySelectorAll('h2')).map((h) => h.textContent) : [];
    const links = list
      ? Array.from(list.querySelectorAll('a')).map((a) => ({ href: a.getAttribute('href'), text: a.textContent })) : [];
    const rebuilt = api.build();
    const lists = ed.editable.querySelectorAll('.ad-figures-list').length;
    const entriesAfter = api.entries().map((e) => ({ kind: e.kind, n: e.n, id: e.id, caption: e.caption }));
    return {
      entries: entries.map((e) => ({ kind: e.kind, n: e.n, id: e.id, caption: e.caption, label: e.label })),
      figureIds, tableIds, built, headings, links, rebuilt, lists, entriesAfter
    };
  });
  check('table of figures keeps existing ids and assigns missing figure and table ids',
    tof.entries.length === 3
      && tof.entries[0].id === 'keep-me' && tof.entries[1].id === 'ad-fig-2'
      && tof.entries[2].id === 'ad-tab-1'
      && tof.figureIds[0].id === 'keep-me' && tof.figureIds[1].id === 'ad-fig-2'
      && tof.figureIds[2].id === '' && tof.tableIds[0] === 'ad-tab-1' && tof.tableIds[1] === '',
    JSON.stringify({ entries: tof.entries, figures: tof.figureIds, tables: tof.tableIds }));
  check('table of figures skips galleries and builds linked lists',
    tof.built === true && tof.rebuilt === true && tof.lists === 1
      && tof.headings.join(',') === 'Figures,Tables'
      && tof.links.length === 3
      && tof.links[0].href === '#keep-me' && tof.links[1].href === '#ad-fig-2'
      && tof.links[2].href === '#ad-tab-1'
      && tof.entriesAfter[1].id === 'ad-fig-2' && tof.entriesAfter[2].id === 'ad-tab-1',
    JSON.stringify({ headings: tof.headings, links: tof.links, after: tof.entriesAfter }));

  // 4. Gallery: normalise the inline media list and insert chosen entries in order.
  const gallery = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('gallery');
    const items = await api.items();
    ed.setHTML('<p>Before</p>');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.setStart(para.firstChild, para.firstChild.length);
    r.collapse(true);
    ed._setSelectionRange(r);
    const inserted = await api.insert(['orange-rings', 'teal-box', 'orange-rings', 'missing'], 'Overall caption');
    const missing = await api.insert('missing', 'No');
    const root = ed.editable.querySelector('figure.ad-gallery');
    const saved = ed.getHTML();
    const tpl = document.createElement('template');
    tpl.innerHTML = saved;
    const round = tpl.content.querySelector('figure.ad-gallery');
    const cells = root ? Array.from(root.querySelectorAll('figure.ad-gallery-item')) : [];
    return {
      items: items.map((item) => ({ id: item.id, src: item.src, caption: item.caption })),
      inserted, missing, saved,
      cells: cells.map((cell) => {
        const img = cell.querySelector('img');
        const a = cell.querySelector('a');
        const cap = cell.querySelector('figcaption');
        return {
          src: img && img.getAttribute('src'), alt: img && img.getAttribute('alt'),
          width: img && img.getAttribute('width'), height: img && img.getAttribute('height'),
          loading: img && img.getAttribute('loading'),
          href: a && a.getAttribute('href'), target: a && a.getAttribute('target'),
          rel: a && a.getAttribute('rel'), caption: cap ? cap.textContent : null
        };
      }),
      overall: root ? (root.querySelector(':scope > figcaption.ad-gallery-caption') || {}).textContent || '' : '',
      auroraClass: root ? !!root.querySelector('[class*="aurora-"]') : true,
      roundOk: !!round && round.querySelectorAll('figure.ad-gallery-item').length === 2
    };
  });
  check('gallery normalises inline items and resolves relative sources',
    gallery.items.length === 2
      && gallery.items[0].id === 'teal-box'
      && gallery.items[0].src === '/gallery-fixture/shape-teal.svg'
      && gallery.items[0].caption === 'Teal caption'
      && gallery.items[1].id === 'orange-rings'
      && gallery.items[1].caption === undefined,
    JSON.stringify(gallery.items));
  check('gallery insert uses chosen order, links, sizes and captions',
    gallery.inserted === true && gallery.missing === false
      && gallery.cells.length === 2
      && gallery.cells[0].src === '/gallery-fixture/shape-orange.svg'
      && gallery.cells[0].alt === 'Orange alt'
      && gallery.cells[0].href === '/gallery-fixture/shape-orange.svg'
      && gallery.cells[0].target === '_blank' && gallery.cells[0].rel === 'noopener noreferrer'
      && gallery.cells[0].width === '320' && gallery.cells[0].height === '200'
      && gallery.cells[0].loading === 'lazy' && gallery.cells[0].caption === null
      && gallery.cells[1].src === '/gallery-fixture/shape-teal.svg'
      && gallery.cells[1].caption === 'Teal caption'
      && gallery.overall === 'Overall caption'
      && !gallery.auroraClass && gallery.roundOk,
    JSON.stringify(gallery));

  // 5. Anchors: insert a marker, link to an existing target, then remove both.
  const anchors = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('anchors');
    ed.setHTML('<h2 id="intro">Intro</h2><p>Some text.</p>');
    const before = api.anchors().map((a) => a.id);
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.setStart(para.firstChild, 4);
    r.collapse(true);
    ed._setSelectionRange(r);
    const inserted = api.insert('New Section!');
    const duplicate = api.insert('new-section');
    const marker = ed.editable.querySelector('span.ad-anchor');
    const linked = api.link('intro', 'Jump there');
    const missingLink = api.link('missing', 'Nope');
    const link = ed.editable.querySelector('p a');
    const afterInsert = api.anchors().map((a) => a.id);
    const htmlBeforeRemove = ed.getHTML();
    const tpl = document.createElement('template');
    tpl.innerHTML = htmlBeforeRemove;
    const savedMarker = tpl.content.querySelector('#new-section.ad-anchor');
    const savedLink = tpl.content.querySelector('p a[href="#intro"]');
    const removedMarker = api.remove('new-section');
    const markerGone = !ed.editable.querySelector('#new-section');
    const removedHeading = api.remove('intro');
    const heading = ed.editable.querySelector('h2');
    const headingId = heading ? heading.getAttribute('id') : null;
    const after = api.anchors().map((a) => a.id);
    return {
      before, inserted, duplicate,
      marker: marker && { id: marker.id, cls: marker.className, title: marker.getAttribute('title'), text: marker.textContent },
      linked, missingLink,
      link: link && { href: link.getAttribute('href'), text: link.textContent },
      afterInsert,
      savedMarker: !!savedMarker, savedLink: !!savedLink, htmlBeforeRemove,
      removedMarker, markerGone, removedHeading, headingExists: !!heading, headingId, after
    };
  });
  check('anchors list existing targets and insert a slugged marker',
    anchors.before.join(',') === 'intro'
      && anchors.inserted === true && anchors.duplicate === false
      && anchors.marker && anchors.marker.id === 'new-section'
      && anchors.marker.cls === 'ad-anchor' && anchors.marker.text === ''
      && anchors.afterInsert.join(',') === 'intro,new-section',
    JSON.stringify(anchors));
  check('anchors link to an existing target and keep both through the sanitiser',
    anchors.linked === true && anchors.missingLink === false
      && anchors.link && anchors.link.href === '#intro' && anchors.link.text === 'Jump there'
      && anchors.savedMarker && anchors.savedLink
      && /class="ad-anchor"/.test(anchors.htmlBeforeRemove)
      && /href="#intro"/.test(anchors.htmlBeforeRemove),
    JSON.stringify(anchors));
  check('anchors remove the marker and clear an id from a heading',
    anchors.removedMarker === true && anchors.markerGone
      && anchors.removedHeading === true && anchors.headingExists && anchors.headingId === null
      && anchors.after.length === 0,
    JSON.stringify({ removedMarker: anchors.removedMarker, markerGone: anchors.markerGone,
      removedHeading: anchors.removedHeading, headingExists: anchors.headingExists,
      headingId: anchors.headingId, after: anchors.after }));

  // 6. Print layout: merge core print options, accept CSS page sizes, store and restore.
  const print = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('print-layout');
    const initial = api.options();
    const events = [];
    ed.on('print-layout:change', (v) => events.push(v));
    const returned = api.set({
      pageSize: 'A5',
      margin: { top: '10mm', right: '12mm', bottom: '14mm', left: '16mm' },
      header: 'Report — {title}', footer: 'Confidential',
      pageNumbers: true, title: false
    });
    const stored = ed.getData('printLayout');
    const applied = ed.options.print;
    const firstEvents = events.length;
    const firstEventConfig = events[0] && events[0].config;
    const copy = api.options();
    copy.margin.top = '99mm';
    const fresh = api.options();
    const partial = api.set({ header: 'Only header' });
    const custom = api.set({ pageSize: '210mm 297mm', margin: '20mm' });
    ed.setData('printLayout', {
      pageSize: 'Legal', margin: '15mm', header: 'Restored',
      footer: 'Restored footer', pageNumbers: true, title: true
    });
    const restored = api.options();
    const restoredApplied = ed.options.print;
    async function alt(config, pluginOptions) {
      const host = document.createElement('div');
      document.body.appendChild(host);
      const other = await AuroraDocs.create(host, Object.assign({
        id: 'print-alt', iconPath: '/icons/', langPath: '/lang/',
        plugins: ['print-layout'], pluginOptions
      }, config));
      const result = {
        options: other.getPlugin('print-layout').options(),
        print: other.options.print
      };
      other.destroy();
      host.remove();
      return result;
    }
    const camel = await alt({}, { printLayout: { pageSize: 'Legal', header: 'Camel' } });
    const kebab = await alt({}, { 'print-layout': { pageSize: 'A5', header: 'Kebab' } });
    const coreOnly = await alt({ print: { header: 'Only core' } }, {});
    return { initial, returned, stored, applied, fresh, partial, custom, restored,
      restoredApplied, camel, kebab, coreOnly, firstEvents, firstEventConfig };
  });
  const printInitialOk = print.initial
    && print.initial.pageSize === 'Letter'
    && print.initial.margin.top === '12mm' && print.initial.margin.right === '12mm'
    && print.initial.margin.bottom === '12mm' && print.initial.margin.left === '12mm'
    && print.initial.header === 'Old header' && print.initial.footer === 'Old footer'
    && print.initial.pageNumbers === false && print.initial.title === true;
  check('print layout reads the editor print option at start', printInitialOk, JSON.stringify(print.initial));
  check('print layout set stores and applies the validated settings',
    print.returned.pageSize === 'A5'
      && print.returned.margin.top === '10mm' && print.returned.margin.left === '16mm'
      && print.returned.header === 'Report — {title}' && print.returned.footer === 'Confidential'
      && print.returned.pageNumbers === true && print.returned.title === false
      && JSON.stringify(print.stored) === JSON.stringify(print.returned)
      && JSON.stringify(print.applied) === JSON.stringify(print.returned)
      && print.firstEvents === 1 && print.firstEventConfig.pageSize === 'A5',
    JSON.stringify(print));
  check('print layout merges partial updates, keeps CSS page sizes and copies values',
    print.fresh.margin.top === '10mm'
      && print.partial.pageSize === 'A5' && print.partial.margin.top === '10mm'
      && print.partial.header === 'Only header' && print.partial.footer === 'Confidential'
      && print.partial.pageNumbers === true && print.partial.title === false
      && print.custom.pageSize === '210mm 297mm'
      && print.custom.margin.top === '20mm' && print.custom.margin.left === '20mm'
      && print.custom.header === 'Only header',
    JSON.stringify({ fresh: print.fresh, partial: print.partial, custom: print.custom }));
  check('print layout restores saved data and accepts both option keys',
    print.restored.pageSize === 'Legal' && print.restored.margin.left === '15mm'
      && print.restored.header === 'Restored' && print.restored.footer === 'Restored footer'
      && JSON.stringify(print.restoredApplied) === JSON.stringify(print.restored)
      && print.camel.options.pageSize === 'Legal' && print.camel.options.header === 'Camel'
      && print.camel.print.pageSize === 'Legal' && print.camel.print.header === 'Camel'
      && print.kebab.options.pageSize === 'A5' && print.kebab.options.header === 'Kebab'
      && print.kebab.print.pageSize === 'A5'
      && print.coreOnly.options.pageSize === 'auto' && print.coreOnly.options.margin.top === '18mm'
      && print.coreOnly.options.header === 'Only core' && print.coreOnly.print.pageSize === undefined,
    JSON.stringify({ restored: print.restored, applied: print.restoredApplied,
      camel: print.camel, kebab: print.kebab, coreOnly: print.coreOnly }));

  // 7. Special characters: search and insert text at the caret.
  const chars = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('special-chars');
    const groups = api.groups();
    const euro = api.search('euro').map((x) => x.char);
    const arrows = api.search('arrows').length;
    const empty = api.insert('');
    ed.setHTML('<p>Total: 10 </p>');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.setStart(para.firstChild, para.firstChild.length);
    r.collapse(true);
    ed._setSelectionRange(r);
    const inserted = api.insert('€');
    const text = para.textContent;
    const html = ed.getHTML();
    const names = api.search('euro sign').map((x) => x.char);
    return { groups, euro, arrows, empty, inserted, text, html, names };
  });
  check('special characters list groups and search names and groups',
    chars.groups.length === 5 && chars.groups[0] === 'Currency'
      && chars.groups.indexOf('Arrows') >= 0
      && chars.euro.indexOf('€') >= 0 && chars.arrows > 0,
    JSON.stringify({ groups: chars.groups, euro: chars.euro, arrows: chars.arrows }));
  check('special characters insert as text at the caret',
    chars.empty === false && chars.inserted === true
      && chars.text === 'Total: 10 €' && /<p>Total: 10 €<\/p>/.test(chars.html)
      && chars.names.indexOf('€') >= 0,
    JSON.stringify({ empty: chars.empty, inserted: chars.inserted, text: chars.text, html: chars.html }));

  // 8. Print layout: preview and print apply the settings, set marks the document dirty, dialog saves.
  const printUi = await p.evaluate(async () => {
    const pair = await window.makeAlt({ id: 'print-ui', initialContent: '<p>Print</p>', plugins: ['print-layout'] });
    const ed = pair.ed;
    const api = ed.getPlugin('print-layout');
    const dirtyStart = ed.isDirty();
    api.set({ pageSize: 'A4', margin: '10mm', header: 'Top', footer: 'Bottom', pageNumbers: true, title: false });
    const dirtyAfter = ed.isDirty();
    const seen = [];
    const origPreview = ed.printPreview, origPrint = ed.print;
    ed.printPreview = function () { seen.push({ via: 'preview', print: JSON.parse(JSON.stringify(this.options.print)) }); return null; };
    ed.print = function () { seen.push({ via: 'print', print: JSON.parse(JSON.stringify(this.options.print)) }); };
    api.preview();
    api.print();
    ed.setData('printLayout', {
      pageSize: 'Legal', margin: '15mm', header: 'Restored', footer: 'Restored footer', pageNumbers: false, title: true
    });
    api.preview();
    ed.printPreview = origPreview; ed.print = origPrint;
    ed.openModal('print-layout', { title: 'printLayoutTitle' });
    const dlg = document.querySelector('dialog[open]');
    const box = dlg.querySelector('.aurora-dialog-box');
    const select = box.querySelector('select');
    const inputs = Array.from(box.querySelectorAll('input[type="text"]'));
    const linked = Array.from(box.querySelectorAll('input:not([type="checkbox"]), select')).every((el) =>
      el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')
      || (el.id && box.querySelector('label[for="' + el.id + '"]')) || el.closest('label'));
    const initial = { pageSize: select.value, options: Array.from(select.options).map((o) => o.value), values: inputs.map((i) => i.value) };
    select.value = 'A5';
    inputs[0].value = '21mm';
    inputs[4].value = 'New header';
    box.querySelector('input[type="checkbox"]').checked = false;
    Array.from(box.querySelectorAll('button')).find((b) => /Save print layout/.test(b.textContent)).click();
    const afterSave = api.options();
    const stored = ed.getData('printLayout');
    window.dropAlt(pair);
    return { dirtyStart, dirtyAfter, seen, initial, linked, afterSave, stored };
  });
  const printSeenOk = printUi.seen.length === 3
    && printUi.seen[0].via === 'preview' && printUi.seen[0].print.pageSize === 'A4'
    && printUi.seen[0].print.header === 'Top' && printUi.seen[0].print.title === false
    && printUi.seen[1].via === 'print' && printUi.seen[1].print.pageSize === 'A4'
    && printUi.seen[2].via === 'preview' && printUi.seen[2].print.pageSize === 'Legal'
    && printUi.seen[2].print.header === 'Restored' && printUi.seen[2].print.margin.top === '15mm'
    && printUi.seen[2].print.pageNumbers === false && printUi.seen[2].print.title === true;
  check('print layout preview and print apply the current settings', printSeenOk, JSON.stringify(printUi.seen));
  check('print layout set marks the document dirty so the host saves it',
    printUi.dirtyStart === false && printUi.dirtyAfter === true,
    JSON.stringify({ before: printUi.dirtyStart, after: printUi.dirtyAfter }));
  check('print layout dialog shows current fields with labels and saves them',
    printUi.linked === true
      && printUi.initial.pageSize === 'Legal'
      && printUi.initial.options.join(',') === 'auto,A4,Letter,Legal,A5'
      && printUi.initial.values.slice(0, 4).join(',') === '15mm,15mm,15mm,15mm'
      && printUi.initial.values[4] === 'Restored' && printUi.initial.values[5] === 'Restored footer'
      && printUi.afterSave.pageSize === 'A5' && printUi.afterSave.margin.top === '21mm'
      && printUi.afterSave.margin.bottom === '15mm' && printUi.afterSave.header === 'New header'
      && printUi.afterSave.footer === 'Restored footer' && printUi.afterSave.pageNumbers === false
      && printUi.afterSave.title === true
      && JSON.stringify(printUi.stored) === JSON.stringify(printUi.afterSave),
    JSON.stringify({ initial: printUi.initial, linked: printUi.linked, after: printUi.afterSave, stored: printUi.stored }));

  const printPreserve = await p.evaluate(async () => {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const settings = {
      pageSize: 'A5', margin: '12mm', footer: { left: 'FL', center: 'FC', right: 'FR' },
      pageNumbers: true, title: false,
      firstPage: { header: { left: 'First L', center: 'First C', right: 'First R' },
        footer: 'First foot', pageNumbers: false },
      evenPage: { header: { left: 'Even L', center: 'Even C', right: 'Even R' },
        footer: { left: 'EF L', center: 'EF C', right: 'EF R' }, pageNumbers: false }
    };
    const save = (ed) => {
      ed.openModal('print-layout', { title: 'printLayoutTitle' });
      const box = document.querySelector('dialog[open]').querySelector('.aurora-dialog-box');
      Array.from(box.querySelectorAll('button')).find((b) => /Save print layout/.test(b.textContent)).click();
      return JSON.parse(JSON.stringify(ed.getPlugin('print-layout').options()));
    };
    async function roundTrip(id, extra, setup, editCenter) {
      const pair = await window.makeAlt(Object.assign({
        id: id, initialContent: '<p>Preserve</p>', plugins: ['print-layout']
      }, extra));
      const ed = pair.ed;
      const api = ed.getPlugin('print-layout');
      if (setup) setup(api);
      const before = JSON.parse(JSON.stringify(api.options()));
      const untouched = save(ed);
      let edited = untouched;
      if (editCenter) {
        ed.openModal('print-layout', { title: 'printLayoutTitle' });
        const box = document.querySelector('dialog[open]').querySelector('.aurora-dialog-box');
        const inputs = Array.from(box.querySelectorAll('input[type="text"]'));
        inputs[10].value = 'First C2';
        Array.from(box.querySelectorAll('button')).find((b) => /Save print layout/.test(b.textContent)).click();
        edited = JSON.parse(JSON.stringify(api.options()));
      }
      window.dropAlt(pair);
      await wait(350);
      return { before: before, untouched: untouched, edited: edited };
    }
    await wait(300);
    const api = await roundTrip('print-preserve', {}, (api) => api.set(settings), true);
    const core = await roundTrip('print-opt-core', { print: settings }, null, false);
    const plugin = await roundTrip('print-opt-plugin', { pluginOptions: { printLayout: settings } }, null, false);
    return { api: api, core: core, plugin: plugin };
  });
  const keepsOverrides = (o, center) => o.firstPage.header.left === 'First L'
    && o.firstPage.header.center === center && o.firstPage.header.right === 'First R'
    && o.firstPage.footer === 'First foot' && o.firstPage.pageNumbers === false
    && o.evenPage.header.left === 'Even L' && o.evenPage.header.center === 'Even C'
    && o.evenPage.header.right === 'Even R'
    && o.evenPage.footer.left === 'EF L' && o.evenPage.footer.center === 'EF C'
    && o.evenPage.footer.right === 'EF R' && o.evenPage.pageNumbers === false;
  const samePrint = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  check('print layout dialog keeps hidden slots set through the API and options',
    keepsOverrides(printPreserve.api.before, 'First C')
      && samePrint(printPreserve.api.untouched, printPreserve.api.before)
      && keepsOverrides(printPreserve.api.edited, 'First C2')
      && ['core', 'plugin'].every((key) =>
        samePrint(printPreserve[key].untouched, printPreserve[key].before)
          && keepsOverrides(printPreserve[key].untouched, 'First C')),
    JSON.stringify(printPreserve));

  // 9. Document index: custom heading, stale detection and the dialog hint.
  const indexExtra = await p.evaluate(async () => {
    const pair = await window.makeAlt({
      id: 'doc-index-alt', plugins: ['document-index'],
      pluginOptions: { 'document-index': { heading: 'Terms' } },
      initialContent: '<p>Alpha beta Alpha.</p>'
    });
    const ed = pair.ed;
    const api = ed.getPlugin('document-index');
    const staleBefore = api.stale();
    api.markAll('alpha');
    api.markAll('beta');
    api.build();
    const heading = ed.editable.querySelector('.ad-document-index h2').textContent;
    const staleAfterBuild = api.stale();
    ed.openModal('document-index', { title: 'documentIndexTitle' });
    let dlg = document.querySelector('dialog[open]');
    const hintHiddenBefore = dlg.querySelector('.ad-index-stale').hidden;
    ed.closeModals();
    ed.editable.querySelector('span.ad-index-term').textContent = 'Gamma';
    const staleAfterEdit = api.stale();
    ed.openModal('document-index', { title: 'documentIndexTitle' });
    dlg = document.querySelector('dialog[open]');
    const hintHiddenAfter = dlg.querySelector('.ad-index-stale').hidden;
    ed.closeModals();
    api.build();
    const staleAfterRebuild = api.stale();
    window.dropAlt(pair);
    return { staleBefore, heading, staleAfterBuild, hintHiddenBefore, staleAfterEdit, hintHiddenAfter, staleAfterRebuild };
  });
  check('document index accepts a custom heading and warns when the built index is stale',
    indexExtra.staleBefore === false && indexExtra.heading === 'Terms'
      && indexExtra.staleAfterBuild === false && indexExtra.hintHiddenBefore === true
      && indexExtra.staleAfterEdit === true && indexExtra.hintHiddenAfter === false
      && indexExtra.staleAfterRebuild === false,
    JSON.stringify(indexExtra));

  // 10. Table of figures: include options, custom headings and stale detection.
  const tofExtra = await p.evaluate(async () => {
    const html = '<figure><img src="/favicon.svg" alt="Logo"><figcaption>Logo</figcaption></figure>'
      + '<table><caption>Totals</caption><tbody><tr><td>1</td></tr></tbody></table>';
    const pair = await window.makeAlt({
      id: 'tof-figs', plugins: ['table-of-figures'], initialContent: html,
      pluginOptions: { 'table-of-figures': { includeTables: false, figuresHeading: 'List of figures', tablesHeading: 'Table captions' } }
    });
    const ed = pair.ed;
    const api = ed.getPlugin('table-of-figures');
    const entries = api.entries().map((e) => e.kind);
    const built = api.build();
    const box = ed.editable.querySelector('.ad-figures-list');
    const headings = Array.from(box.querySelectorAll('h2')).map((h) => h.textContent);
    const sections = Array.from(box.children).map((c) => c.className);
    const links = Array.from(box.querySelectorAll('a')).map((a) => a.textContent);
    const staleBuilt = api.stale();
    ed.editable.querySelector('figcaption').textContent = 'Logo changed';
    const staleEdited = api.stale();
    api.build();
    const staleRebuilt = api.stale();
    window.dropAlt(pair);
    const pair2 = await window.makeAlt({
      id: 'tof-tables', plugins: ['table-of-figures'], initialContent: html,
      pluginOptions: { 'table-of-figures': { includeFigures: false, tablesHeading: 'Table captions' } }
    });
    const ed2 = pair2.ed;
    const api2 = ed2.getPlugin('table-of-figures');
    const entries2 = api2.entries().map((e) => e.kind);
    api2.build();
    const box2 = ed2.editable.querySelector('.ad-figures-list');
    const headings2 = Array.from(box2.querySelectorAll('h2')).map((h) => h.textContent);
    const sections2 = Array.from(box2.children).map((c) => c.className);
    const links2 = Array.from(box2.querySelectorAll('a')).map((a) => a.textContent);
    window.dropAlt(pair2);
    return { entries, built, headings, sections, links, staleBuilt, staleEdited, staleRebuilt,
      entries2, headings2, sections2, links2 };
  });
  check('table of figures applies include flags and custom headings',
    tofExtra.entries.join(',') === 'figure' && tofExtra.built === true
      && tofExtra.headings.join(',') === 'List of figures'
      && tofExtra.sections.join(',') === 'ad-figures'
      && tofExtra.links.join(',') === 'Figure 1 — Logo'
      && tofExtra.entries2.join(',') === 'table'
      && tofExtra.headings2.join(',') === 'Table captions'
      && tofExtra.sections2.join(',') === 'ad-tables'
      && tofExtra.links2.join(',') === 'Table 1 — Totals',
    JSON.stringify(tofExtra));
  check('table of figures reports stale lists until they are rebuilt',
    tofExtra.staleBuilt === false && tofExtra.staleEdited === true && tofExtra.staleRebuilt === false,
    JSON.stringify({ built: tofExtra.staleBuilt, edited: tofExtra.staleEdited, rebuilt: tofExtra.staleRebuilt }));

  // 11. Gallery: missing content-index error, fetched index, failure, retry, search and refresh.
  let galleryMode = 'fail';
  await p.route('**/plugins/media-library/content/test-index.json', async (route) => {
    if (galleryMode === 'fail') {
      await route.fulfill({ status: 500, contentType: 'text/plain', body: 'fail' });
      return;
    }
    if (galleryMode === 'slow') await new Promise((resolve) => setTimeout(resolve, 250));
    await route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify([
        { id: 'teal-box', name: 'Teal shapes', src: 'shape-teal.svg', alt: 'Teal alt', caption: 'Teal caption', width: 320, height: 200 },
        { id: 'orange-rings', name: 'Orange rings', src: 'shape-orange.svg', alt: 'Orange alt' }
      ])
    });
  });
  await p.exposeFunction('setGalleryMode', (mode) => { galleryMode = mode; });
  const missingIndex = await p.evaluate(async () => {
    const saved = window.AuroraContentIndex;
    window.AuroraContentIndex = undefined;
    const host = document.createElement('div');
    document.body.appendChild(host);
    let message = '';
    try {
      await AuroraDocs.create(host, { id: 'gallery-missing', iconPath: '/icons/', langPath: '/lang/', plugins: ['gallery'] });
    } catch (err) {
      message = String((err && err.message) || err);
    }
    window.AuroraContentIndex = saved;
    host.remove();
    return message;
  });
  check('gallery reports a clear error when content-index is missing',
    /content-index/.test(missingIndex) && /requires/.test(missingIndex), missingIndex);
  const galleryNet = await p.evaluate(async () => {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const pair = await window.makeAlt({
      id: 'gallery-net', plugins: ['gallery'],
      pluginOptions: { gallery: { index: '/plugins/media-library/content/test-index.json' } }
    });
    const ed = pair.ed;
    const api = ed.getPlugin('gallery');
    const firstItems = await api.items();
    const failedRefresh = await api.refresh();
    ed.openModal('gallery', { title: 'galleryTitle' });
    const dlg = () => document.querySelector('dialog[open]');
    await wait(100);
    const search = dlg().querySelector('input[type="search"]');
    const retry = dlg().querySelector('.ad-gallery-retry');
    const status = dlg().querySelector('[role="status"]');
    const errorState = {
      status: status.textContent, retryHidden: retry.hidden,
      searchDisabled: search.disabled, rows: dlg().querySelectorAll('.ad-gallery-pick').length
    };
    await window.setGalleryMode('slow');
    retry.click();
    const loadingState = { searchDisabled: search.disabled, retryHidden: retry.hidden, status: status.textContent };
    await wait(350);
    const rows = Array.from(dlg().querySelectorAll('.ad-gallery-pick'));
    const loadedState = {
      status: status.textContent, retryHidden: retry.hidden, searchDisabled: search.disabled,
      rows: rows.length, names: rows.map((r) => r.textContent.trim())
    };
    const primary = Array.from(dlg().querySelectorAll('.aurora-dialog-foot button'))
      .find((b) => /Insert gallery/.test(b.textContent));
    search.value = 'orange';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    const filtered = { hidden: rows.map((r) => r.hidden), primaryDisabled: primary.disabled };
    rows[1].querySelector('input').checked = true;
    rows[1].querySelector('input').dispatchEvent(new Event('change', { bubbles: true }));
    const checked = { primaryDisabled: primary.disabled };
    search.value = 'zzz';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    const noResults = { status: status.textContent, hidden: rows.map((r) => r.hidden), primaryDisabled: primary.disabled };
    search.value = '';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    const reset = { status: status.textContent, primaryDisabled: primary.disabled };
    ed.closeModals();
    const refreshed = await api.refresh();
    const itemsAfter = await api.items();
    window.dropAlt(pair);
    return {
      firstItems, failedRefresh, errorState, loadingState, loadedState, filtered, checked, noResults, reset,
      refreshed: refreshed && refreshed.map((i) => ({ id: i.id, src: i.src, caption: i.caption, width: i.width })),
      itemsAfter: itemsAfter.map((i) => i.id)
    };
  });
  check('gallery reads an index URL, returns empty on failure and refreshes its cache',
    galleryNet.firstItems.length === 0 && galleryNet.failedRefresh === null
      && galleryNet.refreshed && galleryNet.refreshed.length === 2
      && galleryNet.refreshed[0].id === 'teal-box'
      && galleryNet.refreshed[0].src === '/plugins/media-library/content/shape-teal.svg'
      && galleryNet.refreshed[0].caption === 'Teal caption' && galleryNet.refreshed[0].width === 320
      && galleryNet.itemsAfter.join(',') === 'teal-box,orange-rings',
    JSON.stringify({ first: galleryNet.firstItems, failed: galleryNet.failedRefresh,
      refreshed: galleryNet.refreshed, after: galleryNet.itemsAfter }));
  check('gallery dialog shows a load error and retries into the list',
    galleryNet.errorState.status === 'Could not load the gallery.'
      && galleryNet.errorState.retryHidden === false && galleryNet.errorState.searchDisabled === true
      && galleryNet.errorState.rows === 0
      && galleryNet.loadingState.searchDisabled === true && galleryNet.loadingState.retryHidden === true
      && /Loading media/.test(galleryNet.loadingState.status)
      && galleryNet.loadedState.status === '' && galleryNet.loadedState.retryHidden === true
      && galleryNet.loadedState.searchDisabled === false && galleryNet.loadedState.rows === 2
      && galleryNet.loadedState.names.join(',') === 'Teal shapes,Orange rings',
    JSON.stringify({ error: galleryNet.errorState, loading: galleryNet.loadingState, loaded: galleryNet.loadedState }));
  check('gallery dialog filters items and enables Insert only for visible checked rows',
    galleryNet.filtered.hidden.join(',') === 'true,false' && galleryNet.filtered.primaryDisabled === true
      && galleryNet.checked.primaryDisabled === false
      && galleryNet.noResults.status === 'No media matches your search.'
      && galleryNet.noResults.hidden.join(',') === 'true,true' && galleryNet.noResults.primaryDisabled === true
      && galleryNet.reset.status === '' && galleryNet.reset.primaryDisabled === false,
    JSON.stringify({ filtered: galleryNet.filtered, checked: galleryNet.checked,
      noResults: galleryNet.noResults, reset: galleryNet.reset }));

  // 12. German labels in the five new authoring dialogs.
  const deDialogs = await p.evaluate(async () => {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const pair = await window.makeAlt({
      id: 'de-dialogs', lang: 'de',
      plugins: ['special-chars', 'document-index', 'gallery', 'anchors', 'print-layout'],
      pluginOptions: { gallery: { items: [{ id: 'one', name: 'Eins', src: 'shape-teal.svg', alt: 'Eins' }] } },
      initialContent: '<h2 id="start">Start</h2><p>Aurora.</p>'
    });
    const ed = pair.ed;
    const specs = [
      ['special-chars', 'specialCharsTitle'], ['document-index', 'documentIndexTitle'],
      ['gallery', 'galleryTitle'], ['anchors', 'anchorsTitle'], ['print-layout', 'printLayoutTitle']
    ];
    const out = {};
    for (const spec of specs) {
      ed.openModal(spec[0], { title: spec[1] });
      await wait(30);
      const dlg = document.querySelector('dialog[open]');
      const body = dlg.querySelector('.aurora-dialog-body');
      out[spec[0]] = {
        title: dlg.querySelector('.aurora-dialog-head h3').textContent,
        labels: Array.from(body.querySelectorAll('label')).map((l) => l.textContent.trim())
      };
      ed.closeModals();
      await wait(220);
    }
    window.dropAlt(pair);
    return out;
  });
  check('the new dialogs show German titles and labels',
    deDialogs['special-chars'].title === 'Sonderzeichen'
      && deDialogs['special-chars'].labels.indexOf('Zeichen suchen') >= 0
      && deDialogs['document-index'].title === 'Stichwortverzeichnis'
      && deDialogs['document-index'].labels.indexOf('Begriff') >= 0
      && deDialogs.gallery.title === 'Galerie einfügen'
      && deDialogs.gallery.labels.indexOf('Medien durchsuchen') >= 0
      && deDialogs.anchors.title === 'Sprungmarken'
      && deDialogs.anchors.labels.indexOf('Name der Sprungmarke') >= 0
      && deDialogs['print-layout'].title === 'Drucklayout'
      && deDialogs['print-layout'].labels.indexOf('Seitengröße') >= 0,
    JSON.stringify(deDialogs));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' plugin tools checks pass');
process.exit(ok === total ? 0 : 1);
