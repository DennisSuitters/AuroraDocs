#!/usr/bin/env node
// Publishes the due entries of a publish-queue index. The queue is the same JSON the
// publish-queue plugin reads: an array of { id, title, publishAt, status?, url? }, or an
// object with an `items` array. It applies the plugin's row rules exactly: a title is required,
// an id must be safe and unique, `publishAt` must carry a zone, an address must be a site path,
// and an unknown status counts as `scheduled`. Only entries with status "scheduled" and a
// publishAt at or before now are sent, one at a time, as POST { id, publishedAt, publishId,
// readAt } to the endpoint. `publishId` stays the same when the same entry is sent again, so a
// host can ignore a repeat after a lost reply; `readAt` says when the queue was read.
//
// A ledger file records each published id, so a rerun after a crash does not publish twice.
// The ledger is written after every success. A failed entry is retried on the next run until
// it reaches --max-attempts. A permanent reply (any 4xx except 408 and 429) is not retried:
// the item is recorded under `stopped` in the ledger and never sent again. A lock file beside
// the ledger stops two writing runs from overlapping; a dry run reads only, so it takes no
// lock.
//
// With --update-queue, a successful entry is also marked `published` with its `publishedAt` in the
// queue file, so the dialog and its badge stop showing it as due. The file is read again before
// each write, so a rebuild or hand edit made during the run is kept. The write is atomic and
// happens after each success; a failed write is reported and does not undo the publish.
//
// --audit reads only and compares the ledger with the queue: it names an entry the ledger says
// published but the queue still lists as scheduled, an id the queue no longer has, and the oldest
// due entry. It exits 1 when the files disagree.
//
// Exit codes: 0 all done, 1 some requests failed (they retry next run) or the audit found a
// mismatch, 2 usage or lock error, 3 at least one item was given up: after --max-attempts, or
// stopped by a permanent reply. 3 wins over 1, because an abandoned post needs a person, not
// another run.
//
// Usage:
//   node scripts/publish-worker.mjs --queue queue.json --endpoint https://host/api/publish
//   node scripts/publish-worker.mjs --queue queue.json --dry-run
//   node scripts/publish-worker.mjs --queue queue.json --endpoint ... --update-queue
//   node scripts/publish-worker.mjs --queue queue.json --audit
//
// Options: --queue FILE, --endpoint URL, --token STR (Authorization: Bearer), --state FILE
// (default .publish-state.json), --now ISO, --max-attempts N (default 5), --update-queue,
// --dry-run, --audit.
import { readFile, writeFile, rename, mkdir, open, unlink } from 'node:fs/promises';
import path from 'node:path';

function parseArgs(argv) {
  const out = {};
  const valued = ['queue', 'endpoint', 'token', 'state', 'now', 'max-attempts'];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') { out.dryRun = true; continue; }
    if (arg === '--update-queue') { out.updateQueue = true; continue; }
    if (arg === '--audit') { out.audit = true; continue; }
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
// The same rule as the plugin: a date-time without a zone would be read in the server's own
// zone, while the dialog drops the row, so the two would disagree on what is due.
const ZONE = /(?:[zZ]|[+-]\d{2}:\d{2})$/;
const STATUSES = ['draft', 'in-review', 'scheduled', 'published'];
const endpoint = args.endpoint || '';
const statePath = args.state || '.publish-state.json';
const lockPath = statePath + '.lock';
const maxAttempts = Number(args['max-attempts']) > 0 ? Math.floor(Number(args['max-attempts'])) : 5;
const now = args.now ? new Date(args.now) : new Date();
if (isNaN(now.getTime())) {
  console.error('FAIL --now is not a valid date');
  process.exit(2);
}
if (!args.queue) {
  console.error('FAIL pass --queue FILE');
  process.exit(2);
}
if (!endpoint && !args.dryRun && !args.audit) {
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

/** The rows of a queue file, in either the array or the { items } form. */
function rowsOf(data) {
  return Array.isArray(data) ? data : data && Array.isArray(data.items) ? data.items : [];
}

/** A site path or an absolute http(s) URL; empty is allowed, as in the plugin. */
function sitePath(value) {
  if (value === undefined || value === null || value === '') return true;
  if (typeof value !== 'string') return false;
  const path = value.trim();
  if (!path) return true;
  if (/[\s\\"'<>]/.test(path) || path.includes('..')) return false;
  if (path.slice(0, 2) === '//') return false;
  return path.charAt(0) === '/' || /^https?:\/\/[^/\s]+/i.test(path);
}

/**
 * Reads the queue and keeps the rows the plugin would keep. A dropped row is silent here,
 * because the dialog reports it; the worker only needs the rows it may publish.
 */
async function loadQueue() {
  const data = JSON.parse(await readFile(args.queue, 'utf8'));
  const seen = new Set();
  const items = [];
  for (const row of rowsOf(data)) {
    if (!row || typeof row !== 'object') continue;
    if (typeof row.id !== 'string' || !ID.test(row.id)) continue;
    if (seen.has(row.id.toLowerCase())) continue;
    if (typeof row.title !== 'string' || !row.title.trim()) continue;
    if (typeof row.publishAt !== 'string' || !ZONE.test(row.publishAt.trim())
      || isNaN(Date.parse(row.publishAt))) continue;
    if (!sitePath(row.url)) continue;
    seen.add(row.id.toLowerCase());
    items.push({
      id: row.id,
      title: row.title.trim().slice(0, 120),
      publishAt: new Date(Date.parse(row.publishAt)).toISOString(),
      status: STATUSES.includes(row.status) ? row.status : 'scheduled'
    });
  }
  items.sort((a, b) => Date.parse(a.publishAt) - Date.parse(b.publishAt));
  return items;
}

async function saveState(state) {
  const dir = path.dirname(path.resolve(statePath));
  await mkdir(dir, { recursive: true });
  const tmp = path.join(dir, '.' + path.basename(statePath) + '.' + process.pid + '.tmp');
  await writeFile(tmp, JSON.stringify(state, null, 2) + '\n');
  await rename(tmp, statePath);
}

/** Writes the queue file atomically, so a crash cannot leave half a JSON document. */
async function saveQueue(data) {
  const file = path.resolve(args.queue);
  const tmp = file + '.' + process.pid + '.' + Math.random().toString(36).slice(2) + '.tmp';
  await writeFile(tmp, JSON.stringify(data, null, 2) + '\n');
  await rename(tmp, file);
}

/**
 * Marks one id published in the queue file, when --update-queue asked for it. The file is read
 * again here, so a rebuild or hand edit made since this run started is kept.
 */
async function markPublished(id, at) {
  if (!args.updateQueue || args.dryRun) return;
  let data;
  try {
    data = JSON.parse(await readFile(args.queue, 'utf8'));
  } catch (error) {
    console.error('WARN could not read the queue: ' + (error && error.message ? error.message : error));
    return;
  }
  const row = rowsOf(data).find((item) => item && typeof item === 'object'
    && typeof item.id === 'string' && item.id.toLowerCase() === id.toLowerCase());
  if (!row || row.status === 'published') return;
  row.status = 'published';
  row.publishedAt = at;
  try {
    await saveQueue(data);
    console.log('QUEUE ' + id + '  marked published');
  } catch (error) {
    // The publish itself succeeded; a queue write must not turn it into a failed request.
    console.error('WARN could not write the queue: ' + (error && error.message ? error.message : error));
  }
}

/** True when a process with this id is still running. */
function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

/** Takes the lock, or exits 2 when another live run holds it. A dead run's lock is removed. */
async function acquireLock() {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const handle = await open(lockPath, 'wx');
      await handle.writeFile(String(process.pid));
      await handle.close();
      return;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      let pid = 0;
      try { pid = Number(await readFile(lockPath, 'utf8')); } catch (readError) { pid = 0; }
      if (pid && isAlive(pid)) {
        console.error('FAIL another publish run holds ' + lockPath + ' (pid ' + pid + ')');
        process.exit(2);
      }
      await unlink(lockPath).catch(() => {});
    }
  }
  console.error('FAIL could not take the publish lock ' + lockPath);
  process.exit(2);
}

async function releaseLock() {
  await unlink(lockPath).catch(() => {});
}

/** True when a reply says the endpoint will refuse this item every time. */
function isPermanent(status) {
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

/** The stored stop reason, for a ledger written by this script or hand-edited. */
function reasonOf(value) {
  return typeof value === 'string' && value ? value : 'permanent failure';
}

// An audit reads only, so it takes no lock and sends nothing.
if (args.audit) {
  const items = await loadQueue();
  const ledger = (await readJson(statePath)) || {};
  const published = ledger.published && typeof ledger.published === 'object' ? ledger.published : {};
  const stopped = ledger.stopped && typeof ledger.stopped === 'object' ? ledger.stopped : {};
  const keys = Object.keys(published);
  const done = new Set(keys.map((id) => id.toLowerCase()));
  const stoppedIds = new Set(Object.keys(stopped).map((id) => id.toLowerCase()));
  const byId = new Map(items.map((item) => [item.id.toLowerCase(), item]));
  let problems = 0;
  for (const id of keys) {
    const item = byId.get(id.toLowerCase());
    if (!item) {
      problems++;
      console.log('MISSING ' + id + '  in the ledger, not in the queue');
    } else if (item.status !== 'published') {
      problems++;
      console.log('AUDIT ' + id + '  ledger says ' + published[id] + ', queue says ' + item.status);
    }
  }
  const pending = items.filter((item) => item.status === 'scheduled'
    && Date.parse(item.publishAt) <= now.getTime()
    && !done.has(item.id.toLowerCase()) && !stoppedIds.has(item.id.toLowerCase()));
  const oldest = pending[0] || null;
  if (oldest) console.log('OLDEST ' + oldest.id + '  due since ' + oldest.publishAt);
  console.log('Audit: ' + keys.length + ' in the ledger, ' + problems
    + (problems === 1 ? ' problem' : ' problems')
    + (oldest ? ', oldest due ' + oldest.id : ', nothing due'));
  process.exit(problems ? 1 : 0);
}

if (!args.dryRun) await acquireLock();
try {
  const ledger = (await readJson(statePath)) || {};
  const published = ledger.published && typeof ledger.published === 'object' ? ledger.published : {};
  const attempts = ledger.attempts && typeof ledger.attempts === 'object' ? ledger.attempts : {};
  // A permanent reply stops an item for good; its reason is kept so a later run can say why.
  const stopped = ledger.stopped && typeof ledger.stopped === 'object' ? ledger.stopped : {};

  let failures = 0;
  let done = 0;
  let gaveUp = 0;
  let stoppedNow = 0;
  const readAt = new Date().toISOString();
  const items = await loadQueue();
  const due = items.filter((item) => item.status === 'scheduled' && Date.parse(item.publishAt) <= now.getTime());
  const nowIso = now.toISOString();

  const pending = [];
  for (const item of due) {
    if (published[item.id]) {
      // An earlier run published it; with --update-queue, finish the queue write it may have missed.
      await markPublished(item.id, published[item.id]);
      console.log('SKIP  ' + item.id + '  already published');
      continue;
    }
    if (stopped[item.id]) {
      gaveUp++;
      console.log('SKIP  ' + item.id + '  stopped: ' + reasonOf(stopped[item.id]));
      continue;
    }
    if ((attempts[item.id] || 0) >= maxAttempts) {
      gaveUp++;
      console.log('SKIP  ' + item.id + '  gave up after ' + attempts[item.id] + ' attempts');
      continue;
    }
    pending.push(item);
  }

  if (args.dryRun) {
    pending.forEach((item) => console.log('DRY   ' + item.id + '  ' + item.publishAt + '  ' + item.title));
    console.log('Summary: ' + due.length + ' due, ' + pending.length + ' would publish, 0 requests (dry run)'
      + (gaveUp ? ', ' + gaveUp + ' gave up' : ''));
  } else {
    for (const item of pending) {
      let ok = false;
      let reason = '';
      let status = 0;
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (args.token) headers.Authorization = 'Bearer ' + args.token;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            id: item.id,
            publishedAt: nowIso,
            publishId: item.id + '@' + item.publishAt,
            readAt
          }),
          signal: AbortSignal.timeout(10000)
        });
        let body = null;
        try {
          body = await res.json();
        } catch (error) {
          body = null;
        }
        status = res.status;
        ok = res.ok && body && body.ok === true;
        if (!ok) reason = 'HTTP ' + status + (body && body.error ? ' ' + body.error : '');
      } catch (error) {
        reason = error && error.message ? error.message : String(error);
      }
      if (ok) {
        done++;
        published[item.id] = nowIso;
        delete attempts[item.id];
        delete stopped[item.id];
        await saveState({ published, attempts, stopped });
        await markPublished(item.id, nowIso);
        console.log('OK    ' + item.id + '  ' + item.title);
      } else if (isPermanent(status)) {
        // The endpoint refused this item for good: retrying cannot help, so say so and stop.
        stoppedNow++;
        stopped[item.id] = reason;
        delete attempts[item.id];
        await saveState({ published, attempts, stopped });
        console.log('STOP  ' + item.id + '  ' + reason);
      } else {
        failures++;
        attempts[item.id] = (attempts[item.id] || 0) + 1;
        await saveState({ published, attempts, stopped });
        console.log('FAIL  ' + item.id + '  ' + reason
          + ' (attempt ' + attempts[item.id] + ' of ' + maxAttempts + ')');
      }
    }

    console.log('Summary: ' + due.length + ' due, ' + done + ' published, ' + failures + ' failed'
      + (gaveUp ? ', ' + gaveUp + ' gave up' : '')
      + (stoppedNow ? ', ' + stoppedNow + ' stopped' : ''));
  }
  // A stop in this run counts as given up, even though the summary lists it separately.
  process.exitCode = gaveUp || stoppedNow ? 3 : failures ? 1 : 0;
} finally {
  if (!args.dryRun) await releaseLock();
}
