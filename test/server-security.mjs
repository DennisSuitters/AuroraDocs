// One security conformance test for every local server the project ships.
//
// The static servers (scripts/serve.mjs, scripts/serve.php, the CMS --site mode) must send the
// shared security headers, keep dot files, node_modules, traversal paths and symlink escapes out
// of the tree, and answer static requests with GET/HEAD only. The demo endpoints (save endpoints,
// revisions, forms and the collaboration relay) must send the same non-document headers and keep
// their demo, loopback, origin and method guards.
//
// Servers run on 127.0.0.1 in child processes or through the CMS startServer export. Temporary
// folders live in os.tmpdir() and are removed at the end. PHP checks are required in CI and skip
// locally only when the php CLI is not installed.
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startServer as startCms } from '../examples/cms/server.mjs';
import { SECURITY_HEADERS, SITE_CSP, JSON_CSP } from '../scripts/security-headers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0, skipped = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name
    + (pass || detail === undefined ? '' : '  ' + String(detail).slice(0, 400)));
};
const skip = (name, why) => {
  skipped++;
  console.log('SKIP ' + name + (why ? '  ' + why : ''));
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const REFERRER = SECURITY_HEADERS['Referrer-Policy'];
const PERMISSIONS = SECURITY_HEADERS['Permissions-Policy'];
const children = new Set();

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const port = s.address().port;
      s.close(() => resolve(port));
    });
  });
}

function startChild(label, command, args, env) {
  const child = spawn(command, args, {
    cwd: ROOT,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.__label = label;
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
    sleep(2000).then(() => false)
  ]);
  if (!done) {
    try { child.kill('SIGKILL'); } catch (err) { /* already gone */ }
  }
}

async function waitReady(port, label, child) {
  for (let i = 0; i < 100; i++) {
    if (child && child.exitCode !== null) {
      throw new Error(label + ' exited before listening: ' + (child.__stderr || '').trim());
    }
    try {
      const res = await fetch('http://127.0.0.1:' + port + '/');
      await res.arrayBuffer();
      return;
    } catch (err) {
      await sleep(80);
    }
  }
  throw new Error(label + ' did not listen on port ' + port + (child && child.__stderr ? ': ' + child.__stderr.trim() : ''));
}

/** A raw HTTP request, so the request path reaches the server exactly as written. */
function rawRequest(port, rawPath, opts = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1', port, path: rawPath, method: opts.method || 'GET',
      headers: opts.headers || {}
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8')
      }));
    });
    req.on('error', reject);
    req.end(opts.body);
  });
}

function headerOf(headers, name) {
  const key = name.toLowerCase();
  if (headers && typeof headers.get === 'function') return headers.get(key);
  const value = headers ? headers[key] : undefined;
  return Array.isArray(value) ? value.join(', ') : (value === undefined ? null : value);
}

function checkHeaders(label, headers, kind) {
  check(label + ' sends Referrer-Policy', headerOf(headers, 'referrer-policy') === REFERRER,
    headerOf(headers, 'referrer-policy'));
  check(label + ' sends Permissions-Policy', headerOf(headers, 'permissions-policy') === PERMISSIONS,
    headerOf(headers, 'permissions-policy'));
  check(label + ' sends X-Content-Type-Options: nosniff',
    headerOf(headers, 'x-content-type-options') === 'nosniff',
    headerOf(headers, 'x-content-type-options'));
  const expected = kind === 'site' ? SITE_CSP : kind === 'sandbox' ? 'sandbox' : JSON_CSP;
  check(label + ' sends the ' + kind + ' Content-Security-Policy',
    headerOf(headers, 'content-security-policy') === expected,
    headerOf(headers, 'content-security-policy'));
}

function cleanEnv() {
  const env = { ...process.env };
  for (const key of ['AURORA_DEMO_ENABLED', 'AURORA_DEMO_SAVE', 'AURORA_DEMO_SAVE_NODE',
    'AURORA_DEMO_SAVE_PHP', 'AURORA_DEMO_REVISIONS', 'AURORA_DEMO_COLLAB',
    'AURORA_FORMS_ENABLED', 'AURORA_DEMO_ALLOW_REMOTE', 'AURORA_SAVE_CSRF',
    'AURORA_FORMS_CSRF', 'AURORA_REVISIONS_CSRF', 'ALLOWED_ORIGIN']) {
    delete env[key];
  }
  return env;
}

async function refusalCheck(label, script, extra) {
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(ROOT, script)], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...cleanEnv(), PORT: String(port), HOST: '0.0.0.0', ...extra }
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
  const code = await Promise.race([
    new Promise((resolve) => {
      if (child.exitCode !== null) resolve(child.exitCode);
      else child.once('exit', (value) => resolve(value));
    }),
    sleep(5000).then(() => 'timeout')
  ]);
  if (code === 'timeout') {
    try { child.kill('SIGKILL'); } catch (err) { /* already gone */ }
  }
  check(label + ' refuses a non-loopback HOST without AURORA_DEMO_ALLOW_REMOTE=1',
    code === 1 && /non-loopback/i.test(stderr), 'code=' + code + ' stderr=' + stderr.slice(0, 160));
}

const phpVersion = spawnSync('php', ['-v'], { encoding: 'utf8' });
const phpAvailable = phpVersion.status === 0;
const phpMissing = !phpAvailable;
if (phpMissing) {
  if (process.env.CI) {
    check('php CLI is available for the PHP server checks', false, (phpVersion.stderr || phpVersion.error || '').toString().slice(0, 200));
  } else {
    skip('PHP server conformance checks', 'php CLI is not installed');
  }
}

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-server-security-'));
const outside = path.join(base, 'outside');
const secretFile = path.join(outside, 'secret.txt');
const secretText = 'AURORA_SERVER_SECURITY_SECRET_' + process.pid;
const toastsDir = path.join(base, 'toasts');
const cmsRoot = path.join(base, 'cms');
const cmsSite = path.join(base, 'site');
const saveNodeDir = path.join(base, 'save-node');
const savePhpDir = path.join(base, 'save-php');
const revisionsDb = path.join(base, 'revisions.sqlite');
let cmsStarted = null;

try {
  fs.mkdirSync(outside, { recursive: true });
  fs.writeFileSync(secretFile, secretText);
  fs.mkdirSync(toastsDir, { recursive: true });
  fs.writeFileSync(path.join(toastsDir, 'auroratoasts.js'), 'window.AuroraToasts = window.AuroraToasts || {};\n');
  fs.symlinkSync(secretFile, path.join(toastsDir, 'leak.txt'));
  fs.symlinkSync(outside, path.join(toastsDir, 'leakdir'), 'dir');

  fs.mkdirSync(cmsRoot, { recursive: true });
  fs.mkdirSync(path.join(cmsSite, 'node_modules'), { recursive: true });
  fs.writeFileSync(path.join(cmsSite, 'index.html'),
    '<!doctype html><html><body><p>site</p></body></html>');
  fs.writeFileSync(path.join(cmsSite, 'icon.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  fs.writeFileSync(path.join(cmsSite, '.env'), 'SECRET=1\n');
  fs.writeFileSync(path.join(cmsSite, 'node_modules', 'secret.txt'), secretText);
  fs.symlinkSync(secretFile, path.join(cmsSite, 'leak.txt'));
  fs.symlinkSync(outside, path.join(cmsSite, 'leakdir'), 'dir');
  fs.mkdirSync(saveNodeDir, { recursive: true });
  fs.mkdirSync(savePhpDir, { recursive: true });

  // The traversal attempts that must never return the outside secret.
  const relativeSecretFromRoot = '/' + path.relative(ROOT, secretFile).split(path.sep).join('/');
  const traversalPaths = [
    '/%2e%2e/outside/secret.txt',
    '/%2e%2e%2fpackage.json',
    '/..%2fpackage.json',
    '/..%5cpackage.json',
    relativeSecretFromRoot,
    '/index.html%00.png'
  ];

  // ---------- scripts/serve.mjs ----------
  {
    const port = await freePort();
    const child = startChild('serve.mjs', process.execPath,
      [path.join(ROOT, 'scripts/serve.mjs'), '--port', String(port), '--host', '127.0.0.1'],
      { ...cleanEnv(), AURORA_TOASTS: toastsDir });
    try {
      await waitReady(port, 'serve.mjs', child);
      const html = await rawRequest(port, '/index.html');
      check('serve.mjs serves a project HTML page', html.status === 200 && /AuroraDocs/i.test(html.body),
        String(html.status));
      checkHeaders('serve.mjs HTML', html.headers, 'site');
      const svg = await rawRequest(port, '/favicon.svg');
      check('serve.mjs serves a project SVG', svg.status === 200 && /<svg/i.test(svg.body), String(svg.status));
      checkHeaders('serve.mjs SVG', svg.headers, 'sandbox');

      const dot = await rawRequest(port, '/.git/config');
      check('serve.mjs blocks dot files', dot.status === 404 && !dot.body.includes('[core]'), String(dot.status));
      const github = await rawRequest(port, '/.github/workflows/tests.yml');
      check('serve.mjs blocks nested dot folders', github.status === 404, String(github.status));
      const modules = await rawRequest(port, '/node_modules/axe-core/package.json');
      check('serve.mjs blocks node_modules', modules.status === 404, String(modules.status));
      for (const rawPath of traversalPaths) {
        const res = await rawRequest(port, rawPath);
        check('serve.mjs blocks traversal ' + rawPath,
          res.status !== 200 && !res.body.includes(secretText), res.status);
      }
      const toast = await rawRequest(port, '/AuroraToasts/auroratoasts.js');
      check('serve.mjs serves the mounted Toast script', toast.status === 200 && /AuroraToasts/.test(toast.body),
        String(toast.status));
      const leak = await rawRequest(port, '/AuroraToasts/leak.txt');
      check('serve.mjs refuses a symlink escaping the toast mount',
        leak.status !== 200 && !leak.body.includes(secretText), leak.status);
      const leakDir = await rawRequest(port, '/AuroraToasts/leakdir/secret.txt');
      check('serve.mjs refuses a directory symlink escaping the toast mount',
        leakDir.status !== 200 && !leakDir.body.includes(secretText), leakDir.status);
      const post = await rawRequest(port, '/index.html', { method: 'POST', body: 'x' });
      check('serve.mjs rejects non-GET/HEAD static requests',
        post.status === 405 && /GET, HEAD/.test(headerOf(post.headers, 'allow') || ''), String(post.status));
      checkHeaders('serve.mjs 405', post.headers, 'site');
      const head = await rawRequest(port, '/index.html', { method: 'HEAD' });
      check('serve.mjs allows HEAD on static files', head.status === 200 && head.body === '', String(head.status));
    } catch (err) {
      check('serve.mjs conformance run', false, err.message || err);
    } finally {
      await stopChild(child);
    }
  }

  // ---------- scripts/serve.php ----------
  if (!phpMissing) {
    const port = await freePort();
    const child = startChild('serve.php', 'php',
      ['-S', '127.0.0.1:' + port, path.join(ROOT, 'scripts/serve.php')],
      { ...cleanEnv(), AURORA_TOASTS: toastsDir });
    try {
      await waitReady(port, 'serve.php', child);
      const html = await rawRequest(port, '/index.html');
      check('serve.php serves a project HTML page', html.status === 200 && /AuroraDocs/i.test(html.body),
        String(html.status));
      checkHeaders('serve.php HTML', html.headers, 'site');
      const svg = await rawRequest(port, '/favicon.svg');
      check('serve.php serves a project SVG', svg.status === 200 && /<svg/i.test(svg.body), String(svg.status));
      checkHeaders('serve.php SVG', svg.headers, 'sandbox');

      const dot = await rawRequest(port, '/.git/config');
      check('serve.php blocks dot files', dot.status === 404 && !dot.body.includes('[core]'), String(dot.status));
      const modules = await rawRequest(port, '/node_modules/axe-core/package.json');
      check('serve.php blocks node_modules', modules.status === 404, String(modules.status));
      for (const rawPath of traversalPaths) {
        const res = await rawRequest(port, rawPath);
        check('serve.php blocks traversal ' + rawPath,
          res.status !== 200 && !res.body.includes(secretText), res.status);
      }
      const toast = await rawRequest(port, '/AuroraToasts/auroratoasts.js');
      check('serve.php serves the mounted Toast script', toast.status === 200 && /AuroraToasts/.test(toast.body),
        String(toast.status));
      const leak = await rawRequest(port, '/AuroraToasts/leak.txt');
      check('serve.php refuses a symlink escaping the toast mount',
        leak.status !== 200 && !leak.body.includes(secretText), leak.status);
      const leakDir = await rawRequest(port, '/AuroraToasts/leakdir/secret.txt');
      check('serve.php refuses a directory symlink escaping the toast mount',
        leakDir.status !== 200 && !leakDir.body.includes(secretText), leakDir.status);
      const post = await rawRequest(port, '/index.html', { method: 'POST', body: 'x' });
      check('serve.php rejects non-GET/HEAD static requests',
        post.status === 405 && /GET, HEAD/.test(headerOf(post.headers, 'allow') || ''), String(post.status));
      checkHeaders('serve.php 405', post.headers, 'site');
      const head = await rawRequest(port, '/index.html', { method: 'HEAD' });
      check('serve.php allows HEAD on static files', head.status === 200 && head.body === '', String(head.status));
    } catch (err) {
      check('serve.php conformance run', false, err.message || err);
    } finally {
      await stopChild(child);
    }
  }

  // ---------- examples/cms/server.mjs --site ----------
  {
    try {
      cmsStarted = await startCms({ root: cmsRoot, port: 0, host: '127.0.0.1', site: cmsSite });
      const port = Number(new URL(cmsStarted.url).port);
      const html = await rawRequest(port, '/index.html');
      check('CMS --site serves a site HTML page', html.status === 200 && /site/.test(html.body), String(html.status));
      checkHeaders('CMS site HTML', html.headers, 'site');
      const svg = await rawRequest(port, '/icon.svg');
      check('CMS --site serves a site SVG', svg.status === 200, String(svg.status));
      checkHeaders('CMS site SVG', svg.headers, 'sandbox');
      const api = await rawRequest(port, '/api/pages');
      check('CMS API lists pages as JSON', api.status === 200, String(api.status));
      checkHeaders('CMS API JSON', api.headers, 'json');

      const dot = await rawRequest(port, '/.env');
      check('CMS --site blocks dot files', dot.status === 404 && !dot.body.includes('SECRET=1'), String(dot.status));
      const modules = await rawRequest(port, '/node_modules/secret.txt');
      check('CMS --site blocks node_modules', modules.status === 404 && !modules.body.includes(secretText), String(modules.status));
      const traversal = [
        '/%2e%2e%2foutside%2fsecret.txt',
        '/' + path.relative(cmsSite, secretFile).split(path.sep).join('/'),
        '/..%5coutside%5csecret.txt',
        '/index.html%00.png'
      ];
      for (const rawPath of traversal) {
        const res = await rawRequest(port, rawPath);
        check('CMS --site blocks traversal ' + rawPath,
          res.status !== 200 && !res.body.includes(secretText), res.status);
      }
      const leak = await rawRequest(port, '/leak.txt');
      check('CMS --site refuses a file symlink escaping the site folder',
        leak.status >= 400 && !leak.body.includes(secretText), leak.status);
      const leakDir = await rawRequest(port, '/leakdir/secret.txt');
      check('CMS --site refuses a directory symlink escaping the site folder',
        leakDir.status >= 400 && !leakDir.body.includes(secretText), leakDir.status);
      const post = await rawRequest(port, '/index.html', { method: 'POST', body: 'x' });
      check('CMS --site rejects non-GET/HEAD static requests', post.status === 405, String(post.status));
      checkHeaders('CMS --site 405', post.headers, 'json');
      const head = await rawRequest(port, '/index.html', { method: 'HEAD' });
      check('CMS --site allows HEAD on site files', head.status === 200 && head.body === '', String(head.status));
    } catch (err) {
      check('CMS --site conformance run', false, err.message || err);
    } finally {
      if (cmsStarted) await cmsStarted.close();
      cmsStarted = null;
    }
  }

  // ---------- examples/save-endpoint/server.mjs ----------
  {
    const disabledPort = await freePort();
    const disabled = startChild('save endpoint disabled', process.execPath,
      [path.join(ROOT, 'examples/save-endpoint/server.mjs')],
      { ...cleanEnv(), PORT: String(disabledPort), AURORA_SAVE_DIR: saveNodeDir });
    try {
      await waitReady(disabledPort, 'save endpoint disabled', disabled);
      const res = await rawRequest(disabledPort, '/save?id=test');
      check('save endpoint refuses requests without its demo flag', res.status === 403, String(res.status));
      checkHeaders('save endpoint disabled reply', res.headers, 'json');
    } catch (err) {
      check('save endpoint disabled run', false, err.message || err);
    } finally {
      await stopChild(disabled);
    }

    const port = await freePort();
    const child = startChild('save endpoint', process.execPath,
      [path.join(ROOT, 'examples/save-endpoint/server.mjs')],
      { ...cleanEnv(), PORT: String(port), AURORA_DEMO_SAVE_NODE: '1', AURORA_SAVE_DIR: saveNodeDir });
    try {
      await waitReady(port, 'save endpoint', child);
      const missing = await rawRequest(port, '/save?id=missing');
      check('save endpoint answers a missing document with JSON 404', missing.status === 404, String(missing.status));
      checkHeaders('save endpoint JSON', missing.headers, 'json');
      const noId = await rawRequest(port, '/save');
      check('save endpoint rejects GET without an id', noId.status === 405, String(noId.status));
      const crossOrigin = await rawRequest(port, '/save', {
        method: 'POST', headers: { Origin: 'https://elsewhere.example' }
      });
      check('save endpoint refuses a cross-origin POST', crossOrigin.status === 403 && /Origin/i.test(crossOrigin.body),
        crossOrigin.status + ' ' + crossOrigin.body.slice(0, 100));
      checkHeaders('save endpoint cross-origin reply', crossOrigin.headers, 'json');
      const method = await rawRequest(port, '/save', { method: 'PUT' });
      check('save endpoint rejects unsupported methods', method.status === 405, String(method.status));
    } catch (err) {
      check('save endpoint conformance run', false, err.message || err);
    } finally {
      await stopChild(child);
    }
    await refusalCheck('save endpoint', 'examples/save-endpoint/server.mjs', { AURORA_DEMO_SAVE_NODE: '1' });
  }

  // ---------- PHP demo endpoints: save-php, filemanager/save.php, revisions ----------
  if (!phpMissing) {
    const disabledPort = await freePort();
    const disabled = startChild('PHP demos disabled', 'php',
      ['-S', '127.0.0.1:' + disabledPort, path.join(ROOT, 'scripts/serve.php')],
      { ...cleanEnv(), AURORA_SAVE_PHP_DIR: savePhpDir, AURORA_DB_DSN: 'sqlite:' + revisionsDb });
    try {
      await waitReady(disabledPort, 'PHP demos disabled', disabled);
      for (const [label, rawPath] of [
        ['filemanager/save.php', '/filemanager/save.php'],
        ['save-php load.php', '/examples/save-php/load.php?id=test'],
        ['revisions', '/revisions/index.php']
      ]) {
        const res = await rawRequest(disabledPort, rawPath);
        check(label + ' refuses requests without its demo flag',
          res.status === 403 && /disabled/i.test(res.body), res.status + ' ' + res.body.slice(0, 80));
        checkHeaders(label + ' disabled reply', res.headers, 'json');
      }
    } catch (err) {
      check('PHP demo disabled run', false, err.message || err);
    } finally {
      await stopChild(disabled);
    }

    const port = await freePort();
    const child = startChild('PHP demos enabled', 'php',
      ['-S', '127.0.0.1:' + port, path.join(ROOT, 'scripts/serve.php')],
      { ...cleanEnv(), AURORA_DEMO_ENABLED: '1', AURORA_SAVE_PHP_DIR: savePhpDir,
        AURORA_DB_DSN: 'sqlite:' + revisionsDb });
    try {
      await waitReady(port, 'PHP demos enabled', child);
      const load = await rawRequest(port, '/examples/save-php/load.php?id=missing');
      check('save-php load.php returns JSON 404 for a missing id', load.status === 404 && /Not found/i.test(load.body),
        load.status + ' ' + load.body.slice(0, 80));
      checkHeaders('save-php JSON', load.headers, 'json');

      const saveGet = await rawRequest(port, '/filemanager/save.php');
      check('filemanager/save.php rejects GET when enabled', saveGet.status === 405, String(saveGet.status));
      checkHeaders('filemanager/save.php 405', saveGet.headers, 'json');

      const rev = await rawRequest(port, '/revisions/index.php');
      check('revisions rejects GET when enabled', rev.status === 405, String(rev.status));
      checkHeaders('revisions 405', rev.headers, 'json');
    } catch (err) {
      check('PHP demo enabled run', false, err.message || err);
    } finally {
      await stopChild(child);
    }

    // PHP loopback guard: a remote address is refused unless AURORA_DEMO_ALLOW_REMOTE=1 is set.
    for (const [label, code, env] of [
      ['save-php', "$_SERVER['REMOTE_ADDR']='203.0.113.9'; require 'examples/save-php/common.php'; aurora_guard_demo(); echo 'ALLOWED';",
        { AURORA_DEMO_SAVE_PHP: '1' }],
      ['revisions', "$_SERVER['REMOTE_ADDR']='203.0.113.9'; $_SERVER['REQUEST_METHOD']='POST'; require 'revisions/index.php';",
        { AURORA_DEMO_REVISIONS: '1' }]
    ]) {
      const run = spawnSync('php', ['-r', code], {
        cwd: ROOT, encoding: 'utf8',
        env: { ...cleanEnv(), ...env }
      });
      const out = (run.stdout || '') + (run.stderr || '');
      check(label + ' refuses a non-loopback client without AURORA_DEMO_ALLOW_REMOTE=1',
        !/ALLOWED/.test(out) && /loopback/i.test(out), out.slice(0, 160));
    }
  }

  // ---------- examples/forms-endpoint/server.mjs ----------
  {
    const disabledPort = await freePort();
    const disabled = startChild('forms disabled', process.execPath,
      [path.join(ROOT, 'examples/forms-endpoint/server.mjs')],
      { ...cleanEnv(), PORT: String(disabledPort) });
    try {
      await waitReady(disabledPort, 'forms disabled', disabled);
      const res = await rawRequest(disabledPort, '/');
      check('forms endpoint refuses requests without its demo flag', res.status === 403, String(res.status));
      checkHeaders('forms endpoint disabled reply', res.headers, 'json');
    } catch (err) {
      check('forms endpoint disabled run', false, err.message || err);
    } finally {
      await stopChild(disabled);
    }

    const port = await freePort();
    const child = startChild('forms endpoint', process.execPath,
      [path.join(ROOT, 'examples/forms-endpoint/server.mjs')],
      { ...cleanEnv(), PORT: String(port), AURORA_FORMS_ENABLED: '1', RATE_LIMIT: '100' });
    try {
      await waitReady(port, 'forms endpoint', child);
      const method = await rawRequest(port, '/');
      check('forms endpoint rejects GET', method.status === 405 && /POST/.test(headerOf(method.headers, 'allow') || ''),
        String(method.status));
      checkHeaders('forms endpoint 405', method.headers, 'json');
      const crossOrigin = await rawRequest(port, '/', {
        method: 'POST', headers: { Origin: 'https://elsewhere.example' }
      });
      check('forms endpoint refuses a cross-origin POST',
        crossOrigin.status === 403 && /Origin/i.test(crossOrigin.body), crossOrigin.status);
      checkHeaders('forms endpoint 403', crossOrigin.headers, 'json');
    } catch (err) {
      check('forms endpoint conformance run', false, err.message || err);
    } finally {
      await stopChild(child);
    }
    await refusalCheck('forms endpoint', 'examples/forms-endpoint/server.mjs', { AURORA_FORMS_ENABLED: '1' });
  }

  // ---------- examples/collab-endpoint/server.mjs ----------
  {
    const disabledPort = await freePort();
    const disabled = startChild('collab disabled', process.execPath,
      [path.join(ROOT, 'examples/collab-endpoint/server.mjs')],
      { ...cleanEnv(), PORT: String(disabledPort) });
    try {
      await waitReady(disabledPort, 'collab disabled', disabled);
      const res = await rawRequest(disabledPort, '/health');
      check('collab relay refuses requests without its demo flag', res.status === 403, String(res.status));
      checkHeaders('collab relay disabled reply', res.headers, 'json');
    } catch (err) {
      check('collab relay disabled run', false, err.message || err);
    } finally {
      await stopChild(disabled);
    }

    const port = await freePort();
    const child = startChild('collab relay', process.execPath,
      [path.join(ROOT, 'examples/collab-endpoint/server.mjs')],
      { ...cleanEnv(), PORT: String(port), AURORA_DEMO_COLLAB: '1' });
    try {
      await waitReady(port, 'collab relay', child);
      const health = await rawRequest(port, '/health');
      check('collab relay answers its health route as JSON', health.status === 200 && /aurora-collab/.test(health.body),
        String(health.status));
      checkHeaders('collab relay JSON', health.headers, 'json');
      const wrongMethod = await rawRequest(port, '/health', { method: 'POST', body: 'x' });
      check('collab relay rejects a non-GET HTTP request with 426', wrongMethod.status === 426, String(wrongMethod.status));
    } catch (err) {
      check('collab relay conformance run', false, err.message || err);
    } finally {
      await stopChild(child);
    }
    await refusalCheck('collab relay', 'examples/collab-endpoint/server.mjs', { AURORA_DEMO_COLLAB: '1' });
  }
} finally {
  for (const child of [...children]) await stopChild(child);
  if (cmsStarted) await cmsStarted.close();
  fs.rmSync(base, { recursive: true, force: true });
}

console.log(`${ok}/${total} server security conformance checks pass` + (skipped ? ` (${skipped} skipped)` : ''));
process.exit(ok === total ? 0 : 1);
