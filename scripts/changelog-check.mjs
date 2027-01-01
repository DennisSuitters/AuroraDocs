#!/usr/bin/env node
/**
 * Structure check for CHANGELOG.md.
 *
 * A release changelog is read by people and by the release workflow, so its shape is checked
 * mechanically: every release has a semver heading with a real date (or `unreleased` only on the
 * newest release), versions strictly descend, the newest release equals package.json, every
 * release and every section has at least one bullet, no bullet is empty, and `--tags` checks that
 * every released version's local tag points at a commit whose package.json carries that version.
 *
 *   node scripts/changelog-check.mjs                 check this repository
 *   node scripts/changelog-check.mjs --json          machine-readable result
 *   node scripts/changelog-check.mjs --tags          also verify local release tags when present
 *   node scripts/changelog-check.mjs --root <dir>    check another tree (tests)
 *
 * Exit 0 on pass, 1 on a problem, 2 on bad usage.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const json = args.includes('--json');
const checkTags = args.includes('--tags');
let root = DEFAULT_ROOT;
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--json' || arg === '--tags') continue;
  if (arg === '--root') {
    const value = args[i + 1];
    if (!value || value.startsWith('--')) {
      console.error('changelog-check: --root needs a directory');
      process.exit(2);
    }
    root = path.resolve(value);
    i++;
  } else if (arg === '--help' || arg === '-h') {
    console.log('usage: node scripts/changelog-check.mjs [--tags] [--json] [--root <dir>]');
    process.exit(0);
  } else {
    console.error('changelog-check: unknown argument: ' + arg);
    process.exit(2);
  }
}

const results = [];
const pass = (name, detail) => results.push({ level: 'pass', name, detail: detail || '' });
const fail = (name, detail) => results.push({ level: 'fail', name, detail: detail || '' });

const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
let changelog = '';
let pkg = null;
try {
  changelog = read('CHANGELOG.md');
  pkg = JSON.parse(read('package.json'));
} catch (err) {
  console.error('changelog-check: ' + err.message);
  process.exit(1);
}

const semver = /^(\d+)\.(\d+)\.(\d+)$/;
const compare = (a, b) => {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
};

// Split the document into releases, skipping fenced code blocks so an example heading cannot split.
const lines = changelog.split('\n');
let fence = null;
const headings = [];
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const open = /^\s*(```+|~~~+)/.exec(line);
  if (open) {
    if (!fence) fence = open[1][0];
    else if (line.trim().startsWith(fence)) fence = null;
    continue;
  }
  if (fence) continue;
  if (/^##\s/.test(line)) headings.push({ index: i, text: line.trim() });
}

let releases = [];
const preamble = lines.slice(0, headings.length ? headings[0].index : lines.length).join('\n').trim();
if (preamble) pass('the changelog has a preamble');
else fail('the changelog has a preamble', 'the file starts with a release heading and no introduction');

if (!headings.length) {
  fail('the changelog has release headings', 'no "## " heading was found');
  finish();
}
// finish() is hoisted; every early path below uses the same reporting code.

const headingProblems = [];
for (const heading of headings) {
  const match = /^## (\d+\.\d+\.\d+) \((unreleased|\d{4}-\d{2}-\d{2})\)$/.exec(heading.text);
  if (!match) {
    headingProblems.push('line ' + (heading.index + 1) + ': ' + heading.text);
    continue;
  }
  const [, version, date] = match;
  if (date !== 'unreleased') {
    const [y, m, d] = date.split('-').map(Number);
    const parsed = new Date(Date.UTC(y, m - 1, d));
    if (parsed.getUTCFullYear() !== y || parsed.getUTCMonth() !== m - 1 || parsed.getUTCDate() !== d) {
      headingProblems.push(version + ': invalid calendar date ' + date);
    }
  }
  releases.push({ version, date, heading, index: heading.index });
}
if (headingProblems.length) fail('every release heading is "## X.Y.Z (YYYY-MM-DD)" or "(unreleased)"', headingProblems.join('; '));
else pass('every release heading is "## X.Y.Z (YYYY-MM-DD)" or "(unreleased)"', releases.length + ' releases');

const duplicateVersions = releases.map((r) => r.version).filter((v, i, all) => all.indexOf(v) !== i);
if (duplicateVersions.length) fail('versions are unique', [...new Set(duplicateVersions)].join(', '));
else pass('versions are unique');

const orderProblems = [];
for (let i = 1; i < releases.length; i++) {
  if (compare(releases[i - 1].version, releases[i].version) <= 0) {
    orderProblems.push(releases[i - 1].version + ' is not newer than ' + releases[i].version);
  }
}
if (orderProblems.length) fail('versions strictly descend', orderProblems.slice(0, 4).join('; '));
else pass('versions strictly descend');

const unreleased = releases.filter((r) => r.date === 'unreleased');
const badUnreleased = unreleased.filter((r, i) => releases.indexOf(r) !== 0);
if (badUnreleased.length) fail('only the newest release may be "(unreleased)"', badUnreleased.map((r) => r.version).join(', '));
else pass('only the newest release may be "(unreleased)"');

if (releases.length) {
  const newest = releases[0];
  if (!semver.test(String(pkg.version))) fail('package.json version is semver', String(pkg.version));
  else if (newest.version !== pkg.version) {
    fail('the newest release matches package.json', 'changelog has ' + newest.version + ', package.json has ' + pkg.version);
  } else pass('the newest release matches package.json', newest.version);
}

// Each release body runs from its heading to the next heading (or the end).
const bodyProblems = [];
for (let i = 0; i < releases.length; i++) {
  const release = releases[i];
  const end = i + 1 < releases.length ? releases[i + 1].index : lines.length;
  const body = lines.slice(release.index + 1, end);
  if (!body.some((line) => /^-\s+\S/.test(line))) bodyProblems.push(release.version + ': no bullet');
  let section = null;
  let sectionBullets = 0;
  let releaseHasSection = false;
  for (const line of body) {
    const sub = /^###\s+(.*)$/.exec(line);
    if (sub) {
      if (section !== null && sectionBullets === 0) bodyProblems.push(release.version + ': section "' + section + '" has no bullet');
      releaseHasSection = true;
      section = sub[1].trim() || '(empty heading)';
      if (!sub[1].trim()) bodyProblems.push(release.version + ': empty section heading');
      sectionBullets = 0;
      continue;
    }
    if (/^##\s/.test(line)) break;
    if (/^-\s*$/.test(line) || /^-\s+$/.test(line)) bodyProblems.push(release.version + ': empty bullet');
    if (/^-\s+\S/.test(line) && section !== null) sectionBullets++;
  }
  if (section !== null && sectionBullets === 0) bodyProblems.push(release.version + ': section "' + section + '" has no bullet');
  if (releaseHasSection && !body.some((line) => /^-\s+\S/.test(line))) {
    // already reported by the no-bullet check above
  }
}
if (bodyProblems.length) fail('every release and section has at least one bullet', bodyProblems.slice(0, 6).join('; '));
else pass('every release and section has at least one bullet');

if (checkTags) {
  const tagProblems = [];
  const git = (...gitArgs) => execFileSync('git', ['-C', root, ...gitArgs], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
  let hasGit = false;
  try { hasGit = git('rev-parse', '--is-inside-work-tree') === 'true'; } catch { hasGit = false; }
  if (!hasGit) {
    fail('release tags match the changelog', 'not inside a git work tree');
  } else {
    for (const release of releases) {
      if (release.date === 'unreleased') continue;
      const tag = 'v' + release.version;
      let exists = '';
      try { exists = git('tag', '--list', tag); } catch { exists = ''; }
      if (!exists) {
        tagProblems.push(release.version + ': no local tag ' + tag);
        continue;
      }
      try {
        const commit = git('rev-list', '-n', '1', tag);
        const raw = git('show', commit + ':package.json');
        const tagged = JSON.parse(raw);
        if (tagged.version !== release.version) {
          tagProblems.push(tag + ' points at package.json ' + (tagged.version || 'without a version') + ', changelog says ' + release.version);
        }
      } catch (err) {
        tagProblems.push(tag + ': cannot read package.json at the tag (' + String(err.message).slice(0, 80) + ')');
      }
    }
    if (tagProblems.length) fail('release tags match the changelog', tagProblems.join('; '));
    else pass('release tags match the changelog', releases.filter((r) => r.date !== 'unreleased').length + ' tags');
  }
}

finish();

function finish() {
  const failures = results.filter((r) => r.level === 'fail').length;
  const summary = {
    failures,
    version: pkg && pkg.version,
    releases: (typeof releases !== 'undefined' ? releases : []).map((r) => ({ version: r.version, date: r.date })),
    results,
  };
  if (json) {
    console.log(JSON.stringify(summary, null, 2));
    process.exit(failures ? 1 : 0);
  }
  for (const r of results) {
    console.log((r.level === 'pass' ? 'PASS ' : 'FAIL ') + r.name + (r.detail ? '  ' + r.detail : ''));
  }
  console.log('');
  console.log('changelog-check: ' + (results.length - failures) + ' passed, ' + failures + ' failed');
  process.exit(failures ? 1 : 0);
}
