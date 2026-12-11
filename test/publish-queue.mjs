// The publish queue: the rows it keeps, the order the dialog shows, and every control in it.
// The dialog is also measured at phone width in both themes with two rows and with 200 rows,
// because an operator reads it on a phone and the list height follows the window height.
import { chromium } from 'playwright-core';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const WORKER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts/publish-worker.mjs');
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 850 }, permissions: ['clipboard-read', 'clipboard-write'] });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
let ok = true;
const note = (n, pass, x = '') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  ' + x : '')); };

await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.create, null, { timeout: 10000 });
await p.addScriptTag({ url: `${BASE}/plugins/publish-queue/aurora-publish-queue.js` });

// A mixed index: valid entries plus rows a CMS must not list. Two entries are due, one row has no
// zone in its date and must be dropped, and one status is unknown.
const mixed = [
  { id: 'past', title: 'Past post', publishAt: '2020-01-01T10:00:00Z', status: 'scheduled', url: '/blog/past/' },
  { id: 'past2', title: 'Older due post', publishAt: '2021-06-01T10:00:00Z', status: 'scheduled', url: 'https://example.com/older/' },
  { id: 'future', title: 'Future post', publishAt: '2030-01-01T10:00:00Z', status: 'scheduled' },
  { id: 'published', title: 'Already out', publishAt: '2019-01-01T10:00:00Z', status: 'published', publishedAt: '2019-01-01T10:05:00Z' },
  { id: 'past', title: 'Duplicate id', publishAt: '2031-01-01T10:00:00Z', status: 'scheduled' },
  { id: 'baddate', title: 'Bad date', publishAt: 'soon', status: 'scheduled' },
  { id: 'localdate', title: 'No zone', publishAt: '2030-01-01T10:00:00' },
  { id: 'impossible', title: 'Impossible date', publishAt: '2026-02-30T10:00:00Z' },
  { id: 'bad id', title: 'Bad id', publishAt: '2030-01-01T10:00:00Z' },
  { id: 'notitle', publishAt: '2030-01-01T10:00:00Z' },
  { id: 'badurl', title: 'Bad URL', publishAt: '2030-01-01T10:00:00Z', url: 'javascript:alert(1)' },
  { id: 'unknown', title: 'Unknown status', publishAt: '2030-02-01T10:00:00Z', status: 'waiting' }
];
// Nothing due: the dialog must say so and frame the rest as later.
const later = [
  { id: 'later1', title: 'Later one', publishAt: '2031-05-01T10:00:00Z', status: 'scheduled' },
  { id: 'later2', title: 'Later two', publishAt: '2031-02-01T10:00:00Z', status: 'scheduled' }
];
// The live queue: the check changes these rows while the dialog is open.
let live = [{ id: 'live1', title: 'Live one', publishAt: '2031-01-01T10:00:00Z', status: 'scheduled' }];
// Every status the filter offers, so Draft and In review are not only labels in the list.
const statusRows = [
  { id: 'draft', title: 'Draft page', publishAt: '2032-01-01T10:00:00Z', status: 'draft' },
  { id: 'review', title: 'Review page', publishAt: '2032-02-01T10:00:00Z', status: 'in-review' },
  { id: 'sched', title: 'Scheduled page', publishAt: '2032-03-01T10:00:00Z', status: 'scheduled' },
  { id: 'out', title: 'Out page', publishAt: '2020-01-01T10:00:00Z', status: 'published' }
];
// The refresh check swaps the index reply: a new due entry appears.
let phase = 1;

// The refresh check swaps this reply: a new due entry appears between the other two due rows.
const fixture = () => (phase === 1 ? mixed : mixed.concat([
  { id: 'newdue', title: 'New due post', publishAt: '2022-01-01T10:00:00Z', status: 'scheduled' }
]));
for (const [path, body] of [['pq-fixture', fixture], ['pq-later', () => later], ['pq-live', () => live],
  ['pq-status', () => statusRows]]) {
  await p.route(`**/${path}/index.json`, (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify(body())
  }));
}
let posts = 0, lastBody = null, lastAuth = '';
await p.route('**/pq-endpoint', (route) => {
  posts++;
  lastAuth = route.request().headers().authorization || '';
  lastBody = route.request().postDataJSON();
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
});

const createEditor = (id, options) => p.evaluate(async ({ base, id, options }) => {
  const host = document.createElement('div');
  host.id = id;
  document.body.appendChild(host);
  window.eds = window.eds || {};
  window.eds[id] = await AuroraDocs.create(host, Object.assign({
    id, plugins: ['publish-queue'], iconPath: base + '/icons/', langPath: base + '/lang/',
    initialContent: '<p>Queue page.</p>'
  }, options));
  window.eds[id].on('publish-queue:notify', (value) => { window.lastNotice = value; });
  return true;
}, { base: BASE, id, options });

await createEditor('pq-test', { pluginOptions: { publishQueue: { index: BASE + '/pq-fixture/index.json' } } });

const created = await p.evaluate(() => window.eds['pq-test'].getPlugin('publish-queue').list().then((items) => items.length));
note('the index is normalised: unsafe, duplicate and zone-less rows are dropped', created === 5, String(created));

const items = await p.evaluate(() => window.eds['pq-test'].getPlugin('publish-queue').list());
note('entries are sorted earliest first', items.map((item) => item.id).join(',') === 'published,past,past2,future,unknown',
  JSON.stringify(items.map((item) => item.id)));
note('an unknown status falls back to scheduled', items[4].status === 'scheduled', items[4].status);

// The worker must accept exactly the rows the dialog accepts: same id, title, date and URL rules.
const parityDir = mkdtempSync(path.join(tmpdir(), 'ad-pq-parity-'));
const parityQueue = path.join(parityDir, 'queue.json');
writeFileSync(parityQueue, JSON.stringify(mixed));
const parityOut = execFileSync(process.execPath, [WORKER, '--queue', parityQueue, '--dry-run',
  '--now', '2035-01-01T00:00:00Z'], { encoding: 'utf8' });
rmSync(parityDir, { recursive: true, force: true });
const workerIds = parityOut.split('\n').filter((line) => line.startsWith('DRY'))
  .map((line) => line.trim().split(/\s+/)[1]);
const pluginDueIds = items.filter((item) => item.status === 'scheduled').map((item) => item.id);
note('the worker and the dialog accept the same queue rows',
  workerIds.join(',') === pluginDueIds.join(','), JSON.stringify({ workerIds, pluginDueIds }));

const due = await p.evaluate(() => window.eds['pq-test'].getPlugin('publish-queue').due());
note('due() returns only scheduled entries whose time has passed',
  due.length === 2 && due[0].id === 'past' && due[1].id === 'past2', JSON.stringify(due.map((item) => item.id)));
const dueAt = await p.evaluate(() => window.eds['pq-test'].getPlugin('publish-queue').due(Date.parse('2035-01-01T00:00:00Z')));
note('due(now) uses the given time', dueAt.map((item) => item.id).join(',') === 'past,past2,future,unknown',
  JSON.stringify(dueAt.map((item) => item.id)));

const badge = await p.evaluate(() => {
  const node = document.querySelector('#pq-test .aurora-pq-badge');
  return { exists: !!node, text: node && node.textContent, hidden: node && node.hidden, styled: node && node.style.fontSize };
});
note('the status badge shows the due count', badge.exists && badge.text === '2' && badge.hidden === false,
  JSON.stringify(badge));
note('the status badge carries its styles', badge.styled === '12px', JSON.stringify(badge));

// A failed later read keeps the count, but the badge must say the list may be old.
let staleFail = false;
await p.route('**/pq-stale/index.json', (route) => route.fulfill(staleFail
  ? { status: 500, contentType: 'application/json', body: '{}' }
  : { status: 200, contentType: 'application/json',
    body: JSON.stringify([{ id: 'stale1', title: 'Stale one', publishAt: '2020-01-01T10:00:00Z', status: 'scheduled' }]) }));
await createEditor('pq-stale', { pluginOptions: { publishQueue: { index: BASE + '/pq-stale/index.json' } } });
await p.waitForFunction(() => {
  const node = document.querySelector('#pq-stale .aurora-pq-badge');
  return node && node.textContent === '1';
}, null, { timeout: 5000 }).catch(() => {});
await p.waitForTimeout(1100);
staleFail = true;
await p.evaluate(() => window.dispatchEvent(new Event('focus')));
await p.waitForFunction(() => /out of date/i.test((document.querySelector('#pq-stale .aurora-pq-badge') || {}).title || ''),
  null, { timeout: 4000 }).catch(() => {});
const staleBadge = await p.evaluate(() => {
  const node = document.querySelector('#pq-stale .aurora-pq-badge');
  return { text: node.textContent, hidden: node.hidden, title: node.title, color: node.style.color };
});
note('a failed badge refresh keeps the count and marks the list old',
  staleBadge.text === '1' && staleBadge.hidden === false && /out of date/i.test(staleBadge.title)
  && !!staleBadge.color, JSON.stringify(staleBadge));
await p.waitForTimeout(1100);
staleFail = false;
await p.evaluate(() => window.dispatchEvent(new Event('focus')));
await p.waitForFunction(() => !/out of date/i.test((document.querySelector('#pq-stale .aurora-pq-badge') || {}).title || ''),
  null, { timeout: 4000 }).catch(() => {});
const freshBadge = await p.evaluate(() => {
  const node = document.querySelector('#pq-stale .aurora-pq-badge');
  return { title: node.title, color: node.style.color };
});
note('a later read clears the old mark', !/out of date/i.test(freshBadge.title) && !freshBadge.color,
  JSON.stringify(freshBadge));

// One real loop: the worker's --update-queue write is the file the dialog reads next.
const hook = createServer((req, res) => {
  req.resume();
  req.on('end', () => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{"ok":true}');
  });
});
await new Promise((resolve) => hook.listen(0, '127.0.0.1', resolve));
const workerDir = mkdtempSync(path.join(tmpdir(), 'ad-pq-worker-'));
const workerQueue = path.join(workerDir, 'queue.json');
writeFileSync(workerQueue, JSON.stringify([
  { id: 'wq1', title: 'Worker due', publishAt: '2020-01-01T10:00:00Z', status: 'scheduled', url: '/wq1/' },
  { id: 'wq2', title: 'Worker later', publishAt: '2035-01-01T10:00:00Z', status: 'scheduled' }
]));
await p.route('**/pq-worker/index.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json', body: readFileSync(workerQueue, 'utf8')
}));
await createEditor('pq-worker', { pluginOptions: { publishQueue: { index: BASE + '/pq-worker/index.json' } } });
await p.waitForFunction(() => {
  const node = document.querySelector('#pq-worker .aurora-pq-badge');
  return node && node.textContent === '1' && node.hidden === false;
}, null, { timeout: 5000 }).catch(() => {});
// Run it without blocking this process: the hook server below lives in this same event loop.
const workerOut = await new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [WORKER, '--queue', workerQueue,
    '--endpoint', 'http://127.0.0.1:' + hook.address().port + '/api/publish',
    '--state', path.join(workerDir, 'state.json'), '--update-queue',
    '--now', '2026-01-01T00:00:00Z'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '', err = '';
  child.stdout.on('data', (chunk) => { out += chunk; });
  child.stderr.on('data', (chunk) => { err += chunk; });
  child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error('exit ' + code + ' ' + out + err))));
});
const written = JSON.parse(readFileSync(workerQueue, 'utf8'));
const cleared = await p.evaluate(async () => {
  await window.eds['pq-worker'].getPlugin('publish-queue').refresh();
  const node = document.querySelector('#pq-worker .aurora-pq-badge');
  return { text: node.textContent, hidden: node.hidden };
});
note('the worker marks an entry published and the badge clears on the next read',
  /QUEUE wq1  marked published/.test(workerOut) && written[0].status === 'published'
  && written[1].status === 'scheduled'
  && cleared.text === '0' && cleared.hidden === true,
  JSON.stringify({ out: workerOut.trim(), written, cleared }));
await p.evaluate(() => window.eds['pq-worker'].runCommand('publishQueue'));
await p.waitForSelector('.aurora-pq-due', { timeout: 5000 });
const workerDueText = await p.evaluate(() => (document.querySelector('.aurora-pq-due') || {}).textContent || '');
note('the dialog shows no due entry after the worker runs', /0/.test(workerDueText), workerDueText);
await p.click('.aurora-dialog-foot .aurora-secondary');
await new Promise((resolve) => hook.close(resolve));
rmSync(workerDir, { recursive: true, force: true });

const noNotify = await p.evaluate(() => window.eds['pq-test'].getPlugin('publish-queue').notify());
note('notify() is false with no endpoint and sends nothing', noNotify === false && posts === 0, 'posts=' + posts);

// The dialog: rows, groups, links, due flags, filter, search, copy.
await p.evaluate(() => window.eds['pq-test'].runCommand('publishQueue'));
await p.waitForSelector('.aurora-pq-row', { timeout: 5000 });
const dialog = await p.evaluate(() => {
  const heads = Array.from(document.querySelectorAll('.aurora-pq-group'));
  return {
    rows: Array.from(document.querySelectorAll('.aurora-pq-row')).map((row) => row.getAttribute('data-id')),
    publishedShown: document.querySelector('.aurora-pq-row[data-id="published"]') !== null,
    dueFlags: document.querySelectorAll('.aurora-pq-flag').length,
    overdue: Array.from(document.querySelectorAll('.aurora-pq-flag'))
      .filter((flag) => flag.textContent === 'Overdue').length,
    heads: heads.map((head) => ({ text: head.textContent, hidden: head.hidden })),
    dueText: (document.querySelector('.aurora-pq-due') || {}).textContent || '',
    link: document.querySelector('.aurora-pq-row[data-id="past"] a')
      ? document.querySelector('.aurora-pq-row[data-id="past"] a').getAttribute('href') : '',
    relative: /(ago|in )/i.test(
      (document.querySelector('.aurora-pq-row[data-id="past"] > span') || {}).textContent || ''),
    zone: (document.querySelector('.aurora-pq-zone') || {}).textContent || '',
    skipped: (document.querySelector('.aurora-pq-note') || {}).textContent || ''
  };
});
note('the dialog puts due entries first, then the rest earliest first',
  dialog.rows.join(',') === 'past,past2,future,unknown', JSON.stringify(dialog.rows));
note('due entries are flagged and counted', dialog.dueFlags === 2 && /2/.test(dialog.dueText), JSON.stringify(dialog));
note('an entry due for more than a day is marked overdue and counted',
  dialog.overdue === 2 && /2 overdue/.test(dialog.dueText),
  JSON.stringify({ overdue: dialog.overdue, dueText: dialog.dueText }));
note('the due and later groups have their own headings in that order',
  dialog.heads.length === 2 && dialog.heads[0].text === 'Due now' && !dialog.heads[0].hidden
  && dialog.heads[1].text === 'Later' && !dialog.heads[1].hidden, JSON.stringify(dialog.heads));
note('a published entry is hidden by default and the note says so',
  dialog.publishedShown === false && /1 published entry is hidden/.test(dialog.skipped), JSON.stringify(dialog.skipped));
note('the note reports the rows the index had to skip', /7 entries were skipped/.test(dialog.skipped), dialog.skipped);
note('a row with a URL links to its page', dialog.link === '/blog/past/', dialog.link);
note('a row says how far its time is from now', dialog.relative === true);
note('the dialog names the time zone it shows', dialog.zone !== '', dialog.zone);
const detail = await p.evaluate(() => ({
  source: (document.querySelector('.aurora-pq-source') || {}).textContent || '',
  droppedTitle: (document.querySelector('.aurora-pq-dropped summary') || {}).textContent || '',
  dropped: Array.from(document.querySelectorAll('.aurora-pq-dropped li')).map((row) => row.textContent)
}));
note('the dialog names the index and when it was read',
  /pq-fixture\/index\.json/.test(detail.source) && /^Read from /.test(detail.source), detail.source);
note('the skipped rows are named with their reason',
  /7/.test(detail.droppedTitle) && detail.dropped.length === 7
  && detail.dropped.some((row) => /baddate/.test(row) && /missing date/.test(row))
  && detail.dropped.some((row) => /impossible/.test(row) && /missing date/.test(row))
  && detail.dropped.some((row) => /badurl/.test(row) && /unsafe address/.test(row)),
  JSON.stringify(detail));
note('the count line is a polite live region', await p.evaluate(() => {
  const line = document.querySelector('.aurora-pq-due');
  return line.getAttribute('role') === 'status' && line.getAttribute('aria-live') === 'polite';
}));

await p.click('.aurora-pq-copy');
await p.waitForFunction(() => /clipboard|konnte nicht/i.test((document.querySelector('.aurora-pq-msg') || {}).textContent || ''),
  null, { timeout: 3000 }).catch(() => {});
const clipboard = await p.evaluate(() => navigator.clipboard.readText().catch(() => ''));
note('Copy due list puts the due entries and their page addresses on the clipboard',
  /Past post/.test(clipboard) && /Older due post/.test(clipboard) && !/Future post/.test(clipboard)
  && /\/blog\/past\//.test(clipboard), JSON.stringify(clipboard));

await p.fill('.aurora-pq-search', 'future');
const filtered = await p.evaluate(() => ({
  rows: Array.from(document.querySelectorAll('.aurora-pq-row')).filter((row) => !row.hidden).map((row) => row.getAttribute('data-id')),
  dueHeadHidden: document.querySelectorAll('.aurora-pq-group')[0].hidden
}));
note('search narrows the list by title and hides the empty group heading',
  filtered.rows.join(',') === 'future' && filtered.dueHeadHidden === true, JSON.stringify(filtered));
await p.fill('.aurora-pq-search', 'zzz');
const empty = await p.evaluate(() => (document.querySelector('.aurora-pq-msg') || {}).textContent || '');
note('a search with no match says so', /no entry matches/i.test(empty), empty);
await p.fill('.aurora-pq-search', '');
await p.fill('.aurora-pq-search', 'past2');
const byId = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-pq-row'))
  .filter((row) => !row.hidden).map((row) => row.getAttribute('data-id')));
note('search finds a row by its id', byId.join(',') === 'past2', JSON.stringify(byId));
await p.fill('.aurora-pq-search', 'example.com');
const byUrl = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-pq-row'))
  .filter((row) => !row.hidden).map((row) => row.getAttribute('data-id')));
note('search finds a row by its address', byUrl.join(',') === 'past2', JSON.stringify(byUrl));
await p.fill('.aurora-pq-search', '');

await p.selectOption('.aurora-pq-filter', 'published');
const publishedFilter = await p.evaluate(() => ({
  rows: Array.from(document.querySelectorAll('.aurora-pq-row')).filter((row) => !row.hidden).map((row) => row.getAttribute('data-id')),
  dueHidden: document.querySelectorAll('.aurora-pq-group')[0].hidden,
  wentOut: (document.querySelector('.aurora-pq-row[data-id="published"] > span') || {}).textContent || ''
}));
note('the Published filter shows those rows and drops the due group',
  publishedFilter.rows.join(',') === 'published' && publishedFilter.dueHidden === true
  && /went out/.test(publishedFilter.wentOut), JSON.stringify(publishedFilter));
await p.selectOption('.aurora-pq-filter', 'due');
const dueFilter = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-pq-row'))
  .filter((row) => !row.hidden).map((row) => row.getAttribute('data-id')));
note('the Due filter keeps only the due entries, earliest first', dueFilter.join(',') === 'past,past2',
  JSON.stringify(dueFilter));
await p.selectOption('.aurora-pq-filter', 'overdue');
const overdueFilter = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-pq-row'))
  .filter((row) => !row.hidden).map((row) => row.getAttribute('data-id')));
note('the Overdue filter keeps only the entries more than a day late',
  overdueFilter.join(',') === 'past,past2', JSON.stringify(overdueFilter));
await p.selectOption('.aurora-pq-filter', 'all');

// Refresh: the index gains a third due entry, and the operator must see it without a reload.
phase = 2;
await p.click('.aurora-pq-refresh');
await p.waitForFunction(() => /up to date/i.test((document.querySelector('.aurora-pq-msg') || {}).textContent || ''),
  null, { timeout: 5000 }).catch(() => {});
const refreshed = await p.evaluate(() => ({
  rows: Array.from(document.querySelectorAll('.aurora-pq-row')).map((row) => row.getAttribute('data-id')),
  msg: (document.querySelector('.aurora-pq-msg') || {}).textContent || '',
  dueText: (document.querySelector('.aurora-pq-due') || {}).textContent || ''
}));
note('Refresh reads the index again and keeps the due-first order',
  refreshed.rows.join(',') === 'past,past2,newdue,future,unknown' && /3/.test(refreshed.dueText),
  JSON.stringify(refreshed));
await p.click('.aurora-dialog-foot .aurora-secondary');

// An endpoint: one click asks, the second sends, and the same list is not sent twice.
phase = 1;
await createEditor('pq-notify', { pluginOptions: { publishQueue: { index: BASE + '/pq-fixture/index.json', endpoint: BASE + '/pq-endpoint' } } });
await p.evaluate(() => window.eds['pq-notify'].runCommand('publishQueue'));
await p.waitForSelector('.aurora-dialog-foot .aurora-primary:not([disabled])', { timeout: 5000 });
await p.click('.aurora-dialog-foot .aurora-primary');
const asked = await p.evaluate(() => ({
  label: document.querySelector('.aurora-dialog-foot .aurora-primary').textContent,
  msg: (document.querySelector('.aurora-pq-msg') || {}).textContent || ''
}));
note('the first click asks before it sends anything', posts === 0 && asked.label === 'Send notice'
  && /click again/i.test(asked.msg), JSON.stringify(asked) + ' posts=' + posts);
await p.click('.aurora-dialog-foot .aurora-primary');
await p.waitForFunction(() => /accepted/i.test((document.querySelector('.aurora-pq-msg') || {}).textContent || ''),
  null, { timeout: 5000 }).catch(() => {});
const sent = await p.evaluate(() => ({
  disabled: document.querySelector('.aurora-dialog-foot .aurora-primary').disabled,
  title: document.querySelector('.aurora-dialog-foot .aurora-primary').title,
  notice: window.lastNotice || null
}));
note('the second click posts the due entries and emits the event once', posts === 1
  && sent.notice && sent.notice.due.map((item) => item.id).join(',') === 'past,past2', 'posts=' + posts);
note('the notice carries an id so a host can spot a repeat',
  lastBody && typeof lastBody.noticeId === 'string' && lastBody.noticeId.length > 4
  && lastBody.due.map((item) => item.id).join(',') === 'past,past2', JSON.stringify(lastBody && lastBody.noticeId));
note('the notice carries no authorization header, so no secret is in the page',
  lastAuth === '', lastAuth || '(none)');
note('the button says the notice was already sent and stays disabled',
  sent.disabled === true && /already has this notice/.test(sent.title), JSON.stringify(sent));
const again = await p.evaluate(() => window.eds['pq-notify'].getPlugin('publish-queue').notify());
note('notify() sends nothing while the due list is unchanged', again === false && posts === 1, 'posts=' + posts);
await p.click('.aurora-dialog-foot .aurora-secondary');

// Nothing due: the dialog says zero, frames the rest as later, and Copy cannot be used.
await createEditor('pq-later', { pluginOptions: { publishQueue: { index: BASE + '/pq-later/index.json', endpoint: BASE + '/pq-endpoint' } } });
await p.evaluate(() => window.eds['pq-later'].runCommand('publishQueue'));
await p.waitForSelector('.aurora-pq-row', { timeout: 5000 });
const quiet = await p.evaluate(() => ({
  rows: Array.from(document.querySelectorAll('.aurora-pq-row')).map((row) => row.getAttribute('data-id')),
  dueHidden: document.querySelectorAll('.aurora-pq-group')[0].hidden,
  laterShown: !document.querySelectorAll('.aurora-pq-group')[1].hidden,
  dueText: (document.querySelector('.aurora-pq-due') || {}).textContent || '',
  copy: document.querySelector('.aurora-pq-copy').disabled,
  notify: document.querySelector('.aurora-dialog-foot .aurora-primary').disabled
}));
note('with nothing due the due group is absent, the later group is not, and nothing can be sent',
  quiet.rows.join(',') === 'later2,later1' && quiet.dueHidden === true && quiet.laterShown === true
  && /0/.test(quiet.dueText) && quiet.copy === true && quiet.notify === true, JSON.stringify(quiet));
await p.click('.aurora-dialog-foot .aurora-secondary');

// The open dialog re-reads the index on its own when refreshMs is set.
await createEditor('pq-live', { pluginOptions: { publishQueue: { index: BASE + '/pq-live/index.json', refreshMs: 1000 } } });
await p.evaluate(() => window.eds['pq-live'].runCommand('publishQueue'));
await p.waitForSelector('.aurora-pq-row', { timeout: 5000 });
live = [{ id: 'live1', title: 'Live one', publishAt: '2031-01-01T10:00:00Z', status: 'scheduled' },
  { id: 'live2', title: 'Live due', publishAt: '2022-01-01T10:00:00Z', status: 'scheduled' }];
await p.waitForFunction(() => document.querySelectorAll('.aurora-pq-row').length === 2, null, { timeout: 4000 })
  .catch(() => {});
const liveRows = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-pq-row')).map((row) => row.getAttribute('data-id')));
note('an open dialog re-reads the index when refreshMs is set, and the new due row comes first',
  liveRows.join(',') === 'live2,live1', JSON.stringify(liveRows));
await p.click('.aurora-dialog-foot .aurora-secondary');
live = live.concat([{ id: 'live3', title: 'After close', publishAt: '2032-01-01T10:00:00Z', status: 'scheduled' }]);
await p.waitForTimeout(1500);
note('closing the dialog stops the timer', await p.evaluate(() => document.querySelector('.aurora-pq-row') === null));

// A large index: 200 entries must open fast, scroll inside the dialog and keep every row whole.
const big = [];
for (let i = 0; i < 200; i++) {
  const n = String(i).padStart(3, '0');
  big.push({
    id: 'page-' + n,
    title: 'Page ' + n + (i % 10 === 0 ? ' with a title long enough to wrap on a narrow screen' : ''),
    publishAt: new Date(Date.UTC(i < 40 ? 2020 : 2030, 0, 1, 10, 0, i)).toISOString(),
    status: i >= 190 ? 'published' : 'scheduled',
    url: '/pages/' + n + '/'
  });
}
await p.route('**/pq-big/index.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify(big)
}));
await createEditor('pq-big', { pluginOptions: { publishQueue: { index: BASE + '/pq-big/index.json' } } });
const bigCount = await p.evaluate(() => window.eds['pq-big'].getPlugin('publish-queue').list().then((items) => items.length));
note('a 200-entry index keeps every valid row', bigCount === 200, String(bigCount));
const openedAt = Date.now();
await p.evaluate(() => window.eds['pq-big'].runCommand('publishQueue'));
// 40 due rows, 150 later rows and 10 published rows the default view hides.
await p.waitForFunction(() => document.querySelectorAll('.aurora-pq-row').length === 190, null, { timeout: 10000 });
const openMs = Date.now() - openedAt;
// Let the 180 ms open transition finish before measuring and photographing the dialog.
await p.waitForTimeout(350);
const bigLayout = await p.evaluate(() => {
  const box = document.querySelector('.aurora-dialog-box');
  const rect = box.getBoundingClientRect();
  const rows = Array.from(document.querySelectorAll('.aurora-pq-row'));
  const foot = document.querySelector('.aurora-dialog-foot');
  // The last row must be reachable by scrolling its own list, not cut off below the fold. The
  // list is scrolled back to the top, so the screenshot shows the state an operator first sees.
  const later = document.querySelectorAll('.aurora-pq-list')[1];
  later.scrollTop = later.scrollHeight;
  const lastRow = later.lastElementChild.getBoundingClientRect();
  const laterRect = later.getBoundingClientRect();
  later.scrollTop = 0;
  return {
    rows: rows.length,
    first: rows[0].getAttribute('data-id'),
    lastReachable: lastRow.bottom <= laterRect.bottom + 1 && lastRow.top >= laterRect.top - 1,
    flags: document.querySelectorAll('.aurora-pq-flag').length,
    viewport: window.innerHeight,
    boxBottom: Math.round(rect.bottom),
    boxHeight: Math.round(rect.height),
    boxOverflowX: box.scrollWidth - box.clientWidth,
    rowOverflow: Math.max(0, ...rows.map((row) => row.scrollWidth - row.clientWidth)),
    lists: Array.from(document.querySelectorAll('.aurora-pq-list')).map((list) => ({
      scrolls: list.scrollHeight > list.clientHeight + 1,
      height: list.clientHeight,
      overflowY: getComputedStyle(list).overflowY
    })),
    footInBox: foot.getBoundingClientRect().bottom <= rect.bottom + 1,
    // Two scroll areas would make the later list a hunt: the body itself must not scroll.
    bodyScrolls: (() => {
      const body = document.querySelector('.aurora-dialog-body');
      return body.scrollHeight > body.clientHeight + 1;
    })()
  };
});
note('a 200-entry index opens fast', openMs <= 1500 && bigLayout.rows === 190,
  openMs + ' ms, ' + bigLayout.rows + ' rows');
note('the large index keeps the due-first order', bigLayout.first === 'page-000' && bigLayout.flags === 40,
  JSON.stringify({ first: bigLayout.first, flags: bigLayout.flags }));
note('a large index scrolls inside the dialog instead of growing past the viewport',
  bigLayout.boxBottom <= bigLayout.viewport && bigLayout.boxOverflowX <= 1
  && bigLayout.lists.every((list) => list.scrolls && list.overflowY === 'auto')
  && bigLayout.footInBox === true && bigLayout.lastReachable === true
  && bigLayout.bodyScrolls === false, JSON.stringify(bigLayout));
note('no row of a large index is clipped sideways', bigLayout.rowOverflow <= 1, String(bigLayout.rowOverflow));
await p.screenshot({ path: '/tmp/pq-big.png' });
// A long list is a scroll area an operator must reach without a mouse.
await p.focus('.aurora-pq-list');
const listFocus = await p.evaluate(() => ({
  focused: document.activeElement === document.querySelector('.aurora-pq-list'),
  tab: document.querySelector('.aurora-pq-list').tabIndex,
  scroll: document.querySelector('.aurora-pq-list').scrollTop
}));
await p.keyboard.press('PageDown');
await p.waitForTimeout(200);
const listScrolled = await p.evaluate(() => document.querySelector('.aurora-pq-list').scrollTop);
note('a long list takes focus and scrolls from the keyboard',
  listFocus.focused && listFocus.tab === 0 && listScrolled > listFocus.scroll,
  JSON.stringify({ listFocus, listScrolled }));
await p.evaluate(() => { document.querySelector('.aurora-pq-list').scrollTop = 0; });
const searchAt = Date.now();
await p.fill('.aurora-pq-search', 'Page 137');
await p.waitForFunction(() => Array.from(document.querySelectorAll('.aurora-pq-row'))
  .filter((row) => !row.hidden).length === 1, null, { timeout: 3000 });
const searchMs = Date.now() - searchAt;
note('a search over 200 entries finds one row quickly', searchMs <= 600, searchMs + ' ms');
await p.fill('.aurora-pq-search', '');
const filterAt = Date.now();
await p.selectOption('.aurora-pq-filter', 'due');
await p.waitForFunction(() => Array.from(document.querySelectorAll('.aurora-pq-row'))
  .filter((row) => !row.hidden).length === 40, null, { timeout: 3000 });
const filterMs = Date.now() - filterAt;
note('the Due filter over 200 entries keeps the 40 due rows quickly', filterMs <= 600, filterMs + ' ms');

// A window resize while the dialog is open must refit the lists. Their heights follow the window
// height, so stale heights push the later list under the fold and give the body a scroll area.
await p.selectOption('.aurora-pq-filter', 'all');
await p.waitForFunction(() => document.querySelectorAll('.aurora-pq-row').length === 190, null, { timeout: 3000 });
const fit = () => p.evaluate(() => {
  const box = document.querySelector('.aurora-dialog-box').getBoundingClientRect();
  const body = document.querySelector('.aurora-dialog-body');
  const foot = document.querySelector('.aurora-dialog-foot');
  return {
    viewport: window.innerHeight,
    boxTop: Math.round(box.top),
    boxBottom: Math.round(box.bottom),
    bodyScrolls: body.scrollHeight > body.clientHeight + 1,
    footInBox: foot.getBoundingClientRect().bottom <= box.bottom + 1,
    lists: Array.from(document.querySelectorAll('.aurora-pq-list')).map((list) => ({
      height: list.clientHeight,
      row: Math.round(list.firstElementChild.getBoundingClientRect().height),
      scrolls: list.scrollHeight > list.clientHeight + 1
    }))
  };
});
// The lists fit the 200 entries at 193px each before the resize; 700px of window cannot hold them.
await p.setViewportSize({ width: 1280, height: 700 });
await p.waitForTimeout(400);
const shrunk = await fit();
await p.screenshot({ path: '/tmp/pq-resized.png' });
await p.setViewportSize({ width: 1280, height: 850 });
await p.waitForTimeout(400);
const grown = await fit();
const roomy = (m) => m.boxTop >= 0 && m.boxBottom <= m.viewport && m.bodyScrolls === false
  && m.footInBox === true && m.lists.length === 2
  && m.lists.every((list) => list.scrolls && list.height >= list.row * 2
    && list.height <= Math.round(m.viewport * 0.3) + 1);
note('a resize while the dialog is open refits the lists, so the body does not scroll',
  roomy(shrunk), JSON.stringify({ shrunk, grown }));
note('a window that grows again gives the lists their room back',
  roomy(grown) && grown.lists.every((list, i) => list.height > shrunk.lists[i].height),
  JSON.stringify({ shrunk: shrunk.lists, grown: grown.lists }));
// A refresh rebuilds the rows; it must not send the operator back to the top of the queue.
await p.evaluate(() => { document.querySelectorAll('.aurora-pq-list')[1].scrollTop = 240; });
await p.click('.aurora-pq-refresh');
await p.waitForFunction(() => /up to date/i.test((document.querySelector('.aurora-pq-msg') || {}).textContent || ''),
  null, { timeout: 5000 }).catch(() => {});
await p.waitForTimeout(100);
const keptScroll = await p.evaluate(() => document.querySelectorAll('.aurora-pq-list')[1].scrollTop);
note('a redraw keeps each list where the operator scrolled it', keptScroll >= 200, String(keptScroll));
await p.click('.aurora-dialog-foot .aurora-secondary');

// A sent list is remembered in this tab, so a reload cannot post the same notice again.
await p.reload({ waitUntil: 'load' });
await p.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.create, null, { timeout: 10000 });
await p.addScriptTag({ url: `${BASE}/plugins/publish-queue/aurora-publish-queue.js` });
await createEditor('pq-notify2', {
  pluginOptions: { publishQueue: { index: BASE + '/pq-fixture/index.json', endpoint: BASE + '/pq-endpoint' } }
});
await p.evaluate(() => window.eds['pq-notify2'].runCommand('publishQueue'));
await p.waitForSelector('.aurora-dialog-foot .aurora-primary', { timeout: 5000 });
const remembered = await p.evaluate(() => ({
  disabled: document.querySelector('.aurora-dialog-foot .aurora-primary').disabled,
  title: document.querySelector('.aurora-dialog-foot .aurora-primary').title
}));
note('after a reload the sent list is still known and cannot be sent again',
  remembered.disabled === true && /already has this notice/.test(remembered.title), JSON.stringify(remembered));
await p.click('.aurora-dialog-foot .aurora-secondary');

// The filter offers every status the list can show, including the two that are never due.
await createEditor('pq-status', { pluginOptions: { publishQueue: { index: BASE + '/pq-status/index.json' } } });
await p.evaluate(() => window.eds['pq-status'].runCommand('publishQueue'));
await p.waitForSelector('.aurora-pq-row', { timeout: 5000 });
await p.selectOption('.aurora-pq-filter', 'draft');
const draftRows = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-pq-row'))
  .filter((row) => !row.hidden).map((row) => row.getAttribute('data-id')));
await p.selectOption('.aurora-pq-filter', 'in-review');
const reviewRows = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-pq-row'))
  .filter((row) => !row.hidden).map((row) => row.getAttribute('data-id')));
note('the filter can show Draft and In review rows on their own',
  draftRows.join(',') === 'draft' && reviewRows.join(',') === 'review',
  JSON.stringify({ draftRows, reviewRows }));
await p.click('.aurora-dialog-foot .aurora-secondary');

// The badge is the only due count when no dialog is open, so it must follow the clock by itself.
const soon = Date.now() + 4000;
await p.route('**/pq-badge/index.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json',
  body: JSON.stringify([{ id: 'soon', title: 'Soon due', publishAt: new Date(soon).toISOString(), status: 'scheduled' }])
}));
await createEditor('pq-badge', { pluginOptions: { publishQueue: { index: BASE + '/pq-badge/index.json' } } });
// The first read is async: wait for its title before the entry falls due.
await p.waitForFunction(() => {
  const node = document.querySelector('#pq-badge .aurora-pq-badge');
  return node && /Next:/.test(node.title);
}, null, { timeout: 5000 }).catch(() => {});
const badgeBefore = await p.evaluate(() => {
  const node = document.querySelector('#pq-badge .aurora-pq-badge');
  return { hidden: node.hidden, text: node.textContent, title: node.title };
});
// A relative 'in 2 minutes' would age while the badge waits; a fixed time does not.
await p.waitForTimeout(1100);
const badgeStable = await p.evaluate(() => document.querySelector('#pq-badge .aurora-pq-badge').title);
note('the badge next-due text names a fixed time and does not age',
  badgeStable === badgeBefore.title && !/\bin \d+ (second|minute|hour|day)/.test(badgeBefore.title),
  JSON.stringify({ before: badgeBefore.title, later: badgeStable }));
await p.waitForFunction(() => {
  const node = document.querySelector('#pq-badge .aurora-pq-badge');
  return node && node.hidden === false && node.textContent === '1';
}, null, { timeout: 6000 }).catch(() => {});
const badgeAfter = await p.evaluate(() => {
  const node = document.querySelector('#pq-badge .aurora-pq-badge');
  return { hidden: node.hidden, text: node.textContent, title: node.title };
});
note('the due badge follows the clock with no dialog open',
  badgeBefore.hidden === true && badgeAfter.hidden === false && badgeAfter.text === '1',
  JSON.stringify({ badgeBefore, badgeAfter }));
note('the badge title names the next due time until it falls due',
  /Next:/.test(badgeBefore.title) && !/Next:/.test(badgeAfter.title),
  JSON.stringify({ before: badgeBefore.title, after: badgeAfter.title }));

// An old, slow index reply must not replace the newer one the operator already sees.
const raceRows = (count) => Array.from({ length: count }, (_, i) => ({
  id: 'race-' + (i + 1), title: 'Race ' + (i + 1),
  publishAt: '2035-01-0' + (i + 1) + 'T10:00:00Z', status: 'scheduled'
}));
let raceReads = 0;
await p.route('**/pq-race/index.json', async (route) => {
  const n = ++raceReads;
  if (n === 1) await new Promise((resolve) => setTimeout(resolve, 700));
  try {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(raceRows(n === 1 ? 2 : 5)) });
  } catch (e) { /* the page may have moved on */ }
});
await createEditor('pq-race', { pluginOptions: { publishQueue: { index: BASE + '/pq-race/index.json' } } });
await p.evaluate(() => window.eds['pq-race'].runCommand('publishQueue'));
await p.waitForFunction(() => document.querySelectorAll('.aurora-pq-row').length > 0, null, { timeout: 5000 });
await p.waitForTimeout(1200);
const racedRows = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-pq-row'))
  .map((row) => row.getAttribute('data-id')));
const racedList = await p.evaluate(() => window.eds['pq-race'].getPlugin('publish-queue').list()
  .then((items) => items.length));
note('a slow old index reply cannot replace a newer one',
  racedRows.join(',') === 'race-1,race-2,race-3,race-4,race-5' && racedList === 5,
  JSON.stringify({ racedRows, racedList, raceReads }));
await p.click('.aurora-dialog-foot .aurora-secondary');

// The second-click prompt expires by itself, and a hung endpoint is aborted.
let armedPosts = 0;
await p.route('**/pq-armed-endpoint', (route) => {
  armedPosts++;
  route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
});
await createEditor('pq-armed', { pluginOptions: { publishQueue: {
  index: BASE + '/pq-fixture/index.json', endpoint: BASE + '/pq-armed-endpoint', confirmMs: 1000
} } });
await p.evaluate(() => window.eds['pq-armed'].runCommand('publishQueue'));
await p.waitForSelector('.aurora-dialog-foot .aurora-primary:not([disabled])', { timeout: 5000 });
await p.click('.aurora-dialog-foot .aurora-primary');
const armed = await p.evaluate(() => document.querySelector('.aurora-dialog-foot .aurora-primary').textContent);
await p.waitForFunction(() => /^Notify next step$/.test((document.querySelector('.aurora-dialog-foot .aurora-primary') || {}).textContent || ''),
  null, { timeout: 3000 }).catch(() => {});
const disarmed = await p.evaluate(() => ({
  label: document.querySelector('.aurora-dialog-foot .aurora-primary').textContent,
  disabled: document.querySelector('.aurora-dialog-foot .aurora-primary').disabled,
  msg: (document.querySelector('.aurora-pq-msg') || {}).textContent || ''
}));
note('the second-click prompt expires by itself and sends nothing',
  armed === 'Send notice' && disarmed.label === 'Notify next step' && disarmed.disabled === false
  && disarmed.msg === '' && armedPosts === 0, JSON.stringify({ armed, disarmed, armedPosts }));
await p.click('.aurora-dialog-foot .aurora-secondary');

let slowPosts = 0;
await p.route('**/pq-slow', async (route) => {
  slowPosts++;
  await new Promise((resolve) => setTimeout(resolve, 1500));
  try { await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); } catch (e) { /* aborted */ }
});
await createEditor('pq-slow', { pluginOptions: { publishQueue: {
  index: BASE + '/pq-fixture/index.json', endpoint: BASE + '/pq-slow', notifyMs: 300
} } });
await p.evaluate(() => window.eds['pq-slow'].runCommand('publishQueue'));
await p.waitForSelector('.aurora-dialog-foot .aurora-primary:not([disabled])', { timeout: 5000 });
await p.click('.aurora-dialog-foot .aurora-primary');
await p.click('.aurora-dialog-foot .aurora-primary');
await p.waitForFunction(() => /did not finish in time/i.test((document.querySelector('.aurora-pq-msg') || {}).textContent || ''),
  null, { timeout: 5000 }).catch(() => {});
const timedOut = await p.evaluate(() => ({
  msg: (document.querySelector('.aurora-pq-msg') || {}).textContent || '',
  disabled: document.querySelector('.aurora-dialog-foot .aurora-primary').disabled
}));
note('a notice that hangs is aborted and can be tried again',
  /did not finish in time/i.test(timedOut.msg) && timedOut.disabled === false,
  JSON.stringify({ timedOut, slowPosts }));
await p.click('.aurora-dialog-foot .aurora-secondary');

// A hidden tab must not spend the reader's connection on a timer nobody can see.
let hiddenReads = 0;
await p.route('**/pq-hidden/index.json', (route) => {
  hiddenReads++;
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(later) });
});
await createEditor('pq-hidden', {
  pluginOptions: { publishQueue: { index: BASE + '/pq-hidden/index.json', refreshMs: 1000 } }
});
await p.evaluate(() => window.eds['pq-hidden'].runCommand('publishQueue'));
await p.waitForSelector('.aurora-pq-row', { timeout: 5000 });
await p.evaluate(() => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
});
const readsBefore = hiddenReads;
await p.waitForTimeout(1700);
const readsHidden = hiddenReads;
await p.evaluate(() => { delete document.hidden; });
note('a hidden tab stops the refresh timer from reading the index',
  readsHidden === readsBefore, JSON.stringify({ readsBefore, readsHidden }));
await p.click('.aurora-dialog-foot .aurora-secondary');

// Above the 200-row case: a 1000-entry index must still open fast and stay inside the dialog.
const huge = [];
for (let i = 0; i < 1000; i++) {
  const n = String(i).padStart(4, '0');
  huge.push({
    id: 'page-' + n,
    title: 'Page ' + n,
    publishAt: new Date(Date.UTC(i < 100 ? 2020 : 2032, 0, 1, 10, 0, i % 60)).toISOString(),
    status: i >= 950 ? 'published' : 'scheduled',
    url: '/pages/' + n + '/'
  });
}
await p.route('**/pq-huge/index.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify(huge)
}));
await createEditor('pq-huge', { pluginOptions: { publishQueue: { index: BASE + '/pq-huge/index.json' } } });
const openedHuge = Date.now();
await p.evaluate(() => window.eds['pq-huge'].runCommand('publishQueue'));
// 100 due rows, 850 later rows and 50 published rows the default view hides.
await p.waitForFunction(() => document.querySelectorAll('.aurora-pq-row').length === 950, null,
  { timeout: 15000 }).catch(() => {});
const hugeMs = Date.now() - openedHuge;
await p.waitForTimeout(300);
const hugeLayout = await p.evaluate(() => {
  const body = document.querySelector('.aurora-dialog-body');
  const lists = Array.from(document.querySelectorAll('.aurora-pq-list'));
  return {
    rows: document.querySelectorAll('.aurora-pq-row').length,
    scrolls: lists.every((list) => list.scrollHeight > list.clientHeight + 1),
    bodyScrolls: body.scrollHeight > body.clientHeight + 1,
    boxBottom: Math.round(document.querySelector('.aurora-dialog-box').getBoundingClientRect().bottom),
    viewport: window.innerHeight
  };
});
note('a 1000-entry index opens fast and scrolls inside the dialog',
  hugeMs <= 4000 && hugeLayout.rows === 950 && hugeLayout.scrolls && hugeLayout.bodyScrolls === false
  && hugeLayout.boxBottom <= hugeLayout.viewport, JSON.stringify({ hugeMs, hugeLayout }));
await p.selectOption('.aurora-pq-filter', 'due');
await p.waitForFunction(() => Array.from(document.querySelectorAll('.aurora-pq-row'))
  .filter((row) => !row.hidden).length === 100, null, { timeout: 5000 }).catch(() => {});
const hugeDue = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-pq-row'))
  .filter((row) => !row.hidden).length);
note('the Due filter over 1000 entries keeps the 100 due rows', hugeDue === 100, String(hugeDue));
await p.click('.aurora-dialog-foot .aurora-secondary');

// An open dialog must follow the clock: an entry that falls due moves to the Due group.
const tickSoon = Date.now() + 2500;
await p.route('**/pq-tick/index.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json',
  body: JSON.stringify([{ id: 'tick', title: 'Ticks while open', publishAt: new Date(tickSoon).toISOString(), status: 'scheduled' }])
}));
await createEditor('pq-tick', { pluginOptions: { publishQueue: { index: BASE + '/pq-tick/index.json' } } });
await p.evaluate(() => window.eds['pq-tick'].runCommand('publishQueue'));
await p.waitForSelector('.aurora-pq-row', { timeout: 5000 });
const tickBefore = await p.evaluate(() => (document.querySelector('.aurora-pq-due') || {}).textContent || '');
await p.waitForFunction(() => /1 due now/.test((document.querySelector('.aurora-pq-due') || {}).textContent || ''),
  null, { timeout: 8000 }).catch(() => {});
const tickAfter = await p.evaluate(() => ({
  due: (document.querySelector('.aurora-pq-due') || {}).textContent || '',
  inDue: !!document.querySelectorAll('.aurora-pq-list')[0].querySelector('.aurora-pq-row[data-id="tick"]')
}));
note('an open dialog moves an entry to Due when its time arrives',
  /0 due now/.test(tickBefore) && /1 due now/.test(tickAfter.due) && tickAfter.inDue,
  JSON.stringify({ tickBefore, tickAfter }));
await p.click('.aurora-dialog-foot .aurora-secondary');

// A wrong browser clock must not choose the due set; the reply's Date header is the anchor.
const clockAt = Date.now();
await p.route('**/pq-clock/index.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json',
  headers: { Date: new Date(clockAt + 600000).toUTCString() },
  body: JSON.stringify([{ id: 'clock', title: 'Clock page',
    publishAt: new Date(clockAt + 300000).toISOString(), status: 'scheduled' }])
}));
await createEditor('pq-clock', { pluginOptions: { publishQueue: { index: BASE + '/pq-clock/index.json' } } });
await p.evaluate(() => window.eds['pq-clock'].runCommand('publishQueue'));
await p.waitForSelector('.aurora-pq-row', { timeout: 5000 });
const clock = await p.evaluate(() => ({
  line: (document.querySelector('.aurora-pq-clock') || {}).textContent || '',
  due: (document.querySelector('.aurora-pq-due') || {}).textContent || ''
}));
note('a browser clock behind the server is named, and due follows the server time',
  /behind the server/.test(clock.line) && /1 due now/.test(clock.due), JSON.stringify(clock));
await p.click('.aurora-dialog-foot .aurora-secondary');

// The source age is elapsed local time, so a server offset must not make a fresh read look old.
const freshAt = Date.now();
await p.route('**/pq-stale/index.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json',
  headers: { Date: new Date(freshAt + 600000).toUTCString() },
  body: JSON.stringify([{ id: 'stale', title: 'Stale page',
    publishAt: new Date(freshAt + 3600000).toISOString(), status: 'scheduled' }])
}));
await createEditor('pq-stale', { pluginOptions: { publishQueue: {
  index: BASE + '/pq-stale/index.json', staleMs: 60000
} } });
await p.evaluate(() => window.eds['pq-stale'].runCommand('publishQueue'));
await p.waitForSelector('.aurora-pq-row', { timeout: 5000 });
const fresh = await p.evaluate(() => ({
  source: (document.querySelector('.aurora-pq-source') || {}).textContent || '',
  clock: (document.querySelector('.aurora-pq-clock') || {}).textContent || ''
}));
note('a server time offset does not make a fresh read look old',
  /^Read from /.test(fresh.source) && !/out of date/.test(fresh.source)
  && /behind the server/.test(fresh.clock), JSON.stringify(fresh));
await p.click('.aurora-dialog-foot .aurora-secondary');

// A bad timeZone must be named, not passed off as the configured zone.
await createEditor('pq-zonebad', { pluginOptions: { publishQueue: {
  index: BASE + '/pq-later/index.json', timeZone: 'Mars/Olympus'
} } });
await p.evaluate(() => window.eds['pq-zonebad'].runCommand('publishQueue'));
await p.waitForSelector('.aurora-pq-row', { timeout: 5000 });
const zoneBad = await p.evaluate(() => (document.querySelector('.aurora-pq-zone') || {}).textContent || '');
note('an invalid time zone is named and does not pretend to apply',
  /Mars\/Olympus/.test(zoneBad) && /not valid/i.test(zoneBad), zoneBad);
await p.click('.aurora-dialog-foot .aurora-secondary');

// A failed read is not an empty queue: the API must say so.
await createEditor('pq-missing', { pluginOptions: { publishQueue: { index: BASE + '/pq-missing/index.json' } } });
await p.waitForFunction(() => {
  const node = document.querySelector('#pq-missing .aurora-pq-badge');
  return node && node.hidden === false && node.textContent === '!';
}, null, { timeout: 5000 }).catch(() => {});
const missing = await p.evaluate(async () => {
  const api = window.eds['pq-missing'].getPlugin('publish-queue');
  const node = document.querySelector('#pq-missing .aurora-pq-badge');
  return { list: await api.list(), refresh: await api.refresh(), due: await api.due(),
    badge: { hidden: node.hidden, text: node.textContent, title: node.title } };
});
note('list(), refresh() and due() resolve null after a failed read',
  missing.list === null && missing.refresh === null && missing.due === null, JSON.stringify(missing));
note('a failed read shows a warning badge, not an empty queue',
  missing.badge.hidden === false && missing.badge.text === '!'
  && /Could not load/.test(missing.badge.title), JSON.stringify(missing.badge));

// A retry after a lost reply must carry the same notice id, so a host can ignore the repeat.
const retryIds = [];
let retryPosts = 0;
await p.route('**/pq-retry-endpoint', (route) => {
  retryPosts++;
  const body = route.request().postDataJSON();
  retryIds.push(body.noticeId);
  route.fulfill({ status: retryPosts === 1 ? 500 : 200, contentType: 'application/json',
    body: JSON.stringify({ ok: retryPosts !== 1 }) });
});
await createEditor('pq-retry', { pluginOptions: { publishQueue: {
  index: BASE + '/pq-fixture/index.json', endpoint: BASE + '/pq-retry-endpoint'
} } });
const retryFirst = await p.evaluate(() => window.eds['pq-retry'].getPlugin('publish-queue').notify());
const retrySecond = await p.evaluate(() => window.eds['pq-retry'].getPlugin('publish-queue').notify());
note('a retry after a failed notice carries the same notice id',
  retryFirst === false && retrySecond === true && retryIds.length === 2 && retryIds[0] === retryIds[1],
  JSON.stringify({ retryFirst, retrySecond, retryIds }));

// notify() must read the index again, not send a list cached when the page opened.
let freshRows = [{ id: 'fresh1', title: 'Fresh one', publishAt: '2020-01-01T10:00:00Z', status: 'scheduled' }];
let freshBody = null;
await p.route('**/pq-fresh/index.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify(freshRows)
}));
await p.route('**/pq-fresh-endpoint', (route) => {
  freshBody = route.request().postDataJSON();
  route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
});
await createEditor('pq-fresh', { pluginOptions: { publishQueue: {
  index: BASE + '/pq-fresh/index.json', endpoint: BASE + '/pq-fresh-endpoint'
} } });
freshRows = freshRows.concat([{ id: 'fresh2', title: 'Fresh two', publishAt: '2021-01-01T10:00:00Z', status: 'scheduled' }]);
const freshSent = await p.evaluate(() => window.eds['pq-fresh'].getPlugin('publish-queue').notify());
note('notify() reads the index again before it sends',
  freshSent === true && freshBody && freshBody.due.length === 2, JSON.stringify(freshBody));

// A large due list sends ids only, so the POST stays small.
const many = Array.from({ length: 201 }, (_, i) => ({
  id: 'many-' + i, title: 'Many ' + i, publishAt: '2020-01-01T10:00:00Z', status: 'scheduled'
}));
let compactBody = null;
await p.route('**/pq-many/index.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify(many)
}));
await p.route('**/pq-compact-endpoint', (route) => {
  compactBody = route.request().postDataJSON();
  route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
});
await createEditor('pq-many', { pluginOptions: { publishQueue: {
  index: BASE + '/pq-many/index.json', endpoint: BASE + '/pq-compact-endpoint'
} } });
const manySent = await p.evaluate(() => window.eds['pq-many'].getPlugin('publish-queue').notify());
note('a notice over 200 due entries carries ids instead of every field',
  manySent === true && compactBody && compactBody.compact === true
  && Array.isArray(compactBody.ids) && compactBody.ids.length === 201
  && compactBody.total === 201 && compactBody.due === undefined, JSON.stringify(compactBody && compactBody.ids && compactBody.ids.length));

// A very large index is capped, so the DOM cannot grow without a limit.
const capRows = Array.from({ length: 1200 }, (_, i) => ({
  id: 'cap-' + i, title: 'Cap ' + i, publishAt: '2035-01-01T10:00:00Z', status: 'scheduled'
}));
await p.route('**/pq-cap/index.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify(capRows)
}));
await createEditor('pq-cap', { pluginOptions: { publishQueue: {
  index: BASE + '/pq-cap/index.json', maxRows: 500
} } });
await p.evaluate(() => window.eds['pq-cap'].runCommand('publishQueue'));
await p.waitForFunction(() => document.querySelectorAll('.aurora-pq-row').length === 500, null,
  { timeout: 15000 }).catch(() => {});
const capped = await p.evaluate(() => ({
  rows: document.querySelectorAll('.aurora-pq-row').length,
  note: (document.querySelector('.aurora-pq-note') || {}).textContent || ''
}));
note('an index above maxRows is capped and says how many rows it shows',
  capped.rows === 500 && /first 500 of 1200/.test(capped.note), JSON.stringify(capped));
await p.click('.aurora-dialog-foot .aurora-secondary');

// A tab that comes back must learn that the host published the entry while it was away.
let focusRows = [{ id: 'focus1', title: 'Focus page', publishAt: '2020-01-01T10:00:00Z', status: 'scheduled' }];
await p.route('**/pq-focus/index.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify(focusRows)
}));
await createEditor('pq-focus', { pluginOptions: { publishQueue: { index: BASE + '/pq-focus/index.json' } } });
await p.waitForFunction(() => {
  const node = document.querySelector('#pq-focus .aurora-pq-badge');
  return node && node.hidden === false && node.textContent === '1';
}, null, { timeout: 5000 });
focusRows = [];
// A focus during create is possible; the listener ignores a second read within a second.
await p.waitForTimeout(1200);
await p.evaluate(() => window.dispatchEvent(new Event('focus')));
await p.waitForFunction(() => {
  const node = document.querySelector('#pq-focus .aurora-pq-badge');
  return node && node.hidden === true;
}, null, { timeout: 5000 }).catch(() => {});
const focusBadge = await p.evaluate(() => {
  const node = document.querySelector('#pq-focus .aurora-pq-badge');
  return { hidden: node.hidden, text: node.textContent };
});
note('a focus read clears a badge the host has already published',
  focusBadge.hidden === true, JSON.stringify(focusBadge));

// Phone width in both themes: nothing may overflow the dialog, the Due mark must stay inside it,
// and no heading, list tool, zone line or footer button may break its label in half. The same
// checks run again with the 200-entry index, because the list height depends on the window height.
const long = [
  { id: 'long', title: 'A very long scheduled page title that keeps going and going and cannot break',
    publishAt: '2020-01-01T10:00:00Z', status: 'scheduled', url: '/blog/long/' },
  { id: 'short', title: 'Short one', publishAt: '2030-01-01T10:00:00Z', status: 'scheduled' }
];
async function phoneCase(theme, bigCase = false) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/index.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.create, null, { timeout: 10000 });
  await page.addScriptTag({ url: `${BASE}/plugins/publish-queue/aurora-publish-queue.js` });
  await page.route('**/pq-phone/index.json', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify(bigCase ? big : long)
  }));
  const openedAt = Date.now();
  await page.evaluate(async ({ base, theme }) => {
    const host = document.createElement('div');
    host.id = 'pq-phone';
    document.body.appendChild(host);
    window.ed = await AuroraDocs.create(host, {
      id: 'pq-phone', plugins: ['publish-queue'], iconPath: base + '/icons/', langPath: base + '/lang/',
      initialContent: '<p>Phone page.</p>',
      pluginOptions: { publishQueue: { index: base + '/pq-phone/index.json' } }
    });
    window.ed.setTheme(theme);
    window.ed.runCommand('publishQueue');
  }, { base: BASE, theme });
  if (bigCase) {
    // 40 due rows, 150 later rows and 10 published rows the default view hides.
    await page.waitForFunction(() => document.querySelectorAll('.aurora-pq-row').length === 190, null,
      { timeout: 10000 });
  } else {
    await page.waitForSelector('.aurora-pq-row', { timeout: 5000 });
  }
  const openMs = Date.now() - openedAt;
  await page.waitForTimeout(350);
  const layout = await page.evaluate(() => {
    const box = document.querySelector('.aurora-dialog-box');
    const rect = box.getBoundingClientRect();
    const rows = Array.from(document.querySelectorAll('.aurora-pq-row'));
    const flag = document.querySelector('.aurora-pq-flag').getBoundingClientRect();
    const zone = document.querySelector('.aurora-pq-zone');
    const foot = document.querySelector('.aurora-dialog-foot');
    // One text line per element: a Range over its own text node gives one rect per line box.
    const lines = (el) => {
      const text = Array.from(el.childNodes).find((node) => node.nodeType === 3 && node.textContent.trim());
      if (!text) return 0;
      const range = document.createRange();
      range.selectNodeContents(text);
      return range.getClientRects().length;
    };
    const inside = (el) => {
      const box = el.getBoundingClientRect();
      return box.left >= rect.left - 1 && box.right <= rect.right + 1;
    };
    const lists = Array.from(document.querySelectorAll('.aurora-pq-list'));
    const later = lists[1];
    // The last row must be reachable by scrolling its own list, not cut off below the fold.
    if (later) later.scrollTop = later.scrollHeight;
    const lastRow = later && later.lastElementChild ? later.lastElementChild.getBoundingClientRect() : null;
    const laterRect = later ? later.getBoundingClientRect() : null;
    if (later) later.scrollTop = 0;
    return {
      rows: rows.length,
      first: rows.length ? rows[0].getAttribute('data-id') : '',
      flags: document.querySelectorAll('.aurora-pq-flag').length,
      viewport: window.innerHeight,
      boxTop: Math.round(rect.top),
      boxBottom: Math.round(rect.bottom),
      boxOverflow: box.scrollWidth - box.clientWidth,
      rowOverflow: Math.max(0, ...rows.map((row) => row.scrollWidth - row.clientWidth)),
      flagGap: Math.round(rect.right - flag.right),
      flagIn: flag.left >= rect.left && flag.right <= rect.right,
      width: Math.round(rect.width),
      surface: getComputedStyle(box).backgroundColor,
      mark: getComputedStyle(document.querySelector('.aurora-pq-flag')).color,
      heads: Array.from(document.querySelectorAll('.aurora-pq-group'))
        .map((head) => ({ text: head.textContent, hidden: head.hidden, lines: lines(head), inside: inside(head) })),
      zone: { lines: lines(zone), inside: inside(zone) },
      toolbar: Array.from(document.querySelectorAll('.aurora-pq-toolbar > *'))
        .map((el) => ({ text: el.textContent.trim().slice(0, 20), lines: lines(el), inside: inside(el) })),
      count: Array.from(document.querySelectorAll('.aurora-pq-count > *'))
        .map((el) => ({ text: el.textContent.trim().slice(0, 20), lines: lines(el), inside: inside(el) })),
      countOverflow: document.querySelector('.aurora-pq-count').scrollWidth
        - document.querySelector('.aurora-pq-count').clientWidth,
      copyInCount: !!document.querySelector('.aurora-pq-count .aurora-pq-copy'),
      footInBox: foot.getBoundingClientRect().bottom <= rect.bottom + 1,
      footOverflow: foot.scrollWidth - foot.clientWidth,
      // The body must not scroll: it would give the later list a second, hidden scroll area.
      bodyScrolls: (() => {
        const body = document.querySelector('.aurora-dialog-body');
        return body.scrollHeight > body.clientHeight + 1;
      })(),
      lists: lists.map((list) => ({
        hidden: list.hidden,
        height: list.clientHeight,
        scrolls: list.scrollHeight > list.clientHeight + 1,
        overflowY: getComputedStyle(list).overflowY,
        rows: list.children.length,
        // Two whole rows at least, so the list is more than a slit an operator cannot read.
        rowHeight: list.firstElementChild ? Math.round(list.firstElementChild.getBoundingClientRect().height) : 0
      })),
      lastReachable: !!lastRow && !!laterRect
        && lastRow.bottom <= laterRect.bottom + 1 && lastRow.top >= laterRect.top - 1,
      foot: Array.from(foot.querySelectorAll('button'))
        .map((btn) => ({ text: btn.textContent.trim(), lines: lines(btn), inside: inside(btn) }))
    };
  });
  await page.screenshot({ path: `/tmp/pq-${theme}-phone${bigCase ? '-big' : ''}.png` });
  await page.close();
  return { ...layout, openMs };
}
const rgb = (value) => (value.match(/\d+/g) || []).map(Number);
for (const theme of ['dark', 'light']) {
  const layout = await phoneCase(theme);
  const surface = rgb(layout.surface).slice(0, 3).reduce((sum, value) => sum + value, 0);
  note(`${theme}: the phone dialog is in that theme`,
    theme === 'dark' ? surface < 260 : surface > 600, layout.surface);
  note(`${theme}: at 390px the dialog and its rows fit, and the Due mark stays inside`,
    layout.boxOverflow <= 1 && layout.rowOverflow <= 1 && layout.flagIn && layout.flagGap >= 8
    && layout.width <= 390, JSON.stringify({ ...layout, heads: undefined, toolbar: undefined, foot: undefined }));
  note(`${theme}: the headings, the zone line and the list tools fit on one line inside the dialog`,
    layout.heads.length === 2 && layout.heads.every((head) => !head.hidden && head.lines === 1 && head.inside)
    && layout.zone.lines === 1 && layout.zone.inside
    && layout.toolbar.length === 2 && layout.toolbar.every((item) => item.inside && item.lines <= 1)
    && layout.count.length === 2 && layout.count.every((item) => item.inside && item.lines === 1)
    && layout.countOverflow <= 0,
    JSON.stringify({ heads: layout.heads, zone: layout.zone, toolbar: layout.toolbar, count: layout.count }));
  note(`${theme}: the footer holds two buttons whose labels stay on one line`,
    layout.foot.length === 2 && layout.foot.every((btn) => btn.lines === 1 && btn.inside)
    && layout.footOverflow <= 0, JSON.stringify(layout.foot));
  note(`${theme}: Copy due list sits on the due count line`, layout.copyInCount === true);
  if (theme === 'dark') note('the Due mark uses the dark theme colour', layout.mark === 'rgb(251, 191, 36)', layout.mark);
}

// The same phone width with the 200-entry index: fitLists() takes its budget from the window
// height, so a short window must not squeeze a list to a slit or let the body scroll again.
for (const theme of ['dark', 'light']) {
  const layout = await phoneCase(theme, true);
  const cap = Math.round(layout.viewport * 0.3);
  note(`${theme}: a 200-entry queue opens fast at 390px`,
    layout.openMs <= 3000 && layout.rows === 190 && layout.first === 'page-000' && layout.flags === 40,
    JSON.stringify({ openMs: layout.openMs, rows: layout.rows, first: layout.first, flags: layout.flags }));
  note(`${theme}: with 200 entries the phone dialog and its footer fit the screen`,
    layout.boxTop >= 0 && layout.boxBottom <= layout.viewport && layout.boxOverflow <= 1
    && layout.rowOverflow <= 1 && layout.footInBox === true && layout.lastReachable === true,
    JSON.stringify({ top: layout.boxTop, bottom: layout.boxBottom, viewport: layout.viewport,
      boxOverflow: layout.boxOverflow, rowOverflow: layout.rowOverflow, footInBox: layout.footInBox,
      lastReachable: layout.lastReachable }));
  note(`${theme}: with 200 entries each phone list scrolls on its own and keeps two rows in view`,
    layout.bodyScrolls === false && layout.lists.length === 2
    && layout.lists.every((list) => !list.hidden && list.scrolls && list.overflowY === 'auto'
      && list.height >= list.rowHeight * 2 && list.height <= cap + 1 && list.rows > 0)
    && layout.lists[0].rows === 40 && layout.lists[1].rows === 150,
    JSON.stringify({ bodyScrolls: layout.bodyScrolls, cap, lists: layout.lists }));
}

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS publish queue' : 'FAIL publish queue');
await b.close();
process.exit(ok ? 0 : 1);
