#!/usr/bin/env node
/**
 * Verify a release tag locally before pushing it.
 *
 * Checks that the tag exists, is annotated (not a lightweight pointer), points at a commit whose
 * package.json version matches the tag name (`v1.2.3` <-> `1.2.3`), and that a signature on the
 * tag verifies when one exists. An unsigned annotated tag passes unless `--require-signature` is
 * given, and the output says clearly that it is unsigned; a signature that is present but cannot
 * be verified always fails.
 *
 *   node scripts/verify-tag.mjs [vX.Y.Z] [--require-signature] [--json] [--root <dir>]
 *
 * The recommended signed tag is:
 *   git tag -s vX.Y.Z -m X.Y.Z
 *
 * Exit 0 on pass, 1 on a failed check, 2 on bad usage.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
let root = DEFAULT_ROOT;
let tagArg = null;
let requireSignature = false;
let json = false;
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--require-signature') requireSignature = true;
  else if (arg === '--json') json = true;
  else if (arg === '--root') {
    const value = args[i + 1];
    if (!value || value.startsWith('--')) {
      console.error('verify-tag: --root needs a directory');
      process.exit(2);
    }
    root = path.resolve(value);
    i++;
  } else if (arg === '--help' || arg === '-h') {
    console.log('usage: node scripts/verify-tag.mjs [vX.Y.Z] [--require-signature] [--json] [--root <dir>]');
    process.exit(0);
  } else if (arg.startsWith('--')) {
    console.error('verify-tag: unknown argument: ' + arg);
    process.exit(2);
  } else if (!tagArg) {
    tagArg = arg;
  } else {
    console.error('verify-tag: only one tag may be named');
    process.exit(2);
  }
}

const results = [];
const pass = (name, detail) => results.push({ level: 'pass', name, detail: detail || '' });
const fail = (name, detail) => results.push({ level: 'fail', name, detail: detail || '' });
const note = (name, detail) => results.push({ level: 'note', name, detail: detail || '' });

const git = (...gitArgs) => execFileSync('git', ['-C', root, ...gitArgs], {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
});
const gitQuiet = (...gitArgs) => spawnSync('git', ['-C', root, ...gitArgs], {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
});

let pkg = null;
try {
  pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
} catch (err) {
  console.error('verify-tag: ' + err.message);
  process.exit(1);
}
const tag = tagArg || ('v' + pkg.version);
const expectedVersion = tag.replace(/^v/, '');
if (!/^v\d+\.\d+\.\d+$/.test(tag)) {
  console.error('verify-tag: tag must look like vX.Y.Z (got ' + tag + ')');
  process.exit(2);
}

try {
  git('rev-parse', '--is-inside-work-tree');
} catch {
  console.error('verify-tag: not inside a git work tree');
  process.exit(1);
}

const found = gitQuiet('rev-parse', '-q', '--verify', 'refs/tags/' + tag);
if (found.status !== 0 || !found.stdout.trim()) {
  fail('the tag exists', tag + ' is not a local tag');
  finish();
}

let objectType = '';
try { objectType = git('cat-file', '-t', 'refs/tags/' + tag).trim(); } catch { objectType = ''; }
if (objectType === 'tag') pass('the tag is annotated', tag);
else fail('the tag is annotated', tag + ' is a lightweight tag (type ' + (objectType || 'unknown') + '); use git tag -a ' + tag + ' -m ' + expectedVersion);

let commit = '';
try { commit = git('rev-list', '-n', '1', tag).trim(); } catch { commit = ''; }
let taggedVersion = null;
if (commit) {
  try {
    taggedVersion = JSON.parse(git('show', commit + ':package.json')).version;
  } catch {
    taggedVersion = null;
  }
}
if (taggedVersion === expectedVersion) pass('the tag matches package.json at its commit', expectedVersion + ' at ' + commit.slice(0, 12));
else fail('the tag matches package.json at its commit',
  tag + ' expects ' + expectedVersion + ', commit ' + (commit ? commit.slice(0, 12) : '(unknown)') + ' has ' + (taggedVersion || 'no package.json version'));

// Capture the tag object's own text so a signature can be detected without needing a keyring.
let tagText = '';
let tagContents = '';
if (objectType === 'tag') {
  try {
    tagContents = git('cat-file', '-p', 'refs/tags/' + tag);
    tagText = tagContents;
  } catch { tagText = ''; }
}
const signed = /-----BEGIN (?:PGP|SSH) SIGNATURE-----/.test(tagText);
if (!signed) {
  if (requireSignature) fail('the tag is signed', tag + ' is unsigned; create a signed tag with: git tag -s ' + tag + ' -m ' + expectedVersion);
  else note('the tag is unsigned', 'annotated but unsigned; sign releases with: git tag -s ' + tag + ' -m ' + expectedVersion);
} else {
  const verify = gitQuiet('tag', '-v', tag);
  if (verify.status === 0) pass('the tag signature verifies', tag);
  else {
    const detail = String(verify.stderr || verify.stdout || '').trim().split('\n').slice(-3).join(' | ');
    fail('the tag signature verifies', detail || 'git tag -v failed');
  }
}

finish();

function finish() {
  const failures = results.filter((r) => r.level === 'fail').length;
  if (json) {
    console.log(JSON.stringify({ tag, expectedVersion, commit, failures, results }, null, 2));
    process.exit(failures ? 1 : 0);
  }
  for (const r of results) {
    const label = r.level === 'pass' ? 'PASS' : r.level === 'fail' ? 'FAIL' : 'NOTE';
    console.log(label + ' ' + r.name + (r.detail ? '  ' + r.detail : ''));
  }
  console.log('');
  console.log('verify-tag: ' + (results.length - failures) + ' passed, ' + failures + ' failed');
  process.exit(failures ? 1 : 0);
}
