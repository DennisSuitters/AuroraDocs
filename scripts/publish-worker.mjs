#!/usr/bin/env node
// Publishes the due entries of a publish-queue index. The queue is the same JSON the
// publish-queue plugin reads: an array of { id, title, publishAt, status?, url? }, or an
// object with an `items` array. Only entries with status "scheduled" and a publishAt at or
// before now are sent, one at a time, as POST { id, publishedAt } to the endpoint.
//
// A ledger file records each published id, so a rerun after a crash does not publish twice.
// The ledger is written after every success. A failed entry is retried on the next run until
// it reaches --max-attempts. A permanent reply (any 4xx except 408 and 429) is not retried:
// the item is recorded under `stopped` in the ledger and never sent again. A lock file beside
// the ledger stops two writing runs from overlapping; a dry run reads only, so it takes no
// lock.
//
// Exit codes: 0 all done, 1 some requests failed (they retry next run), 2 usage or lock
// error, 3 at least one item was given up: after --max-attempts, or stopped by a permanent
// reply. 3 wins over 1, because an abandoned post needs a person, not another run.
//
// Usage:
//   node scripts/publish-worker.mjs --queue queue.json --endpoint https://host/api/publish
//   node scripts/publish-worker.mjs --queue queue.json --dry-run
//
// Options: --queue FILE, --endpoint URL, --token STR (Authorization: Bearer), --state FILE
// (default .publish-state.json), --now ISO, --max-attempts N (default 5), --dry-run.
import { readFile, writeFile, rename, mkdir, open, unlink } from 'node:fs/promises';
import path from 'node:path';

function parseArgs(argv) {
  const out = {};
  const valued = ['queue', 'endpoint', 'token', 'state', 'now', 'max-attempts'];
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
if (!endpoint && !args.dryRun) {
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
  const items = await loadQueue();
  const due = items.filter((item) => item.status === 'scheduled' && Date.parse(item.publishAt) <= now.getTime());
  const nowIso = now.toISOString();

  const pending = [];
  for (const item of due) {
    if (published[item.id]) {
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
          body: JSON.stringify({ id: item.id, publishedAt: nowIso }),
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
