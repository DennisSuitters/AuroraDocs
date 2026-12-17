// AURORA_TOASTS must work when the toast project has another name or location. This copies the
// build inputs to a temporary folder with no `AuroraToasts` sibling, puts a marked toast copy
// under another path, and proves the core build, the CSS build and both dev servers read it.
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { toastPath } from '../scripts/toasts-project.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JS_MARKER = 'toast-override-js-marker';
const CSS_CLASS = '.aurora-toast-override-probe';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-toasts-override-'));
const docs = path.join(tmp, 'DocsCopy');
const alternate = path.join(tmp, 'shared', 'ToastKit');
let ok = 0, total = 0, server = null;

const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

function makeTrees() {
  fs.mkdirSync(path.join(docs, 'scripts'), { recursive: true });
  for (const dir of ['js', 'css', 'plugins']) {
    fs.cpSync(path.join(ROOT, dir), path.join(docs, dir), { recursive: true });
  }
  for (const name of ['build-core.js', 'build-min.mjs', 'package.json']) {
    fs.copyFileSync(path.join(ROOT, name), path.join(docs, name));
  }
  for (const name of ['toasts-project.mjs', 'build-stamp.mjs', 'compressed-size.mjs',
    'plugin-files.mjs', 'serve.mjs', 'serve.php']) {
    fs.copyFileSync(path.join(ROOT, 'scripts', name), path.join(docs, 'scripts', name));
  }
  // Both builds import esbuild and terser from node_modules; borrow the workspace copy.
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(docs, 'node_modules'),
    process.platform === 'win32' ? 'junction' : 'dir');

  fs.mkdirSync(path.join(alternate, 'dist'), { recursive: true });
  fs.copyFileSync(toastPath('auroratoasts.js'), path.join(alternate, 'auroratoasts.js'));
  fs.writeFileSync(path.join(alternate, 'dist', 'auroratoasts.min.js'),
    "globalThis.__auroraToastOverride = '" + JS_MARKER + "';\n"
    + fs.readFileSync(toastPath('dist', 'auroratoasts.min.js'), 'utf8'));
  fs.writeFileSync(path.join(alternate, 'dist', 'auroratoasts.min.css'),
    fs.readFileSync(toastPath('dist', 'auroratoasts.min.css'), 'utf8')
    + '\n' + CSS_CLASS + '{color:#123456}\n');
}

const env = () => ({ ...process.env, AURORA_TOASTS: alternate });
const run = (args) => spawnSync(process.execPath, args, {
  cwd: docs, env: env(), encoding: 'utf8', maxBuffer: 16 * 1024 * 1024
});

const freePort = () => new Promise((resolve, reject) => {
  const probe = net.createServer();
  probe.on('error', reject);
  probe.listen(0, '127.0.0.1', () => {
    const port = probe.address().port;
    probe.close(() => resolve(port));
  });
});

const stop = (child) => {
  if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    child.once('exit', resolve);
    child.kill('SIGTERM');
    setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }, 2000).unref();
  });
};

// Start a dev server, wait until it answers, fetch one URL and stop the server again.
async function probe(command, args, url) {
  server = spawn(command, args, { cwd: docs, env: env(), stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  server.stdout.on('data', (chunk) => { output += chunk; });
  server.stderr.on('data', (chunk) => { output += chunk; });
  try {
    for (let i = 0; i < 100; i++) {
      try {
        const response = await fetch(url);
        if (response.status < 500) {
          return { status: response.status, body: await response.text(), output };
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('server did not answer at ' + url);
  } finally {
    await stop(server);
    server = null;
  }
}

async function main() {
  makeTrees();

  const core = run([path.join(docs, 'build-core.js')]);
  const coreOut = path.join(docs, 'dist', 'auroradocs.js');
  const coreText = fs.existsSync(coreOut) ? fs.readFileSync(coreOut, 'utf8') : '';
  check('the core build embeds the toast script from AURORA_TOASTS',
    core.status === 0 && coreText.includes(JS_MARKER),
    'exit ' + core.status + ' ' + (core.stderr || core.stdout).split('\n').slice(0, 3).join(' | '));

  const min = run([path.join(docs, 'build-min.mjs')]);
  const minCssPath = path.join(docs, 'dist', 'auroradocs.min.css');
  const minCss = fs.existsSync(minCssPath) ? fs.readFileSync(minCssPath, 'utf8') : '';
  check('the CSS build inlines the toast stylesheet from AURORA_TOASTS',
    min.status === 0 && minCss.includes(CSS_CLASS),
    'exit ' + min.status + ' ' + (min.stderr || min.stdout).split('\n').slice(0, 3).join(' | '));

  const target = '/AuroraToasts/dist/auroratoasts.min.css';
  const nodePort = await freePort();
  const node = await probe(process.execPath,
    [path.join(docs, 'scripts', 'serve.mjs'), '--port', String(nodePort), '--host', '127.0.0.1'],
    'http://127.0.0.1:' + nodePort + target);
  check('the Node dev server serves /AuroraToasts/ from AURORA_TOASTS',
    node.status === 200 && node.body.includes(CSS_CLASS),
    'status ' + node.status + ' ' + node.output.split('\n').slice(0, 3).join(' | '));

  if (spawnSync('php', ['-v'], { encoding: 'utf8' }).status === 0) {
    const phpPort = await freePort();
    const php = await probe('php', ['-S', '127.0.0.1:' + phpPort, 'scripts/serve.php'],
      'http://127.0.0.1:' + phpPort + target);
    check('the PHP dev server serves /AuroraToasts/ from AURORA_TOASTS',
      php.status === 200 && php.body.includes(CSS_CLASS),
      'status ' + php.status + ' ' + php.output.split('\n').slice(0, 3).join(' | '));
  } else {
    console.log('SKIP  the PHP dev server route (php CLI not found)');
  }
}

try {
  await main();
} catch (error) {
  check('the override check runs to the end', false, error && error.stack ? error.stack : error);
} finally {
  if (server) await stop(server);
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(ok + '/' + total + ' toast override checks pass');
process.exit(ok === total ? 0 : 1);
