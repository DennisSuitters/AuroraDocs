#!/usr/bin/env node
/**
 * Compare this checkout with a published package tree.
 *
 * The baseline compares the working tree with itself, so it cannot see packaging drift: files that
 * stopped being included, a version that moved without a rebuild, or a dist file that differs from
 * what users actually install. Point this at an extracted tarball.
 *
 *   node scripts/published-diff.mjs --dir /tmp/auroradocs-package
 *   node scripts/published-diff.mjs --dir /tmp/pkg --json
 *
 * Differences are reported; exit 1 when there are any.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './compressed-size.mjs';

const args = process.argv.slice(2);
const at = args.indexOf('--dir');
if (at < 0 || !args[at + 1]) {
  console.error('usage: node scripts/published-diff.mjs --dir <extracted package>');
  process.exit(2);
}
const dir = path.resolve(args[at + 1]);
const json = args.includes('--json');
const differences = [];

const versionOf = (root) => {
  try { return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version; } catch (e) { return null; }
};
const localVersion = versionOf(ROOT);
const publishedVersion = versionOf(dir);
if (localVersion !== publishedVersion) {
  differences.push({ file: 'package.json', kind: 'version', current: localVersion, published: publishedVersion });
}

const digest = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const distOf = (root) => {
  const d = path.join(root, 'dist');
  return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => fs.statSync(path.join(d, f)).isFile()).sort() : [];
};
const currentFiles = distOf(ROOT);
const publishedFiles = distOf(dir);
for (const file of publishedFiles) {
  const rel = 'dist/' + file;
  const here = path.join(ROOT, rel);
  if (!fs.existsSync(here)) { differences.push({ file: rel, kind: 'missing locally' }); continue; }
  const published = path.join(dir, rel);
  const a = fs.statSync(here).size;
  const b = fs.statSync(published).size;
  if (a !== b) differences.push({ file: rel, kind: 'size', current: a, published: b });
  else if (digest(here) !== digest(published)) {
    // Same length, different bytes: the case a size comparison cannot see and a user would.
    differences.push({ file: rel, kind: 'content' });
  }
}
for (const file of currentFiles) {
  if (!publishedFiles.includes(file)) differences.push({ file: 'dist/' + file, kind: 'not published' });
}

if (json) console.log(JSON.stringify({ localVersion, publishedVersion, differences }));
else if (!differences.length) console.log('published-diff: ' + publishedFiles.length + ' dist files match the published package (v' + localVersion + ')');
else {
  console.log('published-diff: the published package differs:');
  for (const d of differences) console.log('  ' + d.kind.padEnd(16) + ' ' + d.file
    + (d.current !== undefined ? ' current ' + d.current : '') + (d.published !== undefined ? ' published ' + d.published : ''));
}
process.exit(differences.length ? 1 : 0);
