#!/usr/bin/env node
// Publishes the due entries of a publish-queue index. The queue is the same JSON the
// publish-queue plugin reads: an array of { id, title, publishAt, status?, url? }, or an
// object with an `items` array. Only entries with status "scheduled" and a publishAt at or
// before now are sent, one at a time, as POST { id, publishedAt } to the endpoint.
//
// A ledger file records each published id, so a rerun after a crash does not publish twice.
// The ledger is written after every success. Failures are retried on the next run.
//
// Usage:
//   node scripts/publish-worker.mjs --queue queue.json --endpoint https://host/api/publish
//   node scripts/publish-worker.mjs --queue queue.json --dry-run
//
// Options: --queue FILE, --endpoint URL, --token STR (Authorization: Bearer), --state FILE
// (default .publish-state.json), --now ISO, --dry-run.
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import path from 'node:path';

function parseArgs(argv) {
  const out = {};
  const valued = ['queue', 'endpoint', 'token', 'state', 'now'];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') { out.dryRun = true; continue; }
    const key = arg.startsWith('--') ? arg.slice(2) : '';
    if (valued.indexOf(key) < 0) {
      console.error('FAIL unknown option: ' + arg);
      process.exit(2);
    }
    out[key] = argv[++i];
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const ID = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const endpoint = args.endpoint || '';
const statePath = args.state || '.publish-state.json';
const now = args.now ? new Date(args.now) : new Date();
if (isNaN(now.getTime())) {
  console.error('FAIL --now is not a valid date');
  process.exit(2);
}
if (!args.queue) {
  console.error('FAIL pass --queue FILE');
  process.exit(2);
}
if (!endpoint && !args['dry-run']) {
  console.error('FAIL pass --endpoint URL (or --dry-run)');
  process.exit(2);
}

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function loadQueue() {
  const data = JSON.parse(await readFile(args.queue, 'utf8'));
  const rows = Array.isArray(data) ? data : data && Array.isArray(data.items) ? data.items : [];
  const seen = new Set();
  return rows
    .filter((row) => {
      if (!row || typeof row !== 'object' || typeof row.id !== 'string' || !ID.test(row.id)) return false;
      if (seen.has(row.id.toLowerCase())) return false;
      if (typeof row.publishAt !== 'string' || isNaN(Date.parse(row.publishAt))) return false;
      seen.add(row.id.toLowerCase());
      return true;
    })
    .map((row) => ({
      id: row.id,
      title: typeof row.title === 'string' ? row.title.slice(0, 120) : row.id,
      publishAt: new Date(Date.parse(row.publishAt)).toISOString(),
      status: row.status === undefined ? 'scheduled' : row.status
    }))
    .sort((a, b) => Date.parse(a.publishAt) - Date.parse(b.publishAt));
}

async function saveState(state) {
  const dir = path.dirname(path.resolve(statePath));
  await mkdir(dir, { recursive: true });
  const tmp = path.join(dir, '.' + path.basename(statePath) + '.' + process.pid + '.tmp');
  await writeFile(tmp, JSON.stringify(state, null, 2) + '\n');
  await rename(tmp, statePath);
}

const ledger = (await readJson(statePath)) || {};
const published = ledger.published && typeof ledger.published === 'object' ? ledger.published : {};

let failures = 0;
let done = 0;
const items = await loadQueue();
const due = items.filter((item) => item.status === 'scheduled' && Date.parse(item.publishAt) <= now.getTime());
const nowIso = now.toISOString();

if (args.dryRun) {
  let would = 0;
  for (const item of due) {
    if (published[item.id]) {
      console.log('SKIP  ' + item.id + '  already published');
      continue;
    }
    would++;
    console.log('DRY   ' + item.id + '  ' + item.publishAt + '  ' + item.title);
  }
  console.log('Summary: ' + due.length + ' due, ' + would + ' would publish, 0 requests (dry run)');
  process.exit(0);
}

for (const item of due) {
  if (published[item.id]) {
    console.log('SKIP  ' + item.id + '  already published');
    continue;
  }
  let ok = false;
  let reason = '';
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (args.token) headers.Authorization = 'Bearer ' + args.token;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ id: item.id, publishedAt: nowIso }),
      signal: AbortSignal.timeout(10000)
    });
    let body = null;
    try {
      body = await res.json();
    } catch (error) {
      body = null;
    }
    ok = res.ok && body && body.ok === true;
    if (!ok) reason = 'HTTP ' + res.status + (body && body.error ? ' ' + body.error : '');
  } catch (error) {
    reason = error && error.message ? error.message : String(error);
  }
  if (ok) {
    done++;
    published[item.id] = nowIso;
    await saveState({ published });
    console.log('OK    ' + item.id + '  ' + item.title);
  } else {
    failures++;
    console.log('FAIL  ' + item.id + '  ' + reason);
  }
}

console.log('Summary: ' + due.length + ' due, ' + done + ' published, ' + failures + ' failed');
process.exitCode = failures ? 1 : 0;
