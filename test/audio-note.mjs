// Focused browser checks for the audio-note plugin: recording state, auto-stop at the size limit,
// dialog controls, saved markup, sanitizer round trip, invalid addresses, edit source replacement,
// microphone failure, clear/close/destroy cleanup.
// Self-contained: it serves the project itself, so plain `node test/audio-note.mjs` works.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name
    + (detail && !pass ? '  ' + String(detail).slice(0, 1800) : ''));
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml'
};

const PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Audio note</title>'
  + '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body><div id="host"></div>'
  + '<script src="/dist/auroradocs.js"></script>'
  + '<script src="/plugins/audio-note/aurora-audio-note.js"></script>'
  + '<script>window.ready = AuroraDocs.create("#host", {'
  + ' id: "audio-note-test", iconPath: "/icons/", langPath: "/lang/", plugins: ["audio-note"],'
  + ' initialContent: "<p>Start here.</p>" }).then(function (ed) { window.ed = ed; return true; });'
  + '</script></body></html>';

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
  catch (e) { res.writeHead(400, { 'content-type': 'text/plain' }); res.end('bad request'); return; }
  if (pathname === '/__audio-note.html') {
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
  browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox']
  });
  const p = await browser.newPage({ viewport: { width: 1100, height: 850 } });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + '/__audio-note.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const setup = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('audio-note');
    return {
      api: !!api,
      methods: api ? ['supported', 'start', 'stop', 'state', 'recorded', 'clear', 'open', 'close', 'edit', 'insert', 'documentSize']
        .filter((name) => typeof api[name] !== 'function') : [],
      command: ed.hasCommand('audioNote'),
      state: api.state(),
      recorded: api.recorded()
    };
  });
  check('the plugin exposes its API and toolbar command',
    setup.api && setup.methods.length === 0 && setup.command, JSON.stringify(setup));
  check('the plugin starts idle without a recording',
    setup.state === 'idle' && setup.recorded === null, JSON.stringify(setup));

  // Unsupported browser: no MediaRecorder and no getUserMedia.
  const unsupported = await p.evaluate(async () => {
    const api = window.ed.getPlugin('audio-note');
    const origMR = window.MediaRecorder;
    const origMD = navigator.mediaDevices;
    let result = {};
    try {
      try { Object.defineProperty(window, 'MediaRecorder', { value: undefined, configurable: true, writable: true }); }
      catch (e) { window.MediaRecorder = undefined; }
      try { Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true }); }
      catch (e) { /* navigator is read-only */ }
      result.supported = api.supported();
      result.started = await api.start();
      result.state = api.state();
      result.recorded = api.recorded();
    } finally {
      try { Object.defineProperty(window, 'MediaRecorder', { value: origMR, configurable: true, writable: true }); }
      catch (e) { window.MediaRecorder = origMR; }
      try { Object.defineProperty(navigator, 'mediaDevices', { value: origMD, configurable: true }); }
      catch (e) { /* keep the original object on the prototype */ }
      api.clear();
    }
    result.afterClear = api.state();
    return result;
  });
  check('supported() is false and start() refuses without a recorder',
    unsupported.supported === false && unsupported.started === false && unsupported.state === 'error'
      && unsupported.recorded === null && unsupported.afterClear === 'idle',
    JSON.stringify(unsupported));

  // Install a deterministic fake microphone and MediaRecorder.
  const fake = await p.evaluate(() => {
    window.__tracksStopped = 0;
    window.__denyMic = false;
    window.__nextChunk = null;
    window.__lastRecorder = null;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: function () {
          if (window.__denyMic) return Promise.reject(new Error('permission denied'));
          const track = { stopped: false, stop: function () { this.stopped = true; window.__tracksStopped++; } };
          return Promise.resolve({ getTracks: function () { return [track]; }, __track: track });
        }
      }
    });
    function FakeRecorder(stream) {
      this.stream = stream;
      this.mimeType = 'audio/webm';
      this.state = 'inactive';
      this.ondataavailable = null;
      this.onstop = null;
      this.onerror = null;
      window.__lastRecorder = this;
    }
    FakeRecorder.prototype.start = function () { this.state = 'recording'; };
    FakeRecorder.prototype.stop = function () {
      if (this.state === 'inactive') return;
      this.state = 'inactive';
      const self = this;
      setTimeout(function () {
        if (self.ondataavailable) {
          const data = window.__nextChunk || new Blob(['fake-audio-note'], { type: 'audio/webm' });
          self.ondataavailable({ data: data });
        }
        if (self.onstop) self.onstop();
      }, 0);
    };
    window.MediaRecorder = FakeRecorder;
    return { supported: window.ed.getPlugin('audio-note').supported() };
  });
  check('supported() is true with a microphone and MediaRecorder',
    fake.supported === true, JSON.stringify(fake));

  // The modal and a full record -> stop -> ready -> insert flow.
  const flow = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('audio-note');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const findBtn = (dlg, text) => Array.from(dlg.querySelectorAll('button'))
      .find((b) => b.textContent.trim() === text);
    api.open();
    await wait(40);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog opened' };
    const record = findBtn(dlg, 'Record');
    const insert = findBtn(dlg, 'Insert audio note');
    const clear = findBtn(dlg, 'Clear');
    const status = () => {
      const el = dlg.querySelector('[role="status"]');
      return el ? el.textContent.trim() : '';
    };
    const initial = {
      record: !!record,
      insert: !!insert,
      clear: !!clear,
      insertDisabled: !!(insert && insert.disabled),
      clearDisabled: !!(clear && clear.disabled),
      status: status(),
      fields: dlg.querySelectorAll('input[type="text"]').length,
      sourceLabel: (dlg.querySelectorAll('input[type="text"]')[1] || {}).getAttribute
        ? dlg.querySelectorAll('input[type="text"]')[1].getAttribute('aria-label') : '',
      fileCount: dlg.querySelectorAll('input[type="file"]').length,
      transcript: dlg.querySelectorAll('textarea').length
    };
    record.click();
    await wait(40);
    const recState = api.state();
    const recStatus = status();
    const recInsertDisabled = !!(insert && insert.disabled);
    const rec = window.__lastRecorder;
    if (rec && typeof rec.ondataavailable === 'function') {
      rec.ondataavailable({ data: new Blob(['x'.repeat(950000)], { type: 'audio/webm' }) });
    }
    const nearStatus = status();
    const stop = findBtn(dlg, 'Stop');
    const recButtonDisabled = !!(findBtn(dlg, 'Stop') && findBtn(dlg, 'Stop').disabled);
    if (stop) stop.click();
    await wait(250);
    const readyState = api.state();
    const data = api.recorded();
    const readyStatus = status();
    const insertEnabled = !!(insert && !insert.disabled);
    const preview = dlg.querySelector('audio.ad-audio-preview');
    const previewSrc = preview ? preview.getAttribute('src') : '';
    const caption = dlg.querySelector('input[type="text"]');
    const transcript = dlg.querySelector('textarea');
    if (caption) caption.value = 'Team update';
    if (transcript) transcript.value = 'Line one\nLine two';
    insert.click();
    await wait(120);
    const figure = ed.editable.querySelector('figure.ad-audio-note');
    const audio = figure ? figure.querySelector('audio') : null;
    const saved = ed.getHTML();
    return {
      initial: initial,
      recState: recState,
      recStatus: recStatus,
      nearStatus: nearStatus,
      recInsertDisabled: recInsertDisabled,
      stopFound: !!stop,
      recButtonDisabled: recButtonDisabled,
      readyState: readyState,
      hasData: typeof data === 'string' && data.indexOf('data:audio/webm;base64,') === 0,
      readyStatus: readyStatus,
      insertEnabled: insertEnabled,
      previewSrc: previewSrc,
      figureCount: ed.editable.querySelectorAll('figure.ad-audio-note').length,
      tag: figure ? figure.tagName : '',
      src: audio ? audio.getAttribute('src') : '',
      controls: !!(audio && audio.hasAttribute('controls')),
      caption: figure && figure.querySelector('figcaption') ? figure.querySelector('figcaption').textContent : null,
      transcript: figure && figure.querySelector('.ad-audio-transcript')
        ? figure.querySelector('.ad-audio-transcript').textContent : null,
      dialogAfter: !!document.querySelector('dialog[open]'),
      afterCloseState: api.state(),
      afterCloseRecorded: api.recorded(),
      tracksStopped: window.__tracksStopped,
      recorderState: window.__lastRecorder ? window.__lastRecorder.state : '',
      saved: saved
    };
  });

  check('the dialog starts with fields, audio source, file upload and Insert disabled',
    flow.initial && flow.initial.record && flow.initial.insert && flow.initial.clear
      && flow.initial.insertDisabled && flow.initial.clearDisabled
      && /Ready to record/.test(flow.initial.status || '')
      && flow.initial.fields === 2 && flow.initial.sourceLabel === 'Audio address (optional)'
      && flow.initial.fileCount === 1 && flow.initial.transcript === 1,
    JSON.stringify(flow.initial || flow));
  check('clicking Record starts capture and changes the button to Stop',
    flow.recState === 'recording' && /Recording/.test(flow.recStatus || '')
      && /Recording\.\.\. \d+:\d{2}/.test(flow.recStatus || '')
      && flow.recInsertDisabled && flow.stopFound && flow.recButtonDisabled === false,
    JSON.stringify(flow));
  check('the recording status warns when the capture is near the size limit',
    /size limit/i.test(flow.nearStatus || ''), JSON.stringify({ near: flow.nearStatus }));
  check('Stop creates an audio data URL and enables Insert',
    flow.readyState === 'ready' && flow.hasData && /Recording ready/.test(flow.readyStatus || '')
      && flow.insertEnabled && flow.previewSrc === flow.src && !!flow.previewSrc,
    JSON.stringify(flow));
  check('Insert adds one figure with player, caption and transcript at the caret',
    flow.figureCount === 1 && flow.tag === 'FIGURE' && flow.controls
      && flow.src.indexOf('data:audio/webm;base64,') === 0
      && flow.caption === 'Team update' && flow.transcript === 'Line one\nLine two',
    JSON.stringify(flow));
  check('the modal closes after insert and releases the microphone and recording',
    flow.dialogAfter === false && flow.afterCloseState === 'idle' && flow.afterCloseRecorded === null
      && flow.tracksStopped >= 1 && flow.recorderState === 'inactive',
    JSON.stringify(flow));
  check('the saved HTML keeps the audio figure and sanitizer markup',
    /<figure class="ad-audio-note">/.test(flow.saved || '')
      && /<audio controls="" src="data:audio\/webm;base64,[^"]+"><\/audio>/.test(flow.saved || '')
      && /<figcaption>Team update<\/figcaption>/.test(flow.saved || '')
      && /<div class="ad-audio-transcript">Line one\nLine two<\/div>/.test(flow.saved || ''),
    flow.saved);

  const roundtrip = await p.evaluate((saved) => {
    const ed = window.ed;
    ed.setHTML(saved);
    const figure = ed.editable.querySelector('figure.ad-audio-note');
    const audio = figure ? figure.querySelector('audio') : null;
    return {
      figure: !!figure,
      audio: !!(audio && audio.hasAttribute('controls')),
      src: audio ? audio.getAttribute('src') : '',
      caption: figure && figure.querySelector('figcaption') ? figure.querySelector('figcaption').textContent : null,
      transcript: figure && figure.querySelector('.ad-audio-transcript')
        ? figure.querySelector('.ad-audio-transcript').textContent : null
    };
  }, flow.saved);
  check('setHTML restores the audio note with its player and text',
    roundtrip.figure && roundtrip.audio && roundtrip.src.indexOf('data:audio/webm;base64,') === 0
      && roundtrip.caption === 'Team update' && roundtrip.transcript === 'Line one\nLine two',
    JSON.stringify(roundtrip));

  // A chunk larger than the limit is cut to the remaining room and stops capture automatically.
  const autoStop = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('audio-note');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    ed.setHTML('<p>Auto stop</p>');
    api.clear();
    api.open();
    await wait(40);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog' };
    const findBtn = (text) => Array.from(dlg.querySelectorAll('button'))
      .find((b) => b.textContent.trim() === text);
    const record = findBtn('Record');
    const beforeTracks = window.__tracksStopped;
    record.click();
    await wait(40);
    const rec = window.__lastRecorder;
    const started = api.state();
    const huge = new Blob(['x'.repeat(1300000)], { type: 'audio/webm' });
    rec.ondataavailable({ data: huge });
    await wait(350);
    const data = api.recorded();
    const statusEl = dlg.querySelector('[role="status"]');
    const status = statusEl ? statusEl.textContent.trim() : '';
    const insert = findBtn('Insert audio note');
    const preview = dlg.querySelector('audio.ad-audio-preview');
    const base64 = data && data.indexOf(',') >= 0 ? data.slice(data.indexOf(',') + 1) : '';
    let decodedBytes = -1;
    try { decodedBytes = base64 ? atob(base64).length : 0; } catch (e) { decodedBytes = -1; }
    const result = {
      started: started,
      readyState: api.state(),
      hasData: typeof data === 'string' && data.indexOf('data:audio/webm;base64,') === 0,
      dataUrlLength: data ? data.length : 0,
      maxDataUrl: 1536 * 1024,
      limitBytes: Math.floor((1536 * 1024 - 128) * 3 / 4),
      decodedBytes: decodedBytes,
      status: status,
      insertEnabled: !!(insert && !insert.disabled),
      previewSrc: preview ? preview.getAttribute('src') : '',
      recorderInactive: !!(rec && rec.state === 'inactive'),
      tracksStopped: window.__tracksStopped > beforeTracks
    };
    api.close();
    await wait(30);
    result.afterClose = api.state();
    return result;
  });
  check('a recording that reaches the size limit stops automatically and stays ready to insert',
    autoStop.started === 'recording' && autoStop.readyState === 'ready' && autoStop.hasData
      && autoStop.dataUrlLength <= autoStop.maxDataUrl
      && autoStop.decodedBytes > 0 && autoStop.decodedBytes <= autoStop.limitBytes
      && /size limit was reached/i.test(autoStop.status || '')
      && /ready to insert/i.test(autoStop.status || '')
      && autoStop.insertEnabled && autoStop.previewSrc
      && autoStop.recorderInactive && autoStop.tracksStopped && autoStop.afterClose === 'idle',
    JSON.stringify(autoStop));

  // Direct API insert, invalid addresses, oversized data and empty optional text.
  const insertChecks = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('audio-note');
    ed.setHTML('<p>Insert here</p>');
    function caret() {
      const p = ed.editable.querySelector('p');
      const r = document.createRange();
      r.selectNodeContents(p);
      r.collapse(false);
      ed._setSelectionRange(r);
    }
    caret();
    const before = ed.editable.querySelectorAll('figure.ad-audio-note').length;
    const bad = [
      api.insert('javascript:alert(1)'),
      api.insert('data:text/html;base64,AAAA'),
      api.insert('//evil.example/clip.webm'),
      api.insert(''),
      api.insert(null),
      api.insert('data:audio/webm;base64,' + 'A'.repeat(1536 * 1024 + 10))
    ];
    const afterBad = ed.editable.querySelectorAll('figure.ad-audio-note').length;
    const valid = api.insert('data:audio/webm;base64,AAAA', { caption: '   ', transcript: '  \n  ' });
    const figure = ed.editable.querySelector('figure.ad-audio-note');
    return {
      before: before,
      rejected: bad.every((item) => item === null),
      afterBad: afterBad,
      valid: !!valid,
      audio: !!(figure && figure.querySelector('audio[controls]')),
      src: figure && figure.querySelector('audio') ? figure.querySelector('audio').getAttribute('src') : '',
      extras: figure ? figure.querySelectorAll('figcaption,.ad-audio-transcript').length : -1,
      saved: ed.getHTML()
    };
  });
  check('insert refuses unsafe, empty and oversized audio sources',
    insertChecks.before === 0 && insertChecks.rejected && insertChecks.afterBad === 0,
    JSON.stringify(insertChecks));
  check('insert keeps a valid data URL and leaves out empty caption and transcript',
    insertChecks.valid && insertChecks.audio
      && insertChecks.src === 'data:audio/webm;base64,AAAA' && insertChecks.extras === 0,
    JSON.stringify(insertChecks));
  check('the inserted figure keeps the audio source through saving',
    /<figure class="ad-audio-note"><audio controls="" src="data:audio\/webm;base64,AAAA"><\/audio><\/figure>/.test(insertChecks.saved || ''),
    insertChecks.saved);

  // URL insertion, editing in place and file upload.
  const urlDialog = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('audio-note');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    ed.setHTML('<p>URL note</p>');
    const para = ed.editable.querySelector('p');
    const range = document.createRange();
    range.selectNodeContents(para);
    range.collapse(false);
    ed._setSelectionRange(range);
    api.open();
    await wait(60);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog' };
    const inputs = [...dlg.querySelectorAll('input[type="text"]')];
    const caption = inputs[0];
    const source = inputs[1];
    const file = dlg.querySelector('input[type="file"]');
    const insert = dlg.querySelector('.aurora-primary');
    const initialDisabled = insert.disabled;
    source.value = 'https://example.org/note.mp3';
    source.dispatchEvent(new Event('input', { bubbles: true }));
    const enabled = !insert.disabled;
    const preview = dlg.querySelector('audio.ad-audio-preview');
    const previewSrc = preview ? preview.getAttribute('src') : '';
    caption.value = 'Linked note';
    insert.click();
    await wait(120);
    const fig = ed.editable.querySelector('figure.ad-audio-note');
    return {
      initialDisabled, enabled, previewSrc,
      sourceLabel: source.getAttribute('aria-label'),
      captionLabel: caption.getAttribute('aria-label'),
      hasFile: !!file,
      count: ed.editable.querySelectorAll('figure.ad-audio-note').length,
      src: fig && fig.querySelector('audio') ? fig.querySelector('audio').getAttribute('src') : '',
      caption: fig && fig.querySelector('figcaption') ? fig.querySelector('figcaption').textContent : '',
      dialogClosed: !document.querySelector('dialog[open]')
    };
  });
  check('the dialog accepts an audio address without recording and inserts a URL note',
    urlDialog.initialDisabled && urlDialog.enabled && urlDialog.previewSrc === 'https://example.org/note.mp3'
      && urlDialog.sourceLabel === 'Audio address (optional)'
      && urlDialog.captionLabel === 'Caption (optional)' && urlDialog.hasFile
      && urlDialog.count === 1 && urlDialog.src === 'https://example.org/note.mp3'
      && urlDialog.caption === 'Linked note' && urlDialog.dialogClosed,
    JSON.stringify(urlDialog));

  const edited = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('audio-note');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const fig = ed.editable.querySelector('figure.ad-audio-note');
    const opened = api.edit(fig);
    await wait(80);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { opened, error: 'no dialog' };
    const inputs = [...dlg.querySelectorAll('input[type="text"]')];
    const area = dlg.querySelector('textarea');
    const before = {
      caption: inputs[0] ? inputs[0].value : '',
      transcript: area ? area.value : '',
      inputs: inputs.length,
      files: dlg.querySelectorAll('input[type="file"]').length,
      source: inputs[1] ? inputs[1].value : '',
      sourceLabel: inputs[1] ? inputs[1].getAttribute('aria-label') : '',
      fileLabel: dlg.querySelector('input[type="file"]') ? dlg.querySelector('input[type="file"]').getAttribute('aria-label') : ''
    };
    inputs[0].value = 'Edited caption';
    area.value = 'Edited\ntranscript';
    dlg.querySelector('.aurora-primary').click();
    for (let i = 0; i < 40; i++) {
      await wait(50);
      const f = ed.editable.querySelector('figure.ad-audio-note');
      if (f && f.querySelector('figcaption') && f.querySelector('figcaption').textContent === 'Edited caption') break;
    }
    await wait(350);
    const live = ed.editable.querySelector('figure.ad-audio-note');
    const edited = {
      count: ed.editable.querySelectorAll('figure.ad-audio-note').length,
      dialogClosed: !document.querySelector('dialog[open]'),
      caption: live && live.querySelector('figcaption') ? live.querySelector('figcaption').textContent : '',
      transcript: live && live.querySelector('.ad-audio-transcript') ? live.querySelector('.ad-audio-transcript').textContent : '',
      src: live && live.querySelector('audio') ? live.querySelector('audio').getAttribute('src') : ''
    };
    ed.undo();
    const undone = ed.editable.querySelector('figure.ad-audio-note');
    const undoCaption = undone && undone.querySelector('figcaption') ? undone.querySelector('figcaption').textContent : '';
    ed.redo();
    return { opened, before, edited, undoCaption };
  });
  check('edit() prefills an existing audio note with its source field and file picker',
    edited.opened && edited.before.caption === 'Linked note' && edited.before.transcript === ''
      && edited.before.inputs === 2 && edited.before.files === 1
      && edited.before.source === 'https://example.org/note.mp3'
      && edited.before.sourceLabel === 'Audio address (optional)'
      && edited.before.fileLabel === 'Choose an audio file',
    JSON.stringify(edited));
  check('saving an edited audio note replaces it in one figure and keeps the source',
    edited.edited.count === 1 && edited.edited.dialogClosed
      && edited.edited.caption === 'Edited caption' && edited.edited.transcript === 'Edited\ntranscript'
      && edited.edited.src === 'https://example.org/note.mp3' && edited.undoCaption === 'Linked note',
    JSON.stringify(edited));

  const editReplace = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('audio-note');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const fig = ed.editable.querySelector('figure.ad-audio-note');
    const opened = api.edit(fig);
    await wait(80);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { opened, error: 'no dialog' };
    const inputs = [...dlg.querySelectorAll('input[type="text"]')];
    const source = inputs[1];
    const initialSource = source ? source.value : '';
    source.value = 'https://example.org/replaced.mp3';
    source.dispatchEvent(new Event('input', { bubbles: true }));
    const preview = dlg.querySelector('audio.ad-audio-preview');
    const previewSrc = preview ? preview.getAttribute('src') : '';
    dlg.querySelector('.aurora-primary').click();
    for (let i = 0; i < 40; i++) {
      await wait(50);
      const live = ed.editable.querySelector('figure.ad-audio-note audio');
      if (live && live.getAttribute('src') === 'https://example.org/replaced.mp3') break;
    }
    await wait(120);
    const live = ed.editable.querySelector('figure.ad-audio-note');
    const saved = {
      count: ed.editable.querySelectorAll('figure.ad-audio-note').length,
      dialogClosed: !document.querySelector('dialog[open]'),
      src: live && live.querySelector('audio') ? live.querySelector('audio').getAttribute('src') : '',
      caption: live && live.querySelector('figcaption') ? live.querySelector('figcaption').textContent : ''
    };
    ed.undo();
    const undone = ed.editable.querySelector('figure.ad-audio-note audio');
    const undoReplaceSrc = undone ? undone.getAttribute('src') : '';
    ed.redo();

    const reopened = api.edit(ed.editable.querySelector('figure.ad-audio-note'));
    await wait(80);
    const cancelDlg = document.querySelector('dialog[open]');
    let cancelResult = { opened: reopened };
    if (cancelDlg) {
      const cInputs = [...cancelDlg.querySelectorAll('input[type="text"]')];
      const beforeCancel = cInputs[1] ? cInputs[1].value : '';
      cInputs[1].value = 'https://example.org/cancel.mp3';
      cInputs[1].dispatchEvent(new Event('input', { bubbles: true }));
      cInputs[0].value = 'Cancel caption';
      const cancelBtn = [...cancelDlg.querySelectorAll('button')]
        .find((b) => /cancel/i.test(b.textContent));
      if (cancelBtn) cancelBtn.click();
      await wait(120);
      const after = ed.editable.querySelector('figure.ad-audio-note');
      cancelResult = {
        opened: reopened,
        cancelFound: !!cancelBtn,
        beforeCancel: beforeCancel,
        dialogClosed: !document.querySelector('dialog[open]'),
        src: after && after.querySelector('audio') ? after.querySelector('audio').getAttribute('src') : '',
        caption: after && after.querySelector('figcaption') ? after.querySelector('figcaption').textContent : ''
      };
    }
    return { opened, initialSource, previewSrc, saved, undoReplaceSrc, cancelResult };
  });
  check('editing a note can replace its audio address and undo restores the old source',
    editReplace.opened && editReplace.initialSource === 'https://example.org/note.mp3'
      && editReplace.previewSrc === 'https://example.org/replaced.mp3'
      && editReplace.saved.count === 1 && editReplace.saved.dialogClosed
      && editReplace.saved.src === 'https://example.org/replaced.mp3'
      && editReplace.saved.caption === 'Edited caption'
      && editReplace.undoReplaceSrc === 'https://example.org/note.mp3',
    JSON.stringify(editReplace));
  check('cancelling an edit keeps the old audio source and caption',
    editReplace.cancelResult.cancelFound && editReplace.cancelResult.beforeCancel === 'https://example.org/replaced.mp3'
      && editReplace.cancelResult.dialogClosed
      && editReplace.cancelResult.src === 'https://example.org/replaced.mp3'
      && editReplace.cancelResult.caption === 'Edited caption',
    JSON.stringify(editReplace.cancelResult));

  const editFile = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('audio-note');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const fig = ed.editable.querySelector('figure.ad-audio-note');
    const opened = api.edit(fig);
    await wait(80);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { opened, error: 'no dialog' };
    const source = dlg.querySelector('input[type="text"][aria-label="Audio address (optional)"]');
    const initialSource = source ? source.value : '';
    const fileInput = dlg.querySelector('input[type="file"]');
    const file = new File([new Uint8Array([9, 8, 7, 6, 5])], 'replacement.webm', { type: 'audio/webm' });
    const dt = new DataTransfer();
    dt.items.add(file);
    fileInput.files = dt.files;
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    await wait(200);
    const statusEl = dlg.querySelector('[role="status"]');
    const status = statusEl ? statusEl.textContent.trim() : '';
    const preview = dlg.querySelector('audio.ad-audio-preview');
    const previewSrc = preview ? preview.getAttribute('src') : '';
    const insert = dlg.querySelector('.aurora-primary');
    const sourceAfterPick = source ? source.value : '';
    const insertEnabled = !!(insert && !insert.disabled);
    insert.click();
    for (let i = 0; i < 40; i++) {
      await wait(50);
      const live = ed.editable.querySelector('figure.ad-audio-note audio');
      if (live && live.getAttribute('src').indexOf('data:audio/webm;base64,') === 0) break;
    }
    await wait(120);
    const live = ed.editable.querySelector('figure.ad-audio-note');
    return {
      opened, initialSource, status, sourceAfterPick, previewSrc, insertEnabled,
      count: ed.editable.querySelectorAll('figure.ad-audio-note').length,
      dialogClosed: !document.querySelector('dialog[open]'),
      src: live && live.querySelector('audio') ? live.querySelector('audio').getAttribute('src') : '',
      caption: live && live.querySelector('figcaption') ? live.querySelector('figcaption').textContent : ''
    };
  });
  check('editing a note can replace its source with a chosen audio file',
    editFile.opened && editFile.initialSource === 'https://example.org/replaced.mp3'
      && /Audio file ready/.test(editFile.status || '') && editFile.sourceAfterPick === ''
      && editFile.insertEnabled && editFile.previewSrc === editFile.src
      && editFile.count === 1 && editFile.dialogClosed
      && editFile.src.indexOf('data:audio/webm;base64,') === 0
      && editFile.caption === 'Edited caption',
    JSON.stringify(editFile));

  const editRecord = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('audio-note');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const findBtn = (dlg, text) => Array.from(dlg.querySelectorAll('button'))
      .find((b) => b.textContent.trim() === text);
    const fig = ed.editable.querySelector('figure.ad-audio-note');
    const oldSrc = fig && fig.querySelector('audio') ? fig.querySelector('audio').getAttribute('src') : '';
    const opened = api.edit(fig);
    await wait(80);
    let dlg = document.querySelector('dialog[open]');
    if (!dlg) return { opened, error: 'no dialog' };
    const recBtn = findBtn(dlg, 'Record');
    const saveBtn = findBtn(dlg, 'Save audio note');
    const source = dlg.querySelector('input[type="text"][aria-label="Audio address (optional)"]');
    const initial = {
      recordFound: !!recBtn,
      recordVisible: !!(recBtn && recBtn.getBoundingClientRect().height > 0),
      recordDisabled: !!(recBtn && recBtn.disabled),
      saveEnabled: !!(saveBtn && !saveBtn.disabled),
      source: source ? source.value : ''
    };
    window.__nextChunk = new Blob(['replacement-voice-note'], { type: 'audio/webm' });
    if (recBtn) recBtn.click();
    await wait(50);
    const recState = api.state();
    const stopBtn = findBtn(dlg, 'Stop');
    if (stopBtn) stopBtn.click();
    await wait(260);
    const recorded = api.recorded();
    const preview = dlg.querySelector('audio.ad-audio-preview');
    const afterRecord = {
      state: api.state(),
      stopFound: !!stopBtn,
      source: source ? source.value : '',
      previewSrc: preview ? preview.getAttribute('src') : '',
      saveEnabled: !!(saveBtn && !saveBtn.disabled),
      hasData: typeof recorded === 'string' && recorded.indexOf('data:audio/webm;base64,') === 0
    };
    if (saveBtn) saveBtn.click();
    for (let i = 0; i < 40; i++) {
      await wait(50);
      const audio = ed.editable.querySelector('figure.ad-audio-note audio');
      const src = audio ? audio.getAttribute('src') : '';
      if (src && src !== oldSrc && src.indexOf('data:audio/webm;base64,') === 0) break;
    }
    await wait(150);
    const live = ed.editable.querySelector('figure.ad-audio-note');
    const saved = {
      count: ed.editable.querySelectorAll('figure.ad-audio-note').length,
      dialogClosed: !document.querySelector('dialog[open]'),
      src: live && live.querySelector('audio') ? live.querySelector('audio').getAttribute('src') : '',
      caption: live && live.querySelector('figcaption') ? live.querySelector('figcaption').textContent : ''
    };
    return { opened, initial, recState, afterRecord, saved, oldSrc };
  });
  check('editing an audio note shows Record and saves a replacement recording',
    editRecord.opened && editRecord.initial.recordFound && editRecord.initial.recordVisible
      && editRecord.initial.recordDisabled === false && editRecord.initial.saveEnabled
      && editRecord.initial.source === editRecord.oldSrc
      && editRecord.recState === 'recording' && editRecord.afterRecord.stopFound
      && editRecord.afterRecord.state === 'ready' && editRecord.afterRecord.hasData
      && editRecord.afterRecord.source === '' && editRecord.afterRecord.saveEnabled
      && editRecord.afterRecord.previewSrc.indexOf('data:audio/webm;base64,') === 0
      && editRecord.saved.count === 1 && editRecord.saved.dialogClosed
      && editRecord.saved.src.indexOf('data:audio/webm;base64,') === 0
      && editRecord.saved.src !== editRecord.oldSrc
      && editRecord.saved.caption === 'Edited caption',
    JSON.stringify(editRecord));
  const fileDialog = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('audio-note');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    ed.setHTML('<p>File note</p>');
    const para = ed.editable.querySelector('p');
    const range = document.createRange();
    range.selectNodeContents(para);
    range.collapse(false);
    ed._setSelectionRange(range);
    api.open();
    await wait(60);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog' };
    const source = dlg.querySelector('input[type="text"][aria-label="Audio address (optional)"]');
    if (source) {
      source.value = 'https://example.org/ignored.mp3';
      source.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const fileInput = dlg.querySelector('input[type="file"]');
    const file = new File([new Uint8Array([1, 2, 3, 4])], 'clip.webm', { type: 'audio/webm' });
    const dt = new DataTransfer();
    dt.items.add(file);
    fileInput.files = dt.files;
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    await wait(180);
    const readyState = api.state();
    const status = dlg.querySelector('[role="status"]').textContent.trim();
    const insert = dlg.querySelector('.aurora-primary');
    const insertEnabled = !insert.disabled;
    const preview = dlg.querySelector('audio.ad-audio-preview');
    const previewSrc = preview ? preview.getAttribute('src') : '';
    const data = api.recorded();
    insert.click();
    await wait(150);
    const fig = ed.editable.querySelector('figure.ad-audio-note');
    return {
      readyState, status, insertEnabled, previewSrc,
      sourceValue: source ? source.value : null,
      hasData: typeof data === 'string' && data.indexOf('data:audio/webm;base64,') === 0,
      count: ed.editable.querySelectorAll('figure.ad-audio-note').length,
      src: fig && fig.querySelector('audio') ? fig.querySelector('audio').getAttribute('src') : '',
      dialogClosed: !document.querySelector('dialog[open]')
    };
  });
  check('choosing an audio file makes it ready without a recording and inserts it',
    fileDialog.readyState === 'ready' && /Audio file ready/.test(fileDialog.status || '')
      && fileDialog.sourceValue === ''
      && fileDialog.insertEnabled && fileDialog.previewSrc === fileDialog.src
      && fileDialog.hasData && fileDialog.count === 1
      && fileDialog.src.indexOf('data:audio/webm;base64,') === 0 && fileDialog.dialogClosed,
    JSON.stringify(fileDialog));

  // Document size reporting: current HTML bytes, embedded audio bytes, limit and over flag.
  const docSize = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('audio-note');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const info = api.documentSize();
    const fig = ed.editable.querySelector('figure.ad-audio-note');
    const opened = api.edit(fig);
    await wait(80);
    const dlg = document.querySelector('dialog[open]');
    const sizeEl = dlg ? dlg.querySelector('.ad-audio-size') : null;
    const text = sizeEl ? sizeEl.textContent.trim() : '';
    const visible = !!(sizeEl && sizeEl.getClientRects().length);
    api.close();
    await wait(80);
    return {
      info, opened, text, visible,
      dialogClosed: !document.querySelector('dialog[open]')
    };
  });
  check('documentSize() reports the document, embedded audio, limit and over state',
    docSize.info && docSize.info.bytes >= docSize.info.audioBytes
      && docSize.info.audioBytes > 0 && docSize.info.limit === 3 * 1024 * 1024
      && docSize.info.over === false,
    JSON.stringify(docSize));
  check('the dialog shows the embedded audio size line for a note',
    docSize.opened && docSize.visible && /Audio in this document/.test(docSize.text || '')
      && /3 MB/.test(docSize.text || '') && docSize.dialogClosed,
    JSON.stringify(docSize));

  // A small configured document limit warns without refusing the insert.
  const smallLimit = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const host = document.createElement('div');
    host.id = 'audio-small-host';
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, {
      id: 'audio-note-small', iconPath: '/icons/', langPath: '/lang/',
      plugins: ['audio-note'], pluginOptions: { 'audio-note': { documentLimitBytes: 1024 } },
      initialContent: '<p>Small limit</p>'
    });
    const api = ed.getPlugin('audio-note');
    const origNotify = ed.notify;
    const calls = [];
    ed.notify = function (msg, kind, timeout) {
      calls.push({ msg: String(msg == null ? '' : msg), kind: kind || '' });
      return origNotify.apply(ed, arguments);
    };
    const before = api.documentSize();
    const src = 'data:audio/webm;base64,' + 'A'.repeat(1800);
    const fig = api.insert(src, { caption: 'Large note' });
    const after = api.documentSize();
    const count = ed.editable.querySelectorAll('figure.ad-audio-note').length;
    const opened = api.edit(fig);
    await wait(80);
    const dlg = document.querySelector('dialog[open]');
    const sizeEl = dlg ? dlg.querySelector('.ad-audio-size') : null;
    const sizeText = sizeEl ? sizeEl.textContent.trim() : '';
    const sizeVisible = !!(sizeEl && sizeEl.getClientRects().length);
    const sizeState = sizeEl ? sizeEl.getAttribute('data-state') : '';
    api.close();
    await wait(80);
    const result = {
      before, after, inserted: !!fig, count, calls, opened, sizeText, sizeVisible, sizeState,
      warning: calls.filter((call) => /size warning limit/.test(call.msg)).map((call) => call.msg)
    };
    ed.destroy();
    host.remove();
    return result;
  });
  check('crossing a configured document limit warns, inserts the note and the dialog explains the limit',
    smallLimit.inserted && smallLimit.count === 1 && smallLimit.after.over === true
      && smallLimit.after.limit === 1024 && smallLimit.before.over === false
      && smallLimit.after.audioBytes >= 1800 && smallLimit.after.bytes > 1024
      && smallLimit.warning.length === 1
      && /over the 1 KB size warning limit/.test(smallLimit.warning[0])
      && smallLimit.opened && smallLimit.sizeVisible && smallLimit.sizeState === 'over'
      && /over the 1 KB warning limit/.test(smallLimit.sizeText || ''),
    JSON.stringify(smallLimit));

  // Microphone denied.
  const denied = await p.evaluate(async () => {
    const api = window.ed.getPlugin('audio-note');
    window.__denyMic = true;
    const started = await api.start();
    window.__denyMic = false;
    return { started: started, state: api.state(), recorded: api.recorded() };
  });
  check('a denied microphone leaves the editor idle of recordings and in the error state',
    denied.started === false && denied.state === 'error' && denied.recorded === null,
    JSON.stringify(denied));

  // clear() cancels an active recording and stops its tracks.
  const cleared = await p.evaluate(async () => {
    const api = window.ed.getPlugin('audio-note');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    api.clear();
    const before = window.__tracksStopped;
    const started = await api.start();
    await wait(20);
    const during = api.state();
    const rec = window.__lastRecorder;
    const didClear = api.clear();
    await wait(30);
    return {
      started: started,
      during: during,
      didClear: didClear,
      state: api.state(),
      recorded: api.recorded(),
      stopped: window.__tracksStopped > before,
      recorderInactive: !!(rec && rec.state === 'inactive'),
      recorderChunksDropped: !!(rec && rec.onstop === null && rec.ondataavailable === null)
    };
  });
  check('clear() cancels recording, drops data and stops the microphone',
    cleared.started && cleared.during === 'recording' && cleared.didClear && cleared.state === 'idle'
      && cleared.recorded === null && cleared.stopped && cleared.recorderInactive
      && cleared.recorderChunksDropped,
    JSON.stringify(cleared));

  // close() closes the open modal and stops an active capture.
  const closed = await p.evaluate(async () => {
    const api = window.ed.getPlugin('audio-note');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    api.open();
    await wait(40);
    const openFirst = !!document.querySelector('dialog[open]');
    const started = await api.start();
    await wait(20);
    const before = window.__tracksStopped;
    const rec = window.__lastRecorder;
    const result = api.close();
    await wait(80);
    return {
      openFirst: openFirst,
      started: started,
      result: result,
      state: api.state(),
      recorded: api.recorded(),
      dialogOpen: !!document.querySelector('dialog[open]'),
      stopped: window.__tracksStopped > before,
      recorderInactive: !!(rec && rec.state === 'inactive')
    };
  });
  check('close() closes the dialog, cancels capture and stops the microphone',
    closed.openFirst && closed.started && closed.result === true && closed.state === 'idle'
      && closed.recorded === null && closed.dialogOpen === false && closed.stopped
      && closed.recorderInactive,
    JSON.stringify(closed));

  // destroy() releases an active recording too.
  const destroyed = await p.evaluate(async () => {
    const api = window.ed.getPlugin('audio-note');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const started = await api.start();
    await wait(20);
    const rec = window.__lastRecorder;
    const before = window.__tracksStopped;
    window.ed.destroy();
    await wait(40);
    return {
      started: started,
      stopped: window.__tracksStopped > before,
      recorderInactive: !!(rec && rec.state === 'inactive')
    };
  });
  check('destroy() stops an active recording and its microphone tracks',
    destroyed.started && destroyed.stopped && destroyed.recorderInactive,
    JSON.stringify(destroyed));

  check('no page errors', errs.length === 0, errs.join(' | '));
  console.log(ok + '/' + total + ' audio-note checks pass');
  if (ok !== total) process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
