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
 *
 *   node scripts/build-freshness.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUTS = [
  { path: 'dist' },
  { path: 'css/auroratoasts.min.css' },
  { path: 'sanitizer/rules.php' },
  // Only the twins are generated; the readable plugin sources are hand-written.
  { path: 'plugins', match: /\.min\.js$/ },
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
  console.error('build-freshness: dist/, sanitizer/rules.php and the minified plugin twins must exist to be compared; run `npm run build`');
  process.exit(2);
}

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

if (!changed.length && !removed.length && !added.length) {
  console.log('build-freshness: the committed build output matches a fresh build');
  process.exit(0);
}

console.error('build-freshness: the committed build output is stale; run `npm run build` and commit it:');
if (changed.length) console.error('  changed: ' + changed.join(', '));
if (removed.length) console.error('  a fresh build no longer produces: ' + removed.join(', ') + ' (commit the deletion)');
if (added.length) console.error('  produced but not committed: ' + added.join(', '));
process.exit(1);
