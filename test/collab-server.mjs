// Reference collaboration server: authentication, room access, durable snapshots, WebSocket
// relay with auth, persistence across restart, logout, rate limits and the original demo mode.
// Self-contained: starts the server on free loopback ports with temporary data folders.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hashPassword } from '../examples/collab-endpoint/auth.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 800) : ''));
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const b64url = (value) => Buffer.from(String(value), 'utf8').toString('base64url');

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

function cleanEnv(extra) {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (/^(AURORA_|HOST$|PORT$|ALLOWED_ORIGIN$)/.test(key)) continue;
    env[key] = value;
  }
  return Object.assign(env, extra);
}

const children = new Set();
function startServer(extra) {
  const child = spawn(process.execPath, ['examples/collab-endpoint/server.mjs'], {
    cwd: ROOT, env: cleanEnv(extra), stdio: ['ignore', 'pipe', 'pipe']
  });
  const logs = [];
  child.stdout.on('data', (chunk) => logs.push(chunk.toString()));
  child.stderr.on('data', (chunk) => logs.push(chunk.toString()));
  children.add(child);
  child.on('exit', () => children.delete(child));
  return { child, logs };
}

async function waitHealth(port, expect = 200) {
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch('http://127.0.0.1:' + port + '/health');
      if (res.status === expect) return res;
    } catch (err) { /* not listening yet */ }
    await sleep(80);
  }
  throw new Error('server on port ' + port + ' did not answer /health with ' + expect);
}

async function request(port, method, requestPath, options = {}) {
  const headers = Object.assign({ Origin: 'http://127.0.0.1:' + port }, options.headers || {});
  if (options.cookie) headers.Cookie = options.cookie;
  let body;
  if (options.json !== undefined) {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
    body = JSON.stringify(options.json);
  } else if (options.body !== undefined) {
    body = options.body;
  }
  const res = await fetch('http://127.0.0.1:' + port + requestPath, { method, headers, body });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (err) { /* not JSON */ }
  const setCookies = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : [res.headers.get('set-cookie') || ''];
  return { status: res.status, headers: res.headers, setCookies, text, json };
}

function cookiePair(res, name) {
  const raw = res.setCookies.find((value) => value.startsWith(name + '='));
  return raw ? raw.split(';')[0] : '';
}
function setCookieRaw(res, name) {
  return res.setCookies.find((value) => value.startsWith(name + '=')) || '';
}

async function login(port, username, password, options = {}) {
  if (options.form) {
    return request(port, 'POST', '/login', {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'username=' + encodeURIComponent(username) + '&password=' + encodeURIComponent(password),
      headersExtra: true
    });
  }
  return request(port, 'POST', '/login', { json: { username, password } });
}

/** Masked client WebSocket frame. */
function clientFrame(opcode, payload = '') {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8');
  let header;
  if (data.length < 126) {
    header = Buffer.from([0x80 | opcode, 0x80 | data.length]);
  } else if (data.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(data.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | 127;
    header.writeUInt32BE(0, 2);
    header.writeUInt32BE(data.length, 6);
  }
  const mask = crypto.randomBytes(4);
  const masked = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i++) masked[i] = data[i] ^ mask[i % 4];
  return Buffer.concat([header, mask, masked]);
}

/**
 * Opens a raw WebSocket and resolves with `{ status }` for a refused handshake or
 * `{ status: 101, api }` with send/close/messages/closed helpers for an accepted one.
 */
function wsOpen(port, options = {}) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, '127.0.0.1');
    const lines = [
      'GET ' + (options.path || '/?room=' + encodeURIComponent(options.room || 'room')) + ' HTTP/1.1',
      'Host: 127.0.0.1:' + port,
      'Upgrade: websocket',
      'Connection: Upgrade',
      'Sec-WebSocket-Version: 13',
      'Sec-WebSocket-Key: ' + crypto.randomBytes(16).toString('base64')
    ];
    const origin = options.origin === undefined ? 'http://127.0.0.1:' + port : options.origin;
    if (origin !== null) lines.push('Origin: ' + origin);
    if (options.protocols && options.protocols.length) lines.push('Sec-WebSocket-Protocol: ' + options.protocols.join(', '));
    if (options.cookie) lines.push('Cookie: ' + options.cookie);
    for (const [name, value] of Object.entries(options.headers || {})) lines.push(name + ': ' + value);
    let buffer = Buffer.alloc(0);
    let opened = false;
    let settled = false;
    let closeResolve = null;
    const api = {
      messages: [],
      sendText: (text) => socket.write(clientFrame(0x1, text)),
      send: (value) => socket.write(clientFrame(0x1, JSON.stringify(value))),
      close: () => socket.destroy(),
      closed: new Promise((resolveClosed) => { closeResolve = resolveClosed; })
    };
    const timer = setTimeout(() => {
      if (!settled) { settled = true; socket.destroy(); reject(new Error('WebSocket handshake timed out')); }
    }, 4000);
    function drain() {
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
        if (opcode === 0x1) {
          const text = payload.toString('utf8');
          let parsed = null;
          try { parsed = JSON.parse(text); } catch (err) { /* keep raw */ }
          api.messages.push(parsed === null ? text : parsed);
        } else if (opcode === 0x8) {
          const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1005;
          const reason = payload.length > 2 ? payload.subarray(2).toString('utf8') : '';
          if (closeResolve) closeResolve({ code, reason });
        }
      }
    }
    socket.on('connect', () => socket.write(lines.join('\r\n') + '\r\n\r\n'));
    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      if (!opened) {
        const end = buffer.indexOf('\r\n\r\n');
        if (end < 0) return;
        const head = buffer.subarray(0, end).toString('latin1');
        buffer = buffer.subarray(end + 4);
        const match = /^HTTP\/1\.1 (\d{3})/.exec(head);
        const status = match ? Number(match[1]) : 0;
        clearTimeout(timer);
        if (status !== 101) {
          if (!settled) { settled = true; socket.destroy(); resolve({ status, head }); }
          return;
        }
        opened = true;
        if (!settled) { settled = true; resolve({ status, api }); }
      }
      drain();
    });
    socket.on('close', () => {
      if (closeResolve) closeResolve({ code: null, reason: 'closed' });
      if (!settled) { settled = true; reject(new Error('WebSocket closed before the handshake')); }
    });
    socket.on('error', (err) => {
      if (!settled) { settled = true; reject(err); }
    });
  });
}

async function waitFor(fn, label, timeoutMs = 4000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const value = await fn();
    if (value) return value;
    await sleep(40);
  }
  throw new Error('timed out waiting for ' + label);
}

function killServer(server) {
  return new Promise((resolve) => {
    if (server.child.exitCode !== null || server.child.killed) return resolve();
    server.child.once('exit', () => resolve());
    server.child.kill();
    setTimeout(() => { try { server.child.kill('SIGKILL'); } catch (err) {} resolve(); }, 2000);
  });
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-collab-test-'));
const sockets = [];
const remember = (result) => { if (result && result.api) sockets.push(result.api); return result; };

try {
  const port = await freePort();
  const origin = 'http://127.0.0.1:' + port;
  const dataDir = path.join(tmpRoot, 'data-main');
  const users = {
    alice: { passwordHash: hashPassword('alice-pass'), role: 'editor', rooms: ['team-*', 'docs'] },
    bob: { password: 'bob-pass', role: 'editor', rooms: ['team-b', 'docs'] },
    admin: { password: 'admin-pass', role: 'admin', rooms: [] },
    bot: { password: 'bot-pass', role: 'editor', rooms: ['docs'], token: 'bot-token-123' }
  };
  const baseEnv = {
    HOST: '127.0.0.1', PORT: String(port), ALLOWED_ORIGIN: origin,
    AURORA_COLLAB_REQUIRE_AUTH: '1',
    AURORA_COLLAB_USERS: JSON.stringify(users),
    AURORA_COLLAB_TOKEN: 'shared-token-456',
    AURORA_COLLAB_ALLOWED_ROOMS: 'shared-*',
    AURORA_COLLAB_DATA: dataDir,
    AURORA_COOKIE_SECURE: '1',
    AURORA_COLLAB_MAX_SNAPSHOT_BYTES: '65536',
    AURORA_COLLAB_LOGIN_RATE_LIMIT: '8',
    AURORA_COLLAB_RATE_LIMIT: '6'
  };
  let server = startServer(baseEnv);
  const health = await waitHealth(port);
  const healthBody = await health.json();

  check('health reports auth required, writable storage and no private details',
    healthBody.ok === true && healthBody.auth === 'required' && healthBody.users === 4
      && healthBody.storage && healthBody.storage.ok === true && healthBody.storage.writable === true,
    JSON.stringify(healthBody));
  const healthText = JSON.stringify(healthBody);
  check('health exposes no usernames, rooms, paths or secrets',
    !healthText.includes('alice') && !healthText.includes('team-') && !healthText.includes(dataDir)
      && !healthText.includes('shared-token'), healthText);

  const unauthSession = await request(port, 'GET', '/session');
  check('GET /session refuses an anonymous request with 401', unauthSession.status === 401, String(unauthSession.status));
  const unauthGet = await request(port, 'GET', '/snapshot?room=team-a');
  const unauthPost = await request(port, 'POST', '/snapshot?room=team-a', { json: { room: 'team-a', baseRev: 0, html: '<p>x</p>' } });
  check('snapshot routes refuse anonymous requests with 401',
    unauthGet.status === 401 && unauthPost.status === 401,
    unauthGet.status + '/' + unauthPost.status);

  const wrongPass = await login(port, 'alice', 'wrong-pass');
  const unknownUser = await login(port, 'nobody', 'whatever');
  check('login refuses a wrong password and an unknown user with 401',
    wrongPass.status === 401 && unknownUser.status === 401,
    wrongPass.status + '/' + unknownUser.status);

  const aliceLogin = await login(port, 'alice', 'alice-pass');
  const aliceCookie = cookiePair(aliceLogin, 'aurora_collab_session');
  const aliceSetCookie = setCookieRaw(aliceLogin, 'aurora_collab_session');
  check('scrypt password hash login succeeds and returns the public user and CSRF token',
    aliceLogin.status === 200 && aliceLogin.json && aliceLogin.json.ok === true
      && aliceLogin.json.user.username === 'alice' && aliceLogin.json.user.role === 'editor'
      && Array.isArray(aliceLogin.json.user.rooms) && /^[a-f0-9]{48}$/.test(aliceLogin.json.csrf || '')
      && !('passwordHash' in aliceLogin.json.user) && !('password' in aliceLogin.json.user),
    JSON.stringify(aliceLogin.json));
  check('the session cookie is HttpOnly, SameSite=Lax, Secure when forced and scoped to /',
    /^[a-f0-9]{64}$/.test(aliceCookie.split('=')[1] || '')
      && /HttpOnly/i.test(aliceSetCookie) && /SameSite=Lax/i.test(aliceSetCookie)
      && /Path=\//.test(aliceSetCookie) && /Secure/i.test(aliceSetCookie),
    aliceSetCookie);
  const aliceSession = await request(port, 'GET', '/session', { cookie: aliceCookie });
  check('a logged-in session returns the same user and CSRF token',
    aliceSession.status === 200 && aliceSession.json.user.username === 'alice'
      && aliceSession.json.csrf === aliceLogin.json.csrf && aliceSession.json.auth === 'session',
    JSON.stringify(aliceSession.json));

  const bobLogin = await login(port, 'bob', 'bob-pass');
  const bobCookie = cookiePair(bobLogin, 'aurora_collab_session');
  const botLogin = await login(port, 'bot', 'bot-pass', { form: true });
  const botCookie = cookiePair(botLogin, 'aurora_collab_session');
  const adminLogin = await login(port, 'admin', 'admin-pass');
  const adminCookie = cookiePair(adminLogin, 'aurora_collab_session');
  check('form-encoded login works for the bot account and the admin login succeeds',
    bobLogin.status === 200 && botLogin.status === 200 && botLogin.json.user.username === 'bot'
      && adminLogin.status === 200 && adminLogin.json.user.role === 'admin',
    [bobLogin.status, botLogin.status, adminLogin.status].join('/'));

  const badBearer = await request(port, 'GET', '/snapshot?room=docs', { headers: { Authorization: 'Bearer wrong-token' } });
  const botTokenGet = await request(port, 'GET', '/snapshot?room=docs', { headers: { Authorization: 'Bearer bot-token-123' } });
  const sharedAllowed = await request(port, 'GET', '/snapshot?room=shared-room', { headers: { Authorization: 'Bearer shared-token-456' } });
  const sharedForbidden = await request(port, 'GET', '/snapshot?room=team-a', { headers: { Authorization: 'Bearer shared-token-456' } });
  check('Bearer auth checks the token and the room allow list',
    badBearer.status === 401 && botTokenGet.status === 404 && sharedAllowed.status === 404 && sharedForbidden.status === 403,
    [badBearer.status, botTokenGet.status, sharedAllowed.status, sharedForbidden.status].join('/'));

  const wsUnauth = await wsOpen(port, { room: 'docs' });
  const wsAlice = remember(await wsOpen(port, { room: 'team-a', cookie: aliceCookie }));
  const wsAliceForbidden = await wsOpen(port, { room: 'secret-room', cookie: aliceCookie });
  const wsBobForbidden = await wsOpen(port, { room: 'team-a', cookie: bobCookie });
  const wsBotBearer = remember(await wsOpen(port, { room: 'docs', headers: { Authorization: 'Bearer bot-token-123' } }));
  const wsBotProto = remember(await wsOpen(port, { room: 'docs', protocols: ['aurora-collab', 'aurora-token.' + b64url('bot-token-123')] }));
  const wsShared = remember(await wsOpen(port, { room: 'shared-room', protocols: ['aurora-collab', 'aurora-token.' + b64url('shared-token-456')] }));
  const wsSharedForbidden = await wsOpen(port, { room: 'team-a', protocols: ['aurora-collab', 'aurora-token.' + b64url('shared-token-456')] });
  const wsAdmin = remember(await wsOpen(port, { room: 'secret-room', cookie: adminCookie }));
  const wsAdminTeamA = remember(await wsOpen(port, { room: 'team-a', cookie: adminCookie }));
  const wsBob = remember(await wsOpen(port, { room: 'team-b', cookie: bobCookie }));
  const wsBadBearer = await wsOpen(port, { room: 'docs', headers: { Authorization: 'Bearer nope' } });
  check('WebSocket upgrades require a session, Bearer token or subprotocol token',
    wsUnauth.status === 401 && wsBadBearer.status === 401 && wsBotBearer.status === 101 && wsBotProto.status === 101,
    [wsUnauth.status, wsBadBearer.status, wsBotBearer.status, wsBotProto.status].join('/'));
  check('WebSocket rooms are limited to the account allow list, while admins may use every room',
    wsAlice.status === 101 && wsAliceForbidden.status === 403 && wsBobForbidden.status === 403
      && wsAdmin.status === 101 && wsShared.status === 101 && wsSharedForbidden.status === 403,
    [wsAlice.status, wsAliceForbidden.status, wsBobForbidden.status, wsAdmin.status, wsShared.status, wsSharedForbidden.status].join('/'));

  wsAlice.api.send({ type: 'presence', client: 'alice-client', room: 'team-a', user: { name: 'Alice', color: '#123456' }, offset: 1 });
  await waitFor(() => wsAdminTeamA.api.messages.length > 0, 'alice message on admin team-a socket');
  await sleep(120);
  check('authenticated WebSocket peers in one room exchange messages and other rooms do not receive them',
    wsAdminTeamA.api.messages.length === 1 && wsAdminTeamA.api.messages[0].client === 'alice-client'
      && wsBob.api.messages.length === 0
      && !wsAdmin.api.messages.some((m) => m.client === 'alice-client'),
    JSON.stringify({ adminA: wsAdminTeamA.api.messages, bob: wsBob.api.messages }));
  wsAdminTeamA.api.send({ type: 'presence', client: 'admin-client', room: 'team-a', user: { name: 'Admin', color: '#654321' }, offset: 0 });
  await waitFor(() => wsAlice.api.messages.some((m) => m.client === 'admin-client'), 'admin message on alice socket');
  check('the relay works in both directions for authenticated peers', true);

  const aliceNoSnap = await request(port, 'GET', '/snapshot?room=team-a', { cookie: aliceCookie });
  check('a room with no snapshot answers 404', aliceNoSnap.status === 404, String(aliceNoSnap.status));

  const hostile = '<p>Hello</p><script>alert(1)</script><a href="javascript:alert(1)">bad</a>'
    + '<img src="x" onerror="alert(2)"><style>p{color:red}</style>';
  const aliceCsrf = { 'X-Aurora-CSRF': aliceLogin.json.csrf };
  const sessionNoCsrf = await request(port, 'POST', '/snapshot?room=team-a', {
    cookie: aliceCookie, json: { room: 'team-a', baseRev: 0, rev: 1, html: '<p>No token</p>' }
  });
  check('a cookie-session snapshot write requires the CSRF token',
    sessionNoCsrf.status === 403, String(sessionNoCsrf.status));
  const noOrigin = await request(port, 'POST', '/snapshot?room=team-a', {
    cookie: aliceCookie, headers: { Origin: '' },
    json: { room: 'team-a', baseRev: 0, rev: 1, html: '<p>No origin</p>' }
  });
  check('a write without an Origin header is refused with 403', noOrigin.status === 403, String(noOrigin.status));
  const save1 = await request(port, 'POST', '/snapshot?room=team-a', {
    cookie: aliceCookie, headers: aliceCsrf,
    json: { room: 'team-a', baseRev: 0, rev: 1, html: hostile, markup: 'html', client: 'alice-client' }
  });
  const get1 = await request(port, 'GET', '/snapshot?room=team-a', { cookie: aliceCookie });
  check('a snapshot is stored with revision 1 and its HTML is sanitised before storage',
    save1.status === 200 && save1.json.ok === true && save1.json.rev === 1 && save1.json.markup === 'html'
      && save1.json.sanitized === true && get1.status === 200 && get1.json.rev === 1
      && /Hello/.test(get1.json.html) && !/<script|javascript:|onerror|<style/i.test(get1.json.html),
    JSON.stringify({ save: save1.json, get: get1.json }));

  const conflict = await request(port, 'POST', '/snapshot?room=team-a', {
    cookie: aliceCookie, headers: aliceCsrf, json: { room: 'team-a', baseRev: 0, html: '<p>Stale write</p>' }
  });
  check('a stale baseRev answers 409 with the current snapshot and keeps it unchanged',
    conflict.status === 409 && conflict.json.ok === false && conflict.json.error === 'conflict'
      && conflict.json.rev === 1 && conflict.json.markup === 'html' && /Hello/.test(conflict.json.html || ''),
    JSON.stringify(conflict.json));

  const save2 = await request(port, 'POST', '/snapshot?room=team-a', {
    cookie: aliceCookie, headers: aliceCsrf, json: { room: 'team-a', baseRev: 1, rev: 2, html: '<p>Second</p>', markup: 'html' }
  });
  const get2 = await request(port, 'GET', '/snapshot?room=team-a', { cookie: aliceCookie });
  check('a matching baseRev accepts the next revision',
    save2.status === 200 && save2.json.rev === 2 && get2.json.rev === 2 && get2.json.html === '<p>Second</p>',
    JSON.stringify({ save: save2.json, get: get2.json }));

  const bobTeamB = await request(port, 'GET', '/snapshot?room=team-b', { cookie: bobCookie });
  const bobTeamA = await request(port, 'GET', '/snapshot?room=team-a', { cookie: bobCookie });
  const adminTeamA = await request(port, 'GET', '/snapshot?room=team-a', { cookie: adminCookie });
  const aliceSecret = await request(port, 'POST', '/snapshot?room=secret-room', {
    cookie: aliceCookie, headers: aliceCsrf, json: { room: 'secret-room', baseRev: 0, html: '<p>No</p>' }
  });
  check('snapshot rooms are isolated per account and admins may read any room',
    bobTeamB.status === 404 && bobTeamA.status === 403 && adminTeamA.status === 200
      && adminTeamA.json.rev === 2 && aliceSecret.status === 403,
    [bobTeamB.status, bobTeamA.status, adminTeamA.status, aliceSecret.status].join('/'));

  const badMarkup = await request(port, 'POST', '/snapshot?room=team-a', {
    cookie: aliceCookie, headers: aliceCsrf, json: { room: 'team-a', baseRev: 2, html: '<p>x</p>', markup: 'bogus' }
  });
  const tooLarge = await request(port, 'POST', '/snapshot?room=team-a', {
    cookie: aliceCookie, headers: aliceCsrf, json: { room: 'team-a', baseRev: 2, html: '<p>' + 'x'.repeat(70000) + '</p>' }
  });
  const roomMismatch = await request(port, 'POST', '/snapshot?room=team-a', {
    cookie: aliceCookie, headers: aliceCsrf, json: { room: 'team-b', baseRev: 2, html: '<p>x</p>' }
  });
  check('snapshot input validation refuses unknown profiles, oversized HTML and mismatched rooms',
    badMarkup.status === 400 && tooLarge.status === 413 && roomMismatch.status === 400,
    [badMarkup.status, tooLarge.status, roomMismatch.status].join('/'));

  const foreignOrigin = await request(port, 'POST', '/snapshot?room=team-a', {
    cookie: aliceCookie, headers: { Origin: 'http://evil.example', 'X-Aurora-CSRF': aliceLogin.json.csrf },
    json: { room: 'team-a', baseRev: 2, html: '<p>Cross site</p>' }
  });
  const crossSite = await request(port, 'POST', '/snapshot?room=team-a', {
    cookie: aliceCookie, headers: { 'Sec-Fetch-Site': 'cross-site', 'X-Aurora-CSRF': aliceLogin.json.csrf },
    json: { room: 'team-a', baseRev: 2, html: '<p>Cross site</p>' }
  });
  check('snapshot writes refuse a foreign Origin and a cross-site Fetch Metadata request',
    foreignOrigin.status === 403 && crossSite.status === 403,
    foreignOrigin.status + '/' + crossSite.status);

  const snapshotDir = path.join(dataDir, 'snapshots');
  const snapshotFiles = fs.existsSync(snapshotDir)
    ? fs.readdirSync(snapshotDir).filter((name) => name.endsWith('.json')) : [];
  const mode = (file) => fs.statSync(file).mode & 0o777;
  check('snapshots are stored as private files in a private folder',
    snapshotFiles.length === 1 && mode(snapshotDir) === 0o700 && mode(path.join(snapshotDir, snapshotFiles[0])) === 0o600,
    JSON.stringify({ files: snapshotFiles, dirMode: fs.existsSync(snapshotDir) ? mode(snapshotDir).toString(8) : null }));

  const logoutNoCsrf = await request(port, 'POST', '/logout', { cookie: bobCookie });
  const logout = await request(port, 'POST', '/logout', {
    cookie: bobCookie, headers: { 'X-Aurora-CSRF': bobLogin.json.csrf }
  });
  const bobSessionAfter = await request(port, 'GET', '/session', { cookie: bobCookie });
  const bobClosed = await Promise.race([wsBob.api.closed, sleep(1500).then(() => null)]);
  check('logout requires CSRF, clears the cookie, ends the session and closes its WebSocket',
    logoutNoCsrf.status === 403 && logout.status === 200
      && /Max-Age=0/.test(setCookieRaw(logout, 'aurora_collab_session'))
      && bobSessionAfter.status === 401 && bobClosed && bobClosed.code === 1008,
    JSON.stringify({ noCsrf: logoutNoCsrf.status, logout: logout.status, after: bobSessionAfter.status, closed: bobClosed }));

  // Restart on the same data folder: snapshots persist and sessions do not.
  const logs1 = server.logs.join('');
  await killServer(server);
  const oldAliceSession = await request(port, 'GET', '/session', { cookie: aliceCookie }).catch(() => ({ status: 0 }));
  check('the old session is gone after restart', oldAliceSession.status === 0 || oldAliceSession.status === 401,
    String(oldAliceSession.status));
  server = startServer(baseEnv);
  await waitHealth(port);
  const adminLogin2 = await login(port, 'admin', 'admin-pass');
  const adminCookie2 = cookiePair(adminLogin2, 'aurora_collab_session');
  const persisted = await request(port, 'GET', '/snapshot?room=team-a', { cookie: adminCookie2 });
  check('a snapshot survives a server restart on the same data folder',
    persisted.status === 200 && persisted.json.rev === 2 && persisted.json.html === '<p>Second</p>',
    JSON.stringify(persisted.json));

  // Rate limit snapshots after restart (limit 6 per window, fresh buckets).
  let lastWrite = null;
  let rateLimitedWrite = null;
  for (let i = 0; i < 7; i++) {
    const res = await request(port, 'POST', '/snapshot?room=team-a', {
      cookie: adminCookie2, headers: { 'X-Aurora-CSRF': adminLogin2.json.csrf },
      json: { room: 'team-a', baseRev: persisted.json.rev + i, html: '<p>Write ' + i + '</p>' }
    });
    if (res.status === 429) { rateLimitedWrite = res; break; }
    lastWrite = res;
  }
  check('snapshot writes are rate limited with 429 and Retry-After',
    !!rateLimitedWrite && rateLimitedWrite.headers.get('retry-after')
      && lastWrite && lastWrite.status === 200,
    JSON.stringify({ last: lastWrite && lastWrite.status, limited: rateLimitedWrite && rateLimitedWrite.status }));

  // Login rate limit on the restarted server (limit 8: one good login already used).
  for (let i = 0; i < 7; i++) await login(port, 'alice', 'bad-password');
  const loginLimited = await login(port, 'alice', 'bad-password');
  check('login attempts are rate limited with 429 and Retry-After',
    loginLimited.status === 429 && !!loginLimited.headers.get('retry-after'),
    loginLimited.status + ' ' + loginLimited.headers.get('retry-after'));
  check('server logs never contain passwords, password hashes or tokens',
    !logs1.includes('alice-pass') && !logs1.includes('bot-token-123')
      && !logs1.includes('shared-token-456') && !logs1.includes('scrypt$'),
    logs1.slice(0, 400));
  await killServer(server);

  // Demo mode without authentication stays backwards compatible.
  const demoPort = await freePort();
  const demoDir = path.join(tmpRoot, 'data-demo');
  const demo = startServer({
    HOST: '127.0.0.1', PORT: String(demoPort), ALLOWED_ORIGIN: 'http://127.0.0.1:' + demoPort,
    AURORA_DEMO_COLLAB: '1', AURORA_COLLAB_DATA: demoDir
  });
  const demoHealth = await (await waitHealth(demoPort)).json();
  const demoWs = remember(await wsOpen(demoPort, { room: 'demo-room' }));
  const demoPost = await request(demoPort, 'POST', '/snapshot?room=demo-room', {
    json: { room: 'demo-room', baseRev: 0, html: '<p>Demo</p>' }
  });
  const demoGet = await request(demoPort, 'GET', '/snapshot?room=demo-room');
  check('demo mode without auth accepts sockets and snapshots like the original relay',
    demoHealth.auth === 'demo' && demoWs.status === 101 && demoPost.status === 200
      && demoPost.json.rev === 1 && demoGet.status === 200 && demoGet.json.html === '<p>Demo</p>',
    JSON.stringify({ health: demoHealth, ws: demoWs.status, post: demoPost.json, get: demoGet.json }));
  await killServer(demo);

  // Without the demo flag or authentication, the server refuses everything.
  const offPort = await freePort();
  const off = startServer({ HOST: '127.0.0.1', PORT: String(offPort) });
  const offHealth = await (await waitHealth(offPort, 403)).json();
  const offWs = await wsOpen(offPort, { room: 'room' });
  check('without auth or the demo flag, HTTP and WebSocket requests answer 403',
    offHealth.ok === false && offWs.status === 403, offHealth.error + ' / ' + offWs.status);
  await killServer(off);
} catch (err) {
  check('the collaboration server test completes without throwing', false, err && err.stack ? err.stack : String(err));
} finally {
  for (const api of sockets) { try { api.close(); } catch (err) {} }
  for (const child of Array.from(children)) { try { child.kill(); } catch (err) {} }
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}

console.log(ok + '/' + total + ' collaboration server checks pass');
process.exit(ok === total ? 0 : 1);
