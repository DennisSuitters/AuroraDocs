// PHP integration checks for revisions/index.php: demo flags, same-origin and CSRF guards,
// authorize callback, SQLite file protection, and the save/list/get/remove flow.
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
  try { child.kill(); } catch (e) {}
}

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-revisions-php-'));
const sqlitePath = path.join(tempDir, 'site.sqlite');
const configFile = path.join(tempDir, 'config.php');
const insidePath = path.join(ROOT, 'revisions', '.test-inside-' + process.pid + '.sqlite');

fs.writeFileSync(configFile, `<?php
$cfg = require ${JSON.stringify(path.join(ROOT, 'revisions', 'config.php'))};
return array_merge($cfg, [
    'dsn' => ${JSON.stringify('sqlite:' + sqlitePath)},
    'csrfToken' => 'test-csrf',
    'authorize' => function (string $action, string $table, string $column, int $id, PDO $pdo): bool {
        if (!$pdo instanceof PDO) return false;
        $st = $pdo->prepare('SELECT COUNT(*) FROM articles WHERE id = :id');
        $st->execute([':id' => $id]);
        return $id !== 2 && (int)$st->fetchColumn() === 1;
    },
]);
`);

const seed = spawnSync('php', ['-r',
  '$p = new PDO("sqlite:" . getenv("DB_PATH"));' +
  '$p->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);' +
  '$p->exec("CREATE TABLE IF NOT EXISTS articles (id INTEGER PRIMARY KEY, body TEXT, summary TEXT)");' +
  '$p->exec("CREATE TABLE IF NOT EXISTS aurora_revisions (id INTEGER PRIMARY KEY AUTOINCREMENT, rid INTEGER NOT NULL, t VARCHAR(100) NOT NULL, c VARCHAR(100) NOT NULL, label VARCHAR(200) NOT NULL, da TEXT NOT NULL, created_at INTEGER NOT NULL)");' +
  '$p->exec("DELETE FROM articles");' +
  '$p->exec("INSERT INTO articles (id, body, summary) VALUES (1, \'one\', \'sum\'), (2, \'two\', \'sum\')");'
], { env: { ...process.env, DB_PATH: sqlitePath }, encoding: 'utf8' });
check('seed content tables in the temporary SQLite database', seed.status === 0,
  seed.stderr || seed.stdout);

function post(port, fields, headers) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  return fetch('http://127.0.0.1:' + port + '/revisions/index.php', {
    method: 'POST', body: form, headers: headers || {}
  });
}

// ---------- disabled without a demo flag ----------
const disabledPort = await freePort();
let disabled = null;
try {
  disabled = spawn('php', ['-S', '127.0.0.1:' + disabledPort], {
    cwd: ROOT, stdio: 'ignore', env: {
      ...process.env, AURORA_DEMO_ENABLED: '', AURORA_DEMO_REVISIONS: '',
      AURORA_REVISIONS_CONFIG: configFile, AURORA_DB_DSN: 'sqlite:' + sqlitePath
    }
  });
  await waitFor(() => fetch('http://127.0.0.1:' + disabledPort + '/revisions/index.php'), 'revisions disabled');
  const res = await post(disabledPort, { id: '1', t: 'articles', c: 'body', a: 'list' });
  const json = await res.json();
  check('revisions refuses to run without a demo flag', res.status === 403 && /disabled/i.test(json.error || ''),
    JSON.stringify({ status: res.status, json }));
} catch (err) {
  check('revisions refuses to run without a demo flag', false, String(err.message || err));
} finally {
  if (disabled) killed(disabled);
}

// ---------- enabled main server ----------
const port = await freePort();
let server = null;
const serverEnv = {
  ...process.env,
  AURORA_DEMO_ENABLED: '',
  AURORA_DEMO_REVISIONS: '1',
  AURORA_REVISIONS_CONFIG: configFile,
  AURORA_DB_DSN: 'sqlite:' + sqlitePath,
  AURORA_REVISIONS_CSRF: ''
};
try {
  server = spawn('php', ['-S', '127.0.0.1:' + port], { cwd: ROOT, stdio: 'ignore', env: serverEnv });
  await waitFor(() => fetch('http://127.0.0.1:' + port + '/revisions/index.php'), 'revisions enabled');

  const listRes = await post(port, { id: '1', t: 'articles', c: 'body', a: 'list' });
  const listJson = await listRes.json();
  check('revisions starts empty for an existing content row', listRes.status === 200 && listJson.ok === true
    && Array.isArray(listJson.revisions) && listJson.revisions.length === 0, JSON.stringify(listJson));

  const originRes = await post(port, { id: '1', t: 'articles', c: 'body', a: 'list' },
    { Origin: 'https://elsewhere.example' });
  const originJson = await originRes.json();
  check('revisions refuses a foreign Origin', originRes.status === 403 && /origin/i.test(originJson.error || ''),
    String(originRes.status));

  const sameOriginRes = await post(port, { id: '1', t: 'articles', c: 'body', a: 'list' },
    { Origin: 'http://127.0.0.1:' + port });
  check('revisions accepts a same-origin Origin', sameOriginRes.status === 200, String(sameOriginRes.status));

  const crossSiteRes = await post(port, { id: '1', t: 'articles', c: 'body', a: 'list' },
    { 'Sec-Fetch-Site': 'cross-site' });
  check('revisions refuses a cross-site Fetch Metadata request', crossSiteRes.status === 403, String(crossSiteRes.status));

  const blockedRes = await post(port, { id: '2', t: 'articles', c: 'body', a: 'list' });
  const blockedJson = await blockedRes.json();
  check('revisions calls the authorize callback and refuses when it returns false',
    blockedRes.status === 403 && /not allowed/i.test(blockedJson.error || ''), String(blockedRes.status));

  const saveFields = {
    id: '1', t: 'articles', c: 'body', a: 'save',
    da: '<p>Hello <strong>world</strong><script>alert(1)</script></p>',
    dd: '{"cms.title":"Test"}', label: 'Before review', author: 'Ada Lovelace'
  };
  const missingCsrf = await post(port, saveFields);
  check('revisions refuses a save without the configured CSRF token', missingCsrf.status === 403, String(missingCsrf.status));
  const wrongCsrf = await post(port, saveFields, { 'X-Aurora-CSRF': 'wrong' });
  check('revisions refuses a save with a wrong CSRF token', wrongCsrf.status === 403, String(wrongCsrf.status));

  const saveRes = await post(port, saveFields, { 'X-Aurora-CSRF': 'test-csrf' });
  const saveJson = await saveRes.json();
  check('revisions saves with the CSRF header and returns a sanitised revision list',
    saveRes.status === 200 && saveJson.ok === true && Number.isInteger(saveJson.id) && saveJson.id > 0
      && Array.isArray(saveJson.revisions) && saveJson.revisions.length === 1
      && saveJson.label === 'Before review' && saveJson.author === 'Ada Lovelace',
    JSON.stringify(saveJson));
  const revId = saveJson.id;

  const getRes = await post(port, { id: '1', t: 'articles', c: 'body', a: 'get', da: String(revId) });
  const getJson = await getRes.json();
  check('revisions returns the saved HTML and revision data', getRes.status === 200 && getJson.ok === true
    && /<strong>world<\/strong>/.test(getJson.da || '') && getJson.dd === '{"cms.title":"Test"}'
    && getJson.label === 'Before review' && getJson.author === 'Ada Lovelace',
    JSON.stringify(getJson).slice(0, 240));
  check('revisions stores sanitised HTML', !/<script|onerror|javascript:/i.test(getJson.da || ''), String(getJson.da));

  const listAfter = await post(port, { id: '1', t: 'articles', c: 'body', a: 'list' });
  const listAfterJson = await listAfter.json();
  check('revisions lists the saved revision with its label and author after migrating an older table',
    listAfter.status === 200 && listAfterJson.revisions.length === 1
      && listAfterJson.revisions[0].id === revId
      && listAfterJson.revisions[0].label === 'Before review'
      && listAfterJson.revisions[0].author === 'Ada Lovelace', JSON.stringify(listAfterJson));
  const badLabel = await post(port, { ...saveFields, label: 'bad\nlabel' }, { 'X-Aurora-CSRF': 'test-csrf' });
  check('revisions refuses a control character in a label', badLabel.status === 400, String(badLabel.status));

  const removeNoCsrf = await post(port, { id: '1', t: 'articles', c: 'body', a: 'remove', da: String(revId) });
  check('revisions refuses a remove without the configured CSRF token', removeNoCsrf.status === 403,
    String(removeNoCsrf.status));

  const removeRes = await post(port, {
    id: '1', t: 'articles', c: 'body', a: 'remove', da: String(revId), _csrf: 'test-csrf'
  });
  const removeJson = await removeRes.json();
  check('revisions removes with the CSRF form field', removeRes.status === 200 && removeJson.ok === true
    && removeJson.removed === true && removeJson.revisions.length === 0, JSON.stringify(removeJson));

  const dbMode = fs.statSync(sqlitePath).mode & 0o777;
  check('revisions sets the SQLite database file to 0600', dbMode === 0o600, dbMode.toString(8));
  check('the test SQLite database sits outside the project root',
    !sqlitePath.startsWith(ROOT + path.sep), sqlitePath);
} catch (err) {
  check('revisions PHP endpoint runs', false, err && err.stack ? err.stack : String(err));
} finally {
  if (server) killed(server);
}

// ---------- SQLite file inside the project root is refused ----------
const insideConfig = path.join(tempDir, 'inside-config.php');
fs.writeFileSync(insideConfig, `<?php
$cfg = require ${JSON.stringify(path.join(ROOT, 'revisions', 'config.php'))};
return array_merge($cfg, ['dsn' => ${JSON.stringify('sqlite:' + insidePath)}]);
`);
const insidePort = await freePort();
let insideServer = null;
try {
  insideServer = spawn('php', ['-S', '127.0.0.1:' + insidePort], {
    cwd: ROOT, stdio: 'ignore', env: {
      ...process.env, AURORA_DEMO_ENABLED: '', AURORA_DEMO_REVISIONS: '1',
      AURORA_REVISIONS_CONFIG: insideConfig, AURORA_DB_DSN: 'sqlite:' + sqlitePath
    }
  });
  await waitFor(() => fetch('http://127.0.0.1:' + insidePort + '/revisions/index.php'), 'revisions inside-db');
  const res = await post(insidePort, { id: '1', t: 'articles', c: 'body', a: 'list' });
  const json = await res.json();
  check('revisions refuses a SQLite database inside the project web root',
    res.status === 500 && /outside/i.test(json.error || ''), JSON.stringify({ status: res.status, json }));
  check('the refused database file was not created', !fs.existsSync(insidePath), insidePath);
} catch (err) {
  check('revisions refuses a SQLite database inside the project web root', false, String(err.message || err));
} finally {
  if (insideServer) killed(insideServer);
  try { fs.unlinkSync(insidePath); } catch (e) {}
  try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch (e) {}
}

console.log(ok + '/' + total + ' revisions PHP checks pass');
process.exit(ok === total ? 0 : 1);
