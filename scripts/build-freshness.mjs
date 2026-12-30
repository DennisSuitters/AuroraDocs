#!/usr/bin/env node
/**
 * Fail when the committed build output is not what a fresh build produces.
 *
 * CI runs `npm run build` before `npm run check`, so the check compares fresh output with fresh
 * output: a change that edited js/ or css/ and forgot to commit the rebuilt files still passed.
 * This reads the committed bytes first, rebuilds, and compares them, naming every file that moved.
 * The build has happened either way, so the tree is left fresh — `npm run build` still owns writing
 * the output, and this only decides whether what was committed was current. The minified plugin
 * twins are output too: a forgotten rebuild there ships a stale file just as a stale dist/ does.
 * The records built from that output are checked as well: `build-stamp.json` by its source
 * fingerprints (its timestamp changes every build) and `dist-hashes.json` by the hashes it records.
 *
 *   node scripts/build-freshness.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hashTree, diffHashes } from './dist-hashes.mjs';
import { sameFingerprint } from './build-stamp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUTS = [
  { path: 'dist' },
  { path: 'css/auroratoasts.min.css' },
  { path: 'sanitizer/rules.php' },
];

const walk = (dir, files) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, files);
    else files.set(path.relative(ROOT, abs), fs.readFileSync(abs));
  }
};

/** The files under `dir` whose name matches, keyed by project-relative path. */
const walkMatching = (dir, match, files) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walkMatching(abs, match, files);
    else if (match.test(entry.name)) files.set(path.relative(ROOT, abs), fs.readFileSync(abs));
  }
};

/** Every committed build output, by path, or null when one of them is missing. */
const collect = () => {
  const files = new Map();
  for (const out of OUTPUTS) {
    const abs = path.join(ROOT, out.path);
    if (!fs.existsSync(abs)) return null;
    if (!fs.statSync(abs).isDirectory()) {
      files.set(out.path, fs.readFileSync(abs));
    } else if (out.match) {
      // Each plugin keeps its minified twin in its own folder, so this walks the tree.
      const before = files.size;
      walkMatching(abs, out.match, files);
      if (files.size === before) return null;
    } else {
      walk(abs, files);
    }
  }
  return files;
};

const committed = collect();
if (!committed) {
  console.error('build-freshness: dist/ and sanitizer/rules.php must exist to be compared; run `npm run build`');
  process.exit(2);
}

const readJson = (rel) => {
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) return null;
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
};
const committedStamp = readJson('build-stamp.json');
const committedHashes = readJson('dist-hashes.json');

const build = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit' });
if (build.status !== 0) {
  console.error('build-freshness: the build failed, so there is nothing to compare');
  process.exit(build.status || 1);
}

const fresh = collect();
const changed = [];
const removed = [];
const added = [];
for (const [rel, bytes] of committed) {
  if (!fresh.has(rel)) removed.push(rel);
  else if (!fresh.get(rel).equals(bytes)) changed.push(rel);
}
for (const rel of fresh.keys()) if (!committed.has(rel)) added.push(rel);

// build-stamp.json carries a build time that changes every run, so compare the source
// fingerprints it records. A stamp written from another set of sources is stale output too.
let stampProblem = '';
if (!committedStamp || !committedStamp.sources) {
  stampProblem = 'build-stamp.json is missing or unreadable (npm run build writes it)';
} else {
  const freshStamp = readJson('build-stamp.json');
  if (!freshStamp || !sameFingerprint(committedStamp.sources, freshStamp.sources)) {
    stampProblem = 'build-stamp.json records a source fingerprint from another build (run npm run build and commit it)';
  }
}

// dist-hashes.json pins every built file and generated page, so a fresh build that changes a byte
// (or a page that should be regenerated) has to move this file too. Generated pages are not in a
// source checkout and `npm run build` does not rebuild them, so compare every page that exists
// now, plus every entry the build owns (dist/ and icons/): a clean tree passes, while a stale or
// missing build file still fails.
let hashesProblem = '';
if (!committedHashes || !committedHashes.files) {
  hashesProblem = 'dist-hashes.json is missing or unreadable (record it with npm run build:hashes)';
} else {
  const current = hashTree(ROOT);
  const recorded = Object.fromEntries(Object.entries(committedHashes.files)
    .filter(([name]) => name.startsWith('dist/') || name.startsWith('icons/') || name in current));
  const staleHashes = diffHashes(recorded, current);
  if (staleHashes.length) {
    hashesProblem = 'dist-hashes.json differs from the tree by ' + staleHashes.length + ' file(s): '
      + staleHashes.slice(0, 8).join(', ') + (staleHashes.length > 8 ? ', ...' : '')
      + ' (run npm run build:hashes)';
  }
}

if (!changed.length && !removed.length && !added.length && !stampProblem && !hashesProblem) {
  console.log('build-freshness: the committed build output matches a fresh build');
  process.exit(0);
}

console.error('build-freshness: the committed build output is stale; run `npm run build` and commit it:');
if (changed.length) console.error('  changed: ' + changed.join(', '));
if (removed.length) console.error('  a fresh build no longer produces: ' + removed.join(', ') + ' (commit the deletion)');
if (added.length) console.error('  produced but not committed: ' + added.join(', '));
if (stampProblem) console.error('  ' + stampProblem);
if (hashesProblem) console.error('  ' + hashesProblem);
process.exit(1);
