#!/usr/bin/env node
// Saved fuzz cases and failure archives.
//
// A fuzz failure is only useful if the exact input can be replayed. This module writes failing
// cases as small JSON files, keyed by a digest of their content so repeated runs do not duplicate
// them, and reads a directory back for the next run. The sanitize and URL fuzzer scripts import
// it; the CLI prints or fills a corpus directory by hand.
//
//   node scripts/fuzz-seeds.mjs --list <dir>
//   node scripts/fuzz-seeds.mjs --archive <dir> <cases.json>
//   node scripts/fuzz-seeds.mjs --help
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const KINDS = new Set(['html', 'hostile', 'css', 'url']);

/** Stable identity of one case, independent of its key order or filename. */
export function corpusCaseKey(entry) {
  const stable = {
    kind: entry.kind || (typeof entry.url === 'string' ? 'url' : entry.css ? 'css' : entry.hostile ? 'hostile' : 'html'),
    html: typeof entry.html === 'string' ? entry.html : undefined,
    custom: entry.custom || undefined,
    url: typeof entry.url === 'string' ? entry.url : undefined
  };
  return crypto.createHash('sha256').update(JSON.stringify(stable)).digest('hex');
}

/** Fills defaults and rejects entries that have neither HTML nor a URL. */
export function normalizeCase(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    throw new Error('fuzz seed: each case must be an object');
  }
  const hasHtml = typeof entry.html === 'string';
  const hasUrl = typeof entry.url === 'string';
  if (!hasHtml && !hasUrl) throw new Error('fuzz seed: a case needs an html or url string');
  const kind = KINDS.has(entry.kind) ? entry.kind : hasUrl ? 'url' : entry.css ? 'css' : entry.hostile ? 'hostile' : 'html';
  const out = {
    kind,
    html: hasHtml ? entry.html : undefined,
    custom: hasHtml ? (entry.custom || null) : undefined,
    hostile: kind === 'hostile',
    css: kind === 'css',
    url: hasUrl ? entry.url : undefined
  };
  for (const key of ['category', 'source', 'seed', 'caseIndex', 'engine', 'detail']) {
    if (entry[key] !== undefined) out[key] = entry[key];
  }
  out.key = corpusCaseKey(out);
  return out;
}

/** Writes cases to `dir` as `<kind>-<digest>.json`. Existing identical files are kept. */
export function archiveCases(dir, cases, metadata = {}) {
  const target = path.resolve(dir);
  fs.mkdirSync(target, { recursive: true });
  const written = [];
  const skipped = [];
  for (const raw of cases || []) {
    const item = normalizeCase(raw);
    const filename = item.kind + '-' + item.key.slice(0, 16) + '.json';
    const file = path.join(target, filename);
    const body = JSON.stringify({ ...metadata, ...item }, null, 2) + '\n';
    if (fs.existsSync(file)) {
      skipped.push(filename);
      continue;
    }
    fs.writeFileSync(file, body);
    written.push(filename);
  }
  return { dir: target, written, skipped };
}

/** Reads every `*.json` case file in `dir`, sorted by filename. Missing dir means an empty list. */
export function loadSavedCases(dir) {
  if (!dir) return [];
  const target = path.resolve(dir);
  if (!fs.existsSync(target)) return [];
  const files = fs.readdirSync(target).filter((name) => name.endsWith('.json')).sort();
  const out = [];
  for (const name of files) {
    const file = path.join(target, name);
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (err) {
      throw new Error('fuzz seed: invalid JSON in ' + file + ': ' + err.message);
    }
    const list = Array.isArray(parsed) ? parsed : [parsed];
    for (const item of list) out.push(normalizeCase(item));
  }
  return out;
}

/** Counts cases by kind, for a short CI summary. */
export function summarizeCorpus(cases) {
  const counts = { html: 0, hostile: 0, css: 0, url: 0, total: 0 };
  for (const raw of cases || []) {
    const kind = normalizeCase(raw).kind;
    counts[kind] += 1;
    counts.total += 1;
  }
  return counts;
}

function main(argv) {
  const args = argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) {
    console.log('Usage: node scripts/fuzz-seeds.mjs --list <dir>');
    console.log('       node scripts/fuzz-seeds.mjs --archive <dir> <cases.json>');
    return 0;
  }
  if (args[0] === '--list') {
    if (!args[1]) {
      console.error('fuzz-seeds: --list needs a directory');
      return 2;
    }
    const cases = loadSavedCases(args[1]);
    console.log(JSON.stringify(summarizeCorpus(cases), null, 2));
    return 0;
  }
  if (args[0] === '--archive') {
    if (!args[1] || !args[2]) {
      console.error('fuzz-seeds: --archive needs a directory and a JSON case file');
      return 2;
    }
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(args[2], 'utf8'));
    } catch (err) {
      console.error('fuzz-seeds: cannot read ' + args[2] + ': ' + err.message);
      return 2;
    }
    const list = Array.isArray(parsed) ? parsed : [parsed];
    const result = archiveCases(args[1], list);
    console.log(JSON.stringify({ dir: result.dir, written: result.written.length, skipped: result.skipped.length }));
    return 0;
  }
  console.error('fuzz-seeds: unknown option ' + args[0]);
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  process.exitCode = main(process.argv);
}
