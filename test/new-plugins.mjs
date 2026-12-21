// Focused checks for the seven plugin additions: watermark, QR code, timeline, reading time,
// text to speech, sign-off block and table of authorities. Each API is driven in a real browser
// against the built core and the plugin source, including saved-HTML round trips.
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
    + (detail && !pass ? '  ' + String(detail).slice(0, 600) : ''));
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
      parent,
      saved, clean, second, count, state, cleared, after, finalState: api.get(),
      plainSafe: true
    };
  });
  check('the watermark starts empty and adds one non-editable mark',
    watermark.initial === null && watermark.first && watermark.first.text === 'DRAFT'
      && watermark.text === 'DRAFT' && watermark.editable === 'false' && watermark.hidden === 'true'
      && watermark.parent,
    JSON.stringify(watermark));
  check('the watermark keeps its size, angle and class through saving',
    /font-size:\s*88px/.test(watermark.spanStyle || '')
      && /rotate\(-40deg\)/.test(watermark.spanStyle || '')
      && /class="ad-watermark"/.test(watermark.clean)
      && /class="ad-watermark-text"/.test(watermark.clean)
      && /rotate\(-40deg\)/.test(watermark.clean),
    JSON.stringify({ span: watermark.spanStyle, clean: watermark.clean }));
  check('setting a second watermark replaces the first and clearing removes it',
    watermark.second && watermark.second.text === 'CONFIDENTIAL' && watermark.count === 1
      && watermark.state && watermark.state.text === 'CONFIDENTIAL'
      && watermark.cleared === null && watermark.after === 0 && watermark.finalState === null,
    JSON.stringify(watermark));

  const watermarkEdges = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('watermark');
    ed.setHTML('<p>History page.</p>');
    api.set('ONE');
    api.set('TWO');
    ed.undo();
    const undone = api.get() && api.get().text;
    ed.undo();
    const undoneTwice = api.get();
    ed.redo();
    const redone = api.get() && api.get().text;
    api.clear();
    ed.undo();
    const clearUndone = api.get() && api.get().text;
    ed.setHTML('<p>Duplicate marks.</p><div class="ad-watermark"><span class="ad-watermark-text">A</span></div>'
      + '<div class="ad-watermark"><span class="ad-watermark-text">B</span></div>');
    api.set('CLEAN');
    const afterDuplicates = ed.editable.querySelectorAll('.ad-watermark').length;
    api.clear();
    return {
      undone, undoneTwice, redone, clearUndone, afterDuplicates,
      finalClear: api.get(), finalCount: ed.editable.querySelectorAll('.ad-watermark').length
    };
  });
  check('watermark replace and clear are undoable and duplicates collapse to one mark',
    watermarkEdges.undone === 'ONE' && watermarkEdges.undoneTwice === null
      && watermarkEdges.redone === 'ONE' && watermarkEdges.clearUndone === 'ONE'
      && watermarkEdges.afterDuplicates === 1 && watermarkEdges.finalClear === null
      && watermarkEdges.finalCount === 0,
    JSON.stringify(watermarkEdges));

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
    let empty = null;
    try { empty = api.matrix(''); } catch (e) { empty = 'threw'; }
    return {
      size: grid.length, square: grid.every((row) => row.length === grid.length),
      corner: grid[0][0] && grid[0][6] && grid[6][0],
      deterministic: JSON.stringify(grid) === JSON.stringify(same),
      svgHead: svg.slice(0, 40), urlHead: url.slice(0, 26),
      figure: !!figure, figureClass: figure && figure.className,
      img: !!img, alt: img && img.alt, width: img && img.getAttribute('width'),
      source: img && img.src.slice(0, 26), decodedSvg: decoded.slice(0, 20),
      caption: ed.editable.querySelector('.ad-qr figcaption') && ed.editable.querySelector('.ad-qr figcaption').textContent,
      savedHas: /class="ad-qr"/.test(saved), cleanHas: /class="ad-qr"/.test(clean),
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
      && qr.img && qr.alt === 'QR code for https://example.com/page' && qr.width === '180'
      && qr.source === 'data:image/svg+xml;base64,' && qr.decodedSvg.startsWith('<svg')
      && qr.caption === 'Open the page' && qr.savedHas && qr.cleanHas && qr.cleanSrc && qr.cleanBody,
    JSON.stringify(qr));
  check('QR rejects empty text and text over the byte limit',
    qr.tooLong === null && qr.thrown && qr.empty === 'threw' && qr.max === 367
      && qr.maxSize === 65 && qr.utf8Over && qr.utf8Size === 65,
    JSON.stringify({ tooLong: qr.tooLong, thrown: qr.thrown, empty: qr.empty, max: qr.max,
      maxSize: qr.maxSize, utf8Over: qr.utf8Over, utf8Size: qr.utf8Size }));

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
      heading: live && live.querySelector('.ad-timeline-title') && live.querySelector('.ad-timeline-title').textContent,
      items: live ? live.querySelectorAll('.ad-timeline-item').length : 0,
      date: date && date.textContent, title: title && title.textContent,
      dateStyle: date && date.getAttribute('style'),
      body: live && live.querySelectorAll('.ad-timeline-item')[0].textContent,
      savedHas: /class="ad-timeline"/.test(saved), cleanHas: /class="ad-timeline"/.test(clean),
      cleanStyle: /border: 1px solid/.test(clean) && /background-color/.test(clean),
      capped: capped && capped.querySelectorAll('.ad-timeline-item').length,
      liveSecond: max && max.querySelectorAll('.ad-timeline-item').length,
      empty: api.insert([])
    };
  });
  check('timeline parses event lines and inserts a headed list',
    timeline.parsed.length === 3 && timeline.parsed[0].date === '2024'
      && timeline.parsed[0].title === 'Launch' && timeline.parsed[0].body === 'First release'
      && timeline.parsed[1].body === '' && timeline.box && timeline.live
      && timeline.heading === 'Roadmap' && timeline.items === 3
      && timeline.date === '2024' && timeline.title === 'Launch'
      && /font-weight:\s*700/.test(timeline.dateStyle || ''),
    JSON.stringify(timeline));
  check('timeline styles and classes survive saving and events are capped at 50',
    timeline.savedHas && timeline.cleanHas && timeline.cleanStyle
      && timeline.capped === 50 && timeline.liveSecond === 50 && timeline.empty === null,
    JSON.stringify(timeline));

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
    const docSaid = api.speak();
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
      label: selectLabel && selectLabel.textContent, closeBtn: !!closeBtn, closed, removed, voices, calls, deLang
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
      && tts.closeBtn && tts.closed === false && tts.removed,
    JSON.stringify(tts));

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
      line: !!(live && live.querySelector('.ad-signoff-line')),
      name: live && live.querySelector('.ad-signoff-name') && live.querySelector('.ad-signoff-name').textContent,
      role: live && live.querySelector('.ad-signoff-role') && live.querySelector('.ad-signoff-role').textContent,
      date: live && live.querySelector('.ad-signoff-date') && live.querySelector('.ad-signoff-date').textContent,
      note: live && live.querySelector('.ad-signoff-note') && live.querySelector('.ad-signoff-note').textContent,
      savedHas: /class="ad-signoff"/.test(saved), cleanHas: /class="ad-signoff"/.test(clean),
      cleanLine: /class="ad-signoff-line"/.test(clean) && /border: 1px solid/.test(clean),
      escaped: !/&lt;script&gt;/.test(clean) && /&lt;b&gt;/.test((() => {
        ed.setHTML('<p>x</p>');
        api.insert({ name: '<b>Bold</b>' });
        return AuroraDocs.sanitize(ed.getHTML());
      })())
    };
  });
  check('sign-off requires a name and inserts the full block',
    signOff.missing === null && signOff.box && signOff.live && signOff.line
      && signOff.name === 'Ada Lovelace' && signOff.role === 'Lead engineer'
      && signOff.date === '21 December 2026' && signOff.note === 'Signed for the release.',
    JSON.stringify(signOff));
  check('sign-off styles survive saving and user text stays text',
    signOff.savedHas && signOff.cleanHas && signOff.cleanLine && signOff.escaped,
    JSON.stringify(signOff));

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

  // Dialogs open for the five dialog plugins and have labelled controls.
  const dialogs = await p.evaluate(async () => {
    const ed = window.ed;
    const names = [['watermark', 'watermark'], ['qr-code', 'qrCode'], ['timeline', 'timeline'], ['sign-off', 'signOff'],
      ['table-of-authorities', 'tableOfAuthorities']];
    const out = {};
    for (const [type, cmd] of names) {
      ed.openModal(type, { title: type });
      await new Promise((resolve) => setTimeout(resolve, 30));
      const dlg = document.querySelector('.aurora-dialog-box');
      out[type] = {
        open: !!dlg,
        controls: dlg ? dlg.querySelectorAll('input, textarea, select').length : 0,
        labelled: dlg ? Array.from(dlg.querySelectorAll('input, textarea, select')).every((c) =>
          c.getAttribute('aria-label') || (c.id && dlg.querySelector('label[for="' + c.id + '"]'))) : false,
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

  check('the page had no runtime errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log(ok + '/' + total + ' new plugin checks pass');
  if (ok !== total) process.exitCode = 1;
} finally {
  await browser.close().catch(() => {});
  try { fs.unlinkSync(pageFile); } catch (e) { /* already removed */ }
}
