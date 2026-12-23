// Focused browser checks for the audio-note plugin: recording state, dialog controls, saved markup,
// sanitizer round trip, invalid addresses, microphone failure, clear/close/destroy cleanup.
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
      methods: api ? ['supported', 'start', 'stop', 'state', 'recorded', 'clear', 'open', 'close', 'insert']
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
      transcript: dlg.querySelectorAll('textarea').length
    };
    record.click();
    await wait(40);
    const recState = api.state();
    const recStatus = status();
    const recInsertDisabled = !!(insert && insert.disabled);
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

  check('the dialog starts with fields, controls and Insert disabled',
    flow.initial && flow.initial.record && flow.initial.insert && flow.initial.clear
      && flow.initial.insertDisabled && flow.initial.clearDisabled
      && /Ready to record/.test(flow.initial.status || '')
      && flow.initial.fields === 1 && flow.initial.transcript === 1,
    JSON.stringify(flow.initial || flow));
  check('clicking Record starts capture and changes the button to Stop',
    flow.recState === 'recording' && /Recording/.test(flow.recStatus || '')
      && flow.recInsertDisabled && flow.stopFound && flow.recButtonDisabled === false,
    JSON.stringify(flow));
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
