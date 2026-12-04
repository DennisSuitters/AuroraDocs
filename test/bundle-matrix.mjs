// The package across bundlers and output formats.
//
// `test/bundle-esbuild.mjs` proves the esbuild path and `test/pack-budget.mjs` proves what ships.
// This check is the matrix around them: the documented entry (the core plus a bare plugin import)
// bundled as ESM, CommonJS and an IIFE; every bundler that happens to be installed; the `exports`
// conditions for `import` and `require`; and the `sideEffects` globs that keep a bare plugin import
// from being tree-shaken. A plugin exports nothing and registers on a global, so a bundler that
// drops it is silent: the toolbar button simply never appears.
//
// A bundler that is not installed is a SKIP line, not a failure: this must pass in a checkout with
// only the declared dev dependencies.
//
// The consumer project is a temp folder outside this repository: `npm pack`, install the tarball,
// bundle from the installed copy, and read the output.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ad-matrix-'));
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + String(detail).slice(0, 400) : ''));
};
const skip = (name, reason) => console.log('SKIP ' + name + '  ' + reason);

/**
 * The bundlers' glob rules (webpack uses glob-to-regexp, esbuild documents the same): `*` stops at
 * a `/`, `**` crosses directories, and a pattern with no `/` is matched at any depth.
 */
const globToRegExp = (glob) => {
  const pattern = glob.includes('/') ? glob : '**/' + glob;
  let source = '';
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i];
    if (char === '*') {
      if (pattern[i + 1] === '*') {
        source += '.*';
        i++;
        if (pattern[i + 1] === '/') i++; // `**/` also matches zero segments
      } else {
        source += '[^/]*';
      }
    } else if (char === '?') {
      source += '[^/]';
    } else {
      source += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp('^' + source + '$');
};

/** Every file under a folder, as paths relative to the project root. */
const walk = (dir, base = '') => fs.readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
  const rel = base ? base + '/' + item.name : item.name;
  if (item.name === 'index.html') return []; // a generated demo page, deliberately not shipped
  return item.isDirectory() ? walk(path.join(dir, item.name), rel) : ['plugins/' + rel];
});

const hasMarker = (text, plugin) => /registerPlugin/.test(text) && text.includes(plugin);

try {
  // 1. The tarball.
  const packOut = execFileSync('npm', ['pack', '--pack-destination', tmp, '--json', '--ignore-scripts'],
    { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024 });
  const tarball = path.join(tmp, JSON.parse(packOut)[0].filename);
  check('npm pack produces a tarball', fs.existsSync(tarball), tarball);

  // 2. A consumer project that installs it.
  const consumer = path.join(tmp, 'consumer');
  fs.mkdirSync(consumer);
  fs.writeFileSync(path.join(consumer, 'package.json'),
    JSON.stringify({ name: 'ad-matrix-consumer', private: true, type: 'module' }, null, 2) + '\n');
  let installError = null;
  try {
    execFileSync('npm', ['install', tarball, '--no-audit', '--no-fund', '--ignore-scripts', '--no-package-lock'],
      { cwd: consumer, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 });
  } catch (err) {
    installError = String(err.stdout || err.stderr || err.message).slice(0, 800);
  }
  const installed = path.join(consumer, 'node_modules/auroradocs');
  check('a clean project installs the tarball', fs.existsSync(path.join(installed, 'package.json')), installError);
  const installedPkg = JSON.parse(fs.readFileSync(path.join(installed, 'package.json'), 'utf8'));

  // 3. Export conditions. `require` is createRequire; `import` has its own condition, so it is
  //    resolved by a Node process whose module URL sits in the consumer project.
  const requireFromConsumer = createRequire(path.join(consumer, 'package.json'));
  let required = null, requireError = null;
  try { required = requireFromConsumer.resolve('auroradocs'); } catch (err) { requireError = err.message; }
  check('the require condition resolves to dist/auroradocs.js',
    required === path.join(installed, 'dist/auroradocs.js'),
    requireError || required);
  let imported = null, importError = null;
  try {
    imported = execFileSync(process.execPath,
      ['--input-type=module', '--eval', "process.stdout.write(import.meta.resolve('auroradocs'))"],
      { cwd: consumer, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (err) {
    importError = String(err.stdout || err.stderr || err.message).slice(0, 400);
  }
  check('the import condition resolves to dist/auroradocs.esm.js',
    imported === pathToFileURL(path.join(installed, 'dist/auroradocs.esm.js')).href,
    importError || imported);

  // Every manifest entry has to be reachable through the subpath exports, not only the two the
  // bundles below use. This is the resolve a consumer's bare import performs.
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/manifest.json'), 'utf8'));
  const entries = (manifest.modules || []).concat(manifest.plugins || []);
  const unresolved = [];
  for (const entry of entries) {
    let resolved;
    try { resolved = requireFromConsumer.resolve('auroradocs/plugins/' + entry.name); }
    catch { unresolved.push(entry.name); continue; }
    if (!resolved.startsWith(installed + path.sep)) unresolved.push(entry.name + ' -> ' + resolved);
  }
  check('every manifest entry resolves through the subpath exports', unresolved.length === 0,
    unresolved.slice(0, 5).join(', '));

  // 4. sideEffects. A bare `import 'auroradocs/plugins/footnotes'` is the documented way to load a
  //    plugin, so every shipped plugin file has to be covered by the package's globs.
  const patterns = (Array.isArray(installedPkg.sideEffects) ? installedPkg.sideEffects : []).map(globToRegExp);
  const pluginFiles = walk(path.join(ROOT, 'plugins'));
  const uncovered = pluginFiles.filter((file) => !patterns.some((re) => re.test(file)));
  check('every plugin file is covered by the sideEffects globs', pluginFiles.length > 0 && uncovered.length === 0,
    uncovered.slice(0, 5).join(', '));
  check('the sideEffects globs reach a nested plugin file and do not swallow the package',
    patterns.some((re) => re.test('plugins/footnotes/aurora-footnotes.js')) &&
    !patterns.some((re) => re.test('package.json') || re.test('index.d.ts')),
    JSON.stringify(installedPkg.sideEffects));

  // 5. The documented entry: the core default import plus one bare plugin import.
  fs.mkdirSync(path.join(consumer, 'src'));
  const entryFile = path.join(consumer, 'src', 'entry.mjs');
  fs.writeFileSync(entryFile, [
    "import AuroraDocs from 'auroradocs';",
    "import 'auroradocs/plugins/footnotes';",
    'globalThis.__adMatrix = { AuroraDocs, ready: true };'
  ].join('\n') + '\n');
  const outdir = path.join(tmp, 'dist');
  const formats = ['esm', 'cjs', 'iife'];
  for (const format of formats) {
    const outfile = path.join(outdir, format === 'esm' ? 'bundle.mjs' : format === 'cjs' ? 'bundle.cjs' : 'bundle.js');
    let body = '', buildError = null;
    try {
      await esbuild.build({
        entryPoints: [entryFile], bundle: true, format, platform: 'browser', treeShaking: true,
        outfile, logLevel: 'silent', absWorkingDir: consumer
      });
      body = fs.readFileSync(outfile, 'utf8');
    } catch (err) {
      buildError = String(err.errors ? err.errors.map((e) => e.text).join('; ') : err.message).slice(0, 500);
    }
    check('esbuild (' + format + ') keeps the core and the plugin registration',
      !buildError && hasMarker(body, 'aurora-footnotes') && /AuroraDocs/.test(body) && body.length > 10000,
      buildError || body.length + ' bytes');
  }

  // 6. Every bundler that is installed. A missing one is skipped, never failed; one that runs but
  //    drops the plugin is a real failure.
  const bundlerEntry = entryFile;
  const runBundler = async (name, build) => {
    const outfile = path.join(tmp, 'dist', 'bundler-' + name + '.js');
    try {
      await build(outfile);
      const body = fs.readFileSync(outfile, 'utf8');
      check(name + ' keeps the core and the plugin registration',
        hasMarker(body, 'aurora-footnotes') && /AuroraDocs/.test(body), body.length + ' bytes');
    } catch (err) {
      const missing = err && (err.code === 'ERR_MODULE_NOT_FOUND' || err.code === 'MODULE_NOT_FOUND');
      if (missing && String(err.message).includes(name)) skip(name, 'not installed in this workspace');
      else check(name + ' keeps the core and the plugin registration', false,
        String(err && err.message ? err.message : err).slice(0, 500));
    }
  };

  let webpack;
  try { webpack = (await import('webpack')).default; } catch { /* not installed */ }
  if (webpack) {
    await runBundler('webpack', (outfile) => new Promise((resolve, reject) => {
      webpack({
        mode: 'none', target: 'web', context: consumer, entry: bundlerEntry,
        output: { path: path.dirname(outfile), filename: path.basename(outfile) },
        resolve: { modules: [path.join(consumer, 'node_modules'), 'node_modules'] },
        optimization: { minimize: false }
      }, (err, stats) => {
        if (err) return reject(err);
        if (stats && stats.hasErrors()) return reject(new Error(stats.toJson().errors.map((e) => e.message).join('; ')));
        resolve();
      });
    }));
  } else skip('webpack', 'not installed in this workspace');

  let vite;
  try { vite = await import('vite'); } catch { /* not installed */ }
  if (vite) {
    await runBundler('vite', async (outfile) => {
      await vite.build({
        root: consumer, logLevel: 'silent', build: {
          outDir: path.dirname(outfile), emptyOutDir: false, minify: false,
          lib: { entry: bundlerEntry, formats: ['es'], fileName: () => path.basename(outfile) }
        }
      });
    });
  } else skip('vite', 'not installed in this workspace');

  let rollup;
  try { rollup = await import('rollup'); } catch { /* not installed */ }
  if (rollup) {
    await runBundler('rollup', async (outfile) => {
      // Rollup resolves neither bare specifiers nor node_modules on its own. This tiny resolver is
      // enough to point the two package specifiers at the installed files, with no extra plugin.
      const resolver = {
        name: 'auroradocs-installed',
        resolveId(source) {
          if (source === 'auroradocs') return path.join(installed, 'dist/auroradocs.esm.js');
          if (source.startsWith('auroradocs/plugins/')) {
            try { return requireFromConsumer.resolve(source); } catch { return null; }
          }
          return null;
        }
      };
      const bundle = await rollup.rollup({ input: bundlerEntry, plugins: [resolver], onwarn() {} });
      await bundle.write({ file: outfile, format: 'es' });
      await bundle.close();
    });
  } else skip('rollup', 'not installed in this workspace');

  // 7. The dist files themselves. A non-esbuild bundler reads these formats, so the ESM file must be
  //    genuine ESM and the classic file must carry no module syntax of either kind.
  const esm = fs.readFileSync(path.join(installed, 'dist/auroradocs.esm.js'), 'utf8');
  const classic = fs.readFileSync(path.join(installed, 'dist/auroradocs.js'), 'utf8');
  const esmOk = /^\s*export\s+default\s/m.test(esm) && /^\s*export\s+\{/m.test(esm);
  check('dist/auroradocs.esm.js is genuine ESM with a default export', esmOk,
    esmOk ? 'named and default exports' : 'no export default and named export');
  const classicClean = !/^\s*(?:import|export)\s/m.test(classic);
  check('dist/auroradocs.js has no top-level import or export', classicClean,
    classicClean ? 'classic script' : (classic.match(/^\s*(?:import|export)\s.*/m) || [''])[0].slice(0, 120));
  const classicIife = /\(function\s*\(\s*global\s*\)/.test(classic) && /AuroraDocs/.test(classic);
  check('dist/auroradocs.js is a classic script that assigns the global', classicIife,
    classicIife ? 'IIFE assigns window.AuroraDocs' : 'no IIFE wrapper found');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(ok + '/' + total + ' matrix checks pass');
process.exit(ok === total ? 0 : 1);
