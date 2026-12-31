// AURORA_TOASTS must work when the toast project has another name or location. This copies the
// build inputs to a temporary folder with no `AuroraToasts` sibling, puts a marked toast copy
// under another path, and proves the core build, the CSS build, the type check, the static export
// and both dev servers read it. It also checks the route rules both servers share.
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
const alternate = path.join(tmp, 'shared', 'AuroraToasts', 'ToastKit');
const missing = path.join(tmp, 'missing-toasts');
let ok = 0, total = 0;

const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

function makeTrees() {
  fs.mkdirSync(path.join(docs, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(docs, 'test'), { recursive: true });
  for (const dir of ['js', 'css', 'plugins']) {
    fs.cpSync(path.join(ROOT, dir), path.join(docs, dir), { recursive: true });
  }
  for (const name of ['build-core.js', 'build-min.mjs', 'package.json', 'index.d.ts']) {
    fs.copyFileSync(path.join(ROOT, name), path.join(docs, name));
  }
  for (const name of ['toasts-project.mjs', 'build-stamp.mjs', 'compressed-size.mjs',
    'plugin-files.mjs', 'plugin-paths.mjs', 'plugin-chunks.json', 'serve.mjs', 'security-headers.mjs', 'serve.php', 'export-toasts.mjs']) {
    fs.copyFileSync(path.join(ROOT, 'scripts', name), path.join(docs, 'scripts', name));
  }
  for (const name of ['types.mjs', 'types-usage.ts']) {
    fs.copyFileSync(path.join(ROOT, 'test', name), path.join(docs, 'test', name));
  }
  // Both builds import esbuild and terser from node_modules; borrow the workspace copy.
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(docs, 'node_modules'),
    process.platform === 'win32' ? 'junction' : 'dir');
  fs.writeFileSync(path.join(docs, '.env'), 'AURORA_TEST_SECRET=1\n');
  fs.writeFileSync(path.join(tmp, 'outside-secret.txt'), 'outside the served tree\n');
  fs.symlinkSync(path.join(tmp, 'outside-secret.txt'), path.join(docs, 'leak.txt'));

  fs.mkdirSync(alternate, { recursive: true });
  fs.cpSync(toastPath('dist'), path.join(alternate, 'dist'), { recursive: true });
  for (const name of ['auroratoasts.js', 'auroratoasts.css', 'auroratoasts.mjs',
    'aurora-toastr.js', 'aurora-toastr.mjs', 'index.d.ts', 'toastr.d.ts', 'LICENSE']) {
    fs.copyFileSync(toastPath(name), path.join(alternate, name));
  }
  fs.writeFileSync(path.join(alternate, 'dist', 'auroratoasts.min.js'),
    "globalThis.__auroraToastOverride = '" + JS_MARKER + "';\n"
    + fs.readFileSync(toastPath('dist', 'auroratoasts.min.js'), 'utf8'));
  fs.writeFileSync(path.join(alternate, 'dist', 'auroratoasts.min.css'),
    fs.readFileSync(toastPath('dist', 'auroratoasts.min.css'), 'utf8')
    + '\n' + CSS_CLASS + '{color:#123456}\n');
}

const env = () => ({ ...process.env, AURORA_TOASTS: alternate });
const toastRootProbe = ['--input-type=module', '-e',
  "import { TOASTS_ROOT } from './scripts/toasts-project.mjs'; console.log(TOASTS_ROOT);"];
const run = (args, extraEnv = {}) => spawnSync(process.execPath, args, {
  cwd: docs, env: { ...env(), ...extraEnv }, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024
});
const runAsync = (args, extraEnv = {}) => new Promise((resolve) => {
  const child = spawn(process.execPath, args, {
    cwd: docs, env: { ...env(), ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe']
  });
  let stdout = '', stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  child.on('error', (error) => resolve({ status: 1, stdout, stderr: stderr + String(error) }));
  child.on('close', (code) => resolve({ status: code === null ? 1 : code, stdout, stderr }));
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

// Start one server and wait until it answers, then run several requests against it before stopping.
async function withServer(command, args, base, options, fn) {
  const child = spawn(command, args, {
    cwd: docs, env: options.env || env(), stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null || child.signalCode !== null) {
        throw new Error('server exited: ' + output.trim());
      }
      try {
        const response = await fetch(base + '/package.json');
        if (response.status < 500) { ready = true; break; }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    if (!ready) throw new Error('server did not answer at ' + base + ': ' + output.trim());
    return await fn({
      get: async (url, fetchOptions = {}) => {
        const response = await fetch(url, fetchOptions);
        return {
          status: response.status,
          type: response.headers.get('content-type') || '',
          location: response.headers.get('location') || '',
          body: await response.text(),
          output
        };
      }
    });
  } finally {
    await stop(child);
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

  const exportOut = path.join(tmp, 'static');
  const target = '/AuroraToasts/dist/auroratoasts.min.css';
  const [min, types, relative, invalid, exported] = await Promise.all([
    runAsync([path.join(docs, 'build-min.mjs'), '--css-only']),
    runAsync([path.join(docs, 'test', 'types.mjs')]),
    runAsync(toastRootProbe, { AURORA_TOASTS: '../shared/AuroraToasts/ToastKit/' }),
    runAsync(toastRootProbe, { AURORA_TOASTS: missing }),
    runAsync([path.join(docs, 'scripts', 'export-toasts.mjs'), '--out', exportOut])
  ]);

  const minCssPath = path.join(docs, 'dist', 'auroradocs.min.css');
  const minCss = fs.existsSync(minCssPath) ? fs.readFileSync(minCssPath, 'utf8') : '';
  const localCss = fs.existsSync(path.join(docs, 'css', 'auroratoasts.min.css'))
    ? fs.readFileSync(path.join(docs, 'css', 'auroratoasts.min.css'), 'utf8') : '';
  check('the CSS build copies and inlines the toast stylesheet from AURORA_TOASTS',
    min.status === 0 && minCss.includes(CSS_CLASS) && localCss.includes(CSS_CLASS),
    'exit ' + min.status + ' ' + (min.stderr || min.stdout).split('\n').slice(0, 3).join(' | '));

  check('the type check reads the toast declarations from AURORA_TOASTS',
    types.status === 0, 'exit ' + types.status + ' ' + (types.stderr || types.stdout).split('\n').slice(-4).join(' | '));

  check('a relative AURORA_TOASTS path resolves from the working folder',
    relative.status === 0 && relative.stdout.trim() === alternate,
    'exit ' + relative.status + ' ' + (relative.stderr || relative.stdout).trim());

  check('an invalid AURORA_TOASTS path fails with a clear message',
    invalid.status !== 0 && /AURORA_TOASTS=.*does not contain auroratoasts\.js/.test(invalid.stderr || ''),
    'exit ' + invalid.status + ' ' + (invalid.stderr || invalid.stdout).trim());

  const blank = run(toastRootProbe, { AURORA_TOASTS: '   ' });
  check('a blank AURORA_TOASTS value fails instead of using the sibling',
    blank.status !== 0 && /AURORA_TOASTS=.*does not contain auroratoasts\.js/.test(blank.stderr || ''),
    'exit ' + blank.status + ' ' + (blank.stderr || blank.stdout).trim());
  const notAFile = path.join(tmp, 'dir-toasts');
  fs.mkdirSync(path.join(notAFile, 'auroratoasts.js'), { recursive: true });
  const directory = run(toastRootProbe, { AURORA_TOASTS: notAFile });
  check('an AURORA_TOASTS folder whose auroratoasts.js is a directory fails',
    directory.status !== 0 && /AURORA_TOASTS=.*does not contain auroratoasts\.js/.test(directory.stderr || ''),
    'exit ' + directory.status + ' ' + (directory.stderr || directory.stdout).trim());

  const exportedRoot = path.join(exportOut, 'AuroraToasts');
  const exportedJs = path.join(exportedRoot, 'dist', 'auroratoasts.min.js');
  const exportedCss = path.join(exportedRoot, 'dist', 'auroratoasts.min.css');
  const exportedFiles = ['LICENSE', 'auroratoasts.css', 'auroratoasts.js', 'auroratoasts.mjs',
    'aurora-toastr.js', 'aurora-toastr.mjs', 'dist/auroratoasts.min.js', 'dist/auroratoasts.min.css',
    'dist/aurora-toastr.min.js'];
  check('the static export copies the public toast files from AURORA_TOASTS',
    exported.status === 0
      && exportedFiles.every((file) => fs.existsSync(path.join(exportedRoot, file)))
      && fs.readFileSync(exportedJs, 'utf8').includes(JS_MARKER)
      && fs.readFileSync(exportedCss, 'utf8').includes(CSS_CLASS),
    'exit ' + exported.status + ' ' + (exported.stderr || exported.stdout).split('\n').slice(0, 3).join(' | '));

  const blockedAncestor = run([path.join(docs, 'scripts', 'export-toasts.mjs'), '--out', path.join(tmp, 'shared')]);
  const blockedInside = run([path.join(docs, 'scripts', 'export-toasts.mjs'), '--out', alternate]);
  check('the static export refuses a destination that overlaps the toast source',
    blockedAncestor.status !== 0 && blockedInside.status !== 0
      && /overlaps the toast source/.test(blockedAncestor.stderr || '')
      && /overlaps the toast source/.test(blockedInside.stderr || '')
      && fs.existsSync(path.join(alternate, 'auroratoasts.js')),
    'exit ' + blockedAncestor.status + '/' + blockedInside.status + ' '
      + (blockedAncestor.stderr || blockedAncestor.stdout).trim());

  const nodePort = await freePort();
  const nodeBase = 'http://127.0.0.1:' + nodePort;
  const nodeServe = [path.join(docs, 'scripts', 'serve.mjs'), '--port', String(nodePort), '--host', '127.0.0.1'];
  const node = await withServer(process.execPath, nodeServe, nodeBase, {}, async (server) => ({
    target: await server.get(nodeBase + target),
    redirect: await server.get(nodeBase + '/AuroraToasts', { redirect: 'manual' }),
    missing: await server.get(nodeBase + '/AuroraToasts/missing.css'),
    dotfile: await server.get(nodeBase + '/.env'),
    modules: await server.get(nodeBase + '/node_modules/axe-core/package.json'),
    symlink: await server.get(nodeBase + '/leak.txt')
  }));
  check('the Node dev server serves /AuroraToasts/ from AURORA_TOASTS',
    node.target.status === 200 && /text\/css/.test(node.target.type) && node.target.body.includes(CSS_CLASS),
    'status ' + node.target.status + ' ' + node.target.output.split('\n').slice(0, 3).join(' | '));
  check('the Node dev server redirects /AuroraToasts to /AuroraToasts/',
    node.redirect.status === 302 && node.redirect.location === '/AuroraToasts/',
    'status ' + node.redirect.status + ' location ' + node.redirect.location);
  check('the Node dev server returns 404 for a missing toast file', node.missing.status === 404,
    'status ' + node.missing.status);
  check('the Node dev server refuses dot files, node_modules and symlinks outside the root',
    node.dotfile.status === 404 && node.modules.status === 404 && node.symlink.status === 404,
    [node.dotfile.status, node.modules.status, node.symlink.status].join(', '));
  const nodeInvalid = await withServer(process.execPath, nodeServe, nodeBase,
    { env: { ...env(), AURORA_TOASTS: missing } },
    async (server) => server.get(nodeBase + target, { redirect: 'manual' }))
    .catch((error) => ({ status: 0, body: String(error), output: '' }));
  check('the Node dev server rejects an invalid AURORA_TOASTS path',
    nodeInvalid.status !== 200 && /AURORA_TOASTS=.*does not contain auroratoasts\.js/.test(nodeInvalid.body + nodeInvalid.output),
    'status ' + nodeInvalid.status + ' ' + String(nodeInvalid.body).slice(0, 160));

  if (spawnSync('php', ['-v'], { encoding: 'utf8' }).status === 0) {
    const phpPort = await freePort();
    const phpBase = 'http://127.0.0.1:' + phpPort;
    const phpArgs = ['-S', '127.0.0.1:' + phpPort, 'scripts/serve.php'];
    const php = await withServer('php', phpArgs, phpBase, {}, async (server) => ({
      target: await server.get(phpBase + target),
      redirect: await server.get(phpBase + '/AuroraToasts', { redirect: 'manual' }),
      missing: await server.get(phpBase + '/AuroraToasts/missing.css'),
      dotfile: await server.get(phpBase + '/.env'),
      modules: await server.get(phpBase + '/node_modules/axe-core/package.json'),
      symlink: await server.get(phpBase + '/leak.txt')
    }));
    check('the PHP dev server serves /AuroraToasts/ from AURORA_TOASTS',
      php.target.status === 200 && /text\/css/.test(php.target.type) && php.target.body.includes(CSS_CLASS),
      'status ' + php.target.status + ' ' + php.target.output.split('\n').slice(0, 3).join(' | '));
    check('the PHP dev server redirects /AuroraToasts to /AuroraToasts/',
      php.redirect.status === 302 && php.redirect.location === '/AuroraToasts/',
      'status ' + php.redirect.status + ' location ' + php.redirect.location);
    check('the PHP dev server returns 404 for a missing toast file', php.missing.status === 404,
      'status ' + php.missing.status);
    check('the PHP dev server refuses dot files, node_modules and symlinks outside the root',
      php.dotfile.status === 404 && php.modules.status === 404 && php.symlink.status === 404,
      [php.dotfile.status, php.modules.status, php.symlink.status].join(', '));
    const phpInvalid = await withServer('php', phpArgs, phpBase,
      { env: { ...env(), AURORA_TOASTS: missing } },
      async (server) => server.get(phpBase + target, { redirect: 'manual' }))
      .catch((error) => ({ status: 0, body: String(error), output: '' }));
    check('the PHP dev server rejects an invalid AURORA_TOASTS path',
      phpInvalid.status === 500 && /AURORA_TOASTS=.*does not contain auroratoasts\.js/.test(phpInvalid.body),
      'status ' + phpInvalid.status + ' ' + phpInvalid.body.slice(0, 160));
    const phpBlank = await withServer('php', phpArgs, phpBase,
      { env: { ...env(), AURORA_TOASTS: '   ' } },
      async (server) => server.get(phpBase + target, { redirect: 'manual' }))
      .catch((error) => ({ status: 0, body: String(error), output: '' }));
    check('the PHP dev server rejects a blank AURORA_TOASTS value',
      phpBlank.status === 500 && /AURORA_TOASTS=.*does not contain auroratoasts\.js/.test(phpBlank.body),
      'status ' + phpBlank.status + ' ' + phpBlank.body.slice(0, 160));
  } else {
    console.log('SKIP  the PHP dev server route (php CLI not found)');
  }
}

try {
  await main();
} catch (error) {
  check('the override check runs to the end', false, error && error.stack ? error.stack : error);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(ok + '/' + total + ' toast override checks pass');
process.exit(ok === total ? 0 : 1);
