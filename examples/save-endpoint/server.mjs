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

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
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
  const clean = sanitize(html);

  fs.mkdirSync(OUT, { recursive: true });
  const saved = new Date().toISOString();
  const writeAtomic = (name, text) => {
    const target = path.join(OUT, name);
    const tmp = target + '.' + process.pid + '.' + Math.random().toString(36).slice(2) + '.tmp';
    fs.writeFileSync(tmp, text, 'utf8');
    fs.renameSync(tmp, target);
  };
  writeAtomic(id + '.html', clean);
  writeAtomic(id + '.markup.json', JSON.stringify({ version: 1, markup, saved }) + '\n');
  // The plain sidecar stays for endpoints and scripts written against the first save contract.
  writeAtomic(id + '.markup', markup + '\n');
  send(res, 200, { ok: true, id, markup, markupVersion: 1, bytes: Buffer.byteLength(clean), saved });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('AuroraDocs save endpoint on http://127.0.0.1:' + PORT + ' (writing ' + OUT + ')');
});
