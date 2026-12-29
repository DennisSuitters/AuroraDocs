// The package as a bundler sees it.
//
// `test/pack-budget.mjs` checks what ships and `test/package-install.mjs` checks that Node can
// resolve each subpath, but neither proves the two claims a bundler depends on: the `exports` map
// points every plugin at its minified file, and `sideEffects` stops a bare
//
//   import 'auroradocs/plugins/footnotes';
//
// from being tree-shaken away. A plugin exports nothing and registers on a global, so that bare
// import is the documented way to load one; a `sideEffects` glob that does not match the file makes
// a bundler drop it silently and the toolbar button never appears.
//
// The consumer project is a temp folder outside this repository: `npm pack`, install the tarball,
// bundle with the esbuild in this workspace's node_modules, and read the output.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ad-bundle-'));
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + String(detail).slice(0, 400) : ''));
};

try {
  // 1. The tarball, packed into the temp folder so nothing is written to the repository.
  const packOut = execFileSync('npm', ['pack', '--pack-destination', tmp, '--json', '--ignore-scripts'],
    { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024 });
  const tarball = path.join(tmp, JSON.parse(packOut)[0].filename);
  check('npm pack produces a tarball', fs.existsSync(tarball), tarball);

  // 2. A consumer project that installs it. The tarball is a local file, so npm needs no registry
  // for auroradocs itself.
  const consumer = path.join(tmp, 'consumer');
  fs.mkdirSync(consumer);
  fs.writeFileSync(path.join(consumer, 'package.json'),
    JSON.stringify({ name: 'ad-bundle-consumer', private: true, type: 'module' }, null, 2) + '\n');
  let installError = null;
  try {
    execFileSync('npm', ['install', tarball, '--no-audit', '--no-fund', '--ignore-scripts', '--no-package-lock'],
      { cwd: consumer, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 });
  } catch (err) {
    installError = String(err.stdout || err.stderr || err.message).slice(0, 800);
  }
  const installed = path.join(consumer, 'node_modules/auroradocs');
  check('a clean project installs the tarball', fs.existsSync(path.join(installed, 'package.json')), installError);

  // 3. Two entries: the documented load order, and the bare side-effect import on its own.
  fs.mkdirSync(path.join(consumer, 'src'));
  const entry = (name, lines) => {
    const file = path.join(consumer, 'src', name + '.mjs');
    fs.writeFileSync(file, lines.join('\n') + '\n');
    return file;
  };
  const coreThenPlugin = entry('core-then-plugin', [
    "import AuroraDocs from 'auroradocs';",
    "import 'auroradocs/plugins/footnotes';",
    'globalThis.__adBundle = { AuroraDocs, ready: true };'
  ]);
  const pluginOnly = entry('plugin-only', [
    "import 'auroradocs/plugins/footnotes';",
    'globalThis.__adBundle = { pluginOnly: true };'
  ]);
  const blocksOnly = entry('blocks-only', ["import 'auroradocs/plugins/blocks';"]);

  const outdir = path.join(tmp, 'dist');
  const bundle = (entryPoint) => esbuild.build({
    entryPoints: [entryPoint],
    bundle: true,
    format: 'esm',
    platform: 'browser',
    treeShaking: true,
    outdir,
    metafile: true,
    logLevel: 'silent',
    absWorkingDir: consumer
  });

  let coreResult, pluginResult, blocksResult;
  let buildError = null;
  try {
    [coreResult, pluginResult, blocksResult] = [await bundle(coreThenPlugin), await bundle(pluginOnly), await bundle(blocksOnly)];
  } catch (err) {
    buildError = String(err.errors ? err.errors.map((e) => e.text + ' ' + (e.location && e.location.file)).join('; ') : err.message).slice(0, 800);
  }
  check('esbuild bundles the package for the browser', !buildError, buildError);

  const readOutput = (result) => Object.values(result.metafile.outputs)
    .filter((out) => out.entryPoint)
    .map((out) => fs.readFileSync(path.join(outdir, path.basename(out.entryPoint.replace(/\.mjs$/, '.js'))), 'utf8'))
    .join('\n');
  const outputA = coreResult ? readOutput(coreResult) : '';
  const outputB = pluginResult ? readOutput(pluginResult) : '';
  const outputC = blocksResult ? readOutput(blocksResult) : '';

  // The markers are the registration call and the plugin's own name, both only in the plugin file.
  const pluginMarkers = /registerPlugin/.test(outputA) && outputA.includes('aurora-footnotes');
  check('the core + plugin entry keeps the plugin registration', pluginMarkers, outputA.length + ' bytes');
  check('a bare plugin import is not tree-shaken away',
    /registerPlugin/.test(outputB) && outputB.includes('aurora-footnotes'), outputB.length + ' bytes');
  check('a second bare plugin import (blocks) is kept too',
    /registerPlugin/.test(outputC) && outputC.includes('aurora-blocks'), outputC.length + ' bytes');

  // 4. Everything the bundles pulled in comes from the installed package, not from this checkout.
  const inputs = new Set();
  for (const result of [coreResult, pluginResult, blocksResult]) {
    if (result) Object.keys(result.metafile.inputs).forEach((file) => inputs.add(path.resolve(consumer, file)));
  }
  // The entries themselves are inputs too; everything else must come from the installed package.
  const entryDir = path.join(consumer, 'src') + path.sep;
  const outside = [...inputs].filter((file) => !file.startsWith(installed + path.sep) && !file.startsWith(entryDir));
  check('the bundles read only files from the installed package', inputs.size > 0 && outside.length === 0,
    outside.slice(0, 3).join(', '));
  check('a plugin bundle is the installed minified file', [...inputs].some((file) =>
    file === path.join(installed, 'dist/plugins/footnotes/aurora-footnotes.min.js')), [...inputs].join(', '));

  // 5. Every manifest entry must resolve through `exports`, not only the two bundled above.
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/manifest.json'), 'utf8'));
  const entries = (manifest.modules || []).concat(manifest.plugins || []);
  const resolve = createRequire(path.join(consumer, 'package.json'));
  const unresolved = [];
  for (const entryItem of entries) {
    let resolved;
    try { resolved = resolve.resolve('auroradocs/plugins/' + entryItem.name); } catch { unresolved.push(entryItem.name); continue; }
    if (!resolved.startsWith(installed + path.sep)) unresolved.push(entryItem.name + ' -> ' + resolved);
  }
  check('every manifest entry resolves through the package exports', unresolved.length === 0,
    unresolved.slice(0, 5).join(', '));

  // 6. The default export is the global AuroraDocs, so `import AuroraDocs from 'auroradocs'` and
  //    `window.AuroraDocs` are the same object. This is bundled as an IIFE and run in jsdom, the
  //    only way to prove the export is usable rather than merely present in the file.
  const runtimeEntry = entry('runtime', [
    "import AuroraDocs from 'auroradocs';",
    'globalThis.__adDefault = AuroraDocs;'
  ]);
  const runtimeFile = path.join(tmp, 'runtime.iife.js');
  await esbuild.build({
    entryPoints: [runtimeEntry], bundle: true, format: 'iife', platform: 'browser',
    outfile: runtimeFile, logLevel: 'silent', absWorkingDir: consumer
  });
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
  let runtimeError = null;
  try {
    dom.window.eval(fs.readFileSync(runtimeFile, 'utf8'));
  } catch (err) {
    runtimeError = err.message;
  }
  const runtime = dom.window.__adDefault;
  check('the core default export is the window.AuroraDocs object',
    !runtimeError && runtime && typeof runtime.create === 'function' && runtime === dom.window.AuroraDocs,
    runtimeError || (runtime ? 'default export is ' + typeof runtime : 'no default export'));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(ok + '/' + total + ' bundle checks pass');
process.exit(ok === total ? 0 : 1);
