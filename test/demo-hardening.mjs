// Session authentication, per-session CSRF, owner isolation and login rate limits for the two
// demo PHP endpoints (filemanager/save.php and revisions/index.php). Starts two PHP built-in
// servers with AURORA_SAVE_REQUIRE_AUTH=1 and AURORA_REVISIONS_REQUIRE_AUTH=1 plus a fixture
// user map, logs in as two users, and proves they cannot touch each other's documents or
// revisions while each can still use their own.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 500) : ''));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

async function waitFor(fn, label) {
  for (let i = 0; i < 80; i++) {
    try { await fn(); return true; } catch (e) { await sleep(100); }
  }
  throw new Error('timed out waiting for ' + label);
}

function killed(child) {
  try { child.kill(); } catch (e) { /* already gone */ }
}

if (process.env.AURORA_SKIP_PHP === '1') {
  console.log('SKIP demo hardening checks: PHP is not available');
  process.exit(0);
}

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-demo-auth-'));
const sqlitePath = path.join(tempDir, 'site.sqlite');
const authConfig = path.join(tempDir, 'auth.php');
const revisionsConfig = path.join(tempDir, 'revisions.php');

// password_hash runs inside the fixture config, so no plain password is stored in a file.
fs.writeFileSync(authConfig, `<?php
return [
    'users' => [
        'alice' => ['id' => 'alice', 'name' => 'Alice', 'role' => 'editor', 'password' => password_hash('alice-pass', PASSWORD_DEFAULT)],
        'bob' => ['id' => 'bob', 'name' => 'Bob', 'role' => 'editor', 'password' => password_hash('bob-pass', PASSWORD_DEFAULT)],
        'email-user' => ['id' => 'alice@example.com', 'name' => 'Email Alice', 'role' => 'editor', 'password' => password_hash('email-pass', PASSWORD_DEFAULT)],
        'score-user' => ['id' => 'alice_example_com', 'name' => 'Score Alice', 'role' => 'editor', 'password' => password_hash('score-pass', PASSWORD_DEFAULT)],
    ],
    'loginRateLimit' => 3,
    'loginRateWindow' => 60,
];
`);

fs.writeFileSync(revisionsConfig, `<?php
$cfg = require ${JSON.stringify(path.join(ROOT, 'revisions', 'config.php'))};
return array_merge($cfg, [
    'dsn' => ${JSON.stringify('sqlite:' + sqlitePath)},
    'requireAuth' => true,
    'ownerColumns' => ['articles' => 'owner_id'],
    // Six arguments: the signed-in user must reach the callback, so a missing user fails.
    'authorize' => function (string $action, string $table, string $column, int $id, PDO $pdo, $user = null): bool {
        return is_array($user) && isset($user['id']) && in_array($action, ['list', 'get', 'save', 'remove'], true);
    },
]);
`);

const seed = spawnSync('php', ['-r',
  '$p = new PDO("sqlite:" . getenv("DB_PATH"));' +
  '$p->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);' +
  '$p->exec("CREATE TABLE IF NOT EXISTS articles (id INTEGER PRIMARY KEY, body TEXT, summary TEXT, owner_id TEXT)");' +
  '$p->exec("DELETE FROM articles");' +
  '$p->exec("INSERT INTO articles (id, body, summary, owner_id) VALUES (1, \'one\', \'sum\', \'alice\'), (2, \'two\', \'sum\', \'bob\'), (3, \'three\', \'sum\', \'carol\')");'
], { env: { ...process.env, DB_PATH: sqlitePath }, encoding: 'utf8' });
check('seed content tables with owners in the temporary SQLite database', seed.status === 0, seed.stderr || seed.stdout);

const port = await freePort();
const base = 'http://127.0.0.1:' + port;
const idPrefix = 'auth' + process.pid;
let server = null;

function cookiesOf(res) {
  const raw = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : [res.headers.get('set-cookie') || ''];
  return raw.filter(Boolean);
}

function sessionCookie(res) {
  let cookie = '';
  for (const line of cookiesOf(res)) {
    const m = /(?:^|,\s*)aurora_auth=([^;]+)/.exec(line);
    if (m && m[1] !== 'deleted' && !cookie) cookie = 'aurora_auth=' + m[1];
    if (m && m[1] !== 'deleted') cookie = 'aurora_auth=' + m[1];
  }
  return cookie;
}

async function login(pathname, username, password, extraHeaders) {
  const res = await fetch(base + pathname + '?action=login', {
    method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, extraHeaders || {}),
    body: JSON.stringify({ username, password })
  });
  const json = await res.json().catch(() => ({}));
  return { res, json, cookie: sessionCookie(res), setCookies: cookiesOf(res) };
}

async function session(pathname, cookie) {
  const res = await fetch(base + pathname + '?action=session', { headers: cookie ? { Cookie: cookie } : {} });
  return { res, json: await res.json(), cookie: sessionCookie(res) };
}

async function logout(pathname, cookie, csrf) {
  const headers = { Cookie: cookie || '' };
  if (csrf) headers['X-Aurora-CSRF'] = csrf;
  return fetch(base + pathname + '?action=logout', { method: 'POST', headers });
}

function saveForm(id, html, csrfField) {
  const form = new FormData();
  form.append('content', html);
  form.append('id', id);
  if (csrfField) form.append('_csrf', csrfField);
  return form;
}

function savePost(id, html, headers, csrfField) {
  return fetch(base + '/filemanager/save.php', {
    method: 'POST', headers: headers || {}, body: saveForm(id, html, csrfField)
  });
}

function saveRead(id, cookie) {
  return fetch(base + '/filemanager/save.php?id=' + encodeURIComponent(id), {
    headers: cookie ? { Cookie: cookie } : {}
  });
}

function revisionPost(fields, headers) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  return fetch(base + '/revisions/index.php', { method: 'POST', body: form, headers: headers || {} });
}

const ownerKey = (id) => crypto.createHash('sha256').update(id).digest('hex');
const aliceDir = ownerKey('alice');
const bobDir = ownerKey('bob');
const emailDir = ownerKey('alice@example.com');
const scoreDir = ownerKey('alice_example_com');
const aliceFile = path.join(ROOT, 'filemanager', 'saved', aliceDir, idPrefix + '-doc.html');
const bobFile = path.join(ROOT, 'filemanager', 'saved', bobDir, idPrefix + '-doc.html');

try {
  server = spawn('php', ['-S', '127.0.0.1:' + port], {
    cwd: ROOT, stdio: 'ignore', env: {
      ...process.env,
      AURORA_DEMO_ENABLED: '1',
      AURORA_SAVE_REQUIRE_AUTH: '1',
      AURORA_REVISIONS_REQUIRE_AUTH: '1',
      AURORA_AUTH_CONFIG: authConfig,
      AURORA_REVISIONS_CONFIG: revisionsConfig,
      AURORA_DB_DSN: 'sqlite:' + sqlitePath,
      AURORA_REVISIONS_CSRF: '',
      AURORA_SAVE_CSRF: ''
    }
  });
  await waitFor(() => fetch(base + '/filemanager/save.php'), 'auth PHP server');

  // ---------- session route and login ----------
  const before = await session('/filemanager/save.php');
  check('a signed-out session route reports authenticated false and gives no CSRF token',
    before.res.status === 200 && before.json.ok === true && before.json.authenticated === false
      && before.json.csrfToken === null, JSON.stringify(before.json));
  const setCookies = before.res.headers.getSetCookie ? before.res.headers.getSetCookie() : [before.res.headers.get('set-cookie') || ''];
  const cookieLine = setCookies.find((line) => /aurora_auth=/.test(line)) || '';
  check('the session cookie is HttpOnly, SameSite=Lax and Path=/',
    /HttpOnly/i.test(cookieLine) && /SameSite=Lax/i.test(cookieLine) && /Path=\//i.test(cookieLine), cookieLine);

  const unauthSave = await savePost(idPrefix + '-doc', '<p>no login</p>');
  check('a save without a session is refused with 401', unauthSave.status === 401, String(unauthSave.status));
  const unauthRead = await saveRead(idPrefix + '-doc');
  check('a read without a session is refused with 401', unauthRead.status === 401, String(unauthRead.status));

  const wrong = await login('/filemanager/save.php', 'alice', 'wrong-pass');
  check('a wrong password answers 401', wrong.res.status === 401 && wrong.json.ok === false, String(wrong.res.status));
  const wrongOrigin = await login('/filemanager/save.php', 'alice', 'alice-pass', { Origin: 'https://elsewhere.example' });
  check('a login from a foreign Origin is refused with 403', wrongOrigin.res.status === 403, String(wrongOrigin.res.status));

  // Rate limit for an unknown name so the fixture accounts stay usable.
  let limited = null;
  for (let i = 0; i < 4; i++) {
    limited = await login('/filemanager/save.php', 'rate-limit-probe', 'wrong');
  }
  check('repeated failed logins are rate limited with 429 and Retry-After',
    limited.res.status === 429 && Number(limited.res.headers.get('retry-after')) > 0,
    limited.res.status + ' retry-after=' + limited.res.headers.get('retry-after'));
  const otherHost = await login('/filemanager/save.php', 'rate-limit-probe', 'wrong', { Host: 'other.example' });
  check('a changed Host header does not bypass the login rate limit', otherHost.res.status === 429,
    String(otherHost.res.status));

  const aliceLogin = await login('/filemanager/save.php', 'alice', 'alice-pass');
  check('alice logs in and receives her user and a CSRF token',
    aliceLogin.res.status === 200 && aliceLogin.json.ok === true && aliceLogin.json.authenticated === true
      && aliceLogin.json.user && aliceLogin.json.user.id === 'alice'
      && typeof aliceLogin.json.csrfToken === 'string' && aliceLogin.json.csrfToken.length >= 32,
    JSON.stringify(aliceLogin.json));
  check('the login response rotates the session cookie with hardened flags',
    /aurora_auth=/.test(aliceLogin.cookie) && /HttpOnly/i.test(aliceLogin.setCookies.join(' '))
      && /SameSite=Lax/i.test(aliceLogin.setCookies.join(' ')) && /Secure/i.test(aliceLogin.setCookies.join(' ') || '') === false,
    aliceLogin.setCookies.join(' | '));
  const aliceCookie = aliceLogin.cookie;
  const aliceCsrf = aliceLogin.json.csrfToken;

  const aliceSession = await session('/filemanager/save.php', aliceCookie);
  check('the session route returns the same user and CSRF token for a signed-in session',
    aliceSession.json.authenticated === true && aliceSession.json.user.id === 'alice'
      && aliceSession.json.csrfToken === aliceCsrf, JSON.stringify(aliceSession.json));

  // ---------- save endpoint: CSRF, storage isolation ----------
  const saveNoCsrf = await savePost(idPrefix + '-doc', '<p>no csrf</p>', { Cookie: aliceCookie });
  check('a signed-in save without the CSRF token is refused with 403', saveNoCsrf.status === 403, String(saveNoCsrf.status));
  const saveBadCsrf = await savePost(idPrefix + '-doc', '<p>bad csrf</p>', { Cookie: aliceCookie, 'X-Aurora-CSRF': 'wrong' });
  check('a signed-in save with a wrong CSRF token is refused with 403', saveBadCsrf.status === 403, String(saveBadCsrf.status));

  const saveAlice = await savePost(idPrefix + '-doc', '<p>Alice <strong>document</strong></p>',
    { Cookie: aliceCookie, 'X-Aurora-CSRF': aliceCsrf });
  const saveAliceJson = await saveAlice.json();
  check('alice saves with the CSRF header', saveAlice.status === 200 && saveAliceJson.ok === true,
    saveAlice.status + ' ' + JSON.stringify(saveAliceJson));
  check('alice\'s document is stored under her own folder', fs.existsSync(aliceFile)
    && /Alice <strong>document<\/strong>/.test(fs.readFileSync(aliceFile, 'utf8')), aliceFile);
  const ownerMode = fs.statSync(path.dirname(aliceFile)).mode & 0o777;
  check('the per-owner folder is private (0700)', ownerMode === 0o700, ownerMode.toString(8));

  const saveAliceField = await savePost(idPrefix + '-doc', '<p>Alice field save</p>', { Cookie: aliceCookie }, aliceCsrf);
  check('alice saves with the _csrf form field', saveAliceField.status === 200, String(saveAliceField.status));

  const aliceRead = await saveRead(idPrefix + '-doc', aliceCookie);
  const aliceReadJson = await aliceRead.json();
  check('alice reads her own document', aliceRead.status === 200 && aliceReadJson.ok === true
    && /Alice field save/.test(aliceReadJson.html || ''), String(aliceRead.status));

  const bobLogin = await login('/filemanager/save.php', 'bob', 'bob-pass');
  const bobCookie = bobLogin.cookie;
  const bobCsrf = bobLogin.json.csrfToken;
  check('bob logs in with a different session and CSRF token',
    bobLogin.res.status === 200 && bobCookie !== aliceCookie && bobCsrf !== aliceCsrf, String(bobLogin.res.status));

  const bobReadAlice = await saveRead(idPrefix + '-doc', bobCookie);
  check('bob cannot read alice\'s document (404 in his own storage)', bobReadAlice.status === 404, String(bobReadAlice.status));
  const bobOverwrite = await savePost(idPrefix + '-doc', '<p>Bob overwrite attempt</p>',
    { Cookie: bobCookie, 'X-Aurora-CSRF': bobCsrf });
  check('bob\'s save of the same id goes to his own folder', bobOverwrite.status === 200, String(bobOverwrite.status));
  check('alice\'s document is untouched by bob\'s save',
    /Alice field save/.test(fs.readFileSync(aliceFile, 'utf8')) && fs.existsSync(bobFile)
      && /Bob overwrite attempt/.test(fs.readFileSync(bobFile, 'utf8')),
    fs.readFileSync(aliceFile, 'utf8').slice(0, 80));

  const emailLogin = await login('/filemanager/save.php', 'email-user', 'email-pass');
  const scoreLogin = await login('/filemanager/save.php', 'score-user', 'score-pass');
  check('two users whose ids sanitise alike can both log in',
    emailLogin.res.status === 200 && scoreLogin.res.status === 200,
    emailLogin.res.status + ' / ' + scoreLogin.res.status);
  const sharedId = idPrefix + '-shared';
  const emailSave = await savePost(sharedId, '<p>Email owner</p>',
    { Cookie: emailLogin.cookie, 'X-Aurora-CSRF': emailLogin.json.csrfToken });
  const scoreSave = await savePost(sharedId, '<p>Score owner</p>',
    { Cookie: scoreLogin.cookie, 'X-Aurora-CSRF': scoreLogin.json.csrfToken });
  const emailFile = path.join(ROOT, 'filemanager', 'saved', emailDir, sharedId + '.html');
  const scoreFile = path.join(ROOT, 'filemanager', 'saved', scoreDir, sharedId + '.html');
  check('user ids with punctuation get separate owner folders',
    emailSave.status === 200 && scoreSave.status === 200 && emailDir !== scoreDir
      && fs.existsSync(emailFile) && fs.existsSync(scoreFile)
      && /Email owner/.test(fs.readFileSync(emailFile, 'utf8'))
      && /Score owner/.test(fs.readFileSync(scoreFile, 'utf8')),
    emailSave.status + '/' + scoreSave.status + ' ' + emailDir + ' ' + scoreDir);

  // ---------- revisions endpoint: session, CSRF and ownership ----------
  const revNoLogin = await revisionPost({ id: '1', t: 'articles', c: 'body', a: 'list' });
  check('revisions refuse a request without a session with 401', revNoLogin.status === 401, String(revNoLogin.status));

  const revAliceLogin = await login('/revisions/index.php', 'alice', 'alice-pass');
  const revAliceCookie = revAliceLogin.cookie;
  const revAliceCsrf = revAliceLogin.json.csrfToken;
  check('the revisions endpoint shares the same login route',
    revAliceLogin.res.status === 200 && revAliceLogin.json.user.id === 'alice' && revAliceCsrf !== aliceCsrf,
    JSON.stringify(revAliceLogin.json));

  const revHeaders = { Cookie: revAliceCookie, 'X-Aurora-CSRF': revAliceCsrf };
  const ownList = await revisionPost({ id: '1', t: 'articles', c: 'body', a: 'list' }, { Cookie: revAliceCookie });
  check('alice lists revisions for content she owns', ownList.status === 200 && (await ownList.json()).ok === true,
    String(ownList.status));

  const otherList = await revisionPost({ id: '2', t: 'articles', c: 'body', a: 'list' }, { Cookie: revAliceCookie });
  check('alice cannot list bob\'s revisions (403)', otherList.status === 403, String(otherList.status));
  const thirdList = await revisionPost({ id: '3', t: 'articles', c: 'body', a: 'list' }, { Cookie: revAliceCookie });
  check('alice cannot list a third owner\'s revisions (403)', thirdList.status === 403, String(thirdList.status));

  const saveFields = { id: '1', t: 'articles', c: 'body', a: 'save', da: '<p>Rev <script>alert(1)</script></p>', label: 'Auth save' };
  const revNoCsrf = await revisionPost(saveFields, { Cookie: revAliceCookie });
  check('a signed-in revision save without the session CSRF token is refused with 403',
    revNoCsrf.status === 403, String(revNoCsrf.status));
  const revSave = await revisionPost(saveFields, revHeaders);
  const revSaveJson = await revSave.json();
  const revId = revSaveJson.id;
  const revStored = Number.isInteger(revId) && revId > 0
    ? await revisionPost({ id: '1', t: 'articles', c: 'body', a: 'get', da: String(revId) }, { Cookie: revAliceCookie }) : null;
  const revStoredJson = revStored ? await revStored.json() : {};
  check('alice saves a revision for her own content with the CSRF token',
    revSave.status === 200 && revSaveJson.ok === true && Number.isInteger(revId) && revId > 0
      && revStored.status === 200 && /<p>Rev /.test(revStoredJson.da || '') && !/<script/i.test(revStoredJson.da || ''),
    JSON.stringify(revSaveJson).slice(0, 200) + ' stored=' + JSON.stringify(revStoredJson).slice(0, 120));

  const revSaveForeign = await revisionPost({
    id: '2', t: 'articles', c: 'body', a: 'save', da: '<p>Foreign</p>'
  }, revHeaders);
  check('alice cannot save a revision for bob\'s content (403)', revSaveForeign.status === 403, String(revSaveForeign.status));

  const revGet = await revisionPost({ id: '1', t: 'articles', c: 'body', a: 'get', da: String(revId) }, { Cookie: revAliceCookie });
  const revGetJson = await revGet.json();
  check('alice reads her saved revision', revGet.status === 200 && revGetJson.ok === true
    && /Rev/.test(revGetJson.da || '') && !/<script/i.test(revGetJson.da || ''), String(revGet.status));

  const bobRevLogin = await login('/revisions/index.php', 'bob', 'bob-pass');
  const bobRevCookie = bobRevLogin.cookie;
  const bobRevCsrf = bobRevLogin.json.csrfToken;
  const bobOwnList = await revisionPost({ id: '2', t: 'articles', c: 'body', a: 'list' }, { Cookie: bobRevCookie });
  check('bob can list revisions for his own content', bobOwnList.status === 200, String(bobOwnList.status));
  const bobForeignGet = await revisionPost({ id: '1', t: 'articles', c: 'body', a: 'get', da: String(revId) },
    { Cookie: bobRevCookie });
  check('bob cannot read alice\'s revision (403)', bobForeignGet.status === 403, String(bobForeignGet.status));
  const bobForeignRemove = await revisionPost({ id: '1', t: 'articles', c: 'body', a: 'remove', da: String(revId) },
    { Cookie: bobRevCookie, 'X-Aurora-CSRF': bobRevCsrf });
  check('bob cannot remove alice\'s revision (403)', bobForeignRemove.status === 403, String(bobForeignRemove.status));

  const aliceRemoveNoCsrf = await revisionPost({ id: '1', t: 'articles', c: 'body', a: 'remove', da: String(revId) },
    { Cookie: revAliceCookie });
  check('a signed-in revision remove without the CSRF token is refused with 403',
    aliceRemoveNoCsrf.status === 403, String(aliceRemoveNoCsrf.status));
  const aliceRemove = await revisionPost({ id: '1', t: 'articles', c: 'body', a: 'remove', da: String(revId), _csrf: revAliceCsrf },
    { Cookie: revAliceCookie });
  const aliceRemoveJson = await aliceRemove.json();
  check('alice removes her own revision with the _csrf field',
    aliceRemove.status === 200 && aliceRemoveJson.ok === true, JSON.stringify(aliceRemoveJson));

  // ---------- logout ----------
  const logoutNoCsrf = await logout('/filemanager/save.php', aliceCookie);
  check('logout without the CSRF token is refused with 403', logoutNoCsrf.status === 403, String(logoutNoCsrf.status));
  const logoutOk = await logout('/filemanager/save.php', aliceCookie, aliceCsrf);
  check('logout with the CSRF token succeeds', logoutOk.status === 200 && (await logoutOk.json()).ok === true,
    String(logoutOk.status));
  const afterLogout = await session('/filemanager/save.php', aliceCookie);
  check('the session is signed out after logout', afterLogout.json.authenticated === false, JSON.stringify(afterLogout.json));
  const saveAfterLogout = await savePost(idPrefix + '-doc', '<p>after logout</p>',
    { Cookie: aliceCookie, 'X-Aurora-CSRF': aliceCsrf });
  check('a save after logout is refused with 401', saveAfterLogout.status === 401, String(saveAfterLogout.status));

  // ---------- auth-off demo mode still works ----------
  const offPort = await freePort();
  const off = spawn('php', ['-S', '127.0.0.1:' + offPort], {
    cwd: ROOT, stdio: 'ignore', env: {
      ...process.env, AURORA_DEMO_ENABLED: '1',
      AURORA_SAVE_REQUIRE_AUTH: '', AURORA_REVISIONS_REQUIRE_AUTH: '', AURORA_AUTH_REQUIRED: '',
      AURORA_AUTH_CONFIG: '', AURORA_AUTH_USERS: ''
    }
  });
  try {
    await waitFor(() => fetch('http://127.0.0.1:' + offPort + '/filemanager/save.php'), 'auth-off server');
    const offId = idPrefix + '-off';
    const form = new FormData();
    form.append('content', '<p>No auth</p>');
    form.append('id', offId);
    const offSave = await fetch('http://127.0.0.1:' + offPort + '/filemanager/save.php', { method: 'POST', body: form });
    check('auth-off demo mode still saves without a session when no auth flag is set', offSave.status === 200,
      String(offSave.status));
    const offFile = path.join(ROOT, 'filemanager', 'saved', offId + '.html');
    check('auth-off saves to the shared saved/ folder as before', fs.existsSync(offFile)
      && /No auth/.test(fs.readFileSync(offFile, 'utf8')), offFile);
    for (const suffix of ['.html', '.markup', '.markup.json']) {
      try { fs.unlinkSync(path.join(ROOT, 'filemanager', 'saved', offId + suffix)); } catch (e) { /* absent */ }
    }
    const offLock = path.join(ROOT, 'filemanager', 'saved', offId + '.lock');
    try { fs.unlinkSync(offLock); } catch (e) { /* absent */ }
  } catch (err) {
    check('auth-off demo mode still saves without a session when no auth flag is set', false, String(err.message || err));
  } finally {
    killed(off);
  }
} catch (err) {
  check('demo hardening servers run', false, err && err.stack ? err.stack : String(err));
} finally {
  if (server) killed(server);
  for (const dir of [aliceDir, bobDir, emailDir, scoreDir]) {
    const folder = path.join(ROOT, 'filemanager', 'saved', dir);
    try {
      for (const name of fs.readdirSync(folder)) {
        if (name.startsWith(idPrefix)) fs.unlinkSync(path.join(folder, name));
      }
    } catch (e) { /* absent */ }
    try { fs.rmdirSync(folder); } catch (e) { /* not empty or absent */ }
  }
  try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch (e) { /* best effort */ }
}

console.log(ok + '/' + total + ' demo hardening checks pass');
process.exit(ok === total ? 0 : 1);
