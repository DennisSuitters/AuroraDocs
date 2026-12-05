#!/usr/bin/env node
/**
 * Reference Node save endpoint for AuroraDocs.
 *
 * The editor POSTs multipart/form-data with `content` (HTML) and `id`. This endpoint
 * sanitises the HTML with the project's own allowlist sanitiser, then writes it to disk.
 * Copy it, replace the write with your database, and keep the sanitising step.
 *
 *   node examples/save-endpoint/server.mjs          # http://127.0.0.1:8099
 *   AURORA_SAVE_DIR=/var/lib/pages PORT=8099 node examples/save-endpoint/server.mjs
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

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.env.AURORA_SAVE_DIR || path.join(ROOT, 'filemanager', 'saved-node');
const PORT = Number(process.env.PORT || 8099);
const MAX_BYTES = 2 * 1024 * 1024;

// Load the core and the sanitiser into one jsdom window, exactly as a page would.
const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost/',
  runScripts: 'dangerously'   // window.eval must run in the window's own context
});
for (const file of ['js/auroradocs.js', 'js/aurora-sanitize.js']) {
  dom.window.eval(fs.readFileSync(path.join(ROOT, file), 'utf8'));
}
const sanitize = (html) => dom.window.AuroraDocs.sanitize(html);
const checksum = (text) => 'sha256:' + crypto.createHash('sha256').update(text, 'utf8').digest('hex');

function send(res, status, body, headers) {
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff'
  }, headers || {}));
  res.end(JSON.stringify(body));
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

// Serialise the precondition check and the write per document. Two requests carrying the same
// If-Match must not both read the old checksum and then both write; the second has to see the
// first save and answer 412. The handler's filesystem work is synchronous today, but the queue
// makes the ordering a property of the endpoint rather than of that accident.
const documentQueues = new Map();
function withDocumentLock(id, task) {
  const previous = documentQueues.get(id) || Promise.resolve();
  const run = previous.then(task);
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
  const requestUrl = new URL(req.url || '/', 'http://localhost');
  if (req.method === 'GET' && requestUrl.pathname === '/save') {
    const id = String(requestUrl.searchParams.get('id') || '').replace(/[^A-Za-z0-9_-]/g, '');
    if (!id) return send(res, 405, { ok: false, error: 'Use POST, or GET with an id' });
    const saved = readSaved(id);
    return saved
      ? send(res, saved.ok ? 200 : 409, saved, saved.checksum ? { ETag: '"' + saved.checksum + '"' } : undefined)
      : send(res, 404, { ok: false, error: 'Not found' });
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
  return withDocumentLock(id, () => {
    fs.mkdirSync(OUT, { recursive: true });
    const current = storedChecksum(id);
    const expected = precondition(req.headers['if-match'] || form.get('expectedChecksum'));
    const conflict = () => send(res, 412, {
      ok: false, id, error: 'conflict', current
    }, current ? { ETag: '"' + current + '"' } : undefined);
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
    writeAtomic(id + '.markup.json', JSON.stringify({ version: 1, markup, saved, checksum: digest, checksumAlgorithm: 'sha256' }) + '\n');
    // The plain sidecar stays for endpoints and scripts written against the first save contract.
    writeAtomic(id + '.markup', markup + '\n');
    send(res, 200, { ok: true, id, markup, markupVersion: 1, bytes: Buffer.byteLength(clean), saved, checksum: digest },
      { ETag: '"' + digest + '"' });
  }).catch(() => {
    if (!res.headersSent) send(res, 500, { ok: false, error: 'Could not save' });
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('AuroraDocs save endpoint on http://127.0.0.1:' + PORT + ' (writing ' + OUT + ')');
});
