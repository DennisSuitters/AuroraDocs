#!/usr/bin/env node
/**
 * Release helper: bumps the version everywhere it is written, rebuilds the distribution,
 * and prints the remaining manual steps. It does not commit, tag or publish anything.
 *
 *   npm run release -- 1.1.0 --dry-run     show the plan, change nothing
 *   npm run release -- 1.1.0               bump, rebuild, verify
 *
 * Git and npm are deliberately left to you: a release should be a reviewed commit and an
 * explicit `npm publish --provenance`, not a side effect of a version bump.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkgPath = path.join(ROOT, 'package.json');
const lockPath = path.join(ROOT, 'package-lock.json');
const corePath = path.join(ROOT, 'js', 'auroradocs.js');
const versionPath = path.join(ROOT, 'VERSION');
const readmePath = path.join(ROOT, 'README.md');
const changelogPath = path.join(ROOT, 'CHANGELOG.md');

const args = process.argv.slice(2);
const version = args.find(a => !a.startsWith('-'));
const dryRun = args.includes('--dry-run');
const skipChecks = args.includes('--skip-checks');

if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  console.error('usage: npm run release -- <major.minor.patch> [--dry-run] [--skip-checks]');
  process.exit(2);
}

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const old = pkg.version;
const cmp = (a, b) => {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
};
if (cmp(version, old) <= 0) {
  console.error('release: ' + version + ' is not newer than the current version ' + old);
  process.exit(2);
}

const plan = [
  { file: 'package.json', what: '"version": "' + old + '" -> "' + version + '"' },
  { file: 'package-lock.json', what: 'root and packages[""] versions' },
  { file: 'VERSION', what: '"' + old + '" -> "' + version + '"' },
  { file: 'js/auroradocs.js', what: 'header line and VERSION' },
  { file: 'README.md', what: 'the "Version X." line' },
  { file: 'CHANGELOG.md', what: 'a "## ' + version + ' (unreleased)" heading' },
  { file: 'dist/', what: 'rebuild the core, lite, full and minified files' }
];

console.log('release: ' + old + ' -> ' + version + (dryRun ? ' (dry run)' : ''));
for (const step of plan) console.log('  ' + step.file + ': ' + step.what);

if (dryRun) {
  console.log('\nNothing written. Run without --dry-run to apply.');
  process.exit(0);
}

if (!skipChecks) {
  console.log('\nchecking the build inputs...');
  execFileSync(process.execPath, [path.join(ROOT, 'build-sanitize.js'), '--check'], { stdio: 'inherit', cwd: ROOT });
  execFileSync(process.execPath, [path.join(ROOT, 'build-watermark-css.mjs'), '--check'], { stdio: 'inherit', cwd: ROOT });
  execFileSync(process.execPath, [path.join(ROOT, 'build-min.mjs'), '--check'], { stdio: 'inherit', cwd: ROOT });
}

// package.json
pkg.version = version;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');

// package-lock.json: both the root version and packages[""].version
const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
lock.version = version;
if (lock.packages && lock.packages['']) lock.packages[''].version = version;
fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');

// VERSION: the plain version file at the project root.
fs.writeFileSync(versionPath, version + '\n');

// js/auroradocs.js: the banner and the constant
let core = fs.readFileSync(corePath, 'utf8');
core = core.replace(/(\* AuroraDocs )\d+\.\d+\.\d+( —)/, '$1' + version + '$2');
core = core.replace(/var VERSION = '\d+\.\d+\.\d+';/, "var VERSION = '" + version + "';");
fs.writeFileSync(corePath, core);

// README: "Version 1.0.0. MIT licensed."
let readme = fs.readFileSync(readmePath, 'utf8');
readme = readme.replace(/Version \d+\.\d+\.\d+\./, 'Version ' + version + '.');
fs.writeFileSync(readmePath, readme);

// CHANGELOG: a new unreleased section, so test/version.mjs has a heading to find.
let changelog = fs.readFileSync(changelogPath, 'utf8');
if (!new RegExp('^## ' + version.replace(/\./g, '\\.') + '\\b', 'm').test(changelog)) {
  const firstSection = changelog.search(/^## /m);
  const heading = '## ' + version + ' (unreleased)\n\n';
  changelog = firstSection < 0
    ? changelog.trimEnd() + '\n\n' + heading
    : changelog.slice(0, firstSection) + heading + changelog.slice(firstSection);
  fs.writeFileSync(changelogPath, changelog);
}

console.log('\nrebuilding dist/...');
execFileSync(process.execPath, [path.join(ROOT, 'build-core.js')], { stdio: 'inherit', cwd: ROOT });
execFileSync(process.execPath, [path.join(ROOT, 'build-min.mjs')], { stdio: 'inherit', cwd: ROOT });
// The banner and the version string are part of the shipped bytes, so the documented sizes and the
// baseline have to be regenerated with the version bump.
execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'size-report.mjs'), '--write'], { stdio: 'inherit', cwd: ROOT });
// Generated files carry the version or the manifest: rewrite them from the bumped sources instead
// of shipping the previous release's registry, export map or builder page.
execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'plugin-exports.mjs')], { stdio: 'inherit', cwd: ROOT });
execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'plugin-registry.mjs')], { stdio: 'inherit', cwd: ROOT });
execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-builder.mjs')], { stdio: 'inherit', cwd: ROOT });
execFileSync(process.execPath, [path.join(ROOT, 'test', 'version.mjs')], { stdio: 'inherit', cwd: ROOT });

console.log('\nNext:');
console.log('  1. fill in the new CHANGELOG section');
console.log('  2. npm test');
console.log('  3. git add -A && git commit -m "Release ' + version + '"');
console.log('  4. git tag -a v' + version + ' -m "' + version + '" && git push --follow-tags');
console.log('  5. npm publish --provenance --access public   (the tag workflow does this in CI)');
