#!/usr/bin/env node
// Minifies the distribution in dist/ and every plugin:
//   dist/auroradocs.js              -> dist/auroradocs.min.js  (+ .map)
//   css/auroradocs.css              -> dist/auroradocs.min.css (+ .map)
//   plugins/x/aurora-x.js           -> dist/plugins/x/aurora-x.min.js
//
// The core ships readable, minified, and as a bundle-free ES module (dist/auroradocs.esm.js,
// written by build-core.js); plugins stay separate add-ons, each with a minified twin. The
// distribution mirrors the minified plugin files (including lazy chunks), each plugin's runtime
// assets, the final icons/ folder and the lang/ folder under dist/ so dist/ is self-contained.
//
// Usage:
//   node build-core.js && node build-min.mjs           build
//   node build-min.mjs --check                         compare without writing (CI)
//   node build-min.mjs --sizes                         print a Markdown size table
//   node build-min.mjs --css-only                      build the stylesheet target only (tests)
//
// Minifier: esbuild, a devDependency. Run `npm install` once.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, unlinkSync, cpSync, rmSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { build as esbuild } from 'esbuild';
import { minify } from 'terser';
import { writeStamp } from './scripts/build-stamp.mjs';
import { toastPath } from './scripts/toasts-project.mjs';
import { pluginFiles, pluginAssetFiles, pluginReadableFiles } from './scripts/plugin-files.mjs';
import { PLUGIN_DIR, DIST_PLUGIN_DIR, sourcePluginPath, runtimePluginPath, minPluginPath } from './scripts/plugin-paths.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const DIST = join(ROOT, 'dist');
const PLUGINS = join(ROOT, PLUGIN_DIR);
const CORE = join(DIST, 'auroradocs.js');
const CSS = join(ROOT, 'css', 'auroradocs.css');
const TOASTS_CSS = join(ROOT, 'css', 'auroratoasts.min.css');
const CHUNKS = JSON.parse(readFileSync(join(ROOT, 'scripts', 'plugin-chunks.json'), 'utf8'));
const ARGS = process.argv.slice(2);
const CHECK = ARGS.includes('--check');
const SIZES = ARGS.includes('--sizes');
const CSS_ONLY = ARGS.includes('--css-only');

for (const f of [CORE, CSS]) {
  if (!existsSync(f)) { console.error('build-min: missing ' + f + ' (run build-core.js first)'); process.exit(1); }
}

function targets() {
  const list = [
    { input: 'dist/auroradocs.js', out: 'dist/auroradocs.min.js', loader: 'js', map: true },
    { input: 'dist/auroradocs.lite.js', out: 'dist/auroradocs.lite.min.js', loader: 'js', map: true },
    { input: 'dist/auroradocs.full.js', out: 'dist/auroradocs.full.min.js', loader: 'js', map: true },
    { input: 'css/auroradocs.css', out: 'dist/auroradocs.min.css', loader: 'css', map: true },
  ];
  if (CSS_ONLY) return list.filter((t) => t.loader === 'css');
  // Only shipped plugins are minified: aurora-*.js inside a plugin folder. Files starting with _
  // (the plugin template) and the generated demo pages are not part of the runtime files.
  for (const f of pluginFiles(ROOT)) {
    list.push({ input: sourcePluginPath(f), out: minPluginPath(f), loader: 'js', map: false });
  }
  // Lazy chunks are not manifest plugins, but they are shipped code: the minified plugin loads
  // its minified twin when it needs the chunk.
  for (const chunk of CHUNKS) {
    const file = sourcePluginPath(chunk.file);
    if (existsSync(join(ROOT, file))) {
      list.push({ input: file, out: minPluginPath(chunk.file), loader: 'js', map: false });
    }
  }
  return list;
}

// Paths stay relative to the project root, so source maps are the same on every machine.
// `outOverride` is used by --check to build in a scratch copy first.
//
// CSS stays on esbuild. JavaScript goes through terser: its compressor finds about 3 KB of brotli
// in the core that esbuild's --minify leaves behind, and that is the room the next change may use.
async function build(t, cwd = ROOT, outOverride) {
  const out = outOverride || t.out;
  const target = join(cwd, out);
  mkdirSync(dirname(target), { recursive: true });
  if (t.loader === 'css') {
    // Bundle to inline the local copy of the built toast stylesheet imported by css/auroradocs.css.
    const result = await esbuild({
      absWorkingDir: cwd,
      entryPoints: [t.input],
      bundle: true,
      minify: true,
      write: false,
      outfile: out,
      sourcemap: t.map ? 'external' : false,
      logLevel: 'warning'
    });
    const code = result.outputFiles.find((file) => !file.path.endsWith('.map'));
    const map = result.outputFiles.find((file) => file.path.endsWith('.map'));
    writeFileSync(target, code.contents);
    if (t.map && map) writeFileSync(target + '.map', map.contents);
    return Buffer.from(code.contents);
  }
  const result = await minify({ [t.input]: readFileSync(join(cwd, t.input), 'utf8') }, {
    compress: { passes: 3 },
    mangle: true,
    format: { comments: false },
    // No `url`: the map is shipped beside the file, but the minified artifact must not end in a
    // sourceMappingURL comment (test/dist-determinism.mjs keeps shipped files free of one).
    sourceMap: t.map ? { filename: basename(out) } : false
  });
  writeFileSync(target, result.code);
  if (t.map) writeFileSync(target + '.map', result.map);
  return Buffer.from(result.code);
}

const kb = n => (n / 1024).toFixed(1) + ' KB';

if (SIZES) {
  const rows = targets().filter(t => t.input.endsWith('.js') && t.input.startsWith(PLUGIN_DIR + '/'));
  console.log('| Plugin | Source | Minified |');
  console.log('| --- | --- | --- |');
  for (const t of rows) {
    const min = t.out;
    console.log('| `' + t.input.replace(PLUGIN_DIR + '/', '') + '` | ' + kb(statSize(t.input)) + ' | '
      + (existsSync(join(ROOT, min)) ? kb(statSize(min)) : 'not built') + ' |');
  }
  process.exit(0);
}

function statSize(rel) { return existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel)).length : 0; }

/** Files under a folder, relative to it, with forward slashes. */
function filesUnder(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const abs = join(dir, entry.name);
    return entry.isDirectory()
      ? filesUnder(abs).map((rel) => entry.name + '/' + rel)
      : [entry.name];
  }).sort();
}

/** Minified copies left beside plugin sources by older builds, relative to the project root. */
function legacyMinFiles() {
  const out = [];
  const walk = (dir, base) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const rel = base ? base + '/' + entry.name : entry.name;
      if (entry.isDirectory()) walk(join(dir, entry.name), rel);
      else if (/\.min\.js$/.test(entry.name)) out.push(PLUGIN_DIR + '/' + rel);
    }
  };
  walk(PLUGINS, '');
  return out.sort();
}

/** Source and dist destination for every runtime file mirrored by the build. */
function runtimeCopies() {
  const copies = pluginAssetFiles(ROOT).concat(pluginReadableFiles(ROOT)).map((rel) => ({
    srcRel: sourcePluginPath(rel),
    destRel: runtimePluginPath(rel)
  }));
  for (const dir of ['icons', 'lang']) {
    for (const rel of filesUnder(join(ROOT, dir))) {
      copies.push({ srcRel: dir + '/' + rel, destRel: 'dist/' + dir + '/' + rel });
    }
  }
  return copies.sort((a, b) => (a.destRel < b.destRel ? -1 : a.destRel > b.destRel ? 1 : 0));
}

const toastCss = toastPath('dist', 'auroratoasts.min.css');
if (!existsSync(toastCss)) {
  console.error('build-min: missing ' + toastCss + ' (run npm run build in AuroraToasts)');
  process.exit(1);
}

if (CHECK) {
  // Build into a scratch copy laid out the same way, so map sources and sourceMappingURL
  // comments are byte-identical to a real build, then compare.
  const scratchRoot = join(tmpdir(), 'auroradocs-buildmin-' + process.pid);
  const scratch = join(scratchRoot, 'AuroraDocs');
  rmSync(scratchRoot, { recursive: true, force: true });
  mkdirSync(scratch, { recursive: true });
  let stale = 0;
  if (!existsSync(TOASTS_CSS) || !readFileSync(TOASTS_CSS).equals(readFileSync(toastCss))) {
    console.error((existsSync(TOASTS_CSS) ? 'stale' : 'missing') + ': css/auroratoasts.min.css');
    stale++;
  }
  const all = targets();
  for (const t of all) {
    const target = join(scratch, t.input);
    mkdirSync(dirname(target), { recursive: true });
    cpSync(join(ROOT, t.input), target, { recursive: true });
  }
  const scratchToastsCss = join(scratch, 'css', 'auroratoasts.min.css');
  if (existsSync(TOASTS_CSS)) cpSync(TOASTS_CSS, scratchToastsCss);
  else cpSync(toastCss, scratchToastsCss);
  try {
    for (const t of all) {
      const expected = await build(t, scratch);
      const real = join(ROOT, t.out);
      if (!existsSync(real) || !readFileSync(real).equals(expected)) {
        console.error((existsSync(real) ? 'stale' : 'missing') + ': ' + t.out);
        stale++;
      }
      if (t.map) {
        const map = join(ROOT, t.out + '.map');
        const expectedMap = join(scratch, t.out + '.map');
        if (!existsSync(map) || !existsSync(expectedMap) || !readFileSync(map).equals(readFileSync(expectedMap))) {
          console.error((existsSync(map) ? 'stale' : 'missing') + ': ' + t.out + '.map');
          stale++;
        }
      }
    }
    const copies = runtimeCopies();
    const expectedMirror = new Set(copies.map((c) => c.destRel));
    for (const t of all) if (t.out.startsWith(DIST_PLUGIN_DIR + '/')) expectedMirror.add(t.out);
    for (const copy of copies) {
      const src = join(ROOT, copy.srcRel);
      const dest = join(ROOT, copy.destRel);
      if (!existsSync(dest) || !readFileSync(dest).equals(readFileSync(src))) {
        console.error((existsSync(dest) ? 'stale' : 'missing') + ': ' + copy.destRel);
        stale++;
      }
    }
    for (const dir of [DIST_PLUGIN_DIR, 'dist/icons', 'dist/lang']) {
      for (const rel of filesUnder(join(ROOT, dir))) {
        const destRel = dir + '/' + rel;
        if (!expectedMirror.has(destRel)) {
          console.error('unexpected: ' + destRel);
          stale++;
        }
      }
    }
    for (const rel of legacyMinFiles()) {
      console.error('legacy: ' + rel);
      stale++;
    }
  } finally {
    rmSync(scratchRoot, { recursive: true, force: true });
  }
  if (stale) {
    console.error('build-min: ' + stale + ' output(s) out of date; run npm run build');
    process.exit(1);
  }
  console.log('build-min: ' + all.length + ' targets are current');
  process.exit(0);
}

// Normal build.
mkdirSync(DIST, { recursive: true });
cpSync(toastCss, TOASTS_CSS);
if (!CSS_ONLY) {
  for (const dir of ['plugins', 'icons', 'lang']) {
    rmSync(join(DIST, dir), { recursive: true, force: true });
  }
}
let jsBytes = 0, cssBytes = 0, pluginCount = 0, pluginBytes = 0;
for (const t of targets()) {
  const out = await build(t);
  if (t.input === 'dist/auroradocs.js') jsBytes = out.length;
  else if (t.input === 'css/auroradocs.css') cssBytes = out.length;
  else if (t.input.startsWith(PLUGIN_DIR + '/')) {
    pluginCount++; pluginBytes += out.length;
  }
}

let assetCount = 0, assetBytes = 0;
if (!CSS_ONLY) {
  for (const copy of runtimeCopies()) {
    const src = join(ROOT, copy.srcRel);
    const dest = join(ROOT, copy.destRel);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(src, dest);
    assetCount++;
    assetBytes += readFileSync(src).length;
  }

  // Older builds wrote minified copies beside the plugin sources; those copies are generated only
  // under dist/plugins/ now. Remove any old copy so the source folders stay clean.
  for (const rel of legacyMinFiles()) {
    unlinkSync(join(ROOT, rel));
    console.log('build-min: removed legacy ' + rel);
  }

  // Files earlier builds produced and this one does not: remove them so dist/ shows exactly
  // what ships.
  for (const stale of ['auroradocs.bundle.js', 'auroradocs.min.combined.js']) {
    const f = join(DIST, stale);
    if (existsSync(f)) { unlinkSync(f); console.log('build-min: removed stale ' + stale); }
  }

  writeStamp();
}

console.log('build-min: js ' + kb(jsBytes) + ', css ' + kb(cssBytes)
  + ', plugins ' + pluginCount + ' (' + kb(pluginBytes) + ')'
  + (CSS_ONLY ? '' : ', runtime ' + assetCount + ' files (' + kb(assetBytes) + ')'));
