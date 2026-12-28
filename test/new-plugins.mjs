// Focused checks for the seven plugin additions: watermark, QR code, timeline, reading time,
// text to speech, sign-off block and table of authorities. Each API is driven in a real browser
// against the built core and the plugin source, including saved-HTML round trips.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name
    + (detail && !pass ? '  ' + String(detail).slice(0, 1800) : ''));
};

const core = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurora-modals.js', 'aurora-commands.js', 'aurora-extras.js'];
const plugins = [
  'watermark/aurora-watermark.js',
  'qr-code/aurora-qr-code.js',
  'timeline/aurora-timeline.js',
  'reading-time/aurora-reading-time.js',
  'text-to-speech/aurora-text-to-speech.js',
  'sign-off/aurora-sign-off.js',
  'table-of-authorities/aurora-table-of-authorities.js'
];
const names = ['watermark', 'qr-code', 'timeline', 'reading-time', 'text-to-speech', 'sign-off', 'table-of-authorities'];
const pageFile = path.join(ROOT, '_new-plugins-test.html');
fs.writeFileSync(pageFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">'
  + '<title>New plugins</title><link rel="stylesheet" href="/dist/auroradocs.min.css">'
  + '<link rel="stylesheet" href="/plugins/watermark/aurora-watermark.css"></head><body>'
  + '<div id="host"></div>'
  + core.map((f) => '<script src="/js/' + f + '"></script>').join('')
  + '<script src="/vendor/aurorabox.min.js"></script>'
  + plugins.map((f) => '<script src="/plugins/' + f + '"></script>').join('')
  + '<script>window.ready = AuroraDocs.create("#host", {'
  + ' id: "new-plugins", iconPath: "/icons/", langPath: "/lang/", title: "New plugins test",'
  + ' plugins: ' + JSON.stringify(names) + ', initialContent: "<p>Start here.</p>"'
  + '}).then(function (ed) { window.ed = ed; return true; });</script></body></html>');

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--ignore-certificate-errors']
});
const errs = [];
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_new-plugins-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  // Every plugin registers an API and its command.
  const setup = await p.evaluate((ids) => {
    const ed = window.ed;
    const commands = ['watermark', 'qrCode', 'timeline', 'readingTime', 'readAloud', 'signOff', 'tableOfAuthorities'];
    return {
      apis: ids.filter((id) => !ed.getPlugin(id)),
      commands: commands.filter((name) => !ed.hasCommand(name))
    };
  }, names);
  check('all seven plugins expose an API and a toolbar command',
    setup.apis.length === 0 && setup.commands.length === 0, JSON.stringify(setup));

  // 1. Watermark.
  const watermark = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('watermark');
    ed.setHTML('<p>Marked page.</p>');
    const initial = api.get();
    const first = api.set('DRAFT', { color: '#aa0000', size: 88, angle: -40 });
    const mark = ed.editable.querySelector('.ad-watermark');
    const span = mark && mark.querySelector('.ad-watermark-text');
    const saved = ed.getHTML();
    const clean = AuroraDocs.sanitize(saved);
    const parent = !!mark && mark.parentNode === ed.editable;
    const second = api.set('CONFIDENTIAL');
    const count = ed.editable.querySelectorAll('.ad-watermark').length;
    const state = api.get();
    const cleared = api.clear();
    const after = ed.editable.querySelectorAll('.ad-watermark').length;
    return {
      initial, first, text: mark && mark.textContent,
      editable: mark && mark.getAttribute('contenteditable'),
      hidden: mark && mark.getAttribute('aria-hidden'),
      spanStyle: span && span.getAttribute('style'),
      boxStyle: mark && mark.getAttribute('style'),
      parent,
      saved, clean, second, count, state, cleared, after, finalState: api.get(),
      plainSafe: true
    };
  });
  check('the watermark starts empty and adds one non-editable mark',
    watermark.initial === null && watermark.first && watermark.first.text === 'DRAFT'
      && watermark.text === 'DRAFT' && watermark.editable === 'false' && watermark.hidden === 'true'
      && watermark.parent && watermark.first.opacity === 0.14 && watermark.first.repeat === false
      && watermark.first.image === null,
    JSON.stringify(watermark));
  check('the watermark keeps its size, angle, opacity and class through saving',
    /font-size:\s*88px/.test(watermark.spanStyle || '')
      && /rotate\(-40deg\)/.test(watermark.spanStyle || '')
      && /opacity:\s*0\.14/.test(watermark.boxStyle || '')
      && /class="ad-watermark"/.test(watermark.clean)
      && /class="ad-watermark-text"/.test(watermark.clean)
      && /opacity:\s*0\.14/.test(watermark.clean)
      && /rotate\(-40deg\)/.test(watermark.clean),
    JSON.stringify({ span: watermark.spanStyle, box: watermark.boxStyle, clean: watermark.clean }));
  check('setting a second watermark replaces the first and clearing removes it',
    watermark.second && watermark.second.text === 'CONFIDENTIAL' && watermark.count === 1
      && watermark.state && watermark.state.text === 'CONFIDENTIAL'
      && watermark.cleared === null && watermark.after === 0 && watermark.finalState === null,
    JSON.stringify(watermark));

  const watermarkOptions = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('watermark');
    const logoCanvas = document.createElement('canvas');
    logoCanvas.width = 10;
    logoCanvas.height = 10;
    const logoCtx = logoCanvas.getContext('2d');
    logoCtx.fillStyle = '#c00';
    logoCtx.fillRect(0, 0, 10, 10);
    const logo = logoCanvas.toDataURL('image/png');
    ed.setHTML('<p>Marked options page.</p>');
    const state = api.set('DRAFT', { opacity: 0.35, repeat: true, image: logo, angle: -20 });
    const mark = ed.editable.querySelector('.ad-watermark');
    const cells = mark ? mark.querySelectorAll('.ad-watermark-cell').length : 0;
    const spans = mark ? mark.querySelectorAll('.ad-watermark-text').length : 0;
    const img = mark && mark.querySelector('.ad-watermark-logo');
    const clean = AuroraDocs.sanitize(ed.getHTML());
    const live = api.get();
    const imageOnly = (() => {
      const only = api.set('', { image: logo, opacity: 0.5 });
      const box = ed.editable.querySelector('.ad-watermark');
      return { only, img: !!(box && box.querySelector('.ad-watermark-logo')), text: !!(box && box.querySelector('.ad-watermark-text')) };
    })();
    const removed = api.clear();
    return {
      state, live, cells, spans, logoSrc: img && img.getAttribute('src'),
      classes: mark && mark.className, opacity: mark && mark.style.opacity,
      cleanHasOpacity: /opacity:\s*0\.35/.test(clean), cleanHasRepeat: /ad-watermark-repeat/.test(clean),
      cleanHasLogo: /ad-watermark-logo/.test(clean) && /data:image\/png;base64/.test(clean),
      imageOnly, removed, final: api.get()
    };
  });
  check('watermark options add opacity, a repeated grid and a logo image',
    watermarkOptions.state && watermarkOptions.state.opacity === 0.35 && watermarkOptions.state.repeat === true
      && watermarkOptions.state.image && watermarkOptions.cells === 9 && watermarkOptions.spans === 9
      && /ad-watermark-repeat/.test(watermarkOptions.classes || '') && watermarkOptions.opacity === '0.35'
      && watermarkOptions.live && watermarkOptions.live.repeat === true && watermarkOptions.live.opacity === 0.35
      && watermarkOptions.cleanHasOpacity && watermarkOptions.cleanHasRepeat && watermarkOptions.cleanHasLogo
      && watermarkOptions.imageOnly.only && watermarkOptions.imageOnly.img && !watermarkOptions.imageOnly.text
      && watermarkOptions.removed === null && watermarkOptions.final === null,
    JSON.stringify(watermarkOptions));

  const watermarkEdges = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('watermark');
    ed.setHTML('<p>History page.</p>');
    api.set('ONE');
    api.set('TWO');
    ed.undo();
    const undone = api.get() && api.get().text;
    const dataUndo = ed.getData('watermark') && ed.getData('watermark').text;
    ed.undo();
    const undoneTwice = api.get();
    const dataUndoTwice = ed.getData('watermark');
    ed.redo();
    const redone = api.get() && api.get().text;
    const dataRedo = ed.getData('watermark') && ed.getData('watermark').text;
    api.clear();
    ed.undo();
    const clearUndone = api.get() && api.get().text;
    const dataClearUndone = ed.getData('watermark') && ed.getData('watermark').text;
    ed.setHTML('<p>Duplicate marks.</p><div class="ad-watermark"><span class="ad-watermark-text">A</span></div>'
      + '<div class="ad-watermark"><span class="ad-watermark-text">B</span></div>');
    api.set('CLEAN');
    const afterDuplicates = ed.editable.querySelectorAll('.ad-watermark').length;
    api.clear();
    ed.setHTML('<p>Removed mark.</p>');
    const dataAfterLoad = ed.getData('watermark');
    ed.editable.insertAdjacentHTML('afterbegin', '<div class="ad-watermark"><span class="ad-watermark-text">LIVE</span></div>');
    ed.afterEdit();
    const dataAfterExternal = ed.getData('watermark');
    ed.setHTML('<p>Final.</p>');
    const dataAfterFinalLoad = ed.getData('watermark');
    return {
      undone, undoneTwice, redone, clearUndone, afterDuplicates,
      finalClear: api.get(), finalCount: ed.editable.querySelectorAll('.ad-watermark').length,
      dataAfterLoad, dataAfterExternal, dataAfterFinalLoad, dataUndo, dataUndoTwice, dataRedo, dataClearUndone
    };
  });
  check('watermark replace and clear are undoable and duplicates collapse to one mark',
    watermarkEdges.undone === 'ONE' && watermarkEdges.undoneTwice === null
      && watermarkEdges.redone === 'ONE' && watermarkEdges.clearUndone === 'ONE'
      && watermarkEdges.afterDuplicates === 1 && watermarkEdges.finalClear === null
      && watermarkEdges.finalCount === 0,
    JSON.stringify(watermarkEdges));
  check('watermark data follows undo, redo, content loads and external markup changes',
    watermarkEdges.dataUndo === 'ONE' && watermarkEdges.dataUndoTwice === null
      && watermarkEdges.dataRedo === 'ONE' && watermarkEdges.dataClearUndone === 'ONE'
      && watermarkEdges.dataAfterLoad === null && watermarkEdges.dataAfterExternal
      && watermarkEdges.dataAfterExternal.text === 'LIVE' && watermarkEdges.dataAfterFinalLoad === null,
    JSON.stringify(watermarkEdges));

  const watermarkLimits = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('watermark');
    ed.setHTML('<p>Color page.</p>');
    const setColor = api.set('DRAFT', { color: '#aa0000' });
    const liveColor = api.get();
    const dataColor = ed.getData('watermark');
    ed.afterEdit();
    const afterEdit = ed.getData('watermark');
    const big = 'data:image/png;base64,' + 'A'.repeat(2 * 1024 * 1024);
    const accepted = api.set('', { image: big });
    const tooBig = api.set('DRAFT', { image: 'data:image/png;base64,' + 'A'.repeat(3 * 1024 * 1024) });
    api.clear();
    ed.setHTML('<p>Clean text.</p>');
    return {
      setColor: setColor && setColor.color,
      liveColor: liveColor && liveColor.color,
      dataColor: dataColor && dataColor.color,
      afterEditColor: afterEdit && afterEdit.color,
      acceptedImage: !!(accepted && accepted.image && accepted.image.length > 2 * 1024 * 1024),
      tooBigRejected: !!(tooBig && tooBig.image === null && tooBig.text === 'DRAFT')
    };
  });
  check('watermark normalises colour state and keeps encoded image size separate from raw size',
    watermarkLimits.setColor === 'rgb(170, 0, 0)'
      && watermarkLimits.setColor === watermarkLimits.liveColor
      && watermarkLimits.setColor === watermarkLimits.dataColor
      && watermarkLimits.setColor === watermarkLimits.afterEditColor
      && watermarkLimits.acceptedImage && watermarkLimits.tooBigRejected,
    JSON.stringify(watermarkLimits));

  const watermarkSanitize = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('watermark');
    ed.setHTML('<p>Marked page.</p>');
    api.set('DRAFT', { repeat: true });
    const clean = AuroraDocs.sanitize(ed.getHTML());
    const tpl = document.createElement('template');
    tpl.innerHTML = clean;
    const mark = tpl.content.querySelector('.ad-watermark');
    const bad = AuroraDocs.sanitize('<div class="ad-watermark" contenteditable="true" aria-hidden="maybe">x</div>');
    ed.setHTML(clean);
    const live = ed.editable.querySelector('.ad-watermark');
    return {
      cleanEditable: mark && mark.getAttribute('contenteditable'),
      cleanHidden: mark && mark.getAttribute('aria-hidden'),
      badStripped: !/contenteditable|aria-hidden/.test(bad),
      liveEditable: live && live.getAttribute('contenteditable'),
      liveHidden: live && live.getAttribute('aria-hidden'),
      liveText: api.get() && api.get().text
    };
  });
  check('watermark attributes survive browser sanitizing and reload',
    watermarkSanitize.cleanEditable === 'false' && watermarkSanitize.cleanHidden === 'true'
      && watermarkSanitize.badStripped && watermarkSanitize.liveEditable === 'false'
      && watermarkSanitize.liveHidden === 'true' && watermarkSanitize.liveText === 'DRAFT',
    JSON.stringify(watermarkSanitize));

  // 2. QR code.
  const qr = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('qr-code');
    ed.setHTML('<p>Scan this.</p>');
    const grid = api.matrix('hello world');
    const same = api.matrix('hello world');
    const svg = api.svg('hello world');
    const url = api.dataUrl('hello world');
    const figure = api.insert('https://example.com/page', { caption: 'Open the page', size: 180 });
    const img = ed.editable.querySelector('.ad-qr img');
    const saved = ed.getHTML();
    const clean = AuroraDocs.sanitize(saved);
    const decoded = atob(img.src.split(',')[1]);
    const cleanTpl = document.createElement('template');
    cleanTpl.innerHTML = clean;
    const cleanImg = cleanTpl.content.querySelector('.ad-qr img');
    const cleanDecoded = cleanImg && cleanImg.src.indexOf('base64,') > 0 ? atob(cleanImg.src.split(',')[1]) : '';
    const tooLong = api.insert('a'.repeat(368));
    const thrown = (() => { try { api.matrix('a'.repeat(368)); return false; } catch (e) { return true; } })();
    const maxGrid = api.matrix('a'.repeat(367));
    const utf8Over = (() => { try { api.matrix('é'.repeat(184)); return false; } catch (e) { return true; } })();
    const utf8Limit = api.matrix('é'.repeat(183));
    const levels = ['L', 'M', 'Q', 'H'].map((level) => ({
      level,
      size: api.matrix('hello world', { level }).length,
      corners: api.matrix('hello world', { level })[0][0] && api.matrix('hello world', { level })[0][6],
      max: api.maxBytesFor(level)
    }));
    const highSvg = api.svg('hello world', { level: 'H' });
    const pathMatch = /<path d="([^"]*)"/.exec(svg);
    const longRun = pathMatch && /h([2-9]|\d{2,})v1h-/.test(pathMatch[1]);
    let empty = null;
    try { empty = api.matrix(''); } catch (e) { empty = 'threw'; }
    return {
      size: grid.length, square: grid.every((row) => row.length === grid.length),
      corner: grid[0][0] && grid[0][6] && grid[6][0],
      deterministic: JSON.stringify(grid) === JSON.stringify(same),
      svgHead: svg.slice(0, 40), urlHead: url.slice(0, 26),
      pathLen: pathMatch ? pathMatch[1].length : 0, longRun,
      levels, highSvgHead: highSvg.slice(0, 40), highDiffers: highSvg !== svg,
      figure: !!figure, figureClass: figure && figure.className,
      figureConnected: !!(figure && figure.isConnected),
      figureLive: !!(figure && img && figure === img.closest('.ad-qr')),
      img: !!img, alt: img && img.alt, width: img && img.getAttribute('width'),
      source: img && img.src.slice(0, 26), decodedSvg: decoded.slice(0, 20),
      dataText: figure && figure.getAttribute('data-ad-qr'), dataLevel: figure && figure.getAttribute('data-ad-qr-level'),
      caption: ed.editable.querySelector('.ad-qr figcaption') && ed.editable.querySelector('.ad-qr figcaption').textContent,
      savedHas: /class="ad-qr"/.test(saved), cleanHas: /class="ad-qr"/.test(clean),
      cleanHasData: /data-ad-qr="https:\/\/example\.com\/page"/.test(clean) && /data-ad-qr-level="L"/.test(clean),
      cleanSrc: /data:image\/svg\+xml;base64,/.test(clean),
      cleanBody: /<path d="M/.test(cleanDecoded),
      tooLong, thrown, empty, max: api.maxBytes,
      maxSize: maxGrid.length, utf8Over, utf8Size: utf8Limit.length
    };
  });
  check('QR matrix is a deterministic square with finder corners',
    qr.size === 21 && qr.square && qr.corner && qr.deterministic && qr.svgHead.startsWith('<svg'),
    JSON.stringify(qr));
  check('QR data URL and insert produce a saved picture with alt text',
    qr.urlHead === 'data:image/svg+xml;base64,' && qr.figure && qr.figureClass === 'ad-qr'
      && qr.figureConnected && qr.figureLive
      && qr.img && qr.alt === 'QR code for https://example.com/page' && qr.width === '180'
      && qr.source === 'data:image/svg+xml;base64,' && qr.decodedSvg.startsWith('<svg')
      && qr.dataText === 'https://example.com/page' && qr.dataLevel === 'L'
      && qr.caption === 'Open the page' && qr.savedHas && qr.cleanHas && qr.cleanHasData
      && qr.cleanSrc && qr.cleanBody,
    JSON.stringify(qr));
  check('QR rejects empty text and text over the byte limit',
    qr.tooLong === null && qr.thrown && qr.empty === 'threw' && qr.max === 367
      && qr.maxSize === 65 && qr.utf8Over && qr.utf8Size === 65,
    JSON.stringify({ tooLong: qr.tooLong, thrown: qr.thrown, empty: qr.empty, max: qr.max,
      maxSize: qr.maxSize, utf8Over: qr.utf8Over, utf8Size: qr.utf8Size }));
  check('QR supports four error correction levels, compact run paths and rises in size with level',
    qr.levels.every((l) => l.corners && l.max > 0)
      && qr.levels[0].max === 367 && qr.levels[0].max > qr.levels[1].max
      && qr.levels[1].max > qr.levels[2].max && qr.levels[2].max > qr.levels[3].max
      && qr.levels[3].size >= qr.levels[0].size && qr.longRun && qr.pathLen > 0
      && qr.highSvgHead.startsWith('<svg') && qr.highDiffers,
    JSON.stringify(qr.levels.concat([{ pathLen: qr.pathLen, longRun: qr.longRun }])));

  const qrEdit = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('qr-code');
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    ed.setHTML('<p>Before QR.</p>');
    const first = api.insert('https://old.example', { caption: 'Old caption', size: 160, level: 'L' });
    const oldFigure = ed.editable.querySelector('.ad-qr');
    const opened = api.edit(oldFigure);
    await wait(40);
    const dlg = document.querySelector('.aurora-dialog-box');
    const input = dlg && dlg.querySelector('input[aria-label="Link or text"]');
    const caption = dlg && dlg.querySelector('input[aria-label="Caption (optional)"]');
    const level = dlg && dlg.querySelector('select[aria-label="Error correction"]');
    const prefilled = { text: input && input.value, caption: caption && caption.value, level: level && level.value };
    if (input) input.value = 'https://new.example/path';
    if (caption) caption.value = 'New caption';
    if (level) { level.value = 'H'; level.dispatchEvent(new Event('change')); }
    const primary = dlg && dlg.querySelector('.aurora-primary');
    if (primary) primary.click();
    await wait(550);
    const savedAfter = ed.getHTML();
    const cleanAfter = AuroraDocs.sanitize(savedAfter);
    const figures = ed.editable.querySelectorAll('.ad-qr');
    const live = figures[0];
    const result = {
      opened, prefilled, count: figures.length,
      changed: live && live.getAttribute('data-ad-qr') === 'https://new.example/path'
        && live.getAttribute('data-ad-qr-level') === 'H',
      caption: live && live.querySelector('figcaption') && live.querySelector('figcaption').textContent,
      width: live && live.querySelector('img') && live.querySelector('img').getAttribute('width'),
      sizeBefore: first && first.querySelector('img') ? first.querySelector('img').getAttribute('width') : '',
      clean: /data-ad-qr="https:\/\/new\.example\/path"/.test(cleanAfter)
        && /data-ad-qr-level="H"/.test(cleanAfter),
      dialogClosed: !document.querySelector('.aurora-dialog-box')
    };
    ed.undo();
    const undone = ed.editable.querySelector('.ad-qr');
    result.undoText = undone && undone.getAttribute('data-ad-qr');
    result.undoLevel = undone && undone.getAttribute('data-ad-qr-level');
    ed.redo();
    const redone = ed.editable.querySelector('.ad-qr');
    result.redoText = redone && redone.getAttribute('data-ad-qr');
    const fig = ed.editable.querySelector('.ad-qr');
    fig.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    await wait(40);
    const editDlg = document.querySelector('.aurora-dialog-box');
    result.dblOpened = !!editDlg;
    ed.closeModals();
    await wait(450);
    return result;
  });
  const qrRefCases = [
    { text: 'hello world', level: 'L', size: 21, sha: '09434ae2f1e048f844260d117ebcad36a8849c5e864a520cd6dd3dfe4c8a452b' },
    { text: 'hello world', level: 'M', size: 21, sha: 'bbd25299f2a7191824535f1bc3d9a1d4da5d571abf521f01943170ba5920cafb' },
    { text: 'hello world', level: 'Q', size: 21, sha: '2a9264b6a926f6936ebb99846c1b0e4343aa9248912126d763ce27ad3470a17a' },
    { text: 'hello world', level: 'H', size: 25, sha: '821659448c02f61ff07c0598dedee4970132cf62ab838b2c1eeae45d051d5827' },
    { text: 'https://example.com/page?x=1&y=2', level: 'M', size: 29, sha: '94b89ec485aa0bb05e923214576e7a61cb9d9e9b0d0c573929015d850b83d2c9' },
    { text: 'a'.repeat(367), level: 'L', size: 65, sha: '2ad2f00015a7d09f0cc58bf2db6d2f59c62b7b714945b7b4db457a8f0aeef4a6' },
    { text: 'abcdefghij'.repeat(20), level: 'Q', size: 65, sha: 'c1295ef8b756c166ef89eb279cf0bb701c82b98fe32692fb1096996f576a7bde' },
    { text: 'data '.repeat(20), level: 'H', size: 57, sha: 'fa93ae3b41f5d67f75c5fd6ba414e6e77a4d7ddc937e398c8b42481d067fff5e' }
  ];
  const qrMatrices = await p.evaluate((cases) => cases.map((entry) => {
    const matrix = window.ed.getPlugin('qr-code').matrix(entry.text, { level: entry.level });
    return { level: entry.level, size: matrix.length,
      bits: matrix.map((row) => row.map((cell) => (cell ? '1' : '0')).join('')).join('') };
  }), qrRefCases);
  const qrMismatches = qrMatrices.map((got, i) => {
    const want = qrRefCases[i];
    const sha = createHash('sha256').update(got.bits).digest('hex');
    return got.size === want.size && sha === want.sha ? null : { level: want.level, gotSize: got.size, wantSize: want.size }; 
  }).filter(Boolean);
  check('QR matrices match an independent reference encoder across levels and versions 1-12',
    qrMismatches.length === 0, JSON.stringify(qrMismatches));

  check('QR edit prefills, replaces in place, keeps caption and size, undoes and opens on double-click',
    qrEdit.opened && qrEdit.prefilled.text === 'https://old.example' && qrEdit.prefilled.caption === 'Old caption'
      && qrEdit.prefilled.level === 'L' && qrEdit.count === 1 && qrEdit.changed
      && qrEdit.caption === 'New caption' && qrEdit.width === '160' && qrEdit.clean && qrEdit.dialogClosed
      && qrEdit.undoText === 'https://old.example' && qrEdit.undoLevel === 'L'
      && qrEdit.redoText === 'https://new.example/path' && qrEdit.dblOpened,
    JSON.stringify(qrEdit));

  // 3. Timeline.
  const timeline = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('timeline');
    ed.setHTML('<p>Roadmap.</p>');
    const parsed = api.parse('2024 | Launch | First release\n\n2025 | Growth\n2026 | Scale | More');
    const box = api.insert(parsed, { heading: 'Roadmap' });
    const live = ed.editable.querySelector('.ad-timeline');
    const saved = ed.getHTML();
    const clean = AuroraDocs.sanitize(saved);
    const date = live && live.querySelector('.ad-timeline-date');
    const title = live && live.querySelector('.ad-timeline-event-title');
    const capped = api.insert(Array.from({ length: 60 }, (_, i) => ({ date: 'D' + i, title: 'T' + i })));
    const max = ed.editable.querySelectorAll('.ad-timeline')[1];
    return {
      parsed, box: !!box, live: !!live,
      boxConnected: !!(box && box.isConnected),
      boxLive: !!(box && box === live),
      tag: live && live.tagName, liTag: live && live.querySelector('.ad-timeline-item') && live.querySelector('.ad-timeline-item').tagName,
      heading: live && live.querySelector('.ad-timeline-title') && live.querySelector('.ad-timeline-title').textContent,
      items: live ? live.querySelectorAll('.ad-timeline-item').length : 0,
      date: date && date.textContent, title: title && title.textContent,
      dateClass: date && date.className,
      noInlineStyle: !live || !live.querySelector('[style]'),
      body: live && live.querySelectorAll('.ad-timeline-item')[0].textContent,
      savedHas: /class="ad-timeline"/.test(saved), cleanHas: /class="ad-timeline"/.test(clean),
      cleanClass: /class="ad-timeline-date"/.test(clean) && !/style=/.test(clean),
      cleanList: /<ol[^>]*class="ad-timeline"/.test(clean)
        && /<li[^>]*class="ad-timeline-item"/.test(clean),
      capped: capped && capped.querySelectorAll('.ad-timeline-item').length,
      liveSecond: max && max.querySelectorAll('.ad-timeline-item').length,
      empty: api.insert([])
    };
  });
  check('timeline parses event lines and inserts a headed ordered list',
    timeline.parsed.length === 3 && timeline.boxConnected && timeline.boxLive
      && timeline.parsed[0].date === '2024'
      && timeline.parsed[0].title === 'Launch' && timeline.parsed[0].body === 'First release'
      && timeline.parsed[1].body === '' && timeline.box && timeline.live
      && timeline.tag === 'OL' && timeline.liTag === 'LI'
      && timeline.heading === 'Roadmap' && timeline.items === 3
      && timeline.date === '2024' && timeline.title === 'Launch'
      && timeline.dateClass === 'ad-timeline-date' && timeline.noInlineStyle,
    JSON.stringify(timeline));
  check('timeline classes survive saving and events are capped at 50',
    timeline.savedHas && timeline.cleanHas && timeline.cleanClass && timeline.cleanList
      && timeline.noInlineStyle && timeline.capped === 50 && timeline.liveSecond === 50 && timeline.empty === null,
    JSON.stringify(timeline));

  const timelineEdit = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('timeline');
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    ed.setHTML('<p>Sorted.</p>');
    api.insert([
      { date: '2025', title: 'Later', body: 'C' },
      { date: '2023', title: 'Earliest', body: 'A' },
      { date: '', title: 'No date', body: 'D' },
      { date: '2024-05', title: 'Middle', body: 'B' }
    ], { heading: 'Sorted', sort: true });
    const dateOf = (li) => {
      const el = li.querySelector('.ad-timeline-date');
      return el ? el.textContent : '';
    };
    const order = Array.from(ed.editable.querySelectorAll('.ad-timeline-item')).map(dateOf);
    const box = ed.editable.querySelector('.ad-timeline');
    api.edit(box);
    await wait(40);
    const dlg = document.querySelector('.aurora-dialog-box');
    const heading = dlg && dlg.querySelector('input[aria-label="Timeline title (optional)"]');
    const events = dlg && dlg.querySelector('textarea[aria-label="Events"]');
    const sort = dlg && dlg.querySelector('input[type="checkbox"]');
    const prefilled = { heading: heading && heading.value, lines: events && events.value.split('\n').length,
      sort: sort && sort.checked };
    if (heading) heading.value = 'Edited timeline';
    if (events) events.value = '2026 | Final | Now\n2022 | First | Then';
    if (sort && !sort.checked) sort.click();
    const primary = dlg && dlg.querySelector('.aurora-primary');
    if (primary) primary.click();
    await wait(550);
    const boxes = ed.editable.querySelectorAll('.ad-timeline');
    const live = boxes[0];
    const editedOrder = Array.from(live.querySelectorAll('.ad-timeline-item')).map(dateOf);
    const result = {
      order, prefilled, boxes: boxes.length,
      title: live.querySelector('.ad-timeline-title') && live.querySelector('.ad-timeline-title').textContent,
      editedOrder, dialogClosed: !document.querySelector('.aurora-dialog-box')
    };
    ed.undo();
    const undone = ed.editable.querySelector('.ad-timeline');
    result.undoTitle = undone && undone.querySelector('.ad-timeline-title').textContent;
    result.undoCount = undone ? undone.querySelectorAll('.ad-timeline-item').length : 0;
    ed.redo();
    const redone = ed.editable.querySelector('.ad-timeline');
    result.redoTitle = redone && redone.querySelector('.ad-timeline-title').textContent;
    const liveBox = ed.editable.querySelector('.ad-timeline');
    liveBox.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    await wait(40);
    result.dblOpened = !!document.querySelector('.aurora-dialog-box');
    ed.closeModals();
    await wait(450);
    return result;
  });
  check('timeline sorts events by date, edits in place and undoes',
    timelineEdit.order.join('|') === '2023|2024-05|2025|'
      && timelineEdit.prefilled.heading === 'Sorted' && timelineEdit.prefilled.lines === 4
      && timelineEdit.prefilled.sort === false && timelineEdit.boxes === 1
      && timelineEdit.title === 'Edited timeline' && timelineEdit.editedOrder.join('|') === '2022|2026'
      && timelineEdit.dialogClosed && timelineEdit.undoTitle === 'Sorted'
      && timelineEdit.undoCount === 4 && timelineEdit.redoTitle === 'Edited timeline'
      && timelineEdit.dblOpened,
    JSON.stringify(timelineEdit));

  const timelineText = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('timeline');
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    ed.setHTML('<p>Text.</p>');
    const box = api.insert([{ date: '2024', title: 'Event', body: 'Line one\nLine two\nLine three' }]);
    const item = box.querySelector('.ad-timeline-item');
    item.appendChild(document.createTextNode('Direct text'));
    api.edit(box);
    await wait(40);
    const dlg = document.querySelector('.aurora-dialog-box');
    const events = dlg && dlg.querySelector('textarea[aria-label="Events"]');
    const prefilled = events ? events.value : '';
    const primary = dlg && dlg.querySelector('.aurora-primary');
    if (primary) primary.click();
    await wait(550);
    const live = ed.editable.querySelector('.ad-timeline');
    const liveItem = live && live.querySelector('.ad-timeline-item');
    return {
      prefilled,
      lines: prefilled.split('\n'),
      texts: liveItem ? Array.from(liveItem.children).map((el) => el.textContent) : [],
      count: ed.editable.querySelectorAll('.ad-timeline').length
    };
  });
  check('timeline edit keeps multi-line and direct item text through a round trip',
    timelineText.lines.length === 4
      && timelineText.lines[0] === '2024 | Event | Line one'
      && timelineText.lines[1] === '| Line two'
      && timelineText.lines[2] === '| Line three'
      && timelineText.lines[3] === '| Direct text'
      && timelineText.texts.join('|') === '2024|Event|Line one|Line two|Line three|Direct text'
      && timelineText.count === 1,
    JSON.stringify(timelineText));

  const timelineDates = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('timeline');
    ed.setHTML('<p>Dates.</p>');
    api.insert([
      { date: '2024-13-01', title: 'Bad month' },
      { date: '2024-02-30', title: 'Bad day' },
      { date: '2023-02-29', title: 'Not leap' },
      { date: '2024-02-29', title: 'Leap day' },
      { date: '2023-12', title: 'Good' },
      { date: '31.02.2024', title: 'Bad German' }
    ], { sort: true });
    const order = Array.from(ed.editable.querySelectorAll('.ad-timeline-event-title'))
      .map((el) => el.textContent);
    ed.setHTML('<p>Clean text.</p>');
    return { order };
  });
  check('timeline sorting rejects rolled-over ISO and German dates',
    timelineDates.order.join('|') === 'Good|Leap day|Bad month|Bad day|Not leap|Bad German',
    JSON.stringify(timelineDates));

  // 4. Reading time.
  const reading = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('reading-time');
    ed.setHTML('<p>one two three four five</p>');
    const stats = api.stats();
    const initial = api.visible();
    const shown = api.show();
    const badge = ed.root.querySelector('.ad-reading-time');
    const text = badge && badge.textContent;
    const role = badge && badge.getAttribute('role');
    const saved = ed.getHTML();
    ed.setHTML('<p>one two three four five six seven eight nine ten</p>');
    const updated = ed.root.querySelector('.ad-reading-time') && ed.root.querySelector('.ad-reading-time').textContent;
    const stats2 = api.stats();
    const toggled = api.toggle();
    const removed = ed.root.querySelector('.ad-reading-time');
    const back = api.toggle();
    const again = !!ed.root.querySelector('.ad-reading-time');
    const cjk = (() => {
      ed.setHTML('<p>你好世界 hello world</p>');
      return api.stats().words;
    })();
    ed.setHTML('<p>Clean text.</p>');
    return {
      stats, initial, shown: shown === api, text, role, savedHasBadge: /ad-reading-time/.test(saved),
      updated, stats2, toggled, removed: !!removed, back, again, cjk
    };
  });
  check('reading time counts words and shows a live badge outside the document',
    reading.stats.words === 5 && reading.stats.characters === 19
      && reading.stats.minutes === 1 && reading.stats.seconds === 2
      && reading.initial === false && reading.shown && /1 min/.test(reading.text || '')
      && /5 words/.test(reading.text || '') && reading.role === 'status'
      && reading.savedHasBadge === false,
    JSON.stringify(reading));
  check('reading time updates and toggles without changing the saved document',
    reading.stats2.words === 10 && /10 words/.test(reading.updated || '')
      && reading.toggled === false && reading.removed === false && reading.back === true && reading.again === true
      && reading.cjk === 6,
    JSON.stringify(reading));

  const readingEdges = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('reading-time');
    ed.setHTML('<p>one</p><p>two</p><div class="ad-watermark"><span class="ad-watermark-text">DRAFT EXTRA</span></div>');
    const blocks = api.stats();
    ed.setHTML('<p>alpha<br>beta</p>');
    const br = api.stats();
    ed.setHTML('<p>Clean text.</p>');
    return { blocks, br };
  });
  check('reading time separates blocks and ignores the watermark',
    readingEdges.blocks.words === 2 && readingEdges.blocks.characters === 6
      && readingEdges.br.words === 2 && readingEdges.br.characters === 9,
    JSON.stringify(readingEdges));

  const readingTiming = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('reading-time');
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    api.show();
    ed.setHTML('<p>word</p>');
    const badge = ed.root.querySelector('.ad-reading-time');
    const one = badge && badge.textContent;
    ed.editable.querySelector('p').textContent = 'one two three four five';
    ed.afterEdit();
    const immediate = badge && badge.textContent;
    await wait(60);
    const mid = badge && badge.textContent;
    await wait(180);
    const deferred = badge && badge.textContent;
    const host = document.createElement('div');
    host.id = 'rt-stop-host';
    document.body.appendChild(host);
    const ed2 = await AuroraDocs.create('#rt-stop-host', {
      iconPath: '/icons/', langPath: '/lang/', plugins: ['reading-time'],
      pluginOptions: { 'reading-time': { stopAt: '.ad-authorities' } },
      initialContent: '<p>alpha beta</p><div class="ad-authorities"><h2>Table</h2>'
        + '<p>gamma delta</p></div><p>epsilon zeta</p>'
    });
    const api2 = ed2.getPlugin('reading-time');
    const stopped = api2.stats();
    api2.show();
    const stoppedBadge = ed2.root.querySelector('.ad-reading-time');
    const stoppedText = stoppedBadge && stoppedBadge.textContent;
    ed2.destroy();
    host.remove();
    ed.setHTML('<p>Clean text.</p>');
    return { one, immediate, mid, deferred, stopped, stoppedText };
  });
  check('reading time uses singular wording and debounces edits before recounting',
    /1 word\b/.test(readingTiming.one || '') && !/1 words/.test(readingTiming.one || '')
      && /1 word\b/.test(readingTiming.immediate || '')
      && /1 word\b/.test(readingTiming.mid || '')
      && /5 words/.test(readingTiming.deferred || ''),
    JSON.stringify(readingTiming));
  check('reading time stopAt stops before the matching section and ignores later text',
    readingTiming.stopped.words === 2 && readingTiming.stopped.characters === 9
      && /2 words/.test(readingTiming.stoppedText || ''),
    JSON.stringify(readingTiming));

  // 5. Text to speech, driven by a stubbed speech engine.
  const tts = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('text-to-speech');
    const spoken = [];
    const calls = { cancel: 0, pause: 0, resume: 0 };
    const stub = {
      speaking: false, paused: false,
      speak: function (u) { spoken.push(u); if (u.onstart) u.onstart(); },
      cancel: function () { calls.cancel++; this.speaking = false; },
      pause: function () { calls.pause++; this.paused = true; },
      resume: function () { calls.resume++; this.paused = false; },
      getVoices: function () { return [{ name: 'Test Voice', lang: 'en-US' }]; }
    };
    const OriginalU = window.SpeechSynthesisUtterance;
    const originalSynth = Object.getOwnPropertyDescriptor(window, 'speechSynthesis');
    window.SpeechSynthesisUtterance = function (text) { this.text = text; };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: stub });
    ed.setHTML('<p>Read this sentence aloud.</p>');
    const supported = api.supported();
    const rate0 = api.rate();
    const setRate = api.setRate(1.5);
    const clampHigh = api.setRate(9);
    const clampLow = api.setRate(0.1);
    api.setRate(1.25);
    const said = api.speak('Hello there');
    const first = spoken[0];
    const state1 = api.state();
    const paused = api.pause();
    const state2 = api.state();
    const resumed = api.resume();
    const state3 = api.state();
    const stopped = api.stop();
    const state4 = api.state();
    const empty = api.speak('   ');
    api.speak();
    const docText = spoken[spoken.length - 1].text;
    const originalLang = ed.options.lang;
    ed.options.lang = 'de';
    api.speak('Hallo');
    const deLang = spoken[spoken.length - 1].lang;
    api.stop();
    ed.options.lang = originalLang;
    api.setRate(1.13);
    const opened = api.open();
    const panel = ed.root.querySelector('.ad-tts-panel');
    const buttons = panel ? Array.from(panel.querySelectorAll('button')).map((b) => b.textContent) : [];
    const select = panel && panel.querySelector('select');
    const selectLabel = select && select.closest('label');
    const voiceSelect = panel && panel.querySelectorAll('select')[1];
    const voiceLabel = voiceSelect && voiceSelect.closest('label');
    const currentLine = panel && panel.querySelector('.ad-tts-current');
    const closeBtn = panel && Array.from(panel.querySelectorAll('button')).find((b) => /Stop/.test(b.textContent));
    if (closeBtn) closeBtn.click();
    const closed = api.close();
    const removed = !ed.root.querySelector('.ad-tts-panel');
    const voices = api.voices();
    window.SpeechSynthesisUtterance = OriginalU;
    if (originalSynth) Object.defineProperty(window, 'speechSynthesis', originalSynth);
    return {
      supported, rate0, setRate, clampHigh, clampLow, said, text: first && first.text,
      voiceRate: first && first.rate, lang: first && first.lang, voice: first && first.voice && first.voice.name,
      state1, paused, state2, resumed, state3, stopped, state4, empty, docText,
      opened, panel: !!panel, role: panel && panel.getAttribute('role'), buttons, select: !!select,
      selectValue: select && select.value, selectId: select && select.id,
      label: selectLabel && selectLabel.textContent, voiceSelect: !!voiceSelect,
      voiceLabel: voiceLabel && voiceLabel.textContent, voiceOptions: voiceSelect ? voiceSelect.options.length : 0,
      voiceValue: voiceSelect && voiceSelect.value, currentHidden: currentLine && currentLine.hidden,
      closeBtn: !!closeBtn, closed, removed, voices, calls, deLang
    };
  });
  check('speech engine stub reports support, voices and rate limits',
    tts.supported && tts.rate0 === 1 && tts.setRate === 1.5 && tts.clampHigh === 2
      && tts.clampLow === 0.5 && tts.voices.length === 1 && tts.voices[0].name === 'Test Voice',
    JSON.stringify(tts));
  check('speak, pause, resume and stop drive the speech engine',
    tts.said && tts.text === 'Hello there' && tts.voiceRate === 1.25 && tts.lang === 'en-US'
      && tts.voice === 'Test Voice' && tts.state1 === 'speaking' && tts.paused && tts.state2 === 'paused'
      && tts.resumed && tts.state3 === 'speaking' && tts.stopped && tts.state4 === 'idle'
      && tts.empty === false && /Read this sentence aloud/.test(tts.docText),
    JSON.stringify(tts));
  check('speech panel has labelled controls and closes cleanly',
    tts.opened && tts.panel && tts.role === 'region' && tts.buttons.includes('Play')
      && tts.buttons.includes('Stop') && tts.select && /Speed/.test(tts.label || '')
      && tts.selectValue === '1.13' && tts.selectId === '' && tts.deLang === 'de-DE'
      && tts.voiceSelect && /Voice/.test(tts.voiceLabel || '') && tts.voiceOptions === 2
      && tts.voiceValue === '' && tts.currentHidden === true
      && tts.closeBtn && tts.closed === false && tts.removed,
    JSON.stringify(tts));

  const ttsAdvanced = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('text-to-speech');
    const spoken = [];
    const calls = { cancel: 0, pause: 0, resume: 0 };
    let voiceList = [
      { name: 'German Voice', lang: 'de-DE', voiceURI: 'de' },
      { name: 'English Voice', lang: 'en-US', voiceURI: 'en' }
    ];
    const listeners = {};
    const stub = {
      speaking: false, paused: false,
      speak: function (u) { spoken.push(u); },
      cancel: function () { calls.cancel++; this.speaking = false; },
      pause: function () { calls.pause++; this.paused = true; },
      resume: function () { calls.resume++; this.paused = false; },
      getVoices: function () { return voiceList; },
      addEventListener: function (name, fn) { (listeners[name] = listeners[name] || []).push(fn); },
      removeEventListener: function (name, fn) {
        listeners[name] = (listeners[name] || []).filter((f) => f !== fn);
      }
    };
    const OriginalU = window.SpeechSynthesisUtterance;
    const originalSynth = Object.getOwnPropertyDescriptor(window, 'speechSynthesis');
    window.SpeechSynthesisUtterance = function (text) { this.text = text; };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: stub });
    const longText = ('A sentence with enough words to make a long chunk of speech. ').repeat(8);
    const pieces = api.chunks(longText);
    const chunksOk = pieces.length > 1 && pieces.every((p) => p.length > 0 && p.length <= 180)
      && pieces.join(' ').replace(/\s+/g, ' ').trim() === longText.replace(/\s+/g, ' ').trim();
    api.open();
    const panel = ed.root.querySelector('.ad-tts-panel');
    const selects = panel.querySelectorAll('select');
    const rateSel = selects[0];
    const voiceSel = selects[1];
    const voiceOptions = voiceSel ? Array.from(voiceSel.options).map((o) => ({ value: o.value, text: o.textContent })) : [];
    const voice0 = api.voice();
    const unknown0 = api.setVoice('Missing Voice');
    const afterUnknown0 = api.voice();
    const selectUnknown0 = voiceSel && voiceSel.value;
    const setDe = api.setVoice('German Voice');
    const selectAfterSet = voiceSel && voiceSel.value;
    const unknownDe = api.setVoice('Missing Voice');
    const afterUnknownDe = api.voice();
    const selectUnknownDe = voiceSel && voiceSel.value;
    api.speak('Hallo Welt');
    const deVoice = spoken[spoken.length - 1].voice && spoken[spoken.length - 1].voice.name;
    api.stop();
    const cleared = api.setVoice('');
    const clearedSelect = voiceSel && voiceSel.value;
    voiceSel.value = 'English Voice';
    voiceSel.dispatchEvent(new Event('change'));
    const chosenBySelect = api.voice();
    voiceSel.value = '';
    voiceSel.dispatchEvent(new Event('change'));
    const autoAgain = api.voice();
    voiceList = voiceList.concat([{ name: 'New Voice', lang: 'fr-FR', voiceURI: 'fr' }]);
    (listeners.voiceschanged || []).slice().forEach((fn) => fn());
    const optionsAfterChange = voiceSel ? voiceSel.options.length : 0;
    ed.setHTML('<p>First paragraph sentence one. This paragraph has several words.</p>'
      + '<p>Second paragraph sentence two. This paragraph also has words.</p>');
    api.setRate(1);
    const said = api.speak();
    const firstSpoken = spoken[spoken.length - 1];
    const firstChunk = api.current();
    const line = panel.querySelector('.ad-tts-current');
    const lineText = line && line.textContent;
    const lineShown = line && !line.hidden;
    const highlightApi = typeof window.Highlight !== 'undefined' && !!(window.CSS && window.CSS.highlights
      && typeof window.CSS.highlights.set === 'function');
    const highlighted = highlightApi ? window.CSS.highlights.has('ad-tts-current') : false;
    firstSpoken.onstart();
    const stateAfterStart = api.state();
    firstSpoken.onend();
    const secondSpoken = spoken[spoken.length - 1];
    const secondChunk = api.current();
    const secondDifferent = secondSpoken !== firstSpoken && secondSpoken.text !== firstSpoken.text;
    firstSpoken.onend();
    const staleIgnored = api.current() === secondChunk && api.state() === 'speaking';
    secondSpoken.onstart();
    secondSpoken.onend();
    let guard = 0;
    while (api.state() === 'speaking' && guard < 10) {
      const tail = spoken[spoken.length - 1];
      tail.onstart();
      tail.onend();
      guard++;
    }
    const finishedState = api.state();
    const finishedCurrent = api.current();
    const finishedHidden = line && line.hidden;
    const highlightCleared = highlightApi ? !window.CSS.highlights.has('ad-tts-current') : true;
    const spokenBeforeStop = spoken.length;
    api.speak();
    const spokenAfterRestart = spoken.length;
    const activeUtterance = spoken[spoken.length - 1];
    api.stop();
    const cancelled = calls.cancel;
    activeUtterance.onend();
    const afterStopStale = { state: api.state(), count: spoken.length, spokenBeforeStop, spokenAfterRestart };
    const host = document.createElement('div');
    host.id = 'tts-second-host';
    document.body.appendChild(host);
    const ed2 = await AuroraDocs.create('#tts-second-host', {
      iconPath: '/icons/', langPath: '/lang/', plugins: ['text-to-speech'],
      initialContent: '<p>Other editor text to read.</p>'
    });
    const api2 = ed2.getPlugin('text-to-speech');
    api.open();
    api2.open();
    api.speak();
    const beforeSecond = api.state();
    api2.speak();
    const firstState = api.state();
    const firstCurrent = api.current();
    const secondState = api2.state();
    const secondCurrent = api2.current();
    api2.stop();
    ed2.destroy();
    host.remove();
    api.close();
    ed.setHTML('<p>Clean text.</p>');
    window.CSS && window.CSS.highlights && window.CSS.highlights.delete('ad-tts-current');
    window.SpeechSynthesisUtterance = OriginalU;
    if (originalSynth) Object.defineProperty(window, 'speechSynthesis', originalSynth);
    return {
      chunksOk, pieces: pieces.length, maxPiece: Math.max.apply(null, pieces.map((p) => p.length)),
      selects: selects.length, rateValue: rateSel && rateSel.value,
      voiceOptions, voice0, unknown0, afterUnknown0, selectUnknown0,
      setDe, selectAfterSet, unknownDe, afterUnknownDe, selectUnknownDe,
      deVoice, cleared, clearedSelect, chosenBySelect, autoAgain, optionsAfterChange, said,
      firstText: firstChunk, lineText, lineShown, highlightApi, highlighted,
      stateAfterStart, secondDifferent, secondChunk, staleIgnored,
      finishedState, finishedCurrent, finishedHidden, highlightCleared,
      afterStopStale, cancelled, beforeSecond, firstState, firstCurrent,
      secondState, secondCurrent
    };
  });
  check('text to speech chunks long text into ordered sentence pieces',
    ttsAdvanced.chunksOk && ttsAdvanced.pieces > 1 && ttsAdvanced.maxPiece <= 180,
    JSON.stringify({ chunksOk: ttsAdvanced.chunksOk, pieces: ttsAdvanced.pieces, max: ttsAdvanced.maxPiece }));
  check('text to speech offers a voice picker, applies a chosen voice and reacts to voiceschanged',
    ttsAdvanced.selects === 2 && ttsAdvanced.rateValue === '1'
      && ttsAdvanced.voiceOptions.length === 3 && ttsAdvanced.voiceOptions[0].value === ''
      && ttsAdvanced.voiceOptions[1].value === 'English Voice' && ttsAdvanced.voice0 === null
      && ttsAdvanced.unknown0 === null && ttsAdvanced.afterUnknown0 === null && ttsAdvanced.selectUnknown0 === ''
      && ttsAdvanced.setDe === 'German Voice' && ttsAdvanced.selectAfterSet === 'German Voice'
      && ttsAdvanced.unknownDe === 'German Voice' && ttsAdvanced.afterUnknownDe === 'German Voice'
      && ttsAdvanced.selectUnknownDe === 'German Voice'
      && ttsAdvanced.deVoice === 'German Voice' && ttsAdvanced.cleared === null
      && ttsAdvanced.clearedSelect === '' && ttsAdvanced.chosenBySelect === 'English Voice'
      && ttsAdvanced.autoAgain === null && ttsAdvanced.optionsAfterChange === 4,
    JSON.stringify(ttsAdvanced));
  check('text to speech reads chunks in order, shows the current chunk and clears stale callbacks',
    ttsAdvanced.said && ttsAdvanced.firstText === 'First paragraph sentence one.'
      && /Now reading/.test(ttsAdvanced.lineText || '') && ttsAdvanced.lineShown
      && (!ttsAdvanced.highlightApi || ttsAdvanced.highlighted)
      && ttsAdvanced.stateAfterStart === 'speaking' && ttsAdvanced.secondDifferent
      && ttsAdvanced.secondChunk === 'This paragraph has several words.' && ttsAdvanced.staleIgnored
      && ttsAdvanced.finishedState === 'idle' && ttsAdvanced.finishedCurrent === ''
      && ttsAdvanced.finishedHidden && ttsAdvanced.highlightCleared
      && ttsAdvanced.afterStopStale.state === 'idle'
      && ttsAdvanced.afterStopStale.spokenAfterRestart === ttsAdvanced.afterStopStale.spokenBeforeStop + 1
      && ttsAdvanced.afterStopStale.count === ttsAdvanced.afterStopStale.spokenAfterRestart
      && ttsAdvanced.cancelled > 0,
    JSON.stringify(ttsAdvanced));
  check('a second editor takes over the shared speech engine and stops the first one',
    ttsAdvanced.beforeSecond === 'speaking' && ttsAdvanced.firstState === 'idle'
      && ttsAdvanced.firstCurrent === '' && ttsAdvanced.secondState === 'speaking'
      && /Other editor text/.test(ttsAdvanced.secondCurrent || ''),
    JSON.stringify({ before: ttsAdvanced.beforeSecond, first: ttsAdvanced.firstState,
      second: ttsAdvanced.secondState, current: ttsAdvanced.secondCurrent }));

  const ttsSkipped = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('text-to-speech');
    const spoken = [];
    const stub = {
      speaking: false, paused: false,
      speak: function (u) { spoken.push(u); },
      cancel: function () {}, pause: function () {}, resume: function () {},
      getVoices: function () { return []; }
    };
    const OriginalU = window.SpeechSynthesisUtterance;
    const originalSynth = Object.getOwnPropertyDescriptor(window, 'speechSynthesis');
    window.SpeechSynthesisUtterance = function (text) { this.text = text; };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: stub });
    ed.setHTML('<div class="ad-watermark"><span class="ad-watermark-text">DRAFT</span></div>');
    const watermarkOnly = api.speak();
    ed.setHTML('<p><button>Click here</button></p>');
    const buttonOnly = api.speak();
    ed.setHTML('<p>Visible sentence.</p><div class="ad-watermark"><span class="ad-watermark-text">Hidden words</span></div>');
    const range = document.createRange();
    range.selectNodeContents(ed.editable.querySelector('.ad-watermark-text'));
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    const skippedSelection = api.speak();
    const spokeCount = spoken.length;
    sel.removeAllRanges();
    const shortChunks = api.chunks('One. Two!\nThree?');
    ed.setHTML('<p>Clean text.</p>');
    window.SpeechSynthesisUtterance = OriginalU;
    if (originalSynth) Object.defineProperty(window, 'speechSynthesis', originalSynth);
    return { watermarkOnly, buttonOnly, skippedSelection, spokeCount, shortChunks };
  });
  check('text to speech does not read skipped content from fallbacks or a skipped selection',
    ttsSkipped.watermarkOnly === false && ttsSkipped.buttonOnly === false
      && ttsSkipped.skippedSelection === false && ttsSkipped.spokeCount === 0,
    JSON.stringify(ttsSkipped));
  check('text to speech splits short paragraphs at sentence boundaries',
    ttsSkipped.shortChunks.join('|') === 'One.|Two!|Three?',
    JSON.stringify(ttsSkipped.shortChunks));

  // 6. Sign-off block.
  const signOff = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('sign-off');
    ed.setHTML('<p>Approved.</p>');
    const missing = api.insert({ role: 'Lead' });
    const box = api.insert({ name: 'Ada Lovelace', role: 'Lead engineer', date: '21 December 2026', note: 'Signed for the release.' });
    const live = ed.editable.querySelector('.ad-signoff');
    const saved = ed.getHTML();
    const clean = AuroraDocs.sanitize(saved);
    return {
      missing, box: !!box, live: !!live,
      boxConnected: !!(box && box.isConnected),
      boxLive: !!(box && box === live),
      line: !!(live && live.querySelector('.ad-signoff-line')),
      name: live && live.querySelector('.ad-signoff-name') && live.querySelector('.ad-signoff-name').textContent,
      role: live && live.querySelector('.ad-signoff-role') && live.querySelector('.ad-signoff-role').textContent,
      date: live && live.querySelector('.ad-signoff-date') && live.querySelector('.ad-signoff-date').textContent,
      dateTag: live && live.querySelector('.ad-signoff-date') && live.querySelector('.ad-signoff-date').tagName,
      dateDatetime: live && live.querySelector('.ad-signoff-date') && live.querySelector('.ad-signoff-date').getAttribute('datetime'),
      note: live && live.querySelector('.ad-signoff-note') && live.querySelector('.ad-signoff-note').textContent,
      savedHas: /class="ad-signoff"/.test(saved), cleanHas: /class="ad-signoff"/.test(clean),
      cleanHasSpan: /<span[^>]*class="ad-signoff-date"/.test(clean) && !/<time/.test(clean),
      cleanLine: /class="ad-signoff-line"/.test(clean) && /border: 1px solid/.test(clean),
      escaped: !/&lt;script&gt;/.test(clean) && /&lt;b&gt;/.test((() => {
        ed.setHTML('<p>x</p>');
        api.insert({ name: '<b>Bold</b>' });
        return AuroraDocs.sanitize(ed.getHTML());
      })())
    };
  });
  check('sign-off requires a name and inserts the full block',
    signOff.missing === null && signOff.box && signOff.live && signOff.boxConnected && signOff.boxLive
      && signOff.line
      && signOff.name === 'Ada Lovelace' && signOff.role === 'Lead engineer'
      && signOff.date === '21 December 2026' && signOff.dateTag === 'SPAN'
      && signOff.dateDatetime === null && signOff.note === 'Signed for the release.',
    JSON.stringify(signOff));
  check('sign-off styles survive saving and user text stays text',
    signOff.savedHas && signOff.cleanHas && signOff.cleanHasSpan && signOff.cleanLine && signOff.escaped,
    JSON.stringify(signOff));

  const signOffEdit = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('sign-off');
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    ed.setHTML('<p>ISO date.</p>');
    const iso = api.insert({ name: 'Grace Hopper', role: 'Admiral', date: '2026-12-21' });
    const isoDate = iso.querySelector('.ad-signoff-date');
    const cleanIso = AuroraDocs.sanitize(ed.getHTML());
    const origLang = ed.options.lang;
    ed.options.lang = 'de';
    ed.setHTML('<p>Deutsch.</p>');
    const de = api.insert({ name: 'Ada', date: '2026-12-21' });
    const deText = de.querySelector('.ad-signoff-date').textContent;
    const deDatetime = de.querySelector('.ad-signoff-date').getAttribute('datetime');
    ed.options.lang = origLang;
    ed.setHTML('<p>Edit sign-off.</p>');
    api.insert({ name: 'Old Name', role: 'Old Role', date: '2026-01-02', note: 'Old note' });
    const first = ed.editable.querySelector('.ad-signoff');
    const opened = api.edit(first);
    await wait(40);
    const dlg = document.querySelector('.aurora-dialog-box');
    const name = dlg && dlg.querySelector('input[aria-label="Name"]');
    const role = dlg && dlg.querySelector('input[aria-label="Role or title"]');
    const date = dlg && dlg.querySelector('input[aria-label="Date"]');
    const note = dlg && dlg.querySelector('input[aria-label="Note (optional)"]');
    const prefilled = { name: name && name.value, role: role && role.value, date: date && date.value, note: note && note.value };
    if (name) name.value = 'New Name';
    if (role) role.value = 'New Role';
    if (date) date.value = '2027-03-04';
    if (note) note.value = 'New note';
    const primary = dlg && dlg.querySelector('.aurora-primary');
    if (primary) primary.click();
    await wait(550);
    const boxes = ed.editable.querySelectorAll('.ad-signoff');
    const live = boxes[0];
    const dateEl = live && live.querySelector('.ad-signoff-date');
    const result = {
      isoText: isoDate && isoDate.textContent, isoTag: isoDate && isoDate.tagName,
      isoDatetime: isoDate && isoDate.getAttribute('datetime'),
      cleanIso: /<time[^>]*datetime="2026-12-21"[^>]*>21 December 2026<\/time>/.test(cleanIso),
      deText, deDatetime, opened, prefilled, boxes: boxes.length,
      name: live && live.querySelector('.ad-signoff-name') && live.querySelector('.ad-signoff-name').textContent,
      role: live && live.querySelector('.ad-signoff-role') && live.querySelector('.ad-signoff-role').textContent,
      dateText: dateEl && dateEl.textContent, dateDatetime: dateEl && dateEl.getAttribute('datetime'),
      note: live && live.querySelector('.ad-signoff-note') && live.querySelector('.ad-signoff-note').textContent,
      dialogClosed: !document.querySelector('.aurora-dialog-box')
    };
    ed.undo();
    const undone = ed.editable.querySelector('.ad-signoff');
    result.undoName = undone && undone.querySelector('.ad-signoff-name').textContent;
    ed.redo();
    const redone = ed.editable.querySelector('.ad-signoff');
    result.redoName = redone && redone.querySelector('.ad-signoff-name').textContent;
    const fig = ed.editable.querySelector('.ad-signoff');
    fig.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    await wait(40);
    result.dblOpened = !!document.querySelector('.aurora-dialog-box');
    ed.closeModals();
    await wait(450);
    ed.setHTML('<p>Today.</p>');
    ed.openModal('sign-off', { title: 'signOffTitle' });
    await wait(40);
    const todayDlg = document.querySelector('.aurora-dialog-box');
    const todayInput = todayDlg && todayDlg.querySelector('input[aria-label="Date"]');
    const now = new Date();
    const today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    result.todayValue = todayInput && todayInput.value;
    result.today = today;
    ed.closeModals();
    await wait(450);
    return result;
  });
  check('sign-off renders ISO dates with time datetime, including German, and keeps free text exact',
    signOffEdit.isoText === '21 December 2026' && signOffEdit.isoTag === 'TIME'
      && signOffEdit.isoDatetime === '2026-12-21' && signOffEdit.cleanIso
      && signOffEdit.deText === '21. Dezember 2026' && signOffEdit.deDatetime === '2026-12-21',
    JSON.stringify(signOffEdit));
  check('sign-off edit prefills, replaces in place, undoes and opens on double-click',
    signOffEdit.opened && signOffEdit.prefilled.name === 'Old Name'
      && signOffEdit.prefilled.role === 'Old Role' && signOffEdit.prefilled.date === '2026-01-02'
      && signOffEdit.prefilled.note === 'Old note' && signOffEdit.boxes === 1
      && signOffEdit.name === 'New Name' && signOffEdit.role === 'New Role'
      && signOffEdit.dateText === '4 March 2027' && signOffEdit.dateDatetime === '2027-03-04'
      && signOffEdit.note === 'New note' && signOffEdit.dialogClosed
      && signOffEdit.undoName === 'Old Name' && signOffEdit.redoName === 'New Name'
      && signOffEdit.dblOpened,
    JSON.stringify(signOffEdit));
  check('sign-off dialog starts with today as an ISO date',
    signOffEdit.todayValue === signOffEdit.today,
    JSON.stringify({ value: signOffEdit.todayValue, today: signOffEdit.today }));

  const editTargets = await p.evaluate(async () => {
    const ed = window.ed;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const timeline = ed.getPlugin('timeline');
    const signOff = ed.getPlugin('sign-off');
    const qr = ed.getPlugin('qr-code');
    const result = {};
    ed.setHTML('<p id="plain">Plain paragraph.</p>');
    let plain = ed.editable.querySelector('#plain');
    result.timelineEdit = timeline.edit(plain);
    result.signOffEdit = signOff.edit(plain);
    result.qrEdit = qr.edit(plain);
    result.afterRejected = !!ed.editable.querySelector('#plain')
      && ed.editable.querySelectorAll('.ad-timeline, .ad-signoff, .ad-qr').length === 0;
    ed.openModal('timeline', { title: 'timelineTitle', target: plain });
    await wait(40);
    let dlg = document.querySelector('.aurora-dialog-box');
    let primary = dlg && dlg.querySelector('.aurora-primary');
    if (primary) primary.click();
    await wait(550);
    result.timelineModal = !!ed.editable.querySelector('#plain')
      && ed.editable.querySelectorAll('.ad-timeline').length === 1;
    ed.setHTML('<p id="plain">Plain paragraph.</p>');
    plain = ed.editable.querySelector('#plain');
    ed.openModal('sign-off', { title: 'signOffTitle', target: plain });
    await wait(40);
    dlg = document.querySelector('.aurora-dialog-box');
    const name = dlg && dlg.querySelector('input[aria-label="Name"]');
    if (name) name.value = 'Modal Person';
    primary = dlg && dlg.querySelector('.aurora-primary');
    if (primary) primary.click();
    await wait(550);
    result.signOffModal = !!ed.editable.querySelector('#plain')
      && ed.editable.querySelectorAll('.ad-signoff').length === 1
      && ed.editable.querySelector('.ad-signoff-name').textContent === 'Modal Person';
    ed.setHTML('<p id="plain">Plain paragraph.</p>');
    plain = ed.editable.querySelector('#plain');
    ed.openModal('qr-code', { title: 'qrTitle', figure: plain });
    await wait(40);
    dlg = document.querySelector('.aurora-dialog-box');
    const data = dlg && dlg.querySelector('input[aria-label="Link or text"]');
    if (data) data.value = 'https://modal.example';
    primary = dlg && dlg.querySelector('.aurora-primary');
    if (primary) primary.click();
    await wait(550);
    result.qrModal = !!ed.editable.querySelector('#plain')
      && ed.editable.querySelectorAll('.ad-qr').length === 1
      && ed.editable.querySelector('.ad-qr').getAttribute('data-ad-qr') === 'https://modal.example';
    ed.setHTML('<p>Clean text.</p>');
    return result;
  });
  check('edit and modal paths reject non-timeline, non-sign-off and non-QR targets',
    editTargets.timelineEdit === false && editTargets.signOffEdit === false
      && editTargets.qrEdit === false && editTargets.afterRejected
      && editTargets.timelineModal && editTargets.signOffModal && editTargets.qrModal,
    JSON.stringify(editTargets));

  // 7. Table of authorities.
  const toa = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('table-of-authorities');
    ed.setHTML('<h2>Miranda v. Arizona heading</h2>'
      + '<p>Miranda v. Arizona is cited. Another view of miranda v. arizona follows. '
      + '<span class="ad-authority" id="ad-brown">Brown v. Board</span> is also here. See '
      + '<sup class="ad-cite"><a href="#ad-ref-1" title="Lovelace (1843)">1</a></sup>.</p>');
    const before = api.entries();
    const marked = api.markAll('Miranda v. Arizona');
    const markedAgain = api.markAll('Miranda v. Arizona');
    const spans = Array.from(ed.editable.querySelectorAll('.ad-authority'))
      .filter((s) => /^ad-auth-/.test(s.id))
      .map((s) => ({ id: s.id, text: s.textContent }));
    const after = api.entries();
    const headingMarked = !!ed.editable.querySelector('h2 .ad-authority');
    const built = api.build();
    const tables = ed.editable.querySelectorAll('.ad-authorities');
    const table = tables[0];
    const heading = table && table.querySelector('h2') && table.querySelector('h2').textContent;
    const rows = table ? Array.from(table.querySelectorAll('li')).map((li) => ({
      name: li.querySelector('a') ? li.querySelector('a').textContent : li.textContent,
      count: li.querySelector('.ad-authority-count') ? li.querySelector('.ad-authority-count').textContent : '',
      href: li.querySelector('a') && li.querySelector('a').getAttribute('href')
    })) : [];
    const staleAfterBuild = api.stale();
    ed.editable.insertAdjacentHTML('beforeend', '<p>See <span class="ad-authority">Roe v. Wade</span> too.</p>');
    ed.afterEdit();
    const staleAfterChange = api.stale();
    const rebuilt = api.build();
    const tablesAfter = ed.editable.querySelectorAll('.ad-authorities').length;
    const rowsAfter = Array.from(ed.editable.querySelectorAll('.ad-authorities li'))
      .map((li) => li.querySelector('a') ? li.querySelector('a').textContent : li.textContent);
    const staleAgain = api.stale();
    const saved = ed.getHTML();
    const clean = AuroraDocs.sanitize(saved);
    ed.setHTML(saved);
    const staleReloaded = api.stale();
    ed.editable.insertAdjacentHTML('beforeend', '<p><span class="ad-authority">Brown v. Board</span></p>');
    const staleReloadedChange = api.stale();
    ed.setHTML('<p><span class="ad-authority">constructor</span> and '
      + '<span class="ad-authority">__proto__</span></p>');
    const protoEntries = api.entries().map((e) => e.authority + '|' + e.count);
    const protoBuilt = api.build();
    const protoRows = Array.from(ed.editable.querySelectorAll('.ad-authorities li'))
      .map((li) => li.textContent);
    ed.setHTML('<p>Miranda v. Arizona is cited.</p>');
    api.markAll('Miranda v. Arizona');
    const markedBeforeUndo = ed.editable.querySelectorAll('.ad-authority').length;
    ed.undo();
    const markedAfterUndo = ed.editable.querySelectorAll('.ad-authority').length;
    ed.redo();
    const markedAfterRedo = ed.editable.querySelectorAll('.ad-authority').length;
    const empty = (() => {
      ed.setHTML('<p>Nothing to cite.</p>');
      return api.build();
    })();
    return {
      before: before.map((e) => e.authority), marked, markedAgain, spans, headingMarked,
      after: after.map((e) => ({ authority: e.authority, count: e.count, ids: e.ids.length })),
      built, tables: tables.length, heading, rows, staleAfterBuild, staleAfterChange,
      rebuilt, tablesAfter, rowsAfter, staleAgain,
      savedHas: /class="ad-authorities"/.test(saved), cleanHas: /class="ad-authorities"/.test(clean),
      cleanAuthority: /class="ad-authority"/.test(clean), empty,
      staleReloaded, staleReloadedChange, protoEntries, protoBuilt, protoRows,
      markedBeforeUndo, markedAfterUndo, markedAfterRedo,
      emptyTable: ed.editable.querySelectorAll('.ad-authorities').length
    };
  });
  check('table of authorities collects marked terms and citations before marking',
    toa.before.join('|') === 'Brown v. Board|Lovelace (1843)',
    JSON.stringify(toa));
  check('markAll wraps whole words in body text only and skips headings',
    toa.marked === 2 && toa.markedAgain === 0 && toa.spans.length === 2
      && toa.spans.every((s) => /^ad-auth-\d+$/.test(s.id)) && new Set(toa.spans.map((s) => s.id)).size === 2
      && toa.spans.map((s) => s.text).join('|') === 'Miranda v. Arizona|miranda v. arizona'
      && toa.headingMarked === false,
    JSON.stringify({ marked: toa.marked, again: toa.markedAgain, spans: toa.spans, heading: toa.headingMarked }));
  check('entries group case-insensitively and sort alphabetically',
    toa.after.length === 3 && toa.after[0].authority === 'Brown v. Board' && toa.after[0].count === 1
      && toa.after[0].ids === 1 && toa.after[1].authority === 'Lovelace (1843)' && toa.after[1].count === 1
      && toa.after[2].authority === 'Miranda v. Arizona' && toa.after[2].count === 2 && toa.after[2].ids === 2,
    JSON.stringify(toa.after));
  check('build writes one sorted linked table with counts and stale tracking',
    toa.built && toa.tables === 1 && toa.heading === 'Table of Authorities' && toa.rows.length === 3
      && toa.rows[0].name === 'Brown v. Board' && toa.rows[0].count === '(1)' && toa.rows[0].href === '#ad-brown'
      && toa.rows[1].name === 'Lovelace (1843)' && toa.rows[1].count === '(1)'
      && /^#ad-auth-\d+$/.test(toa.rows[1].href || '')
      && toa.rows[2].name === 'Miranda v. Arizona' && toa.rows[2].count === '(2)'
      && toa.rows[2].href === '#ad-auth-1'
      && toa.staleAfterBuild === false && toa.staleAfterChange === true
      && toa.rebuilt && toa.tablesAfter === 1 && toa.rowsAfter.length === 4
      && toa.rowsAfter.join('|') === 'Brown v. Board|Lovelace (1843)|Miranda v. Arizona|Roe v. Wade'
      && toa.staleAgain === false,
    JSON.stringify(toa));
  check('authority markup survives sanitising and an empty document builds no table',
    toa.savedHas && toa.cleanHas && toa.cleanAuthority && toa.empty === false && toa.emptyTable === 0,
    JSON.stringify(toa));
  check('authority stale state survives reload and catches count changes',
    toa.staleReloaded === false && toa.staleReloadedChange === true,
    JSON.stringify({ reloaded: toa.staleReloaded, changed: toa.staleReloadedChange }));
  check('authority grouping handles prototype names and markAll is undoable',
    toa.protoEntries.join('|') === '__proto__|1|constructor|1' && toa.protoBuilt && toa.protoRows.length === 2
      && toa.markedBeforeUndo === 1 && toa.markedAfterUndo === 0 && toa.markedAfterRedo === 1,
    JSON.stringify({ entries: toa.protoEntries, built: toa.protoBuilt, rows: toa.protoRows,
      before: toa.markedBeforeUndo, undo: toa.markedAfterUndo, redo: toa.markedAfterRedo }));

  const toaWatermark = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('table-of-authorities');
    ed.setHTML('<p>Miranda v. Arizona is cited.</p>'
      + '<div class="ad-watermark"><span class="ad-watermark-text">Miranda v. Arizona</span>'
      + '<span class="ad-authority">Hidden v. Mark</span></div>');
    const marked = api.markAll('Miranda v. Arizona');
    const bodyMarks = ed.editable.querySelectorAll('p .ad-authority').length;
    const watermarkMarks = ed.editable.querySelectorAll('.ad-watermark .ad-authority').length;
    const watermarkText = ed.editable.querySelector('.ad-watermark').textContent;
    const entries = api.entries().map((e) => e.authority);
    ed.setHTML('<p>Clean text.</p>');
    return { marked, bodyMarks, watermarkMarks, watermarkText, entries };
  });
  check('table of authorities skips watermark text and watermark marks',
    toaWatermark.marked === 1 && toaWatermark.bodyMarks === 1 && toaWatermark.watermarkMarks === 1
      && /Miranda v\. Arizona/.test(toaWatermark.watermarkText)
      && toaWatermark.entries.join('|') === 'Miranda v. Arizona',
    JSON.stringify(toaWatermark));

  const toaDialog = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('table-of-authorities');
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    ed.setHTML('<p>Miranda v. Arizona is cited.</p>');
    api.markAll('Miranda v. Arizona');
    api.build();
    ed.openModal('table-of-authorities', { title: 'toaTitle' });
    await wait(40);
    let dlg = document.querySelector('.aurora-dialog-box');
    let staleBox = dlg && dlg.querySelector('.ad-toa-stale');
    let rebuild = dlg && Array.from(dlg.querySelectorAll('button')).find((b) => /Rebuild table/.test(b.textContent));
    const fresh = { staleShown: staleBox && staleBox.style.display !== 'none',
      rebuildShown: rebuild && rebuild.style.display !== 'none', rebuildDisabled: rebuild && rebuild.disabled };
    ed.closeModals();
    await wait(30);
    ed.editable.insertAdjacentHTML('beforeend', '<p>See <span class="ad-authority">Roe v. Wade</span> too.</p>');
    ed.afterEdit();
    ed.openModal('table-of-authorities', { title: 'toaTitle' });
    await wait(40);
    dlg = document.querySelector('.aurora-dialog-box');
    staleBox = dlg && dlg.querySelector('.ad-toa-stale');
    rebuild = dlg && Array.from(dlg.querySelectorAll('button')).find((b) => /Rebuild table/.test(b.textContent));
    const stale = { staleShown: staleBox && staleBox.style.display !== 'none',
      staleText: staleBox && staleBox.textContent,
      rebuildShown: rebuild && rebuild.style.display !== 'none', rebuildDisabled: rebuild && rebuild.disabled };
    if (rebuild) rebuild.click();
    await wait(30);
    const rows = Array.from(ed.editable.querySelectorAll('.ad-authorities li')).map((li) => li.textContent);
    const after = { staleShown: staleBox && staleBox.style.display !== 'none',
      rebuildShown: rebuild && rebuild.style.display !== 'none', rebuildDisabled: rebuild && rebuild.disabled,
      staleFlag: api.stale(), tables: ed.editable.querySelectorAll('.ad-authorities').length, rows };
    ed.closeModals();
    await wait(30);
    ed.setHTML('<p>Clean text.</p>');
    return { fresh, stale, after };
  });
  check('table of authorities shows a stale warning and rebuild button only when out of date',
    !toaDialog.fresh.staleShown && !toaDialog.fresh.rebuildShown && toaDialog.fresh.rebuildDisabled
      && toaDialog.stale.staleShown && /changed/.test(toaDialog.stale.staleText || '')
      && toaDialog.stale.rebuildShown && !toaDialog.stale.rebuildDisabled,
    JSON.stringify(toaDialog));
  check('the dialog rebuild button updates the table and clears the stale warning',
    !toaDialog.after.staleShown && !toaDialog.after.rebuildShown && toaDialog.after.rebuildDisabled
      && toaDialog.after.staleFlag === false && toaDialog.after.tables === 1
      && toaDialog.after.rows.length === 2 && /Roe v\. Wade/.test(toaDialog.after.rows.join('|')),
    JSON.stringify(toaDialog.after));

  // Dialogs open for the five dialog plugins and have labelled controls.
  const dialogs = await p.evaluate(async () => {
    const ed = window.ed;
    const names = ['watermark', 'qr-code', 'timeline', 'sign-off', 'table-of-authorities'];
    const out = {};
    for (const type of names) {
      ed.openModal(type, { title: type });
      await new Promise((resolve) => setTimeout(resolve, 30));
      const dlg = document.querySelector('.aurora-dialog-box');
      out[type] = {
        open: !!dlg,
        controls: dlg ? dlg.querySelectorAll('input, textarea, select').length : 0,
        labelled: dlg ? Array.from(dlg.querySelectorAll('input, textarea, select')).every((c) =>
          c.getAttribute('aria-label') || c.closest('label')
            || (c.id && dlg.querySelector('label[for="' + c.id + '"]'))) : false,
        buttons: dlg ? dlg.querySelectorAll('button').length : 0
      };
      ed.closeModals();
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    return out;
  });
  const dialogOk = Object.keys(dialogs).every((k) => dialogs[k].open && dialogs[k].controls > 0
    && dialogs[k].labelled && dialogs[k].buttons >= 2);
  check('all five dialog plugins open a labelled dialog with footer buttons', dialogOk, JSON.stringify(dialogs));

  // Narrow dialogs and axe checks in English; the German dialogs are checked on examples/dialogs.html.
  await p.setViewportSize({ width: 360, height: 740 });
  await p.addScriptTag({ path: new URL('../node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const narrow = await p.evaluate(async () => {
    const ed = window.ed;
    const names = ['watermark', 'qr-code', 'timeline', 'sign-off', 'table-of-authorities'];
    const out = {};
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    for (const type of names) {
      ed.openModal(type, { title: type });
      await wait(450);
      const dlg = document.querySelector('.aurora-dialog-box');
      const rect = dlg ? dlg.getBoundingClientRect() : null;
      const controls = dlg ? Array.from(dlg.querySelectorAll('input, textarea, select')) : [];
      const buttons = dlg ? Array.from(dlg.querySelectorAll('button')).filter((b) => b.offsetParent !== null) : [];
      const buttonsFit = buttons.every((b) => {
        const r = b.getBoundingClientRect();
        return r.left >= 0 && r.right <= window.innerWidth + 1 && r.width > 0;
      });
      const res = await axe.run(dlg, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } });
      out[type] = {
        open: !!dlg, left: rect && Math.round(rect.left), right: rect && Math.round(rect.right),
        width: rect && Math.round(rect.width), viewport: window.innerWidth,
        controls: controls.length, buttons: buttons.length, buttonsFit,
        bodyOverflow: document.documentElement.scrollWidth - window.innerWidth,
        violations: res.violations.map((v) => v.id + ':' + v.nodes.length + ':' + v.nodes.slice(0, 2)
          .map((n) => (n.target || []).join(' ') + '=' + (n.failureSummary || '').split('\n').slice(1, 2).join(' ')).join('|'))
      };
      ed.closeModals();
      await wait(450);
    }
    ed.exec('readAloud');
    await wait(40);
    const panel = ed.root.querySelector('.ad-tts-panel');
    const pr = panel ? panel.getBoundingClientRect() : null;
    out.ttsPanel = {
      open: !!panel, left: pr && Math.round(pr.left), right: pr && Math.round(pr.right),
      viewport: window.innerWidth,
      selects: panel ? panel.querySelectorAll('select').length : 0,
      labelled: panel ? Array.from(panel.querySelectorAll('select')).every((s) => s.getAttribute('aria-label')) : false,
      bodyOverflow: document.documentElement.scrollWidth - window.innerWidth
    };
    const panelRes = panel ? await axe.run(panel, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } }) : null;
    out.ttsPanel.violations = panelRes ? panelRes.violations.map((v) => v.id + ':' + v.nodes.length) : [];
    ed.exec('readAloud');
    await wait(30);
    ed.setHTML('<p>Clean text.</p>');
    return out;
  });
  check('all five dialogs and the speech panel fit a 360 px screen without overflow',
    Object.keys(narrow).every((key) => narrow[key].open && narrow[key].left >= 0
      && narrow[key].right <= narrow[key].viewport + 1 && narrow[key].bodyOverflow <= 1)
      && Object.keys(narrow).filter((k) => k !== 'ttsPanel').every((k) => narrow[k].buttonsFit && narrow[k].controls > 0)
      && narrow.ttsPanel.selects === 2 && narrow.ttsPanel.labelled,
    JSON.stringify(narrow));
  check('the open dialogs and speech panel have no axe WCAG A or AA violations',
    Object.keys(narrow).every((key) => narrow[key].violations.length === 0),
    JSON.stringify(Object.fromEntries(Object.entries(narrow).map(([k, v]) => [k, v.violations]))));

  // Real print PDF: a saved page with a repeated watermark prints the watermark on every page.
  const pdfData = await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<p style="break-after:page">First printed page.</p>'
      + '<p style="break-after:page">Second printed page.</p>'
      + '<p>Third printed page.</p>');
    ed.getPlugin('watermark').set('DRAFT', { opacity: 0.4, repeat: true });
    const clean = AuroraDocs.sanitize(ed.getHTML());
    const printDoc = ed._printDocument ? ed._printDocument(false) : '';
    const freeText = ed.getPlugin('watermark').set('DRAFT', { opacity: 0.4, repeat: false });
    const cleanFree = AuroraDocs.sanitize(ed.getHTML());
    ed.setHTML('<p>Clean text.</p>');
    return { clean, printDoc, cleanFree, freeText };
  });
  check('the print preview document carries the watermark print rules',
    /\.ad-watermark\{position:fixed/.test(pdfData.printDoc)
      && /\.ad-watermark\{position:fixed[^}]*print-color-adjust:exact/.test(pdfData.printDoc),
    pdfData.printDoc.slice(-1000));
  const printFile = path.join(ROOT, '_new-plugins-print-test.html');
  const pdfFile = path.join(ROOT, '_new-plugins-print-test.pdf');
  fs.writeFileSync(printFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">'
    + '<title>Watermark print</title><link rel="stylesheet" href="/plugins/watermark/aurora-watermark.css">'
    + '<style>@page{size:A4;margin:18mm}body{margin:0;font:14pt sans-serif}'
    + 'p{margin:0 0 12pt}</style></head><body>' + pdfData.clean + '</body></html>');
  const pdfPage = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  pdfPage.on('pageerror', (e) => errs.push(e.message));
  let pdfText = '';
  try {
    await pdfPage.goto(BASE + '/_new-plugins-print-test.html', { waitUntil: 'load' });
    await pdfPage.pdf({ path: pdfFile, format: 'A4', printBackground: true });
    pdfText = execFileSync('pdftotext', [pdfFile, '-'], { maxBuffer: 16 * 1024 * 1024 }).toString();
  } finally {
    await pdfPage.close().catch(() => {});
    try { fs.unlinkSync(printFile); } catch (e) { /* already gone */ }
    try { fs.unlinkSync(pdfFile); } catch (e) { /* already gone */ }
  }
  const pdfPages = pdfText.split('\f').filter((part) => part.trim());
  const hasWatermark = (part) => {
    const letters = part.replace(/[^A-Z]/g, '');
    return ['D', 'R', 'A', 'F', 'T'].every((ch) => letters.split(ch).length - 1 >= 9);
  };
  check('a real Chromium print puts the repeated watermark on every page',
    pdfPages.length === 3 && pdfPages.every((part, i) => hasWatermark(part)
      && part.includes(['First printed page.', 'Second printed page.', 'Third printed page.'][i])),
    JSON.stringify({ pages: pdfPages.length, texts: pdfPages.map((part) => part.replace(/\s+/g, ' ').trim().slice(0, 160)) }));

  check('the page had no runtime errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log(ok + '/' + total + ' new plugin checks pass');
  if (ok !== total) process.exitCode = 1;
} finally {
  await browser.close().catch(() => {});
  try { fs.unlinkSync(pageFile); } catch (e) { /* already removed */ }
}
