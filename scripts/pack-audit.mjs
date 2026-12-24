#!/usr/bin/env node
// Publish audit: what `npm pack` would ship, checked against what the package promises.
//
// This is a dependency-free stand-in for publint/attw: it reads the dry-run tarball listing and
// verifies the entry points, every `exports` target, the manifest's plugin files and the registry's
// content files are really in the tarball; that tests, dependencies, environment files, stray
// screenshots and generated demo pages are not; that no path is absolute; that the sizes are within
// the package budget; and that the two dist formats say what they claim (ESM has no `require(`,
// the classic script has no top-level module syntax).
//
//   node scripts/pack-audit.mjs          human-readable PASS/FAIL lines
//   node scripts/pack-audit.mjs --json   one JSON object on stdout
//
// Exits 1 when any check fails.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JSON_OUT = process.argv.includes('--json');
const results = [];
const record = (name, pass, detail = '') => {
  results.push({ name, pass, detail: String(detail) });
  if (!JSON_OUT) console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + String(detail).slice(0, 400) : ''));
};
const fail = (name, detail) => record(name, false, detail);
const done = (extra = {}) => {
  const passed = results.filter((r) => r.pass).length;
  const failed = results.length - passed;
  if (JSON_OUT) {
    console.log(JSON.stringify({ ok: failed === 0, total: results.length, passed, failed, checks: results, ...extra }, null, 2));
  } else {
    console.log(passed + '/' + results.length + ' publish checks pass');
    if (failed) console.log(failed + ' check(s) failed');
  }
  process.exit(failed === 0 ? 0 : 1);
};

/* ---------- the tarball listing ---------- */

let packed;
try {
  const out = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024
  });
  packed = JSON.parse(out)[0];
} catch (err) {
  fail('npm pack --dry-run runs', String(err.stdout || err.stderr || err.message).slice(0, 600));
  done();
}

const files = packed.files.map((f) => f.path.replace(/\\/g, '/'));
const shipped = new Set(files);
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8')).pack;
const has = (rel) => shipped.has(String(rel).replace(/^\.\//, ''));

/* ---------- entry points ---------- */

const ENTRY_FIELDS = ['main', 'module', 'types', 'style', 'unpkg', 'jsdelivr'];
const missingEntries = ENTRY_FIELDS.filter((field) => typeof pkg[field] === 'string' && !has(pkg[field]));
record('every package entry point is in the tarball', missingEntries.length === 0,
  missingEntries.map((f) => f + ': ' + pkg[f]).join(', ') || ENTRY_FIELDS.map((f) => pkg[f]).join(', '));

/* ---------- the exports map ---------- */

// A condition object nests; a pattern target ends in `*` and stands for the files it matches.
const exportTargets = [];
const exportPatterns = [];
const walkExports = (value) => {
  if (typeof value === 'string') {
    if (value.includes('*')) exportPatterns.push(value);
    else if (value.startsWith('./')) exportTargets.push(value.slice(2));
    return;
  }
  if (value && typeof value === 'object') Object.values(value).forEach(walkExports);
};
walkExports(pkg.exports || {});
const missingTargets = exportTargets.filter((target) => !has(target));
record('every exports target is in the tarball', missingTargets.length === 0,
  missingTargets.slice(0, 8).join(', ') || exportTargets.length + ' targets');
const unmatchedPatterns = exportPatterns.filter((pattern) => {
  const prefix = pattern.slice(2).replace(/\*.*$/, '');
  return !files.some((file) => file.startsWith(prefix));
});
record('every exports pattern matches a shipped file', unmatchedPatterns.length === 0,
  unmatchedPatterns.join(', ') || exportPatterns.length + ' patterns');

const rootExport = (pkg.exports && pkg.exports['.']) || {};
record('the root export separates the import, require and types conditions',
  /auroradocs\.esm\.js$/.test(String(rootExport.import)) &&
  /auroradocs\.js$/.test(String(rootExport.require)) &&
  /index\.d\.ts$/.test(String(rootExport.types)),
  JSON.stringify(rootExport));

/* ---------- where the package says it lives ---------- */

// The registry, and every client that renders a package page, reads these, so a value that is not
// a URL is invisible until somebody clicks it. Whether they exist at all is a policy question
// (test/version.mjs owns the homepage); a value that is present and wrong is a bug.
function repositoryUrl(value) {
  if (typeof value === 'string') {
    const shorthand = /^(?:github|gitlab|bitbucket):([^/]+)\/(.+?)(?:#.*)?$/.exec(value);
    if (shorthand) return 'https://' + shorthand[1] + '.com/' + shorthand[2].replace(/\.git$/, '');
    return value.replace(/^git\+/, '').replace(/\.git$/, '');
  }
  if (value && typeof value === 'object') return repositoryUrl(value.url);
  return null;
}
const httpsUrl = (value) => typeof value === 'string' && /^https:\/\/[^\s]+$/.test(value);

if (pkg.homepage !== undefined) {
  record('package.json homepage is an https URL', httpsUrl(pkg.homepage), pkg.homepage);
}
const repoUrl = pkg.repository === undefined ? null : repositoryUrl(pkg.repository);
if (pkg.repository !== undefined) {
  record('package.json repository resolves to a web URL', !!repoUrl && /^https?:\/\/[^\s]+$/.test(repoUrl),
    repoUrl || JSON.stringify(pkg.repository));
}
// A homepage on the code host must point at this repository: `github.com/owner/other` is the typo
// that survives review, because the link looks right until it is clicked. A homepage on any other
// host is a documentation site and is not compared.
const CODE_HOSTS = ['github.com', 'gitlab.com', 'bitbucket.org'];
if (repoUrl && httpsUrl(pkg.homepage)) {
  const parse = (url) => {
    try { return new URL(url); } catch { return null; }
  };
  const home = parse(pkg.homepage);
  const repo = parse(repoUrl);
  const host = home && CODE_HOSTS.find((h) => home.hostname === h || home.hostname.endsWith('.' + h));
  if (host) {
    const segments = (url) => url.pathname.split('/').filter(Boolean).slice(0, 2).join('/').replace(/\.git$/, '');
    record('a homepage on the code host points at this repository',
      !!repo && repo.hostname.endsWith(host) && segments(home) === segments(repo),
      pkg.homepage + ' vs ' + repoUrl);
  }
}
if (pkg.bugs !== undefined) {
  const bugs = typeof pkg.bugs === 'string' ? pkg.bugs : pkg.bugs && pkg.bugs.url;
  record('package.json bugs URL is an https URL', httpsUrl(bugs), bugs);
}

/* ---------- plugins, manifest and registry ---------- */

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/manifest.json'), 'utf8'));
const entries = (manifest.modules || []).concat(manifest.plugins || []);
const pluginFiles = [];
for (const entry of entries) {
  pluginFiles.push('plugins/' + entry.file);
  pluginFiles.push('plugins/' + entry.file.replace(/\.js$/, '.min.js'));
}
const missingPlugins = [...new Set(pluginFiles)].filter((file) => !has(file));
record('every manifest source and minified file is shipped', missingPlugins.length === 0,
  missingPlugins.slice(0, 8).join(', ') || entries.length + ' entries');

const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/registry.json'), 'utf8'));
const registryEntries = registry.entries || [];
const registryFiles = [];
for (const entry of registryEntries) {
  if (entry.source && entry.source.name) registryFiles.push('plugins/' + entry.source.name);
  if (entry.min && entry.min.name) registryFiles.push('plugins/' + entry.min.name);
  for (const content of entry.contentFiles || []) {
    if (entry.content && content.name) registryFiles.push('plugins/' + entry.content + '/' + content.name);
  }
}
const missingRegistry = [...new Set(registryFiles)].filter((file) => !has(file));
record('every registry source, minified and content file is shipped', missingRegistry.length === 0,
  missingRegistry.slice(0, 8).join(', ') || registryFiles.length + ' files');
record('the registry covers the manifest', registryEntries.length === entries.length &&
  entries.every((entry) => registryEntries.some((r) => r.name === entry.name)),
  registryEntries.length + ' registry entries for ' + entries.length + ' manifest entries');

/* ---------- files that must never ship ---------- */

const forbidden = [
  [/^(?:test|site|node_modules)\//, 'tests, the built site or dependencies'],
  [/(?:^|\/)node_modules\//, 'dependencies nested in the package'],
  [/(?:^|\/)\.git\//, 'git metadata'],
  [/(?:^|\/)\.env(?:\.|$)/, 'environment files'],
  [/(?:^|\/)\.freebuff\//, 'editor project marker files'],
  [/^plugins\/[^/]+\/index\.html$/, 'generated plugin demo pages'],
  [/^(?:size-budget|size-baseline|size-history|perf-baseline|perf-latest|dist-hashes)/, 'local size and hash tooling'],
  [/(?:^|\/)\.out-|(?:^|\/)test\/\.server-/, 'test logs']
];
for (const [pattern, label] of forbidden) {
  const hits = files.filter((file) => pattern.test(file));
  record('the tarball ships no ' + label, hits.length === 0, hits.slice(0, 5).join(', '));
}

// Documentation screenshots are deliberate; anything else that looks like a screenshot is not.
const strayImages = files.filter((file) => /\.(?:png|jpe?g|gif|webp)$/i.test(file) &&
  !/^docs\/images\//.test(file) && file !== 'docs/screenshot.png');
record('the tarball ships no stray screenshots', strayImages.length === 0, strayImages.slice(0, 5).join(', '));

const absolute = files.filter((file) => /^(?:\/|[A-Za-z]:[\\/])/.test(file) || file.split('/').includes('..'));
record('every tarball path is relative and inside the package', absolute.length === 0, absolute.slice(0, 5).join(', '));

/* ---------- size ---------- */

const packedKB = packed.size / 1024;
const unpackedMB = packed.unpackedSize / (1024 * 1024);
const mapKB = packed.files.filter((f) => /\.map$/.test(f.path)).reduce((n, f) => n + f.size, 0) / 1024;
const largest = packed.files.slice().sort((a, b) => b.size - a.size)[0];
// A single file this large would be a mistake (a bundled dependency, an archive, a stray corpus),
// not the editor: the biggest shipped file today is the readable full bundle around 2.0 MB.
const MAX_FILE_KB = 2.1 * 1024;
// The packed ceiling is derived from the unpacked one, not typed: the tarball is a compressed view
// of the same files, so its size follows from what it may unpack to. The ratio is the second half:
// content that grows is caught by the unpacked cap, content that stops compressing by the ratio.
const packedCeilingKB = budget.maxUnpackedMB * 1024 * budget.maxPackedRatio;
const packedRatio = packed.size / packed.unpackedSize;
record('the tarball stays under the ' + packedCeilingKB.toFixed(0) + ' KB its unpacked cap allows',
  packedKB <= packedCeilingKB, packedKB.toFixed(0) + ' KB packed');
record('the tarball compresses to at most ' + budget.maxPackedRatio + ' of its unpacked size',
  packedRatio <= budget.maxPackedRatio, packedRatio.toFixed(3) + ' ratio');
// The derived ceiling is only as tight as its ratio: one left far above the measurement is storage
// for future prose, so it may sit at most `maxRatioSlack` above what the tree compresses to.
record('the compression limit sits at most ' + budget.maxRatioSlack + ' above the measured ratio',
  budget.maxPackedRatio - packedRatio <= budget.maxRatioSlack,
  (budget.maxPackedRatio - packedRatio).toFixed(3) + ' of slack');
record('the unpacked package stays under ' + budget.maxUnpackedMB + ' MB', unpackedMB <= budget.maxUnpackedMB,
  unpackedMB.toFixed(1) + ' MB unpacked');
record('the source maps stay under ' + budget.maxMapKB + ' KB', mapKB <= budget.maxMapKB,
  mapKB.toFixed(0) + ' KB of maps');
record('the tarball stays under ' + budget.maxFiles + ' files', files.length <= budget.maxFiles,
  files.length + ' files');
record('no single shipped file is above ' + MAX_FILE_KB + ' KB',
  !largest || largest.size / 1024 <= MAX_FILE_KB,
  largest ? largest.path + ' is ' + (largest.size / 1024).toFixed(0) + ' KB' : 'no files');

/* ---------- the formats themselves ---------- */

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const esm = read('dist/auroradocs.esm.js');
const classic = read('dist/auroradocs.js');
record('dist/auroradocs.esm.js contains no require()', !/\brequire\s*\(/.test(esm),
  (esm.match(/\brequire\s*\([^)]*\)/) || [''])[0].slice(0, 120));
const esmExports = /^\s*export\s+default\s/m.test(esm) && /^\s*export\s+\{/m.test(esm);
record('dist/auroradocs.esm.js exports the constructor', esmExports,
  esmExports ? 'named and default exports' : 'no export default and named export');
record('dist/auroradocs.js has no top-level import or export',
  !/^\s*(?:import|export)\s/m.test(classic),
  (classic.match(/^\s*(?:import|export)\s.*/m) || [''])[0].slice(0, 120));
const dts = read('index.d.ts');
const typedConstructor = /new\s*\(target:\s*string\s*\|\s*HTMLElement/.test(dts) && /^\s*export\s+default\s+AuroraDocs;/m.test(dts);
record('index.d.ts declares the constructor and a default export', typedConstructor,
  typedConstructor ? 'construct signature and default export' : 'no construct signature or default export');

done({ package: { packedBytes: packed.size, unpackedBytes: packed.unpackedSize, files: files.length } });
