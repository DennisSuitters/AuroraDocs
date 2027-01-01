/* Framework-agnostic AuroraDocs backend adapter for Node 22.
 *
 * It handles the save, revisions, form submission and image upload contracts from
 * docs/SAVE-ENDPOINTS.md with Node built-ins only and the shared Node sanitiser in
 * server/render.mjs. Mount the handlers in any framework:
 *
 *   import { createAuroraBackend } from './server/aurora-backend.mjs';
 *   const backend = createAuroraBackend({
 *     storageDir: '/var/lib/aurora',
 *     authenticate: (request) => lookupUser(request.headers.authorization),
 *     authorize: (action, user, context) => verifyAccess(action, user, context),
 *     csrf: { token: process.env.AURORA_BACKEND_CSRF },
 *     allowedOrigin: 'https://docs.example.com'
 *   });
 *   http.createServer(backend.httpHandler).listen(8112, '127.0.0.1');
 *
 * The Node-style handlers are `handleSave(req, res)`, `handleRevisions(req, res)`,
 * `handleForms(req, res)` and `handleUploads(req, res)`; `httpHandler(req, res)` routes by
 * path and `handle(request)` takes a Fetch Request and returns a Fetch Response.
 *
 * Options:
 *   storageDir        absolute folder for private files (default: a temp folder outside the project)
 *   allowProjectStorage  true to permit storageDir inside the project root (default false)
 *   maxSaveBytes      2 MB, maxFormBytes 64 KB, maxUploadBytes 512 KB, maxRevisions 50
 *   authenticate      async (request) => user | null; a user needs an id (or username/name)
 *   requireAuth       default: true when authenticate is set for save, revisions and uploads;
 *                     forms stay public unless forms.requireAuth is true
 *   authorize         async (action, user, context) => boolean; return false to answer 403
 *   csrf              a token string or { token, validate, headerName, fieldName }
 *   allowedOrigin     one origin string or an array; default is the request scheme and Host
 *   trustProxy        read x-forwarded-proto for the expected origin (default false)
 *   rateLimit         120 requests per IP per bucket per minute; number or
 *                     { limit, windowMs, buckets: { save, revisions, forms, uploads } }; false turns it off
 *   tables            optional allowlist: { articles: ['body'] } for revision table and column names
 *   forms             { required, emailFields, schema, validate, requireAuth, rejectUnknown }
 *   routes            { save: '/save', revisions: '/revisions', forms: '/forms', uploads: '/uploads' }
 *   uploads           { urlPrefix: '/uploads/' }
 *   idempotencyTtlMs  how long a form _idempotency key is remembered (default 24 hours)
 *   sanitize          override the HTML sanitiser (defaults to sanitize() from server/render.mjs)
 *   onError           called with unexpected errors before a generic 500 answer
 *
 * Notes: the adapter stores files on disk; replace the storage functions or write your own
 * adapter for a database. HTML is always sanitised on the server before it is stored. The
 * adapter does not implement login: pass an `authenticate` callback from your session layer.
 * CSRF and Origin checks are optional but recommended on every deployment.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sanitize as defaultSanitize, POLICY_VERSION, POLICY_HASH } from './render.mjs';
import { SECURITY_HEADERS, JSON_CSP } from '../scripts/security-headers.mjs';

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(MODULE_DIR, '..');
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const IDENT_PATTERN = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const REV_ID_PATTERN = /^[0-9]{1,18}$/;
const UPLOAD_NAME_PATTERN = /^[a-f0-9]{32}\.(png|jpg|gif|webp|svg)$/;
const MARKUP_PROFILES = ['html', 'plain', 'email'];
const FIELD_NAME_PATTERN = /^[A-Za-z0-9_.-]{1,64}$/;
const SPECIAL_FORM_FIELDS = new Set(['_csrf', '_gotcha', '_idempotency', 'submit']);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UPLOAD_TYPES = {
  'image/png': {
    ext: 'png', type: 'image/png',
    match: (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  },
  'image/jpeg': {
    ext: 'jpg', type: 'image/jpeg',
    match: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
  },
  'image/gif': {
    ext: 'gif', type: 'image/gif',
    match: (b) => b.length >= 6 && /^GIF8[79]a$/.test(b.toString('ascii', 0, 6))
  },
  'image/webp': {
    ext: 'webp', type: 'image/webp',
    match: (b) => b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP'
  },
  'image/svg+xml': {
    ext: 'svg', type: 'image/svg+xml',
    match: (b) => {
      const head = b.toString('utf8').trimStart().slice(0, 300).toLowerCase();
      return head.startsWith('<svg') || (head.startsWith('<?xml') && /<svg[\s>]/.test(head));
    }
  }
};
const MIME_BY_EXT = {
  png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml'
};

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function positiveInt(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

function timingEqual(left, right) {
  const a = Buffer.from(String(left == null ? '' : left), 'utf8');
  const b = Buffer.from(String(right == null ? '' : right), 'utf8');
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

function checksum(text) {
  return 'sha256:' + crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function normalizePath(value) {
  let p = String(value).replace(/\\/g, '/');
  let prefix = '';
  if (/^[A-Za-z]:\//.test(p)) {
    prefix = p.slice(0, 2).toUpperCase() + '/';
    p = p.slice(3);
  } else if (p.startsWith('/')) {
    prefix = '/';
    p = p.replace(/^\/+/, '');
  }
  const parts = [];
  for (const part of p.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') { parts.pop(); continue; }
    parts.push(part);
  }
  return (prefix + parts.join('/')).replace(/\/+$/, '') || (prefix === '/' ? '/' : '.');
}

function isInsideProject(dir) {
  const root = normalizePath(fs.existsSync(PROJECT_ROOT) ? fs.realpathSync(PROJECT_ROOT) : PROJECT_ROOT);
  const target = normalizePath(dir);
  if (root === '/') return true;
  return target === root || target.startsWith(root + '/');
}

function resolveStorageDir(storageDir, allowProjectStorage) {
  let dir;
  if (storageDir) {
    if (!path.isAbsolute(String(storageDir))) throw new Error('storageDir must be an absolute path');
    const resolved = path.resolve(String(storageDir));
    let checked = resolved;
    if (!fs.existsSync(checked)) {
      const parent = fs.existsSync(path.dirname(checked)) ? fs.realpathSync(path.dirname(checked)) : path.dirname(checked);
      checked = path.join(parent, path.basename(checked));
    } else {
      checked = fs.realpathSync(checked);
    }
    dir = normalizePath(checked);
    if (!allowProjectStorage && isInsideProject(dir)) {
      throw new Error('storageDir must be outside the project root; set allowProjectStorage: true to override');
    }
    return dir;
  }
  dir = path.join(os.tmpdir(), 'aurora-backend-' + crypto.createHash('sha256').update(PROJECT_ROOT).digest('hex').slice(0, 12));
  if (!allowProjectStorage && isInsideProject(dir)) {
    throw new Error('The default storage directory must be outside the project root');
  }
  return normalizePath(dir);
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  try { fs.chmodSync(dir, 0o700); } catch (err) { /* platforms without POSIX modes */ }
}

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

function mediaType(headers) {
  return String(headers['content-type'] || '').split(';')[0].trim().toLowerCase();
}

function lowerHeaders(source) {
  const out = {};
  if (!source) return out;
  if (typeof source.forEach === 'function' && typeof source.get === 'function') {
    source.forEach((value, key) => { out[String(key).toLowerCase()] = String(value); });
    return out;
  }
  if (Array.isArray(source)) {
    for (const pair of source) if (pair && pair.length >= 2) out[String(pair[0]).toLowerCase()] = String(pair[1]);
    return out;
  }
  for (const key of Object.keys(source)) {
    const value = source[key];
    if (Array.isArray(value)) out[key.toLowerCase()] = value.join(', ');
    else if (value != null) out[key.toLowerCase()] = String(value);
  }
  return out;
}

function header(request, name) {
  return request.headers[String(name).toLowerCase()];
}

function queryValue(request, name) {
  const q = request.query;
  if (!q) return null;
  if (typeof q.get === 'function') return q.get(name);
  const value = q[name];
  return Array.isArray(value) ? (value[0] == null ? null : String(value[0])) : (value == null ? null : String(value));
}

/** Parsed form fields: entries keep duplicates and non-string values for validation. */
function makeFields() {
  const entries = [];
  return {
    entries,
    add(name, value) { entries.push({ name: String(name), value: typeof value === 'string' ? value : null }); },
    one(name) {
      const hit = entries.find((e) => e.name === name);
      return hit && hit.value !== null ? hit.value : null;
    },
    has(name) { return entries.some((e) => e.name === name); },
    duplicates() {
      const seen = new Set();
      for (const entry of entries) {
        if (seen.has(entry.name)) return true;
        seen.add(entry.name);
      }
      return false;
    },
    nonString() { return entries.some((e) => e.value === null); },
    firstValues() {
      const out = {};
      for (const entry of entries) {
        if (!Object.prototype.hasOwnProperty.call(out, entry.name)) out[entry.name] = entry.value;
      }
      return out;
    }
  };
}

async function parseBody(request, buffer) {
  const type = mediaType(request.headers);
  const fields = makeFields();
  if (type === 'multipart/form-data') {
    let form;
    try {
      form = await new Request('http://localhost/', {
        method: 'POST', headers: { 'content-type': request.headers['content-type'] || '' }, body: buffer
      }).formData();
    } catch (err) {
      throw httpError(400, 'Could not parse the form body');
    }
    for (const [name, value] of form.entries()) fields.add(name, typeof value === 'string' ? value : null);
    return fields;
  }
  if (type === 'application/json') {
    const text = buffer.toString('utf8').trim();
    if (!text) return fields;
    let data;
    try { data = JSON.parse(text); } catch (err) { throw httpError(400, 'Invalid JSON'); }
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw httpError(400, 'Expected a JSON object');
    for (const key of Object.keys(data)) fields.add(key, typeof data[key] === 'string' ? data[key] : null);
    return fields;
  }
  if (type === 'application/x-www-form-urlencoded') {
    for (const [name, value] of new URLSearchParams(buffer.toString('utf8'))) fields.add(name, value);
    return fields;
  }
  if (!buffer.length) return fields;
  throw httpError(400, 'Unsupported content type');
}

function readBodyBuffer(request, cap) {
  const declared = Number(header(request, 'content-length') || 0);
  if (Number.isFinite(declared) && declared > cap) throw httpError(413, 'Request body is too large');
  const body = request.body || Buffer.alloc(0);
  if (body.length > cap) throw httpError(413, 'Request body is too large');
  return body;
}

function parseSchema(schema) {
  if (!schema) return null;
  if (typeof schema === 'string') {
    let parsed;
    try { parsed = JSON.parse(fs.readFileSync(schema, 'utf8')); } catch (err) {
      throw new Error('Could not read the forms schema: ' + err.message);
    }
    schema = parsed;
  }
  if (!schema || typeof schema !== 'object' || schema.version !== 1 || !Array.isArray(schema.fields)) {
    throw new Error('Forms schema must have version 1 and a fields array');
  }
  return schema;
}

function parseCondition(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  const groups = [];
  for (const or of text.split('|')) {
    const terms = [];
    for (const part of or.split('&')) {
      const term = part.trim();
      const match = /^([A-Za-z0-9_][A-Za-z0-9_.[\]-]{0,63})(?:(!=|~=|\^=|\$=|=)(.*))?$/.exec(term);
      if (!match) return null;
      terms.push({ field: match[1], op: match[2] || 'truthy', value: match[3] || '' });
    }
    if (terms.length) groups.push(terms);
  }
  return groups.length ? groups : null;
}

function conditionHolds(fields, raw) {
  const groups = parseCondition(raw);
  if (!groups) return true;
  return groups.some((terms) => terms.every((term) => {
    const value = fields[term.field];
    const has = typeof value === 'string' && value !== '';
    if (term.op === 'truthy') return has;
    if (term.op === '!=') return value !== term.value;
    if (term.op === '~=') return typeof value === 'string' && value.indexOf(term.value) >= 0;
    if (term.op === '^=') return typeof value === 'string' && value.startsWith(term.value);
    if (term.op === '$=') return typeof value === 'string' && value.endsWith(term.value);
    return value === term.value;
  }));
}

function schemaInvalidFields(schema, fields, specials) {
  const invalid = [];
  if (!schema) return invalid;
  const known = new Set(schema.fields.map((f) => f.name));
  for (const name of Object.keys(fields)) {
    if (!known.has(name) && !specials.has(name)) invalid.push(name);
  }
  for (const field of schema.fields) {
    if (field.condition && !conditionHolds(fields, field.condition)) continue;
    const value = typeof fields[field.name] === 'string' ? fields[field.name] : '';
    if (value.trim() === '') {
      if (field.required) invalid.push(field.name);
      continue;
    }
    let bad = false;
    if (Array.isArray(field.options) && field.options.length && !field.options.includes(value)) bad = true;
    if (field.maxLength != null && Array.from(value).length > field.maxLength) bad = true;
    if (field.minLength != null && Array.from(value).length < field.minLength) bad = true;
    if (field.pattern) {
      try { if (!(new RegExp(field.pattern)).test(value)) bad = true; } catch (err) { bad = true; }
    }
    if (field.type === 'email' && !EMAIL_PATTERN.test(value)) bad = true;
    if (field.type === 'number' && !Number.isFinite(Number(value))) bad = true;
    if (field.type === 'url') {
      try { new URL(value); } catch (err) { bad = true; }
    }
    if (bad) invalid.push(field.name);
  }
  return invalid;
}

export function createAuroraBackend(userOptions) {
  const options = userOptions || {};
  const storageDir = resolveStorageDir(options.storageDir, options.allowProjectStorage === true);
  const sanitize = typeof options.sanitize === 'function' ? options.sanitize : defaultSanitize;
  const sanitizeOptions = options.sanitizeOptions || {};
  const maxSaveBytes = positiveInt(options.maxSaveBytes, 2 * 1024 * 1024);
  const maxFormBytes = positiveInt(options.maxFormBytes, 64 * 1024);
  const maxUploadBytes = positiveInt(options.maxUploadBytes, 512 * 1024);
  const maxRevisions = positiveInt(options.maxRevisions, 50);
  const maxFields = positiveInt(options.maxFields, 50);
  const maxFieldBytes = positiveInt(options.maxFieldBytes, 4000);
  const maxIdempotencyTtlMs = positiveInt(options.idempotencyTtlMs, 24 * 60 * 60 * 1000);
  const routes = Object.assign({ save: '/save', revisions: '/revisions', forms: '/forms', uploads: '/uploads' }, options.routes || {});
  const uploadsPrefix = String((options.uploads && options.uploads.urlPrefix) || (routes.uploads.replace(/\/$/, '') + '/'));
  const tables = options.tables || null;
  const trustProxy = options.trustProxy === true;

  const dirs = {
    documents: path.join(storageDir, 'documents'),
    revisions: path.join(storageDir, 'revisions'),
    forms: path.join(storageDir, 'forms'),
    uploads: path.join(storageDir, 'uploads'),
    locks: path.join(storageDir, 'locks')
  };
  ensureDir(storageDir);
  for (const dir of Object.values(dirs)) ensureDir(dir);

  // --------------------------------------------------------------- origin, CSRF, rate
  function requestProto(request) {
    if (trustProxy) {
      const forwarded = String(header(request, 'x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
      if (forwarded === 'https' || forwarded === 'http') return forwarded;
    }
    return request.proto === 'https' ? 'https' : 'http';
  }

  function expectedOrigin(request) {
    const configured = options.allowedOrigins || options.allowedOrigin;
    if (configured) return configured;
    const host = header(request, 'host') || '127.0.0.1';
    return requestProto(request) + '://' + host;
  }

  function originAllowed(request, write) {
    const origin = header(request, 'origin');
    if (origin) {
      const expected = expectedOrigin(request);
      const list = Array.isArray(expected) ? expected : [expected];
      const clean = String(origin).replace(/\/$/, '');
      return list.some((item) => clean === String(item).replace(/\/$/, ''));
    }
    if (write && String(header(request, 'sec-fetch-site') || '').toLowerCase() === 'cross-site') return false;
    return true;
  }

  function csrfConfig() {
    const raw = options.csrf;
    if (!raw) return null;
    if (typeof raw === 'string') return { token: raw };
    return raw;
  }

  async function csrfAllowed(request, user, fields) {
    const cfg = csrfConfig();
    if (!cfg) return true;
    const headerName = String(cfg.headerName || 'x-aurora-csrf').toLowerCase();
    const fieldName = cfg.fieldName || '_csrf';
    const fromHeader = header(request, headerName) || '';
    const fromField = fields ? (fields.one(fieldName) || '') : '';
    const sent = fromHeader || fromField;
    if (typeof cfg.validate === 'function') {
      return Boolean(await cfg.validate({ token: sent, header: fromHeader, field: fromField, user, request }));
    }
    const token = String(cfg.token || '');
    return token.length > 0 && timingEqual(sent, token);
  }

  const rateRaw = options.rateLimit === undefined ? 120 : options.rateLimit;
  const rate = rateRaw === false || rateRaw === 0 || rateRaw === null
    ? null
    : (typeof rateRaw === 'number' ? { limit: rateRaw, windowMs: 60000, buckets: {} }
      : {
          limit: positiveInt(rateRaw.limit, 120),
          windowMs: positiveInt(rateRaw.windowMs, 60000),
          buckets: rateRaw.buckets || {}
        });
  const rateHits = new Map();

  function rateAllowed(request, bucket) {
    if (!rate) return true;
    const limit = positiveInt(rate.buckets[bucket], rate.limit);
    const ip = request.ip || 'unknown';
    const key = bucket + ':' + ip;
    const now = Date.now();
    const recent = (rateHits.get(key) || []).filter((at) => now - at < rate.windowMs);
    if (recent.length >= limit) { rateHits.set(key, recent); return false; }
    recent.push(now);
    rateHits.set(key, recent);
    if (rateHits.size > 5000) {
      for (const [k, times] of rateHits) if (!times.some((at) => now - at < rate.windowMs)) rateHits.delete(k);
    }
    return true;
  }

  async function enforceRate(request, bucket) {
    if (rateAllowed(request, bucket)) return;
    const retry = Math.max(1, Math.ceil(rate.windowMs / 1000));
    const err = httpError(429, 'Too many requests; try again shortly');
    err.headers = { 'Retry-After': String(retry) };
    throw err;
  }

  // --------------------------------------------------------------- auth and roles
  function normalizeUser(user) {
    if (!user || typeof user !== 'object') return null;
    const id = String(user.id || user.username || user.name || '').trim();
    if (!id) return null;
    return Object.assign({}, user, { id, role: String(user.role || 'editor') });
  }

  function formsRequireAuth() {
    return Boolean(options.forms && options.forms.requireAuth === true);
  }

  function requireAuth(route) {
    if (route === 'forms') return formsRequireAuth();
    if (typeof options.requireAuth === 'boolean') return options.requireAuth;
    return typeof options.authenticate === 'function';
  }

  async function resolveUser(request, route) {
    let user = null;
    if (typeof options.authenticate === 'function') {
      try {
        user = normalizeUser(await options.authenticate({
          method: request.method, path: request.pathname, headers: request.headers,
          query: request.query, ip: request.ip
        }));
      } catch (err) {
        throw httpError(401, 'Authentication failed');
      }
    }
    if (user) return user;
    if (requireAuth(route)) throw httpError(401, 'Authentication required');
    return { id: 'anonymous', role: 'editor' };
  }

  function canWrite(user) {
    return Boolean(user) && user.readOnly !== true && user.role !== 'viewer';
  }

  async function authorize(action, user, context) {
    if (typeof options.authorize !== 'function') return true;
    let allowed;
    try {
      allowed = await options.authorize(action, user, context);
    } catch (err) {
      throw httpError(403, 'Not allowed');
    }
    return Boolean(allowed);
  }

  // --------------------------------------------------------------- responses and locks
  function jsonResponse(status, payload, extra) {
    return {
      status,
      headers: Object.assign({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': JSON_CSP
      }, SECURITY_HEADERS, extra || {}),
      body: JSON.stringify(payload)
    };
  }

  function errorResponse(err) {
    const status = err && Number.isInteger(err.status) ? err.status : 500;
    const message = status === 500 ? 'Internal server error' : String(err.message || 'Request failed');
    return jsonResponse(status, { ok: false, error: message }, err && err.headers ? err.headers : undefined);
  }

  // Cross-process lock directory under storage. A stale lock older than 30 s is moved aside.
  const lockQueues = new Map();
  async function acquireLock(key) {
    const dir = path.join(dirs.locks, crypto.createHash('sha256').update(key).digest('hex').slice(0, 32) + '.lock');
    const token = crypto.randomBytes(12).toString('hex');
    const deadline = Date.now() + 10000;
    for (;;) {
      try {
        fs.mkdirSync(dir);
        fs.writeFileSync(path.join(dir, 'owner'), token, { mode: 0o600 });
        return () => {
          try {
            if (fs.readFileSync(path.join(dir, 'owner'), 'utf8') !== token) return;
            fs.unlinkSync(path.join(dir, 'owner'));
            fs.rmdirSync(dir);
          } catch (err) { /* another holder recovered it */ }
        };
      } catch (err) {
        if (err.code !== 'EEXIST') throw err;
        try {
          const age = Date.now() - fs.statSync(dir).mtimeMs;
          if (age > 30000) {
            const stale = dir + '.stale.' + process.pid + '.' + Date.now();
            fs.renameSync(dir, stale);
            fs.rmSync(stale, { recursive: true, force: true });
            continue;
          }
        } catch (statErr) { /* holder released or recovered it; retry */ }
        if (Date.now() > deadline) throw httpError(503, 'Could not lock the document');
        await new Promise((resolve) => setTimeout(resolve, 15));
      }
    }
  }

  function withDocumentLock(key, task) {
    const previous = lockQueues.get(key) || Promise.resolve();
    const run = previous.then(async () => {
      const release = await acquireLock(key);
      try { return await task(); } finally { release(); }
    });
    const tail = run.catch(() => {});
    lockQueues.set(key, tail);
    tail.then(() => { if (lockQueues.get(key) === tail) lockQueues.delete(key); });
    return run;
  }

  // --------------------------------------------------------------- documents
  function docPaths(id) {
    return { html: path.join(dirs.documents, id + '.html'), meta: path.join(dirs.documents, id + '.json') };
  }

  function readDocument(id) {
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

  function documentPublic(doc) {
    if (!doc) return null;
    return { owner: doc.meta.owner || null, markup: doc.meta.markup || 'html', checksum: doc.checksum, saved: doc.meta.saved || null };
  }

  function preconditionValue(raw) {
    let value = String(raw == null ? '' : raw).trim();
    if (!value || value === '*') return value;
    if (value.slice(0, 2).toLowerCase() === 'w/') value = value.slice(2);
    return value.replace(/^"|"$/g, '');
  }

  async function processSave(request, method) {
    const write = method !== 'GET' && method !== 'HEAD';
    if (method !== 'GET' && method !== 'POST') {
      return jsonResponse(405, { ok: false, error: 'Method not allowed' }, { Allow: 'GET, POST' });
    }
    if (!originAllowed(request, write)) return jsonResponse(403, { ok: false, error: 'Origin is not allowed or the request is cross-site' });
    if (write) await enforceRate(request, 'save');
    const user = await resolveUser(request, 'save');

    if (method === 'GET') {
      const id = queryValue(request, 'id');
      if (!id) return jsonResponse(405, { ok: false, error: 'Use POST, or GET with an id' }, { Allow: 'GET, POST' });
      if (!ID_PATTERN.test(id)) return jsonResponse(400, { ok: false, error: 'Invalid document id' });
      const doc = readDocument(id);
      if (!(await authorize('save.read', user, {
        docId: id, document: documentPublic(doc), request
      }))) return jsonResponse(403, { ok: false, error: 'Forbidden' });
      if (!doc) return jsonResponse(404, { ok: false, error: 'Not found' });
      if (!doc.checksumMatches) return jsonResponse(409, { ok: false, error: 'Saved HTML does not match its metadata checksum' });
      const payload = {
        ok: true, id, html: doc.html, markup: doc.meta.markup || 'html',
        markupVersion: doc.meta.markupVersion || 1, saved: doc.meta.saved || null,
        checksum: doc.checksum, checksumValid: true
      };
      if (doc.meta.policyVersion !== undefined) payload.policyVersion = doc.meta.policyVersion;
      if (doc.meta.policyHash !== undefined) payload.policyHash = doc.meta.policyHash;
      return jsonResponse(200, payload, { ETag: '"' + doc.checksum + '"' });
    }

    const body = readBodyBuffer(request, maxSaveBytes);
    const fields = await parseBody(request, body);
    const id = fields.one('id');
    const html = fields.one('content');
    if (!id || html === null) return jsonResponse(400, { ok: false, error: 'Expected content and id fields' });
    if (!ID_PATTERN.test(id)) {
      return jsonResponse(400, { ok: false, error: 'The id may use A-Z, a-z, 0-9, _ and - only, up to 64 characters' });
    }
    if (!(await csrfAllowed(request, user, fields))) {
      return jsonResponse(403, { ok: false, error: 'CSRF token is missing or invalid' });
    }
    if (!canWrite(user)) return jsonResponse(403, { ok: false, error: 'This role cannot write' });
    const version = String(header(request, 'x-aurora-markup-version') || '1').trim();
    if (version !== '1') return jsonResponse(400, { ok: false, error: 'Unsupported markup metadata version' });
    const markup = String(header(request, 'x-aurora-markup') || fields.one('markup') || 'html').trim().toLowerCase();
    if (MARKUP_PROFILES.indexOf(markup) < 0) return jsonResponse(400, { ok: false, error: 'Unknown markup profile' });

    return withDocumentLock('save:' + id, async () => {
      const existing = readDocument(id);
      if (!(await authorize('save.write', user, {
        docId: id, document: documentPublic(existing), request
      }))) return jsonResponse(403, { ok: false, error: 'Forbidden' });
      if (existing && !existing.checksumMatches) {
        return jsonResponse(409, { ok: false, error: 'Saved HTML does not match its metadata checksum' });
      }
      const current = existing ? existing.checksum : null;
      const ifMatch = String(header(request, 'if-match') || fields.one('expectedChecksum') || '').trim();
      const ifNoneMatch = String(header(request, 'if-none-match') || fields.one('ifNoneMatch') || '').trim();
      const expected = preconditionValue(ifMatch);
      const conflict = (ifNoneMatch === '*' && current !== null)
        || (ifMatch === '*' && current === null)
        || (expected !== '' && expected !== '*' && expected !== current);
      if (conflict) {
        return jsonResponse(412, { ok: false, id, error: 'conflict', current }, current ? { ETag: '"' + current + '"' } : undefined);
      }
      let clean;
      try { clean = sanitize(html, sanitizeOptions); } catch (err) { throw httpError(400, 'Could not sanitise the document'); }
      if (Buffer.byteLength(clean, 'utf8') > maxSaveBytes) {
        return jsonResponse(413, { ok: false, error: 'Document too large after sanitising' });
      }
      const digest = checksum(clean);
      const saved = new Date().toISOString();
      const meta = {
        owner: existing && existing.meta.owner ? existing.meta.owner : user.id,
        markup, markupVersion: 1, checksum: digest, checksumAlgorithm: 'sha256', saved,
        policyVersion: POLICY_VERSION, policyHash: POLICY_HASH
      };
      writePrivate(docPaths(id).html, clean);
      writePrivate(docPaths(id).meta, JSON.stringify(meta, null, 2) + '\n');
      return jsonResponse(200, {
        ok: true, id, markup, markupVersion: 1,
        bytes: Buffer.byteLength(clean, 'utf8'), saved, checksum: digest
      }, { ETag: '"' + digest + '"' });
    });
  }

  // --------------------------------------------------------------- revisions
  function revisionFile(table, column, id) {
    return path.join(dirs.revisions, table, column, id + '.json');
  }

  function readRevisions(table, column, id) {
    const raw = readPrivate(revisionFile(table, column, id));
    if (!raw) return { nextId: 1, records: [] };
    let data;
    try { data = JSON.parse(raw.toString('utf8')); } catch (err) { throw httpError(500, 'Stored revisions are invalid'); }
    return {
      nextId: positiveInt(data.nextId, 1),
      records: Array.isArray(data.records) ? data.records : []
    };
  }

  function writeRevisions(table, column, id, data) {
    writePrivate(revisionFile(table, column, id), JSON.stringify(data, null, 2) + '\n');
  }

  function revisionSummary(record) {
    return { id: record.id, label: record.label || '', author: record.author || '', at: record.at, bytes: Buffer.byteLength(record.da || '', 'utf8') };
  }

  function revisionList(data) {
    return data.records.slice().sort((a, b) => b.id - a.id).map(revisionSummary);
  }

  function tableAllowed(table, column) {
    if (!tables) return true;
    if (!Object.prototype.hasOwnProperty.call(tables, table)) return false;
    return Array.isArray(tables[table]) && tables[table].indexOf(column) >= 0;
  }

  async function processRevisions(request, method) {
    const write = method !== 'GET' && method !== 'HEAD';
    if (method !== 'POST') return jsonResponse(405, { ok: false, error: 'Method not allowed' }, { Allow: 'POST' });
    if (!originAllowed(request, write)) return jsonResponse(403, { ok: false, error: 'Origin is not allowed or the request is cross-site' });
    await enforceRate(request, 'revisions');
    const user = await resolveUser(request, 'revisions');
    const body = readBodyBuffer(request, maxSaveBytes);
    const fields = await parseBody(request, body);
    const action = fields.one('a') || '';
    const id = fields.one('id') || '';
    const table = fields.one('t') || '';
    const column = fields.one('c') || '';
    if (['list', 'get', 'save', 'remove'].indexOf(action) < 0) {
      return jsonResponse(400, { ok: false, error: 'Unknown or missing action (a)' });
    }
    if (!REV_ID_PATTERN.test(id) || Number(id) <= 0) return jsonResponse(400, { ok: false, error: 'Invalid id' });
    if (!IDENT_PATTERN.test(table)) return jsonResponse(400, { ok: false, error: 'Unknown table' });
    if (!IDENT_PATTERN.test(column) || !tableAllowed(table, column)) {
      return jsonResponse(400, { ok: false, error: 'Unknown column for this table' });
    }
    const mutating = action === 'save' || action === 'remove';
    if (mutating && !(await csrfAllowed(request, user, fields))) {
      return jsonResponse(403, { ok: false, error: 'CSRF token is missing or invalid' });
    }
    if (action === 'save' || action === 'remove') {
      if (!canWrite(user)) return jsonResponse(403, { ok: false, error: 'This role cannot write' });
    }
    const context = { docId: id, table, column, request };
    if (action === 'get' || action === 'remove') {
      const revIdText = fields.one('da') || '';
      context.revisionId = revIdText;
    }
    if (!(await authorize('revisions.' + action, user, context))) {
      return jsonResponse(403, { ok: false, error: 'Forbidden' });
    }

    if (action === 'list' || action === 'get') {
      const data = readRevisions(table, column, id);
      if (action === 'list') return jsonResponse(200, { ok: true, revisions: revisionList(data) });
      const revIdText = fields.one('da') || '';
      if (!REV_ID_PATTERN.test(revIdText) || Number(revIdText) <= 0) {
        return jsonResponse(400, { ok: false, error: 'Invalid revision id in da' });
      }
      const target = Number(revIdText);
      const record = data.records.find((item) => item.id === target);
      if (!record) return jsonResponse(404, { ok: false, error: 'Revision not found' });
      const payload = { ok: true, id: record.id, label: record.label || '', author: record.author || '', at: record.at, da: record.da || '' };
      if (typeof record.dd === 'string' && record.dd !== '') payload.dd = record.dd;
      return jsonResponse(200, payload);
    }

    return withDocumentLock('rev:' + table + ':' + column + ':' + id, async () => {
      const data = readRevisions(table, column, id);
      if (action === 'save') {
        const html = fields.one('da');
        if (html === null || html === '') return jsonResponse(400, { ok: false, error: 'Missing HTML in da' });
        if (Buffer.byteLength(html, 'utf8') > maxSaveBytes) return jsonResponse(413, { ok: false, error: 'Content too large' });
        const dd = fields.one('dd') || '';
        if (dd !== '') {
          if (Buffer.byteLength(dd, 'utf8') > 262144) return jsonResponse(413, { ok: false, error: 'Revision data too large' });
          let parsed;
          try { parsed = JSON.parse(dd); } catch (err) { return jsonResponse(400, { ok: false, error: 'Invalid revision data in dd' }); }
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return jsonResponse(400, { ok: false, error: 'Invalid revision data in dd' });
          }
          for (const key of Object.keys(parsed)) {
            if (key.indexOf('cms.') !== 0) return jsonResponse(400, { ok: false, error: 'Revision data may only hold cms. keys.' });
          }
        }
        const labelRaw = fields.one('label');
        const authorRaw = fields.one('author');
        const label = labelRaw === null ? new Date().toISOString().slice(0, 16).replace('T', ' ') : labelRaw.trim();
        const author = authorRaw === null ? user.id : authorRaw.trim();
        if (Buffer.byteLength(label, 'utf8') > 200 || /[\x00-\x1F\x7F]/.test(label)) {
          return jsonResponse(400, { ok: false, error: 'Invalid label' });
        }
        if (Buffer.byteLength(author, 'utf8') > 120 || /[\x00-\x1F\x7F]/.test(author)) {
          return jsonResponse(400, { ok: false, error: 'Invalid author' });
        }
        let clean;
        try { clean = sanitize(html, sanitizeOptions); } catch (err) { throw httpError(400, 'Could not sanitise the revision'); }
        const record = {
          id: data.nextId, label, author, at: Date.now(), da: clean,
          dd: dd === '' ? null : dd
        };
        const records = [record].concat(data.records).sort((a, b) => b.id - a.id).slice(0, maxRevisions);
        writeRevisions(table, column, id, { nextId: data.nextId + 1, records });
        return jsonResponse(200, {
          ok: true, id: record.id, label: record.label, author: record.author, at: record.at,
          revisions: revisionList({ records })
        });
      }
      const revIdText = fields.one('da') || '';
      if (!REV_ID_PATTERN.test(revIdText) || Number(revIdText) <= 0) {
        return jsonResponse(400, { ok: false, error: 'Invalid revision id in da' });
      }
      const target = Number(revIdText);
      const before = data.records.length;
      const records = data.records.filter((item) => item.id !== target);
      const removed = records.length !== before;
      if (removed) writeRevisions(table, column, id, { nextId: data.nextId, records });
      return jsonResponse(200, { ok: true, removed, revisions: revisionList({ records }) });
    });
  }

  // --------------------------------------------------------------- forms
  const formSchema = parseSchema(options.forms && options.forms.schema);
  const formOptions = options.forms || {};
  const formRequired = Array.isArray(formOptions.required) ? formOptions.required : ['name', 'email'];
  const formEmailFields = Array.isArray(formOptions.emailFields) ? formOptions.emailFields : ['email'];
  const rejectUnknownFormFields = formOptions.rejectUnknown !== false;

  function formInvalid(fields, values) {
    const invalid = [];
    for (const name of formRequired) {
      const value = values[name];
      if (typeof value !== 'string' || value.trim() === '') invalid.push(name);
    }
    for (const name of formEmailFields) {
      const value = values[name];
      if (typeof value === 'string' && value.trim() !== '' && !EMAIL_PATTERN.test(value)) invalid.push(name);
    }
    if (formSchema) {
      const specials = rejectUnknownFormFields ? SPECIAL_FORM_FIELDS : new Set([].concat(Array.from(SPECIAL_FORM_FIELDS), Object.keys(values)));
      for (const name of schemaInvalidFields(formSchema, values, specials)) invalid.push(name);
    }
    if (typeof formOptions.validate === 'function') {
      const extra = formOptions.validate(values);
      if (Array.isArray(extra)) for (const name of extra) invalid.push(String(name));
      else if (extra && typeof extra === 'object') for (const name of Object.keys(extra)) {
        if (extra[name]) invalid.push(String(name));
      } else if (typeof extra === 'string' && extra) invalid.push(extra);
    }
    return Array.from(new Set(invalid));
  }

  async function processForms(request, method) {
    const write = method !== 'GET' && method !== 'HEAD';
    if (method !== 'POST') return jsonResponse(405, { ok: false, error: 'Method not allowed' }, { Allow: 'POST' });
    if (!originAllowed(request, write)) return jsonResponse(403, { ok: false, error: 'Origin is not allowed or the request is cross-site' });
    await enforceRate(request, 'forms');
    const user = await resolveUser(request, 'forms');
    const body = readBodyBuffer(request, maxFormBytes);
    const parsed = await parseBody(request, body);
    if (!(await csrfAllowed(request, user, parsed))) {
      return jsonResponse(403, { ok: false, error: 'CSRF token is missing or invalid' });
    }
    if (parsed.duplicates()) return jsonResponse(400, { ok: false, error: 'Duplicate form fields are not accepted' });
    if (parsed.entries.length > maxFields) return jsonResponse(400, { ok: false, error: 'Too many form fields' });
    const values = {};
    for (const entry of parsed.entries) {
      if (entry.value === null) return jsonResponse(400, { ok: false, error: 'Form values must be strings' });
      if (SPECIAL_FORM_FIELDS.has(entry.name)) continue;
      if (!FIELD_NAME_PATTERN.test(entry.name)) return jsonResponse(400, { ok: false, error: 'Invalid form field name' });
      if (entry.value.length > maxFieldBytes) return jsonResponse(400, { ok: false, error: 'Form value is too long' });
      values[entry.name] = entry.value;
    }
    if ((parsed.one('_gotcha') || '').trim() !== '') return jsonResponse(200, { ok: true });
    if (!(await authorize('forms.submit', user, { docId: null, fields: values, request }))) {
      return jsonResponse(403, { ok: false, error: 'Forbidden' });
    }
    const invalid = formInvalid(parsed, values);
    if (invalid.length) return jsonResponse(400, { ok: false, error: 'Invalid fields', fields: invalid });

    const idempotency = (parsed.one('_idempotency') || '').trim();
    if (idempotency !== '') {
      if (idempotency.length > 128) return jsonResponse(400, { ok: false, error: 'Invalid idempotency key' });
      const keyFile = path.join(dirs.forms, '.idem-' + crypto.createHash('sha256').update(idempotency).digest('hex') + '.json');
      const existing = readPrivate(keyFile);
      if (existing) {
        let saved = 0;
        try { saved = Number(JSON.parse(existing.toString('utf8')).saved || 0); } catch (err) { saved = 0; }
        if (Date.now() - saved < maxIdempotencyTtlMs) return jsonResponse(200, { ok: true, duplicate: true });
      }
      writePrivate(keyFile, JSON.stringify({ key: idempotency, saved: Date.now() }) + '\n');
    }
    const id = crypto.randomBytes(8).toString('hex');
    const record = { id, user: user.id, fields: values, saved: new Date().toISOString() };
    writePrivate(path.join(dirs.forms, id + '.json'), JSON.stringify(record) + '\n');
    return jsonResponse(200, { ok: true, id });
  }

  // --------------------------------------------------------------- uploads
  function uploadPath(name) {
    return path.join(dirs.uploads, name);
  }

  async function processUploads(request, method, downloadName) {
    if (method === 'GET') {
      const name = downloadName || '';
      if (!UPLOAD_NAME_PATTERN.test(name)) return jsonResponse(404, { ok: false, error: 'Not found' });
      const data = readPrivate(uploadPath(name));
      if (!data) return jsonResponse(404, { ok: false, error: 'Not found' });
      let user = null;
      if (typeof options.authenticate === 'function') {
        try {
          user = normalizeUser(await options.authenticate({
            method: request.method, path: request.pathname, headers: request.headers,
            query: request.query, ip: request.ip
          }));
        } catch (err) { user = null; }
      }
      if (!(await authorize('uploads.read', user || { id: 'anonymous', role: 'guest' }, { filename: name, request }))) {
        return jsonResponse(403, { ok: false, error: 'Forbidden' });
      }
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
      return { status: 200, headers, body: data };
    }
    const write = method !== 'GET' && method !== 'HEAD';
    if (method !== 'POST') return jsonResponse(405, { ok: false, error: 'Method not allowed' }, { Allow: 'POST' });
    if (!originAllowed(request, write)) return jsonResponse(403, { ok: false, error: 'Origin is not allowed or the request is cross-site' });
    await enforceRate(request, 'uploads');
    const user = await resolveUser(request, 'uploads');
    if (!(await csrfAllowed(request, user, null))) {
      return jsonResponse(403, { ok: false, error: 'CSRF token is missing or invalid' });
    }
    if (!canWrite(user)) return jsonResponse(403, { ok: false, error: 'This role cannot write' });
    const type = mediaType(request.headers);
    const spec = UPLOAD_TYPES[type];
    if (!spec) return jsonResponse(415, { ok: false, error: 'Upload type is not allowed' });
    const filename = String(header(request, 'x-filename') || '').trim();
    if (!filename || filename.length > 128 || !/^[A-Za-z0-9._-]+$/.test(filename) || filename.indexOf('..') >= 0) {
      return jsonResponse(400, { ok: false, error: 'Invalid upload filename' });
    }
    const ext = filename.toLowerCase().split('.').pop();
    const allowedExt = spec.ext === 'jpg' ? ['jpg', 'jpeg'] : [spec.ext];
    if (allowedExt.indexOf(ext) < 0) {
      return jsonResponse(400, { ok: false, error: 'Filename extension does not match the content type' });
    }
    if (!(await authorize('uploads.write', user, { filename, contentType: type, request }))) {
      return jsonResponse(403, { ok: false, error: 'Forbidden' });
    }
    const body = readBodyBuffer(request, maxUploadBytes);
    if (!body.length) return jsonResponse(400, { ok: false, error: 'Upload body is empty' });
    if (!spec.match(body)) return jsonResponse(415, { ok: false, error: 'Upload content does not match the content type' });
    const id = crypto.randomBytes(16).toString('hex');
    const storedName = id + '.' + spec.ext;
    writePrivate(uploadPath(storedName), body);
    writePrivate(uploadPath(id + '.json'), JSON.stringify({
      id, owner: user.id, contentType: spec.type, originalName: filename,
      size: body.length, saved: new Date().toISOString()
    }) + '\n');
    return jsonResponse(200, {
      ok: true, id, url: uploadsPrefix + storedName, contentType: spec.type, size: body.length
    });
  }

  // --------------------------------------------------------------- routing
  function routeNameOf(pathname) {
    const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
    if (clean === routes.save) return 'save';
    if (clean === routes.revisions) return 'revisions';
    if (clean === routes.forms) return 'forms';
    if (clean === routes.uploads) return 'uploads';
    if (clean.indexOf(routes.uploads.replace(/\/$/, '') + '/') === 0) return 'upload-download';
    return null;
  }

  function uploadNameFrom(request, forced) {
    const prefix = routes.uploads.replace(/\/$/, '') + '/';
    if (request.pathname.indexOf(prefix) === 0) return request.pathname.slice(prefix.length);
    if (forced) {
      const parts = request.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && parts[parts.length - 2] === 'uploads') return parts[parts.length - 1];
      const q = queryValue(request, 'name');
      return q || '';
    }
    return '';
  }

  async function dispatch(request) {
    const method = String(request.method || 'GET').toUpperCase();
    request.method = method;
    const route = routeNameOf(request.pathname);
    if (!route) return jsonResponse(404, { ok: false, error: 'Not found' });
    if (route === 'save') return processSave(request, method);
    if (route === 'revisions') return processRevisions(request, method);
    if (route === 'forms') return processForms(request, method);
    if (route === 'upload-download') {
      if (method !== 'GET') return jsonResponse(405, { ok: false, error: 'Method not allowed' }, { Allow: 'GET' });
      return processUploads(request, method, uploadNameFrom(request, false));
    }
    return processUploads(request, method, null);
  }

  async function runHandler(request, forced) {
    try {
      if (!forced) return await dispatch(request);
      const method = request.method;
      if (forced === 'save') return await processSave(request, method);
      if (forced === 'revisions') return await processRevisions(request, method);
      if (forced === 'forms') return await processForms(request, method);
      if (forced === 'uploads') return await processUploads(request, method, method === 'GET' ? uploadNameFrom(request, true) : null);
      return jsonResponse(404, { ok: false, error: 'Not found' });
    } catch (err) {
      if (!err || !Number.isInteger(err.status) || err.status >= 500) {
        if (typeof options.onError === 'function') {
          try { options.onError(err, request); } catch (e) { /* ignore logging errors */ }
        }
      }
      return errorResponse(err);
    }
  }

  function capForRoute(routeName, method) {
    const route = routeName === 'upload-download' ? 'uploads' : routeName;
    if (route === 'save' || route === 'revisions') return maxSaveBytes;
    if (route === 'forms') return maxFormBytes;
    if (route === 'uploads') return method === 'GET' ? 0 : maxUploadBytes;
    return maxSaveBytes;
  }

  // Node-style request to the normalised request used by the handlers.
  function readNodeBody(req, cap) {
    return new Promise((resolve, reject) => {
      const declared = Number(req.headers['content-length'] || 0);
      if (Number.isFinite(declared) && declared > cap) {
        req.resume();
        reject(httpError(413, 'Request body is too large'));
        return;
      }
      const chunks = [];
      let size = 0;
      let failed = false;
      req.on('data', (chunk) => {
        if (failed) return;
        size += chunk.length;
        if (size > cap) {
          failed = true;
          reject(httpError(413, 'Request body is too large'));
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => { if (!failed) resolve(Buffer.concat(chunks)); });
      req.on('error', () => { if (!failed) { failed = true; reject(httpError(400, 'Could not read the request body')); } });
    });
  }

  function normalizeNodeRequest(req, body) {
    const url = new URL(req.url || '/', 'http://localhost');
    return {
      method: String(req.method || 'GET').toUpperCase(),
      pathname: url.pathname,
      query: url.searchParams,
      headers: lowerHeaders(req.headers),
      body,
      ip: (req.socket && req.socket.remoteAddress) || 'unknown',
      proto: req.socket && req.socket.encrypted ? 'https' : 'http'
    };
  }

  function writeNodeResponse(res, out) {
    if (res.headersSent) { try { res.end(); } catch (err) { /* ignore */ } return; }
    const headers = Object.assign({}, out.headers || {});
    if (!Object.prototype.hasOwnProperty.call(headers, 'Content-Length') && out.body != null) {
      headers['Content-Length'] = String(Buffer.isBuffer(out.body) ? out.body.length : Buffer.byteLength(String(out.body)));
    }
    res.writeHead(out.status, headers);
    res.end(out.body == null ? '' : out.body);
  }

  async function handleNode(forced, req, res) {
    const url = new URL(req.url || '/', 'http://localhost');
    const routeName = forced || routeNameOf(url.pathname);
    const method = String(req.method || 'GET').toUpperCase();
    let out;
    if (!routeName && !forced) {
      out = jsonResponse(404, { ok: false, error: 'Not found' });
      writeNodeResponse(res, out);
      return;
    }
    try {
      const cap = capForRoute(forced || routeName, method);
      let body = Buffer.alloc(0);
      if (method !== 'GET' && method !== 'HEAD') {
        try {
          body = await readNodeBody(req, cap);
        } catch (err) {
          out = errorResponse(err);
          writeNodeResponse(res, out);
          return;
        }
      }
      const request = normalizeNodeRequest(req, body);
      out = await runHandler(request, forced || null);
    } catch (err) {
      out = errorResponse(err);
    }
    writeNodeResponse(res, out);
  }

  function httpHandler(req, res) {
    handleNode(null, req, res).catch((err) => {
      writeNodeResponse(res, errorResponse(err));
    });
  }

  function nodeHandler(forced) {
    return function (req, res) {
      handleNode(forced, req, res).catch((err) => {
        writeNodeResponse(res, errorResponse(err));
      });
    };
  }

  // Fetch-style handler: a standard Request in, a standard Response out.
  async function handle(input) {
    let request;
    try {
      const url = new URL(input.url || '/', 'http://localhost');
      const method = String(input.method || 'GET').toUpperCase();
      const routeName = routeNameOf(url.pathname);
      const cap = capForRoute(routeName || 'save', method);
      let body = Buffer.alloc(0);
      if (method !== 'GET' && method !== 'HEAD') {
        const declared = Number(input.headers.get('content-length') || 0);
        if (Number.isFinite(declared) && declared > cap) {
          return new Response(JSON.stringify({ ok: false, error: 'Request body is too large' }), {
            status: 413, headers: jsonResponse(413, {}).headers
          });
        }
        body = Buffer.from(await input.arrayBuffer());
        if (body.length > cap) {
          const out = jsonResponse(413, { ok: false, error: 'Request body is too large' });
          return new Response(out.body, { status: out.status, headers: out.headers });
        }
      }
      request = {
        method, pathname: url.pathname, query: url.searchParams,
        headers: lowerHeaders(input.headers), body,
        ip: 'unknown', proto: url.protocol.replace(':', '')
      };
      const out = await runHandler(request, null);
      const responseHeaders = {};
      for (const key of Object.keys(out.headers || {})) responseHeaders[key] = out.headers[key];
      return new Response(out.body == null ? '' : out.body, { status: out.status, headers: responseHeaders });
    } catch (err) {
      const out = errorResponse(err);
      return new Response(out.body, { status: out.status, headers: out.headers });
    }
  }

  return {
    handleSave: nodeHandler('save'),
    handleRevisions: nodeHandler('revisions'),
    handleForms: nodeHandler('forms'),
    handleUploads: nodeHandler('uploads'),
    httpHandler,
    handle,
    storageDir,
    routes
  };
}

export default createAuroraBackend;
