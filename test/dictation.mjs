// Focused check for the dictation plugin: the panel, the speech recognition lifecycle with a stub
// engine, plain-text insertion, cleanup and saved HTML. Runs in Chromium against its own server.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || !detail ? '' : '  ' + String(detail).slice(0, 500)));
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml'
};

const PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Dictation test</title>'
  + '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>'
  + '<div id="host"></div>'
  + '<script src="/vendor/aurorabox.min.js"></script>'
  + '<script src="/dist/auroradocs.js"></script>'
  + '<script src="/plugins/dictation/aurora-dictation.js"></script>'
  + '<script>window.ready = AuroraDocs.create("#host", { id: "dictation-test", iconPath: "/icons/",'
  + ' langPath: "/lang/", plugins: ["dictation"], initialContent: "<p>Start here</p>",'
  + ' title: "Dictation test" }).then(function (ed) { window.ed = ed; return true; });</script>'
  + '</body></html>';

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
  catch { res.writeHead(400); res.end('bad request'); return; }
  if (pathname === '/__dictation.html') {
    res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
    res.end(PAGE);
    return;
  }
  const file = path.join(ROOT, pathname);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(fs.readFileSync(file));
});

let browser = null;
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + '/__dictation.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  // 1. Without an engine the plugin reports unsupported and start() refuses. Headless Chrome
  // can expose a native constructor, so clear both names for this case.
  const unsupported = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('dictation');
    window.SpeechRecognition = undefined;
    window.webkitSpeechRecognition = undefined;
    const before = api.supported();
    const started = api.start();
    return { before, started, state: api.state(), hasCommand: ed.hasCommand('dictate') };
  });
  check('dictation registers an API and command', unsupported.hasCommand, JSON.stringify(unsupported));
  check('start() refuses when the browser has no speech engine',
    unsupported.before === false && unsupported.started === false && unsupported.state === 'idle',
    JSON.stringify(unsupported));

  // 2. Open the panel: region with Start, Stop, Insert, status and a hidden preview.
  const panel = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('dictation');
    const opened = api.open();
    const el = ed.root.querySelector('.ad-dictation-panel');
    return {
      opened,
      inRoot: !!el,
      inEditable: !!ed.editable.querySelector('.ad-dictation-panel'),
      role: el && el.getAttribute('role'),
      label: el && el.getAttribute('aria-label'),
      buttons: el ? [...el.querySelectorAll('button')].map((b) => b.textContent.trim()) : [],
      status: el && el.querySelector('.ad-dictation-status') && el.querySelector('.ad-dictation-status').textContent.trim(),
      previewHidden: el && el.querySelector('.ad-dictation-preview').hidden,
      startDisabled: el && el.querySelector('.ad-dictation-start').disabled,
      stopDisabled: el && el.querySelector('.ad-dictation-stop').disabled,
      insertDisabled: el && el.querySelector('.ad-dictation-insert').disabled
    };
  });
  check('the panel is editor chrome, not editable content',
    panel.opened === true && panel.inRoot && !panel.inEditable && panel.role === 'region'
      && /dictation/i.test(panel.label || ''),
    JSON.stringify(panel));
  check('the panel starts idle with Start, Stop, Insert and Close controls and a hidden preview',
    panel.buttons.join('|') === 'Start|Stop|Insert text|Close' && /no speech recognition/i.test(panel.status || '')
      && panel.previewHidden === true && panel.startDisabled === true && panel.stopDisabled === true
      && panel.insertDisabled === true,
    JSON.stringify(panel));

  // The control panel is editor chrome and follows the editor theme instead of staying white.
  const panelTheme = await p.evaluate(async () => {
    const ed = window.ed;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const read = () => {
      const el = ed.root.querySelector('.ad-dictation-panel');
      const root = getComputedStyle(ed.root);
      const box = getComputedStyle(el);
      const status = getComputedStyle(el.querySelector('.ad-dictation-status'));
      const preview = getComputedStyle(el.querySelector('.ad-dictation-preview'));
      return {
        bg: box.backgroundColor, rootBg: root.backgroundColor,
        fg: box.color, rootFg: root.color,
        border: box.borderTopColor, rootBorder: root.borderTopColor,
        status: status.color, preview: preview.color,
        usesVar: /var\(--aurora-bg/.test(el.getAttribute('style') || '')
      };
    };
    ed.setTheme('dark');
    await wait(50);
    const dark = read();
    ed.setTheme('light');
    await wait(50);
    const light = read();
    return { dark, light };
  });
  check('the dictation panel follows the dark and light editor themes',
    panelTheme.dark.usesVar && panelTheme.dark.bg === panelTheme.dark.rootBg
      && panelTheme.dark.bg !== 'rgb(255, 255, 255)'
      && panelTheme.dark.fg === panelTheme.dark.rootFg
      && panelTheme.dark.border === panelTheme.dark.rootBorder
      && panelTheme.dark.status !== panelTheme.light.status
      && panelTheme.light.bg === panelTheme.light.rootBg
      && panelTheme.light.bg === 'rgb(255, 255, 255)'
      && panelTheme.light.fg === panelTheme.light.rootFg,
    JSON.stringify(panelTheme));

  // 3. Install a stub speech engine and drive Start, interim and final results.
  const listening = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('dictation');
    const instances = [];
    window.SpeechRecognition = function () {
      this.lang = ''; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1;
      this.started = false; this.stopped = false; this.aborted = false;
      instances.push(this);
    };
    window.SpeechRecognition.prototype.start = function () { this.started = true; };
    window.SpeechRecognition.prototype.stop = function () {
      this.stopped = true;
      if (typeof this.onend === 'function') this.onend({});
    };
    window.SpeechRecognition.prototype.abort = function () { this.aborted = true; };
    window.__dictationInstances = instances;
    api.close();
    api.open();
    const el = ed.root.querySelector('.ad-dictation-panel');
    const supported = api.supported();
    el.querySelector('.ad-dictation-start').click();
    const rec = instances[0];
    const state1 = api.state();
    const startDisabled = el.querySelector('.ad-dictation-start').disabled;
    const stopDisabled = el.querySelector('.ad-dictation-stop').disabled;

    const result = (text, final) => { const r = [{ transcript: text }]; r.isFinal = final; return r; };
    rec.onresult({ resultIndex: 0, results: [result('Hello', false)] });
    const interimPreview = el.querySelector('.ad-dictation-preview').textContent.trim();
    const interimTranscript = api.transcript();
    const insertDuringInterim = el.querySelector('.ad-dictation-insert').disabled;
    rec.onresult({ resultIndex: 0, results: [result('Hello world', true), result('and', false)] });
    rec.onresult({ resultIndex: 1, results: [result('Hello world', true), result('second sentence', true)] });
    return {
      supported, started: rec && rec.started, lang: rec && rec.lang, continuous: rec && rec.continuous,
      interimResults: rec && rec.interimResults, maxAlternatives: rec && rec.maxAlternatives,
      state1, startDisabled, stopDisabled, interimPreview, interimTranscript, insertDuringInterim,
      state2: api.state(), transcript: api.transcript(),
      preview: el.querySelector('.ad-dictation-preview').textContent.trim(),
      previewHidden: el.querySelector('.ad-dictation-preview').hidden,
      insertDisabled: el.querySelector('.ad-dictation-insert').disabled,
      status: el.querySelector('.ad-dictation-status').textContent.trim(),
      saved: ed.getHTML()
    };
  });
  check('Start opens listening with the editor language and continuous interim results',
    listening.supported && listening.started && listening.lang === 'en-US' && listening.continuous === true
      && listening.interimResults === true && listening.maxAlternatives === 1 && listening.state1 === 'listening'
      && listening.startDisabled === true && listening.stopDisabled === false,
    JSON.stringify(listening));
  check('interim words preview live but stay out of transcript()',
    listening.interimPreview === 'Hello' && listening.interimTranscript === ''
      && listening.insertDuringInterim === true,
    JSON.stringify(listening));
  check('final results collect in order and enable Insert',
    listening.state2 === 'listening' && listening.transcript === 'Hello world second sentence'
      && listening.preview === 'Hello world second sentence' && listening.previewHidden === false
      && listening.insertDisabled === false && listening.status === 'Listening…',
    JSON.stringify(listening));
  check('dictated words and panel are not saved until Insert',
    !/Hello world/.test(listening.saved) && !/ad-dictation/.test(listening.saved), listening.saved);

  // 4. Stop via the button, then Insert via the button at the caret as plain text.
  const inserted = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('dictation');
    const el = ed.root.querySelector('.ad-dictation-panel');
    const rec = window.__dictationInstances[0];
    const pendingResult = [{ transcript: 'pending words' }];
    pendingResult.isFinal = false;
    rec.onresult({ resultIndex: 0, results: [pendingResult] });
    const pendingPreview = el.querySelector('.ad-dictation-preview').textContent.trim();
    el.querySelector('.ad-dictation-stop').click();
    const stopped = rec.stopped;
    const state = api.state();
    const status = el.querySelector('.ad-dictation-status').textContent.trim();
    const kept = api.transcript();

    ed.setHTML('<p>Start </p>');
    const para = ed.editable.querySelector('p');
    const range = document.createRange();
    range.selectNodeContents(para);
    range.collapse(false);
    ed._setSelectionRange(range);
    ed._savedRange = range.cloneRange();
    el.querySelector('.ad-dictation-insert').click();
    const html = ed.getHTML();
    const textAfter = ed.editable.textContent.trim();
    return {
      stopped, state, status, kept, pendingPreview, html, textAfter,
      transcriptAfter: api.transcript(),
      previewHidden: el.querySelector('.ad-dictation-preview').hidden,
      insertDisabled: el.querySelector('.ad-dictation-insert').disabled,
      savedHasPanel: /ad-dictation/.test(html)
    };
  });
  check('Stop ends listening and keeps final and pending words',
    inserted.stopped === true && inserted.state === 'idle' && inserted.status === 'Ready'
      && inserted.pendingPreview === 'Hello world second sentence pending words'
      && inserted.kept === 'Hello world second sentence pending words',
    JSON.stringify(inserted));
  check('Insert adds final and pending words at the caret as plain text',
    /Start Hello world second sentence pending words/.test(inserted.textAfter)
      && /Start Hello world second sentence pending words/.test(inserted.html) && !inserted.savedHasPanel,
    JSON.stringify(inserted));
  check('Insert clears the transcript and disables the panel Insert button',
    inserted.transcriptAfter === '' && inserted.previewHidden === true && inserted.insertDisabled === true,
    JSON.stringify(inserted));

  // 5. Plain text stays text, explicit insert works, and empty insert is refused.
  const plain = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('dictation');
    const before = ed.getHTML();
    const empty = api.insert();
    const unchanged = ed.getHTML() === before;
    ed.setHTML('<p>Use </p>');
    const para = ed.editable.querySelector('p');
    const range = document.createRange();
    range.selectNodeContents(para);
    range.collapse(false);
    ed._setSelectionRange(range);
    ed._savedRange = range.cloneRange();
    const ok = api.insert('<b>safe</b>');
    return {
      empty, unchanged, ok,
      bold: !!ed.editable.querySelector('b'),
      html: ed.getHTML(),
      text: ed.editable.textContent.trim()
    };
  });
  check('empty insert is refused without changing the document',
    plain.empty === false && plain.unchanged === true, JSON.stringify(plain));
  check('inserted text is escaped, never parsed as HTML',
    plain.ok === true && plain.text === 'Use <b>safe</b>' && !plain.bold
      && /Use &lt;b&gt;safe&lt;\/b&gt;/.test(plain.html),
    JSON.stringify(plain));

  // 5b. Result shapes: item(0) fallback, missing or negative resultIndex, final vs interim, and
  // undo/redo of one dictated insert as a single history step.
  const shaped = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('dictation');
    const el = ed.root.querySelector('.ad-dictation-panel');
    api.clearTranscript();
    ed.setHTML('<p>Shape </p>');
    const para = ed.editable.querySelector('p');
    const placeCaret = () => {
      const range = document.createRange();
      range.selectNodeContents(para);
      range.collapse(false);
      ed._setSelectionRange(range);
      ed._savedRange = range.cloneRange();
    };
    placeCaret();
    const started = api.start();
    const rec = window.__dictationInstances[window.__dictationInstances.length - 1];
    const result = (text, final) => { const r = [{ transcript: text }]; r.isFinal = final; return r; };
    const itemOnly = {
      length: 1, isFinal: true,
      item: function (i) { return i === 0 ? { transcript: 'item final' } : null; }
    };
    rec.onresult({ resultIndex: 0, results: [itemOnly] });
    const afterItem = {
      transcript: api.transcript(),
      preview: el.querySelector('.ad-dictation-preview').textContent.trim(),
      insertDisabled: el.querySelector('.ad-dictation-insert').disabled
    };
    api.clearTranscript();
    rec.onresult({ results: [result('missing index interim', false)] });
    const afterMissing = {
      transcript: api.transcript(),
      preview: el.querySelector('.ad-dictation-preview').textContent.trim(),
      insertDisabled: el.querySelector('.ad-dictation-insert').disabled
    };
    rec.onresult({ resultIndex: -2, results: [result('negative final', true), result('negative interim', false)] });
    const beforeStop = {
      transcript: api.transcript(),
      preview: el.querySelector('.ad-dictation-preview').textContent.trim(),
      state: api.state()
    };
    api.stop();
    const afterStop = {
      transcript: api.transcript(),
      preview: el.querySelector('.ad-dictation-preview').textContent.trim(),
      state: api.state()
    };
    const baseline = ed.getHTML();
    placeCaret();
    const insertedOk = api.insert();
    const afterInsertHtml = ed.getHTML();
    const afterInsertText = ed.editable.textContent.trim();
    ed.undo();
    const afterUndoHtml = ed.getHTML();
    const afterUndoText = ed.editable.textContent.trim();
    ed.redo();
    const afterRedoHtml = ed.getHTML();
    const afterRedoText = ed.editable.textContent.trim();
    return {
      started, afterItem, afterMissing, beforeStop, afterStop, insertedOk,
      baseline, afterInsertHtml, afterInsertText,
      afterUndoHtml, afterUndoText, afterRedoHtml, afterRedoText
    };
  });
  check('result.item(0) is read when a result has no numeric [0] entry',
    shaped.started && shaped.afterItem.transcript === 'item final'
      && shaped.afterItem.preview === 'item final' && shaped.afterItem.insertDisabled === false,
    JSON.stringify(shaped));
  check('missing and negative resultIndex values read from index 0',
    shaped.afterMissing.transcript === '' && shaped.afterMissing.preview === 'missing index interim'
      && shaped.afterMissing.insertDisabled === true
      && shaped.beforeStop.transcript === 'negative final'
      && shaped.beforeStop.preview === 'negative final negative interim'
      && shaped.beforeStop.state === 'listening',
    JSON.stringify(shaped));
  check('final results enter the transcript while interim words wait in the preview until Stop',
    shaped.afterStop.transcript === 'negative final negative interim'
      && shaped.afterStop.preview === 'negative final negative interim'
      && shaped.afterStop.state === 'idle',
    JSON.stringify(shaped));
  check('one undo removes the dictated insert as one step and redo restores it',
    shaped.insertedOk && shaped.afterUndoHtml === shaped.baseline && shaped.afterUndoText === 'Shape'
      && !/negative final/.test(shaped.afterUndoText)
      && shaped.afterRedoHtml === shaped.afterInsertHtml
      && /Shape negative final negative interim/.test(shaped.afterRedoText),
    JSON.stringify(shaped));

  // 6. German editor mapping, engine error handling, and a fresh start after an error. Plugin
  // strings are fixed when the editor starts, so a second German editor sees the German table.
  const life = await p.evaluate(async () => {
    const first = window.ed;
    const host = document.createElement('div');
    host.id = 'dictation-de-host';
    document.body.appendChild(host);
    const de = await AuroraDocs.create(host, {
      id: 'dictation-de', iconPath: '/icons/', langPath: '/lang/', lang: 'de',
      plugins: ['dictation'], initialContent: '<p>Hallo</p>', title: 'Diktat'
    });
    await de.ready();
    const api = de.getPlugin('dictation');
    const notices = [];
    const notify = de.notify.bind(de);
    de.notify = function (message, kind) { notices.push({ message: String(message), kind: kind }); return notify(message, kind); };
    api.open();
    const el = de.root.querySelector('.ad-dictation-panel');
    el.querySelector('.ad-dictation-start').click();
    const rec2 = window.__dictationInstances[window.__dictationInstances.length - 1];
    const deLang = rec2.lang;
    rec2.onerror({ error: 'not-allowed' });
    const afterErrorState = api.state();
    const afterErrorStatus = el.querySelector('.ad-dictation-status').textContent.trim();
    const deniedNotice = notices.some((n) => n.kind === 'error' && /Mikrofon/.test(n.message) && /verweigert/.test(n.message));
    el.querySelector('.ad-dictation-start').click();
    const rec3 = window.__dictationInstances[window.__dictationInstances.length - 1];
    const restarted = api.state() === 'listening' && !!rec3 && rec3.started;
    rec3.onend({});
    const endedState = api.state();
    api.close();
    de.destroy();
    host.remove();
    first.getPlugin('dictation').clearTranscript();
    return { deLang, afterErrorState, afterErrorStatus, deniedNotice, restarted, endedState };
  });
  check('German editors ask the engine for de-DE and report denied permission in German',
    life.deLang === 'de-DE' && life.afterErrorState === 'idle'
      && /Mikrofon/.test(life.afterErrorStatus) && life.deniedNotice,
    JSON.stringify(life));
  check('after an error or engine end, another Start can listen again',
    life.restarted === true && life.endedState === 'idle', JSON.stringify(life));

  const engineEnd = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('dictation');
    api.clearTranscript();
    api.start();
    const rec = window.__dictationInstances[window.__dictationInstances.length - 1];
    const pending = [{ transcript: 'words before end' }];
    pending.isFinal = false;
    rec.onresult({ resultIndex: 0, results: [pending] });
    rec.onend({});
    return {
      state: api.state(),
      kept: api.transcript(),
      previewHidden: ed.root.querySelector('.ad-dictation-preview').hidden
    };
  });
  check('the engine ending keeps pending interim words in the transcript',
    engineEnd.state === 'idle' && engineEnd.kept === 'words before end'
      && engineEnd.previewHidden === false,
    JSON.stringify(engineEnd));

  // 7. Closing removes the panel and stops listening; destroy removes the rest.
  const cleanup = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('dictation');
    const el = ed.root.querySelector('.ad-dictation-panel');
    el.querySelector('.ad-dictation-start').click();
    const rec = window.__dictationInstances[window.__dictationInstances.length - 1];
    const closed = api.close();
    const removed = !ed.root.querySelector('.ad-dictation-panel');
    const stopped = rec.stopped === true && api.state() === 'idle';
    const reopened = api.open();
    const again = !!ed.root.querySelector('.ad-dictation-panel');
    const closeButton = el.querySelector('.ad-dictation-close');
    if (closeButton) closeButton.click();
    const closedByButton = !ed.root.querySelector('.ad-dictation-panel');
    api.open();
    return { closed, removed, stopped, reopened, again, closedByButton };
  });
  check('close() and the Close button stop listening and remove the panel; open() can show it again',
    cleanup.closed === false && cleanup.removed && cleanup.stopped && cleanup.reopened
      && cleanup.again && cleanup.closedByButton,
    JSON.stringify(cleanup));
  await p.evaluate(() => window.ed.destroy());
  await p.waitForTimeout(100);
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

console.log('\n' + ok + '/' + total + ' dictation checks pass');
process.exit(ok === total ? 0 : 1);
