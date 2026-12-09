import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 850 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
let ok = true;
const note = (n, pass, x = '') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  ' + x : '')); };

await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.create, null, { timeout: 10000 });
await p.addScriptTag({ url: `${BASE}/plugins/publish-queue/aurora-publish-queue.js` });

// A mixed index: valid entries plus rows a CMS must not list.
const index = [
  { id: 'past', title: 'Past post', publishAt: '2020-01-01T10:00:00Z', status: 'scheduled', url: '/blog/past/' },
  { id: 'future', title: 'Future post', publishAt: '2030-01-01T10:00:00Z', status: 'scheduled' },
  { id: 'published', title: 'Already out', publishAt: '2019-01-01T10:00:00Z', status: 'published' },
  { id: 'past', title: 'Duplicate id', publishAt: '2031-01-01T10:00:00Z', status: 'scheduled' },
  { id: 'baddate', title: 'Bad date', publishAt: 'soon', status: 'scheduled' },
  { id: 'bad id', title: 'Bad id', publishAt: '2030-01-01T10:00:00Z' },
  { id: 'notitle', publishAt: '2030-01-01T10:00:00Z' },
  { id: 'badurl', title: 'Bad URL', publishAt: '2030-01-01T10:00:00Z', url: 'javascript:alert(1)' },
  { id: 'unknown', title: 'Unknown status', publishAt: '2030-02-01T10:00:00Z', status: 'waiting' }
];
await p.route('**/pq-fixture/index.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify(index)
}));
let posts = 0;
let lastAuth = '';
await p.route('**/pq-endpoint', (route) => {
  posts++;
  lastAuth = route.request().headers().authorization || '';
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
});

const created = await p.evaluate(async (base) => {
  const host = document.createElement('div');
  host.id = 'pq-test';
  host.style.margin = '1rem';
  document.body.appendChild(host);
  const ed = await AuroraDocs.create(host, {
    id: 'pq-test',
    plugins: ['publish-queue'],
    iconPath: base + '/icons/',
    langPath: base + '/lang/',
    initialContent: '<p>Queue page.</p>',
    pluginOptions: { publishQueue: { index: base + '/pq-fixture/index.json' } }
  });
  window.pqEd = ed;
  window.pq = ed.getPlugin('publish-queue');
  window.pqEvents = [];
  ed.on('publish-queue:notify', (value) => window.pqEvents.push(value));
  return { itemCount: (await window.pq.list()).length };
}, BASE);
note('the index is normalised: unsafe, duplicate and date-less rows are dropped', created.itemCount === 4,
  JSON.stringify(created));

const items = await p.evaluate(() => window.pq.list());
note('entries are sorted earliest first', items.map((item) => item.id).join(',') === 'published,past,future,unknown',
  JSON.stringify(items.map((item) => item.id)));
note('an unknown status falls back to scheduled', items[3].status === 'scheduled', items[3].status);

const due = await p.evaluate(() => window.pq.due());
note('due() returns only scheduled entries whose time has passed',
  due.length === 1 && due[0].id === 'past', JSON.stringify(due.map((item) => item.id)));
const dueAt = await p.evaluate(() => window.pq.due(Date.parse('2035-01-01T00:00:00Z')));
note('due(now) uses the given time', dueAt.length === 3 && dueAt[1].id === 'future',
  JSON.stringify(dueAt.map((item) => item.id)));

const badge = await p.evaluate(() => {
  const node = document.querySelector('#pq-test .aurora-pq-badge');
  return { exists: !!node, text: node && node.textContent, hidden: node && node.hidden,
    styled: node && node.style.fontSize };
});
note('the status badge shows the due count', badge.exists && badge.text === '1' && badge.hidden === false,
  JSON.stringify(badge));
note('the status badge carries its styles', badge.styled === '12px', JSON.stringify(badge));

const noNotify = await p.evaluate(() => window.pq.notify());
note('notify() is false with no endpoint and sends nothing', noNotify === false && posts === 0,
  'posts=' + posts);

// The dialog: rows, due flag, disabled Notify, search, empty state.
await p.evaluate(() => window.pqEd.runCommand('publishQueue'));
await p.waitForSelector('.aurora-pq-row', { timeout: 5000 });
const dialog = await p.evaluate(() => ({
  rows: document.querySelectorAll('.aurora-pq-row').length,
  dueRow: document.querySelector('.aurora-pq-row[data-id="past"] .aurora-pq-flag') !== null,
  dueText: (document.querySelector('.aurora-pq-due') || {}).textContent || '',
  notifyDisabled: document.querySelector('.aurora-pq-msg') !== null
    && document.querySelector('.aurora-dialog-foot .aurora-primary').disabled
}));
note('the dialog lists every entry and flags the due one',
  dialog.rows === 4 && dialog.dueRow && /1/.test(dialog.dueText), JSON.stringify(dialog));
const order = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-pq-row'))
  .map((row) => row.getAttribute('data-id')));
note('the dialog puts due entries first, then the rest earliest first',
  order.join(',') === 'past,published,future,unknown', JSON.stringify(order));
note('Notify is disabled when no endpoint is configured', dialog.notifyDisabled === true);

await p.fill('.aurora-pq-search', 'future');
const filtered = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-pq-row'))
  .filter((row) => !row.hidden).map((row) => row.getAttribute('data-id')));
note('search narrows the list by title', filtered.length === 1 && filtered[0] === 'future', JSON.stringify(filtered));
await p.fill('.aurora-pq-search', 'zzz');
const empty = await p.evaluate(() => (document.querySelector('.aurora-pq-msg') || {}).textContent || '');
note('a search with no match says so', /no entry matches/i.test(empty), empty);
await p.click('.aurora-dialog-foot .aurora-secondary');

// A second editor with an endpoint: the notice posts the due entries once.
const sent = await p.evaluate(async (base) => {
  const host = document.createElement('div');
  host.id = 'pq-notify';
  document.body.appendChild(host);
  const ed = await AuroraDocs.create(host, {
    id: 'pq-notify',
    plugins: ['publish-queue'],
    iconPath: base + '/icons/',
    langPath: base + '/lang/',
    initialContent: '<p>Notify page.</p>',
    pluginOptions: { publishQueue: { index: base + '/pq-fixture/index.json', endpoint: base + '/pq-endpoint' } }
  });
  const api = ed.getPlugin('publish-queue');
  const events = [];
  ed.on('publish-queue:notify', (value) => events.push(value));
  const result = await api.notify();
  return { result, events: events.length, due: events[0] && events[0].due.map((item) => item.id) };
}, BASE);
note('notify() posts the due entries and emits the event',
  sent.result === true && sent.events === 1 && JSON.stringify(sent.due) === JSON.stringify(['past']),
  JSON.stringify(sent));
note('the notice sent one POST', posts === 1, 'posts=' + posts);
note('the notice carries no authorization header, so no secret is in the page',
  lastAuth === '', lastAuth || '(none)');

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS publish queue' : 'FAIL publish queue');
await b.close();
process.exit(ok ? 0 : 1);
