#!/usr/bin/env node
// Production-shaped Node example for AuroraDocs saves, revisions, form submissions and uploads.
//
// It uses only Node built-ins and the project's pure Node sanitiser (server/render.mjs). It has
// real session login with fixture accounts, ownership and role checks, per-session CSRF tokens,
// Origin and Sec-Fetch-Site checks, per-IP rate limits, private storage outside the web root,
// size caps, and the shared security headers. It is an example, not a complete product: replace
// the fixture accounts and file store with your identity provider and database.
//
//   PORT=8110 node examples/production-backend/server.mjs
//   AURORA_BACKEND_DIR=/var/lib/aurora-backend PORT=8110 node examples/production-backend/server.mjs
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sanitize } from '../../server/render.mjs';
import { SECURITY_HEADERS, JSON_CSP } from '../../scripts/security-headers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.PORT || 8110);
const HOST = (process.env.HOST || '127.0.0.1').trim();
const ALLOW_REMOTE = process.env.AURORA_ALLOW_REMOTE === '1';
const COOKIE_NAME = 'aurora_session';
const COOKIE_SECURE = process.env.AURORA_COOKIE_SECURE === '1';
const ALLOWED_ORIGIN = (process.env.ALLOWED_ORIGIN || '').trim().replace(/\/$/, '');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_LOGIN_BYTES = intEnv('AURORA_MAX_LOGIN_BYTES', 16 * 1024);
const MAX_SAVE_BYTES = intEnv('AURORA_MAX_SAVE_BYTES', 2 * 1024 * 1024);
const MAX_FORM_BYTES = intEnv('AURORA_MAX_FORM_BYTES', 64 * 1024);
const MAX_UPLOAD_BYTES = intEnv('AURORA_MAX_UPLOAD_BYTES', 512 * 1024);
const RATE_LIMIT = intEnv('AURORA_RATE_LIMIT', 60);
const LOGIN_RATE_LIMIT = intEnv('AURORA_LOGIN_RATE_LIMIT', 10);
const RATE_WINDOW_MS = intEnv('AURORA_RATE_WINDOW_MS', 60_000);
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const RID_PATTERN = /^[a-f0-9]{16}$/;
const UPLOAD_NAME_PATTERN = /^[a-f0-9]{32}\.(png|jpg|gif|webp|svg)$/;
const MARKUP_PROFILES = ['html', 'plain', 'email'];
const ALLOWED_CSRF = new Set(['_csrf', 'submit']);
const ACCOUNTS = {
  alice: { password: 'alice-pass', role: 'editor' },
  bob: { password: 'bob-pass', role: 'editor' },
  admin: { password: 'admin-pass', role: 'admin' },
  viewer: { password: 'viewer-pass', role: 'viewer' }
};
const UPLOAD_TYPES = {
  'image/png': { ext: 'png', type: 'image/png', match: (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  'image/jpeg': { ext: 'jpg', type: 'image/jpeg', match: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/gif': { ext: 'gif', type: 'image/gif', match: (b) => b.length >= 6 && /^GIF8[79]a$/.test(b.toString('ascii', 0, 6)) },
  'image/webp': { ext: 'webp', type: 'image/webp', match: (b) => b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' },
  'image/svg+xml': {
    ext: 'svg', type: 'image/svg+xml', match: (b) => {
      const t = b.toString('utf8').trimStart().slice(0, 300).toLowerCase();
      return t.startsWith('<svg') || (t.startsWith('<?xml') && /<svg[\s>]/.test(t));
    }
  }
};
const MIME_BY_EXT = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };

function intEnv(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

function isLoopbackHost(host) {
  const value = String(host || '').toLowerCase();
  return value === 'localhost' || value === '::1' || value === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(value);
}
if (!isLoopbackHost(HOST) && !ALLOW_REMOTE) {
  console.error('AuroraDocs production backend example refuses to listen on non-loopback HOST=' + HOST
    + '. Set AURORA_ALLOW_REMOTE=1 only behind your own TLS and access control.');
  process.exit(1);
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
function resolveStorage() {
  const configured = (process.env.AURORA_BACKEND_DIR || '').trim();
  let dir;
  if (configured) {
    if (!path.isAbsolute(configured)) throw new Error('AURORA_BACKEND_DIR must be an absolute path');
    const resolved = path.resolve(configured);
    let checked = resolved;
    if (!fs.existsSync(checked)) {
      const parent = fs.existsSync(path.dirname(checked)) ? fs.realpathSync(path.dirname(checked)) : path.dirname(checked);
      checked = path.join(parent, path.basename(checked));
    } else checked = fs.realpathSync(checked);
    dir = normalizePath(checked);
    if (!outsideProject(dir)) throw new Error('AURORA_BACKEND_DIR must be outside the project web root');
    return dir;
  }
  dir = path.join(os.tmpdir(), 'aurora-production-backend-' + crypto.createHash('sha256').update(ROOT).digest('hex').slice(0, 12));
  if (!outsideProject(dir)) throw new Error('The default storage directory must be outside the project web root');
  return dir;
}

const STORAGE = resolveStorage();
function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  try { fs.chmodSync(dir, 0o700); } catch (err) { /* best effort on platforms without POSIX modes */ }
}
const DIRS = {
  documents: path.join(STORAGE, 'documents'),
  revisions: path.join(STORAGE, 'revisions'),
  forms: path.join(STORAGE, 'forms'),
  uploads: path.join(STORAGE, 'uploads'),
  sessions: path.join(STORAGE, 'sessions'),
  rate: path.join(STORAGE, 'rate')
};
ensureDir(STORAGE);
Object.values(DIRS).forEach(ensureDir);

function writePrivate(file, data) {
  ensureDir(path.dirname(file));
  const tmp = file + '.' + process.pid + '.' + crypto.randomBytes(4).toString('hex') + '.tmp';
  fs.writeFileSync(tmp, data, { mode: 0o600 });
  try { fs.chmodSync(tmp, 0o600); } catch (err) { /* best effort */ }
  fs.renameSync(tmp, file);
  try { fs.chmodSync(file, 0o600); } catch (err) { /* best effort */ }
}
function readPrivate(file) {
  try { return fs.readFileSync(file); } catch (err) { if (err.code === 'ENOENT') return null; throw err; }
}
function checksum(text) {
  return 'sha256:' + crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}
function timingEqual(left, right) {
  const a = Buffer.from(String(left || ''), 'utf8');
  const b = Buffer.from(String(right || ''), 'utf8');
  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function sendJson(res, status, payload, extra) {
  const headers = Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': JSON_CSP
  }, SECURITY_HEADERS, extra || {});
  res.writeHead(status, headers);
  res.end(JSON.stringify(payload));
}
function sendError(res, status, message, extra) {
  sendJson(res, status, { ok: false, error: message }, extra);
}

// ---------------------------------------------------------------------------
// Body parsing and request checks
// ---------------------------------------------------------------------------
async function readBody(req, maxBytes) {
  const declared = Number(req.headers['content-length'] || 0);
  if (Number.isFinite(declared) && declared > maxBytes) throw httpError(413, 'Request body is too large');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw httpError(413, 'Request body is too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
function mediaType(req) {
  return String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
}
async function readFormOrJson(req, maxBytes) {
  const body = await readBody(req, maxBytes);
  const type = mediaType(req);
  if (type === 'multipart/form-data') {
    try {
      const request = new Request('http://localhost/', {
        method: 'POST', headers: { 'content-type': req.headers['content-type'] || '' }, body
      });
      return await request.formData();
    } catch (err) { throw httpError(400, 'Could not parse the form body'); }
  }
  if (type === 'application/json') {
    let data;
    try { data = JSON.parse(body.toString('utf8') || '{}'); } catch (err) { throw httpError(400, 'Invalid JSON'); }
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw httpError(400, 'Expected a JSON object');
    return data;
  }
  if (type === 'application/x-www-form-urlencoded') {
    const obj = {};
    for (const [key, value] of new URLSearchParams(body.toString('utf8'))) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) obj[key] = Array.isArray(obj[key]) ? obj[key].concat(value) : [obj[key], value];
      else obj[key] = value;
    }
    return obj;
  }
  throw httpError(400, 'Unsupported content type');
}
function field(data, name) {
  if (data && typeof data.get === 'function') {
    const value = data.get(name);
    return typeof value === 'string' ? value : null;
  }
  const value = data && data[name];
  return typeof value === 'string' ? value : null;
}
function entries(data) {
  if (data && typeof data.entries === 'function') return Array.from(data.entries());
  return Object.entries(data || {});
}
function hasDuplicates(data) {
  if (data && typeof data.getAll === 'function') {
    for (const key of new Set(data.keys())) if (data.getAll(key).length > 1) return true;
    return false;
  }
  return Object.values(data || {}).some((value) => Array.isArray(value));
}

function clientIp(req) {
  return req.socket.remoteAddress || 'unknown';
}
const rateStore = new Map();
function rateAllowed(bucket, ip, limit) {
  const key = bucket + ':' + ip;
  const now = Date.now();
  const recent = (rateStore.get(key) || []).filter((at) => now - at < RATE_WINDOW_MS);
  if (recent.length >= limit) { rateStore.set(key, recent); return false; }
  recent.push(now);
  rateStore.set(key, recent);
  if (rateStore.size > 5000) {
    for (const [k, times] of rateStore) if (!times.some((at) => now - at < RATE_WINDOW_MS)) rateStore.delete(k);
  }
  return true;
}
function enforceRate(req, res, bucket, limit) {
  if (rateAllowed(bucket, clientIp(req), limit)) return true;
  const retry = Math.max(1, Math.ceil(RATE_WINDOW_MS / 1000));
  sendError(res, 429, 'Too many requests; try again shortly', { 'Retry-After': String(retry) });
  return false;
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
  const origin = req.headers.origin;
  if (origin) return origin.replace(/\/$/, '') === expectedOrigin(req);
  if (String(req.headers['sec-fetch-site'] || '').toLowerCase() === 'cross-site') return false;
  return true;
}

// ---------------------------------------------------------------------------
// Sessions and CSRF
// ---------------------------------------------------------------------------
const sessions = new Map();
function parseCookies(req) {
  const result = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) result[key] = value;
  }
  return result;
}
function sessionCookie(sid, clear) {
  let value = COOKIE_NAME + '=' + (clear ? '' : sid) + '; Path=/; HttpOnly; SameSite=Lax';
  value += clear ? '; Max-Age=0' : '; Max-Age=' + Math.floor(SESSION_TTL_MS / 1000);
  if (COOKIE_SECURE) value += '; Secure';
  return value;
}
function currentSession(req) {
  const sid = parseCookies(req)[COOKIE_NAME];
  if (!sid || !/^[a-f0-9]{64}$/.test(sid)) return null;
  const session = sessions.get(sid);
  if (!session) return null;
  if (session.expires <= Date.now()) { sessions.delete(sid); return null; }
  return { sid, ...session };
}
function requireSession(req, res) {
  const session = currentSession(req);
  if (!session) { sendError(res, 401, 'Authentication required'); return null; }
  return session;
}
function csrfToken(req, data) {
  return String(req.headers['x-aurora-csrf'] || field(data, '_csrf') || '');
}
function requireCsrf(req, res, session, data) {
  if (!timingEqual(csrfToken(req, data), session.csrf)) {
    sendError(res, 403, 'CSRF token is missing or invalid');
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Document and revision storage
// ---------------------------------------------------------------------------
const documentQueues = new Map();
function withDocumentLock(id, task) {
  const previous = documentQueues.get(id) || Promise.resolve();
  const run = previous.then(task, task);
  const tail = run.catch(() => {});
  documentQueues.set(id, tail);
  tail.then(() => { if (documentQueues.get(id) === tail) documentQueues.delete(id); });
  return run;
}
function docPaths(id) {
  return { html: path.join(DIRS.documents, id + '.html'), meta: path.join(DIRS.documents, id + '.json') };
}
function readDocumentRaw(id) {
  const files = docPaths(id);
  const htmlBuf = readPrivate(files.html);
  const metaBuf = readPrivate(files.meta);
  if (!htmlBuf || !metaBuf) return null;
  let meta;
  try { meta = JSON.parse(metaBuf.toString('utf8')); } catch (err) { throw httpError(500, 'Stored metadata is invalid'); }
  const html = htmlBuf.toString('utf8');
  const actual = checksum(html);
  return { html, meta, checksum: actual, checksumMatches: !meta.checksum || meta.checksum === actual };
}
function canReadDocument(user, doc) {
  return user.role === 'admin' || doc.meta.owner === user.username;
}
function canWriteDocument(user, doc) {
  if (user.role === 'viewer') return false;
  return user.role === 'admin' || doc.meta.owner === user.username;
}
function userFromSession(session) {
  const account = ACCOUNTS[session.username];
  return { username: session.username, role: account ? account.role : 'viewer' };
}

function revisionDir(docId) {
  return path.join(DIRS.revisions, docId);
}
function revisionFile(docId, rid) {
  return path.join(revisionDir(docId), rid + '.json');
}
function revisionSummary(record) {
  return { rid: record.rid, docId: record.docId, label: record.label, author: record.author, saved: record.saved, bytes: Buffer.byteLength(record.html || '', 'utf8') };
}

function uploadPath(name) {
  return path.join(DIRS.uploads, name);
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
async function handleRequest(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');
  const pathname = url.pathname;
  const method = req.method || 'GET';
  const isWrite = method !== 'GET' && method !== 'HEAD';
  if (isWrite && !originAllowed(req)) return sendError(res, 403, 'Origin is not allowed or the request is cross-site');

  // Public landing/health response.
  if (pathname === '/' && method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      service: 'aurora-production-backend-example',
      endpoints: ['/api/login', '/api/session', '/api/logout', '/save', '/revisions', '/forms', '/uploads']
    });
  }

  if (pathname === '/api/login' && method === 'POST') {
    if (!enforceRate(req, res, 'login', LOGIN_RATE_LIMIT)) return;
    const data = await readFormOrJson(req, MAX_LOGIN_BYTES);
    const username = field(data, 'username') || '';
    const password = field(data, 'password') || '';
    const account = ACCOUNTS[username];
    const ok = !!account && timingEqual(password, account.password);
    if (!ok) return sendError(res, 401, 'Invalid credentials');
    const sid = crypto.randomBytes(32).toString('hex');
    const user = { username, role: account.role };
    const session = { username, csrf: crypto.randomBytes(24).toString('hex'), expires: Date.now() + SESSION_TTL_MS };
    sessions.set(sid, session);
    return sendJson(res, 200, { ok: true, user, csrf: session.csrf }, { 'Set-Cookie': sessionCookie(sid, false) });
  }

  if (pathname === '/api/session' && method === 'GET') {
    const session = requireSession(req, res);
    if (!session) return;
    return sendJson(res, 200, { ok: true, user: userFromSession(session), csrf: session.csrf });
  }

  if (pathname === '/api/logout' && method === 'POST') {
    const session = requireSession(req, res);
    if (!session) return;
    let data = null;
    try {
      data = await readFormOrJson(req, MAX_LOGIN_BYTES);
    } catch (err) {
      // A logout with no body is fine; a malformed body still needs the header token.
    }
    if (!requireCsrf(req, res, session, data)) return;
    sessions.delete(session.sid);
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', true) });
  }

  if (pathname === '/save' && method === 'GET') {
    const session = requireSession(req, res);
    if (!session) return;
    const id = String(url.searchParams.get('id') || '');
    if (!id) return sendError(res, 405, 'Use POST, or GET with an id', { Allow: 'POST, GET' });
    if (!ID_PATTERN.test(id)) return sendError(res, 400, 'Invalid document id');
    const user = userFromSession(session);
    return withDocumentLock(id, () => {
      const doc = readDocumentRaw(id);
      if (!doc) return sendError(res, 404, 'Not found');
      if (!canReadDocument(user, doc)) return sendError(res, 403, 'Forbidden');
      if (!doc.checksumMatches) return sendError(res, 409, 'Saved HTML does not match its metadata checksum');
      return sendJson(res, 200, {
        ok: true, id, html: doc.html, markup: doc.meta.markup || 'html',
        markupVersion: doc.meta.markupVersion || 1, saved: doc.meta.saved || null,
        checksum: doc.checksum, checksumValid: true
      }, { ETag: '"' + doc.checksum + '"' });
    }).catch((err) => {
      if (!res.headersSent) sendError(res, err.status || 500, err.status ? err.message : 'Could not read the document');
    });
  }

  if (pathname === '/save' && method === 'POST') {
    const session = requireSession(req, res);
    if (!session) return;
    if (!enforceRate(req, res, 'writes', RATE_LIMIT)) return;
    const user = userFromSession(session);
    const data = await readFormOrJson(req, MAX_SAVE_BYTES);
    const id = field(data, 'id') || '';
    const html = field(data, 'content');
    if (!id || html === null) return sendError(res, 400, 'Expected content and id fields');
    if (!ID_PATTERN.test(id)) return sendError(res, 400, 'The id may use A-Z, a-z, 0-9, _ and - only, up to 64 characters');
    if (!requireCsrf(req, res, session, data)) return;
    if (user.role === 'viewer') return sendError(res, 403, 'This role cannot save documents');
    const version = String(req.headers['x-aurora-markup-version'] || '1').trim();
    if (version !== '1') return sendError(res, 400, 'Unsupported markup metadata version');
    const markup = String(req.headers['x-aurora-markup'] || field(data, 'markup') || 'html').trim().toLowerCase();
    if (!MARKUP_PROFILES.includes(markup)) return sendError(res, 400, 'Unknown markup profile');

    return withDocumentLock(id, () => {
      const existing = readDocumentRaw(id);
      if (existing) {
        if (!canWriteDocument(user, existing)) return sendError(res, 403, 'Forbidden');
        if (!existing.checksumMatches) return sendError(res, 409, 'Saved HTML does not match its metadata checksum');
      }
      const current = existing ? existing.checksum : null;
      const ifMatch = String(req.headers['if-match'] || field(data, 'expectedChecksum') || '').trim();
      const ifNoneMatch = String(req.headers['if-none-match'] || field(data, 'ifNoneMatch') || '').trim();
      const precondition = ifMatch ? ifMatch.replace(/^W\//i, '').replace(/^"|"$/g, '') : '';
      const conflict = () => sendJson(res, 412, { ok: false, id, error: 'conflict', current }, current ? { ETag: '"' + current + '"' } : undefined);
      if (ifNoneMatch === '*' && current !== null) return conflict();
      if (ifMatch === '*' && current === null) return conflict();
      if (precondition && precondition !== current) return conflict();

      const clean = sanitize(html);
      if (Buffer.byteLength(clean, 'utf8') > MAX_SAVE_BYTES) return sendError(res, 413, 'Document too large after sanitising');
      const digest = checksum(clean);
      const saved = new Date().toISOString();
      const meta = { owner: existing && existing.meta.owner ? existing.meta.owner : user.username, markup, markupVersion: 1, checksum: digest, checksumAlgorithm: 'sha256', saved };
      writePrivate(docPaths(id).html, clean);
      writePrivate(docPaths(id).meta, JSON.stringify(meta, null, 2) + '\n');
      return sendJson(res, 200, {
        ok: true, id, markup, markupVersion: 1, bytes: Buffer.byteLength(clean, 'utf8'), saved, checksum: digest
      }, { ETag: '"' + digest + '"' });
    }).catch((err) => {
      if (!res.headersSent) sendError(res, err.status || 500, err.status ? err.message : 'Could not save the document');
    });
  }

  if (pathname === '/revisions' && method === 'POST') {
    const session = requireSession(req, res);
    if (!session) return;
    if (!enforceRate(req, res, 'writes', RATE_LIMIT)) return;
    const user = userFromSession(session);
    const data = await readFormOrJson(req, MAX_SAVE_BYTES);
    if (!requireCsrf(req, res, session, data)) return;
    const action = field(data, 'a') || '';
    const id = field(data, 'id') || '';
    if (!['list', 'get', 'save', 'remove'].includes(action)) return sendError(res, 400, 'Unknown or missing action (a)');
    if (!ID_PATTERN.test(id)) return sendError(res, 400, 'Invalid document id');
    return withDocumentLock('rev:' + id, () => {
      const doc = readDocumentRaw(id);
      if (!doc) return sendError(res, 404, 'Not found');
      if (action === 'list' || action === 'get') {
        if (!canReadDocument(user, doc)) return sendError(res, 403, 'Forbidden');
        const dir = revisionDir(id);
        if (action === 'list') {
          let files = [];
          try { files = fs.readdirSync(dir).filter((name) => /^[a-f0-9]{16}\.json$/.test(name)); } catch (err) { if (err.code !== 'ENOENT') throw err; }
          const records = [];
          for (const name of files) {
            try { records.push(JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'))); } catch (err) { /* skip corrupt */ }
          }
          records.sort((a, b) => String(b.saved || '').localeCompare(String(a.saved || '')));
          return sendJson(res, 200, { ok: true, revisions: records.map(revisionSummary) });
        }
        const rid = field(data, 'da') || '';
        if (!RID_PATTERN.test(rid)) return sendError(res, 400, 'Invalid revision id');
        const raw = readPrivate(revisionFile(id, rid));
        if (!raw) return sendError(res, 404, 'Not found');
        const record = JSON.parse(raw.toString('utf8'));
        return sendJson(res, 200, { ok: true, revision: record });
      }
      if (action === 'save') {
        if (!canWriteDocument(user, doc)) return sendError(res, 403, 'Forbidden');
        const html = field(data, 'da');
        if (html === null) return sendError(res, 400, 'Expected da field with revision HTML');
        const clean = sanitize(html);
        const rid = crypto.randomBytes(8).toString('hex');
        const record = {
          rid, docId: id, owner: doc.meta.owner,
          html: clean,
          label: (field(data, 'label') || '').trim().slice(0, 200),
          author: (field(data, 'author') || user.username).trim().slice(0, 120),
          saved: new Date().toISOString()
        };
        writePrivate(revisionFile(id, rid), JSON.stringify(record) + '\n');
        return sendJson(res, 200, { ok: true, rid, revision: revisionSummary(record) });
      }
      if (!canWriteDocument(user, doc)) return sendError(res, 403, 'Forbidden');
      const rid = field(data, 'da') || '';
      if (!RID_PATTERN.test(rid)) return sendError(res, 400, 'Invalid revision id');
      const file = revisionFile(id, rid);
      if (!fs.existsSync(file)) return sendError(res, 404, 'Not found');
      fs.unlinkSync(file);
      return sendJson(res, 200, { ok: true, removed: true, rid });
    }).catch((err) => {
      if (!res.headersSent) sendError(res, err.status || 500, err.status ? err.message : 'Could not update revisions');
    });
  }

  if (pathname === '/forms' && method === 'POST') {
    const session = requireSession(req, res);
    if (!session) return;
    if (!enforceRate(req, res, 'forms', RATE_LIMIT)) return;
    const user = userFromSession(session);
    const data = await readFormOrJson(req, MAX_FORM_BYTES);
    if (!requireCsrf(req, res, session, data)) return;
    if (hasDuplicates(data)) return sendError(res, 400, 'Duplicate form fields are not accepted');
    const all = entries(data);
    if (all.length > 50) return sendError(res, 400, 'Too many form fields');
    const fields = {};
    for (const [key, value] of all) {
      if (typeof value !== 'string') return sendError(res, 400, 'Form values must be strings');
      if (key === '_csrf' || key === '_gotcha' || key === '_idempotency' || key === 'submit') continue;
      if (!/^[A-Za-z0-9_.-]{1,64}$/.test(key)) return sendError(res, 400, 'Invalid form field name');
      if (value.length > 4000) return sendError(res, 400, 'Form value is too long');
      fields[key] = value;
    }
    if (field(data, '_gotcha')) return sendJson(res, 200, { ok: true });
    const invalid = [];
    if (!fields.name || !fields.name.trim()) invalid.push('name');
    if (!fields.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)) invalid.push('email');
    if (invalid.length) return sendJson(res, 400, { ok: false, error: 'Invalid fields', fields: invalid });
    const idempotency = field(data, '_idempotency') || '';
    if (idempotency) {
      if (idempotency.length > 128) return sendError(res, 400, 'Invalid idempotency key');
      const keyFile = path.join(DIRS.forms, '.idem-' + crypto.createHash('sha256').update(idempotency).digest('hex') + '.json');
      if (fs.existsSync(keyFile)) return sendJson(res, 200, { ok: true, duplicate: true });
      writePrivate(keyFile, JSON.stringify({ key: idempotency, saved: new Date().toISOString() }) + '\n');
    }
    const id = crypto.randomBytes(8).toString('hex');
    const record = { id, user: user.username, fields, saved: new Date().toISOString() };
    writePrivate(path.join(DIRS.forms, id + '.json'), JSON.stringify(record) + '\n');
    return sendJson(res, 200, { ok: true, id });
  }

  if (pathname === '/api/forms' && method === 'GET') {
    const session = requireSession(req, res);
    if (!session) return;
    const user = userFromSession(session);
    if (user.role !== 'admin') return sendError(res, 403, 'Forbidden');
    const files = fs.readdirSync(DIRS.forms).filter((name) => /^[a-f0-9]{16}\.json$/.test(name));
    const forms = [];
    for (const name of files) {
      try { forms.push(JSON.parse(fs.readFileSync(path.join(DIRS.forms, name), 'utf8'))); } catch (err) { /* skip corrupt */ }
    }
    forms.sort((a, b) => String(b.saved || '').localeCompare(String(a.saved || '')));
    return sendJson(res, 200, { ok: true, forms });
  }

  if (pathname === '/uploads' && method === 'POST') {
    const session = requireSession(req, res);
    if (!session) return;
    if (!enforceRate(req, res, 'uploads', RATE_LIMIT)) return;
    const user = userFromSession(session);
    if (user.role === 'viewer') return sendError(res, 403, 'This role cannot upload files');
    if (!requireCsrf(req, res, session, null)) return;
    const type = mediaType(req);
    const spec = UPLOAD_TYPES[type];
    if (!spec) return sendError(res, 415, 'Upload type is not allowed');
    const filename = String(req.headers['x-filename'] || '').trim();
    if (!filename || filename.length > 128 || !/^[A-Za-z0-9._-]+$/.test(filename) || filename.includes('..')) {
      return sendError(res, 400, 'Invalid upload filename');
    }
    const ext = filename.toLowerCase().split('.').pop();
    if (![spec.ext, spec.ext === 'jpg' ? 'jpeg' : spec.ext].includes(ext)) return sendError(res, 400, 'Filename extension does not match the content type');
    const body = await readBody(req, MAX_UPLOAD_BYTES);
    if (!body.length) return sendError(res, 400, 'Upload body is empty');
    if (!spec.match(body)) return sendError(res, 415, 'Upload content does not match the content type');
    const id = crypto.randomBytes(16).toString('hex');
    const storedName = id + '.' + spec.ext;
    writePrivate(uploadPath(storedName), body);
    writePrivate(uploadPath(id + '.json'), JSON.stringify({
      id, owner: user.username, contentType: spec.type, originalName: filename, size: body.length, saved: new Date().toISOString()
    }) + '\n');
    return sendJson(res, 200, { ok: true, id, url: '/uploads/' + storedName, contentType: spec.type, size: body.length });
  }

  if (pathname.startsWith('/uploads/') && method === 'GET') {
    const name = pathname.slice('/uploads/'.length);
    if (!UPLOAD_NAME_PATTERN.test(name)) return sendError(res, 404, 'Not found');
    const data = readPrivate(uploadPath(name));
    if (!data) return sendError(res, 404, 'Not found');
    const ext = name.split('.').pop();
    const headers = Object.assign({
      'Content-Type': MIME_BY_EXT[ext],
      'Content-Length': String(data.length),
      'Cache-Control': 'private, max-age=60',
      'X-Content-Type-Options': 'nosniff'
    }, SECURITY_HEADERS, {
      'Content-Security-Policy': ext === 'svg' ? "sandbox; default-src 'none'" : JSON_CSP
    });
    if (ext === 'svg') headers['Content-Disposition'] = 'attachment; filename="' + name + '"';
    res.writeHead(200, headers);
    return res.end(data);
  }

  const allowed = pathname === '/save' || pathname === '/revisions' || pathname === '/forms' || pathname === '/uploads'
    ? (pathname === '/save' ? 'GET, POST' : 'POST')
    : null;
  if (allowed) return sendError(res, 405, 'Method not allowed', { Allow: allowed });
  return sendError(res, 404, 'Not found');
}

const server = http.createServer((req, res) => {
  Promise.resolve(handleRequest(req, res)).catch((err) => {
    if (res.headersSent) { try { res.end(); } catch (e) { /* ignore */ } return; }
    const status = err && err.status ? err.status : 500;
    sendError(res, status, status === 500 ? 'Internal server error' : String(err.message || 'Request failed'));
  });
});
server.listen(PORT, HOST, () => {
  console.log('AuroraDocs production backend example on http://' + HOST + ':' + PORT + ' (storage ' + STORAGE + ')');
});
