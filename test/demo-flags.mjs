// Demo endpoint flags, loopback defaults and security headers.
// Each demo can be enabled alone; AURORA_DEMO_ENABLED=1 still enables all of them.
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startServer as startCms } from '../examples/cms/server.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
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

async function waitFor(url, method = 'GET') {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(url, { method });
      await res.arrayBuffer();
      return;
    } catch (err) {
      await sleep(100);
    }
  }
  throw new Error('server did not start: ' + url);
}

function kill(child) {
  try { child.kill(); } catch (err) { /* already gone */ }
}

async function stopped(child, timeoutMs = 5000) {
  return Promise.race([
    new Promise((resolve) => {
      if (child.exitCode !== null) return resolve(child.exitCode);
      child.once('exit', (code) => resolve(code));
    }),
    sleep(timeoutMs).then(() => 'timeout')
  ]);
}

const cleanEnv = {
  ...process.env,
  AURORA_DEMO_ENABLED: '',
  AURORA_DEMO_SAVE: '',
  AURORA_DEMO_SAVE_NODE: '',
  AURORA_DEMO_COLLAB: '',
  AURORA_FORMS_ENABLED: '',
  AURORA_DEMO_ALLOW_REMOTE: ''
};

// ---------- filemanager/save.php flag isolation ----------
for (const [label, extra, want] of [
  ['disabled', {}, 403],
  ['AURORA_DEMO_SAVE=1 only', { AURORA_DEMO_SAVE: '1' }, 405],
  ['AURORA_DEMO_ENABLED=1 global', { AURORA_DEMO_ENABLED: '1' }, 405]
]) {
  const port = await freePort();
  const child = spawn('php', ['-S', '127.0.0.1:' + port], {
    cwd: ROOT, stdio: 'ignore', env: { ...cleanEnv, ...extra }
  });
  try {
    await waitFor('http://127.0.0.1:' + port + '/filemanager/save.php');
    const res = await fetch('http://127.0.0.1:' + port + '/filemanager/save.php');
    const text = await res.text();
    check('filemanager/save.php: ' + label, res.status === want && (want !== 403 || /disabled/i.test(text)),
      res.status + ' ' + text.slice(0, 100));
  } catch (err) {
    check('filemanager/save.php: ' + label, false, err.message || err);
  } finally {
    kill(child);
  }
}

// ---------- examples/save-endpoint/server.mjs flag isolation ----------
for (const [label, extra, want, expectText] of [
  ['disabled', {}, 403, /disabled/i],
  ['AURORA_DEMO_SAVE_NODE=1 only', { AURORA_DEMO_SAVE_NODE: '1' }, 404, /Not found/i],
  ['AURORA_DEMO_ENABLED=1 global', { AURORA_DEMO_ENABLED: '1' }, 404, /Not found/i]
]) {
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(ROOT, 'examples/save-endpoint/server.mjs')], {
    cwd: ROOT, stdio: 'ignore', env: { ...cleanEnv, PORT: String(port), ...extra }
  });
  try {
    await waitFor('http://127.0.0.1:' + port + '/save?id=flagcheck');
    const res = await fetch('http://127.0.0.1:' + port + '/save?id=flagcheck');
    const text = await res.text();
    check('save endpoint: ' + label, res.status === want && expectText.test(text),
      res.status + ' ' + text.slice(0, 100));
  } catch (err) {
    check('save endpoint: ' + label, false, err.message || err);
  } finally {
    kill(child);
  }
}

// ---------- examples/forms-endpoint/server.mjs flag isolation ----------
for (const [label, extra, want] of [
  ['disabled', {}, 403],
  ['AURORA_FORMS_ENABLED=1 only', { AURORA_FORMS_ENABLED: '1' }, 405],
  ['AURORA_DEMO_ENABLED=1 global', { AURORA_DEMO_ENABLED: '1' }, 405]
]) {
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(ROOT, 'examples/forms-endpoint/server.mjs')], {
    cwd: ROOT, stdio: 'ignore', env: { ...cleanEnv, PORT: String(port), ...extra }
  });
  try {
    await waitFor('http://127.0.0.1:' + port + '/');
    const res = await fetch('http://127.0.0.1:' + port + '/');
    const text = await res.text();
    check('forms endpoint: ' + label, res.status === want, res.status + ' ' + text.slice(0, 100));
  } catch (err) {
    check('forms endpoint: ' + label, false, err.message || err);
  } finally {
    kill(child);
  }
}

// ---------- non-loopback bind refusal ----------
for (const [label, script, extra] of [
  ['save endpoint', 'examples/save-endpoint/server.mjs', { AURORA_DEMO_SAVE_NODE: '1' }],
  ['forms endpoint', 'examples/forms-endpoint/server.mjs', { AURORA_FORMS_ENABLED: '1' }],
  ['collab relay', 'examples/collab-endpoint/server.mjs', { AURORA_DEMO_COLLAB: '1' }]
]) {
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(ROOT, script)], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...cleanEnv, PORT: String(port), HOST: '0.0.0.0', ...extra }
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
  const code = await stopped(child);
  if (code === 'timeout') kill(child);
  check('the ' + label + ' refuses a non-loopback HOST without AURORA_DEMO_ALLOW_REMOTE=1',
    code === 1 && /non-loopback/i.test(stderr), 'code=' + code + ' stderr=' + stderr.slice(0, 120));
}

const EXPECTED_CSP = "default-src 'self' data: blob: https:; script-src 'self' 'unsafe-inline' blob: https:; "
  + "style-src 'self' 'unsafe-inline' https:; img-src 'self' data: blob: https:; "
  + "media-src 'self' data: blob: https:; font-src 'self' data: https:; "
  + "connect-src 'self' data: blob: https: ws: wss:; frame-src 'self' data: blob: https:; "
  + "object-src 'none'; base-uri 'self'; form-action 'self' http: https:";
function checkSecurityHeaders(label, res, isSvg) {
  const h = res.headers;
  check(label + ' has the shared Referrer-Policy',
    h.get('referrer-policy') === 'strict-origin-when-cross-origin', h.get('referrer-policy'));
  check(label + ' has the shared Permissions-Policy',
    h.get('permissions-policy') === 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    h.get('permissions-policy'));
  check(label + ' has nosniff', h.get('x-content-type-options') === 'nosniff', h.get('x-content-type-options'));
  const csp = h.get('content-security-policy') || '';
  if (isSvg) {
    check(label + ' gets a sandbox CSP', csp === 'sandbox', csp);
  } else {
    check(label + ' gets the shared site CSP', csp === EXPECTED_CSP, csp);
  }
}

// ---------- scripts/serve.mjs headers ----------
{
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(ROOT, 'scripts/serve.mjs'), '--port', String(port), '--host', '127.0.0.1'], {
    cwd: ROOT, stdio: 'ignore', env: cleanEnv
  });
  try {
    await waitFor('http://127.0.0.1:' + port + '/index.html');
    const html = await fetch('http://127.0.0.1:' + port + '/index.html');
    checkSecurityHeaders('serve.mjs HTML', html, false);
    const svg = await fetch('http://127.0.0.1:' + port + '/favicon.svg');
    check('serve.mjs serves favicon.svg', svg.status === 200, String(svg.status));
    checkSecurityHeaders('serve.mjs SVG', svg, true);
  } catch (err) {
    check('serve.mjs headers', false, err.message || err);
  } finally {
    kill(child);
  }
}

// ---------- scripts/serve.php headers ----------
if (process.env.AURORA_SKIP_PHP !== '1') {
  const port = await freePort();
  const child = spawn('php', ['-S', '127.0.0.1:' + port, 'scripts/serve.php'], {
    cwd: ROOT, stdio: 'ignore', env: cleanEnv
  });
  try {
    await waitFor('http://127.0.0.1:' + port + '/index.html');
    const html = await fetch('http://127.0.0.1:' + port + '/index.html');
    checkSecurityHeaders('serve.php HTML', html, false);
    const svg = await fetch('http://127.0.0.1:' + port + '/favicon.svg');
    check('serve.php serves favicon.svg', svg.status === 200, String(svg.status));
    checkSecurityHeaders('serve.php SVG', svg, true);
    const hidden = await fetch('http://127.0.0.1:' + port + '/.git/config');
    const modules = await fetch('http://127.0.0.1:' + port + '/node_modules/axe-core/package.json');
    check('serve.php refuses dot files and node_modules', hidden.status === 404 && modules.status === 404,
      hidden.status + ', ' + modules.status);
    const endpoint = await fetch('http://127.0.0.1:' + port + '/filemanager/save.php');
    const text = await endpoint.text();
    check('serve.php still lets PHP endpoints run', endpoint.status === 403 && /disabled/i.test(text),
      endpoint.status + ' ' + text.slice(0, 80));
  } catch (err) {
    check('serve.php headers', false, err.message || err);
  } finally {
    kill(child);
  }
}

// ---------- examples/cms/server.mjs HTML headers ----------
{
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-cms-headers-'));
  const pages = path.join(base, 'pages');
  const site = path.join(base, 'site');
  fs.mkdirSync(pages, { recursive: true });
  fs.mkdirSync(site, { recursive: true });
  fs.writeFileSync(path.join(site, 'index.html'),
    '<!doctype html><html><body><script>window.ok = true;</script><p>site</p></body></html>');
  fs.writeFileSync(path.join(site, 'icon.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  let started = null;
  try {
    started = await startCms({ root: pages, port: 0, host: '127.0.0.1', site });
    const html = await fetch(started.url + '/index.html');
    checkSecurityHeaders('CMS HTML', html, false);
    check('CMS HTML CSP allows inline scripts', /script-src[^;]*'unsafe-inline'/.test(html.headers.get('content-security-policy') || ''),
      html.headers.get('content-security-policy'));
    const svg = await fetch(started.url + '/icon.svg');
    checkSecurityHeaders('CMS SVG', svg, true);
  } catch (err) {
    check('CMS headers', false, err.message || err);
  } finally {
    if (started) await started.close();
    fs.rmSync(base, { recursive: true, force: true });
  }
}

// ---------- PHP demo endpoints refuse non-loopback clients unless allowed ----------
for (const [label, code, env] of [
  ['save-php', "$_SERVER['REMOTE_ADDR']='203.0.113.9'; require 'examples/save-php/common.php'; aurora_guard_demo(); echo 'allowed';",
    { AURORA_DEMO_SAVE_PHP: '1' }],
  ['revisions', "$_SERVER['REMOTE_ADDR']='203.0.113.9'; $_SERVER['REQUEST_METHOD']='POST'; require 'revisions/index.php';",
    { AURORA_DEMO_REVISIONS: '1' }]
]) {
  const res = spawnSync('php', ['-r', code], { cwd: ROOT, env: { ...cleanEnv, ...env }, encoding: 'utf8' });
  const out = (res.stdout || '') + (res.stderr || '');
  check(label + ' refuses a non-loopback REMOTE_ADDR without AURORA_DEMO_ALLOW_REMOTE=1',
    /loopback/i.test(out) && !/^allowed/.test(out), out.slice(0, 180));
  const allowed = spawnSync('php', ['-r', code], {
    cwd: ROOT, env: { ...cleanEnv, ...env, AURORA_DEMO_ALLOW_REMOTE: '1' }, encoding: 'utf8'
  });
  const allowedOut = (allowed.stdout || '') + (allowed.stderr || '');
  check(label + ' accepts a non-loopback REMOTE_ADDR when AURORA_DEMO_ALLOW_REMOTE=1',
    !/loopback/i.test(allowedOut), allowedOut.slice(0, 180));
}

console.log(ok + '/' + total + ' demo flag and header checks pass');
process.exit(ok === total ? 0 : 1);
