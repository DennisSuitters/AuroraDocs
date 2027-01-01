// Backend adapter checks: run the same contract and direct scenarios against
// server/aurora-backend.mjs (Node 22) and server/aurora-backend.php (PHP 8).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createAuroraBackend } from '../server/aurora-backend.mjs';
import { runEndpointContract } from '../scripts/endpoint-contract.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOKEN = 'adapter-test-csrf-token';
const MAX_SAVE = 64 * 1024;
const MAX_FORM = 16 * 1024;
const MAX_UPLOAD = 8 * 1024;
const SCHEMA = {
  version: 1,
  fields: [
    { name: 'name', type: 'string', required: true, minLength: 2, maxLength: 80 },
    { name: 'email', type: 'email', required: true, maxLength: 200 },
    { name: 'message', type: 'string', maxLength: 2000 }
  ]
};

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 500) : ''));
};

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const port = s.address().port;
      s.close(() => resolve(port));
    });
  });
}

function adapterOptions(storageDir, formsLimit) {
  return {
    storageDir,
    csrf: { token: TOKEN },
    maxSaveBytes: MAX_SAVE,
    maxFormBytes: MAX_FORM,
    maxUploadBytes: MAX_UPLOAD,
    rateLimit: { limit: 200, windowMs: 60000, buckets: { forms: formsLimit } },
    tables: { articles: ['body'] },
    forms: { required: ['name', 'email'], schema: SCHEMA },
    authenticate: (request) => {
      const raw = String(request.headers['x-test-user'] || '').trim().toLowerCase();
      if (raw === 'alice' || raw === 'bob') return { id: raw, role: 'editor' };
      if (raw === 'viewer') return { id: 'viewer', role: 'viewer' };
      return null;
    },
    authorize: (action, user, context) => authorizeFor(action, user, context)
  };
}

function authorizeFor(action, user, context) {
  if (action.indexOf('uploads.') === 0) return true;
  if (action === 'forms.submit') return true;
  if (action.indexOf('revisions.') === 0) {
    return context.docId === '1' ? user.id === 'alice' : true;
  }
  if (action === 'save.read' || action === 'save.write') {
    const doc = context.document || null;
    if (doc === null) return user.role !== 'viewer';
    return doc.owner === user.id;
  }
  return true;
}

function writePhpRouter(tmp) {
  const serverFile = path.join(ROOT, 'server', 'aurora-backend.php').replace(/\\/g, '/');
  const file = path.join(tmp, 'router.php');
  const source = `<?php
declare(strict_types=1);
require_once '${serverFile}';
$storage = (string)getenv('TEST_STORAGE');
$formsLimit = (int)getenv('TEST_FORMS_LIMIT');
$schema = json_decode((string)getenv('TEST_SCHEMA'), true);
$backend = new AuroraBackend([
    'storageDir' => $storage,
    'csrf' => ['token' => (string)getenv('TEST_CSRF')],
    'maxSaveBytes' => (int)getenv('TEST_MAX_SAVE'),
    'maxFormBytes' => (int)getenv('TEST_MAX_FORM'),
    'maxUploadBytes' => (int)getenv('TEST_MAX_UPLOAD'),
    'rateLimit' => ['limit' => 200, 'windowMs' => 60000, 'buckets' => ['forms' => $formsLimit]],
    'tables' => ['articles' => ['body']],
    'forms' => ['required' => ['name', 'email'], 'schema' => $schema],
    'authenticate' => function (array $request): ?array {
        $raw = strtolower(trim((string)($request['headers']['x-test-user'] ?? '')));
        if ($raw === 'alice' || $raw === 'bob') {
            return ['id' => $raw, 'role' => 'editor'];
        }
        if ($raw === 'viewer') {
            return ['id' => 'viewer', 'role' => 'viewer'];
        }
        return null;
    },
    'authorize' => function (string $action, array $user, array $context): bool {
        if (str_starts_with($action, 'uploads.')) {
            return true;
        }
        if ($action === 'forms.submit') {
            return true;
        }
        if (str_starts_with($action, 'revisions.')) {
            return $context['docId'] === '1' ? $user['id'] === 'alice' : true;
        }
        if ($action === 'save.read' || $action === 'save.write') {
            $doc = $context['document'] ?? null;
            if ($doc === null) {
                return $user['role'] !== 'viewer';
            }
            return $doc['owner'] === $user['id'];
        }
        return true;
    },
]);
$response = $backend->handle($backend->fromGlobals());
http_response_code($response['status']);
foreach ($response['headers'] as $name => $value) {
    header($name . ': ' . $value);
}
echo $response['body'];
`;
  fs.writeFileSync(file, source);
  return file;
}

async function startNodeAdapter(options) {
  const backend = createAuroraBackend(options);
  const server = http.createServer(backend.httpHandler);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  return {
    name: 'node',
    base,
    close: () => new Promise((resolve) => server.close(() => resolve()))
  };
}

async function waitForServer(base, child, errors, label) {
  const deadline = Date.now() + 8000;
  for (;;) {
    if (child.exitCode !== null) {
      throw new Error(label + ' exited before serving: ' + errors());
    }
    try {
      await fetch(base + '/save?id=probe', { redirect: 'manual' });
      return;
    } catch (err) {
      if (Date.now() > deadline) {
        child.kill('SIGKILL');
        throw new Error(label + ' did not start: ' + errors());
      }
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
  }
}

function stopChild(child) {
  return new Promise((resolve) => {
    if (child.exitCode !== null) { resolve(); return; }
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch (err) { /* already gone */ }
      resolve();
    }, 1500);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    try { child.kill('SIGTERM'); } catch (err) { clearTimeout(timer); resolve(); }
  });
}

async function startPhpAdapter(routerFile, storageDir, formsLimit) {
  const port = await freePort();
  const base = 'http://127.0.0.1:' + port;
  let errors = '';
  const child = spawn('php', ['-S', '127.0.0.1:' + port, routerFile], {
    cwd: ROOT,
    env: Object.assign({}, process.env, {
      TEST_STORAGE: storageDir,
      TEST_CSRF: TOKEN,
      TEST_FORMS_LIMIT: String(formsLimit),
      TEST_MAX_SAVE: String(MAX_SAVE),
      TEST_MAX_FORM: String(MAX_FORM),
      TEST_MAX_UPLOAD: String(MAX_UPLOAD),
      TEST_SCHEMA: JSON.stringify(SCHEMA)
    }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stderr.on('data', (chunk) => { errors += String(chunk); });
  child.stdout.on('data', () => {});
  await waitForServer(base, child, () => errors, 'php adapter');
  return {
    name: 'php',
    base,
    close: () => stopChild(child)
  };
}

function formData(fields) {
  const form = new FormData();
  for (const key of Object.keys(fields)) {
    const value = fields[key];
    if (Array.isArray(value)) for (const item of value) form.append(key, String(item));
    else form.append(key, value == null ? '' : String(value));
  }
  return form;
}

function urlencoded(fields) {
  const body = new URLSearchParams();
  for (const key of Object.keys(fields)) body.append(key, String(fields[key]));
  return body;
}

async function request(base, pathname, init) {
  const opts = init || {};
  const headers = Object.assign({}, opts.headers || {});
  if (opts.origin !== false) headers.Origin = opts.origin || base;
  if (opts.user) headers['X-Test-User'] = opts.user;
  if (opts.csrf === true) headers['X-Aurora-CSRF'] = TOKEN;
  else if (typeof opts.csrf === 'string') headers['X-Aurora-CSRF'] = opts.csrf;
  const res = await fetch(base + pathname, {
    method: opts.method || 'GET',
    headers,
    body: opts.body,
    redirect: 'manual'
  });
  const buf = Buffer.from(await res.arrayBuffer());
  const text = buf.toString('utf8');
  let json = null;
  try { json = JSON.parse(text); } catch (err) { json = null; }
  return { status: res.status, headers: res.headers, buf, text, json };
}

function modeOf(file) {
  try { return fs.statSync(file).mode & 0o777; } catch (err) { return -1; }
}

function filesUnder(dir, suffix) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((name) => name.endsWith(suffix)).map((name) => path.join(dir, name));
}

async function runContract(adapter, label) {
  const report = await runEndpointContract({
    saveUrl: adapter.base + '/save',
    revisionsUrl: adapter.base + '/revisions',
    formsUrl: adapter.base + '/forms',
    origin: adapter.base,
    csrf: TOKEN,
    auth: ['X-Test-User: alice'],
    formsInvalid: { name: '', email: 'bad' },
    formsHoneypot: true,
    formsIdempotency: true,
    formsRateLimit: true,
    formsRateLimitAttempts: 30
  });
  const failed = report.checks.filter((item) => item.status === 'fail');
  check(label + ': endpoint contract passes (' + report.summary.pass + ' passed, ' + report.summary.skip + ' skipped)',
    report.ok && report.summary.fail === 0 && report.summary.pass >= 30,
    failed.map((item) => item.section + ': ' + item.name + ' (' + item.detail + ')').join('; '));
}

async function runDirect(adapter, storageDir) {
  const label = adapter.name;
  const base = adapter.base;
  const observed = {};
  const okJson = (res, extra) => res.status === 200 && res.json && res.json.ok === true && (!extra || extra(res.json));

  // ---------------------------------------------------------------- save round trip and sanitiser
  const saved = await request(base, '/save', {
    method: 'POST', user: 'alice', csrf: true,
    headers: { 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
    body: formData({
      id: 'owned-doc',
      content: '<p>Round <strong>trip</strong></p><script>bad()</script><img src="x" onerror="alert(1)">'
    })
  });
  const checksum = saved.json && saved.json.checksum;
  const etag = saved.headers.get('etag');
  check(label + ': save creates a sanitised document with checksum and ETag',
    okJson(saved) && typeof checksum === 'string' && /^sha256:[0-9a-f]{64}$/.test(checksum)
      && etag === '"' + checksum + '"' && saved.json.bytes > 0,
    'status=' + saved.status + ' body=' + saved.text.slice(0, 240));
  observed.saveCreate = saved.status;

  const read = await request(base, '/save?id=owned-doc', { user: 'alice' });
  const html = read.json && read.json.html ? String(read.json.html) : '';
  check(label + ': saved HTML is sanitised and read back with policy metadata',
    okJson(read) && /<strong>trip<\/strong>/.test(html) && !/<script|onerror/i.test(html)
      && read.json.markup === 'html' && read.json.markupVersion === 1
      && read.json.checksum === checksum && read.json.checksumValid === true
      && Number(read.json.policyVersion) >= 1
      && /^(?:sha256:)?[0-9a-f]{64}$/i.test(String(read.json.policyHash || ''))
      && read.headers.get('etag') === '"' + checksum + '"',
    'status=' + read.status + ' body=' + read.text.slice(0, 320));
  observed.sanitised = !/<script|onerror/i.test(html);

  const [htmlFile, metaFile] = [path.join(storageDir, 'documents', 'owned-doc.html'), path.join(storageDir, 'documents', 'owned-doc.json')];
  const meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : {};
  const storedHtml = fs.existsSync(htmlFile) ? fs.readFileSync(htmlFile, 'utf8') : '';
  check(label + ': private sidecars hold owner, checksum, policy and mode 0600',
    fs.existsSync(htmlFile) && fs.existsSync(metaFile) && !/<script|onerror/i.test(storedHtml)
      && meta.owner === 'alice' && meta.checksum === checksum && meta.markup === 'html'
      && meta.markupVersion === 1 && Number(meta.policyVersion) >= 1
      && /^(?:sha256:)?[0-9a-f]{64}$/i.test(String(meta.policyHash || ''))
      && modeOf(htmlFile) === 0o600 && modeOf(metaFile) === 0o600
      && modeOf(path.join(storageDir, 'documents')) === 0o700,
    JSON.stringify({ html: fs.existsSync(htmlFile), meta, htmlMode: modeOf(htmlFile).toString(8), metaMode: modeOf(metaFile).toString(8), dirMode: modeOf(path.join(storageDir, 'documents')).toString(8) }));

  // ---------------------------------------------------------------- checksum preconditions
  const stale = await request(base, '/save', {
    method: 'POST', user: 'alice', csrf: true,
    headers: { 'If-Match': '"sha256:deadbeef"', 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
    body: formData({ id: 'owned-doc', content: '<p>stale write</p>' })
  });
  const unchanged = await request(base, '/save?id=owned-doc', { user: 'alice' });
  check(label + ': a stale If-Match answers 412 with the current checksum and keeps the document',
    stale.status === 412 && stale.json && stale.json.ok === false && stale.json.error === 'conflict'
      && stale.json.current === checksum && unchanged.json && unchanged.json.html === html,
    'status=' + stale.status + ' body=' + stale.text.slice(0, 240));
  observed.stalePrecondition = stale.status;

  const matched = await request(base, '/save', {
    method: 'POST', user: 'alice', csrf: true,
    headers: { 'If-Match': '"' + checksum + '"', 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
    body: formData({ id: 'owned-doc', content: '<p>Updated <strong>round</strong></p>' })
  });
  const newChecksum = matched.json && matched.json.checksum;
  check(label + ': a matching If-Match updates the document with a new checksum',
    okJson(matched) && typeof newChecksum === 'string' && newChecksum !== checksum,
    'status=' + matched.status + ' body=' + matched.text.slice(0, 240));

  const noReplace = await request(base, '/save', {
    method: 'POST', user: 'alice', csrf: true,
    headers: { 'If-None-Match': '*', 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
    body: formData({ id: 'owned-doc', content: '<p>replace?</p>' })
  });
  check(label + ': If-None-Match: * refuses an existing document with 412',
    noReplace.status === 412, 'status=' + noReplace.status + ' body=' + noReplace.text.slice(0, 160));

  // ---------------------------------------------------------------- ownership and roles
  const bobRead = await request(base, '/save?id=owned-doc', { user: 'bob' });
  const bobWrite = await request(base, '/save', {
    method: 'POST', user: 'bob', csrf: true,
    headers: { 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
    body: formData({ id: 'owned-doc', content: '<p>bob overwrite</p>' })
  });
  const aliceRead = await request(base, '/save?id=owned-doc', { user: 'alice' });
  check(label + ': ownership callback refuses another editor and allows the owner',
    bobRead.status === 403 && bobWrite.status === 403 && okJson(aliceRead), JSON.stringify([bobRead.status, bobWrite.status, aliceRead.status]));
  observed.bobRead = bobRead.status;
  observed.bobWrite = bobWrite.status;

  const viewerWrite = await request(base, '/save', {
    method: 'POST', user: 'viewer', csrf: true,
    headers: { 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
    body: formData({ id: 'viewer-doc', content: '<p>viewer</p>' })
  });
  const anonymous = await request(base, '/save', {
    method: 'POST', csrf: true,
    headers: { 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
    body: formData({ id: 'anon-doc', content: '<p>anonymous</p>' })
  });
  check(label + ': a viewer role and a missing user are refused',
    viewerWrite.status === 403 && anonymous.status === 401, JSON.stringify([viewerWrite.status, anonymous.status]));
  observed.viewerWrite = viewerWrite.status;

  // ---------------------------------------------------------------- Origin, CSRF and size caps
  const foreign = await request(base, '/save', {
    method: 'POST', user: 'alice', csrf: true, origin: 'https://evil.example',
    headers: { 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
    body: formData({ id: 'foreign-doc', content: '<p>foreign</p>' })
  });
  const noCsrf = await request(base, '/save', {
    method: 'POST', user: 'alice',
    headers: { 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
    body: formData({ id: 'nocsrf-doc', content: '<p>no csrf</p>' })
  });
  const wrongCsrf = await request(base, '/save', {
    method: 'POST', user: 'alice', csrf: 'wrong-token',
    headers: { 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
    body: formData({ id: 'wrongcsrf-doc', content: '<p>wrong csrf</p>' })
  });
  const fieldCsrf = await request(base, '/save', {
    method: 'POST', user: 'alice',
    headers: { 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
    body: formData({ id: 'fieldcsrf-doc', content: '<p>field csrf</p>', _csrf: TOKEN })
  });
  check(label + ': foreign Origin and bad CSRF tokens are refused, the _csrf field is accepted',
    foreign.status === 403 && noCsrf.status === 403 && wrongCsrf.status === 403 && okJson(fieldCsrf),
    JSON.stringify([foreign.status, noCsrf.status, wrongCsrf.status, fieldCsrf.status]));
  observed.origin = foreign.status;
  observed.csrf = noCsrf.status;
  observed.fieldCsrf = fieldCsrf.status;

  const bigSave = await request(base, '/save', {
    method: 'POST', user: 'alice', csrf: true,
    headers: { 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
    body: formData({ id: 'big-doc', content: '<p>' + 'x'.repeat(MAX_SAVE + 2048) + '</p>' })
  });
  const bigForm = await request(base, '/forms', {
    method: 'POST', user: 'alice', csrf: true,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: urlencoded({ name: 'Ada', email: 'ada@example.com', message: 'x'.repeat(MAX_FORM + 2048) })
  });
  check(label + ': oversized save and form bodies are refused with 413',
    bigSave.status === 413 && bigForm.status === 413, JSON.stringify([bigSave.status, bigForm.status]));
  observed.bigSave = bigSave.status;
  observed.bigForm = bigForm.status;

  // ---------------------------------------------------------------- revisions
  const revision = await request(base, '/revisions', {
    method: 'POST', user: 'alice', csrf: true,
    body: formData({
      a: 'save', id: '1', t: 'articles', c: 'body',
      da: '<p>Rev <em>one</em></p><script>bad()</script>',
      dd: '{"cms.title":"Direct"}', label: 'Direct label', author: 'Alice'
    })
  });
  const revId = revision.json && revision.json.id;
  const revFile = path.join(storageDir, 'revisions', 'articles', 'body', '1.json');
  const revStored = fs.existsSync(revFile) ? fs.readFileSync(revFile, 'utf8') : '';
  check(label + ': a revision is saved sanitised with its cms data and mode 0600',
    okJson(revision) && Number.isInteger(revId) && revId > 0
      && Array.isArray(revision.json.revisions)
      && !/<script/i.test(revStored) && /Rev [^<]*<em>one<\/em>/.test(revStored)
      && /cms\.title/.test(revStored) && modeOf(revFile) === 0o600,
    'status=' + revision.status + ' body=' + revision.text.slice(0, 260));
  observed.revisionSave = revision.status;

  const revGet = await request(base, '/revisions', {
    method: 'POST', user: 'alice',
    body: formData({ a: 'get', id: '1', t: 'articles', c: 'body', da: String(revId) })
  });
  check(label + ': a revision reads back its sanitised HTML, cms data, label and author',
    okJson(revGet) && revGet.json.id === revId && revGet.json.dd === '{"cms.title":"Direct"}'
      && revGet.json.label === 'Direct label' && revGet.json.author === 'Alice'
      && /<em>one<\/em>/.test(String(revGet.json.da || '')) && !/<script/i.test(String(revGet.json.da || '')),
    'status=' + revGet.status + ' body=' + revGet.text.slice(0, 260));
  observed.revisionDd = revGet.json && revGet.json.dd;

  const revList = await request(base, '/revisions', {
    method: 'POST', user: 'alice',
    body: formData({ a: 'list', id: '1', t: 'articles', c: 'body' })
  });
  const revBob = await request(base, '/revisions', {
    method: 'POST', user: 'bob',
    body: formData({ a: 'list', id: '1', t: 'articles', c: 'body' })
  });
  const revBadTable = await request(base, '/revisions', {
    method: 'POST', user: 'alice', csrf: true,
    body: formData({ a: 'list', id: '1', t: 'other', c: 'body' })
  });
  const revRemove = await request(base, '/revisions', {
    method: 'POST', user: 'alice',
    body: formData({ a: 'remove', id: '1', t: 'articles', c: 'body', da: String(revId), _csrf: TOKEN })
  });
  check(label + ': revisions list, ownership, table allowlist and remove follow the contract',
    okJson(revList) && Array.isArray(revList.json.revisions)
      && revList.json.revisions.some((item) => item.id === revId)
      && revBob.status === 403 && revBadTable.status === 400
      && okJson(revRemove, (json) => json.removed === true
        && !json.revisions.some((item) => item.id === revId)),
    JSON.stringify({ list: revList.status, bob: revBob.status, badTable: revBadTable.status, remove: revRemove.status, body: revRemove.text.slice(0, 200) }));
  observed.revisionRemove = revRemove.status;

  // ---------------------------------------------------------------- forms
  const formsDir = path.join(storageDir, 'forms');
  const countForms = () => filesUnder(formsDir, '.json').filter((file) => !path.basename(file).startsWith('.idem-')).length;
  const beforeForms = countForms();
  const formOk = await request(base, '/forms', {
    method: 'POST', user: 'alice', csrf: true,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: urlencoded({ name: 'Ada', email: 'ada@example.com', message: 'Hello' })
  });
  const formFilesAfterOk = countForms();
  const formId = formOk.json && formOk.json.id;
  const formRecord = formId ? path.join(formsDir, formId + '.json') : '';
  const formStored = formRecord && fs.existsSync(formRecord) ? JSON.parse(fs.readFileSync(formRecord, 'utf8')) : null;
  check(label + ': a valid form submission is stored privately with its fields',
    okJson(formOk) && formFilesAfterOk === beforeForms + 1 && formStored
      && formStored.user === 'alice' && formStored.fields.name === 'Ada'
      && formStored.fields.email === 'ada@example.com' && formStored.fields.message === 'Hello'
      && modeOf(formRecord) === 0o600,
    'status=' + formOk.status + ' body=' + formOk.text.slice(0, 200));

  const formInvalid = await request(base, '/forms', {
    method: 'POST', user: 'alice', csrf: true,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: urlencoded({ name: 'A', email: 'bad' })
  });
  const formNoCsrf = await request(base, '/forms', {
    method: 'POST', user: 'alice',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: urlencoded({ name: 'Ada', email: 'ada@example.com' })
  });
  check(label + ': invalid fields answer 400 with field names and a missing CSRF token answers 403',
    formInvalid.status === 400 && formInvalid.json && formInvalid.json.ok === false
      && Array.isArray(formInvalid.json.fields) && formInvalid.json.fields.includes('email')
      && formNoCsrf.status === 403,
    JSON.stringify({ invalid: formInvalid.status, fields: formInvalid.json && formInvalid.json.fields, csrf: formNoCsrf.status }));
  observed.formInvalid = formInvalid.status;

  const beforeHoneypot = countForms();
  const honeypot = await request(base, '/forms', {
    method: 'POST', user: 'alice', csrf: true,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: urlencoded({ name: 'Bot', email: 'bot@example.com', _gotcha: 'filled' })
  });
  check(label + ': a filled honeypot answers ok without storing a submission',
    okJson(honeypot) && countForms() === beforeHoneypot, 'status=' + honeypot.status + ' count=' + (countForms() - beforeHoneypot));
  observed.honeypot = honeypot.status;

  const beforeIdem = countForms();
  const key = 'adapter-idem-' + process.pid + '-' + Date.now();
  const idemFirst = await request(base, '/forms', {
    method: 'POST', user: 'alice', csrf: true,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: urlencoded({ name: 'Ada', email: 'ada@example.com', _idempotency: key })
  });
  const idemSecond = await request(base, '/forms', {
    method: 'POST', user: 'alice', csrf: true,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: urlencoded({ name: 'Ada', email: 'ada@example.com', _idempotency: key })
  });
  check(label + ': the first idempotency request is stored and a repeat is acknowledged as duplicate',
    okJson(idemFirst) && idemFirst.json.duplicate !== true
      && okJson(idemSecond, (json) => json.duplicate === true)
      && countForms() === beforeIdem + 1,
    JSON.stringify({ first: idemFirst.status, second: idemSecond.status, stored: countForms() - beforeIdem }));
  observed.idemFirst = idemFirst.status;
  observed.idemSecond = idemSecond.status;

  // ---------------------------------------------------------------- uploads
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('adapter-png-bytes')]);
  const upload = await request(base, '/uploads', {
    method: 'POST', user: 'alice', csrf: true,
    headers: { 'Content-Type': 'image/png', 'X-Filename': 'photo.png' },
    body: png
  });
  const uploadUrl = upload.json && upload.json.url;
  const uploadGet = uploadUrl ? await request(base, uploadUrl, { user: 'alice' }) : { status: 0, headers: new Headers(), buf: Buffer.alloc(0) };
  const uploadFile = upload.json && upload.json.id
    ? path.join(storageDir, 'uploads', upload.json.id + '.png') : '';
  check(label + ': an allowed image upload is stored privately and served back with its type',
    okJson(upload) && typeof uploadUrl === 'string' && uploadUrl.startsWith('/uploads/')
      && upload.json.contentType === 'image/png' && upload.json.size === png.length
      && uploadGet.status === 200 && uploadGet.headers.get('content-type') === 'image/png'
      && uploadGet.buf.equals(png) && uploadFile && fs.existsSync(uploadFile) && modeOf(uploadFile) === 0o600,
    'status=' + upload.status + ' body=' + upload.text.slice(0, 200) + ' get=' + uploadGet.status);
  observed.upload = upload.status;
  observed.uploadGet = uploadGet.status;

  const svg = await request(base, '/uploads', {
    method: 'POST', user: 'alice', csrf: true,
    headers: { 'Content-Type': 'image/svg+xml', 'X-Filename': 'icon.svg' },
    body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="4" height="4"/></svg>')
  });
  const svgGet = svg.json && svg.json.url ? await request(base, svg.json.url, { user: 'alice' }) : { status: 0, headers: new Headers() };
  check(label + ': an SVG upload is served as an attachment under a sandbox CSP',
    okJson(svg) && svgGet.status === 200
      && /sandbox/i.test(String(svgGet.headers.get('content-security-policy') || ''))
      && /attachment/i.test(String(svgGet.headers.get('content-disposition') || '')),
    'status=' + svg.status + ' csp=' + svgGet.headers.get('content-security-policy') + ' disp=' + svgGet.headers.get('content-disposition'));

  const badMagic = await request(base, '/uploads', {
    method: 'POST', user: 'alice', csrf: true,
    headers: { 'Content-Type': 'image/png', 'X-Filename': 'fake.png' },
    body: Buffer.from('not a png file')
  });
  const badType = await request(base, '/uploads', {
    method: 'POST', user: 'alice', csrf: true,
    headers: { 'Content-Type': 'image/bmp', 'X-Filename': 'photo.bmp' },
    body: Buffer.from('BM')
  });
  const badExt = await request(base, '/uploads', {
    method: 'POST', user: 'alice', csrf: true,
    headers: { 'Content-Type': 'image/png', 'X-Filename': 'photo.gif' },
    body: png
  });
  const viewerUpload = await request(base, '/uploads', {
    method: 'POST', user: 'viewer', csrf: true,
    headers: { 'Content-Type': 'image/png', 'X-Filename': 'photo.png' },
    body: png
  });
  const noCsrfUpload = await request(base, '/uploads', {
    method: 'POST', user: 'alice',
    headers: { 'Content-Type': 'image/png', 'X-Filename': 'photo.png' },
    body: png
  });
  const bigUpload = await request(base, '/uploads', {
    method: 'POST', user: 'alice', csrf: true,
    headers: { 'Content-Type': 'image/png', 'X-Filename': 'big.png' },
    body: Buffer.concat([png, Buffer.alloc(MAX_UPLOAD + 1024)])
  });
  check(label + ': upload type, magic, extension, role, CSRF and size checks refuse bad files',
    badMagic.status === 415 && badType.status === 415 && badExt.status === 400
      && viewerUpload.status === 403 && noCsrfUpload.status === 403 && bigUpload.status === 413,
    JSON.stringify([badMagic.status, badType.status, badExt.status, viewerUpload.status, noCsrfUpload.status, bigUpload.status]));
  observed.uploadBadMagic = badMagic.status;
  observed.uploadBadExt = badExt.status;
  observed.uploadViewer = viewerUpload.status;
  observed.uploadCsrf = noCsrfUpload.status;
  observed.uploadBig = bigUpload.status;

  return observed;
}

async function smokeExample(label, start) {
  let handle;
  try {
    handle = await start();
    const saved = await request(handle.base, '/save', {
      method: 'POST', csrf: true,
      headers: { 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
      body: formData({ id: 'example-doc', content: '<p>Example <strong>ok</strong></p><script>x()</script>' })
    });
    const read = await request(handle.base, '/save?id=example-doc');
    check(label + ' example mounts the adapter and saves a sanitised document',
      saved.status === 200 && saved.json && saved.json.ok === true
        && read.status === 200 && read.json && /<strong>ok<\/strong>/.test(String(read.json.html || ''))
        && !/<script/i.test(String(read.json.html || '')),
      JSON.stringify({ save: saved.status, read: read.status, body: saved.text.slice(0, 200) }));
  } finally {
    if (handle) await handle.close();
  }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-backend-adapter-'));
const children = [];
try {
  if (spawnSync('php', ['-v'], { encoding: 'utf8' }).status !== 0) {
    console.log('SKIP backend adapter checks: php CLI not found');
    process.exit(0);
  }
  const routerFile = writePhpRouter(tmp);
  const nodeStorage = path.join(tmp, 'node');
  const phpStorage = path.join(tmp, 'php');
  fs.mkdirSync(nodeStorage, { recursive: true });
  fs.mkdirSync(phpStorage, { recursive: true });

  // The endpoint contract probes a low per-IP form rate limit, so each adapter gets a fresh
  // server and storage folder for that run and another fresh pair for the direct checks.
  for (const kind of ['node', 'php']) {
    const storage = path.join(tmp, 'contract-' + kind);
    fs.mkdirSync(storage, { recursive: true });
    const adapter = kind === 'node'
      ? await startNodeAdapter(adapterOptions(storage, 9))
      : await startPhpAdapter(routerFile, storage, 9);
    try {
      await runContract(adapter, kind);
    } finally {
      await adapter.close();
    }
  }

  const nodeAdapter = await startNodeAdapter(adapterOptions(nodeStorage, 200));
  const phpAdapter = await startPhpAdapter(routerFile, phpStorage, 200);
  let nodeObserved, phpObserved;
  try {
    nodeObserved = await runDirect(nodeAdapter, nodeStorage);
    phpObserved = await runDirect(phpAdapter, phpStorage);
  } finally {
    await nodeAdapter.close();
    await phpAdapter.close();
  }
  check('Node and PHP adapters return the same statuses for the direct checks',
    JSON.stringify(nodeObserved) === JSON.stringify(phpObserved),
    JSON.stringify({ node: nodeObserved, php: phpObserved }));

  // The minimal examples mount the adapters without extra configuration.
  const exampleStorageNode = path.join(tmp, 'example-node');
  const exampleStoragePhp = path.join(tmp, 'example-php');
  fs.mkdirSync(exampleStorageNode, { recursive: true });
  fs.mkdirSync(exampleStoragePhp, { recursive: true });
  await smokeExample('node', async () => {
    const port = await freePort();
    const base = 'http://127.0.0.1:' + port;
    let errors = '';
    const child = spawn(process.execPath, [path.join(ROOT, 'examples', 'backend-adapter', 'server.mjs')], {
      cwd: ROOT,
      env: Object.assign({}, process.env, {
        PORT: String(port), HOST: '127.0.0.1',
        AURORA_BACKEND_DIR: exampleStorageNode,
        AURORA_BACKEND_CSRF: TOKEN
      }),
      stdio: ['ignore', 'pipe', 'pipe']
    });
    children.push(child);
    child.stderr.on('data', (chunk) => { errors += String(chunk); });
    child.stdout.on('data', () => {});
    await waitForServer(base, child, () => errors, 'node example');
    return { base, close: () => stopChild(child) };
  });
  await smokeExample('php', async () => {
    const port = await freePort();
    const base = 'http://127.0.0.1:' + port;
    let errors = '';
    const child = spawn('php', ['-S', '127.0.0.1:' + port, path.join('examples', 'backend-adapter', 'router.php')], {
      cwd: ROOT,
      env: Object.assign({}, process.env, {
        AURORA_BACKEND_DIR: exampleStoragePhp,
        AURORA_BACKEND_CSRF: TOKEN
      }),
      stdio: ['ignore', 'pipe', 'pipe']
    });
    children.push(child);
    child.stderr.on('data', (chunk) => { errors += String(chunk); });
    child.stdout.on('data', () => {});
    await waitForServer(base, child, () => errors, 'php example');
    return { base, close: () => stopChild(child) };
  });
} finally {
  for (const child of children) {
    if (child.exitCode === null) await stopChild(child);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(ok + '/' + total + ' backend adapter checks pass');
process.exit(ok === total ? 0 : 1);
