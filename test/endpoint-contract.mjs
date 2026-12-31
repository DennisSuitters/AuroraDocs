// Contract runner checks: reference save endpoints (Node and PHP), PHP revisions, the forms
// endpoint, CLI help/JSON, and a deliberately broken fixture that must be reported as failing.
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  runEndpointContract,
  runSaveContract,
  runRevisionsContract,
  runFormsContract,
  parseAuthHeaders,
  normaliseEtag,
  checksumOf,
  formatReport
} from '../scripts/endpoint-contract.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || !detail ? '' : '  ' + String(detail).slice(0, 400)));
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const children = new Set();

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

function startChild(command, args, env) {
  const child = spawn(command, args, {
    cwd: ROOT,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.__stderr = '';
  child.stderr.on('data', (chunk) => { child.__stderr += chunk.toString(); });
  child.stdout.on('data', () => {});
  children.add(child);
  child.once('exit', () => children.delete(child));
  return child;
}

async function stopChild(child) {
  if (!child || child.exitCode !== null) return;
  children.delete(child);
  try { child.kill('SIGTERM'); } catch (err) { /* already gone */ }
  const done = await Promise.race([
    new Promise((resolve) => child.once('exit', () => resolve(true))),
    sleep(1500).then(() => false)
  ]);
  if (!done) {
    try { child.kill('SIGKILL'); } catch (err) { /* already gone */ }
  }
}

async function waitReady(url, child, label) {
  for (let i = 0; i < 100; i++) {
    if (child && child.exitCode !== null) {
      throw new Error((label || 'server') + ' exited early: ' + (child.__stderr || '').trim().slice(0, 300));
    }
    try {
      await fetch(url);
      return;
    } catch (err) {
      await sleep(80);
    }
  }
  throw new Error((label || 'server') + ' did not answer on ' + url);
}

function summaryLine(report) {
  const s = report.summary || {};
  return s.pass + ' passed, ' + s.fail + ' failed, ' + s.skip + ' skipped';
}

function failedNames(report) {
  return (report.checks || []).filter((item) => item.status === 'fail').map((item) => item.name);
}

function cleanPhpSaved(prefix) {
  const dir = path.join(ROOT, 'filemanager', 'saved');
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    if (name.startsWith(prefix)) {
      try { fs.unlinkSync(path.join(dir, name)); } catch (err) { /* already gone */ }
    }
  }
}

// ---------- pure helpers ----------
const auth = parseAuthHeaders(['X-Contract-Token: secret', 'Cookie: a=b; c=d', 'bare-token']);
check('auth parser keeps header names and values',
  auth['X-Contract-Token'] === 'secret' && auth.Cookie === 'a=b; c=d', JSON.stringify(auth));
check('auth parser turns a bare value into a Bearer header',
  auth.Authorization === 'Bearer bare-token', auth.Authorization);
check('ETag normalisation strips weak and quote markers',
  normaliseEtag('W/"sha256:abc"') === 'sha256:abc' && normaliseEtag('"x"') === 'x');
check('checksum helper returns a sha256 digest', checksumOf('abc').startsWith('sha256:')
  && checksumOf('abc').length === 71, checksumOf('abc'));

// ---------- CLI help and argument errors ----------
const help = spawnSync(process.execPath, [path.join(ROOT, 'scripts/endpoint-contract.mjs'), '--help'], {
  cwd: ROOT, encoding: 'utf8'
});
check('CLI --help prints usage and exits 0',
  help.status === 0 && /Usage: node scripts\/endpoint-contract\.mjs/.test(help.stdout),
  'status=' + help.status + ' out=' + help.stdout.slice(0, 120));
const noArgs = spawnSync(process.execPath, [path.join(ROOT, 'scripts/endpoint-contract.mjs')], {
  cwd: ROOT, encoding: 'utf8'
});
check('CLI without endpoint URLs exits 2', noArgs.status === 2 && /at least one/i.test(noArgs.stderr),
  'status=' + noArgs.status + ' err=' + noArgs.stderr.slice(0, 160));

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-endpoint-contract-'));
const phpAvailable = spawnSync('php', ['-v'], { encoding: 'utf8' }).status === 0;
const prefix = 'ctr' + process.pid.toString(36) + Date.now().toString(36);
const nodeSaveDir = path.join(tempRoot, 'node-save');
const savePhpDir = path.join(tempRoot, 'save-php');
fs.mkdirSync(nodeSaveDir, { recursive: true });
fs.mkdirSync(savePhpDir, { recursive: true });

try {
  // ---------- Node reference save endpoint (full contract) + CLI JSON ----------
  const nodePort = await freePort();
  const nodeOrigin = 'http://127.0.0.1:' + nodePort;
  const nodeTokens = { csrf: 'node-contract-csrf' };
  const nodeServer = startChild(process.execPath, [path.join(ROOT, 'examples/save-endpoint/server.mjs')], {
    PORT: String(nodePort), HOST: '127.0.0.1', AURORA_DEMO_ENABLED: '',
    AURORA_DEMO_SAVE_NODE: '1', AURORA_SAVE_DIR: nodeSaveDir,
    AURORA_SAVE_CSRF: nodeTokens.csrf, ALLOWED_ORIGIN: nodeOrigin
  });
  try {
    await waitReady(nodeOrigin + '/save', nodeServer, 'node save endpoint');
    const nodeReport = await runSaveContract({
      saveUrl: nodeOrigin + '/save',
      id: prefix + 'node',
      origin: nodeOrigin,
      csrf: nodeTokens.csrf,
      saveProfile: 'full',
      timeout: 10000
    });
    check('Node save endpoint passes the full contract', nodeReport.ok,
      failedNames(nodeReport).join('; ') + ' | ' + summaryLine(nodeReport));
    check('Node save contract ran create, read, preconditions, markup, origin, CSRF and cap checks',
      nodeReport.summary.pass >= 15 && nodeReport.summary.skip === 1
        && nodeReport.checks.some((c) => c.name === 'stale If-Match answers 412 with the current checksum' && c.status === 'pass')
        && nodeReport.checks.some((c) => c.name === 'an oversized save is refused with 400 or 413' && c.status === 'pass'),
      summaryLine(nodeReport));
    check('formatReport prints section headings and totals',
      /^\[save\]/m.test(formatReport(nodeReport)) && /passed, \d+ failed, \d+ skipped/.test(formatReport(nodeReport)));

    const cliRun = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts/endpoint-contract.mjs'),
      '--save-url', nodeOrigin + '/save', '--origin', nodeOrigin,
      '--csrf', nodeTokens.csrf, '--id', prefix + 'cli', '--json'
    ], { cwd: ROOT, encoding: 'utf8', timeout: 30000 });
    let cliJson = null;
    try { cliJson = JSON.parse(cliRun.stdout); } catch (err) { /* checked below */ }
    check('CLI --json runs the contract and prints a machine-readable report',
      cliRun.status === 0 && cliJson && cliJson.ok === true && cliJson.summary.pass >= 15,
      'status=' + cliRun.status + ' out=' + cliRun.stdout.slice(0, 200) + ' err=' + cliRun.stderr.slice(0, 200));
  } finally {
    await stopChild(nodeServer);
  }

  // ---------- PHP filemanager/save.php (full contract) ----------
  if (!phpAvailable) {
    console.log('SKIP  PHP save endpoint contract checks  php CLI is not installed');
  } else {
    const phpPort = await freePort();
    const phpOrigin = 'http://127.0.0.1:' + phpPort;
    const phpCsrf = 'php-contract-csrf';
    const phpBaseId = prefix + 'php';
    const phpServer = startChild('php', ['-S', '127.0.0.1:' + phpPort], {
      AURORA_DEMO_ENABLED: '1', AURORA_DEMO_SAVE: '',
      AURORA_SAVE_CSRF: phpCsrf, ALLOWED_ORIGIN: phpOrigin
    });
    try {
      await waitReady(phpOrigin + '/filemanager/save.php', phpServer, 'PHP save endpoint');
      const phpReport = await runSaveContract({
        saveUrl: phpOrigin + '/filemanager/save.php',
        id: phpBaseId,
        origin: phpOrigin,
        csrf: phpCsrf,
        saveProfile: 'full',
        timeout: 10000
      });
      check('PHP save endpoint passes the full contract', phpReport.ok,
        failedNames(phpReport).join('; ') + ' | ' + summaryLine(phpReport));
    } finally {
      await stopChild(phpServer);
      cleanPhpSaved(phpBaseId);
    }

    // ---------- examples/save-php basic profile with separate load URL ----------
    const basicPort = await freePort();
    const basicOrigin = 'http://127.0.0.1:' + basicPort;
    const basicCsrf = 'save-php-contract-csrf';
    const basicServer = startChild('php', ['-S', '127.0.0.1:' + basicPort], {
      AURORA_DEMO_ENABLED: '', AURORA_DEMO_SAVE_PHP: '1',
      AURORA_SAVE_PHP_DIR: savePhpDir,
      AURORA_SAVE_CSRF: basicCsrf, ALLOWED_ORIGIN: basicOrigin
    });
    try {
      await waitReady(basicOrigin + '/examples/save-php/load.php?id=missing', basicServer, 'save-php endpoint');
      const basicReport = await runSaveContract({
        saveUrl: basicOrigin + '/examples/save-php/save.php',
        saveReadUrl: basicOrigin + '/examples/save-php/load.php',
        id: prefix + 'basic',
        origin: basicOrigin,
        csrf: basicCsrf,
        saveProfile: 'basic',
        timeout: 10000
      });
      check('PHP save-php example passes the basic contract with a separate read URL', basicReport.ok,
        failedNames(basicReport).join('; ') + ' | ' + summaryLine(basicReport));
      check('basic profile skips full-only ETag and markup checks',
        basicReport.checks.some((c) => c.status === 'skip' && /preconditions/.test(c.name))
          && basicReport.checks.some((c) => c.status === 'pass' && /oversized save/.test(c.name)),
        summaryLine(basicReport));
    } finally {
      await stopChild(basicServer);
    }

    // ---------- PHP revisions endpoint ----------
    const revDb = path.join(tempRoot, 'revisions.sqlite');
    const revConfig = path.join(tempRoot, 'revisions-config.php');
    fs.writeFileSync(revConfig, `<?php
$cfg = require ${JSON.stringify(path.join(ROOT, 'revisions/config.php'))};
return array_merge($cfg, [
    'dsn' => ${JSON.stringify('sqlite:' + revDb)},
    'csrfToken' => 'rev-contract-csrf',
    'token' => 'rev-contract-token',
]);
`);
    const seed = spawnSync('php', ['-r',
      '$p = new PDO("sqlite:" . getenv("DB_PATH"));' +
      '$p->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);' +
      '$p->exec("CREATE TABLE IF NOT EXISTS articles (id INTEGER PRIMARY KEY, body TEXT, summary TEXT)");' +
      '$p->exec("DELETE FROM articles");' +
      '$p->exec("INSERT INTO articles (id, body, summary) VALUES (1, \'body\', \'summary\')");'
    ], { env: { ...process.env, DB_PATH: revDb }, encoding: 'utf8' });
    check('seed the revisions test database', seed.status === 0, seed.stderr || seed.stdout);
    const revPort = await freePort();
    const revOrigin = 'http://127.0.0.1:' + revPort;
    const revServer = startChild('php', ['-S', '127.0.0.1:' + revPort], {
      AURORA_DEMO_ENABLED: '', AURORA_DEMO_REVISIONS: '1',
      AURORA_REVISIONS_CONFIG: revConfig, AURORA_DB_DSN: 'sqlite:' + revDb
    });
    try {
      await waitReady(revOrigin + '/revisions/index.php', revServer, 'PHP revisions endpoint');
      const revReport = await runRevisionsContract({
        revisionsUrl: revOrigin + '/revisions/index.php',
        origin: revOrigin,
        csrf: 'rev-contract-csrf',
        auth: ['X-Revisions-Token: rev-contract-token'],
        revisionsContentId: '1',
        revisionsTable: 'articles',
        revisionsColumn: 'body',
        revisionsLabel: 'Contract revision',
        revisionsAuthor: 'Contract author',
        timeout: 10000
      });
      check('PHP revisions endpoint passes the contract', revReport.ok,
        failedNames(revReport).join('; ') + ' | ' + summaryLine(revReport));
      check('revisions contract checks sanitising, auth, CSRF, list, get and remove',
        revReport.checks.some((c) => c.name === 'get returns sanitised HTML' && c.status === 'pass')
          && revReport.checks.some((c) => c.name === 'remove deletes the revision using the CSRF form field' && c.status === 'pass')
          && revReport.checks.some((c) => c.name === 'save without the CSRF token answers 403' && c.status === 'pass'),
        summaryLine(revReport));
    } finally {
      await stopChild(revServer);
    }
  }

  // ---------- Node forms endpoint ----------
  const formsPort = await freePort();
  const formsOrigin = 'http://127.0.0.1:' + formsPort;
  const formsCsrf = 'forms-contract-csrf';
  const formsServer = startChild(process.execPath, [path.join(ROOT, 'examples/forms-endpoint/server.mjs')], {
    PORT: String(formsPort), HOST: '127.0.0.1', ALLOWED_ORIGIN: formsOrigin,
    AURORA_FORMS_ENABLED: '1', AURORA_FORMS_CSRF: formsCsrf,
    REQUIRED_FIELDS: 'name,email', RATE_LIMIT: '20'
  });
  try {
    await waitReady(formsOrigin + '/', formsServer, 'forms endpoint');
    const formsReport = await runFormsContract({
      formsUrl: formsOrigin + '/',
      origin: formsOrigin,
      csrf: formsCsrf,
      formsInvalid: 'name=A&email=ada%40example.com',
      formsHoneypot: true,
      formsIdempotency: true,
      formsRateLimit: true,
      formsRateLimitAttempts: 40,
      formsOversizeBytes: 128 * 1024,
      timeout: 10000
    });
    check('forms endpoint passes the contract', formsReport.ok,
      failedNames(formsReport).join('; ') + ' | ' + summaryLine(formsReport));
    check('forms contract checks CSRF, origin, schema, honeypot, idempotency, size cap and rate limit',
      formsReport.checks.some((c) => c.name === 'the _csrf form field is accepted' && c.status === 'pass')
        && formsReport.checks.some((c) => c.name === 'a filled honeypot is accepted silently' && c.status === 'pass')
        && formsReport.checks.some((c) => c.name === 'a repeated idempotency key is acknowledged as duplicate' && c.status === 'pass')
        && formsReport.checks.some((c) => c.name === 'the per-IP rate limit answers 429' && c.status === 'pass'),
      summaryLine(formsReport));
  } finally {
    await stopChild(formsServer);
  }

  // ---------- deliberately broken fixture ----------
  const badPort = await freePort();
  const badOrigin = 'http://127.0.0.1:' + badPort;
  const badServer = http.createServer((req, res) => {
    const url = new URL(req.url || '/', badOrigin);
    const send = (status, body, headers) => {
      res.writeHead(status, Object.assign({ 'Content-Type': 'application/json' }, headers || {}));
      res.end(JSON.stringify(body));
    };
    if (url.pathname === '/save') {
      if (req.method === 'GET' && url.searchParams.get('id')) {
        return send(200, {
          ok: true, id: url.searchParams.get('id'), markup: 'bogus', markupVersion: 9,
          html: '<p>Contract <strong>test</strong></p><script>alert(1)</script>',
          checksum: 'sha256:not-the-html', checksumValid: false,
          policyVersion: '', policyHash: 'not-a-hash'
        }, { ETag: '"different"' });
      }
      return send(200, { ok: true, id: 'fixture' });
    }
    if (url.pathname === '/revisions') {
      return send(200, { ok: true, revisions: [] });
    }
    if (url.pathname === '/forms') {
      return send(200, { ok: true });
    }
    return send(404, { ok: false });
  });
  await new Promise((resolve) => badServer.listen(badPort, '127.0.0.1', resolve));
  try {
    const badReport = await runEndpointContract({
      saveUrl: badOrigin + '/save',
      revisionsUrl: badOrigin + '/revisions',
      formsUrl: badOrigin + '/forms',
      origin: badOrigin,
      csrf: 'token',
      id: prefix + 'bad',
      formsInvalid: 'name=A&email=ada%40example.com',
      formsHoneypot: true,
      formsIdempotency: true,
      formsRateLimit: true,
      formsRateLimitAttempts: 2,
      oversizeBytes: 4096,
      formsOversizeBytes: 1024,
      timeout: 5000
    });
    const fails = failedNames(badReport);
    check('a broken fixture fails the contract runner', badReport.ok === false && badReport.summary.fail >= 10,
      'fails=' + badReport.summary.fail + ' ' + fails.slice(0, 12).join('; '));
    for (const expected of [
      'server sanitises the saved HTML',
      'read returns a checksum matching the saved HTML',
      'read returns an ETag matching the checksum',
      'stale If-Match answers 412 with the current checksum',
      'unknown markup profile answers 400',
      'a foreign Origin is refused with 403',
      'a save without the CSRF token answers 403',
      'an oversized save is refused with 400 or 413',
      'invalid schema fields are refused with 400',
      'a repeated idempotency key is acknowledged as duplicate',
      'the per-IP rate limit answers 429'
    ]) {
      check('broken fixture is caught: ' + expected, fails.includes(expected), fails.join('; '));
    }
    check('broken fixture is not reported as passing any full section',
      badReport.sections.every((section) => section.report.ok === false),
      badReport.sections.map((section) => section.name + '=' + section.report.ok).join(', '));
  } finally {
    await new Promise((resolve) => badServer.close(resolve));
  }
} finally {
  for (const child of [...children]) await stopChild(child);
  try { fs.rmSync(tempRoot, { recursive: true, force: true }); } catch (err) { /* ignore */ }
  if (phpAvailable) cleanPhpSaved(prefix);
}

console.log(ok + '/' + total + ' endpoint contract checks pass');
process.exit(ok === total ? 0 : 1);
