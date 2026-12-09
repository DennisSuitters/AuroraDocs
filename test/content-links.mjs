import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x = '') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  ' + x : '')); };

await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.addScriptTag({ url: `${BASE}/plugins/content-links/aurora-content-links.js` });

// A deliberately mixed page index: two usable pages and five a CMS must not link to.
const index = [
  { id: 'pricing', title: 'Pricing', path: '/pricing/', status: 'published', summary: 'Plans and prices' },
  { id: 'docs', title: 'Docs guide', path: 'https://docs.example.com/guide', status: 'draft' },
  { id: 'pricing', title: 'Duplicate id', path: '/duplicate/' },
  { id: 'bad-scheme', title: 'Bad scheme', path: 'javascript:alert(1)' },
  { id: 'protocol', title: 'Protocol', path: '//evil.example/x' },
  { id: 'no-title', path: '/no-title/' },
  { id: 'parent', title: 'Parent', path: '/a/../b' }
];
await p.route('**/links-fixture/index.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify(index)
}));
await p.route('**/search-pages*', async (route) => {
  const q = new URL(route.request().url()).searchParams.get('q') || '';
  if (/fail/i.test(q)) return route.fulfill({ status: 500, body: 'no' });
  const items = /remote|slow/i.test(q)
    ? [{ id: 'remote', title: 'Remote page', path: '/remote/', status: 'published', summary: 'From the server' }]
    : [];
  if (/slow/i.test(q)) await new Promise((resolve) => setTimeout(resolve, 400));
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items }) });
});

await p.evaluate(({ indexUrl, searchUrl }) => new Promise((resolve, reject) => {
  const host = document.createElement('div');
  host.id = 'ad-links-test';
  host.style.margin = '1rem';
  document.body.appendChild(host);
  AuroraDocs.create(host, {
    id: 'links-test',
    iconPath: '/icons/',
    langPath: '/lang/',
    plugins: ['content-links'],
    pluginOptions: { contentLinks: { url: indexUrl, searchUrl: searchUrl } },
    initialContent: '<p>Before the link.</p><p>After it.</p>'
  }).then((ed) => {
    window.__linksEd = ed;
    ed.focus();
    const para = ed.editable.querySelector('p');
    const range = document.createRange();
    range.setStart(para.firstChild, para.firstChild.length);
    range.collapse(true);
    ed._setSelectionRange(range);
    resolve(true);
  }, reject);
}), { indexUrl: `${BASE}/links-fixture/index.json`, searchUrl: `${BASE}/search-pages?q={q}` });

const pages = await p.evaluate(() => window.__linksEd.getPlugin('content-links').pages());
note('the index is normalised, unsafe and duplicate entries are dropped',
  pages.length === 2 && pages[0].id === 'pricing' && pages[1].id === 'docs',
  JSON.stringify(pages.map((page) => page.id)));
note('a site path and an absolute URL are both kept',
  pages[0].path === '/pricing/' && pages[1].path === 'https://docs.example.com/guide',
  JSON.stringify(pages.map((page) => page.path)));

await p.evaluate(() => window.__linksEd.runCommand('contentLinks'));
await p.waitForSelector('.aurora-cl-item', { timeout: 5000 });
const rows = await p.$$eval('.aurora-cl-item', (nodes) => nodes.map((n) => n.getAttribute('data-id')));
note('the picker shows the usable pages only', rows.length === 2 && rows[0] === 'pricing', JSON.stringify(rows));
const disabledBefore = await p.$eval('.aurora-dialog-foot .aurora-primary', (b) => b.disabled);
note('Insert is disabled before a page is chosen', disabledBefore === true);

await p.fill('.aurora-cl-search', 'guide');
const filtered = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-cl-item'))
  .filter((n) => !n.hidden).map((n) => n.getAttribute('data-id')));
note('a search matches the title', filtered.length === 1 && filtered[0] === 'docs', JSON.stringify(filtered));
await p.fill('.aurora-cl-search', 'zzz');
const none = await p.evaluate(() => ({
  visible: Array.from(document.querySelectorAll('.aurora-cl-item')).filter((n) => !n.hidden).length,
  status: (document.querySelector('.aurora-cl-msg') || {}).textContent || ''
}));
note('a search with no match hides every row and says so',
  none.visible === 0 && /no page matches/i.test(none.status), JSON.stringify(none));

await p.fill('.aurora-cl-search', 'remote');
await p.waitForSelector('.aurora-cl-item[data-id="remote"]', { timeout: 5000 });
const remoteRows = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-cl-item'))
  .filter((n) => !n.hidden).map((n) => n.getAttribute('data-id')));
note('a server search adds a page outside the loaded index',
  remoteRows.length === 1 && remoteRows[0] === 'remote', JSON.stringify(remoteRows));
await p.fill('.aurora-cl-search', '');
await p.waitForFunction(() => !document.querySelector('.aurora-cl-item[data-id="remote"]'), null, { timeout: 5000 });
const restored = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-cl-item'))
  .filter((n) => !n.hidden).map((n) => n.getAttribute('data-id')));
note('clearing the search restores the loaded rows', restored.join(',') === 'pricing,docs', JSON.stringify(restored));

await p.fill('.aurora-cl-search', 'slow');
await p.waitForFunction(() => /searching/i.test((document.querySelector('.aurora-cl-msg') || {}).textContent || ''),
  null, { timeout: 3000 });
note('a remote search shows a searching message', true);
await p.waitForSelector('.aurora-cl-item[data-id="remote"]', { timeout: 5000 });

await p.fill('.aurora-cl-search', 'fail');
await p.waitForFunction(() => /could not search/i.test((document.querySelector('.aurora-cl-msg') || {}).textContent || ''),
  null, { timeout: 5000 });
const failedSearch = await p.evaluate(() => ({
  rows: document.querySelectorAll('.aurora-cl-item').length,
  status: (document.querySelector('.aurora-cl-msg') || {}).textContent || ''
}));
note('a failed remote search says so and keeps the loaded rows',
  failedSearch.rows === 2 && /could not search/i.test(failedSearch.status), JSON.stringify(failedSearch));
await p.fill('.aurora-cl-search', '');

await p.click('.aurora-cl-item[data-id="pricing"]');
const disabledAfter = await p.$eval('.aurora-dialog-foot .aurora-primary', (b) => b.disabled);
note('choosing a page enables Insert', disabledAfter === false);
await p.click('.aurora-dialog-foot .aurora-primary');
await p.waitForFunction(() => !!document.querySelector('#ad-links-test .aurora-editable a'), null, { timeout: 5000 });

const link = await p.evaluate(() => {
  const a = document.querySelector('#ad-links-test .aurora-editable a');
  return { href: a.getAttribute('href'), text: a.textContent, html: window.__linksEd.getHTML() };
});
note('Insert adds a link with the page path and title',
  link.href === '/pricing/' && link.text === 'Pricing', JSON.stringify(link).slice(0, 160));
note('the saved HTML keeps the link', /<a href="\/pricing\/">Pricing<\/a>/.test(link.html), link.html.slice(0, 140));

const apiInsert = await p.evaluate(() => window.__linksEd.getPlugin('content-links').insert('docs'));
const missing = await p.evaluate(() => window.__linksEd.getPlugin('content-links').insert('missing'));
note('the public insert(id) inserts a known page', apiInsert === true);
note('the public insert(id) refuses an unknown page', missing === false);
const external = await p.evaluate(() => {
  const links = document.querySelectorAll('#ad-links-test .aurora-editable a');
  return links[links.length - 1].getAttribute('href');
});
note('an absolute URL is inserted unchanged', external === 'https://docs.example.com/guide', external);

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS content links' : 'FAIL content links');
await b.close();
process.exit(ok ? 0 : 1);
