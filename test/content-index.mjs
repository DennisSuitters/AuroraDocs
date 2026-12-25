// Checks the shared index cache in plugins/content-index: a failed read is not cached and is
// retried, load() reuses the parsed list, rows() returns it, refresh() reads again, and a late
// reply resolves to the newer list.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { window } = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
// The module builds its controls with the core's AuroraDocs.make(); this stand-in is the small
// part of that helper the picker test reaches.
window.AuroraDocs = {
  escapeText: (value) => String(value),
  make: (tag, attrs, children) => {
    const el = window.document.createElement(tag);
    Object.keys(attrs || {}).forEach((key) => {
      if (key === 'text') el.textContent = attrs[key];
      else if (key === 'class') el.className = attrs[key];
      else el.setAttribute(key, attrs[key]);
    });
    (children || []).forEach((child) => {
      if (child) el.appendChild(typeof child === 'string' ? window.document.createTextNode(child) : child);
    });
    return el;
  }
};
window.eval(fs.readFileSync(path.join(ROOT, 'plugins/content-index/aurora-content-index.js'), 'utf8'));
const index = window.AuroraContentIndex;

let ok = true;
const note = (name, pass, extra = '') => {
  if (!pass) { ok = false; process.exitCode = 1; }
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + name + (extra ? '  ' + extra : ''));
};

let reads = 0;
let fail = true;
const src = index.source(
  () => {
    reads++;
    return fail ? Promise.resolve(null) : Promise.resolve({ items: [{ id: 'a' }] });
  },
  (data) => data.items
);

const failed = await src.load();
note('a failed read resolves null and is not cached',
  failed === null && src.rows() === null && reads === 1, 'reads=' + reads);

fail = false;
const loaded = await src.load();
note('the next call retries the read', Array.isArray(loaded) && loaded.length === 1 && reads === 2,
  'reads=' + reads);

const again = await src.load();
note('load() reuses the cached list', again === loaded && reads === 2, 'reads=' + reads);
note('rows() returns the cached list', src.rows() === loaded);

const refreshed = await src.refresh();
note('refresh() reads again', refreshed !== loaded && refreshed.length === 1 && reads === 3,
  'reads=' + reads);
note('rows() returns the refreshed list', src.rows() === refreshed);

// read() keeps the local read time and the server's Date header, so a caller can spot clock skew.
const serverDate = 'Wed, 10 Dec 2026 10:00:00 GMT';
window.fetch = () => Promise.resolve({
  ok: true,
  headers: { get: (name) => name.toLowerCase() === 'date' ? serverDate : null },
  json: () => Promise.resolve({ items: [{ id: 'timed' }] })
});
const timed = await index.read('/timed.json');
note('read() keeps the read time and the server date',
  timed && timed.data.items[0].id === 'timed' && timed.at > 0
  && timed.serverAt === Date.parse(serverDate), JSON.stringify(timed));

const timedSource = index.source(
  () => Promise.resolve({ data: { items: [{ id: 'a' }] }, at: 1234, serverAt: 5678 }),
  (data) => data.items, true
);
const timedRows = await timedSource.load();
note('a timed source reports its read and server times',
  timedRows.length === 1 && timedSource.at() === 1234 && timedSource.serverAt() === 5678,
  JSON.stringify({ at: timedSource.at(), serverAt: timedSource.serverAt() }));

// A later refresh owns the cache: a slow first reply must not replace the newer list.
let raceReads = 0;
const race = index.source(
  () => {
    const n = ++raceReads;
    return new Promise((resolve) => setTimeout(() => resolve({ items: [n] }), n === 1 ? 60 : 5));
  },
  (data) => data.items
);
const early = race.refresh();
const later = race.refresh();
const results = await Promise.all([early, later]);
note('a reply a later refresh replaced resolves to the newer list',
  results[0] === results[1] && results[1][0] === 2 && race.rows()[0] === 2,
  JSON.stringify(results));

// A host search reply is not trusted: bad or throwing rows must not break the dialog.
const remoteRows = [
  null, 'text', { id: '' }, { id: 'ok', title: 'Fine' }, { id: 'boom', title: 'boom' }
];
window.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ items: remoteRows }) });
const api = {
  body: window.document.createElement('div'),
  foot: window.document.createElement('div'),
  close: () => {}
};
index.picker(api, {
  t: (key) => key,
  searchClass: 's', msgClass: 'm', listClass: 'l',
  placeholderKey: 'p', searchKey: 's2', cancelKey: 'c', primaryKey: 'ok',
  emptyKey: 'empty', noResultsKey: 'none', loadingKey: 'loading', loadErrorKey: 'error',
  searchingKey: 'searching',
  row: (item) => {
    if (item.title === 'boom') throw new Error('bad row');
    const button = window.document.createElement('button');
    button.setAttribute('data-id', item.id);
    button.textContent = item.title || item.id;
    return button;
  },
  textOf: (item) => String((item && item.title) || (item && item.id) || ''),
  load: () => Promise.resolve([]),
  searchUrl: (query) => '/search?q=' + query
});
let shown = null;
try {
  const search = api.body.querySelector('input');
  search.value = 'ok';
  search.dispatchEvent(new window.Event('input'));
  await new Promise((resolve) => setTimeout(resolve, 450));
  shown = Array.prototype.map.call(api.body.querySelectorAll('.l > button'),
    (button) => button.getAttribute('data-id'));
} catch (error) {
  shown = ['threw: ' + error.message];
}
note('bad and throwing remote rows are skipped, the good one is shown',
  JSON.stringify(shown) === JSON.stringify(['ok']), JSON.stringify(shown));

console.log(ok ? 'PASS  content index cache' : 'FAIL  content index cache');
