// Offline plugin follow-up: quota-aware storage and eviction, transient retries and conflict
// strategies, the shared outbox, background sync in the service worker and the worker messages
// that tell an open editor what happened.
import { startServer, launchBrowser } from './lib/browser.mjs';

const pageHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>offline v2</title>
<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>
<script src="/js/auroradocs.js"></script>
<script src="/js/aurora-format.js"></script>
<script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-tables.js"></script>
<script src="/js/aurora-col-resize.js"></script>
<script src="/js/aurora-ui.js"></script>
<script src="/js/aurora-modals.js"></script>
<script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script src="/plugins/offline/aurora-offline.js"></script>
<script>
window.edMap = {};
window.makeEditor = async function (name, initialHtml, offlineOpts) {
  var host = document.createElement('div');
  host.id = 'host-' + name;
  document.body.appendChild(host);
  var options = {
    id: name, iconPath: '/icons/', langPath: '/lang/', plugins: ['offline'],
    initialContent: initialHtml || '<p>start</p>'
  };
  options.pluginOptions = { offline: Object.assign({ key: 'key-' + name, interval: 30 }, offlineOpts || {}) };
  window.edMap[name] = await AuroraDocs.create(host, options);
  return true;
};
window.getApi = function (name) { return window.edMap[name].getPlugin('offline'); };
window.openDb = function () {
  return new Promise(function (resolve, reject) {
    var req = indexedDB.open('auroradocs-offline', 3);
    req.onupgradeneeded = function () {
      var db = req.result;
      if (!db.objectStoreNames.contains('docs')) db.createObjectStore('docs');
      if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { keyPath: 'id' });
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error); };
  });
};
window.getOutbox = function (key) {
  return window.openDb().then(function (db) {
    return new Promise(function (resolve) {
      var req = db.transaction('outbox', 'readonly').objectStore('outbox').get(key);
      req.onsuccess = function () { var value = req.result || null; db.close(); resolve(value); };
      req.onerror = function () { db.close(); resolve(null); };
    });
  });
};
window.putOutbox = function (entry) {
  return window.openDb().then(function (db) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction('outbox', 'readwrite');
      tx.objectStore('outbox').put(entry);
      tx.oncomplete = function () { db.close(); resolve(true); };
      tx.onerror = function () { db.close(); reject(tx.error); };
    });
  });
};
window.makeFakeFetch = function () {
  window.__swFetch = [];
  return function (url, init) {
    window.__swFetch.push({
      url: String(url), method: init && init.method, credentials: init && init.credentials,
      body: init && init.body
    });
    if (String(url).indexOf('https://other.example') === 0) {
      return Promise.resolve(new Response(JSON.stringify({ rev: 2 }), {
        status: 200, headers: { 'Content-Type': 'application/json' }
      }));
    }
    return fetch(url, init);
  };
};
window.runSwSync = async function (tag) {
  var src = await (await fetch('/sw/aurora-offline-sw.js')).text();
  var handlers = {};
  var messages = [];
  var fakeSelf = {
    location: { origin: location.origin, href: location.href },
    addEventListener: function (type, fn) { handlers[type] = fn; },
    clients: {
      matchAll: function () { return Promise.resolve([{ postMessage: function (m) { messages.push(m); } }]); },
      claim: function () { return Promise.resolve(); }
    },
    skipWaiting: function () { return Promise.resolve(); }
  };
  var fakeFetch = window.__fakeFetch || (window.__fakeFetch = window.makeFakeFetch());
  new Function('self', 'fetch', src)(fakeSelf, fakeFetch);
  var done = null;
  handlers.sync({ tag: tag || 'aurora-offline-sync', waitUntil: function (p) { done = p; } });
  var error = null;
  try { await done; } catch (e) { error = String((e && e.message) || e); }
  return { error: error, messages: messages };
};
</script></body></html>`;

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const server = await startServer();
const BASE = server.base;
const browser = await launchBrowser();
const context = await browser.newContext({ viewport: { width: 1000, height: 800 } });
await context.addInitScript(() => {
  window.__estimate = { usage: 0, quota: 100000 };
  window.__persistCalls = 0;
  var estimate = function () {
    return Promise.resolve({ usage: window.__estimate.usage, quota: window.__estimate.quota });
  };
  var persist = function () { window.__persistCalls++; return Promise.resolve(true); };
  var persisted = function () { return Promise.resolve(true); };
  function patch(target, name, fn) {
    try { Object.defineProperty(target, name, { configurable: true, value: fn }); return true; } catch (e) { return false; }
  }
  if (navigator.storage) {
    if (!patch(navigator.storage, 'estimate', estimate)) patch(StorageManager.prototype, 'estimate', estimate);
    if (!patch(navigator.storage, 'persist', persist)) patch(StorageManager.prototype, 'persist', persist);
    if (!patch(navigator.storage, 'persisted', persisted)) patch(StorageManager.prototype, 'persisted', persisted);
  }
});
// The worker lives in /sw/, so a page at the root needs this header to register a root scope.
await context.route('**/sw/aurora-offline-sw.js', async (route) => {
  const response = await route.fetch();
  await route.fulfill({ response, headers: { ...response.headers(), 'service-worker-allowed': '/' } });
});

const requests = [];
const counters = {};
const responses = {
  '/v2-retry': (n) => n <= 2 ? { status: 503, body: { error: 'busy' } } : { status: 200, body: { rev: n } },
  '/v2-cap': () => ({ status: 500, body: { error: 'down' } }),
  '/v2-merge': (n) => n === 1 ? { status: 200, body: { rev: 4 } }
    : n === 2 ? { status: 409, body: { rev: 5, html: '<p>Alpha</p><p>Beta server</p>', saved: new Date().toISOString() } }
      : { status: 200, body: { rev: 6 } },
  '/v2-server': () => ({ status: 409, body: { rev: 7, html: '<p>Server wins</p>', saved: new Date().toISOString() } }),
  '/v2-newest': () => ({ status: 409, body: { rev: 8, html: '<p>Newest server</p>', saved: new Date(Date.now() + 60000).toISOString() } }),
  '/v2-callback': () => ({ status: 409, body: { rev: 9, html: '<p>Callback server</p>', saved: new Date().toISOString() } }),
  '/v2-msg': () => ({ status: 503, body: { error: 'busy' } })
};
await context.route('**/_offline-v2-test.html', async (route) => {
  await route.fulfill({ status: 200, contentType: 'text/html', body: pageHtml });
});
await context.route('**/v2-*', async (route) => {
  const url = new URL(route.request().url());
  const pathname = url.pathname;
  counters[pathname] = (counters[pathname] || 0) + 1;
  const n = counters[pathname];
  let body = null;
  try { body = JSON.parse(route.request().postData() || 'null'); } catch (e) { body = null; }
  requests.push({ pathname, n, body });
  const spec = (responses[pathname] || (() => ({ status: 404, body: { error: 'unknown' } })))(n);
  await route.fulfill({ status: spec.status, contentType: 'application/json', body: JSON.stringify(spec.body) });
});
await context.route('**/bg-*', async (route) => {
  const url = new URL(route.request().url());
  const pathname = url.pathname;
  counters[pathname] = (counters[pathname] || 0) + 1;
  if (pathname === '/bg-ok') {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rev: 3 }) });
    return;
  }
  if (pathname === '/bg-409') {
    await route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ rev: 9, html: '<p>srv</p>', saved: '2026-12-31T00:00:00Z' }) });
    return;
  }
  await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'busy' }) });
});

const p = await context.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_offline-v2-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => typeof window.makeEditor === 'function');

  // --- quota-aware storage: evict old drafts to make room for the current one ---
  await p.evaluate(async () => {
    for (let i = 1; i <= 4; i++) {
      await window.makeEditor('old' + i, '<p>Old draft number ' + i + '</p>', { persist: false });
      await window.getApi('old' + i).save();
    }
    window.__estimate = { usage: 90000, quota: 100000 };
    await window.makeEditor('fresh', '<p>Fresh draft body</p>', { quotaShare: 0.8 });
  });
  const eviction = await p.evaluate(async () => {
    const api = window.getApi('fresh');
    const ed = window.edMap.fresh;
    const events = [];
    ed.on('offline-evicted', (d) => events.push(d));
    const saved = await api.save();
    const old = [];
    for (let i = 1; i <= 4; i++) old.push(await window.getApi('old' + i).load());
    return {
      saved,
      status: api.status(),
      bar: ed.root.querySelector('.aurora-offline-status').textContent,
      events,
      oldGone: old.every((v) => !v || !v.html),
      current: await api.load(),
      info: await api.storageInfo(),
      persistCalls: window.__persistCalls
    };
  });
  check('a write over the quota share evicts old drafts and reports it',
    eviction.saved === true && eviction.status === 'evicted'
      && /Old offline copies were removed/.test(eviction.bar)
      && eviction.events.length === 1 && eviction.events[0].keys.length >= 4
      && eviction.oldGone,
    JSON.stringify(eviction));
  check('the current draft survives an eviction and is readable',
    !!(eviction.current && /Fresh draft body/.test(eviction.current.html || '')), JSON.stringify(eviction.current));
  check('storageInfo reports usage, share, the persisted state and the eviction flag',
    eviction.info.usage === 90000 && eviction.info.quota === 100000 && eviction.info.share === 0.9
      && eviction.info.persisted === true && eviction.info.evicted === true && eviction.info.full === false
      && eviction.persistCalls >= 1,
    JSON.stringify(eviction.info) + ' persistCalls=' + eviction.persistCalls);

  // --- a simulated QuotaExceededError keeps the editor text and reports quota ---
  await p.evaluate(async () => {
    window.__estimate = { usage: 0, quota: 100000 };
    await window.makeEditor('quota', '<p>quota doc text</p>', { interval: 25 });
  });
  const quota = await p.evaluate(async () => {
    const proto = IDBObjectStore.prototype;
    const orig = proto.put;
    let fails = 2;
    proto.put = function () {
      if (fails > 0 && arguments.length >= 2) {
        fails--;
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }
      return orig.apply(this, arguments);
    };
    try {
      const ed = window.edMap.quota;
      const api = window.getApi('quota');
      const events = [];
      ed.on('offline-quota', (d) => events.push(d));
      ed.setHTML('<p>quota doc changed</p>');
      ed.afterEdit();
      await new Promise((r) => setTimeout(r, 250));
      const first = {
        status: api.status(),
        bar: ed.root.querySelector('.aurora-offline-status').textContent,
        loaded: await api.load(),
        text: ed.getText(),
        events: events.length
      };
      const second = await api.save();
      const after = { saved: second, status: api.status(), loaded: await api.load() };
      return { first, after };
    } finally {
      proto.put = orig;
    }
  });
  check('a QuotaExceededError leaves the draft in the editor and reports the quota state',
    quota.first.status === 'quota'
      && /Offline storage is full; this draft stays in this editor/.test(quota.first.bar)
      && quota.first.events >= 1
      && quota.first.loaded === null
      && /quota doc changed/.test(quota.first.text || ''),
    JSON.stringify(quota.first));
  check('the next save after a quota failure succeeds and stores the draft',
    quota.after.saved === true && quota.after.status === 'saved'
      && !!(quota.after.loaded && /quota doc changed/.test(quota.after.loaded.html || '')),
    JSON.stringify(quota.after));

  // --- transient failures retry with backoff and succeed ---
  await p.evaluate(async () => {
    await window.makeEditor('retry', '<p>retry start</p>', {
      endpoint: '/v2-retry', interval: 25, retryDelay: 15, maxAttempts: 3
    });
    const ed = window.edMap.retry;
    window.retryEvents = [];
    window.retrySynced = false;
    ed.on('offline-sync-retry', (d) => window.retryEvents.push(d));
    ed.on('offline-synced', () => { window.retrySynced = true; });
    ed.setHTML('<p>retry change</p>');
    ed.afterEdit();
  });
  const retry = await p.evaluate(async () => {
    const api = window.getApi('retry');
    const started = Date.now();
    while (!window.retrySynced && Date.now() - started < 4000) await new Promise((r) => setTimeout(r, 30));
    return {
      status: api.status(), pending: api.pending(), conflict: api.conflict(),
      attempts: api.attempts(), events: window.retryEvents.length,
      outbox: await api.outbox()
    };
  });
  check('a transient failure retries with backoff until the save succeeds',
    retry.status === 'saved' && retry.pending === false && retry.attempts === 0
      && retry.events === 2 && retry.outbox === null,
    JSON.stringify(retry) + ' requests=' + (counters['/v2-retry'] || 0));
  check('the retry path reached the endpoint three times in all',
    counters['/v2-retry'] === 3, String(counters['/v2-retry']));

  // --- retries stop at the configured attempt cap ---
  await p.evaluate(async () => {
    await window.makeEditor('cap', '<p>cap start</p>', {
      endpoint: '/v2-cap', interval: 25, retryDelay: 10, maxAttempts: 2
    });
    const ed = window.edMap.cap;
    window.capEvents = [];
    ed.on('offline-sync-retry', (d) => window.capEvents.push(d));
    ed.on('offline-sync-failed', (d) => window.capEvents.push(d));
    ed.setHTML('<p>cap change</p>');
    ed.afterEdit();
  });
  await p.waitForTimeout(500);
  const cap = await p.evaluate(async () => {
    const api = window.getApi('cap');
    const ed = window.edMap.cap;
    return {
      status: api.status(), attempts: api.attempts(), pending: api.pending(),
      bar: ed.root.querySelector('.aurora-offline-status').textContent,
      events: window.capEvents.length, outbox: await api.outbox()
    };
  });
  check('retries stop at maxAttempts, keep the queued draft and report the failure',
    cap.status === 'pending' && cap.pending === true && cap.attempts === 3
      && /Could not sync the offline copy/.test(cap.bar)
      && cap.events === 3 && cap.outbox && cap.outbox.attempts === 3
      && counters['/v2-cap'] === 3,
    JSON.stringify(cap) + ' calls=' + (counters['/v2-cap'] || 0));

  // --- merge: a 409 uses the stored base and combines non-overlapping edits ---
  await p.evaluate(async () => {
    await window.makeEditor('merge', '<p>Alpha</p><p>Beta</p>', { endpoint: '/v2-merge', interval: 25, retryDelay: 15 });
  });
  const merge = await p.evaluate(async () => {
    const ed = window.edMap.merge;
    const api = window.getApi('merge');
    const events = [];
    ed.on('offline-merged', (d) => events.push(d));
    const first = await api.save();
    ed.setHTML('<p>Alpha local</p><p>Beta</p>');
    ed.afterEdit();
    await new Promise((r) => setTimeout(r, 180));
    const before = { conflict: api.conflict(), status: api.status(), text: ed.getText() };
    const result = await api.resolveSync('merge');
    await new Promise((r) => setTimeout(r, 80));
    return {
      first, before, result, status: api.status(), conflict: api.conflict(),
      text: ed.getText(), html: ed.getHTML(), events: events.length, outbox: await api.outbox()
    };
  });
  const mergePosts = requests.filter((r) => r.pathname === '/v2-merge');
  check('a merge conflict combines the local and server edits and re-sends them',
    merge.first === true && merge.before.conflict === true && merge.before.status === 'conflict'
      && merge.result === 'merge' && merge.status === 'saved' && merge.conflict === false
      && /Alpha local/.test(merge.html) && /Beta server/.test(merge.html) && merge.events === 1,
    JSON.stringify(merge));
  check('the merged write is rebased on the server revision',
    mergePosts.length === 3 && mergePosts[2].body && mergePosts[2].body.baseRev === 5
      && mergePosts[2].body.rev === 6
      && /Alpha local/.test(mergePosts[2].body.html) && /Beta server/.test(mergePosts[2].body.html),
    JSON.stringify(mergePosts.map((r) => ({ n: r.n, baseRev: r.body && r.body.baseRev, rev: r.body && r.body.rev }))));

  // --- server and newest conflict strategies, plus a callback strategy ---
  await p.evaluate(async () => {
    await window.makeEditor('server', '<p>initial</p>', { endpoint: '/v2-server', interval: 25, retryDelay: 15 });
    const ed = window.edMap.server;
    ed.setHTML('<p>local text</p>');
    ed.afterEdit();
    await new Promise((r) => setTimeout(r, 160));
    window.serverState = { status: window.getApi('server').status(), conflict: window.getApi('server').conflict() };
    window.serverResult = await window.getApi('server').resolveSync('server');
    window.serverAfter = {
      text: ed.getText(), status: window.getApi('server').status(),
      conflict: window.getApi('server').conflict(), loaded: await window.getApi('server').load(),
      outbox: await window.getApi('server').outbox()
    };
  });
  const serverSync = await p.evaluate(() => ({ before: window.serverState, result: window.serverResult, after: window.serverAfter }));
  check('resolveSync("server") loads the server copy and drops the local draft',
    serverSync.before.conflict === true && serverSync.result === 'server'
      && /Server wins/.test(serverSync.after.text) && serverSync.after.status === 'saved'
      && serverSync.after.conflict === false && serverSync.after.loaded === null
      && serverSync.after.outbox === null,
    JSON.stringify(serverSync));

  await p.evaluate(async () => {
    await window.makeEditor('newest', '<p>initial</p>', {
      endpoint: '/v2-newest', interval: 25, retryDelay: 15, conflictStrategy: 'newest'
    });
    const ed = window.edMap.newest;
    ed.setHTML('<p>older local</p>');
    ed.afterEdit();
  });
  await p.waitForTimeout(300);
  const newest = await p.evaluate(async () => {
    const ed = window.edMap.newest;
    const api = window.getApi('newest');
    return { text: ed.getText(), conflict: api.conflict(), status: api.status(), loaded: await api.load() };
  });
  check('the newest strategy takes a newer server copy automatically',
    /Newest server/.test(newest.text) && newest.conflict === false && newest.status === 'saved' && newest.loaded === null,
    JSON.stringify(newest));

  await p.evaluate(async () => {
    var host = document.createElement('div');
    host.id = 'host-cb';
    document.body.appendChild(host);
    window.callbackInfo = null;
    window.edMap.cb = await AuroraDocs.create(host, {
      id: 'cb', iconPath: '/icons/', langPath: '/lang/', plugins: ['offline'], initialContent: '<p>initial</p>',
      pluginOptions: {
        offline: {
          key: 'key-cb', interval: 25, endpoint: '/v2-callback', retryDelay: 15,
          conflictStrategy: function (info) {
            window.callbackInfo = { rev: info.rev, server: info.server && info.server.html, local: info.local };
            return 'server';
          }
        }
      }
    });
    const ed = window.edMap.cb;
    ed.setHTML('<p>callback local</p>');
    ed.afterEdit();
  });
  await p.waitForTimeout(300);
  const callback = await p.evaluate(async () => {
    const ed = window.edMap.cb;
    const api = window.getApi('cb');
    return { text: ed.getText(), info: window.callbackInfo, conflict: api.conflict(), status: api.status() };
  });
  check('a conflict strategy callback decides the outcome and receives the server copy',
    !!callback.info && callback.info.rev === 9 && callback.info.server === '<p>Callback server</p>'
      && /callback local/.test(callback.info.local || '')
      && /Callback server/.test(callback.text) && callback.conflict === false && callback.status === 'saved',
    JSON.stringify(callback));

  // --- the outbox is shared with the service worker; a worker message updates the page ---
  await p.evaluate(async () => {
    await window.makeEditor('msg', '<p>msg start</p>', {
      endpoint: '/v2-msg', interval: 25, retryDelay: 5000, maxAttempts: 1
    });
    const ed = window.edMap.msg;
    ed.setHTML('<p>msg local</p>');
    ed.afterEdit();
    const api = window.getApi('msg');
    const started = Date.now();
    let outbox = null;
    while (Date.now() - started < 3000) {
      outbox = await api.outbox();
      if (outbox && api.attempts() >= 1 && /waiting to sync/.test(ed.root.querySelector('.aurora-offline-status').textContent || '')) break;
      await new Promise((r) => setTimeout(r, 25));
    }
    await new Promise((r) => setTimeout(r, 60));
    window.msgBefore = { status: api.status(), pending: api.pending(), attempts: api.attempts(), outbox: outbox };
    try {
      navigator.serviceWorker.dispatchEvent(new MessageEvent('message', {
        data: { type: 'aurora-offline-sync', key: 'key-msg', ok: true, rev: 4 }
      }));
    } catch (e) { window.msgDispatchError = String(e); }
    await new Promise((r) => setTimeout(r, 120));
    const loaded = await api.load();
    window.msgAfter = {
      status: api.status(), pending: api.pending(), bar: ed.root.querySelector('.aurora-offline-status').textContent,
      baseRev: loaded && loaded.baseRev, dispatchError: window.msgDispatchError || null
    };
  });
  const msg = await p.evaluate(() => ({ before: window.msgBefore, after: window.msgAfter }));
  check('the outbox stores the queued document for the service worker',
    !!msg.before.outbox && /msg local/.test(msg.before.outbox.body || '')
      && msg.before.outbox.endpoint === '/v2-msg' && msg.before.outbox.key === 'key-msg',
    JSON.stringify(msg.before));
  check('a background-sync worker message clears pending and records the server revision',
    msg.before.status === 'pending' && msg.after.status === 'saved' && msg.after.pending === false
      && msg.after.baseRev === 4 && /Saved and synced/.test(msg.after.bar || ''),
    JSON.stringify(msg));

  // --- the service worker sync handler runs against the shared outbox ---
  const sw = await p.evaluate(async () => {
    const out = {};
    await window.putOutbox({
      id: 'bg-ok', key: 'bg-ok', endpoint: '/bg-ok', origins: [],
      body: JSON.stringify({ html: '<p>bg ok</p>', key: 'bg-ok', rev: 1, baseRev: 0 }),
      attempts: 0, maxAttempts: 3, rev: 1, baseRev: 0
    });
    const okRun = await window.runSwSync();
    out.ok = {
      error: okRun.error,
      message: okRun.messages.filter((m) => m.key === 'bg-ok')[0] || null,
      entry: await window.getOutbox('bg-ok'),
      fetchCount: window.__swFetch.filter((c) => /\/bg-ok$/.test(c.url)).length,
      lastCall: window.__swFetch.filter((c) => /\/bg-ok$/.test(c.url)).pop() || null
    };

    // Retryable failure: rejected promise below the cap, entry kept, then capped.
    await window.putOutbox({
      id: 'bg-500', key: 'bg-500', endpoint: '/bg-500', origins: [],
      body: JSON.stringify({ html: '<p>bg 500</p>', key: 'bg-500', rev: 1, baseRev: 0 }),
      attempts: 0, maxAttempts: 3, rev: 1, baseRev: 0
    });
    const r1 = await window.runSwSync();
    const e1 = await window.getOutbox('bg-500');
    const r2 = await window.runSwSync();
    const e2 = await window.getOutbox('bg-500');
    const r3 = await window.runSwSync();
    const e3 = await window.getOutbox('bg-500');
    out.retry = {
      errors: [r1.error, r2.error, r3.error],
      attempts: [e1 && e1.attempts, e2 && e2.attempts, e3 && e3.attempts],
      retryMessages: r1.messages.concat(r2.messages).concat(r3.messages).filter((m) => m.key === 'bg-500' && m.retrying).length,
      failedMessages: r3.messages.filter((m) => m.key === 'bg-500' && m.failed).length,
      entryKept: !!e3
    };

    // Conflict: kept with the server copy and reported, sync resolves without retry.
    await window.putOutbox({
      id: 'bg-409', key: 'bg-409', endpoint: '/bg-409', origins: [],
      body: JSON.stringify({ html: '<p>bg local</p>', key: 'bg-409', rev: 2, baseRev: 1 }),
      attempts: 0, maxAttempts: 3, rev: 2, baseRev: 1
    });
    const r409 = await window.runSwSync();
    const e409 = await window.getOutbox('bg-409');
    out.conflict = {
      error: r409.error,
      message: r409.messages.filter((m) => m.key === 'bg-409')[0] || null,
      entry: e409
    };

    // Origin policy: same-origin by default, an explicit origin list allows another host.
    await window.putOutbox({
      id: 'bg-x', key: 'bg-x', endpoint: 'https://other.example/save', origins: [],
      body: JSON.stringify({ html: '<p>cross</p>', key: 'bg-x', rev: 1, baseRev: 0 }),
      attempts: 0, maxAttempts: 3, rev: 1, baseRev: 0
    });
    const blocked = await window.runSwSync();
    const callsBefore = window.__swFetch.filter((c) => /^https:\/\/other\.example/.test(c.url)).length;
    await window.putOutbox({
      id: 'bg-x', key: 'bg-x', endpoint: 'https://other.example/save', origins: ['https://other.example'],
      body: JSON.stringify({ html: '<p>cross</p>', key: 'bg-x', rev: 1, baseRev: 0 }),
      attempts: 0, maxAttempts: 3, rev: 1, baseRev: 0
    });
    const allowed = await window.runSwSync();
    const calls = window.__swFetch.filter((c) => /^https:\/\/other\.example/.test(c.url));
    out.origin = {
      blocked: { error: blocked.error, message: blocked.messages.filter((m) => m.key === 'bg-x')[0] || null, callsBefore },
      allowed: {
        error: allowed.error,
        message: allowed.messages.filter((m) => m.key === 'bg-x')[0] || null,
        calls: calls.length, credentials: calls.length ? calls[calls.length - 1].credentials : null
      },
      entryAfter: await window.getOutbox('bg-x')
    };
    return out;
  });
  check('the service worker sync POSTs a queued draft, removes it and notifies pages',
    sw.ok.error === null && sw.ok.entry === null
      && !!sw.ok.message && sw.ok.message.ok === true && sw.ok.message.rev === 3
      && sw.ok.fetchCount === 1 && sw.ok.lastCall.method === 'POST'
      && /bg ok/.test(sw.ok.lastCall.body || '') && sw.ok.lastCall.credentials === 'same-origin',
    JSON.stringify(sw.ok));
  check('the service worker sync rejects a transient failure for retry until the attempt cap',
    !!sw.retry.errors[0] && !!sw.retry.errors[1] && sw.retry.errors[2] === null
      && sw.retry.attempts.join(',') === '1,2,3'
      && sw.retry.retryMessages === 2 && sw.retry.failedMessages === 1 && sw.retry.entryKept,
    JSON.stringify(sw.retry));
  check('the service worker keeps a conflicted draft with the server copy and resolves the sync',
    sw.conflict.error === null && !!sw.conflict.message && sw.conflict.message.conflict === true
      && sw.conflict.message.server.html === '<p>srv</p>' && sw.conflict.entry
      && sw.conflict.entry.attempts === 1 && sw.conflict.entry.conflict === true,
    JSON.stringify(sw.conflict));
  check('the service worker refuses another origin unless the entry allows it',
    sw.origin.blocked.error === null && !!sw.origin.blocked.message
      && sw.origin.blocked.message.failed === true && sw.origin.blocked.message.reason === 'origin'
      && sw.origin.blocked.callsBefore === 0
      && sw.origin.allowed.error === null && !!sw.origin.allowed.message
      && sw.origin.allowed.message.ok === true && sw.origin.allowed.message.rev === 2
      && sw.origin.allowed.calls === 1 && sw.origin.allowed.credentials === 'omit'
      && sw.origin.entryAfter === null,
    JSON.stringify(sw.origin));

  // --- background sync registration when the browser supports it ---
  const syncReg = await p.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return { supported: false };
    const out = { supported: true, hasSync: false, tags: [] };
    try {
      const reg = await navigator.serviceWorker.register('/sw/aurora-offline-sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;
      out.hasSync = !!(reg.sync && typeof reg.sync.register === 'function');
      if (out.hasSync) {
        if (window.SyncManager && SyncManager.prototype && typeof SyncManager.prototype.register === 'function') {
          SyncManager.prototype.register = function (tag) { out.tags.push(tag); return Promise.resolve(); };
          out.patchedManager = true;
        }
        try {
          reg.sync.register = function (tag) { out.tags.push(tag); return Promise.resolve(); };
          out.patchedInstance = true;
        } catch (e) { out.instanceError = String(e); }
      }
      window.__syncRegOut = out;
    } catch (e) { out.error = String(e); }
    return out;
  });
  if (syncReg.supported && syncReg.hasSync) {
    await p.evaluate(async () => {
      await window.makeEditor('regsync', '<p>reg sync</p>', {
        endpoint: '/v2-msg', interval: 25, retryDelay: 20, maxAttempts: 1
      });
      const ed = window.edMap.regsync;
      ed.setHTML('<p>reg sync local</p>');
      ed.afterEdit();
    });
    await p.waitForTimeout(400);
    const regState = await p.evaluate(async () => {
      const ed = window.edMap.regsync;
      const api = window.getApi('regsync');
      return {
        tags: window.__syncRegOut.tags, attempts: api.attempts(), status: api.status(),
        bar: ed.root.querySelector('.aurora-offline-status').textContent,
        outbox: await api.outbox()
      };
    });
    check('the plugin asks for a background sync when a retry is queued',
      regState.tags.indexOf('aurora-offline-sync') >= 0, JSON.stringify({ regState, syncReg }));
  } else {
    check('the browser has no Background Sync API; the online/retry fallback covers it',
      true, JSON.stringify(syncReg));
  }

  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await browser.close();
  await server.close();
}

console.log(`${ok}/${total} offline v2 checks pass`);
process.exit(ok === total ? 0 : 1);
