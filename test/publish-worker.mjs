// Checks scripts/publish-worker.mjs against a local endpoint: due items only, one request
// each, a ledger that makes a rerun idempotent, retryable and permanent failures, auth.
import { createServer } from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, chmod, open, rename, writeFile, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The suite runs each check from test/, so resolve the worker from this file, not the cwd.
const WORKER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts/publish-worker.mjs');
let ok = true;
const note = (name, pass, extra = '') => {
  if (!pass) { ok = false; process.exitCode = 1; }
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + name + (extra ? '  ' + extra : ''));
};

const posts = [];
// A test can edit the queue while a request is in flight, as a host rebuild would.
let onPost = null;
const server = createServer((req, res) => {
  let raw = '';
  req.on('data', (chunk) => { raw += chunk; });
  req.on('end', async () => {
    let body = {};
    try { body = JSON.parse(raw); } catch (error) { body = {}; }
    posts.push({ url: req.url, authorization: req.headers.authorization, body });
    if (onPost) { const hook = onPost; onPost = null; await hook(body); }
    // A 422 is permanent (the endpoint will refuse it again); a 503 is worth a retry; a 429
    // asks for a wait with Retry-After.
    const status = body.id === 'bad' ? 422 : body.id === 'flaky' ? 503 : body.id === 'slow' ? 429
      : body.id.indexOf('fail') === 0 ? 500 : 200;
    const headers = { 'Content-Type': 'application/json' };
    if (body.id === 'slow') headers['Retry-After'] = '120';
    res.writeHead(status, headers);
    res.end(JSON.stringify(status === 200 ? { ok: true } : { ok: false, error: 'nope' }));
  });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const endpoint = 'http://127.0.0.1:' + server.address().port + '/api/publish';

const dir = await mkdtemp(path.join(tmpdir(), 'ad-publish-'));
const queuePath = path.join(dir, 'queue.json');
const statePath = path.join(dir, 'state.json');
const queue = [
  { id: 'due', title: 'Due page', publishAt: '2020-01-01T00:00:00Z', status: 'scheduled', url: '/due/' },
  { id: 'fail', title: 'Failing page', publishAt: '2020-02-01T00:00:00Z', status: 'scheduled', url: '/fail/' },
  { id: 'bad', title: 'Bad payload', publishAt: '2020-03-01T00:00:00Z', status: 'scheduled', url: '/bad/' },
  { id: 'flaky', title: 'Flaky page', publishAt: '2020-04-01T00:00:00Z', status: 'scheduled', url: '/flaky/' },
  { id: 'future', title: 'Future page', publishAt: '2035-01-01T00:00:00Z', status: 'scheduled', url: '/future/' },
  { id: 'published', title: 'Old page', publishAt: '2020-01-01T00:00:00Z', status: 'published', url: '/old/' },
  { id: 'Bad Id', title: 'Bad id', publishAt: '2020-01-01T00:00:00Z', status: 'scheduled' },
  // The dialog drops a date without a zone; the worker must drop it too.
  { id: 'nozone', title: 'No zone', publishAt: '2020-01-01T00:00:00', status: 'scheduled' },
  // Date.parse would move this day to March; the worker must drop it instead.
  { id: 'impossible', title: 'Impossible date', publishAt: '2026-02-30T00:00:00Z', status: 'scheduled' }
];
await writeFile(queuePath, JSON.stringify(queue));

function run(extra) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [WORKER,
      '--queue', queuePath, '--endpoint', endpoint, '--state', statePath,
      '--now', '2026-01-01T00:00:00Z', '--token', 'secret', ...extra],
    { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    const timer = setTimeout(() => child.kill('SIGKILL'), 20000);
    child.on('close', (status, signal) => {
      clearTimeout(timer);
      resolve({ status, signal, stdout, stderr });
    });
  });
}

const first = await run([]);
const firstIds = posts.map((post) => post.body.id);
note('the first run publishes the due item and reports the failures',
  firstIds.indexOf('due') >= 0 && firstIds.indexOf('fail') >= 0
  && firstIds.indexOf('flaky') >= 0 && firstIds.indexOf('bad') >= 0, JSON.stringify(firstIds));
note('a permanent reply stops the item and the run exits 3',
  first.status === 3 && /STOP  bad  HTTP 422/.test(first.stdout), 'exit=' + first.status + ' ' + first.stdout.trim());
note('future, published and invalid entries are not sent',
  firstIds.indexOf('future') < 0 && firstIds.indexOf('published') < 0
  && firstIds.indexOf('Bad Id') < 0
  && firstIds.indexOf('nozone') < 0,
  JSON.stringify(firstIds));
note('a row the worker drops is named with its reason',
  /DROP  Bad Id  unsafe or missing id/.test(first.stdout)
  && /DROP  nozone  missing date or time zone/.test(first.stdout)
  && /DROP  impossible  missing date or time zone/.test(first.stdout), first.stdout.trim());
note('the request carries the bearer token and a publish time',
  posts.length === 4 && posts.every((post) => post.authorization === 'Bearer secret')
  && posts.every((post) => post.body.publishedAt === '2026-01-01T00:00:00.000Z'),
  JSON.stringify(posts.map((post) => post.authorization)));
note('the request carries a repeat-safe publish id',
  posts.every((post) => post.body.publishId.indexOf(post.body.id + '@') === 0
    && !Number.isNaN(Date.parse(post.body.publishId.slice(post.body.id.length + 1)))),
  JSON.stringify(posts[0].body));
const saved = JSON.parse(await readFile(statePath, 'utf8'));
note('the ledger records the success, the retryable failures and the stopped item',
  !!saved.published.due && !saved.published.fail && saved.attempts.fail === 1
  && saved.attempts.flaky === 1 && !('bad' in saved.attempts)
  && saved.stopped.bad === 'HTTP 422 nope', JSON.stringify(saved));

// The second run uses the object form of the queue. Only the retryable items are sent again.
await writeFile(queuePath, JSON.stringify({ items: queue }));
const before = posts.length;
const second = await run([]);
const secondIds = posts.slice(before).map((post) => post.body.id);
note('a rerun skips the published and stopped items and retries the failures',
  JSON.stringify(secondIds) === JSON.stringify(['fail', 'flaky']), JSON.stringify(secondIds));
note('a stopped item is reported with its reason',
  /SKIP  bad  stopped: HTTP 422 nope/.test(second.stdout), second.stdout.trim());
note('the due item was posted exactly once and the stopped item once',
  posts.filter((post) => post.body.id === 'due').length === 1
  && posts.filter((post) => post.body.id === 'bad').length === 1);
const afterSecond = JSON.parse(await readFile(statePath, 'utf8'));
note('a retryable attempt is counted in the ledger',
  afterSecond.attempts && afterSecond.attempts.fail === 2 && afterSecond.attempts.flaky === 2,
  JSON.stringify(afterSecond.attempts));

// A fresh state with the same queue has nothing stopped, so a dry run exits zero.
const freshState = path.join(dir, 'fresh-state.json');
const dryFresh = await run(['--dry-run', '--state', freshState]);
note('a dry run makes no request and exits zero', dryFresh.status === 0
  && posts.length === before + 2 && /would publish/.test(dryFresh.stdout), 'exit=' + dryFresh.status);

const dry = await run(['--dry-run']);
note('a dry run with a stopped item exits 3 and sends nothing',
  dry.status === 3 && posts.length === before + 2 && /stopped: HTTP 422 nope/.test(dry.stdout),
  'exit=' + dry.status);

// A queue whose only failure is retryable keeps exit code 1.
const retryQueue = path.join(dir, 'retry-queue.json');
await writeFile(retryQueue, JSON.stringify([queue[1]]));
const retryOnly = await run(['--queue', retryQueue, '--state', path.join(dir, 'retry-state.json')]);
note('a retryable failure alone exits 1', retryOnly.status === 1, 'exit=' + retryOnly.status);

const unknown = await run(['--bogus']);
note('an unknown option is refused', unknown.status === 2 && /unknown option/.test(unknown.stderr),
  'exit=' + unknown.status + ' ' + unknown.stderr.trim());

const capped = await run(['--max-attempts', '1']);
note('items at the attempt cap are skipped and the run exits 3',
  capped.status === 3 && /gave up after 2 attempts/.test(capped.stdout)
  && posts.length === before + 3, 'exit=' + capped.status + ' ' + capped.stdout.trim());

// One new item fails and the capped items are given up in the same run: code 3 must win.
await writeFile(queuePath, JSON.stringify({ items: [...queue,
  { id: 'fail2', title: 'Second failure', publishAt: '2020-05-01T00:00:00Z', status: 'scheduled' }] }));
const mixed = await run(['--max-attempts', '1']);
note('a run with a failure and a given-up item exits 3 and reports both',
  mixed.status === 3 && /FAIL  fail2/.test(mixed.stdout) && /gave up/.test(mixed.stdout),
  'exit=' + mixed.status + ' ' + mixed.stdout.trim());

await writeFile(statePath + '.lock', String(process.pid));
const locked = await run([]);
const dryLocked = await run(['--dry-run']);
await rm(statePath + '.lock', { force: true });
note('a live lock stops a second run', locked.status === 2 && /another publish run/.test(locked.stderr),
  'exit=' + locked.status + ' ' + locked.stderr.trim());
// Status 3 here is the stopped item, not the lock: a held lock would be status 2.
note('a dry run ignores the lock', dryLocked.status === 3 && /dry run/.test(dryLocked.stdout)
  && !/another publish run/.test(dryLocked.stderr),
  'exit=' + dryLocked.status + ' ' + dryLocked.stdout.trim());

// --update-queue marks a published id in the queue, so the dialog and its badge stop showing it.
const updatePath = path.join(dir, 'update-queue.json');
const updateState = path.join(dir, 'update-state.json');
await writeFile(updatePath, JSON.stringify({ items: [
  { id: 'up', title: 'Update me', publishAt: '2020-01-01T00:00:00Z', status: 'scheduled', url: '/up/' },
  { id: 'stay', title: 'Stay scheduled', publishAt: '2035-01-01T00:00:00Z', status: 'scheduled' }
] }));
const updateRun = await run(['--queue', updatePath, '--state', updateState, '--update-queue']);
const updatedQueue = JSON.parse(await readFile(updatePath, 'utf8'));
note('--update-queue marks a published entry and records when it went out',
  updateRun.status === 0 && updatedQueue.items[0].status === 'published'
  && updatedQueue.items[0].publishedAt === '2026-01-01T00:00:00.000Z'
  && updatedQueue.items[1].status === 'scheduled' && /QUEUE up  marked published/.test(updateRun.stdout),
  'exit=' + updateRun.status + ' ' + JSON.stringify(updatedQueue.items.map((row) => row.status)));
const beforeUpdateAgain = posts.length;
const updateAgain = await run(['--queue', updatePath, '--state', updateState, '--update-queue']);
note('an entry marked published is not sent again',
  updateAgain.status === 0 && posts.length === beforeUpdateAgain
  && posts.filter((post) => post.body.id === 'up').length === 1,
  'posts=' + posts.length + ' exit=' + updateAgain.status);

// A host rebuild during a run must not be lost when --update-queue rewrites the file.
const racePath = path.join(dir, 'race-queue.json');
const raceState = path.join(dir, 'race-state.json');
await writeFile(racePath, JSON.stringify([
  { id: 'race1', title: 'Race one', publishAt: '2020-01-01T00:00:00Z', status: 'scheduled' }
]));
onPost = async (body) => {
  if (body.id !== 'race1') return;
  const rows = JSON.parse(await readFile(racePath, 'utf8'));
  rows.push({ id: 'race-new', title: 'Added during the run', publishAt: '2035-01-01T00:00:00Z', status: 'scheduled' });
  await writeFile(racePath, JSON.stringify(rows));
};
const raceRun = await run(['--queue', racePath, '--state', raceState, '--update-queue']);
const raceQueue = JSON.parse(await readFile(racePath, 'utf8'));
const raceRow = raceQueue.find((row) => row.id === 'race1');
note('a queue edit made during a run survives the --update-queue write',
  raceRun.status === 0 && !!raceRow && raceRow.status === 'published'
  && raceRow.publishedAt === '2026-01-01T00:00:00.000Z'
  && raceQueue.some((row) => row.id === 'race-new'), JSON.stringify(raceQueue));

// --audit compares the ledger with the queue and names the oldest due entry.
const auditClean = await run(['--queue', updatePath, '--state', updateState, '--audit']);
note('--audit reports a matching queue and ledger and exits 0',
  auditClean.status === 0 && /Audit: 1 in the ledger, 0 problems, nothing due/.test(auditClean.stdout),
  'exit=' + auditClean.status + ' ' + auditClean.stdout.trim());

const mismatchPath = path.join(dir, 'mismatch-queue.json');
const mismatchState = path.join(dir, 'mismatch-state.json');
await writeFile(mismatchPath, JSON.stringify([
  { id: 'up', title: 'Update me', publishAt: '2020-01-01T00:00:00Z', status: 'scheduled' }
]));
await writeFile(mismatchState, JSON.stringify({ published: { up: '2026-01-01T00:00:00.000Z' } }));
const auditBroken = await run(['--queue', mismatchPath, '--state', mismatchState, '--audit']);
note('--audit names an entry the ledger says published but the queue does not, and exits 1',
  auditBroken.status === 1 && /AUDIT up  ledger says/.test(auditBroken.stdout)
  && /1 problem/.test(auditBroken.stdout),
  'exit=' + auditBroken.status + ' ' + auditBroken.stdout.trim());

const oldestPath = path.join(dir, 'oldest-queue.json');
await writeFile(oldestPath, JSON.stringify([
  { id: 'later-due', title: 'Later due', publishAt: '2021-01-01T00:00:00Z', status: 'scheduled' },
  { id: 'early-due', title: 'Early due', publishAt: '2020-01-01T00:00:00Z', status: 'scheduled' }
]));
const auditOldest = await run(['--queue', oldestPath, '--state', path.join(dir, 'empty-state.json'), '--audit']);
note('--audit names a due entry that is still waiting and exits 1',
  auditOldest.status === 1 && /OLDEST early-due  due since 2020-01-01T00:00:00.000Z/.test(auditOldest.stdout)
  && /1 problem/.test(auditOldest.stdout),
  'exit=' + auditOldest.status + ' ' + auditOldest.stdout.trim());

// --limit caps one run and says how many entries wait for the next one.
const limitPath = path.join(dir, 'limit-queue.json');
await writeFile(limitPath, JSON.stringify([
  { id: 'lim-a', title: 'Limit A', publishAt: '2020-01-01T00:00:00Z', status: 'scheduled' },
  { id: 'lim-b', title: 'Limit B', publishAt: '2020-02-01T00:00:00Z', status: 'scheduled' },
  { id: 'lim-c', title: 'Limit C', publishAt: '2020-03-01T00:00:00Z', status: 'scheduled' }
]));
const limitedRun = await run(['--queue', limitPath, '--state', path.join(dir, 'limit-state.json'),
  '--limit', '2', '--dry-run']);
note('--limit sends only that many entries and says how many are left',
  limitedRun.status === 0 && limitedRun.stdout.split('\n').filter((line) => line.startsWith('DRY')).length === 2
  && /2 would publish/.test(limitedRun.stdout) && /1 left for the next run/.test(limitedRun.stdout),
  'exit=' + limitedRun.status + ' ' + limitedRun.stdout.trim());
const badLimit = await run(['--limit', '0']);
note('--limit refuses a value below 1', badLimit.status === 2 && /--limit needs/.test(badLimit.stderr),
  'exit=' + badLimit.status);

// A Retry-After reply waits out the time the host asked for.
const slowPath = path.join(dir, 'slow-queue.json');
const slowState = path.join(dir, 'slow-state.json');
await writeFile(slowPath, JSON.stringify([
  { id: 'slow', title: 'Slow page', publishAt: '2020-01-01T00:00:00Z', status: 'scheduled' }
]));
const slowFirst = await run(['--queue', slowPath, '--state', slowState]);
const slowLedger = JSON.parse(await readFile(slowState, 'utf8'));
note('a 429 with Retry-After records the wait and still exits 1',
  slowFirst.status === 1 && slowLedger.retry && slowLedger.retry.slow === '2026-01-01T00:02:00.000Z'
  && /retry after 2026-01-01T00:02:00.000Z/.test(slowFirst.stdout),
  'exit=' + slowFirst.status + ' ' + JSON.stringify(slowLedger.retry));
const slowPosts = posts.filter((post) => post.body.id === 'slow').length;
const slowSecond = await run(['--queue', slowPath, '--state', slowState]);
note('a run before the wait ends skips the entry and exits 0',
  slowSecond.status === 0 && /SKIP  slow  retry after/.test(slowSecond.stdout)
  && /1 waiting/.test(slowSecond.stdout)
  && posts.filter((post) => post.body.id === 'slow').length === slowPosts,
  'exit=' + slowSecond.status + ' ' + slowSecond.stdout.trim());
const slowAudit = await run(['--queue', slowPath, '--state', slowState, '--audit']);
note('--audit does not call an entry stuck while its Retry-After wait runs',
  slowAudit.status === 0 && /0 problems/.test(slowAudit.stdout),
  'exit=' + slowAudit.status + ' ' + slowAudit.stdout.trim());

// --resume takes a stopped entry back out of the ledger, so a fix needs no hand edit.
const resumePath = path.join(dir, 'resume-queue.json');
const resumeState = path.join(dir, 'resume-state.json');
await writeFile(resumePath, JSON.stringify([
  { id: 'bad', title: 'Bad page', publishAt: '2020-01-01T00:00:00Z', status: 'scheduled' }
]));
await writeFile(resumeState, JSON.stringify({ published: {}, attempts: {}, stopped: { bad: 'HTTP 422 nope' } }));
const resumed = await run(['--queue', resumePath, '--state', resumeState, '--resume', 'bad']);
note('--resume sends a stopped entry again',
  resumed.status === 3 && /RESUME bad/.test(resumed.stdout) && /STOP  bad  HTTP 422/.test(resumed.stdout)
  && posts.filter((post) => post.body.id === 'bad').length === 2,
  'exit=' + resumed.status + ' ' + resumed.stdout.trim());
const resumeDry = await run(['--queue', resumePath, '--state', resumeState, '--resume', 'bad', '--dry-run']);
note('--resume is refused with --dry-run, which writes nothing',
  resumeDry.status === 2 && /--resume writes the ledger/.test(resumeDry.stderr), 'exit=' + resumeDry.status);

// An item at the attempt cap is given up without a `stopped` reason; --resume must clear it too.
const capPath = path.join(dir, 'cap-queue.json');
const capState = path.join(dir, 'cap-state.json');
await writeFile(capPath, JSON.stringify([
  { id: 'fail', title: 'Capped page', publishAt: '2020-01-01T00:00:00Z', status: 'scheduled' }
]));
await writeFile(capState, JSON.stringify({ published: {}, attempts: { fail: 5 }, stopped: {} }));
const beforeCap = posts.length;
const capResume = await run(['--queue', capPath, '--state', capState, '--resume', 'fail']);
const capLedger = JSON.parse(await readFile(capState, 'utf8'));
note('--resume also clears an entry that reached the attempt cap',
  capResume.status === 1 && /RESUME fail  was at the attempt cap/.test(capResume.stdout)
  && posts.length === beforeCap + 1 && capLedger.attempts.fail === 1,
  'exit=' + capResume.status + ' ' + capResume.stdout.trim());

// --json prints one object on stdout and keeps the human lines on stderr.
const jsonRun = await run(['--queue', limitPath, '--state', path.join(dir, 'json-state.json'), '--dry-run', '--json']);
let jsonReport = null;
try { jsonReport = JSON.parse(jsonRun.stdout); } catch (error) { jsonReport = null; }
note('--json prints a machine-readable summary and nothing else on stdout',
  jsonRun.status === 0 && jsonReport && jsonReport.due === 3 && jsonReport.published === 0
  && /DRY/.test(jsonRun.stderr) && !/DRY/.test(jsonRun.stdout),
  'exit=' + jsonRun.status + ' stdout=' + jsonRun.stdout.trim());
const jsonDrops = await run(['--queue', queuePath, '--state', path.join(dir, 'json-drop-state.json'),
  '--dry-run', '--json']);
const jsonDropReport = JSON.parse(jsonDrops.stdout);
note('--json lists the dropped rows with their reasons',
  jsonDropReport.dropped.some((row) => row.id === 'Bad Id' && row.reason === 'unsafe or missing id')
  && jsonDropReport.dropped.some((row) => row.id === 'nozone' && row.reason === 'missing date or time zone'),
  JSON.stringify(jsonDropReport.dropped));

// A queue write that fails must not look like a clean run.
const blockDir = path.join(dir, 'blocked');
await mkdir(blockDir);
const blockQueue = path.join(blockDir, 'queue.json');
const blockState = path.join(dir, 'blocked-state.json');
await writeFile(blockQueue, JSON.stringify([
  { id: 'blockwrite', title: 'Blocked write', publishAt: '2020-01-01T00:00:00Z', status: 'scheduled' }
]));
await chmod(blockDir, 0o555);
const blocked = await run(['--queue', blockQueue, '--state', blockState, '--update-queue']);
await chmod(blockDir, 0o755);
const blockLedger = JSON.parse(await readFile(blockState, 'utf8'));
note('a failed queue write is reported and exits 4, while the publish stays in the ledger',
  blocked.status === 4 && /WARN could not write the queue/.test(blocked.stderr)
  && /1 queue write failed/.test(blocked.stdout) && !!blockLedger.published.blockwrite,
  'exit=' + blocked.status + ' ' + blocked.stdout.trim());

// A host write that lands between the queue read and the queue write must be kept. A named pipe
// makes the window deterministic: the worker blocks on the pipe for its read, so the test can put
// the host's new file in place before it lets the read finish. Without the retry, the worker would
// rename its copy, made before the change, over the host's edit.
const casDir = path.join(dir, 'cas');
await mkdir(casDir);
const casPipe = path.join(casDir, 'queue.pipe');
execFileSync('mkfifo', [casPipe]);
const casRows = (title) => JSON.stringify([
  { id: 'cas1', title, publishAt: '2020-01-01T00:00:00Z', status: 'scheduled', url: '/cas/' }
]);
const casChild = spawn(process.execPath, [WORKER, '--queue', casPipe, '--endpoint', endpoint,
  '--state', path.join(dir, 'cas-state.json'), '--now', '2026-01-01T00:00:00Z', '--token',
  'secret', '--update-queue'], { stdio: ['ignore', 'pipe', 'pipe'] });
let casOut = '', casErr = '';
casChild.stdout.on('data', (chunk) => { casOut += chunk; });
casChild.stderr.on('data', (chunk) => { casErr += chunk; });
const casClosed = new Promise((resolve) => casChild.on('close', (code) => resolve(code)));
let signalPosted;
const casPosted = new Promise((resolve) => { signalPosted = resolve; });
onPost = (body) => { if (body.id === 'cas1') signalPosted(); };
// Read one: loadQueue. The write end closes only after the worker has the whole queue.
const casFirst = await open(casPipe, 'w');
await casFirst.writeFile(casRows('Original title'));
await casFirst.close();
await casPosted;
// Read two: markPublished. The worker holds this read open until the write end closes, so the
// rename below is in place before the worker compares the file with the copy it read.
const casSecond = await open(casPipe, 'w');
await casSecond.writeFile(casRows('Original title'));
const hostEdit = path.join(casDir, 'host.json');
await writeFile(hostEdit, JSON.stringify([
  { id: 'cas1', title: 'Changed during write', publishAt: '2020-01-01T00:00:00Z', status: 'scheduled', url: '/cas/' },
  { id: 'host-add', title: 'Added during write', publishAt: '2035-01-01T00:00:00Z', status: 'scheduled' }
]));
await rename(hostEdit, casPipe);
await casSecond.close();
const casCode = await casClosed;
const casFinal = JSON.parse(await readFile(casPipe, 'utf8'));
const casRow = casFinal.find((row) => row.id === 'cas1');
note('a queue change between the read and the write is retried, not overwritten',
  casCode === 0 && /queue changed during the write; retrying/.test(casOut)
  && !!casRow && casRow.status === 'published' && casRow.title === 'Changed during write'
  && casFinal.some((row) => row.id === 'host-add'),
  'exit=' + casCode + ' ' + casOut.trim() + ' ' + casErr.trim());

// A row the rules drop never publishes, so the audit fails and names it.
const badDropPath = path.join(dir, 'drop-queue.json');
await writeFile(badDropPath, JSON.stringify([
  { id: 'good', title: 'Good', publishAt: '2035-01-01T00:00:00Z', status: 'scheduled' },
  { id: 'no-title', publishAt: '2020-01-01T00:00:00Z', status: 'scheduled' }
]));
const dropAudit = await run(['--queue', badDropPath, '--state', path.join(dir, 'drop-state.json'), '--audit']);
note('--audit treats a dropped row as a problem and exits 1',
  dropAudit.status === 1 && /DROP  no-title  missing title/.test(dropAudit.stdout)
  && /1 problem/.test(dropAudit.stdout), 'exit=' + dropAudit.status + ' ' + dropAudit.stdout.trim());

// A stopped entry that is still scheduled is a person's job, so the audit names it.
const stoppedPath = path.join(dir, 'stopped-queue.json');
const stoppedState = path.join(dir, 'stopped-state.json');
await writeFile(stoppedPath, JSON.stringify([
  { id: 'bad', title: 'Bad page', publishAt: '2020-01-01T00:00:00Z', status: 'scheduled' }
]));
await writeFile(stoppedState, JSON.stringify({ published: {}, stopped: { bad: 'HTTP 422 nope' } }));
const stoppedAudit = await run(['--queue', stoppedPath, '--state', stoppedState, '--audit']);
note('--audit names a stopped entry and exits 1',
  stoppedAudit.status === 1 && /STOPPED bad  HTTP 422 nope/.test(stoppedAudit.stdout)
  && /1 problem/.test(stoppedAudit.stdout),
  'exit=' + stoppedAudit.status + ' ' + stoppedAudit.stdout.trim());

// A newly due entry gets a grace window; --grace 0 restores the strict check.
const gracePath = path.join(dir, 'grace-queue.json');
await writeFile(gracePath, JSON.stringify([
  { id: 'just-due', title: 'Just due', publishAt: '2025-12-31T23:59:00Z', status: 'scheduled' }
]));
const graceDefault = await run(['--queue', gracePath, '--state', path.join(dir, 'grace-state.json'), '--audit']);
note('--audit lets a newly due entry wait out the default grace window',
  graceDefault.status === 0 && /0 problems/.test(graceDefault.stdout),
  'exit=' + graceDefault.status + ' ' + graceDefault.stdout.trim());
const graceZero = await run(['--queue', gracePath, '--state', path.join(dir, 'grace-state.json'),
  '--audit', '--grace', '0']);
note('--grace 0 makes an entry due at once a problem',
  graceZero.status === 1 && /OLDEST just-due/.test(graceZero.stdout),
  'exit=' + graceZero.status + ' ' + graceZero.stdout.trim());
const badGrace = await run(['--grace', 'soon']);
note('--grace refuses a value that is not a number',
  badGrace.status === 2 && /--grace needs/.test(badGrace.stderr), 'exit=' + badGrace.status);

// A queue file that is not JSON is a clear message, not a stack trace, and takes no lock.
const brokenPath = path.join(dir, 'broken-queue.json');
await writeFile(brokenPath, '{ not json');
const broken = await run(['--queue', brokenPath, '--state', path.join(dir, 'broken-state.json'), '--dry-run']);
note('a queue that is not valid JSON is reported and exits 2',
  broken.status === 2 && /FAIL could not read the queue .*not valid JSON/.test(broken.stderr)
  && !/\n\s+at /.test(broken.stderr), 'exit=' + broken.status + ' ' + broken.stderr.trim());
const brokenRun = await run(['--queue', brokenPath, '--state', path.join(dir, 'broken-run-state.json')]);
const brokenLock = await stat(path.join(dir, 'broken-run-state.json.lock')).then(() => true).catch(() => false);
note('a broken queue in a normal run exits 2 and leaves no lock',
  brokenRun.status === 2 && !brokenLock, 'exit=' + brokenRun.status + ' lock=' + brokenLock);
const brokenAudit = await run(['--queue', brokenPath, '--audit']);
note('--audit reports the unreadable queue in the same way',
  brokenAudit.status === 2 && /could not read the queue .*not valid JSON/.test(brokenAudit.stderr),
  'exit=' + brokenAudit.status + ' ' + brokenAudit.stderr.trim());

await new Promise((resolve) => server.close(resolve));
await rm(dir, { recursive: true, force: true });
console.log(ok ? 'PASS  publish worker' : 'FAIL  publish worker');
