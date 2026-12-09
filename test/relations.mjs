import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
let ok = true;
const note = (name, pass, x = '') => {
  if (!pass) ok = false;
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + name + (x ? '  ' + x : ''));
};

await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.create, null, { timeout: 10000 });
await p.addScriptTag({ url: `${BASE}/plugins/relations/aurora-relations.js` });

// A mixed index: three usable pages and six a CMS must not store.
const index = [
  { id: 'pricing', title: 'Pricing', path: '/pricing/', summary: 'Plans and prices' },
  { id: 'about', title: 'About us', path: '/about/' },
  { id: 'guide', title: 'Editor guide', path: 'https://example.com/guide/', summary: 'Setup' },
  { id: 'pricing', title: 'Duplicate', path: '/duplicate/' },
  { id: 'bad id', title: 'Bad id', path: '/bad/' },
  { id: 'scheme', title: 'Scheme', path: 'javascript:alert(1)' },
  { id: 'protocol', title: 'Protocol', path: '//evil.example/x' },
  { id: 'parent', title: 'Parent', path: '/a/../secret' },
  { id: 'notitle', title: '   ', path: '/none/' }
];
await p.route('**/relations-fixture/index.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify(index)
}));

await p.evaluate(async (indexUrl) => {
  const host = document.createElement('div');
  host.id = 'ad-relations-test';
  document.body.appendChild(host);
  window.__relEd = await AuroraDocs.create(host, {
    id: 'relations-test',
    iconPath: '/icons/',
    langPath: '/lang/',
    plugins: ['relations'],
    pluginOptions: { relations: { url: indexUrl } },
    initialContent: '<h2>Page</h2><p>Body copy.</p>'
  });
  window.__rel = window.__relEd.getPlugin('relations');
  window.__relChanges = [];
  window.__relEd.on('relations:change', (value) => window.__relChanges.push(value));
}, `${BASE}/relations-fixture/index.json`);

const items = await p.evaluate(() => window.__rel.items());
note('the index keeps only usable pages with unique ids',
  items.length === 3 && items.map((i) => i.id).join(',') === 'pricing,about,guide',
  JSON.stringify(items.map((i) => i.id)));
note('a summary is kept only when it is a non-empty string',
  items[0].summary === 'Plans and prices' && items[1].summary === undefined,
  JSON.stringify(items.map((i) => i.summary)));

const added = await p.evaluate(async () => ({
  known: await window.__rel.add('pricing'),
  unknown: await window.__rel.add('missing'),
  again: await window.__rel.add('pricing'),
  stored: window.__rel.get(),
  changes: window.__relChanges.length
}));
note('add() inserts an indexed page and refuses an unknown id',
  added.known === true && added.unknown === false, JSON.stringify(added));
note('adding the same page twice does not duplicate it',
  added.again === true && added.stored.length === 1, JSON.stringify(added.stored));
note('add() emits relations:change once', added.changes === 1, String(added.changes));

const removed = await p.evaluate(() => ({
  removed: window.__rel.remove('pricing'),
  again: window.__rel.remove('pricing'),
  length: window.__rel.get().length
}));
note('remove() reports whether the entry was there',
  removed.removed === true && removed.again === false && removed.length === 0, JSON.stringify(removed));

const capped = await p.evaluate(() => {
  const list = [];
  for (let i = 0; i < 25; i++) list.push({ id: 'page-' + i, title: 'Page ' + i, path: '/page-' + i + '/' });
  const ok = window.__rel.set(list);
  return { ok, length: window.__rel.get().length, first: window.__rel.get()[0].id };
});
note('set() keeps the order and caps the list at 20', capped.ok === true && capped.length === 20
  && capped.first === 'page-0', JSON.stringify(capped));

const copy = await p.evaluate(() => {
  const a = window.__rel.get();
  a[0].title = 'Changed by the caller';
  a.push({ id: 'extra', title: 'Extra', path: '/extra/' });
  return { title: window.__rel.get()[0].title, length: window.__rel.get().length };
});
note('get() returns a copy, not the stored objects', copy.title === 'Page 0' && copy.length === 20,
  JSON.stringify(copy));

const refused = await p.evaluate(() => window.__rel.set({ id: 'pricing' }));
note('set() refuses a value that is not a list', refused === false);

// The dialog: toggle two rows, save, and the stored list follows.
await p.evaluate(() => {
  window.__rel.set([]);
  window.__relEd.runCommand('relations');
});
await p.waitForSelector('.aurora-relations-item', { timeout: 5000 });
const opened = await p.evaluate(() => ({
  rows: document.querySelectorAll('.aurora-relations-item').length,
  count: document.querySelector('.aurora-relations-count').textContent,
  saveDisabled: document.querySelector('.aurora-relations-save').disabled
}));
note('the dialog lists the usable pages and starts with none selected',
  opened.rows === 3 && /0 selected/.test(opened.count) && opened.saveDisabled === false,
  JSON.stringify(opened));

await p.click('.aurora-relations-item:nth-child(1)');
await p.click('.aurora-relations-item:nth-child(2)');
const toggled = await p.evaluate(() => ({
  count: document.querySelector('.aurora-relations-count').textContent,
  pressed: Array.from(document.querySelectorAll('.aurora-relations-item')).map((n) => n.getAttribute('aria-pressed'))
}));
note('toggling a row updates its pressed state and the count',
  /2 selected/.test(toggled.count) && toggled.pressed[0] === 'true' && toggled.pressed[1] === 'true'
  && toggled.pressed[2] === 'false', JSON.stringify(toggled));

await p.click('.aurora-relations-save');
await p.waitForFunction(() => window.__rel.get().length === 2, null, { timeout: 5000 });
await p.waitForFunction(() => !document.querySelector('.aurora-relations-item'), null, { timeout: 5000 });
const saved = await p.evaluate(() => ({
  stored: window.__rel.get(),
  dialogClosed: !document.querySelector('.aurora-relations-item'),
  html: window.__relEd.getHTML()
}));
note('Save stores the chosen pages in index order',
  saved.stored.length === 2 && saved.stored[0].id === 'pricing' && saved.stored[1].id === 'about',
  JSON.stringify(saved.stored));
note('the dialog closes after Save', saved.dialogClosed === true);
note('related pages are never written into the document',
  !/pricing|\/about\//.test(saved.html), saved.html.slice(0, 80));

// A search that matches nothing says so, and selecting a row again clears it.
await p.evaluate(() => window.__relEd.runCommand('relations'));
await p.waitForSelector('.aurora-relations-search', { timeout: 5000 });
await p.waitForFunction(() => document.querySelectorAll('.aurora-relations-item').length === 3, null, { timeout: 5000 });
const preselected = await p.evaluate(() => document.querySelectorAll('.aurora-relations-item[aria-pressed="true"]').length);
note('the dialog pre-selects the stored pages', preselected === 2, String(preselected));
await p.fill('.aurora-relations-search', 'zzz');
const noMatch = await p.evaluate(() => ({
  status: document.querySelector('.aurora-relations-msg').textContent,
  visible: Array.from(document.querySelectorAll('.aurora-relations-item')).filter((n) => !n.hidden).length
}));
note('a search with no match hides every row and says so',
  noMatch.visible === 0 && /no page matches/i.test(noMatch.status), JSON.stringify(noMatch));
await p.fill('.aurora-relations-search', 'prices');
const matched = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-relations-item'))
  .filter((n) => !n.hidden).map((n) => n.getAttribute('data-id')));
note('a search matches the summary as well as the title',
  matched.length === 1 && matched[0] === 'pricing', JSON.stringify(matched));

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS related pages' : 'FAIL related pages');
await b.close();
process.exit(ok ? 0 : 1);
