// Production-shaped backend example: auth, ownership, CSRF, origin, limits, private storage,
// uploads and rate limits. Runs the same checks against the Node and PHP servers.
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SECURITY_HEADERS, JSON_CSP } from '../scripts/security-headers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || detail === undefined ? '' : '  ' + String(detail).slice(0, 300)));
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

async function waitFor(base, child, label) {
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(label + ' exited early: ' + stderr.slice(0, 300));
    try {
      const res = await fetch(base + '/');
      await res.text();
      if (res.status === 200) return;
    } catch (err) { /* not ready */ }
    await sleep(80);
  }
  throw new Error(label + ' did not start: ' + stderr.slice(0, 300));
}

function stop(child) {
  if (!child || child.exitCode !== null) return;
  try { child.kill('SIGTERM'); } catch (err) { /* gone */ }
}

async function startBackend(language, port, storage) {
  const env = {
    ...process.env,
    PORT: String(port),
    AURORA_BACKEND_DIR: storage,
    AURORA_COOKIE_SECURE: '1',
    AURORA_LOGIN_RATE_LIMIT: '6',
    AURORA_RATE_LIMIT: '50',
    AURORA_MAX_SAVE_BYTES: '8192',
    AURORA_MAX_FORM_BYTES: '2048',
    AURORA_MAX_UPLOAD_BYTES: '1024'
  };
  const args = language === 'node'
    ? [path.join(ROOT, 'examples/production-backend/server.mjs')]
    : ['-S', '127.0.0.1:' + port, path.join(ROOT, 'examples/production-backend/router.php')];
  const child = spawn(language === 'node' ? process.execPath : 'php', args, {
    cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe']
  });
  const base = 'http://127.0.0.1:' + port;
  await waitFor(base, child, language + ' backend');
  return { child, base };
}

function cookieFrom(res) {
  const list = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : [res.headers.get('set-cookie') || ''];
  const raw = list.find((value) => /aurora_session=/.test(value)) || '';
  const sid = /aurora_session=([a-f0-9]{64})/.exec(raw);
  return { raw, cookie: sid ? 'aurora_session=' + sid[1] : '' };
}

async function login(base, username, password) {
  const res = await fetch(base + '/api/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify({ username, password })
  });
  const json = await res.json();
  return { res, json, ...cookieFrom(res) };
}

function request(base, method, pathname, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (opts.cookie) headers.Cookie = opts.cookie;
  if (opts.csrf) headers['X-Aurora-CSRF'] = opts.csrf;
  if (opts.origin !== false) headers.Origin = opts.origin || base;
  return fetch(base + pathname, { method, headers, body: opts.body });
}

function securityHeadersOkay(res, label) {
  check(label + ' sends X-Content-Type-Options nosniff', res.headers.get('x-content-type-options') === 'nosniff');
  check(label + ' sends Referrer-Policy', res.headers.get('referrer-policy') === SECURITY_HEADERS['Referrer-Policy']);
  check(label + ' sends Permissions-Policy', res.headers.get('permissions-policy') === SECURITY_HEADERS['Permissions-Policy']);
}

function modeOf(file) {
  try { return fs.statSync(file).mode & 0o777; } catch (err) { return -1; }
}

async function runSuite(language) {
  const tag = '(' + language + ') ';
  const port = await freePort();
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-production-backend-test-'));
  const storage = path.join(temp, 'storage');
  const { child, base } = await startBackend(language, port, storage);
  try {
    // Public root and unauthenticated responses.
    let res = await request(base, 'GET', '/', { origin: false });
    let body = await res.json();
    check(tag + 'root answers JSON service info', res.status === 200 && body.ok === true, res.status);
    securityHeadersOkay(res, tag + 'root');
    check(tag + 'root sends JSON CSP', res.headers.get('content-security-policy') === JSON_CSP, res.headers.get('content-security-policy'));
    check(tag + 'root sends Cache-Control no-store', res.headers.get('cache-control') === 'no-store');

    res = await request(base, 'GET', '/api/session', { origin: false });
    check(tag + 'session requires login', res.status === 401, res.status);
    securityHeadersOkay(res, tag + '401 response');

    res = await request(base, 'POST', '/save', {
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'doc0', content: '<p>x</p>' })
    });
    check(tag + 'save requires login', res.status === 401, res.status);
    res = await request(base, 'GET', '/save?id=doc1', { origin: false });
    check(tag + 'read requires login', res.status === 401, res.status);

    // Private storage mode.
    check(tag + 'storage root is private 0700', modeOf(storage) === 0o700, modeOf(storage).toString(8));
    check(tag + 'documents folder is private 0700', modeOf(path.join(storage, 'documents')) === 0o700,
      modeOf(path.join(storage, 'documents')).toString(8));

    // Login fixture accounts.
    const alice = await login(base, 'alice', 'alice-pass');
    check(tag + 'alice logs in', alice.res.status === 200 && alice.json.ok === true && alice.json.user.role === 'editor', JSON.stringify(alice.json));
    check(tag + 'login sets HttpOnly cookie', /HttpOnly/i.test(alice.raw), alice.raw);
    check(tag + 'login sets SameSite=Lax cookie', /SameSite=Lax/i.test(alice.raw), alice.raw);
    check(tag + 'login sets Secure cookie when configured', /;\s*Secure/i.test(alice.raw), alice.raw);
    check(tag + 'login returns a CSRF token', typeof alice.json.csrf === 'string' && alice.json.csrf.length >= 32);
    securityHeadersOkay(alice.res, tag + 'login');

    const bob = await login(base, 'bob', 'bob-pass');
    const admin = await login(base, 'admin', 'admin-pass');
    const viewer = await login(base, 'viewer', 'viewer-pass');
    check(tag + 'bob, admin and viewer log in', [bob, admin, viewer].every((u) => u.res.status === 200 && u.cookie),
      [bob.res.status, admin.res.status, viewer.res.status].join(','));

    // Save as alice; sanitiser removes script and handler, sidecar is private.
    const form = new FormData();
    form.append('content', '<p>Hello <strong>world</strong></p><script>alert(1)</script><img/src=x/onerror=alert(1)>');
    form.append('id', 'doc1');
    res = await request(base, 'POST', '/save', {
      cookie: alice.cookie, csrf: alice.json.csrf, headers: { 'X-Aurora-Markup': 'html' }, body: form
    });
    body = await res.json();
    check(tag + 'alice saves a document', res.status === 200 && body.ok === true && body.id === 'doc1', res.status + ' ' + JSON.stringify(body));
    check(tag + 'save returns checksum and ETag', /^sha256:[a-f0-9]{64}$/.test(body.checksum || '') && res.headers.get('etag') === '"' + body.checksum + '"');
    securityHeadersOkay(res, tag + 'save');
    const documentFile = path.join(storage, 'documents', 'doc1.html');
    const metaFile = path.join(storage, 'documents', 'doc1.json');
    const storedHtml = fs.readFileSync(documentFile, 'utf8');
    check(tag + 'stored HTML is sanitised', /<p>Hello <strong>world<\/strong><\/p>/.test(storedHtml) && !/<script|\sonerror\s*=/i.test(storedHtml), storedHtml);
    check(tag + 'stored HTML file is private 0600', modeOf(documentFile) === 0o600, modeOf(documentFile).toString(8));
    check(tag + 'stored sidecar file is private 0600', modeOf(metaFile) === 0o600, modeOf(metaFile).toString(8));
    check(tag + 'sidecar records the owner', JSON.parse(fs.readFileSync(metaFile, 'utf8')).owner === 'alice');

    // Ownership and role isolation.
    res = await request(base, 'GET', '/save?id=doc1', { cookie: alice.cookie, origin: false });
    const aliceDoc = await res.json();
    check(tag + 'owner reads own document', res.status === 200 && aliceDoc.html === storedHtml && aliceDoc.checksum === body.checksum, res.status);
    check(tag + 'read sends ETag', res.headers.get('etag') === '"' + body.checksum + '"');
    res = await request(base, 'GET', '/save?id=doc1', { cookie: bob.cookie, origin: false });
    check(tag + 'other editor cannot read a document', res.status === 403, res.status);
    res = await request(base, 'GET', '/save?id=doc1', { cookie: viewer.cookie, origin: false });
    check(tag + 'unrelated viewer cannot read a document', res.status === 403, res.status);
    res = await request(base, 'GET', '/save?id=doc1', { cookie: admin.cookie, origin: false });
    check(tag + 'admin can read any document', res.status === 200, res.status);

    const bobOverwrite = new FormData();
    bobOverwrite.append('content', '<p>bob changed it</p>');
    bobOverwrite.append('id', 'doc1');
    res = await request(base, 'POST', '/save', {
      cookie: bob.cookie, csrf: bob.json.csrf, body: bobOverwrite
    });
    check(tag + 'other editor cannot overwrite a document', res.status === 403, res.status);
    res = await request(base, 'GET', '/save?id=doc1', { cookie: alice.cookie, origin: false });
    check(tag + 'blocked overwrite leaves content unchanged', (await res.json()).checksum === body.checksum);

    res = await request(base, 'POST', '/save', {
      cookie: viewer.cookie, csrf: viewer.json.csrf,
      body: (() => { const f = new FormData(); f.append('id', 'doc-viewer'); f.append('content', '<p>no</p>'); return f; })()
    });
    check(tag + 'viewer cannot save', res.status === 403, res.status);

    // CSRF and origin checks.
    res = await request(base, 'POST', '/save', {
      cookie: alice.cookie,
      body: (() => { const f = new FormData(); f.append('id', 'doc1'); f.append('content', '<p>no csrf</p>'); return f; })()
    });
    check(tag + 'save without CSRF is refused', res.status === 403, res.status);
    res = await request(base, 'POST', '/save', {
      cookie: alice.cookie, csrf: 'wrong-token',
      body: (() => { const f = new FormData(); f.append('id', 'doc1'); f.append('content', '<p>bad csrf</p>'); return f; })()
    });
    check(tag + 'save with wrong CSRF is refused', res.status === 403, res.status);
    res = await request(base, 'POST', '/save', {
      cookie: alice.cookie, csrf: alice.json.csrf, origin: 'http://evil.example',
      body: (() => { const f = new FormData(); f.append('id', 'doc1'); f.append('content', '<p>bad origin</p>'); return f; })()
    });
    check(tag + 'foreign Origin is refused', res.status === 403, res.status);
    res = await request(base, 'POST', '/save', {
      cookie: alice.cookie, csrf: alice.json.csrf, origin: false, headers: { 'Sec-Fetch-Site': 'cross-site' },
      body: (() => { const f = new FormData(); f.append('id', 'doc1'); f.append('content', '<p>cross-site</p>'); return f; })()
    });
    check(tag + 'Sec-Fetch-Site cross-site is refused', res.status === 403, res.status);

    // Conditional save / conflict handling and update.
    const conflictForm = new FormData();
    conflictForm.append('id', 'doc1');
    conflictForm.append('content', '<p>conflict write</p>');
    res = await request(base, 'POST', '/save', {
      cookie: alice.cookie, csrf: alice.json.csrf, headers: { 'If-Match': '"sha256:not-current"' }, body: conflictForm
    });
    const conflict = await res.json();
    check(tag + 'stale If-Match returns 412 conflict', res.status === 412 && conflict.error === 'conflict' && conflict.current === body.checksum,
      res.status + ' ' + JSON.stringify(conflict));
    const updateForm = new FormData();
    updateForm.append('id', 'doc1');
    updateForm.append('content', '<p>Hello updated</p>');
    res = await request(base, 'POST', '/save', {
      cookie: alice.cookie, csrf: alice.json.csrf, headers: { 'If-Match': '"' + body.checksum + '"' }, body: updateForm
    });
    const updated = await res.json();
    check(tag + 'matching If-Match updates the document', res.status === 200 && updated.checksum && updated.checksum !== body.checksum, res.status);
    const currentChecksum = updated.checksum;

    // Traversal and body cap.
    res = await request(base, 'GET', '/save?id=..%2F..%2Fetc%2Fpasswd', { cookie: alice.cookie, origin: false });
    check(tag + 'document id traversal is refused', res.status === 400, res.status);
    res = await request(base, 'POST', '/save', {
      cookie: alice.cookie, csrf: alice.json.csrf,
      body: (() => { const f = new FormData(); f.append('id', '../evil'); f.append('content', '<p>x</p>'); return f; })()
    });
    check(tag + 'saving a traversal id is refused', res.status === 400, res.status);
    const bigForm = new FormData();
    bigForm.append('id', 'doc-big');
    bigForm.append('content', '<p>' + 'x'.repeat(9000) + '</p>');
    res = await request(base, 'POST', '/save', { cookie: alice.cookie, csrf: alice.json.csrf, body: bigForm });
    check(tag + 'oversized save is refused with 413', res.status === 413, res.status);

    // Revisions: owner save/list/get/remove, isolation and CSRF.
    const revForm = (action, extra) => {
      const params = new URLSearchParams({ a: action, id: 'doc1', ...extra });
      return { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: params.toString() };
    };
    res = await request(base, 'POST', '/revisions', {
      cookie: alice.cookie, csrf: alice.json.csrf, ...revForm('save', { da: '<p>revision one</p><script>alert(1)</script>', label: 'v1' })
    });
    const rev = await res.json();
    check(tag + 'owner saves a revision', res.status === 200 && /^[a-f0-9]{16}$/.test(rev.rid || ''), res.status + ' ' + JSON.stringify(rev));
    res = await request(base, 'POST', '/revisions', {
      cookie: alice.cookie, origin: false,
      ...revForm('list', {})
    });
    check(tag + 'revision save without CSRF is refused', res.status === 403, res.status);
    res = await request(base, 'POST', '/revisions', {
      cookie: alice.cookie, csrf: alice.json.csrf, ...revForm('list', {})
    });
    const revList = await res.json();
    check(tag + 'owner lists revisions', res.status === 200 && revList.revisions.some((r) => r.rid === rev.rid && r.label === 'v1'),
      JSON.stringify(revList).slice(0, 200));
    res = await request(base, 'POST', '/revisions', {
      cookie: alice.cookie, csrf: alice.json.csrf, ...revForm('get', { da: rev.rid })
    });
    const revGet = await res.json();
    check(tag + 'owner gets a revision with sanitised HTML',
      res.status === 200 && /<p>revision one<\/p>/.test(revGet.revision.html) && !/script/i.test(revGet.revision.html),
      res.status + ' ' + JSON.stringify(revGet).slice(0, 200));
    res = await request(base, 'POST', '/revisions', {
      cookie: bob.cookie, csrf: bob.json.csrf, ...revForm('list', {})
    });
    check(tag + 'other editor cannot list revisions', res.status === 403, res.status);
    res = await request(base, 'POST', '/revisions', {
      cookie: bob.cookie, csrf: bob.json.csrf, ...revForm('save', { da: '<p>bob</p>' })
    });
    check(tag + 'other editor cannot save a revision', res.status === 403, res.status);
    res = await request(base, 'POST', '/revisions', {
      cookie: alice.cookie, csrf: alice.json.csrf, ...revForm('remove', { da: rev.rid })
    });
    check(tag + 'owner removes a revision', res.status === 200 && (await res.json()).removed === true, res.status);
    res = await request(base, 'POST', '/revisions', {
      cookie: alice.cookie, csrf: alice.json.csrf, ...revForm('list', {})
    });
    check(tag + 'removed revision is gone', (await res.json()).revisions.length === 0);

    // Forms: auth, CSRF, validation, private storage, admin listing, idempotency and size cap.
    const formPost = (fields, extraHeaders = {}) => {
      const params = new URLSearchParams(fields);
      return {
        cookie: alice.cookie, csrf: alice.json.csrf,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...extraHeaders }, body: params.toString()
      };
    };
    res = await request(base, 'POST', '/forms', formPost({ name: 'Ada', email: 'ada@example.com', message: 'Hello' }));
    const formResult = await res.json();
    check(tag + 'valid form submission is stored', res.status === 200 && /^[a-f0-9]{16}$/.test(formResult.id || ''), res.status + ' ' + JSON.stringify(formResult));
    const formFile = path.join(storage, 'forms', formResult.id + '.json');
    check(tag + 'form record is private 0600', modeOf(formFile) === 0o600, modeOf(formFile).toString(8));
    res = await request(base, 'GET', '/api/forms', { cookie: admin.cookie, origin: false });
    const adminForms = await res.json();
    check(tag + 'admin lists form submissions', res.status === 200 && adminForms.forms.some((f) => f.id === formResult.id), res.status);
    res = await request(base, 'GET', '/api/forms', { cookie: alice.cookie, origin: false });
    check(tag + 'non-admin cannot list form submissions', res.status === 403, res.status);
    res = await request(base, 'POST', '/forms', formPost({ name: 'Ada', email: 'not-an-email' }));
    const badForm = await res.json();
    check(tag + 'invalid form email is refused', res.status === 400 && Array.isArray(badForm.fields) && badForm.fields.includes('email'),
      res.status + ' ' + JSON.stringify(badForm));
    res = await request(base, 'POST', '/forms', {
      cookie: alice.cookie, origin: false,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'name=Ada&email=ada%40example.com'
    });
    check(tag + 'form without CSRF is refused', res.status === 403, res.status);
    const formsBeforeHoneypot = fs.readdirSync(path.join(storage, 'forms')).filter((n) => /^[a-f0-9]{16}\.json$/.test(n)).length;
    res = await request(base, 'POST', '/forms', formPost({ name: 'Bot', email: 'bot@example.com', _gotcha: 'filled' }));
    const formsAfterHoneypot = fs.readdirSync(path.join(storage, 'forms')).filter((n) => /^[a-f0-9]{16}\.json$/.test(n)).length;
    check(tag + 'honeypot returns ok without storing', res.status === 200 && formsAfterHoneypot === formsBeforeHoneypot, res.status);
    res = await request(base, 'POST', '/forms', formPost({ name: 'Ada', email: 'ada@example.com', _idempotency: 'key-1' }));
    const idem1 = await res.json();
    res = await request(base, 'POST', '/forms', formPost({ name: 'Ada', email: 'ada@example.com', _idempotency: 'key-1' }));
    const idem2 = await res.json();
    check(tag + 'idempotency key returns duplicate', idem1.ok === true && idem2.duplicate === true, JSON.stringify([idem1, idem2]));
    res = await request(base, 'POST', '/forms', formPost({ name: 'Ada', email: 'ada@example.com', message: 'x'.repeat(2500) }));
    check(tag + 'oversized form is refused with 413', res.status === 413, res.status);

    // Uploads: allowlist, size cap, traversal, private storage and safe serving headers.
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
    res = await request(base, 'POST', '/uploads', {
      cookie: alice.cookie, csrf: alice.json.csrf,
      headers: { 'Content-Type': 'image/svg+xml', 'X-Filename': 'diagram.svg' }, body: svg
    });
    const upload = await res.json();
    check(tag + 'allowed SVG upload succeeds', res.status === 200 && /^[a-f0-9]{32}\.svg$/.test((upload.url || '').replace('/uploads/', '')),
      res.status + ' ' + JSON.stringify(upload));
    const uploadFile = path.join(storage, 'uploads', (upload.url || '').replace('/uploads/', ''));
    check(tag + 'uploaded file is private 0600', modeOf(uploadFile) === 0o600, modeOf(uploadFile).toString(8));
    res = await request(base, 'GET', upload.url, { origin: false });
    const servedSvg = await res.text();
    check(tag + 'uploaded SVG is served', res.status === 200 && servedSvg === svg, res.status);
    check(tag + 'SVG response has sandbox CSP', /sandbox/.test(res.headers.get('content-security-policy') || ''),
      res.headers.get('content-security-policy'));
    check(tag + 'SVG response is an attachment', /attachment/i.test(res.headers.get('content-disposition') || ''),
      res.headers.get('content-disposition'));
    check(tag + 'SVG response sends nosniff', res.headers.get('x-content-type-options') === 'nosniff');
    check(tag + 'SVG response keeps its content type', /image\/svg\+xml/i.test(res.headers.get('content-type') || ''));

    res = await request(base, 'POST', '/uploads', {
      cookie: alice.cookie, csrf: alice.json.csrf,
      headers: { 'Content-Type': 'text/html', 'X-Filename': 'page.html' }, body: '<script>alert(1)</script>'
    });
    check(tag + 'disallowed upload type is refused', res.status === 415, res.status);
    res = await request(base, 'POST', '/uploads', {
      cookie: alice.cookie, csrf: alice.json.csrf,
      headers: { 'Content-Type': 'image/svg+xml', 'X-Filename': '../evil.svg' }, body: svg
    });
    check(tag + 'upload filename traversal is refused', res.status === 400, res.status);
    res = await request(base, 'POST', '/uploads', {
      cookie: alice.cookie, csrf: alice.json.csrf,
      headers: { 'Content-Type': 'image/svg+xml', 'X-Filename': 'diagram.png' }, body: svg
    });
    check(tag + 'upload extension mismatch is refused', res.status === 400, res.status);
    res = await request(base, 'POST', '/uploads', {
      cookie: alice.cookie, origin: false,
      headers: { 'Content-Type': 'image/svg+xml', 'X-Filename': 'diagram.svg' }, body: svg
    });
    check(tag + 'upload without CSRF is refused', res.status === 403, res.status);
    res = await request(base, 'POST', '/uploads', {
      cookie: viewer.cookie, csrf: viewer.json.csrf,
      headers: { 'Content-Type': 'image/svg+xml', 'X-Filename': 'diagram.svg' }, body: svg
    });
    check(tag + 'viewer cannot upload', res.status === 403, res.status);
    res = await request(base, 'POST', '/uploads', {
      cookie: alice.cookie, csrf: alice.json.csrf,
      headers: { 'Content-Type': 'image/svg+xml', 'X-Filename': 'big.svg' }, body: '<svg>' + 'x'.repeat(1500) + '</svg>'
    });
    check(tag + 'oversized upload is refused with 413', res.status === 413, res.status);
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6360000002000100ffff03000006000557bfab00', 'hex');
    res = await request(base, 'POST', '/uploads', {
      cookie: alice.cookie, csrf: alice.json.csrf,
      headers: { 'Content-Type': 'image/png', 'X-Filename': 'pixel.png' }, body: png
    });
    check(tag + 'allowed PNG upload succeeds', res.status === 200, res.status);
    res = await request(base, 'GET', '/uploads/%2e%2e%2fdocuments%2fdoc1.html', { origin: false });
    check(tag + 'upload serving traversal is refused', res.status === 404, res.status);

    // Logout clears the session cookie.
    res = await request(base, 'POST', '/api/logout', { cookie: alice.cookie, csrf: alice.json.csrf });
    const clearCookie = (typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie().join(';') : res.headers.get('set-cookie')) || '';
    check(tag + 'logout succeeds and clears cookie', res.status === 200 && /Max-Age=0/i.test(clearCookie), res.status + ' ' + clearCookie);
    res = await request(base, 'GET', '/api/session', { cookie: alice.cookie, origin: false });
    check(tag + 'old session is rejected after logout', res.status === 401, res.status);

    // Login rate limit: 4 successful logins already happened; limit is 6. Two wrong tries pass, the next is 429.
    const attempts = [];
    for (let i = 0; i < 4; i++) {
      const attempt = await login(base, 'alice', 'wrong-password');
      attempts.push(attempt.res.status);
      if (attempt.res.status === 429) {
        check(tag + '429 carries Retry-After', /^\d+$/.test(attempt.res.headers.get('retry-after') || ''),
          attempt.res.headers.get('retry-after'));
        break;
      }
    }
    check(tag + 'login rate limit returns 429', attempts.includes(429) && attempts.includes(401), attempts.join(','));
    securityHeadersOkay((await fetch(base + '/')), tag + 'post-limit');
  } finally {
    stop(child);
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

await runSuite('node');
await runSuite('php');
console.log(ok + '/' + total + ' production backend checks pass');
process.exit(ok === total ? 0 : 1);
