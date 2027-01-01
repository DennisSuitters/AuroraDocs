#!/usr/bin/env node
/**
 * Everything that can be checked about a release before anything irreversible happens.
 *
 * The release workflow already proves the build, the tarball contents, the tag and what the
 * registry serves. What it cannot do is notice, seconds before `npm publish`, that package.json,
 * package-lock.json, the built VERSION string, the README and the CHANGELOG disagree — or that a
 * test folder or demo backend is about to be shipped. This script checks those, offline:
 *
 *   - one version in package.json, package-lock.json, VERSION, dist/auroradocs.js and README.md;
 *   - a CHANGELOG heading for that version;
 *   - the package is publishable (not private, has a name and a license);
 *   - `npm pack --dry-run` ships what a user needs and none of what they do not;
 *   - git state is reported (clean tree, tag, remote) as warnings, never as failures.
 *
 * It publishes nothing and contacts no registry.
 *
 *   node scripts/release-preflight.mjs                    check the current version
 *   node scripts/release-preflight.mjs --version 1.1.0    check a version before bumping to it
 *   node scripts/release-preflight.mjs --json             machine-readable result
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const JSON_OUT = args.includes('--json');
const versionArg = args.includes('--version') ? args[args.indexOf('--version') + 1] : null;

const results = [];
const pass = (name, detail) => results.push({ level: 'pass', name, detail: detail || '' });
const warn = (name, detail) => results.push({ level: 'warn', name, detail: detail || '' });
const fail = (name, detail) => results.push({ level: 'fail', name, detail: detail || '' });

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const pkg = JSON.parse(read('package.json'));
const version = versionArg || pkg.version;

// 1. One version everywhere it is written.
if (!/^\d+\.\d+\.\d+$/.test(String(version))) fail('version is semver', String(version));
else pass('version is semver', version);

const lock = JSON.parse(read('package-lock.json'));
const lockVersions = [lock.version, lock.packages && lock.packages[''] && lock.packages[''].version].filter(Boolean);
if (lockVersions.every((v) => v === version)) pass('package-lock.json agrees', version);
else fail('package-lock.json agrees', lockVersions.join(', ') + ' vs ' + version);

const plainVersion = fs.existsSync(path.join(ROOT, 'VERSION')) ? read('VERSION').trim() : '';
if (plainVersion === version) pass('VERSION agrees', plainVersion);
else fail('VERSION agrees', 'VERSION has ' + (plainVersion || 'no version') + ', package.json has ' + version);

const coreBanner = read('dist/auroradocs.js');
// The core carries the standalone toast project first, which has its own VERSION.
const coreVersion = (coreBanner.match(/\/\* ===== auroradocs\.js ===== \*\/[\s\S]*?var VERSION = '([^']+)';/) || [])[1];
if (coreVersion === version) pass('the built core carries the version', coreVersion);
else fail('the built core carries the version', 'dist/auroradocs.js has ' + (coreVersion || 'no VERSION') + ', package.json has ' + version);

const readmeVersion = (read('README.md').match(/Version (\d+\.\d+\.\d+)\./) || [])[1];
if (readmeVersion === version) pass('README.md agrees', readmeVersion);
else fail('README.md agrees', 'README says ' + (readmeVersion || 'no version') + ', package.json has ' + version);

const changelog = read('CHANGELOG.md');
const heading = new RegExp('^## ' + version.replace(/\./g, '\\.') + '\\b', 'm');
if (heading.test(changelog)) pass('CHANGELOG.md has a section for this version', version);
else fail('CHANGELOG.md has a section for this version', 'no "## ' + version + '" heading');

// The structural changelog check runs here too, so a malformed heading or an empty release is
// caught before publishing. It judges the committed package.json and CHANGELOG.md.
try {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'changelog-check.mjs'), '--json'], {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  pass('CHANGELOG.md structure is valid');
} catch (err) {
  fail('CHANGELOG.md structure is valid', String(err.stdout || err.stderr || err.message).slice(0, 300));
}

// The committed SBOM must describe the lockfile being released.
try {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'sbom.mjs'), '--check'], {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  pass('the SBOM matches the lockfile');
} catch (err) {
  fail('the SBOM matches the lockfile', String(err.stderr || err.stdout || err.message).slice(0, 300).trim());
}

// 2. Publishable metadata.
if (pkg.private === true) fail('the package is publishable', 'package.json sets "private": true');
else if (!pkg.name) fail('the package is publishable', 'package.json has no name');
else if (!pkg.license) fail('the package is publishable', 'package.json has no license');
else pass('the package is publishable', pkg.name + '@' + version + ', ' + pkg.license);

// 3. What the tarball would contain. The required list is the surfaces a user imports; the
// forbidden list is the repository's own material, which must not ship by accident.
const REQUIRED = [
  'package.json',
  'README.md',
  'LICENSE',
  'CHANGELOG.md',
  'VERSION',
  'index.d.ts',
  'dist/auroradocs.js',
  'dist/auroradocs.min.js',
  'dist/auroradocs.esm.js',
  'dist/auroradocs.min.css',
  'plugins/manifest.json',
  'lang/en.json',
  'server/render.mjs',
];
const FORBIDDEN = [
  { label: 'the test suite', test: (f) => f.startsWith('test/') },
  { label: 'node_modules', test: (f) => f.startsWith('node_modules/') },
  { label: 'the demo file manager', test: (f) => f.startsWith('filemanager/') },
  { label: 'the demo revisions server', test: (f) => f.startsWith('revisions/') },
  { label: 'the example pages', test: (f) => f.startsWith('examples/') },
  { label: 'CI configuration', test: (f) => f.startsWith('.github/') },
];

let packed = null;
try {
  const out = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024,
  });
  packed = JSON.parse(out)[0];
} catch (err) {
  fail('npm pack --dry-run runs', String(err.stdout || err.stderr || err.message).slice(0, 300));
}

if (packed) {
  const files = packed.files.map((f) => f.path);
  const missing = REQUIRED.filter((f) => !files.includes(f));
  if (missing.length) fail('the tarball has the files a user needs', missing.join(', '));
  else pass('the tarball has the files a user needs', REQUIRED.length + ' required files');

  const shippedForbidden = FORBIDDEN.map((rule) => ({ label: rule.label, hits: files.filter(rule.test) }))
    .filter((r) => r.hits.length);
  if (shippedForbidden.length) {
    fail('the tarball has none of the repository\'s own material',
      shippedForbidden.map((r) => r.label + ' (' + r.hits.length + ')').join(', '));
  } else pass('the tarball has none of the repository\'s own material', FORBIDDEN.length + ' rules');

  // PHP backends that do ship (vendor/fm.php) are demos with no authentication of their own.
  const php = files.filter((f) => f.endsWith('.php'));
  if (php.length) warn('the tarball carries a PHP demo backend', php.join(', ') + ' — see SECURITY-NOTES.md');
  else pass('the tarball carries no PHP backend');

  pass('the tarball size', (packed.size / 1024).toFixed(0) + ' KB packed, ' + (packed.unpackedSize / 1048576).toFixed(1) + ' MB unpacked');
}

// 4. Git state, as information: a release tag is made after the bump commit, so a preflight run on
// the commit itself cannot require it. Nothing here fails.
const git = (...gitArgs) => execFileSync('git', gitArgs, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
try {
  const inside = git('rev-parse', '--is-inside-work-tree');
  if (inside === 'true') {
    const dirty = git('status', '--porcelain');
    if (dirty) warn('the working tree is clean', dirty.split('\n').length + ' changed path(s)');
    else pass('the working tree is clean');

    let tags = [];
    try { tags = git('tag', '--list', 'v' + version).split('\n').filter(Boolean); } catch (e) { /* no tags */ }
    if (tags.length) {
      pass('the release tag exists', tags[0]);
      // Signing is recommended, not required: report the state so nobody assumes a signature.
      let tagType = '';
      let tagBody = '';
      try { tagType = git('cat-file', '-t', 'refs/tags/' + tags[0]); } catch (e) { tagType = ''; }
      try { tagBody = git('cat-file', '-p', 'refs/tags/' + tags[0]); } catch (e) { tagBody = ''; }
      if (tagType === 'tag' && /-----BEGIN (?:PGP|SSH) SIGNATURE-----/.test(tagBody)) {
        pass('the release tag is signed', tags[0]);
      } else {
        warn('the release tag is signed', tags[0] + ' is not signed; create signed tags with `git tag -s v' + version + ' -m ' + version + '`');
      }
    } else {
      warn('the release tag exists', 'v' + version + ' is not tagged yet (the release workflow wants it)');
    }

    let remotes = '';
    try { remotes = git('remote'); } catch (e) { remotes = ''; }
    if (remotes) pass('a remote is configured', remotes.split('\n').join(', '));
    else warn('a remote is configured', 'no git remote: CI cannot run and nothing can be pushed');
  } else {
    warn('git state', 'not inside a work tree');
  }
} catch (e) {
  warn('git state', 'git is not available or this is not a repository');
}

const failures = results.filter((r) => r.level === 'fail').length;
const warnings = results.filter((r) => r.level === 'warn').length;

if (JSON_OUT) {
  console.log(JSON.stringify({ version, source: versionArg ? 'argument' : 'package.json', failures, warnings, results }, null, 2));
  process.exit(failures ? 1 : 0);
}

for (const r of results) {
  const tag = r.level === 'pass' ? 'PASS' : r.level === 'warn' ? 'WARN' : 'FAIL';
  console.log(tag + '  ' + r.name + (r.detail ? '  ' + r.detail : ''));
}
console.log('');
console.log('preflight: ' + (results.length - failures - warnings) + ' passed, ' + warnings + ' warning(s), ' + failures + ' failure(s)');
if (failures) {
  console.log('Fix the failures above before tagging; they are the checks that cannot be undone by a later commit.');
  process.exit(1);
}
console.log('Next: commit the bump and the regenerated SBOM, check `node scripts/changelog-check.mjs --tags`');
console.log('and `node scripts/sbom.mjs --check`, tag it with `git tag -s v' + version + ' -m ' + version + '`');
console.log('(verified by `node scripts/verify-tag.mjs v' + version + ' --require-signature`), push --follow-tags,');
console.log('and let the release workflow publish.');
