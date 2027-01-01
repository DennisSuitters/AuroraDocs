// Release supply-chain checks: the SBOM generator and its --check mode, the changelog structure
// checker on good and deliberately bad fixtures, and the local tag verifier against a temporary
// git repository. No network access; the real tree is checked as well as synthetic fixtures.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SBOM = path.join(ROOT, 'scripts', 'sbom.mjs');
const CHANGELOG_CHECK = path.join(ROOT, 'scripts', 'changelog-check.mjs');
const VERIFY_TAG = path.join(ROOT, 'scripts', 'verify-tag.mjs');

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};
const run = (script, args, options = {}) => spawnSync(process.execPath, [script, ...args], {
  cwd: options.cwd || ROOT, encoding: 'utf8', timeout: 15000, maxBuffer: 16 * 1024 * 1024,
});
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-release-chain-'));
const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const jsonText = (value) => JSON.stringify(value, null, 2) + '\n';

/* ---------- SBOM ---------- */

const sbomRoot = path.join(tmp, 'sbom-root');
write(path.join(sbomRoot, 'package.json'), jsonText({
  name: 'fixture-app', version: '1.2.3', license: 'MIT',
  dependencies: { 'alpha-dep': '^1.0.0' },
  devDependencies: { '@scope/beta': '^2.0.0' },
}));
write(path.join(sbomRoot, 'package-lock.json'), jsonText({
  name: 'fixture-app', version: '1.2.3', lockfileVersion: 3,
  packages: {
    '': { name: 'fixture-app', version: '1.2.3', dependencies: { 'alpha-dep': '^1.0.0' }, devDependencies: { '@scope/beta': '^2.0.0' } },
    'node_modules/alpha-dep': {
      version: '1.4.0', license: 'MIT', integrity: 'sha512-' + Buffer.from('alpha-bytes').toString('base64'),
      dependencies: { 'gamma-dep': '^3.0.0' },
    },
    'node_modules/gamma-dep': { version: '3.1.0', license: 'Apache-2.0 OR MIT', integrity: 'sha512-' + Buffer.from('gamma-bytes').toString('base64') },
    'node_modules/@scope/beta': { version: '2.2.0', license: 'ISC', dev: true, integrity: 'sha512-' + Buffer.from('beta-bytes').toString('base64') },
  },
}));
for (const [name, version] of [['alpha-dep', '1.4.0'], ['gamma-dep', '3.1.0'], ['@scope/beta', '2.2.0']]) {
  write(path.join(sbomRoot, 'node_modules', name, 'package.json'), jsonText({ name, version }));
}

const sbomOut = run(SBOM, ['--root', sbomRoot]);
let sbom = null;
try { sbom = JSON.parse(sbomOut.stdout); } catch (err) { sbom = null; }
check('sbom writes deterministic CycloneDX JSON', sbomOut.status === 0 && sbom
  && sbom.bomFormat === 'CycloneDX' && sbom.specVersion === '1.5'
  && sbom.metadata && sbom.metadata.timestamp === '1970-01-01T00:00:00Z', sbomOut.stderr || sbomOut.stdout.slice(0, 120));
check('sbom names the root package as the metadata component',
  !!sbom && sbom.metadata.component.name === 'fixture-app' && sbom.metadata.component.version === '1.2.3'
    && sbom.metadata.component.purl === 'pkg:npm/fixture-app@1.2.3',
  JSON.stringify(sbom && sbom.metadata.component));
const refs = sbom ? sbom.components.map((c) => c['bom-ref']) : [];
check('sbom components are sorted by purl and carry purls',
  refs.length === 3 && refs.join('|') === [...refs].sort().join('|')
    && refs.includes('pkg:npm/alpha-dep@1.4.0') && refs.includes('pkg:npm/%40scope/beta@2.2.0')
    && sbom.components.every((c) => c.purl === c['bom-ref'] && c.type === 'library'),
  refs.join(', '));
const alpha = sbom && sbom.components.find((c) => c.name === 'alpha-dep');
const gamma = sbom && sbom.components.find((c) => c.name === 'gamma-dep');
const beta = sbom && sbom.components.find((c) => c.name === '@scope/beta');
check('sbom records licenses and dev scope',
  !!alpha && alpha.licenses[0].license.id === 'MIT'
    && !!gamma && gamma.licenses[0].expression === 'Apache-2.0 OR MIT'
    && !!beta && beta.scope === 'optional' && beta.licenses[0].license.id === 'ISC',
  JSON.stringify({ alpha: alpha && alpha.licenses, gamma: gamma && gamma.licenses, beta: beta && beta.scope }));
check('sbom records SHA-512 hashes from the lockfile integrity',
  !!alpha && alpha.hashes && alpha.hashes[0].alg === 'SHA-512' && alpha.hashes[0].content === Buffer.from('alpha-bytes').toString('hex'),
  JSON.stringify(alpha && alpha.hashes));
const deps = sbom ? new Map(sbom.dependencies.map((d) => [d.ref, d.dependsOn])) : new Map();
check('sbom dependency graph links root and transitive packages',
  deps.get('pkg:npm/fixture-app@1.2.3')?.includes('pkg:npm/alpha-dep@1.4.0')
    && deps.get('pkg:npm/fixture-app@1.2.3')?.includes('pkg:npm/%40scope/beta@2.2.0')
    && deps.get('pkg:npm/alpha-dep@1.4.0')?.includes('pkg:npm/gamma-dep@3.1.0'),
  JSON.stringify([...deps]));

const again = run(SBOM, ['--root', sbomRoot]);
check('sbom output is byte-identical across runs', sbomOut.status === 0 && again.stdout === sbomOut.stdout,
  'lengths ' + sbomOut.stdout.length + ' and ' + again.stdout.length);
const timestamped = run(SBOM, ['--root', sbomRoot, '--timestamp', '2026-12-31T12:00:00Z']);
check('sbom accepts an explicit timestamp',
  timestamped.status === 0 && JSON.parse(timestamped.stdout).metadata.timestamp === '2026-12-31T12:00:00Z');

const sbomFile = path.join(sbomRoot, 'auroradocs-sbom.cdx.json');
const written = run(SBOM, ['--root', sbomRoot, '--out', 'auroradocs-sbom.cdx.json']);
const checked = run(SBOM, ['--root', sbomRoot, '--check']);
check('sbom --out writes the file and --check accepts it',
  written.status === 0 && fs.existsSync(sbomFile) && checked.status === 0 && fs.readFileSync(sbomFile, 'utf8') === sbomOut.stdout,
  written.stderr + checked.stderr);
const lockPath = path.join(sbomRoot, 'package-lock.json');
const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
lock.packages['node_modules/alpha-dep'].version = '1.4.1';
write(lockPath, jsonText(lock));
const stale = run(SBOM, ['--root', sbomRoot, '--check']);
check('sbom --check fails when the lockfile changes and the SBOM does not',
  stale.status === 1 && /does not match the current lockfile/.test(stale.stderr), stale.status + ': ' + stale.stderr);
const missing = run(SBOM, ['--root', sbomRoot, '--check', 'absent.cdx.json']);
check('sbom --check names a missing file', missing.status === 1 && /is missing/.test(missing.stderr), missing.stderr);

const realSbom = run(SBOM, ['--check']);
const committedSbom = fs.readFileSync(path.join(ROOT, 'auroradocs-sbom.cdx.json'), 'utf8');
const realOut = run(SBOM, []);
check('the committed SBOM matches the repository lockfile',
  realSbom.status === 0 && realOut.status === 0 && realOut.stdout === committedSbom,
  realSbom.stderr || 'committed file differs from a fresh generation');
let realParsed = null;
try { realParsed = JSON.parse(committedSbom); } catch { realParsed = null; }
check('the committed SBOM holds every installed package',
  !!realParsed && realParsed.components.length >= 6
    && realParsed.components.some((c) => c.name === 'jsdom') && realParsed.components.some((c) => c.name === 'typescript'),
  realParsed ? realParsed.components.length + ' components' : 'invalid JSON');

/* ---------- changelog-check ---------- */

const changelogRoot = path.join(tmp, 'changelog-root');
const validChangelog = [
  '# Changelog',
  '',
  'Intro.',
  '',
  '## 1.2.0 (2026-12-31)',
  '',
  '### Changes',
  '- Added a thing.',
  '',
  '### Fixes',
  '- Fixed a bug.',
  '',
  '## 1.1.0 (2026-11-01)',
  '',
  '- Earlier release.',
  '',
  '## 1.0.0 (2026-10-01)',
  '',
  '### Changes',
  '- First release.',
  '',
].join('\n');
const writeChangelog = (text, version = '1.2.0') => {
  write(path.join(changelogRoot, 'package.json'), jsonText({ name: 'fixture', version }));
  write(path.join(changelogRoot, 'CHANGELOG.md'), text);
  return run(CHANGELOG_CHECK, ['--root', changelogRoot]);
};
let res = writeChangelog(validChangelog);
check('changelog-check accepts a valid changelog', res.status === 0 && /7 passed, 0 failed/.test(res.stdout), res.stdout + res.stderr);
res = writeChangelog(validChangelog, '1.3.0');
check('changelog-check rejects a newest release that disagrees with package.json',
  res.status === 1 && /newest release matches package\.json/.test(res.stdout), res.stdout);
res = writeChangelog(validChangelog.replace('## 1.2.0 (2026-12-31)', '## 1.0.5 (2026-12-31)'));
check('changelog-check rejects versions that do not descend',
  res.status === 1 && /versions strictly descend/.test(res.stdout), res.stdout);
res = writeChangelog(validChangelog.replace('### Fixes\n- Fixed a bug.', '### Fixes\n- Fixed a bug.\n- '));
check('changelog-check rejects an empty bullet', res.status === 1 && /at least one bullet/.test(res.stdout), res.stdout);
res = writeChangelog(validChangelog.replace('### Fixes\n- Fixed a bug.', '### Fixes'));
check('changelog-check rejects a section with no bullet',
  res.status === 1 && /section "Fixes" has no bullet/.test(res.stdout), res.stdout);
res = writeChangelog(validChangelog.replace('## 1.2.0 (2026-12-31)', '## 1.2.0 (2026-02-30)'));
check('changelog-check rejects an impossible date', res.status === 1 && /invalid calendar date/.test(res.stdout), res.stdout);
res = writeChangelog(validChangelog.replace('## 1.2.0 (2026-12-31)', '## 1.2.0'));
check('changelog-check rejects a malformed heading', res.status === 1 && /every release heading/.test(res.stdout), res.stdout);
res = writeChangelog(validChangelog.replace('## 1.1.0 (2026-11-01)', '## 1.1.0 (unreleased)'));
check('changelog-check rejects unreleased on an older release',
  res.status === 1 && /only the newest release may be/.test(res.stdout), res.stdout);
res = writeChangelog(validChangelog.replace('## 1.2.0 (2026-12-31)', '## 1.2.0 (unreleased)'));
check('changelog-check allows the newest release to be unreleased', res.status === 0, res.stdout);
res = writeChangelog(validChangelog.replace('## 1.1.0 (2026-11-01)\n\n- Earlier release.', '## 1.1.0 (2026-11-01)\n\nNo bullets here.'));
check('changelog-check rejects a release with no bullet', res.status === 1 && /no bullet/.test(res.stdout), res.stdout);
res = run(CHANGELOG_CHECK, ['--root', changelogRoot, '--json']);
let parsed = null;
try { parsed = JSON.parse(res.stdout); } catch { parsed = null; }
check('changelog-check --json reports the results', !!parsed && typeof parsed.failures === 'number' && Array.isArray(parsed.results) && parsed.version === '1.2.0',
  res.stdout.slice(0, 120));
res = run(CHANGELOG_CHECK, ['--bogus']);
check('changelog-check exits 2 on bad usage', res.status === 2, String(res.status));

const realChangelog = run(CHANGELOG_CHECK, []);
const realChanglogJson = run(CHANGELOG_CHECK, ['--json']);
const realTags = run(CHANGELOG_CHECK, ['--tags']);
let realChangelogReport = null;
try { realChangelogReport = JSON.parse(realChanglogJson.stdout); } catch { realChangelogReport = null; }
check('the repository changelog passes the structure check',
  realChangelog.status === 0 && !!realChangelogReport && realChangelogReport.failures === 0
    && realChangelogReport.releases[0]?.version === JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version,
  realChangelog.stdout + realChangelog.stderr);
// The current version may be awaiting its release tag: an untagged package version passes here,
// while a missing tag for an older release or any version mismatch still fails.
const repoVersion = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const tagOutput = (realTags.stdout + realTags.stderr).trim();
const failedTagLines = tagOutput.split('\n').filter((line) => line.startsWith('FAIL'));
const onlyCurrentUntagged = realTags.status !== 0 && failedTagLines.length === 1
  && failedTagLines[0].includes(repoVersion + ': no local tag v' + repoVersion);
check('the repository release tags match the changelog', realTags.status === 0 || onlyCurrentUntagged,
  tagOutput);

/* ---------- verify-tag ---------- */

const gitAvailable = spawnSync('git', ['--version'], { encoding: 'utf8' }).status === 0;
if (gitAvailable) {
  const gitRoot = path.join(tmp, 'git-root');
  const git = (...gitArgs) => spawnSync('git', ['-C', gitRoot, ...gitArgs], { encoding: 'utf8' });
  fs.mkdirSync(gitRoot, { recursive: true });
  git('init', '-q');
  git('config', 'user.email', 'release-test@example.com');
  git('config', 'user.name', 'Release Test');
  write(path.join(gitRoot, 'package.json'), jsonText({ name: 'fixture', version: '1.2.3' }));
  git('add', 'package.json');
  git('commit', '-q', '-m', 'fixture');
  git('tag', '-a', 'v1.2.3', '-m', '1.2.3');

  res = run(VERIFY_TAG, ['--root', gitRoot, 'v1.2.3']);
  check('verify-tag accepts an annotated tag that matches package.json',
    res.status === 0 && /PASS the tag is annotated/.test(res.stdout) && /PASS the tag matches package\.json/.test(res.stdout)
      && /NOTE the tag is unsigned/.test(res.stdout), res.stdout + res.stderr);
  res = run(VERIFY_TAG, ['--root', gitRoot, 'v1.2.3', '--require-signature']);
  check('verify-tag --require-signature rejects an unsigned tag',
    res.status === 1 && /FAIL the tag is signed/.test(res.stdout) && /git tag -s v1\.2\.3/.test(res.stdout), res.stdout);
  git('tag', '-a', 'v1.2.4', '-m', '1.2.4');
  res = run(VERIFY_TAG, ['--root', gitRoot, 'v1.2.4']);
  check('verify-tag rejects a tag whose commit has another version',
    res.status === 1 && /FAIL the tag matches package\.json/.test(res.stdout), res.stdout);
  res = run(VERIFY_TAG, ['--root', gitRoot, 'v9.9.9']);
  check('verify-tag rejects a missing tag', res.status === 1 && /FAIL the tag exists/.test(res.stdout), res.stdout);
  res = run(VERIFY_TAG, ['--root', gitRoot, 'not-a-version']);
  check('verify-tag exits 2 on a malformed tag name', res.status === 2, String(res.status));
  res = run(VERIFY_TAG, ['--root', gitRoot, 'v1.2.3', '--json']);
  let tagJson = null;
  try { tagJson = JSON.parse(res.stdout); } catch { tagJson = null; }
  check('verify-tag --json reports the results', !!tagJson && tagJson.failures === 0 && Array.isArray(tagJson.results) && tagJson.tag === 'v1.2.3',
    res.stdout.slice(0, 160));

  const lightRoot = path.join(tmp, 'git-light');
  fs.mkdirSync(lightRoot, { recursive: true });
  const lightGit = (...gitArgs) => spawnSync('git', ['-C', lightRoot, ...gitArgs], { encoding: 'utf8' });
  lightGit('init', '-q');
  lightGit('config', 'user.email', 'release-test@example.com');
  lightGit('config', 'user.name', 'Release Test');
  write(path.join(lightRoot, 'package.json'), jsonText({ name: 'fixture', version: '1.2.3' }));
  lightGit('add', 'package.json');
  lightGit('commit', '-q', '-m', 'fixture');
  lightGit('tag', 'v1.2.3');
  res = run(VERIFY_TAG, ['--root', lightRoot, 'v1.2.3']);
  check('verify-tag rejects a lightweight tag',
    res.status === 1 && /FAIL the tag is annotated/.test(res.stdout), res.stdout);
} else {
  check('git is available for verify-tag checks', false, 'git not found');
}

/* ---------- workflow wiring ---------- */

const releaseYml = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'release.yml'), 'utf8');
const checkAt = releaseYml.indexOf('node scripts/changelog-check.mjs');
const sbomAt = releaseYml.indexOf('node scripts/sbom.mjs --check');
const publishAt = releaseYml.indexOf('npm publish');
check('the release workflow checks the changelog and SBOM before publishing',
  checkAt !== -1 && sbomAt !== -1 && checkAt < publishAt && sbomAt < publishAt,
  JSON.stringify({ checkAt, sbomAt, publishAt }));
check('the release workflow uploads the SBOM as an artifact',
  /uses: actions\/upload-artifact@[0-9a-f]{40}/.test(releaseYml)
    && /path: auroradocs-sbom\.cdx\.json/.test(releaseYml), 'missing upload-artifact step');

fs.rmSync(tmp, { recursive: true, force: true });
console.log('\n' + ok + '/' + total + ' release chain checks pass');
process.exit(ok === total ? 0 : 1);
