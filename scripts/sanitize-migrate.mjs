#!/usr/bin/env node
// Re-sanitises saved AuroraDocs HTML files with the current shared policy.
//
//   node scripts/sanitize-migrate.mjs --check <save-dir> [...]
//   node scripts/sanitize-migrate.mjs --write <save-dir> [...]
//
// Each <id>.html is sanitised in its saved markup profile. A <id>.markup.json sidecar is
// created or updated with the current policyVersion, policyHash and checksum. --check writes
// nothing and exits 1 when any document or sidecar is out of date; --write updates them
// atomically and exits 0. Errors exit 2. Use --force to migrate a document whose existing
// sidecar checksum no longer matches its HTML. Add --json for machine-readable output.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { sanitizeReport, formatMarkup, POLICY_VERSION, POLICY_HASH } from '../server/render.mjs';

const MARKUP_MODES = ['html', 'plain', 'email'];

function usage(code = 0) {
  const out = code === 0 ? console.log : console.error;
  out('Usage: node scripts/sanitize-migrate.mjs --check|--write [--force] [--json] <dir-or-html> [...]');
  process.exit(code);
}

function checksum(text) {
  return 'sha256:' + crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function parseArgs(argv) {
  const opts = { write: false, check: false, force: false, json: false, paths: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--write') opts.write = true;
    else if (arg === '--check') opts.check = true;
    else if (arg === '--force') opts.force = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') usage(0);
    else if (arg === '--dir') {
      if (!argv[i + 1]) usage(2);
      opts.paths.push(argv[++i]);
    } else if (arg.startsWith('--dir=')) opts.paths.push(arg.slice(6));
    else if (arg.startsWith('-')) {
      console.error('sanitize-migrate: unknown option ' + arg);
      usage(2);
    } else opts.paths.push(arg);
  }
  if (opts.write && opts.check) {
    console.error('sanitize-migrate: use --check or --write, not both');
    process.exit(2);
  }
  if (!opts.paths.length) usage(2);
  return opts;
}

function collectHtml(target, out, errors) {
  let stat;
  try {
    stat = fs.statSync(target);
  } catch (err) {
    errors.push({ file: target, error: 'cannot read path: ' + err.message });
    return;
  }
  if (stat.isFile()) {
    if (target.toLowerCase().endsWith('.html')) out.add(path.resolve(target));
    else errors.push({ file: target, error: 'expected a .html file or a directory' });
    return;
  }
  if (!stat.isDirectory()) {
    errors.push({ file: target, error: 'not a file or directory' });
    return;
  }
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(target, entry.name);
    if (entry.isDirectory()) collectHtml(full, out, errors);
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.html')) out.add(path.resolve(full));
  }
}

function readSidecar(htmlFile) {
  const dir = path.dirname(htmlFile);
  const id = path.basename(htmlFile, path.extname(htmlFile));
  const metaFile = path.join(dir, id + '.markup.json');
  const legacyFile = path.join(dir, id + '.markup');
  let meta = null;
  if (fs.existsSync(metaFile)) {
    const parsed = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('sidecar is not a JSON object');
    }
    meta = parsed;
  } else {
    let markup = 'html';
    if (fs.existsSync(legacyFile)) {
      const legacy = fs.readFileSync(legacyFile, 'utf8').trim().toLowerCase();
      if (MARKUP_MODES.includes(legacy)) markup = legacy;
    }
    meta = { version: 1, markup, saved: null };
  }
  const markup = String(meta.markup || 'html').trim().toLowerCase();
  if (!MARKUP_MODES.includes(markup)) throw new Error('unknown markup profile ' + JSON.stringify(meta.markup));
  return { id, metaFile, legacyFile, meta, markup, sidecarPresent: fs.existsSync(metaFile) };
}

function atomicWrite(file, text) {
  let mode = 0o600;
  try { mode = fs.statSync(file).mode & 0o777; } catch (err) { /* new file */ }
  const tmp = file + '.' + process.pid + '.' + Math.random().toString(36).slice(2) + '.tmp';
  fs.writeFileSync(tmp, text, { encoding: 'utf8', mode });
  fs.chmodSync(tmp, mode);
  fs.renameSync(tmp, file);
}

function migrateFile(htmlFile, opts, errors) {
  let original, sidecar;
  try {
    original = fs.readFileSync(htmlFile, 'utf8');
    sidecar = readSidecar(htmlFile);
  } catch (err) {
    errors.push({ file: htmlFile, error: err.message });
    return null;
  }
  const { id, metaFile, meta, markup, sidecarPresent } = sidecar;
  const previousChecksum = meta.checksum || null;
  const actualOld = checksum(original);
  if (previousChecksum && previousChecksum !== actualOld && !opts.force) {
    errors.push({
      file: htmlFile,
      error: 'sidecar checksum ' + previousChecksum + ' does not match HTML ' + actualOld
        + '; use --force to migrate it anyway'
    });
    return null;
  }
  const sanitized = sanitizeReport(original, { allowYouTube: markup === 'html' });
  const clean = markup === 'html' ? sanitized.html : formatMarkup(sanitized.html, markup);
  const newChecksum = checksum(clean);
  const htmlChanged = clean !== original;
  const policyChanged = meta.policyVersion !== POLICY_VERSION || meta.policyHash !== POLICY_HASH;
  const checksumChanged = meta.checksum !== newChecksum;
  const metaChanged = meta.version !== 1 || meta.markup !== markup
    || meta.checksumAlgorithm !== 'sha256' || !sidecarPresent;
  const changed = htmlChanged || policyChanged || checksumChanged || metaChanged;
  const nextMeta = Object.assign({}, meta, {
    version: 1,
    markup,
    saved: meta.saved === undefined ? null : meta.saved,
    checksum: newChecksum,
    checksumAlgorithm: 'sha256',
    policyVersion: POLICY_VERSION,
    policyHash: POLICY_HASH
  });
  const result = {
    file: htmlFile,
    id,
    markup,
    changed,
    updated: false,
    htmlChanged,
    policyChanged,
    checksumChanged,
    previousPolicyVersion: Object.prototype.hasOwnProperty.call(meta, 'policyVersion') ? meta.policyVersion : null,
    previousPolicyHash: Object.prototype.hasOwnProperty.call(meta, 'policyHash') ? meta.policyHash : null,
    policyVersion: POLICY_VERSION,
    policyHash: POLICY_HASH,
    previousChecksum,
    checksum: newChecksum,
    report: sanitized.report
  };
  if (opts.write && changed) {
    try {
      if (htmlChanged) atomicWrite(htmlFile, clean);
      atomicWrite(metaFile, JSON.stringify(nextMeta, null, 2) + '\n');
      result.updated = true;
    } catch (err) {
      errors.push({ file: htmlFile, error: 'could not write: ' + err.message });
      return null;
    }
  }
  return result;
}

function shortCounts(report) {
  const counts = report && report.counts ? report.counts : {};
  return Object.keys(counts).map((k) => k + '=' + counts[k]).join(' ');
}

const opts = parseArgs(process.argv.slice(2));
const mode = opts.write ? 'write' : 'check';
const errors = [];
const files = new Set();
for (const target of opts.paths) collectHtml(target, files, errors);
const results = [];
for (const file of [...files].sort()) {
  const result = migrateFile(file, opts, errors);
  if (result) results.push(result);
}

const changedCount = results.filter((r) => r.changed).length;
if (opts.json) {
  console.log(JSON.stringify({
    mode,
    policy: { version: POLICY_VERSION, hash: POLICY_HASH },
    changed: changedCount,
    files: results,
    errors
  }, null, 2));
} else {
  for (const r of results) {
    if (!r.changed) {
      console.log('OK ' + r.file);
      continue;
    }
    const verb = mode === 'write' ? 'UPDATED' : 'WOULD UPDATE';
    console.log(verb + ' ' + r.file + ' markup=' + r.markup
      + ' html=' + (r.htmlChanged ? 'changed' : 'unchanged')
      + ' policy=' + r.previousPolicyVersion + '->' + r.policyVersion
      + ' ' + shortCounts(r.report));
    for (const reason of r.report.reasons) {
      console.log('  ' + reason.kind + ' ' + reason.target + ': ' + reason.reason);
    }
  }
  for (const err of errors) console.error('ERROR ' + err.file + ': ' + err.error);
  console.log(mode === 'write'
    ? 'sanitize-migrate: updated ' + changedCount + ' of ' + results.length + ' file(s)'
    : 'sanitize-migrate: ' + changedCount + ' of ' + results.length + ' file(s) need an update');
}

if (errors.length) process.exit(2);
if (mode === 'check' && changedCount > 0) process.exit(1);
process.exit(0);
