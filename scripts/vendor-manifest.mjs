#!/usr/bin/env node
/**
 * Third-party files change outside this project's build, so nothing else notices when one is
 * replaced or grows. This records every file under vendor/ with its size and SHA-256; `--check`
 * fails when the folder and the manifest disagree, which makes an upgrade (or an accidental edit)
 * a reviewed change instead of a silent one.
 *
 *   node scripts/vendor-manifest.mjs            verify vendor/ against vendor-integrity.json
 *   node scripts/vendor-manifest.mjs --write    accept the current files
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT } from './compressed-size.mjs';

const MANIFEST = 'vendor-integrity.json';
const VENDOR = path.join(ROOT, 'vendor');

function walk(dir, base, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else {
      const rel = path.relative(base, full).split(path.sep).join('/');
      const buf = fs.readFileSync(full);
      out[rel] = { bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
    }
  }
  return out;
}

const current = walk(VENDOR, VENDOR, {});
const file = path.join(ROOT, MANIFEST);

if (process.argv.includes('--write')) {
  fs.writeFileSync(file, JSON.stringify({ files: current }, null, 2) + '\n');
  console.log('vendor-manifest: recorded ' + Object.keys(current).length + ' files in ' + MANIFEST);
  process.exit(0);
}

if (!fs.existsSync(file)) {
  console.error('vendor-manifest: ' + MANIFEST + ' is missing; run `npm run vendor:manifest`');
  process.exit(1);
}
const saved = JSON.parse(fs.readFileSync(file, 'utf8')).files || {};
const problems = [];
for (const [name, meta] of Object.entries(current)) {
  if (!saved[name]) problems.push(name + ' is new');
  else if (saved[name].bytes !== meta.bytes || saved[name].sha256 !== meta.sha256) problems.push(name + ' changed');
}
for (const name of Object.keys(saved)) if (!current[name]) problems.push(name + ' is gone');

if (problems.length) {
  console.error('vendor-manifest: vendor/ does not match ' + MANIFEST + ':');
  for (const p of problems) console.error('  ' + p);
  console.error('Review the change, then run `npm run vendor:manifest`.');
  process.exit(1);
}
console.log('vendor-manifest: ' + Object.keys(current).length + ' vendor files match ' + MANIFEST);
