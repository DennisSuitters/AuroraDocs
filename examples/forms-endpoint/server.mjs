#!/usr/bin/env node
// Server-side enforcement companion to the forms plugin's authoring-time trust/privacy guard.
// The builder can warn about a destination and refuse sensitive field names while a form is being
// authored, but a published form posts wherever its action says: this endpoint is the place that
// re-checks origin, size, field count and the fields the receiver actually requires.
//
// Dependency-free (Node 22). Run:
//   PORT=8098 ALLOWED_ORIGIN=http://127.0.0.1:8098 AURORA_FORMS_ENABLED=1 \
//     node examples/forms-endpoint/server.mjs
//
// AURORA_DEMO_ENABLED=1 also enables this demo (all demos). It listens on 127.0.0.1 by default;
// a non-loopback HOST needs AURORA_DEMO_ALLOW_REMOTE=1.
//
// Optional:
//   HOST=127.0.0.1                  bind address (default 127.0.0.1)
//   AURORA_FORMS_CSRF=secret       require X-Aurora-CSRF or the _csrf field
//   FORMS_SCHEMA=path/to/schema.json  default: examples/forms-endpoint/schema.json when present
//   REQUIRED_FIELDS=name,email    extra required names on top of the schema
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SECURITY_HEADERS, JSON_CSP } from '../../scripts/security-headers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.PORT || 8098);
const HOST = (process.env.HOST || '127.0.0.1').trim();
const ENABLED = process.env.AURORA_FORMS_ENABLED === '1' || process.env.AURORA_DEMO_ENABLED === '1';
function isLoopbackHost(host) {
  const value = String(host || '').toLowerCase();
  return value === 'localhost' || value === '::1' || value === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(value);
}
if (!isLoopbackHost(HOST) && process.env.AURORA_DEMO_ALLOW_REMOTE !== '1') {
  console.error('AuroraDocs forms endpoint refuses to listen on non-loopback HOST=' + HOST
    + '. Set AURORA_DEMO_ALLOW_REMOTE=1 only behind your own access control.');
  process.exit(1);
}
const CSRF_TOKEN = (process.env.AURORA_FORMS_CSRF || '').trim();
const ALLOWED_ORIGIN = (process.env.ALLOWED_ORIGIN || '').trim();
const REQUIRED = (process.env.REQUIRED_FIELDS || 'name,email')
  .split(',').map((name) => name.trim()).filter(Boolean);
const MAX_BYTES = 64 * 1024;
const MAX_FIELDS = 50;
const RATE_LIMIT = Number(process.env.RATE_LIMIT || 10);
const RATE_WINDOW_MS = 60_000;
const IDEMPOTENCY_TTL_MS = 10 * 60_000;
const hits = new Map();
const seenSubmissions = new Map();

const DEFAULT_SCHEMA = path.join(ROOT, 'examples/forms-endpoint/schema.json');
const schemaPath = (process.env.FORMS_SCHEMA || DEFAULT_SCHEMA).trim();
let schema = null;
try {
  if (schemaPath && fs.existsSync(schemaPath)) {
    schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
    if (!schema || schema.version !== 1 || !Array.isArray(schema.fields)) {
      throw new Error('schema must have version 1 and a fields array');
    }
  }
} catch (err) {
  console.error('AuroraDocs forms schema could not be loaded: ' + err.message);
  process.exit(1);
}
const schemaFields = new Map((schema ? schema.fields : []).map((field) => [field.name, field]));
const allowedExtras = new Set(['_gotcha', '_idempotency', '_csrf', 'submit']);

function send(res, status, body, headers) {
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': JSON_CSP
  }, SECURITY_HEADERS, headers || {}));
  res.end(JSON.stringify(body));
}

function constantTimeEqual(left, right) {
  const a = Buffer.from(String(left || ''), 'utf8');
  const b = Buffer.from(String(right || ''), 'utf8');
  return a.length === b.length && a.length > 0
    && crypto.timingSafeEqual(a, b);
}

// A deliberately tiny in-memory limiter: enough to stop a casual loop in one process, not a
// replacement for a proxy or a shared store when the app runs more than one instance.
function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((at) => now - at < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 1000) {
    for (const [key, times] of hits) {
      if (!times.some((at) => now - at < RATE_WINDOW_MS)) hits.delete(key);
    }
  }
  return false;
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
    || constantTimeEqual(form.get('_csrf'), CSRF_TOKEN);
}

function remember(key) {
  if (!key) return false;
  const now = Date.now();
  for (const [seen, at] of seenSubmissions) {
    if (now - at > IDEMPOTENCY_TTL_MS) seenSubmissions.delete(seen);
  }
  if (seenSubmissions.has(key)) return true;
  seenSubmissions.set(key, now);
  return false;
}

// The same condition language the published runtime uses. `|` groups OR terms, `&` joins AND
// terms, and a term is `field=value`, `field!=value`, `field~=value` (contains), `field^=value`
// (starts with), `field$=value` (ends with), or a bare field (truthy).
function valuesOf(form, name) {
  return form.getAll(name).map((value) => String(value));
}

function parseCondition(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  const ors = text.split('|');
  const groups = [];
  for (const or of ors) {
    const terms = [];
    for (const part of or.split('&')) {
      const term = part.trim();
      const match = /^([A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63})(?:(!=|~=|\^=|\$=|=)(.*))?$/.exec(term);
      if (!match) return null;
      terms.push({ field: match[1], op: match[2] || 'truthy', value: match[3] || '' });
    }
    if (terms.length) groups.push(terms);
  }
  return groups.length ? groups : null;
}

function conditionHolds(form, raw) {
  const groups = parseCondition(raw);
  if (!groups) return true;
  return groups.some((terms) => terms.every((term) => {
    const values = valuesOf(form, term.field);
    const hasValue = (value) => value !== '';
    if (term.op === 'truthy') return values.some(hasValue);
    if (term.op === '!=') return !values.some((value) => value === term.value);
    if (term.op === '~=') return values.some((value) => value.includes(term.value));
    if (term.op === '^=') return values.some((value) => value.startsWith(term.value));
    if (term.op === '$=') return values.some((value) => value.endsWith(term.value));
    return values.some((value) => value === term.value);
  }));
}

function validateField(field, form) {
  if (field.condition && !conditionHolds(form, field.condition)) return false;
  const values = valuesOf(form, field.name).filter((value) => value.trim() !== '');
  if (!values.length) return !!field.required;
  if (field.options && field.options.length) {
    if (values.some((value) => !field.options.includes(value))) return true;
  }
  return values.some((value) => {
    if (field.maxLength != null && [...value].length > field.maxLength) return true;
    if (field.minLength != null && [...value].length < field.minLength) return true;
    if (field.pattern && !(new RegExp(field.pattern)).test(value)) return true;
    if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return true;
    if (field.type === 'number' && !Number.isFinite(Number(value))) return true;
    if (field.type === 'url') {
      try { new URL(value); } catch (err) { return true; }
    }
    return false;
  });
}

function validateSubmission(form) {
  const bad = new Set();
  const submitted = [...new Set(form.keys())];
  for (const name of submitted) {
    if (!allowedExtras.has(name) && !schemaFields.has(name)) bad.add(name);
  }
  if (schema) {
    for (const field of schema.fields) {
      if (validateField(field, form)) bad.add(field.name);
    }
  }
  for (const name of REQUIRED) {
    if (!valuesOf(form, name).some((value) => value.trim() !== '')) bad.add(name);
  }
  return [...bad];
}

const server = http.createServer(async (req, res) => {
  if (!ENABLED) {
    send(res, 403, {
      ok: false,
      error: 'This forms demo is disabled. Add your own storage, authorisation and CSRF checks, then set AURORA_FORMS_ENABLED=1 for this demo, or AURORA_DEMO_ENABLED=1 for all demos, only for local demonstrations.'
    });
    return;
  }
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST' }, { Allow: 'POST' });
    return;
  }
  const ip = req.socket.remoteAddress || 'unknown';
  if (rateLimited(ip)) {
    send(res, 429, { ok: false, error: 'Too many submissions; try again shortly' },
      { 'Retry-After': '60' });
    return;
  }
  if (!sameOrigin(req)) {
    send(res, 403, { ok: false, error: 'Origin is not allowed' });
    return;
  }
  const declared = Number(req.headers['content-length'] || 0);
  if (declared > MAX_BYTES) {
    send(res, 413, { ok: false, error: 'Submission is too large' });
    return;
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BYTES) {
      send(res, 413, { ok: false, error: 'Submission is too large' });
      return;
    }
    chunks.push(chunk);
  }

  let form;
  try {
    form = await new Response(Buffer.concat(chunks), {
      headers: { 'content-type': req.headers['content-type'] || '' }
    }).formData();
  } catch (err) {
    send(res, 400, { ok: false, error: 'Could not parse the form body' });
    return;
  }

  const fields = Array.from(form.keys());
  if (fields.length > MAX_FIELDS) {
    send(res, 400, { ok: false, error: 'Too many fields' });
    return;
  }
  if (!csrfOkay(req, form)) {
    send(res, 403, { ok: false, error: 'CSRF token is missing or invalid' });
    return;
  }
  // A bot filled the hidden field. Accept silently so it cannot learn the trap.
  if (String(form.get('_gotcha') || '').trim()) {
    send(res, 200, { ok: true });
    return;
  }
  const idempotency = String(form.get('_idempotency') || '').trim();
  if (idempotency && remember(idempotency)) {
    send(res, 200, { ok: true, duplicate: true });
    return;
  }
  const invalid = validateSubmission(form);
  if (invalid.length) {
    // Do not consume the key for a rejected submission: the client may correct and retry it.
    if (idempotency) seenSubmissions.delete(idempotency);
    send(res, 400, { ok: false, error: 'Invalid fields', fields: invalid });
    return;
  }

  // A real receiver would store or email the values here. This example only acknowledges them.
  send(res, 200, { ok: true, fields: fields.length });
});

if (!isLoopbackHost(HOST)) {
  console.warn('Warning: forms endpoint is listening on non-loopback ' + HOST + '; keep AURORA_DEMO_ALLOW_REMOTE=1 only behind access control.');
}
server.listen(PORT, HOST, () => {
  console.log('AuroraDocs forms endpoint on http://' + HOST + ':' + PORT
    + ' (required: ' + REQUIRED.join(', ') + ', schema: ' + (schema ? schemaPath : 'none') + ')');
});
