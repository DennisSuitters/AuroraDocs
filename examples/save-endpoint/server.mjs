#!/usr/bin/env node
/**
 * Reference Node save endpoint for AuroraDocs.
 *
 * The editor POSTs multipart/form-data with `content` (HTML) and `id`. This endpoint
 * sanitises the HTML with the project's own allowlist sanitiser, then writes it to disk.
 * Copy it, replace the write with your database, and keep the sanitising step.
 *
 *   AURORA_DEMO_SAVE_NODE=1 node examples/save-endpoint/server.mjs   # http://127.0.0.1:8099
 *   AURORA_DEMO_ENABLED=1 node examples/save-endpoint/server.mjs     # enables all demos
 *   AURORA_SAVE_DIR=/var/lib/pages PORT=8099 AURORA_DEMO_SAVE_NODE=1 node examples/save-endpoint/server.mjs
 *
 * Like the PHP reference, the demo is opt-in: without AURORA_DEMO_SAVE_NODE=1 or
 * AURORA_DEMO_ENABLED=1 every request answers 403. It listens on 127.0.0.1 by default; a
 * non-loopback HOST needs AURORA_DEMO_ALLOW_REMOTE=1. AURORA_SAVE_CSRF adds a shared-token check,
 * and ALLOWED_ORIGIN rejects a mismatching Origin.
 *
 * It uses jsdom to run the same `js/aurora-sanitize.js` the browser runs, so there is one
 * policy (sanitizer/rules.json) and one sanitiser implementation. In a PHP app use
 * `sanitizer/sanitize.php` instead; both read the same policy.
 */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { SECURITY_HEADERS, JSON_CSP } from '../../scripts/security-headers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.env.AURORA_SAVE_DIR || path.join(ROOT, 'filemanager', 'saved-node');
const PORT = Number(process.env.PORT || 8099);
const HOST = (process.env.HOST || '127.0.0.1').trim();
const DEMO_ENABLED = process.env.AURORA_DEMO_ENABLED === '1' || process.env.AURORA_DEMO_SAVE_NODE === '1';
function isLoopbackHost(host) {
  const value = String(host || '').toLowerCase();
  return value === 'localhost' || value === '::1' || value === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(value);
}
if (!isLoopbackHost(HOST) && process.env.AURORA_DEMO_ALLOW_REMOTE !== '1') {
  console.error('AuroraDocs save endpoint refuses to listen on non-loopback HOST=' + HOST
    + '. Set AURORA_DEMO_ALLOW_REMOTE=1 only behind your own access control.');
  process.exit(1);
}
const CSRF_TOKEN = (process.env.AURORA_SAVE_CSRF || '').trim();
const ALLOWED_ORIGIN = (process.env.ALLOWED_ORIGIN || '').trim();
const MAX_BYTES = 2 * 1024 * 1024;
// A test-only seam: hold the per-document lock for this long after reading the current
// checksum, so two server processes can be made to overlap deterministically.
const SAVE_DELAY_MS = Math.max(0, Number(process.env.AURORA_SAVE_DELAY_MS) || 0);
const LOCK_STALE_MS = 30 * 1000;
const LOCK_RETRY_MS = 15;
const LOCK_HEARTBEAT_MS = Math.min(5000, Math.max(50, Math.floor(LOCK_STALE_MS / 3)));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Load the core and the sanitiser into one jsdom window, exactly as a page would.
const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost/',
  runScripts: 'dangerously'   // window.eval must run in the window's own context
});
for (const file of ['js/auroradocs.js', 'js/aurora-sanitize.js']) {
  dom.window.eval(fs.readFileSync(path.join(ROOT, file), 'utf8'));
}
const sanitize = (html) => dom.window.AuroraDocs.sanitize(html);
const POLICY = dom.window.AuroraDocs.SANITIZE_POLICY || { version: 1, hash: '' };
const checksum = (text) => 'sha256:' + crypto.createHash('sha256').update(text, 'utf8').digest('hex');

function send(res, status, body, headers) {
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Security-Policy': JSON_CSP
  }, SECURITY_HEADERS, headers || {}));
  res.end(JSON.stringify(body));
}

function constantTimeEqual(left, right) {
  const a = Buffer.from(String(left || ''), 'utf8');
  const b = Buffer.from(String(right || ''), 'utf8');
  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // A same-origin native form post may omit Origin.
  const expected = ALLOWED_ORIGIN || 'http://' + (req.headers.host || '127.0.0.1:' + PORT);
  return origin === expected;
}

function csrfOkay(req, form) {
  if (!CSRF_TOKEN) return true;
  return constantTimeEqual(req.headers['x-aurora-csrf'], CSRF_TOKEN)
    || constantTimeEqual(form && form.get('_csrf'), CSRF_TOKEN);
}

// If-Match preconditions, so two writers cannot silently replace each other.
function precondition(value) {
  const v = String(value || '').trim();
  return v ? v.replace(/^W\//i, '').replace(/^"|"$/g, '') : '';
}
function storedChecksum(id) {
  const file = path.join(OUT, id + '.html');
  return fs.existsSync(file) ? checksum(fs.readFileSync(file, 'utf8')) : null;
}

// Serialise the precondition check and the write per document across server processes. An
// exclusive lock directory under the save dir is the mutex: mkdir is atomic on every platform.
// The directory carries an owner token and the holder refreshes its mtime while the save runs, so
// a slow legitimate save is not mistaken for a crash. A stale directory is renamed aside before
// removal, and release only touches a directory that still carries this holder's token.
async function acquireDocumentLock(id) {
  const root = path.join(OUT, '.locks');
  const lock = path.join(root, id + '.lock');
  fs.mkdirSync(root, { recursive: true });
  const token = crypto.randomBytes(18).toString('hex');
  for (;;) {
    try {
      fs.mkdirSync(lock);
      fs.writeFileSync(path.join(lock, 'owner'), token, 'utf8');
      const heartbeat = setInterval(() => {
        try { const now = new Date(); fs.utimesSync(lock, now, now); } catch (err) { /* lost */ }
      }, LOCK_HEARTBEAT_MS);
      if (heartbeat.unref) heartbeat.unref();
      return () => {
        clearInterval(heartbeat);
        try {
          if (fs.readFileSync(path.join(lock, 'owner'), 'utf8') !== token) return;
          fs.unlinkSync(path.join(lock, 'owner'));
          fs.rmdirSync(lock);
        } catch (err) { /* another holder recovered it */ }
      };
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      try {
        const age = Date.now() - fs.statSync(lock).mtimeMs;
        if (age > LOCK_STALE_MS) {
          const stale = lock + '.stale.' + process.pid + '.' + Date.now();
          fs.renameSync(lock, stale);
          fs.rmSync(stale, { recursive: true, force: true });
          continue;
        }
      } catch (statErr) { /* the holder released or recovered it; retry */ }
      await sleep(LOCK_RETRY_MS);
    }
  }
}

const documentQueues = new Map();
function withDocumentLock(id, task) {
  const previous = documentQueues.get(id) || Promise.resolve();
  const run = previous.then(async () => {
    const release = await acquireDocumentLock(id);
    try { return await task(); } finally { release(); }
  });
  const tail = run.catch(() => {});
  documentQueues.set(id, tail);
  tail.then(() => { if (documentQueues.get(id) === tail) documentQueues.delete(id); });
  return run;
}

// Read a saved document back with its sidecar. A save written before checksums existed is
// upgraded on read: the profile comes from the legacy `.markup` file, and the sidecar gains a
// checksum so the next reader can tell whether the HTML and its metadata still match.
function readSaved(id) {
  const htmlFile = path.join(OUT, id + '.html');
  if (!fs.existsSync(htmlFile)) return null;
  const html = fs.readFileSync(htmlFile, 'utf8');
  let meta = null;
  let migrated = false;
  try {
    meta = JSON.parse(fs.readFileSync(path.join(OUT, id + '.markup.json'), 'utf8'));
  } catch (err) {
    const legacy = path.join(OUT, id + '.markup');
    const markup = fs.existsSync(legacy) ? fs.readFileSync(legacy, 'utf8').trim() : 'html';
    meta = { version: 1, markup: ['html', 'plain', 'email'].includes(markup) ? markup : 'html', saved: null };
    migrated = true;
  }
  const actual = checksum(html);
  if (meta.checksum && meta.checksum !== actual) {
    return { ok: false, id, error: 'Saved HTML does not match its metadata checksum' };
  }
  if (!meta.checksum) {
    meta.checksum = actual;
    meta.checksumAlgorithm = 'sha256';
    migrated = true;
    const target = path.join(OUT, id + '.markup.json');
    const tmp = target + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(meta) + '\n', 'utf8');
    fs.renameSync(tmp, target);
  }
  return { ok: true, id, html, markup: meta.markup, markupVersion: meta.version || 1, saved: meta.saved, checksum: actual, checksumValid: true, migrated };
}

const server = http.createServer(async (req, res) => {
  if (!DEMO_ENABLED) {
    return send(res, 403, {
      ok: false,
      error: 'This demo endpoint is disabled. Read SECURITY-NOTES.md, add your own session and ownership checks, and set AURORA_DEMO_SAVE_NODE=1 (this demo only) or AURORA_DEMO_ENABLED=1 (all demos) only for local demonstrations.'
    });
  }
  if (!sameOrigin(req)) return send(res, 403, { ok: false, error: 'Origin is not allowed' });
  const requestUrl = new URL(req.url || '/', 'http://localhost');
  if (req.method === 'GET' && requestUrl.pathname === '/save') {
    const id = String(requestUrl.searchParams.get('id') || '').replace(/[^A-Za-z0-9_-]/g, '');
    if (!id) return send(res, 405, { ok: false, error: 'Use POST, or GET with an id' });
    // Read under the writer lock: a GET must not pair new HTML with an old sidecar/checksum.
    return withDocumentLock(id, () => {
      const saved = readSaved(id);
      return saved
        ? send(res, saved.ok ? 200 : 409, saved, saved.checksum ? { ETag: '"' + saved.checksum + '"' } : undefined)
        : send(res, 404, { ok: false, error: 'Not found' });
    }).catch(() => {
      if (!res.headersSent) send(res, 500, { ok: false, error: 'Could not read' });
    });
  }
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Use POST' });
  let body;
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BYTES) return send(res, 413, { ok: false, error: 'Content too large' });
      chunks.push(chunk);
    }
    body = Buffer.concat(chunks);
  } catch (err) {
    return send(res, 400, { ok: false, error: 'Could not read the request' });
  }

  let form;
  try {
    const request = new Request('http://localhost/save', {
      method: 'POST',
      headers: { 'content-type': req.headers['content-type'] || '' },
      body,
    });
    form = await request.formData();
  } catch (err) {
    return send(res, 400, { ok: false, error: 'Expected form data with a content field' });
  }

  if (!csrfOkay(req, form)) {
    return send(res, 403, { ok: false, error: 'CSRF token is missing or invalid' });
  }
  const html = String(form.get('content') ?? '');
  const id = String(form.get('id') ?? 'default').replace(/[^A-Za-z0-9_-]/g, '') || 'default';
  const markupVersion = String(req.headers['x-aurora-markup-version'] || '1').trim();
  if (markupVersion !== '1') {
    return send(res, 400, { ok: false, error: 'Unsupported markup metadata version' });
  }
  // The editor always names its profile in X-Aurora-Markup; a form post can send it as a field.
  const markup = String(req.headers['x-aurora-markup'] || form.get('markup') || 'html').trim().toLowerCase();
  if (!['html', 'plain', 'email'].includes(markup)) {
    return send(res, 400, { ok: false, error: 'Unknown markup profile' });
  }
  return withDocumentLock(id, async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const current = storedChecksum(id);
    if (SAVE_DELAY_MS > 0) await sleep(SAVE_DELAY_MS);
    const ifMatch = String(req.headers['if-match'] || form.get('expectedChecksum') || '').trim();
    const ifNoneMatch = String(req.headers['if-none-match'] || form.get('ifNoneMatch') || '').trim();
    const conflict = () => send(res, 412, {
      ok: false, id, error: 'conflict', current
    }, current ? { ETag: '"' + current + '"' } : undefined);
    if (ifNoneMatch === '*' && current !== null) return conflict();
    if (ifMatch === '*' && current === null) return conflict();
    const expected = ifMatch === '*' ? '' : precondition(ifMatch);
    if (expected && expected !== current) return conflict();

    const clean = sanitize(html);
    const digest = checksum(clean);
    const saved = new Date().toISOString();
    const writeAtomic = (name, text) => {
      const target = path.join(OUT, name);
      const tmp = target + '.' + process.pid + '.' + Math.random().toString(36).slice(2) + '.tmp';
      fs.writeFileSync(tmp, text, 'utf8');
      fs.renameSync(tmp, target);
    };
    writeAtomic(id + '.html', clean);
    writeAtomic(id + '.markup.json', JSON.stringify({ version: 1, markup, saved, checksum: digest, checksumAlgorithm: 'sha256', policyVersion: POLICY.version, policyHash: POLICY.hash }) + '\n');
    // The plain sidecar stays for endpoints and scripts written against the first save contract.
    writeAtomic(id + '.markup', markup + '\n');
    send(res, 200, { ok: true, id, markup, markupVersion: 1, bytes: Buffer.byteLength(clean), saved, checksum: digest },
      { ETag: '"' + digest + '"' });
  }).catch(() => {
    if (!res.headersSent) send(res, 500, { ok: false, error: 'Could not save' });
  });
});

if (!isLoopbackHost(HOST)) {
  console.warn('Warning: save endpoint is listening on non-loopback ' + HOST + '; keep AURORA_DEMO_ALLOW_REMOTE=1 only behind access control.');
}
server.listen(PORT, HOST, () => {
  console.log('AuroraDocs save endpoint on http://' + HOST + ':' + PORT + ' (writing ' + OUT + ')');
});
