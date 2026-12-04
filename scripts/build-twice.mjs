#!/usr/bin/env node
/**
 * Two builds of the same sources must be byte-identical.
 *
 * `build:check` proves `dist/` matches the sources once: it catches a forgotten rebuild. It cannot
 * catch a build that is not reproducible, and the size baseline is compared byte for byte on a
 * different machine every week — a hash-order surprise there would look like a phantom regression
 * in `size-latest`. Building twice in a row and comparing is cheap, and it fails loudly here rather
 * than confusingly on a Monday.
 *
 *   node scripts/build-twice.mjs
 *
 * This rebuilds `dist/`, so it belongs in CI and in a deliberate local run, not in `npm run check`.
 */
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const filesUnder = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  return entry.isDirectory() ? filesUnder(full) : [full];
});

/** A sorted `relative path sha256` line per file in dist/. */
const fingerprint = () => filesUnder(path.join(ROOT, 'dist'))
  .map((file) => path.relative(ROOT, file) + ' '
    + crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'))
  .sort()
  .join('\n');

const build = () => {
  try {
    execFileSync(npm, ['run', 'build'], { cwd: ROOT, stdio: 'inherit' });
  } catch {
    console.error('build-twice: the build itself failed; see its output above');
    process.exit(1);
  }
};

build();
const first = fingerprint();
build();
const second = fingerprint();

if (first === second) {
  console.log('build-twice: two builds of the same sources are byte-identical ('
    + first.split('\n').length + ' files)');
  process.exit(0);
}
console.log('build-twice: the build is not reproducible; the same sources produced different bytes:');
const byPath = (text) => new Map(text.split('\n').map((line) => line.split(' ')));
const a = byPath(first);
const b = byPath(second);
for (const file of [...new Set([...a.keys(), ...b.keys()])].sort()) {
  if (a.get(file) !== b.get(file)) {
    console.log('  ' + file + ': ' + (a.get(file) || 'missing') + ' then ' + (b.get(file) || 'missing'));
  }
}
process.exit(1);
