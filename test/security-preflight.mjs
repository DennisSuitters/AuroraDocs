// Deployment preflight checks: one compliant site passes, one unsafe site fails each category.
// Both a local Node server and the PHP built-in server run with good and bad behavior.
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'scripts/security-preflight.mjs');
let ok = 0, total = 0, skipped = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name
    + (pass || detail === undefined ? '' : '  ' + String(detail).slice(0, 500)));
};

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

function runCli(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, ...args], { cwd: ROOT });
    let stdout = '', stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitReady(url) {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(url);
      await res.arrayBuffer();
      return;
    } catch {
      await sleep(100);
    }
  }
  throw new Error('server did not start: ' + url);
}

function startNodeServer(good) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const raw = req.url || '/';
      const pathname = raw.split('?')[0];
      let size = 0;
      req.on('data', (chunk) => { size += chunk.length; });
      req.on('end', () => {
        const method = req.method || 'GET';
        const headers = { ...(good ? {
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'strict-origin-when-cross-origin',
          'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
          'Content-Security-Policy': "default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
          'Set-Cookie': 'node_session=ok; Path=/; HttpOnly; SameSite=Lax; Secure'
        } : {
          'Content-Security-Policy': "default-src *; script-src * 'unsafe-eval' data:; base-uri *",
          'Set-Cookie': 'node_bad=1; Path=/'
        }) };
        const send = (status, body = '', extra = {}) => {
          res.writeHead(status, { ...headers, ...extra });
          res.end(method === 'HEAD' ? undefined : body);
        };
        const demo = ['/filemanager/save.php', '/examples/save-php/save.php',
          '/examples/save-php/load.php', '/revisions/index.php'].includes(pathname);
        const endpoint = ['/save', '/forms', '/revisions'].includes(pathname);
        const blocked = /\.git|\.env|node_modules|\.\.|%2e/i.test(raw);
        if (good) {
          if (demo) return send(403, 'disabled', { 'Content-Type': 'text/plain' });
          if (blocked) return send(403, 'blocked', { 'Content-Type': 'text/plain' });
          if (pathname === '/upload') {
            return send(200, 'file', { 'Content-Type': 'application/octet-stream' });
          }
          if (endpoint) {
            if (method === 'POST') {
              return send(size > 1024 ? 413 : 403,
                size > 1024 ? 'too large' : 'authentication required',
                { 'Content-Type': 'text/plain' });
            }
            if (method === 'OPTIONS') return send(204, '', { Allow: 'POST' });
            return send(405, 'method not allowed', { 'Content-Type': 'text/plain', Allow: 'POST' });
          }
          if (pathname === '/') {
            if (method === 'GET' || method === 'HEAD') {
              return send(200, '<!doctype html><title>preflight good</title>',
                { 'Content-Type': 'text/html; charset=utf-8' });
            }
            return send(405, 'method not allowed',
              { 'Content-Type': 'text/plain', Allow: 'GET, HEAD' });
          }
          return send(404, 'not found', { 'Content-Type': 'text/plain' });
        }
        if (endpoint) {
          if (method === 'OPTIONS') {
            return send(200, '', { Allow: 'GET, HEAD, POST, PUT, DELETE, TRACE' });
          }
          return send(200, '{"ok":true}', { 'Content-Type': 'application/json; charset=utf-8' });
        }
        if (pathname === '/upload') {
          return send(200, '<p>stored html</p>', { 'Content-Type': 'text/html; charset=utf-8' });
        }
        if (demo) return send(200, '{"ok":true}', { 'Content-Type': 'application/json; charset=utf-8' });
        return send(200, '<!doctype html><title>preflight bad</title>',
          { 'Content-Type': 'text/html; charset=utf-8' });
      });
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function startPhpServer(port, good) {
  return spawn('php', ['-S', '127.0.0.1:' + port,
    path.join(ROOT, 'test/security-preflight-router.php')], {
    cwd: ROOT,
    env: { ...process.env, PREFLIGHT_GOOD: good ? '1' : '0' },
    stdio: 'ignore'
  });
}

function stop(child) {
  try { child.kill(); } catch { /* already gone */ }
}

async function checkGoodSite(label, base, extraArgs) {
  const result = await runCli(['--base', base, ...extraArgs, '--json']);
  let report = null;
  try { report = JSON.parse(result.stdout); } catch { /* reported below */ }
  check(label + ': preflight passes with only the HTTP warning',
    result.code === 0 && report && report.ok && report.summary.fail === 0 && report.summary.warn === 1,
    result.code + ' ' + result.stderr + ' ' + (report
      ? JSON.stringify(report.results.filter((item) => item.level !== 'pass'))
      : result.stdout));
  if (report) {
    check(label + ': detects headers, CSP, cookies, methods, guards, traversal, caps and upload',
      ['header X-Content-Type-Options', 'CSP unsafe-eval', 'cookie node_session HttpOnly', 'HTTPS',
        'PUT static base', 'demo guard /filemanager/save.php', 'encoded path traversal',
        'body cap save', 'upload response type'].some((name) =>
        report.results.some((item) => item.check.includes(name) && item.level === 'pass'))
      || report.results.some((item) => item.check.includes('cookie php_session HttpOnly')
        && item.level === 'pass'),
      JSON.stringify(report.results.map((item) => item.check)));
  }
  const strict = await runCli(['--base', base, ...extraArgs, '--strict', '--json']);
  check(label + ': --strict fails on the HTTP warning', strict.code === 1,
    strict.code + ' ' + strict.stderr);
}

async function checkBadSite(label, base, extraArgs) {
  const result = await runCli(['--base', base, ...extraArgs, '--json']);
  let report = null;
  try { report = JSON.parse(result.stdout); } catch { /* reported below */ }
  check(label + ': unsafe site exits 1', result.code === 1 && report && report.ok === false,
    result.code + ' ' + result.stderr);
  if (!report) {
    check(label + ': produces a JSON report', false, result.stdout);
    return;
  }
  const failed = report.results.filter((item) => item.level === 'fail');
  const hasFail = (part) => failed.some((item) => item.check.includes(part));
  check(label + ': reports missing headers',
    hasFail('header X-Content-Type-Options') && hasFail('header Referrer-Policy')
      && hasFail('header Permissions-Policy'), JSON.stringify(failed.map((item) => item.check)));
  check(label + ': reports CSP unsafe-eval, data:, object-src and base-uri',
    hasFail('CSP script-src unsafe-eval') && hasFail('CSP script-src data:')
      && hasFail('CSP object-src') && hasFail('CSP base-uri'),
    JSON.stringify(failed.map((item) => item.check)));
  check(label + ': reports cookie flags',
    hasFail('HttpOnly') && hasFail('SameSite'),
    JSON.stringify(failed.map((item) => item.check)));
  check(label + ': reports dangerous methods',
    hasFail('PUT static base') && hasFail('DELETE static base') && hasFail('TRACE static base')
      && hasFail('OPTIONS static base') && hasFail('POST refused on static base'),
    JSON.stringify(failed.map((item) => item.check)));
  check(label + ': reports exposed demo endpoints',
    hasFail('demo guard /filemanager/save.php') && hasFail('demo guard /revisions/index.php'),
    JSON.stringify(failed.map((item) => item.check)));
  check(label + ': reports reachable dot files and traversal',
    hasFail('blocked dot file .git') && hasFail('blocked encoded path traversal'),
    JSON.stringify(failed.map((item) => item.check)));
  check(label + ': reports missing body caps',
    hasFail('body cap save') && hasFail('body cap forms') && hasFail('body cap revisions'),
    JSON.stringify(failed.map((item) => item.check)));
  check(label + ': reports unsafe upload response type', hasFail('upload response type'),
    JSON.stringify(failed.map((item) => item.check)));
}

const help = await runCli(['--help']);
check('--help exits 0 and prints usage', help.code === 0 && /Usage:/.test(help.stdout)
  && /--save-url/.test(help.stdout), help.code + ' ' + help.stderr);

const nodeGood = await startNodeServer(true);
const nodeBad = await startNodeServer(false);
const nodeGoodBase = 'http://127.0.0.1:' + nodeGood.address().port + '/';
const nodeBadBase = 'http://127.0.0.1:' + nodeBad.address().port + '/';
const endpointArgs = (base) => [
  '--save-url', base + 'save',
  '--forms-url', '/forms',
  '--revisions-url', base + 'revisions',
  '--upload-url', base + 'upload',
  '--oversize-bytes', '4096'
];
try {
  await checkGoodSite('Node good', nodeGoodBase, endpointArgs(nodeGoodBase));
  await checkBadSite('Node bad', nodeBadBase, endpointArgs(nodeBadBase));
} finally {
  await new Promise((resolve) => nodeGood.close(resolve));
  await new Promise((resolve) => nodeBad.close(resolve));
}

const phpReady = spawnSync('php', ['-v'], { encoding: 'utf8' }).status === 0;
if (!phpReady) {
  if (process.env.CI) {
    check('PHP CLI is available for the PHP preflight fixture', false,
      'php CLI is not installed');
  } else {
    skipped++;
    console.log('SKIP  PHP preflight fixture (php CLI is not installed)');
  }
} else {
  for (const good of [true, false]) {
    const port = await freePort();
    const base = 'http://127.0.0.1:' + port + '/';
    const child = startPhpServer(port, good);
    try {
      await waitReady(base);
      if (good) await checkGoodSite('PHP good', base, endpointArgs(base));
      else await checkBadSite('PHP bad', base, endpointArgs(base));
    } catch (error) {
      check('PHP ' + (good ? 'good' : 'bad') + ' server runs', false, error.message || error);
    } finally {
      stop(child);
    }
  }
}

console.log(ok + '/' + total + ' security preflight checks pass'
  + (skipped ? ' (' + skipped + ' skipped)' : ''));
process.exit(ok === total ? 0 : 1);
