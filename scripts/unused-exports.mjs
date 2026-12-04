#!/usr/bin/env node
/**
 * Unreferenced exports audit.
 *
 * AuroraDocs keeps helpers on the public object (`AuroraDocs.make`, `AuroraDocs.ZWSP`, ...) so
 * plugins can use them. That makes a plain "unused function" scan useless: nothing inside the repo
 * may call a helper that a third-party plugin does. This audit lists the exports that no source
 * file, test, example or document mentions, and checks that each one is either gone or listed in
 * scripts/unused-exports.allow.json with a reason. A new unreferenced export therefore has to be
 * a deliberate decision, not an accident.
 *
 *   node scripts/unused-exports.mjs           report and fail on an unlisted export
 *   node scripts/unused-exports.mjs --list    report only
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './compressed-size.mjs';

const ALLOW = path.join(ROOT, 'scripts', 'unused-exports.allow.json');
const SOURCE_DIRS = ['js', 'plugins', 'adapters', 'server', 'sw', 'blocks', 'templates', 'examples'];
const TEXT_DIRS = ['scripts', 'test'];
const DOC_FILES = ['index.d.ts', 'docs/API.md', 'README.md', 'CHANGELOG.md', 'SECURITY-NOTES.md'];
const FILE_RE = /\.(js|mjs|html|php|json|md)$/;

function walk(dir, out) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (FILE_RE.test(entry.name)) out.push(full);
  }
  return out;
}

const files = [];
for (const dir of SOURCE_DIRS.concat(TEXT_DIRS)) walk(path.join(ROOT, dir), files);
// Scripts are tooling, not callers: a helper named in a script is not a used API. Only source,
// tests and docs count.
const callers = files.filter((f) => !f.startsWith(path.join(ROOT, 'scripts')));
const docs = DOC_FILES
  .filter((f) => fs.existsSync(path.join(ROOT, f)))
  .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8'))
  .join('\n');

const defined = new Map();
for (const file of files) {
  if (!file.startsWith(path.join(ROOT, 'js'))) continue;
  const text = fs.readFileSync(file, 'utf8');
  for (const m of text.matchAll(/AuroraDocs\.([A-Za-z_$][\w$]*)\s*=/g)) {
    if (!defined.has(m[1])) defined.set(m[1], path.relative(ROOT, file));
  }
}

const used = new Map();
for (const file of callers) {
  const text = fs.readFileSync(file, 'utf8');
  for (const name of defined.keys()) {
    const re = new RegExp('AuroraDocs\\.' + name.replace(/\$/g, '\\$') + '\\b', 'g');
    const count = (text.match(re) || []).length;
    // The defining assignment itself is not a use.
    const own = file === path.join(ROOT, 'js') ? 0 : (text.match(new RegExp('AuroraDocs\\.' + name.replace(/\$/g, '\\$') + '\\s*=', 'g')) || []).length;
    if (count - own > 0) used.set(name, (used.get(name) || 0) + count - own);
  }
}

const undocumented = [...defined.keys()]
  .filter((name) => !used.has(name))
  .filter((name) => !new RegExp('\\b' + name.replace(/\$/g, '\\$') + '\\b').test(docs))
  .sort();

const allow = JSON.parse(fs.readFileSync(ALLOW, 'utf8'));
const allowNames = new Set(allow.exports.map((e) => e.name));
const unlisted = undocumented.filter((name) => !allowNames.has(name));
const stale = allow.exports.map((e) => e.name).filter((name) => !undocumented.includes(name));

const listOnly = process.argv.includes('--list');
console.log('Unreferenced exports (' + undocumented.length + '):');
for (const name of undocumented) {
  const entry = allow.exports.find((e) => e.name === name);
  console.log('  ' + name + '  [' + defined.get(name) + ']' + (entry ? '  allowed: ' + entry.reason : '  NOT ALLOWED'));
}
if (!undocumented.length) console.log('  (none)');

let failed = false;
if (unlisted.length) {
  failed = true;
  console.error('\nNew unreferenced export(s): ' + unlisted.join(', '));
  console.error('Either use or remove the export, or record why it must stay in scripts/unused-exports.allow.json.');
}
if (stale.length) {
  failed = true;
  console.error('\nAllowlist entries no longer unreferenced (remove them): ' + stale.join(', '));
}
if (failed && !listOnly) process.exit(1);
if (!failed) console.log('\nEvery unreferenced export is a recorded decision.');
