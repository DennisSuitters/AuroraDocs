// The publish queue: the rows it keeps, the order the dialog shows, and every control in it.
// The dialog is also measured at phone width in both themes with two rows and with 200 rows,
// because an operator reads it on a phone and the list height follows the window height.
import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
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
  { id: 'published', title: 'Already out', publishAt: '2019-01-01T10:00:00Z', status: 'published' },
  { id: 'past', title: 'Duplicate id', publishAt: '2031-01-01T10:00:00Z', status: 'scheduled' },
  { id: 'baddate', title: 'Bad date', publishAt: 'soon', status: 'scheduled' },
  { id: 'localdate', title: 'No zone', publishAt: '2030-01-01T10:00:00' },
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
// The refresh check swaps the index reply: a new due entry appears.
let phase = 1;

// The refresh check swaps this reply: a new due entry appears between the other two due rows.
const fixture = () => (phase === 1 ? mixed : mixed.concat([
  { id: 'newdue', title: 'New due post', publishAt: '2022-01-01T10:00:00Z', status: 'scheduled' }
]));
for (const [path, body] of [['pq-fixture', fixture], ['pq-later', () => later], ['pq-live', () => live]]) {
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
note('the due and later groups have their own headings in that order',
  dialog.heads.length === 2 && dialog.heads[0].text === 'Due now' && !dialog.heads[0].hidden
  && dialog.heads[1].text === 'Later' && !dialog.heads[1].hidden, JSON.stringify(dialog.heads));
note('a published entry is hidden by default and the note says so',
  dialog.publishedShown === false && /1 published entry is hidden/.test(dialog.skipped), JSON.stringify(dialog.skipped));
note('the note reports the rows the index had to skip', /6 entries were skipped/.test(dialog.skipped), dialog.skipped);
note('a row with a URL links to its page', dialog.link === '/blog/past/', dialog.link);
note('a row says how far its time is from now', dialog.relative === true);
note('the dialog names the time zone it shows', dialog.zone !== '', dialog.zone);
note('the count line is a polite live region', await p.evaluate(() => {
  const line = document.querySelector('.aurora-pq-due');
  return line.getAttribute('role') === 'status' && line.getAttribute('aria-live') === 'polite';
}));

await p.click('.aurora-pq-copy');
await p.waitForFunction(() => /clipboard|konnte nicht/i.test((document.querySelector('.aurora-pq-msg') || {}).textContent || ''),
  null, { timeout: 3000 }).catch(() => {});
const clipboard = await p.evaluate(() => navigator.clipboard.readText().catch(() => ''));
note('Copy due list puts the due entries on the clipboard',
  /Past post/.test(clipboard) && /Older due post/.test(clipboard) && !/Future post/.test(clipboard),
  JSON.stringify(clipboard));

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

await p.selectOption('.aurora-pq-filter', 'published');
const publishedFilter = await p.evaluate(() => ({
  rows: Array.from(document.querySelectorAll('.aurora-pq-row')).filter((row) => !row.hidden).map((row) => row.getAttribute('data-id')),
  dueHidden: document.querySelectorAll('.aurora-pq-group')[0].hidden
}));
note('the Published filter shows those rows and drops the due group',
  publishedFilter.rows.join(',') === 'published' && publishedFilter.dueHidden === true, JSON.stringify(publishedFilter));
await p.selectOption('.aurora-pq-filter', 'due');
const dueFilter = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-pq-row'))
  .filter((row) => !row.hidden).map((row) => row.getAttribute('data-id')));
note('the Due filter keeps only the due entries, earliest first', dueFilter.join(',') === 'past,past2',
  JSON.stringify(dueFilter));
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
await p.click('.aurora-dialog-foot .aurora-secondary');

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
