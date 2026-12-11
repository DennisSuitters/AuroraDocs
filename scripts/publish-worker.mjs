#!/usr/bin/env node
// Publishes the due entries of a publish-queue index. The queue is the same JSON the
// publish-queue plugin reads: an array of { id, title, publishAt, status?, url? }, or an
// object with an `items` array. It applies the plugin's row rules exactly: a title is required,
// an id must be safe and unique, `publishAt` must carry a zone and name a real day (2026-02-30 is
// not one), an address must be a site path,
// and an unknown status counts as `scheduled`. A row that breaks a rule is named (`DROP`), so a
// queue that silently loses entries is easy to spot. Only entries with status "scheduled" and a
// publishAt at or before now are sent, one at a time, as POST { id, publishedAt, publishId } to
// the endpoint. `publishId` stays the same when the same entry is sent again, so a host can ignore
// a repeat after a lost reply.
//
// A ledger file records each published id, so a rerun after a crash does not publish twice.
// The ledger is written after every success. A failed entry is retried on the next run until
// it reaches --max-attempts. A permanent reply (any 4xx except 408 and 429) is not retried:
// the item is recorded under `stopped` in the ledger and never sent again. `--resume ID` takes
// one or more ids out of `stopped`, so a fixed entry needs no hand edit of the ledger. A lock file
// beside the ledger stops two writing runs from overlapping; a dry run reads only, so it takes no
// lock.
//
// A 429 reply with `Retry-After` sets a wait for that item, and a run before the wait ends skips
// it. --limit N caps how many entries one run sends; the rest wait for the next run. --json prints
// one machine-readable summary on stdout and sends the human lines to stderr.
//
// With --update-queue, a successful entry is also marked `published` with its `publishedAt` in the
// queue file, so the dialog and its badge stop showing it as due. The file is read again before
// each write, and the write is repeated when the file changed in between, so a rebuild or hand edit
// made during the run is kept. The write is atomic and happens after each success; a failed write
// is reported and does not undo the publish.
//
// --audit reads only and compares the ledger with the queue: it names an entry the ledger says
// published but the queue still lists as scheduled, a stopped entry whose row is still set to go
// out, a row the rules dropped, and the oldest due entry. A due entry waits out --grace SEC
// (default 300) before it counts, so an audit between two worker passes does not alarm. It exits 1
// when the files disagree, a row was dropped, an entry is stopped, or an entry is due and still
// waiting, so a timer that runs it learns that the publish job has stopped. A queue that is not
// valid JSON is reported and exits 2, not with a stack trace.
//
// Exit codes: 0 all done, 1 some requests failed (they retry next run) or the audit found a
// mismatch or a due entry, 2 usage or lock error, 3 at least one item was given up: after
// --max-attempts, or stopped by a permanent reply, 4 the queue file could not be written (the
// publish is still in the ledger, and the next run finishes the queue write). 3 wins over 4, and 4
// wins over 1, because an abandoned post needs a person, not another run.
//
// Usage:
//   node scripts/publish-worker.mjs --queue queue.json --endpoint https://host/api/publish
//   node scripts/publish-worker.mjs --queue queue.json --dry-run
//   node scripts/publish-worker.mjs --queue queue.json --endpoint ... --update-queue
//   node scripts/publish-worker.mjs --queue queue.json --audit
//   node scripts/publish-worker.mjs --queue queue.json --endpoint ... --resume bad-id
//   node scripts/publish-worker.mjs --queue queue.json --audit --grace 600
//
// Options: --queue FILE, --endpoint URL, --token STR (Authorization: Bearer), --state FILE
// (default .publish-state.json), --now ISO, --max-attempts N (default 5), --limit N, --grace SEC
// (default 300), --resume ID (repeatable, or a comma list), --update-queue, --dry-run, --audit,
// --json.
import { readFile, writeFile, rename, mkdir, open, unlink } from 'node:fs/promises';
import path from 'node:path';

function parseArgs(argv) {
  const out = {};
  const valued = ['queue', 'endpoint', 'token', 'state', 'now', 'max-attempts', 'limit', 'grace'];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') { out.dryRun = true; continue; }
    if (arg === '--update-queue') { out.updateQueue = true; continue; }
    if (arg === '--audit') { out.audit = true; continue; }
    if (arg === '--json') { out.json = true; continue; }
    // --resume may be repeated, and one value may hold a comma list.
    if (arg === '--resume') {
      const value = argv[++i];
      if (!value) {
        console.error('FAIL --resume needs an id');
        process.exit(2);
      }
      out.resume = (out.resume || []).concat(value.split(','));
      continue;
    }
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
const REASONS = {
  id: 'unsafe or missing id',
  duplicate: 'duplicate id',
  title: 'missing title',
  date: 'missing date or time zone',
  url: 'unsafe address'
};
const endpoint = args.endpoint || '';
const statePath = args.state || '.publish-state.json';
const lockPath = statePath + '.lock';
const maxAttempts = Number(args['max-attempts']) > 0 ? Math.floor(Number(args['max-attempts'])) : 5;
const limit = args.limit === undefined ? 0 : Number(args.limit);
const grace = args.grace === undefined ? 300 : Number(args.grace);
const now = args.now ? new Date(args.now) : new Date();
if (isNaN(now.getTime())) {
  console.error('FAIL --now is not a valid date');
  process.exit(2);
}
if (!args.queue) {
  console.error('FAIL pass --queue FILE');
  process.exit(2);
}
if (args.limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
  console.error('FAIL --limit needs a whole number above 0');
  process.exit(2);
}
if (!Number.isFinite(grace) || grace < 0) {
  console.error('FAIL --grace needs a whole number of seconds, 0 or more');
  process.exit(2);
}
const graceMs = grace * 1000;
if (!endpoint && !args.dryRun && !args.audit) {
  console.error('FAIL pass --endpoint URL (or --dry-run)');
  process.exit(2);
}
const resumeIds = args.resume || [];
for (const id of resumeIds) {
  if (!ID.test(id)) {
    console.error('FAIL --resume needs a safe page id, not ' + JSON.stringify(id));
    process.exit(2);
  }
}
if (resumeIds.length && (args.audit || args.dryRun)) {
  console.error('FAIL --resume writes the ledger, so drop --audit and --dry-run');
  process.exit(2);
}

/** Human output goes to stderr with --json, so stdout holds only the summary object. */
function say(line) {
  if (args.json) console.error(line);
  else console.log(line);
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

/**
 * The ms of a date-time, or NaN when its calendar day does not exist. Date.parse moves
 * 2026-02-30 to March, so the day is checked against the month before the value is trusted.
 */
function realTime(value) {
  if (typeof value !== 'string') return NaN;
  const at = Date.parse(value);
  if (isNaN(at)) return NaN;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (match) {
    const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
    if (!days || day < 1 || day > days) return NaN;
  }
  return at;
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
 * Reads the queue and keeps the rows the plugin would keep, plus the rows it dropped with the
 * reason, so the worker can name them like the dialog does. The rows it returns are the rows it
 * may publish.
 */
async function loadQueue() {
  const data = JSON.parse(await readFile(args.queue, 'utf8'));
  const seen = new Set();
  const items = [];
  const dropped = [];
  const drop = (row, reason) => {
    const id = row && typeof row === 'object' && row.id !== undefined && row.id !== null
      ? String(row.id).slice(0, 64) : '';
    dropped.push({ id, reason: REASONS[reason] });
  };
  for (const row of rowsOf(data)) {
    if (!row || typeof row !== 'object') { drop(row, 'id'); continue; }
    if (typeof row.id !== 'string' || !ID.test(row.id)) { drop(row, 'id'); continue; }
    if (seen.has(row.id.toLowerCase())) { drop(row, 'duplicate'); continue; }
    if (typeof row.title !== 'string' || !row.title.trim()) { drop(row, 'title'); continue; }
    const at = realTime(row.publishAt);
    if (!ZONE.test(typeof row.publishAt === 'string' ? row.publishAt.trim() : '')
      || isNaN(at)) { drop(row, 'date'); continue; }
    if (!sitePath(row.url)) { drop(row, 'url'); continue; }
    seen.add(row.id.toLowerCase());
    items.push({
      id: row.id,
      title: row.title.trim().slice(0, 120),
      publishAt: new Date(at).toISOString(),
      status: STATUSES.includes(row.status) ? row.status : 'scheduled'
    });
  }
  items.sort((a, b) => Date.parse(a.publishAt) - Date.parse(b.publishAt));
  return { items, dropped };
}

/** The queue, or an error a reader can act on: a missing file and bad JSON are not stack traces. */
async function loadQueueOrFail() {
  try {
    return await loadQueue();
  } catch (error) {
    const why = error && error.code === 'ENOENT' ? 'no such file'
      : error instanceof SyntaxError ? 'not valid JSON'
        : (error && error.message) || String(error);
    const fail = new Error('could not read the queue ' + args.queue + ': ' + why);
    fail.queueRead = true;
    throw fail;
  }
}

function reportDrops(dropped) {
  for (const row of dropped) say('DROP  ' + (row.id || '?') + '  ' + row.reason);
}

async function saveState(state) {
  const dir = path.dirname(path.resolve(statePath));
  await mkdir(dir, { recursive: true });
  const tmp = path.join(dir, '.' + path.basename(statePath) + '.' + process.pid + '.tmp');
  await writeFile(tmp, JSON.stringify(state, null, 2) + '\n');
  await rename(tmp, statePath);
}

/**
 * Writes the queue file only when it still holds `before`. A host that rebuilds the file between
 * the read and the rename would otherwise lose its edit, or lose this mark; a mismatch discards
 * the temporary file and the caller reads again.
 */
async function saveQueueIfUnchanged(data, before) {
  const file = path.resolve(args.queue);
  const tmp = file + '.' + process.pid + '.' + Math.random().toString(36).slice(2) + '.tmp';
  await writeFile(tmp, JSON.stringify(data, null, 2) + '\n');
  const current = await readFile(file, 'utf8').catch(() => null);
  if (current !== before) {
    await unlink(tmp).catch(() => {});
    return false;
  }
  await rename(tmp, file);
  return true;
}

/**
 * Marks one id published in the queue file, when --update-queue asked for it. The file is read
 * again here, so a rebuild or hand edit made since this run started is kept. A change during the
 * read-modify-write repeats the step, up to three times. Returns false when the write failed, so
 * the caller can report it in the exit code.
 */
async function markPublished(id, at) {
  if (!args.updateQueue || args.dryRun) return true;
  for (let attempt = 1; attempt <= 3; attempt++) {
    let before;
    let data;
    try {
      before = await readFile(args.queue, 'utf8');
      data = JSON.parse(before);
    } catch (error) {
      console.error('WARN could not read the queue: ' + (error && error.message ? error.message : error));
      return false;
    }
    const row = rowsOf(data).find((item) => item && typeof item === 'object'
      && typeof item.id === 'string' && item.id.toLowerCase() === id.toLowerCase());
    if (!row || row.status === 'published') return true;
    row.status = 'published';
    row.publishedAt = at;
    try {
      if (await saveQueueIfUnchanged(data, before)) {
        say('QUEUE ' + id + '  marked published');
        return true;
      }
      if (attempt < 3) say('QUEUE ' + id + '  queue changed during the write; retrying');
    } catch (error) {
      console.error('WARN could not write the queue: ' + (error && error.message ? error.message : error));
      return false;
    }
  }
  console.error('WARN could not write the queue: it kept changing during the run');
  return false;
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

/** The wait a `Retry-After` header asks for, in ms; 0 when absent or unreadable. */
function retryAfterMs(value) {
  if (!value) return 0;
  const text = String(value).trim();
  if (/^\d+$/.test(text)) return Number(text) * 1000;
  const at = Date.parse(text);
  return isNaN(at) ? 0 : Math.max(0, at - now.getTime());
}

// An audit reads only, so it takes no lock and sends nothing.
if (args.audit) {
  let queueData;
  try {
    queueData = await loadQueueOrFail();
  } catch (error) {
    console.error('FAIL ' + error.message);
    process.exit(2);
  }
  const { items, dropped } = queueData;
  reportDrops(dropped);
  const ledger = (await readJson(statePath)) || {};
  const published = ledger.published && typeof ledger.published === 'object' ? ledger.published : {};
  const attempts = ledger.attempts && typeof ledger.attempts === 'object' ? ledger.attempts : {};
  const stopped = ledger.stopped && typeof ledger.stopped === 'object' ? ledger.stopped : {};
  const retry = ledger.retry && typeof ledger.retry === 'object' ? ledger.retry : {};
  const keys = Object.keys(published);
  const done = new Set(keys.map((id) => id.toLowerCase()));
  const stoppedIds = new Set(Object.keys(stopped).map((id) => id.toLowerCase()));
  const byId = new Map(items.map((item) => [item.id.toLowerCase(), item]));
  // A dropped row never reaches the host, so an audit that finds one fails like a mismatch.
  let problems = dropped.length;
  for (const id of keys) {
    // A published id that has left the queue is normal, so only a surviving row is compared.
    const item = byId.get(id.toLowerCase());
    if (item && item.status !== 'published') {
      problems++;
      say('AUDIT ' + id + '  ledger says ' + published[id] + ', queue says ' + item.status);
    }
  }
  // A permanent reply is a person's job: name it while its row is still set to go out. A row that
  // left the queue or changed status is not a problem any more.
  for (const id of Object.keys(stopped)) {
    const item = byId.get(id.toLowerCase());
    if (!item || item.status !== 'scheduled' || done.has(id.toLowerCase())) continue;
    problems++;
    say('STOPPED ' + id + '  ' + reasonOf(stopped[id]));
  }
  // An entry that waits out a Retry-After is not stuck; the worker will send it when the wait ends.
  const pending = items.filter((item) => item.status === 'scheduled'
    && Date.parse(item.publishAt) <= now.getTime() - graceMs
    && !done.has(item.id.toLowerCase()) && !stoppedIds.has(item.id.toLowerCase())
    && !(retry[item.id] && Date.parse(retry[item.id]) > now.getTime()));
  const oldest = pending[0] || null;
  if (oldest) {
    // A due entry the worker has not published is the sign that the job stopped, so it fails
    // the audit like a ledger mismatch.
    problems++;
    const tries = attempts[oldest.id] || 0;
    say('OLDEST ' + oldest.id + '  due since ' + oldest.publishAt
      + (tries >= maxAttempts ? '  gave up after ' + tries + ' attempts' : ''));
  }
  say('Audit: ' + keys.length + ' in the ledger, ' + problems
    + (problems === 1 ? ' problem' : ' problems')
    + (oldest ? ', oldest due ' + oldest.id : ', nothing due'));
  if (args.json) {
    console.log(JSON.stringify({
      audit: true, queue: args.queue, state: statePath, ledger: keys.length, problems,
      oldest: oldest ? { id: oldest.id, publishAt: oldest.publishAt, attempts: attempts[oldest.id] || 0 } : null,
      dropped
    }));
  }
  process.exit(problems ? 1 : 0);
}

if (!args.dryRun) await acquireLock();
try {
  const ledger = (await readJson(statePath)) || {};
  const published = ledger.published && typeof ledger.published === 'object' ? ledger.published : {};
  const attempts = ledger.attempts && typeof ledger.attempts === 'object' ? ledger.attempts : {};
  const retry = ledger.retry && typeof ledger.retry === 'object' ? ledger.retry : {};
  // A permanent reply stops an item for good; its reason is kept so a later run can say why.
  const stopped = ledger.stopped && typeof ledger.stopped === 'object' ? ledger.stopped : {};

  let failures = 0;
  let done = 0;
  let gaveUp = 0;
  let stoppedNow = 0;
  let waiting = 0;
  let queueErrors = 0;
  const { items, dropped } = await loadQueueOrFail();
  reportDrops(dropped);

  // A person fixed the entry, so let the run send it again.
  if (resumeIds.length) {
    let changed = false;
    for (const id of resumeIds) {
      // An entry at the attempt cap is given up too, though it never got a `stopped` reason.
      if (stopped[id] || (attempts[id] || 0) >= maxAttempts) {
        const capped = !stopped[id];
        delete stopped[id];
        delete attempts[id];
        delete retry[id];
        changed = true;
        say('RESUME ' + id + (capped ? '  was at the attempt cap' : ''));
      } else {
        say('RESUME ' + id + '  was not stopped');
      }
    }
    if (changed) await saveState({ published, attempts, retry, stopped });
  }

  const due = items.filter((item) => item.status === 'scheduled' && Date.parse(item.publishAt) <= now.getTime());
  const nowIso = now.toISOString();

  const pending = [];
  for (const item of due) {
    if (published[item.id]) {
      // An earlier run published it; with --update-queue, finish the queue write it may have missed.
      if (!await markPublished(item.id, published[item.id])) queueErrors++;
      say('SKIP  ' + item.id + '  already published');
      continue;
    }
    if (stopped[item.id]) {
      gaveUp++;
      say('SKIP  ' + item.id + '  stopped: ' + reasonOf(stopped[item.id]));
      continue;
    }
    const waitUntil = retry[item.id] ? Date.parse(retry[item.id]) : 0;
    if (waitUntil && waitUntil > now.getTime()) {
      waiting++;
      say('SKIP  ' + item.id + '  retry after ' + retry[item.id]);
      continue;
    }
    if (waitUntil) delete retry[item.id];
    if ((attempts[item.id] || 0) >= maxAttempts) {
      gaveUp++;
      say('SKIP  ' + item.id + '  gave up after ' + attempts[item.id] + ' attempts');
      continue;
    }
    pending.push(item);
  }

  const batch = limit ? pending.slice(0, limit) : pending;
  const left = pending.length - batch.length;

  if (args.dryRun) {
    batch.forEach((item) => say('DRY   ' + item.id + '  ' + item.publishAt + '  ' + item.title));
    say('Summary: ' + due.length + ' due, ' + batch.length + ' would publish, 0 requests (dry run)'
      + (gaveUp ? ', ' + gaveUp + ' gave up' : '')
      + (waiting ? ', ' + waiting + ' waiting' : '')
      + (left ? ', ' + left + ' left for the next run' : ''));
  } else {
    for (const item of batch) {
      let ok = false;
      let reason = '';
      let status = 0;
      let wait = 0;
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (args.token) headers.Authorization = 'Bearer ' + args.token;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            id: item.id,
            publishedAt: nowIso,
            publishId: item.id + '@' + item.publishAt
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
        if (!ok) {
          reason = 'HTTP ' + status + (body && body.error ? ' ' + body.error : '');
          // A busy host says when to come back; sending again before that ignores its request.
          wait = retryAfterMs(res.headers.get('retry-after'));
        }
      } catch (error) {
        reason = error && error.message ? error.message : String(error);
      }
      if (ok) {
        done++;
        published[item.id] = nowIso;
        delete attempts[item.id];
        delete stopped[item.id];
        delete retry[item.id];
        await saveState({ published, attempts, retry, stopped });
        if (!await markPublished(item.id, nowIso)) queueErrors++;
        say('OK    ' + item.id + '  ' + item.title);
      } else if (isPermanent(status)) {
        // The endpoint refused this item for good: retrying cannot help, so say so and stop.
        stoppedNow++;
        stopped[item.id] = reason;
        delete attempts[item.id];
        delete retry[item.id];
        await saveState({ published, attempts, retry, stopped });
        say('STOP  ' + item.id + '  ' + reason);
      } else {
        failures++;
        attempts[item.id] = (attempts[item.id] || 0) + 1;
        if (wait) retry[item.id] = new Date(now.getTime() + wait).toISOString();
        await saveState({ published, attempts, retry, stopped });
        say('FAIL  ' + item.id + '  ' + reason
          + ' (attempt ' + attempts[item.id] + ' of ' + maxAttempts + ')'
          + (wait ? '  retry after ' + retry[item.id] : ''));
      }
    }

    say('Summary: ' + due.length + ' due, ' + done + ' published, ' + failures + ' failed'
      + (gaveUp ? ', ' + gaveUp + ' gave up' : '')
      + (stoppedNow ? ', ' + stoppedNow + ' stopped' : '')
      + (waiting ? ', ' + waiting + ' waiting' : '')
      + (left ? ', ' + left + ' left for the next run' : '')
      + (queueErrors ? ', ' + queueErrors + ' queue write failed' : ''));
  }
  if (args.json) {
    console.log(JSON.stringify({
      audit: false, queue: args.queue, state: statePath, due: due.length,
      published: done, failed: failures, gaveUp, stopped: stoppedNow, waiting,
      limited: left, queueErrors, dropped
    }));
  }
  // A stop in this run counts as given up, even though the summary lists it separately.
  process.exitCode = gaveUp || stoppedNow ? 3 : queueErrors ? 4 : failures ? 1 : 0;
} catch (error) {
  if (error && error.queueRead) {
    console.error('FAIL ' + error.message);
    process.exitCode = 2;
  } else {
    throw error;
  }
} finally {
  if (!args.dryRun) await releaseLock();
}
