#!/usr/bin/env node
/**
 * Reference collaboration server for the AuroraDocs collaboration plugin.
 *
 * This is a small, dependency-free server (Node 22, no `ws` package). It serves two related
 * roles in one process:
 *
 *   1. A WebSocket relay on `/?room=<name>`. It accepts WebSocket connections, checks the Origin
 *      header and authentication, validates JSON messages, then relays valid messages to the other
 *      sockets in the same room.
 *   2. A durable snapshot endpoint on `/snapshot?room=<name>` (also `/api/snapshot`):
 *      GET returns `{ html, rev, markup }`, POST stores a sanitised document with revision
 *      conflict checks (`baseRev`). Snapshots are written atomically to files and survive restart.
 *
 *   AURORA_DEMO_COLLAB=1 node examples/collab-endpoint/server.mjs
 *   # open examples/collab.html with pluginOptions.collab = { room: 'docs', url: 'ws://127.0.0.1:8097/' }
 *
 * Authentication is off in demo mode. Turn it on with AURORA_COLLAB_REQUIRE_AUTH=1 or with a
 * users map (AURORA_COLLAB_USERS / AURORA_COLLAB_USERS_FILE): the relay and snapshot routes then
 * require a login session cookie or a Bearer / subprotocol token, and room access is checked per
 * room. See README.md for the full contract and deployment checklist.
 */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatMarkup } from '../../server/render.mjs';
import { SECURITY_HEADERS, JSON_CSP } from '../../scripts/security-headers.mjs';
import {
  hashPassword, verifyPassword, isLoopbackHost, validRoom, parseUsers, parseRoomPatterns,
  roomAllowed, publicUser, timingEqual
} from './auth.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HOST = (process.env.HOST || '127.0.0.1').trim();
const PORT = Number(process.env.PORT || 8097);
const ALLOWED_ORIGIN = (process.env.ALLOWED_ORIGIN || '').trim().replace(/\/$/, '');
const MAX_MESSAGE_BYTES = 256 * 1024;
const MAX_CLIENTS = 200;
const MAX_ROOM_CLIENTS = 50;
const MAX_CLIENT_ID = 128;
const MAX_LOGIN_BYTES = intEnv('AURORA_COLLAB_MAX_LOGIN_BYTES', 16 * 1024);
const MAX_SNAPSHOT_BYTES = intEnv('AURORA_COLLAB_MAX_SNAPSHOT_BYTES', 2 * 1024 * 1024);
const MAX_SNAPSHOT_BODY_BYTES = MAX_SNAPSHOT_BYTES + 128 * 1024;
const RATE_WINDOW_MS = intEnv('AURORA_COLLAB_RATE_WINDOW_MS', 60_000);
const LOGIN_RATE_LIMIT = intEnv('AURORA_COLLAB_LOGIN_RATE_LIMIT', 10);
const WRITE_RATE_LIMIT = intEnv('AURORA_COLLAB_RATE_LIMIT', 60);
const SESSION_TTL_MS = intEnv('AURORA_COLLAB_SESSION_TTL_MIN', 720) * 60_000;
const COOKIE_NAME = 'aurora_collab_session';
const COOKIE_SECURE_FORCED = process.env.AURORA_COOKIE_SECURE === '1';
const REQUIRE_AUTH = process.env.AURORA_COLLAB_REQUIRE_AUTH === '1';
const MARKUP_PROFILES = new Set(['html', 'plain', 'email']);
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const ALLOWED_TYPES = new Set(['hello', 'presence', 'markup', 'patch', 'request', 'snapshot']);
// A fixed scrypt hash gives an unknown username the same password-check cost as a known one.
const DUMMY_ENTRY = { passwordHash: hashPassword('aurora-collab-dummy-password') };
const STATUS = {
  400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found',
  405: 'Method Not Allowed', 409: 'Conflict', 413: 'Payload Too Large', 415: 'Unsupported Media Type',
  426: 'Upgrade Required', 429: 'Too Many Requests', 500: 'Internal Server Error',
  503: 'Service Unavailable'
};

function intEnv(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

function normalizePath(value) {
  let p = String(value).replace(/\\/g, '/');
  let prefix = '';
  if (/^[A-Za-z]:\//.test(p)) { prefix = p.slice(0, 2).toUpperCase() + '/'; p = p.slice(3); }
  else if (p.startsWith('/')) { prefix = '/'; p = p.replace(/^\/+/, ''); }
  const parts = [];
  for (const part of p.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') { parts.pop(); continue; }
    parts.push(part);
  }
  return (prefix + parts.join('/')).replace(/\/+$/, '') || (prefix === '/' ? '/' : '.');
}
function outsideProject(dir) {
  const root = normalizePath(fs.realpathSync(ROOT));
  const target = normalizePath(dir);
  if (root === '/') return false;
  return target !== root && !target.startsWith(root + '/');
}
function resolveDataDir() {
  const configured = (process.env.AURORA_COLLAB_DATA || '').trim();
  let dir;
  if (configured) {
    if (!path.isAbsolute(configured)) throw new Error('AURORA_COLLAB_DATA must be an absolute path');
    const resolved = path.resolve(configured);
    let checked = resolved;
    if (!fs.existsSync(checked)) {
      const parent = fs.existsSync(path.dirname(checked)) ? fs.realpathSync(path.dirname(checked)) : path.dirname(checked);
      checked = path.join(parent, path.basename(checked));
    } else checked = fs.realpathSync(checked);
    dir = normalizePath(checked);
    if (!outsideProject(dir)) throw new Error('AURORA_COLLAB_DATA must be outside the project web root');
    return dir;
  }
  dir = path.join(os.tmpdir(), 'aurora-collab-data-' + crypto.createHash('sha256').update(ROOT).digest('hex').slice(0, 12));
  if (!outsideProject(dir)) throw new Error('The default data directory must be outside the project web root');
  return dir;
}
function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  try { fs.chmodSync(dir, 0o700); } catch (err) { /* best effort where POSIX modes exist */ }
}

if (!isLoopbackHost(HOST) && process.env.AURORA_DEMO_ALLOW_REMOTE !== '1') {
  console.error('AuroraDocs collaboration server refuses to listen on non-loopback HOST=' + HOST
    + '. Set AURORA_DEMO_ALLOW_REMOTE=1 only behind your own access control.');
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Accounts, tokens and room policy
// ---------------------------------------------------------------------------
let USERS = new Map();
try {
  let raw = '';
  const usersFile = (process.env.AURORA_COLLAB_USERS_FILE || '').trim();
  if (usersFile) raw = fs.readFileSync(usersFile, 'utf8');
  else if (process.env.AURORA_COLLAB_USERS) raw = process.env.AURORA_COLLAB_USERS;
  if (raw) USERS = parseUsers(raw);
} catch (err) {
  console.error('collab server: cannot read collaboration users: ' + err.message);
  process.exit(1);
}
const TOKEN = (process.env.AURORA_COLLAB_TOKEN || '').trim();
const SHARED_TOKEN_ROOMS = parseRoomPatterns(process.env.AURORA_COLLAB_ALLOWED_ROOMS) || ['*'];
const AUTH_CONFIGURED = REQUIRE_AUTH || USERS.size > 0;
if (REQUIRE_AUTH && USERS.size === 0 && !TOKEN) {
  console.error('collab server: AURORA_COLLAB_REQUIRE_AUTH=1 needs a users map or AURORA_COLLAB_TOKEN.');
  process.exit(1);
}
// Without authentication configured, the relay keeps its original demo gate.
const ENABLED = AUTH_CONFIGURED || process.env.AURORA_DEMO_COLLAB === '1' || process.env.AURORA_DEMO_ENABLED === '1';

let DATA_DIR = null;
let SNAPSHOTS_DIR = null;
if (ENABLED) {
  try {
    DATA_DIR = resolveDataDir();
    SNAPSHOTS_DIR = path.join(DATA_DIR, 'snapshots');
    ensureDir(DATA_DIR);
    ensureDir(SNAPSHOTS_DIR);
  } catch (err) {
    console.error('collab server: storage is not usable: ' + err.message);
    process.exit(1);
  }
}

function storageStatus() {
  if (!DATA_DIR || !SNAPSHOTS_DIR) return { ok: false, writable: false };
  try {
    fs.accessSync(SNAPSHOTS_DIR, fs.constants.R_OK | fs.constants.W_OK);
    return { ok: true, writable: true };
  } catch (err) {
    return { ok: false, writable: false };
  }
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------
function sendJson(res, status, body, headers) {
  if (res.writableEnded) return;
  const text = JSON.stringify(body);
  res.writeHead(status, Object.assign({
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Security-Policy': JSON_CSP,
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(text)
  }, headers || {}));
  res.end(text);
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function parseCookies(req) {
  const result = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    let value = part.slice(index + 1).trim();
    try { value = decodeURIComponent(value); } catch (err) { /* keep raw */ }
    if (key) result[key] = value;
  }
  return result;
}

function requestProto(req) {
  const forwarded = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (forwarded === 'https' || forwarded === 'http') return forwarded;
  return req.socket.encrypted ? 'https' : 'http';
}
function expectedOrigin(req) {
  return ALLOWED_ORIGIN || requestProto(req) + '://' + (req.headers.host || '127.0.0.1:' + PORT);
}
function originAllowed(req) {
  if (String(req.headers['sec-fetch-site'] || '').toLowerCase() === 'cross-site') return false;
  // Writes must carry an Origin: browsers always send it, and a scripted client can opt in.
  const origin = req.headers.origin;
  if (!origin) return false;
  return String(origin).replace(/\/$/, '') === expectedOrigin(req);
}
function cookieSecure(req) {
  return COOKIE_SECURE_FORCED || requestProto(req) === 'https';
}
function sessionCookie(req, sid, clear) {
  let value = COOKIE_NAME + '=' + (clear ? '' : sid) + '; Path=/; HttpOnly; SameSite=Lax';
  value += clear ? '; Max-Age=0' : '; Max-Age=' + Math.floor(SESSION_TTL_MS / 1000);
  if (cookieSecure(req)) value += '; Secure';
  return value;
}

async function readBody(req, cap) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > cap) throw new HttpError(413, 'Request body is too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function parseFormOrJson(text, contentType) {
  const type = String(contentType || '').toLowerCase();
  if (type.includes('application/x-www-form-urlencoded')) {
    const params = new URLSearchParams(text);
    const out = {};
    for (const [key, value] of params) if (!(key in out)) out[key] = value;
    return out;
  }
  try {
    const data = JSON.parse(text || '{}');
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('object expected');
    return data;
  } catch (err) {
    if (type.includes('json')) throw new HttpError(400, 'Invalid JSON body');
    // A bare form post with no Content-Type is common from curl; accept it.
    const params = new URLSearchParams(text);
    const out = {};
    for (const [key, value] of params) if (!(key in out)) out[key] = value;
    return out;
  }
}

async function readJsonOrForm(req, cap) {
  const body = await readBody(req, cap);
  return parseFormOrJson(body.toString('utf8'), req.headers['content-type']);
}

// ---------------------------------------------------------------------------
// Sessions and rate limits
// ---------------------------------------------------------------------------
const sessions = new Map();
const rateBuckets = new Map();

function currentSession(req) {
  const sid = parseCookies(req)[COOKIE_NAME];
  if (!sid || !/^[a-f0-9]{64}$/.test(sid)) return null;
  const session = sessions.get(sid);
  if (!session) return null;
  if (session.expires <= Date.now()) { sessions.delete(sid); return null; }
  return Object.assign({ sid }, session);
}

function pruneSessions() {
  const now = Date.now();
  for (const [sid, session] of sessions) if (session.expires <= now) sessions.delete(sid);
}

function clientIp(req) {
  return String(req.socket && req.socket.remoteAddress || 'unknown');
}

/** Records one attempt and returns 0 when allowed, or the seconds to wait. */
function rateCheck(req, bucketName, limit) {
  const key = bucketName + ':' + clientIp(req);
  const now = Date.now();
  const cutoff = now - RATE_WINDOW_MS;
  let hits = (rateBuckets.get(key) || []).filter((time) => time > cutoff);
  if (hits.length >= limit) {
    rateBuckets.set(key, hits);
    const retryMs = Math.max(1000, RATE_WINDOW_MS - (now - hits[0]));
    return Math.ceil(retryMs / 1000);
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  if (rateBuckets.size > 4096) {
    for (const [k, list] of rateBuckets) {
      if (!list.some((time) => time > cutoff)) rateBuckets.delete(k);
    }
  }
  return 0;
}

function enforceRate(req, res, bucketName, limit) {
  const retry = rateCheck(req, bucketName, limit);
  if (retry > 0) {
    sendJson(res, 429, { ok: false, error: 'Too many requests; try again later' }, { 'Retry-After': String(retry) });
    return false;
  }
  return true;
}

function bearerToken(req) {
  const match = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization || ''));
  return match ? match[1].trim() : null;
}

function userPrincipal(entry, kind) {
  const principal = publicUser(entry);
  principal.kind = kind;
  return principal;
}

function tokenPrincipal(tokenValue) {
  if (!tokenValue) return null;
  if (TOKEN && timingEqual(tokenValue, TOKEN)) {
    return { kind: 'token', username: 'token', role: 'editor', rooms: SHARED_TOKEN_ROOMS.slice() };
  }
  for (const entry of USERS.values()) {
    if (entry.token && timingEqual(tokenValue, entry.token)) return userPrincipal(entry, 'token');
  }
  return null;
}

/** Resolves the caller from a session cookie or Bearer token. Null when not authenticated. */
function authenticateHttp(req) {
  if (!AUTH_CONFIGURED) {
    if (TOKEN) return tokenPrincipal(bearerToken(req));
    return { kind: 'demo', username: 'demo', role: 'admin', rooms: ['*'] };
  }
  const session = currentSession(req);
  if (session) {
    const entry = USERS.get(session.username);
    if (!entry) return null;
    const principal = userPrincipal(entry, 'session');
    principal.sid = session.sid;
    principal.csrf = session.csrf;
    return principal;
  }
  return tokenPrincipal(bearerToken(req));
}

// ---------------------------------------------------------------------------
// Durable snapshot store (atomic JSON files, one queue per room)
// ---------------------------------------------------------------------------
const roomQueues = new Map();
function withRoomQueue(room, task) {
  const previous = roomQueues.get(room) || Promise.resolve();
  const run = previous.then(task, task);
  const tail = run.catch(() => {});
  roomQueues.set(room, tail);
  tail.then(() => { if (roomQueues.get(room) === tail) roomQueues.delete(room); });
  return run;
}

function snapshotPath(room) {
  return path.join(SNAPSHOTS_DIR, crypto.createHash('sha256').update(room).digest('hex') + '.json');
}

function readSnapshot(room) {
  let text;
  try {
    text = fs.readFileSync(snapshotPath(room), 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return null;
  }
  if (!data || typeof data.html !== 'string' || !Number.isInteger(data.rev) || data.rev < 0
      || !MARKUP_PROFILES.has(data.markup)) {
    return null;
  }
  return data;
}

function writeSnapshot(room, record) {
  const file = snapshotPath(room);
  const tmp = file + '.' + process.pid + '.' + crypto.randomBytes(4).toString('hex') + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(record), { mode: 0o600 });
  try { fs.chmodSync(tmp, 0o600); } catch (err) { /* best effort */ }
  fs.renameSync(tmp, file);
  try { fs.chmodSync(file, 0o600); } catch (err) { /* best effort */ }
}

// ---------------------------------------------------------------------------
// Request routes
// ---------------------------------------------------------------------------
async function handleLogin(req, res) {
  if (USERS.size === 0) {
    sendJson(res, 403, { ok: false, error: 'Login is not configured: set AURORA_COLLAB_USERS or AURORA_COLLAB_USERS_FILE' });
    return;
  }
  if (!enforceRate(req, res, 'login', LOGIN_RATE_LIMIT)) return;
  const data = await readJsonOrForm(req, MAX_LOGIN_BYTES);
  const username = typeof data.username === 'string' ? data.username.trim() : '';
  const password = typeof data.password === 'string' ? data.password : '';
  const entry = username ? USERS.get(username) : null;
  const ok = verifyPassword(password, entry || DUMMY_ENTRY) && !!entry;
  if (!ok) {
    sendJson(res, 401, { ok: false, error: 'Invalid credentials' });
    return;
  }
  pruneSessions();
  const sid = crypto.randomBytes(32).toString('hex');
  const csrf = crypto.randomBytes(24).toString('hex');
  sessions.set(sid, { username: entry.username, csrf, expires: Date.now() + SESSION_TTL_MS, created: Date.now() });
  sendJson(res, 200, { ok: true, user: publicUser(entry), csrf }, {
    'Set-Cookie': sessionCookie(req, sid, false)
  });
}

async function handleLogout(req, res) {
  if (!AUTH_CONFIGURED || USERS.size === 0) {
    sendJson(res, 403, { ok: false, error: 'Session login is not configured' });
    return;
  }
  const session = currentSession(req);
  if (!session) {
    sendJson(res, 401, { ok: false, error: 'Authentication required' });
    return;
  }
  let data = {};
  try {
    data = await readJsonOrForm(req, MAX_LOGIN_BYTES);
  } catch (err) {
    // A logout with no body or a malformed body still needs the header token.
    if (!(err instanceof HttpError) || err.status !== 413) data = {};
    else throw err;
  }
  const sent = String(req.headers['x-aurora-csrf'] || data._csrf || '');
  if (!sent || !timingEqual(sent, session.csrf)) {
    sendJson(res, 403, { ok: false, error: 'CSRF token is missing or invalid' });
    return;
  }
  sessions.delete(session.sid);
  for (const client of Array.from(clients)) {
    if (client.sid && client.sid === session.sid) closeClient(client, 1008, 'Session ended');
  }
  sendJson(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '', true) });
}

async function handleSnapshot(req, res, url, method) {
  const room = validRoom(url.searchParams.get('room'));
  if (!room) {
    sendJson(res, 400, { ok: false, error: 'A room query parameter is required (1 to 128 characters)' });
    return;
  }
  const principal = authenticateHttp(req);
  if (!principal) {
    sendJson(res, 401, { ok: false, error: 'Authentication required' });
    return;
  }
  if (!roomAllowed(principal, room)) {
    sendJson(res, 403, { ok: false, error: 'Room is not allowed for this account' });
    return;
  }
  if (method === 'GET' || method === 'HEAD') {
    const record = await withRoomQueue(room, () => readSnapshot(room));
    if (!record) {
      sendJson(res, 404, { ok: false, error: 'No snapshot for this room' });
      return;
    }
    sendJson(res, 200, {
      ok: true, room, rev: record.rev, html: record.html, markup: record.markup,
      updated: record.updated || null, updatedBy: record.updatedBy || null
    });
    return;
  }
  if (method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Use GET or POST' }, { Allow: 'GET, POST' });
    return;
  }
  const body = await readBody(req, MAX_SNAPSHOT_BODY_BYTES);
  let data;
  try {
    data = JSON.parse(body.toString('utf8') || '{}');
  } catch (err) {
    sendJson(res, 400, { ok: false, error: 'Invalid JSON body' });
    return;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    sendJson(res, 400, { ok: false, error: 'JSON object expected' });
    return;
  }
  if (data.room !== undefined && data.room !== room) {
    sendJson(res, 400, { ok: false, error: 'Body room does not match the query room' });
    return;
  }
  if (principal.kind === 'session') {
    const sent = String(req.headers['x-aurora-csrf'] || data._csrf || data.csrf || '');
    if (!sent || !timingEqual(sent, principal.csrf)) {
      sendJson(res, 403, { ok: false, error: 'CSRF token is missing or invalid' });
      return;
    }
  }
  if (!enforceRate(req, res, 'snapshot', WRITE_RATE_LIMIT)) return;
  const markup = data.markup === undefined || data.markup === null || data.markup === '' ? 'html' : data.markup;
  if (typeof markup !== 'string' || !MARKUP_PROFILES.has(markup)) {
    sendJson(res, 400, { ok: false, error: 'Unknown markup profile (use html, plain or email)' });
    return;
  }
  if (typeof data.html !== 'string') {
    sendJson(res, 400, { ok: false, error: 'html must be a string' });
    return;
  }
  if (Buffer.byteLength(data.html, 'utf8') > MAX_SNAPSHOT_BYTES) {
    sendJson(res, 413, { ok: false, error: 'Snapshot HTML is too large' });
    return;
  }
  let baseRev = 0;
  if (data.baseRev !== undefined && data.baseRev !== null) {
    if (!Number.isInteger(data.baseRev) || data.baseRev < 0) {
      sendJson(res, 400, { ok: false, error: 'baseRev must be a non-negative integer' });
      return;
    }
    baseRev = data.baseRev;
  }
  if (data.rev !== undefined && data.rev !== null && (!Number.isInteger(data.rev) || data.rev < 0)) {
    sendJson(res, 400, { ok: false, error: 'rev must be a non-negative integer' });
    return;
  }
  if (data.client !== undefined && (typeof data.client !== 'string' || data.client.length > MAX_CLIENT_ID)) {
    sendJson(res, 400, { ok: false, error: 'client must be a string of at most 128 characters' });
    return;
  }
  let clean;
  try {
    clean = formatMarkup(data.html, markup, { allowYouTube: false });
  } catch (err) {
    sendJson(res, 400, { ok: false, error: 'Could not sanitise the snapshot HTML' });
    return;
  }
  if (Buffer.byteLength(clean, 'utf8') > MAX_SNAPSHOT_BYTES) {
    sendJson(res, 413, { ok: false, error: 'Snapshot HTML is too large after sanitising' });
    return;
  }
  try {
    const outcome = await withRoomQueue(room, () => {
      const current = readSnapshot(room);
      const currentRev = current ? current.rev : 0;
      if (baseRev !== currentRev) return { conflict: true, current };
      const record = {
        room, rev: currentRev + 1, html: clean, markup,
        updated: new Date().toISOString(), updatedBy: principal.username
      };
      writeSnapshot(room, record);
      return { conflict: false, record };
    });
    if (outcome.conflict) {
      const current = outcome.current;
      sendJson(res, 409, {
        ok: false, error: 'conflict', room, rev: current ? current.rev : 0,
        html: current ? current.html : '', markup: current ? current.markup : markup
      });
      return;
    }
    sendJson(res, 200, {
      ok: true, room, rev: outcome.record.rev, markup: outcome.record.markup,
      updated: outcome.record.updated, sanitized: outcome.record.html !== data.html
    });
  } catch (err) {
    console.error('collab server: snapshot write failed: ' + err.message);
    sendJson(res, 500, { ok: false, error: 'Could not store the snapshot' });
  }
}

async function handleRequest(req, res) {
  if (!ENABLED) {
    sendJson(res, 403, {
      ok: false,
      error: 'This collaboration demo is disabled. Set AURORA_DEMO_COLLAB=1 only for local use, or configure authentication with AURORA_COLLAB_REQUIRE_AUTH=1.'
    });
    return;
  }
  let url;
  try {
    url = new URL(req.url || '/', 'http://localhost');
  } catch (err) {
    sendJson(res, 400, { ok: false, error: 'Bad request' });
    return;
  }
  const pathname = url.pathname;
  const method = (req.method || 'GET').toUpperCase();
  const isWrite = method !== 'GET' && method !== 'HEAD';

  if (pathname === '/health') {
    if (method !== 'GET') {
      sendJson(res, 426, {
        ok: false,
        error: 'Use GET /health, a WebSocket connection with ?room=<name>, or GET/POST /snapshot?room=<name>'
      });
      return;
    }
    sendJson(res, 200, {
      ok: true, service: 'aurora-collab', clients: clients.size,
      auth: AUTH_CONFIGURED ? 'required' : 'demo', users: USERS.size,
      storage: storageStatus()
    });
    return;
  }
  if (isWrite && !originAllowed(req)) {
    sendJson(res, 403, { ok: false, error: 'Origin is not allowed or the request is cross-site' });
    return;
  }

  if (pathname === '/login') {
    if (method !== 'POST') { sendJson(res, 405, { ok: false, error: 'Use POST' }, { Allow: 'POST' }); return; }
    await handleLogin(req, res);
    return;
  }
  if (pathname === '/logout') {
    if (method !== 'POST') { sendJson(res, 405, { ok: false, error: 'Use POST' }, { Allow: 'POST' }); return; }
    await handleLogout(req, res);
    return;
  }
  if (pathname === '/session') {
    if (method !== 'GET') { sendJson(res, 405, { ok: false, error: 'Use GET' }, { Allow: 'GET' }); return; }
    const principal = authenticateHttp(req);
    if (!principal) { sendJson(res, 401, { ok: false, error: 'Authentication required' }); return; }
    sendJson(res, 200, {
      ok: true,
      user: { username: principal.username, role: principal.role, rooms: principal.rooms || [] },
      auth: principal.kind, csrf: principal.csrf || null
    });
    return;
  }
  if (pathname === '/snapshot' || pathname === '/api/snapshot') {
    await handleSnapshot(req, res, url, method);
    return;
  }
  sendJson(res, 426, {
    ok: false,
    error: 'Use a WebSocket connection with ?room=<name>, or GET/POST /snapshot?room=<name>'
  });
}

const server = http.createServer(function (req, res) {
  handleRequest(req, res).catch(function (err) {
    const status = err instanceof HttpError ? err.status : 500;
    if (status >= 500 && !(err instanceof HttpError)) {
      console.error('collab server: request failed: ' + (err && err.message ? err.message : String(err)));
    }
    if (res.headersSent) { try { res.end(); } catch (e) { /* already closed */ } return; }
    sendJson(res, status, { ok: false, error: err instanceof HttpError ? err.message : 'Internal server error' });
  });
});

// ---------------------------------------------------------------------------
// WebSocket relay
// ---------------------------------------------------------------------------
const clients = new Set();
const rooms = new Map();

function decodeBase64Url(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  try {
    return Buffer.from(padded, 'base64').toString('utf8');
  } catch (err) {
    return null;
  }
}

function rejectUpgrade(socket, status, message) {
  const body = message + '\n';
  socket.end(
    'HTTP/1.1 ' + status + ' ' + (STATUS[status] || 'Error') + '\r\n' +
    'Connection: close\r\n' +
    'Content-Type: text/plain; charset=utf-8\r\n' +
    'Referrer-Policy: strict-origin-when-cross-origin\r\n' +
    'Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()\r\n' +
    'X-Content-Type-Options: nosniff\r\n' +
    "Content-Security-Policy: default-src 'none'\r\n" +
    'Content-Length: ' + Buffer.byteLength(body) + '\r\n\r\n' + body
  );
}

function encodeFrame(opcode, payload) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload == null ? '' : payload), 'utf8');
  const len = data.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x80 | opcode, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeUInt32BE(0, 2);
    header.writeUInt32BE(len, 6);
  }
  return Buffer.concat([header, data]);
}

function cleanup(client) {
  if (!client || client.removed) return;
  client.removed = true;
  client.alive = false;
  clients.delete(client);
  const set = rooms.get(client.room);
  if (set) {
    set.delete(client);
    if (!set.size) rooms.delete(client.room);
  }
}

function closeClient(client, code, reason) {
  if (!client || !client.alive) return;
  client.alive = false;
  cleanup(client);
  try {
    const text = Buffer.from(String(reason || ''), 'utf8').subarray(0, 120);
    const payload = Buffer.alloc(2 + text.length);
    payload.writeUInt16BE(code || 1000, 0);
    if (text.length) text.copy(payload, 2);
    client.socket.write(encodeFrame(0x8, payload));
    client.socket.end();
    const timer = setTimeout(function () { try { client.socket.destroy(); } catch (err) {} }, 250);
    if (timer.unref) timer.unref();
  } catch (err) {
    try { client.socket.destroy(); } catch (e) {}
  }
}

function validRelayMessage(msg, room) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return false;
  if (typeof msg.type !== 'string' || !ALLOWED_TYPES.has(msg.type)) return false;
  if (typeof msg.client !== 'string' || !msg.client || msg.client.length > MAX_CLIENT_ID) return false;
  if (msg.room !== undefined && msg.room !== room) return false;
  return true;
}

function handleText(client, payload) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(payload);
  } catch (err) {
    closeClient(client, 1007, 'Invalid UTF-8');
    return;
  }
  let msg;
  try {
    msg = JSON.parse(text);
  } catch (err) {
    return; // Invalid JSON is dropped, not relayed.
  }
  if (!validRelayMessage(msg, client.room)) return;
  const peers = rooms.get(client.room);
  if (!peers) return;
  const frame = encodeFrame(0x1, payload);
  peers.forEach(function (other) {
    if (other === client || !other.alive) return;
    try {
      if (other.socket.writableLength > MAX_MESSAGE_BYTES * 8) {
        closeClient(other, 1008, 'Slow consumer');
        return;
      }
      other.socket.write(frame);
    } catch (err) {
      cleanup(other);
    }
  });
}

function feed(client, chunk) {
  if (!client.alive || !chunk || !chunk.length) return;
  client.buffer = client.buffer.length ? Buffer.concat([client.buffer, chunk]) : Buffer.from(chunk);
  if (client.buffer.length > MAX_MESSAGE_BYTES + 64) {
    closeClient(client, 1009, 'Message too large');
    return;
  }
  while (client.alive && client.buffer.length >= 2) {
    const b0 = client.buffer[0];
    const b1 = client.buffer[1];
    const fin = (b0 & 0x80) !== 0;
    const rsv = b0 & 0x70;
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let offset = 2;
    if (rsv) { closeClient(client, 1002, 'Reserved bits set'); return; }
    if (!masked) { closeClient(client, 1002, 'Client frames must be masked'); return; }
    if (len === 126) {
      if (client.buffer.length < 4) return;
      len = client.buffer.readUInt16BE(2);
      offset = 4;
    } else if (len === 127) {
      if (client.buffer.length < 10) return;
      const high = client.buffer.readUInt32BE(2);
      const low = client.buffer.readUInt32BE(6);
      if (high !== 0) { closeClient(client, 1009, 'Message too large'); return; }
      len = low;
      offset = 10;
    }
    if (opcode >= 0x8 && (!fin || len > 125)) { closeClient(client, 1002, 'Invalid control frame'); return; }
    if (len > MAX_MESSAGE_BYTES) { closeClient(client, 1009, 'Message too large'); return; }
    if (client.buffer.length < offset + 4 + len) return;
    const mask = client.buffer.subarray(offset, offset + 4);
    const raw = client.buffer.subarray(offset + 4, offset + 4 + len);
    const payload = Buffer.alloc(len);
    for (let i = 0; i < len; i++) payload[i] = raw[i] ^ mask[i % 4];
    client.buffer = client.buffer.subarray(offset + 4 + len);

    if (opcode === 0x8) {
      let code = 1000;
      if (len === 1) { closeClient(client, 1002, 'Invalid close frame'); return; }
      if (len >= 2) code = payload.readUInt16BE(0);
      closeClient(client, (code === 1005 || code === 1006) ? 1000 : code, '');
      return;
    }
    if (opcode === 0x9) {
      try { client.socket.write(encodeFrame(0xA, payload)); } catch (err) { cleanup(client); }
      continue;
    }
    if (opcode === 0xA) continue;
    if (opcode === 0x2) { closeClient(client, 1003, 'Text messages only'); return; }
    if (opcode === 0x1) {
      if (client.fragments) { closeClient(client, 1002, 'Protocol error'); return; }
      if (fin) {
        handleText(client, payload);
      } else {
        client.fragments = [payload];
        client.fragmentBytes = len;
      }
      continue;
    }
    if (opcode === 0x0) {
      if (!client.fragments) { closeClient(client, 1002, 'Protocol error'); return; }
      if (client.fragmentBytes + len > MAX_MESSAGE_BYTES) { closeClient(client, 1009, 'Message too large'); return; }
      client.fragments.push(payload);
      client.fragmentBytes += len;
      if (fin) {
        const all = Buffer.concat(client.fragments);
        client.fragments = null;
        client.fragmentBytes = 0;
        handleText(client, all);
      }
      continue;
    }
    closeClient(client, 1002, 'Protocol error');
    return;
  }
}

function principalForUpgrade(req, offered) {
  const session = currentSession(req);
  const sessionPrincipal = session ? (function () {
    const entry = USERS.get(session.username);
    if (!entry) return null;
    const principal = userPrincipal(entry, 'session');
    principal.sid = session.sid;
    principal.csrf = session.csrf;
    return principal;
  })() : null;
  const bearer = bearerToken(req);
  const bearerPrincipal = bearer ? tokenPrincipal(bearer) : null;
  const tokenProto = offered.find(function (value) { return value.indexOf('aurora-token.') === 0; });
  const sent = tokenProto ? decodeBase64Url(tokenProto.slice('aurora-token.'.length)) : null;
  const protocolPrincipal = sent !== null ? tokenPrincipal(sent) : null;

  if (!AUTH_CONFIGURED) {
    // Original demo contract: a configured shared token is required via subprotocol.
    if (TOKEN && !protocolPrincipal) return null;
    return protocolPrincipal || { kind: 'demo', username: 'demo', role: 'admin', rooms: ['*'] };
  }
  return sessionPrincipal || bearerPrincipal || protocolPrincipal || null;
}

server.on('upgrade', function (req, socket, head) {
  socket.on('error', function () {});
  if (!ENABLED) {
    rejectUpgrade(socket, 403, 'This collaboration demo is disabled. Set AURORA_DEMO_COLLAB=1 only for local use, or configure authentication with AURORA_COLLAB_REQUIRE_AUTH=1.');
    return;
  }
  const connection = String(req.headers.connection || '').toLowerCase().split(',')
    .map(function (part) { return part.trim(); });
  if (req.method !== 'GET' || String(req.headers.upgrade || '').toLowerCase() !== 'websocket'
      || connection.indexOf('upgrade') < 0 || req.headers['sec-websocket-version'] !== '13'
      || typeof req.headers['sec-websocket-key'] !== 'string'
      || !/^[A-Za-z0-9+/=]{16,}$/.test(req.headers['sec-websocket-key'])) {
    rejectUpgrade(socket, 400, 'Bad WebSocket handshake');
    return;
  }
  let url;
  try {
    url = new URL(req.url || '/', 'http://localhost');
  } catch (err) {
    rejectUpgrade(socket, 400, 'Bad request URL');
    return;
  }
  const room = validRoom(url.searchParams.get('room'));
  if (!room) {
    rejectUpgrade(socket, 400, 'A room query parameter is required (1 to ' + 128 + ' characters)');
    return;
  }
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  const host = req.headers.host || ('127.0.0.1:' + PORT);
  const allowedOrigin = ALLOWED_ORIGIN || ('http://' + host);
  const originOk = !!origin && (origin.replace(/\/$/, '') === allowedOrigin
    || (!ALLOWED_ORIGIN && origin === 'https://' + host));
  if (!originOk) {
    rejectUpgrade(socket, 403, 'Origin is not allowed');
    return;
  }
  const offered = String(req.headers['sec-websocket-protocol'] || '').split(',')
    .map(function (part) { return part.trim(); }).filter(Boolean);
  // Tokens come from the subprotocol list, never from the URL query string.
  const principal = principalForUpgrade(req, offered);
  if (!principal) {
    rejectUpgrade(socket, 401, AUTH_CONFIGURED ? 'Authentication required' : 'Invalid token');
    return;
  }
  if (AUTH_CONFIGURED && !roomAllowed(principal, room)) {
    rejectUpgrade(socket, 403, 'Room is not allowed for this account');
    return;
  }
  if (clients.size >= MAX_CLIENTS) {
    rejectUpgrade(socket, 503, 'Too many connections');
    return;
  }
  const roomSet = rooms.get(room) || new Set();
  if (roomSet.size >= MAX_ROOM_CLIENTS) {
    rejectUpgrade(socket, 503, 'Room is full');
    return;
  }
  const key = req.headers['sec-websocket-key'];
  const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
  const chosen = offered.indexOf('aurora-collab') >= 0 ? 'aurora-collab' : (offered[0] || null);
  const lines = [
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    'Sec-WebSocket-Accept: ' + accept
  ];
  if (chosen) lines.push('Sec-WebSocket-Protocol: ' + chosen);
  socket.write(lines.join('\r\n') + '\r\n\r\n');
  socket.setNoDelay(true);

  const client = {
    socket: socket, room: room, buffer: Buffer.alloc(0), fragments: null,
    fragmentBytes: 0, alive: true, removed: false,
    username: principal.username, sid: principal.sid || null
  };
  clients.add(client);
  roomSet.add(client);
  rooms.set(room, roomSet);
  socket.on('data', function (chunk) { feed(client, chunk); });
  socket.on('close', function () { cleanup(client); });
  socket.on('end', function () { cleanup(client); });
  socket.on('error', function () { cleanup(client); try { socket.destroy(); } catch (err) {} });
  if (head && head.length) feed(client, head);
});

server.on('error', function (err) {
  console.error('collab server: ' + err.message);
  process.exit(1);
});

server.listen(PORT, HOST, function () {
  const shown = HOST.indexOf(':') >= 0 ? '[' + HOST + ']' : HOST;
  console.log('AuroraDocs collaboration server on ws://' + shown + ':' + PORT
    + ' (room required; ' + (AUTH_CONFIGURED ? 'auth required, ' + USERS.size + ' user(s)' : 'demo mode, no auth')
    + '; token ' + (TOKEN ? 'set' : 'not set')
    + '; snapshots ' + (storageStatus().writable ? 'writable' : 'unavailable') + ')');
  if (!isLoopbackHost(HOST)) {
    console.warn('Warning: collaboration server is listening on non-loopback ' + HOST
      + '; keep AURORA_DEMO_ALLOW_REMOTE=1 only behind access control.');
  }
});

// Export helpers for tests and embedding without starting a server when imported directly.
export { hashPassword, verifyPassword };
