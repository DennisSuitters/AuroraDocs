// Collaboration protocol hardening: hostile relay messages, subprotocol tokens and the
// reference WebSocket relay example. Self-contained: starts a small static server and the relay.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 800) : ''));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b64url = (value) => Buffer.from(String(value), 'utf8').toString('base64url');

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

const PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>collab protocol</title>'
  + '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>'
  + '<div id="host"></div>'
  + '<script src="/dist/auroradocs.min.js"></script>'
  + '<script src="/plugins/collab/aurora-collab.js"></script>'
  + '</body></html>';

const staticServer = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  } catch (err) {
    res.writeHead(400, { 'content-type': 'text/plain' }); res.end('bad request'); return;
  }
  if (pathname === '/__collab_protocol.html') {
    res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
    res.end(PAGE);
    return;
  }
  const file = path.join(ROOT, pathname);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found'); return;
  }
  res.writeHead(200, {
    'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store'
  });
  res.end(fs.readFileSync(file));
});

function upgradeStatus(port, requestPath, headers) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => { if (!settled) { settled = true; resolve(value); } };
    const req = http.request({
      host: '127.0.0.1', port, path: requestPath,
      headers: Object.assign({
        Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ=='
      }, headers)
    });
    req.on('upgrade', (res, socket) => { socket.destroy(); finish(res.statusCode); });
    req.on('response', (res) => { res.resume(); finish(res.statusCode); });
    req.on('error', () => finish(0));
    req.setTimeout(3000, () => { req.destroy(); finish(0); });
    req.end();
  });
}

async function waitFor(checkFn, label) {
  let last;
  for (let i = 0; i < 80; i++) {
    try {
      const value = await checkFn();
      if (value) return value;
    } catch (err) { last = err; }
    await sleep(100);
  }
  throw new Error('timed out waiting for ' + label + (last ? ': ' + last.message : ''));
}

/** Encodes one masked (or deliberately malformed) client-to-server WebSocket frame. */
function clientFrame(opcode, payload = '', options = {}) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8');
  const length = options.declaredLength ?? data.length;
  const masked = options.mask !== false;
  const headerBytes = length < 126 ? 2 : length < 65536 ? 4 : 10;
  const frame = Buffer.alloc(headerBytes + (masked ? 4 : 0) + data.length);
  frame[0] = (options.fin === false ? 0 : 0x80) | (options.rsv ? 0x40 : 0) | opcode;
  const maskBit = masked ? 0x80 : 0;
  if (headerBytes === 2) {
    frame[1] = maskBit | length;
  } else if (headerBytes === 4) {
    frame[1] = maskBit | 126;
    frame.writeUInt16BE(length, 2);
  } else {
    frame[1] = maskBit | 127;
    frame.writeUInt32BE(Math.floor(length / 0x100000000), 2);
    frame.writeUInt32BE(length % 0x100000000, 6);
  }
  if (!masked) {
    data.copy(frame, headerBytes);
    return frame;
  }
  frame.set([0x12, 0x34, 0x56, 0x78], headerBytes);
  data.copy(frame, headerBytes + 4);
  for (let i = headerBytes + 4; i < frame.length; i++) {
    frame[i] ^= frame[headerBytes + ((i - headerBytes - 4) % 4)];
  }
  return frame;
}

/** Opens a raw WebSocket connection, so tests can write arbitrary wire frames. */
function rawWebSocket(port, options = {}) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, '127.0.0.1');
    const lines = [
      'GET /?room=' + encodeURIComponent(options.room || 'raw-room') + ' HTTP/1.1',
      'Host: 127.0.0.1:' + port,
      'Upgrade: websocket',
      'Connection: Upgrade',
      'Sec-WebSocket-Version: 13',
      'Sec-WebSocket-Key: MDEyMzQ1Njc4OWFiY2RlZg==',
      'Origin: ' + (options.origin || 'http://127.0.0.1:' + port)
    ];
    if (options.protocol) lines.push('Sec-WebSocket-Protocol: ' + options.protocol);
    let buffer = Buffer.alloc(0);
    let handshake = false;
    let closeCode = null;
    let closeReason = '';
    const messages = [], pongs = [];
    const api = {
      messages, pongs,
      send: (frame) => socket.write(frame),
      close: () => socket.destroy(),
      closed: new Promise((resolveClosed) => {
        socket.on('close', () => resolveClosed({ code: closeCode, reason: closeReason }));
      })
    };
    const timer = setTimeout(() => {
      if (!handshake) { socket.destroy(); reject(new Error('raw WebSocket handshake timed out')); }
    }, 3000);
    function drainFrames() {
      while (buffer.length >= 2) {
        const opcode = buffer[0] & 0x0f;
        let len = buffer[1] & 0x7f;
        let offset = 2;
        if (len === 126) {
          if (buffer.length < 4) return;
          len = buffer.readUInt16BE(2);
          offset = 4;
        } else if (len === 127) {
          if (buffer.length < 10) return;
          len = buffer.readUInt32BE(2) * 0x100000000 + buffer.readUInt32BE(6);
          offset = 10;
        }
        if (buffer.length < offset + len) return;
        const payload = buffer.subarray(offset, offset + len);
        buffer = buffer.subarray(offset + len);
        if (opcode === 0x8) {
          if (payload.length >= 2) closeCode = payload.readUInt16BE(0);
          closeReason = payload.length > 2 ? payload.subarray(2).toString('utf8') : '';
        } else if (opcode === 0x1) {
          messages.push(payload.toString('utf8'));
        } else if (opcode === 0xA) {
          pongs.push(payload.toString('utf8'));
        }
      }
    }
    socket.on('connect', () => socket.write(lines.join('\r\n') + '\r\n\r\n'));
    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      if (!handshake) {
        const end = buffer.indexOf('\r\n\r\n');
        if (end < 0) return;
        const head = buffer.subarray(0, end).toString('latin1');
        buffer = buffer.subarray(end + 4);
        if (!/^HTTP\/1\.1 101 /.test(head)) {
          clearTimeout(timer);
          socket.destroy();
          reject(new Error('raw WebSocket handshake failed: ' + head.split('\r\n')[0]));
          return;
        }
        handshake = true;
        clearTimeout(timer);
        resolve(api);
      }
      drainFrames();
    });
    socket.on('error', (err) => { if (!handshake) reject(err); });
  });
}

async function rawCloseResult(port, options, frames) {
  const ws = await rawWebSocket(port, options);
  for (const frame of frames) ws.send(frame);
  return Promise.race([
    ws.closed,
    sleep(1500).then(() => { ws.close(); return { code: null, reason: '' }; })
  ]);
}

let browser = null;
const children = [];
let staticPort = null;
try {
  await new Promise((resolve) => staticServer.listen(0, '127.0.0.1', resolve));
  staticPort = staticServer.address().port;
  const base = 'http://127.0.0.1:' + staticPort;

  browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox']
  });
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/__collab_protocol.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.create, null, { timeout: 10000 });

  const setup = await page.evaluate(async () => {
    window.__sockets = [];
    window.__pwn = undefined;
    window.__NativeWebSocket = window.WebSocket;
    window.WebSocket = function MockWebSocket(url, protocols) {
      this.url = url;
      this.protocols = protocols;
      this.readyState = 0;
      this.sent = [];
      this.onopen = null;
      this.onmessage = null;
      this.onclose = null;
      this.onerror = null;
      window.__sockets.push(this);
    };
    window.WebSocket.prototype.send = function (text) { this.sent.push(String(text)); };
    window.WebSocket.prototype.close = function () { this.readyState = 3; };
    window.__openSocket = function (sock) {
      sock.readyState = 1;
      if (sock.onopen) sock.onopen();
    };
    window.__receive = function (sock, value) {
      if (sock.onmessage) sock.onmessage({ data: typeof value === 'string' ? value : JSON.stringify(value) });
    };
    window.__setupEditor = async function (selector, options) {
      const host = document.querySelector(selector);
      const ed = await AuroraDocs.create(host, {
        id: 'collab-protocol-' + selector.replace('#', ''), iconPath: '/icons/', langPath: '/lang/',
        initialContent: '<p>Start</p>', plugins: ['collab'],
        pluginOptions: { collab: Object.assign({ room: 'room-1', client: 'local', name: 'Local', debounce: 10 }, options || {}) }
      });
      const sock = window.__sockets[window.__sockets.length - 1];
      window.__openSocket(sock);
      return ed;
    };
    return true;
  });

  const tokenInfo = await page.evaluate(async () => {
    const ed = await window.__setupEditor('#host', { url: 'ws://relay.test/ws', token: 'tok/+?= ü' });
    window.ed = ed;
    const sock = window.__sockets[0];
    const sent = sock.sent.map((s) => JSON.parse(s));
    return { url: sock.url, protocols: sock.protocols, sent, markup: ed.markup };
  });
  check('the token is sent as a WebSocket subprotocol, not in the URL',
    tokenInfo.protocols && tokenInfo.protocols[0] === 'aurora-collab'
      && tokenInfo.protocols[1] === 'aurora-token.' + b64url('tok/+?= ü')
      && !/token=/.test(tokenInfo.url) && /room=room-1/.test(tokenInfo.url),
    JSON.stringify(tokenInfo));
  check('the room query is added to the WebSocket URL',
    /[?&]room=room-1(?:&|$)/.test(tokenInfo.url), tokenInfo.url);
  check('the connecting peer announces its room, presence and snapshot request',
    tokenInfo.sent.some((m) => m.type === 'hello' && m.room === 'room-1' && m.client === 'local')
      && tokenInfo.sent.some((m) => m.type === 'presence' && Number.isInteger(m.offset))
      && tokenInfo.sent.some((m) => m.type === 'request'),
    JSON.stringify(tokenInfo.sent));

  const legacy = await page.evaluate(async () => {
    const host = document.createElement('div');
    host.id = 'legacy';
    document.body.appendChild(host);
    await window.__setupEditor('#legacy', {
      client: 'legacy', room: 'room-2', url: 'ws://relay.test/ws?x=1', token: 'legacy-secret', tokenInQuery: true
    });
    const sock = window.__sockets[window.__sockets.length - 1];
    return { url: sock.url, protocols: sock.protocols };
  });
  check('legacy tokenInQuery still opts into the query parameter and offers no subprotocol',
    /token=legacy-secret/.test(legacy.url) && /room=room-2/.test(legacy.url)
      && legacy.protocols === undefined,
    JSON.stringify(legacy));

  const noToken = await page.evaluate(async () => {
    const host = document.createElement('div');
    host.id = 'notoken';
    document.body.appendChild(host);
    await window.__setupEditor('#notoken', { client: 'notoken', room: 'room-3', url: 'ws://relay.test/ws' });
    const sock = window.__sockets[window.__sockets.length - 1];
    return { url: sock.url, protocols: sock.protocols };
  });
  check('a client without a token offers no subprotocol',
    noToken.protocols === undefined && !/token=/.test(noToken.url), JSON.stringify(noToken));

  const hostile = await page.evaluate(async () => {
    const ed = window.ed;
    const sock = window.__sockets[0];
    const rev = () => ed.getPlugin('collab').rev();
    const html = () => ed.getHTML();
    const recv = (value) => window.__receive(sock, value);
    const initial = { rev: rev(), html: html() };

    // Invalid patches must not change the document or revision.
    const badPatches = [
      { type: 'patch', client: '', baseRev: 0, rev: 1, start: 0, remove: 0, insert: '<p>x</p>', markup: 'html' },
      { type: 'patch', client: 'peer', baseRev: 0, rev: 1, start: '0', remove: 0, insert: '<p>x</p>', markup: 'html' },
      { type: 'patch', client: 'peer', baseRev: 0, rev: 1, start: 0, remove: -1, insert: '<p>x</p>', markup: 'html' },
      { type: 'patch', client: 'peer', baseRev: -1, rev: 1, start: 0, remove: 0, insert: '<p>x</p>', markup: 'html' },
      { type: 'patch', client: 'peer', baseRev: 0, rev: 1.5, start: 0, remove: 0, insert: '<p>x</p>', markup: 'html' },
      { type: 'patch', client: 'peer', baseRev: 0, rev: 1, start: 0, remove: 0, insert: 123, markup: 'html' },
      { type: 'patch', client: 'peer', baseRev: 0, rev: 1, start: 0, remove: 0, insert: '<p>x</p>', markup: 'bogus' },
      { type: 'patch', client: 'peer', baseRev: 0, rev: 1, start: 999, remove: 0, insert: '<p>x</p>', markup: 'html' },
      { type: 'patch', client: 'peer', baseRev: 0, rev: 1, start: 0, remove: 999, insert: '<p>x</p>', markup: 'html' },
      { type: 'patch', client: 'peer', baseRev: 0, rev: 1, start: 0, remove: 0, insert: 'x'.repeat(2 * 1024 * 1024 + 1), markup: 'html' },
      { type: 'patch', client: 'x'.repeat(129), baseRev: 0, rev: 1, start: 0, remove: 0, insert: '<p>x</p>', markup: 'html' }
    ];
    for (const msg of badPatches) recv(msg);
    recv(null); recv([]); recv({ type: 'patch', client: 'peer' });
    recv({ type: 'unknown', client: 'peer' });
    const afterBadPatches = { rev: rev(), html: html() };

    // A valid patch is applied, but its script and handler are removed.
    recv({ type: 'patch', client: 'peer', baseRev: 0, rev: 1, start: 0, remove: 0,
      insert: '<p>Clean</p><img src=x onerror="window.__pwn=1"><script>window.__pwn=2</script>', markup: 'html' });
    const afterPatch = { rev: rev(), html: html(), pwn: window.__pwn };
    // A patch that skips a revision is ignored.
    recv({ type: 'patch', client: 'peer', baseRev: 1, rev: 3, start: 0, remove: 0,
      insert: '<p>Skipped</p>', markup: 'html' });
    const afterSkippedRev = { rev: rev(), html: html() };

    // Invalid snapshots and markup messages are ignored.
    const markupEvents = [];
    ed.on('collab-markup', (detail) => markupEvents.push(detail));
    const badSnapshots = [
      { type: 'snapshot', client: 'peer', rev: '5', html: '<p>x</p>', markup: 'html' },
      { type: 'snapshot', client: 'peer', rev: -1, html: '<p>x</p>', markup: 'html' },
      { type: 'snapshot', client: 'peer', rev: 5, html: 123, markup: 'html' },
      { type: 'snapshot', client: 'peer', rev: 5, html: 'x'.repeat(2 * 1024 * 1024 + 1), markup: 'html' },
      { type: 'snapshot', client: 'peer', rev: 5, html: '<p>x</p>', markup: 'bogus' },
      { type: 'markup', client: 'peer', markup: 'bogus' },
      { type: 'markup', client: 'peer' }
    ];
    for (const msg of badSnapshots) recv(msg);
    const afterBadSnapshots = { rev: rev(), html: html(), markupEvents: markupEvents.length };

    // A snapshot from another markup profile is refused without changing the document or revision.
    const beforeMismatch = { rev: rev(), html: html() };
    recv({ type: 'snapshot', client: 'markup-peer', rev: 9,
      html: '<p>Wrong profile</p>', markup: 'plain' });
    const afterSnapshotMismatch = {
      before: beforeMismatch, rev: rev(), html: html(), markupEvents: markupEvents.length
    };

    // A valid snapshot is applied after sanitising.
    recv({ type: 'snapshot', client: 'peer', rev: 5,
      html: '<p>Safe</p><script>window.__pwn=3</script><a href="javascript:alert(1)">link</a>', markup: 'html' });
    const afterSnapshot = { rev: rev(), html: html(), pwn: window.__pwn };

    // Presence: bad offsets are ignored; hostile name/colour are neutralised.
    const badPresence = [
      { type: 'presence', client: 'p0', user: { name: 'P0', color: '#112233' } },
      { type: 'presence', client: 'p0', user: { name: 'P0', color: '#112233' }, offset: -1 },
      { type: 'presence', client: 'p0', user: { name: 'P0', color: '#112233' }, offset: 1.5 },
      { type: 'presence', client: 'p0', user: { name: 'P0', color: '#112233' }, offset: '2' }
    ];
    for (const msg of badPresence) recv(msg);
    const peersAfterBad = ed.getPlugin('collab').peers().length;
    recv({ type: 'presence', client: 'p1',
      user: { name: '<b>Evil</b>' + 'x'.repeat(200), color: 'url(javascript:alert(1))' }, offset: 2 });
    recv({ type: 'presence', client: 'p2', user: { name: 'Good', color: '#abc' }, offset: 0 });
    const peers = ed.getPlugin('collab').peers();
    const chips = Array.from(document.querySelectorAll('#host .aurora-collab-chip')).map((c) => ({
      text: c.textContent, background: c.style.background, hasBold: !!c.querySelector('b')
    }));
    return {
      initial: { rev: initial.rev, html: initial.html }, afterBadPatches, afterPatch,
      afterSkippedRev, afterBadSnapshots, afterSnapshotMismatch, afterSnapshot,
      peersAfterBad, peers, chips, pwn: window.__pwn
    };
  });

  check('invalid patch fields, client ids and sizes are ignored',
    hostile.afterBadPatches.rev === hostile.initial.rev && hostile.afterBadPatches.html === hostile.initial.html,
    JSON.stringify(hostile.afterBadPatches));
  check('a valid hostile patch is sanitised before it reaches the document',
    hostile.afterPatch.rev === 1 && /Clean/.test(hostile.afterPatch.html)
      && !/<script|javascript:|\son[a-z]+\s*=/i.test(hostile.afterPatch.html)
      && hostile.afterPatch.pwn === undefined, JSON.stringify(hostile.afterPatch));
  check('a patch that skips a revision is ignored',
    hostile.afterSkippedRev.rev === 1 && hostile.afterSkippedRev.html === hostile.afterPatch.html,
    JSON.stringify(hostile.afterSkippedRev));
  check('invalid snapshots and markup profiles are ignored',
    hostile.afterBadSnapshots.rev === 1 && hostile.afterBadSnapshots.markupEvents === 0
      && hostile.afterBadSnapshots.html === hostile.afterPatch.html, JSON.stringify(hostile.afterBadSnapshots));
  check('a mismatched-profile snapshot does not change the document or revision',
    hostile.afterSnapshotMismatch.rev === 1
      && hostile.afterSnapshotMismatch.html === hostile.afterSnapshotMismatch.before.html
      && hostile.afterSnapshotMismatch.markupEvents > 0,
    JSON.stringify(hostile.afterSnapshotMismatch));
  check('a valid snapshot is sanitised before it reaches the document',
    hostile.afterSnapshot.rev === 5 && /Safe/.test(hostile.afterSnapshot.html)
      && !/<script|javascript:|\son[a-z]+\s*=/i.test(hostile.afterSnapshot.html)
      && hostile.afterSnapshot.pwn === undefined, JSON.stringify(hostile.afterSnapshot));
  check('invalid presence offsets are ignored', hostile.peersAfterBad === 0, String(hostile.peersAfterBad));
  check('hostile presence name and colour are neutralised',
    hostile.peers.length === 2
      && hostile.peers[0].user.name === ('<b>Evil</b>' + 'x'.repeat(200)).slice(0, 80)
      && hostile.peers[0].user.color === '#4f46e5'
      && hostile.peers[1].user.color === '#abc'
      && hostile.chips.length === 2 && hostile.chips[0].hasBold === false
      && hostile.chips[0].text === hostile.peers[0].user.name
      && hostile.chips[0].background === 'rgb(79, 70, 229)',
    JSON.stringify({ peers: hostile.peers, chips: hostile.chips }));
  check('no hostile payload sets window.__pwn', hostile.pwn === undefined, String(hostile.pwn));
  check('the plugin page has no page errors', errors.length === 0, errors.join('; '));

  // ---------- Reference relay ----------
  const relayPort = await freePort();
  const relayOrigin = base;
  const relayLogs = [];
  const relay = spawn(process.execPath, ['examples/collab-endpoint/server.mjs'], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env, HOST: '127.0.0.1', PORT: String(relayPort),
      AURORA_DEMO_COLLAB: '1', AURORA_COLLAB_TOKEN: 'relay-secret', ALLOWED_ORIGIN: relayOrigin
    }
  });
  children.push(relay);
  relay.stdout.on('data', (d) => relayLogs.push(d.toString()));
  relay.stderr.on('data', (d) => relayLogs.push(d.toString()));
  await waitFor(async () => {
    const res = await fetch('http://127.0.0.1:' + relayPort + '/health');
    return res.status === 200;
  }, 'enabled relay health');

  const goodProtocols = 'aurora-collab, aurora-token.' + b64url('relay-secret');
  const badTokenProtocols = 'aurora-collab, aurora-token.' + b64url('wrong-secret');
  const upgradeCases = [
    ['relay rejects a missing token', '/?room=room-a', { Origin: relayOrigin }, 401],
    ['relay rejects a wrong token', '/?room=room-a', { Origin: relayOrigin, 'Sec-WebSocket-Protocol': badTokenProtocols }, 401],
    ['relay ignores a token in the query string', '/?room=room-a&token=relay-secret', { Origin: relayOrigin }, 401],
    ['relay rejects a foreign Origin', '/?room=room-a', { Origin: 'http://evil.example', 'Sec-WebSocket-Protocol': goodProtocols }, 403],
    ['relay rejects a missing Origin', '/?room=room-a', { 'Sec-WebSocket-Protocol': goodProtocols }, 403],
    ['relay rejects a missing room', '/', { Origin: relayOrigin, 'Sec-WebSocket-Protocol': goodProtocols }, 400],
    ['relay accepts an authorised handshake', '/?room=room-a',
      { Origin: relayOrigin, 'Sec-WebSocket-Protocol': goodProtocols }, 101]
  ];
  for (const [name, requestPath, headers, expected] of upgradeCases) {
    const status = await upgradeStatus(relayPort, requestPath, headers);
    check(name, status === expected, 'got ' + status + ', expected ' + expected);
  }

  const openPort = await freePort();
  const openRelay = spawn(process.execPath, ['examples/collab-endpoint/server.mjs'], {
    cwd: ROOT, stdio: 'ignore',
    env: {
      ...process.env, HOST: '127.0.0.1', PORT: String(openPort),
      AURORA_DEMO_COLLAB: '1', AURORA_COLLAB_TOKEN: '', ALLOWED_ORIGIN: relayOrigin
    }
  });
  children.push(openRelay);
  await waitFor(async () => {
    const res = await fetch('http://127.0.0.1:' + openPort + '/health');
    return res.status === 200;
  }, 'open relay health');
  const plainStatus = await upgradeStatus(openPort, '/?room=room-a', { Origin: relayOrigin });
  check('the relay accepts a client that offers no subprotocol when no token is set',
    plainStatus === 101, 'got ' + plainStatus + ', expected 101');

  // Raw WebSocket frames: the browser client cannot send malformed or split frames directly.
  const rawOptions = { room: 'raw-frame-room', protocol: goodProtocols, origin: relayOrigin };
  const rawMalformed = [
    ['an unmasked client frame', [clientFrame(0x1, '{}', { mask: false })], 1002, /masked/i],
    ['a client frame with reserved bits', [clientFrame(0x1, '{}', { rsv: true })], 1002, /reserved/i],
    ['a fragmented control frame', [clientFrame(0x9, '', { fin: false })], 1002, /control frame/i],
    ['a close frame with a one-byte payload', [clientFrame(0x8, Buffer.from([0x03]))], 1002, /close frame/i],
    ['a continuation frame without a start frame', [clientFrame(0x0, 'x')], 1002, /protocol/i],
    ['a new text frame while a fragment is open',
      [clientFrame(0x1, '{"type":', { fin: false }), clientFrame(0x1, '{"type":"hello","client":"raw"}')],
      1002, /protocol/i],
    ['an unknown opcode', [clientFrame(0x3, '')], 1002, /protocol/i],
    ['a binary frame', [clientFrame(0x2, Buffer.from([1, 2, 3]))], 1003, /text/i],
    ['an oversized single frame header', [clientFrame(0x1, '', { declaredLength: 300000 })], 1009, /large/i],
    ['an oversized 64-bit frame length', [clientFrame(0x1, '', { declaredLength: 0x100000001 })], 1009, /large/i],
    ['fragmented frames whose total is oversized',
      [clientFrame(0x1, Buffer.alloc(200000, 0x61), { fin: false }),
        clientFrame(0x0, Buffer.alloc(100000, 0x62), { fin: true })],
      1009, /large/i]
  ];
  for (const [label, frames, expectedCode, reasonPattern] of rawMalformed) {
    let result;
    try {
      result = await rawCloseResult(relayPort, rawOptions, frames);
    } catch (err) {
      result = { code: null, reason: '', error: String(err) };
    }
    check('relay closes ' + label + ' with code ' + expectedCode,
      result.code === expectedCode && reasonPattern.test(result.reason || ''),
      JSON.stringify(result));
  }

  let rawFragmented = { ok: false };
  const fragPeer = await rawWebSocket(relayPort, { ...rawOptions, room: 'raw-fragment-room' });
  const fragSender = await rawWebSocket(relayPort, { ...rawOptions, room: 'raw-fragment-room' });
  try {
    const full = JSON.stringify({ type: 'presence', client: 'fragment', room: 'raw-fragment-room',
      user: { name: 'Fragment', color: '#123456' }, offset: 2 });
    const cut = Math.floor(full.length / 2);
    fragSender.send(clientFrame(0x1, full.slice(0, cut), { fin: false }));
    // A ping after the first fragment is answered only after the relay has processed it.
    fragSender.send(clientFrame(0x9, 'sync'));
    await waitFor(() => fragSender.pongs.length > 0, 'ping response');
    const beforeFinish = fragPeer.messages.length;
    fragSender.send(clientFrame(0x0, full.slice(cut), { fin: true }));
    await waitFor(() => fragPeer.messages.length > 0, 'fragmented message');
    rawFragmented = { beforeFinish, messages: fragPeer.messages.slice(), expected: full };
  } catch (err) {
    rawFragmented = { error: String(err) };
  } finally {
    fragPeer.close();
    fragSender.close();
  }
  check('relay reassembles a fragmented text message and forwards it only after the final frame',
    rawFragmented.beforeFinish === 0 && rawFragmented.messages && rawFragmented.messages.length === 1
      && rawFragmented.messages[0] === rawFragmented.expected, JSON.stringify(rawFragmented));

  const relayFlow = await page.evaluate(async ({ port, tokenProto }) => {
    const open = (room) => new Promise((resolve, reject) => {
      const ws = new window.__NativeWebSocket('ws://127.0.0.1:' + port + '/?room=' + encodeURIComponent(room),
        ['aurora-collab', 'aurora-token.' + tokenProto]);
      const got = [];
      ws.onmessage = (e) => { try { got.push(JSON.parse(e.data)); } catch (err) { got.push({ raw: e.data }); } };
      ws.onopen = () => resolve({ ws, got });
      ws.onerror = () => reject(new Error('websocket error for ' + room));
      setTimeout(() => reject(new Error('websocket open timeout')), 5000);
    });
    const a = await open('room-a');
    const b = await open('room-a');
    const c = await open('room-b');
    a.ws.send(JSON.stringify({ type: 'presence', client: 'a', room: 'room-a',
      user: { name: 'A', color: '#123456' }, offset: 1 }));
    await new Promise((r) => setTimeout(r, 180));
    const bGot = b.got.slice();
    const cGot = c.got.slice();
    const beforeBad = b.got.length;
    a.ws.send('not json');
    a.ws.send(JSON.stringify({ type: 'unknown', client: 'a' }));
    a.ws.send(JSON.stringify({ type: 'presence', client: 'a', room: 'room-b', offset: 0 }));
    a.ws.send(JSON.stringify({ type: 'presence', client: '', offset: 0 }));
    await new Promise((r) => setTimeout(r, 180));
    const afterBad = b.got.length;
    const closed = new Promise((resolve) => {
      a.ws.addEventListener('close', (e) => resolve(e.code));
    });
    a.ws.send(JSON.stringify({ type: 'presence', client: 'a', huge: 'x'.repeat(300000) }));
    const closeCode = await Promise.race([closed, new Promise((r) => setTimeout(() => r(null), 2500))]);
    const bState = b.ws.readyState;
    b.ws.close(); c.ws.close();
    return { bGot, cGot, beforeBad, afterBad, closeCode, bState };
  }, { port: relayPort, tokenProto: b64url('relay-secret') });

  check('relay forwards valid JSON only to other peers in the same room',
    relayFlow.bGot.length === 1 && relayFlow.bGot[0].client === 'a'
      && relayFlow.bGot[0].user && relayFlow.bGot[0].user.name === 'A'
      && relayFlow.cGot.length === 0, JSON.stringify(relayFlow));
  check('relay drops invalid JSON, unknown types, mismatched rooms and bad clients',
    relayFlow.afterBad === relayFlow.beforeBad, JSON.stringify(relayFlow));
  check('relay closes an oversized message with code 1009 and keeps other peers open',
    relayFlow.closeCode === 1009 && relayFlow.bState === 1, JSON.stringify(relayFlow));
  check('the relay logs never contain the token',
    !relayLogs.join('').includes('relay-secret'), relayLogs.join('').slice(0, 400));

  const disabledPort = await freePort();
  const disabled = spawn(process.execPath, ['examples/collab-endpoint/server.mjs'], {
    cwd: ROOT, stdio: 'ignore',
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(disabledPort), AURORA_DEMO_COLLAB: '', AURORA_DEMO_ENABLED: '' }
  });
  children.push(disabled);
  const disabledState = await waitFor(async () => {
    try {
      const res = await fetch('http://127.0.0.1:' + disabledPort + '/health');
      return res.status;
    } catch (err) { return 0; }
  }, 'disabled relay response');
  check('relay refuses HTTP requests without its enable flag', disabledState === 403, String(disabledState));
  const disabledUpgrade = await upgradeStatus(disabledPort, '/?room=room-a', {
    Origin: relayOrigin, 'Sec-WebSocket-Protocol': goodProtocols
  });
  check('relay refuses WebSocket upgrades without its enable flag', disabledUpgrade === 403, String(disabledUpgrade));
} catch (err) {
  check('the collaboration protocol test completes without throwing', false,
    err && err.stack ? err.stack : String(err));
} finally {
  for (const child of children) {
    try { child.kill(); } catch (err) {}
  }
  if (browser) await browser.close();
  await new Promise((resolve) => staticServer.close(resolve));
}

console.log(`${ok}/${total} collaboration protocol checks pass`);
process.exit(ok === total ? 0 : 1);
