// What `npm pack` would ship: a size and file-count ceiling, and the files that must never be in
// the tarball. The download is part of the product's cost, and nothing else in the suite measures
// it. Limits live in size-budget.json under "pack".
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8')).pack;
let packed;
try {
  const out = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024,
  });
  packed = JSON.parse(out)[0];
} catch (err) {
  console.error('FAIL  npm pack --dry-run did not run');
  console.error(String(err.stdout || err.stderr || err.message).slice(0, 2000));
  process.exit(1);
}

const files = packed.files.map((f) => f.path);
const packedKB = packed.size / 1024;
const unpackedMB = packed.unpackedSize / (1024 * 1024);
const mapKB = packed.files.filter((f) => /\.map$/.test(f.path)).reduce((n, f) => n + f.size, 0) / 1024;

// The packed ceiling is derived from the unpacked cap and the pack's own compression ratio, so a
// change in contents moves it instead of someone editing a byte count.
const packedCeilingKB = budget.maxUnpackedMB * 1024 * budget.maxPackedRatio;
const packedRatio = packed.size / packed.unpackedSize;
check('the tarball stays under the ' + packedCeilingKB.toFixed(0) + ' KB its unpacked cap allows',
  packedKB <= packedCeilingKB, packedKB.toFixed(0) + ' KB packed, ' + unpackedMB.toFixed(1) + ' MB unpacked');
check('the tarball compresses to at most ' + budget.maxPackedRatio + ' of its unpacked size',
  packedRatio <= budget.maxPackedRatio, packedRatio.toFixed(3) + ' ratio');
// The derived ceiling is only as tight as the ratio it is made of. A ratio left far above what the
// tree compresses to is storage for future prose, not a limit, so it may only be this much looser.
const ratioSlack = budget.maxPackedRatio - packedRatio;
check('the compression limit sits at most ' + budget.maxRatioSlack + ' above the measured ratio',
  ratioSlack <= budget.maxRatioSlack,
  packedRatio.toFixed(3) + ' measured, ' + ratioSlack.toFixed(3) + ' of slack'
  + (ratioSlack > budget.maxRatioSlack ? ' — lower maxPackedRatio to the measured ratio plus a margin' : ''));
check('the unpacked package stays under ' + budget.maxUnpackedMB + ' MB', unpackedMB <= budget.maxUnpackedMB,
  unpackedMB.toFixed(1) + ' MB unpacked');
check('source maps stay under ' + budget.maxMapKB + ' KB', mapKB <= budget.maxMapKB,
  mapKB.toFixed(0) + ' KB across ' + packed.files.filter((f) => /\.map$/.test(f.path)).length + ' maps');
check('the tarball stays under ' + budget.maxFiles + ' files', files.length <= budget.maxFiles, files.length + ' files');

// A plugin file registers on a global instead of exporting anything, so a bundler may only keep a
// bare `import 'auroradocs/plugins/search'` when the package declares the side effect. The patterns
// are checked against every shipped plugin file, not against a string: a plugin lives one folder
// deeper (plugins/footnotes/aurora-footnotes.js), so `plugins/*` would not cover a single one.
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const sideEffects = Array.isArray(pkg.sideEffects) ? pkg.sideEffects : [];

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

const shippedPlugins = files.filter((file) => file.startsWith('plugins/'));
const sideEffectPatterns = sideEffects.map(globToRegExp);
const uncovered = shippedPlugins.filter((file) => !sideEffectPatterns.some((re) => re.test(file)));
check('every shipped plugin file is covered by the sideEffects patterns', uncovered.length === 0,
  uncovered.slice(0, 5).join(', ') + (uncovered.length > 5 ? ' +' + (uncovered.length - 5) : ''));
check('the sideEffects patterns use a glob that reaches a plugin file',
  globToRegExp('plugins/*').test('plugins/manifest.json') &&
  !globToRegExp('plugins/*').test('plugins/footnotes/aurora-footnotes.js') &&
  sideEffects.some((glob) => globToRegExp(glob).test('plugins/footnotes/aurora-footnotes.js')),
  JSON.stringify(sideEffects));
check('the sideEffects patterns do not swallow unrelated files',
  !sideEffectPatterns.some((re) => re.test('src/aurora-ui.js') || re.test('package.json')),
  JSON.stringify(sideEffects));
check('the registry and schema ship with the plugins',
  files.includes('plugins/registry.json') && files.includes('plugins/manifest.schema.json'),
  'registry: ' + files.includes('plugins/registry.json') + ', schema: ' + files.includes('plugins/manifest.schema.json'));
check('the package contains the editor and its types',
  ['package.json', 'index.d.ts', 'dist/auroradocs.min.js', 'plugins/manifest.json'].every((f) => files.includes(f)),
  files.filter((f) => ['package.json', 'index.d.ts', 'dist/auroradocs.min.js', 'plugins/manifest.json'].includes(f)).join(', '));
check('the package does not contain tests, the built site or dependencies',
  !files.some((f) => /^(test|site|node_modules)\//.test(f)), files.filter((f) => /^(test|site|node_modules)\//.test(f)).slice(0, 5).join(', '));
check('the package ships no generated demo pages',
  !files.some((f) => /^plugins\/[^/]+\/index\.html$/.test(f)),
  files.filter((f) => /^plugins\/[^/]+\/index\.html$/.test(f)).length + ' demo pages in the tarball');
check('the package ships the manifest schema and the plugin skeleton',
  ['plugins/manifest.schema.json', 'plugins/_template/plugin.js'].every((f) => files.includes(f)),
  ['plugins/manifest.schema.json', 'plugins/_template/plugin.js'].filter((f) => !files.includes(f)).join(', '));
const chunkListing = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'plugin-chunks.json'), 'utf8'));
const chunkFiles = chunkListing
  .flatMap((chunk) => ['plugins/' + chunk.file, 'dist/plugins/' + chunk.file.replace(/\.js$/, '.min.js')]);
check('the package ships both lazy plugin chunks and their minified copies',
  chunkFiles.length === 4 && chunkFiles.every((f) => files.includes(f)),
  chunkFiles.filter((f) => !files.includes(f)).join(', ') || chunkFiles.join(', '));
const distRuntime = [
  'dist/plugins/manifest.json', 'dist/plugins/registry.json',
  'dist/plugins/templates/content/index.json', 'dist/icons/sprite.svg', 'dist/lang/en.json'
];
check('the package includes the complete dist runtime',
  distRuntime.every((f) => files.includes(f)),
  distRuntime.filter((f) => !files.includes(f)).join(', '));
check('the package does not contain size tooling',
  !files.some((f) => /^(size-budget|size-baseline|size-history)/.test(f)),
  files.filter((f) => /^(size-budget|size-baseline|size-history)/.test(f)).join(', '));

console.log(ok + '/' + total + ' package checks pass');
process.exit(ok === total ? 0 : 1);
