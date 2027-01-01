/* AuroraDocs offline app shell.
 *
 * Register it with plugins/offline/aurora-offline.js:
 *
 *   AuroraDocs.create('#editor', { plugins: ['offline'],
 *     pluginOptions: { offline: { serviceWorker: { url: '/sw/aurora-offline-sw.js', scope: '/' } } } });
 *
 * The worker keeps an app-shell cache of same-origin static assets and cacheable HTML navigations,
 * so a second visit works with no network at all, and serves a navigation from the cache when the
 * network fails. It does not cache API or other dynamic GETs, requests with an Authorization header
 * or cache: 'no-store', or responses marked Cache-Control: no-store/private, Set-Cookie,
 * WWW-Authenticate, or Vary: * / Cookie / Authorization. It never caches POSTs and never touches
 * another origin for caching. Bump VERSION to drop old caches.
 *
 * It also finishes the offline plugin's save queue in the background. The plugin writes one
 * outbox entry per edited document into the shared IndexedDB store, and asks the browser for a
 * one-off background sync named 'aurora-offline-sync'. When the browser fires that sync, this
 * worker POSTs each queued document, removes the entry on success, keeps it on a conflict or a
 * failure, and tells open pages what happened through postMessage. A failure below the entry's
 * retry cap rejects the sync promise, so the browser retries it later. The worker only POSTs to
 * the page's own origin unless the entry names another origin in its `origins` allow list.
 */
'use strict';

var VERSION = 'auroradocs-offline-v5';
// The sprite is the whole icon set in one file, so precaching it makes the toolbar work on the
// first offline visit instead of only after every icon happened to be fetched once.
var SHELL = ['./', './icons/sprite.svg'];
var DB_NAME = 'auroradocs-offline';
var DB_VERSION = 3;
var STORE_DOCS = 'docs';
var STORE_OUTBOX = 'outbox';
var SYNC_TAG = 'aurora-offline-sync';
var MAX_BODY_BYTES = 2 * 1024 * 1024;

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(VERSION).then(function (cache) {
      // Warm the shell entries that exist; a missing one (an older copy without the sprite) must
      // not fail the install.
      return Promise.all(SHELL.map(function (url) { return cache.add(url).catch(function () {}); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// Plugin content (a template or snippet list and the files it names) can gain entries while a
// visitor is away, and the list was served cache-first: someone who visited before the new
// templates were added kept seeing only the old ones. Content is network-first, with the cache as
// the offline fallback, so an added template shows up on the next open.
function isPluginContent(url) {
  return /\/plugins\/[^/]+\/content\//.test(url.pathname);
}

// Only static assets belong in the app-shell cache. API responses, authenticated requests and
// dynamic pages must stay network-only so one user's data cannot be served to the next visitor.
function isStaticAsset(url) {
  return /\.(?:js|mjs|css|map|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|eot)$/i.test(url.pathname)
    || /^\/lang\/[^/]+\.json$/i.test(url.pathname);
}

function requestUsesCache(request) {
  if (request.cache === 'no-store') return false;
  var headers = request.headers;
  return !(headers && typeof headers.has === 'function' && headers.has('authorization'));
}

function responseIsCacheable(response) {
  if (!response || !response.ok || response.type !== 'basic') return false;
  var headers = response.headers;
  var cacheControl = headers.get('cache-control') || '';
  if (/no-store|private/i.test(cacheControl)) return false;
  if (headers.has('set-cookie') || headers.has('www-authenticate')) return false;
  var vary = (headers.get('vary') || '').toLowerCase();
  if (vary && vary.split(',').some(function (name) {
    name = name.trim();
    return name === '*' || name === 'cookie' || name === 'authorization';
  })) return false;
  return true;
}

function storeResponse(request, response) {
  if (!responseIsCacheable(response)) return;
  var copy = response.clone();
  caches.open(VERSION).then(function (cache) { cache.put(request, copy); });
}

function offlineMiss() {
  return new Response('', { status: 504, statusText: 'Offline and not cached' });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  if (!requestUsesCache(request)) {
    event.respondWith(fetch(request));
    return;
  }

  if (isPluginContent(url)) {
    event.respondWith(
      fetch(request).then(function (response) {
        storeResponse(request, response);
        return response;
      }).catch(function () {
        return caches.open(VERSION).then(function (cache) { return cache.match(request); }).then(function (hit) {
          return hit || offlineMiss();
        });
      })
    );
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(VERSION).then(function (cache) {
        return cache.match(request).then(function (hit) {
          if (hit) return hit;
          return fetch(request).then(function (response) {
            storeResponse(request, response);
            return response;
          });
        });
      }).catch(function () { return offlineMiss(); })
    );
    return;
  }

  // Navigations and other dynamic GETs are network-first and never served from a stale cache.
  // Only same-origin HTML navigations that are safe to store are cached for offline opening.
  event.respondWith(
    fetch(request).then(function (response) {
      if (request.mode === 'navigate' && /^\s*text\/html/i.test(response.headers.get('content-type') || '')) {
        storeResponse(request, response);
      }
      return response;
    }).catch(function () {
      return caches.open(VERSION).then(function (cache) {
        return cache.match(request).then(function (hit) {
          if (hit) return hit;
          if (request.mode === 'navigate') return cache.match(SHELL[0]).then(function (shell) { return shell || cache.match('./index.html'); });
          return undefined;
        });
      }).then(function (cached) { return cached || offlineMiss(); });
    })
  );
});

/* ---------- offline save queue (background sync) ---------- */

function openDb() {
  return new Promise(function (resolve, reject) {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB is unavailable'));
    var req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = function () {
      var db = req.result;
      if (!db.objectStoreNames.contains(STORE_DOCS)) db.createObjectStore(STORE_DOCS);
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) db.createObjectStore(STORE_OUTBOX, { keyPath: 'id' });
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error || new Error('Could not open the offline database')); };
  });
}

function getAllOutbox(db) {
  return new Promise(function (resolve) {
    var entries = [];
    var tx;
    try { tx = db.transaction(STORE_OUTBOX, 'readonly'); } catch (err) { return resolve(entries); }
    var req = tx.objectStore(STORE_OUTBOX).getAll();
    req.onsuccess = function () { resolve(Array.isArray(req.result) ? req.result : entries); };
    req.onerror = function () { resolve(entries); };
    tx.onabort = function () { resolve(entries); };
  });
}

function putOutbox(db, entry) {
  return new Promise(function (resolve) {
    var tx;
    try { tx = db.transaction(STORE_OUTBOX, 'readwrite'); } catch (err) { return resolve(false); }
    tx.oncomplete = function () { resolve(true); };
    tx.onerror = function () { resolve(false); };
    tx.onabort = function () { resolve(false); };
    try { tx.objectStore(STORE_OUTBOX).put(entry); } catch (err) { resolve(false); }
  });
}

function deleteOutbox(db, key) {
  return new Promise(function (resolve) {
    var tx;
    try { tx = db.transaction(STORE_OUTBOX, 'readwrite'); } catch (err) { return resolve(); }
    tx.oncomplete = function () { resolve(); };
    tx.onerror = function () { resolve(); };
    tx.onabort = function () { resolve(); };
    try { tx.objectStore(STORE_OUTBOX).delete(key); } catch (err) { resolve(); }
  });
}

function notify(message) {
  if (!self.clients || typeof self.clients.matchAll !== 'function') return Promise.resolve();
  return Promise.resolve(self.clients.matchAll({ includeUncontrolled: true, type: 'window' })).then(function (clients) {
    (clients || []).forEach(function (client) {
      try { client.postMessage(message); } catch (err) { /* the page is gone */ }
    });
  }).catch(function () {});
}

function baseHref() {
  return self.location.href || (self.location.origin + '/');
}

/** The parsed endpoint URL when the worker may POST to it, or null. */
function endpointAllowed(entry) {
  var url;
  try { url = new URL(String(entry && entry.endpoint || ''), baseHref()); } catch (err) { return null; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  var allowed = url.origin === self.location.origin;
  if (!allowed && entry && Array.isArray(entry.origins) && entry.origins.indexOf(url.origin) >= 0) allowed = true;
  return allowed ? url : null;
}

function attemptsOf(entry) {
  return typeof entry.attempts === 'number' && isFinite(entry.attempts) ? entry.attempts : 0;
}

function maxAttemptsOf(entry) {
  var value = Number(entry.maxAttempts);
  return isFinite(value) && value >= 0 ? value : 5;
}

function handleResponse(db, entry, response) {
  if (response.status === 409) {
    return response.json().catch(function () { return {}; }).then(function (data) {
      var server = data && typeof data === 'object' ? data : {};
      var next = Object.assign({}, entry, {
        attempts: attemptsOf(entry) + 1, conflict: true, server: server,
        lastStatus: 409, lastAt: Date.now()
      });
      return putOutbox(db, next).then(function () {
        return notify({
          type: 'aurora-offline-sync', key: entry.key, conflict: true, status: 409,
          server: server, rev: server.rev, attempts: next.attempts
        });
      }).then(function () { return 'done'; });
    });
  }
  if (response.ok) {
    return response.json().catch(function () { return {}; }).then(function (data) {
      var rev = data && typeof data.rev === 'number' ? data.rev : entry.rev;
      return deleteOutbox(db, entry.key).then(function () {
        return notify({
          type: 'aurora-offline-sync', key: entry.key, ok: true, status: response.status,
          rev: rev, attempts: 0
        });
      }).then(function () { return 'done'; });
    });
  }
  var status = response.status;
  var retryable = status === 408 || status === 425 || status === 429 || status >= 500;
  var nextAttempts = attemptsOf(entry) + 1;
  var shouldRetry = retryable && nextAttempts < maxAttemptsOf(entry);
  var next = Object.assign({}, entry, { attempts: nextAttempts, lastStatus: status, lastAt: Date.now() });
  return putOutbox(db, next).then(function () {
    if (shouldRetry) {
      return notify({
        type: 'aurora-offline-sync', key: entry.key, pending: true, retrying: true,
        status: status, attempts: nextAttempts
      }).then(function () { return 'retry'; });
    }
    return notify({
      type: 'aurora-offline-sync', key: entry.key, failed: true,
      status: status, attempts: nextAttempts
    }).then(function () { return 'done'; });
  });
}

function handleFailure(db, entry, status) {
  var nextAttempts = attemptsOf(entry) + 1;
  var capped = nextAttempts >= maxAttemptsOf(entry);
  var next = Object.assign({}, entry, { attempts: nextAttempts, lastStatus: status, lastAt: Date.now() });
  return putOutbox(db, next).then(function () {
    if (!capped) {
      return notify({
        type: 'aurora-offline-sync', key: entry.key, pending: true, retrying: true,
        status: status, attempts: nextAttempts
      }).then(function () { return 'retry'; });
    }
    return notify({
      type: 'aurora-offline-sync', key: entry.key, failed: true,
      status: status, attempts: nextAttempts
    }).then(function () { return 'done'; });
  });
}

/** One outbox entry: resolves 'done' (handled, conflict or capped) or 'retry' (network/5xx). */
function syncEntry(db, entry) {
  var url = endpointAllowed(entry);
  if (!url) {
    return notify({
      type: 'aurora-offline-sync', key: entry.key, failed: true, status: 0, reason: 'origin'
    }).then(function () { return 'done'; });
  }
  if (typeof entry.body !== 'string' || entry.body.length > MAX_BODY_BYTES) {
    return notify({
      type: 'aurora-offline-sync', key: entry.key, failed: true, status: 413, reason: 'size'
    }).then(function () { return 'done'; });
  }
  var init = {
    method: 'POST',
    credentials: url.origin === self.location.origin ? 'same-origin' : 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: entry.body
  };
  return Promise.resolve().then(function () { return fetch(url.href, init); }).then(function (response) {
    return handleResponse(db, entry, response);
  }).catch(function () {
    return handleFailure(db, entry, 0);
  });
}

function syncAll() {
  return openDb().then(function (db) {
    return getAllOutbox(db).then(function (entries) {
      var retry = false;
      var chain = Promise.resolve();
      entries.forEach(function (entry) {
        chain = chain.then(function () {
          return syncEntry(db, entry).then(function (outcome) {
            if (outcome === 'retry') retry = true;
          });
        });
      });
      return chain.then(function () {
        try { db.close(); } catch (err) { /* already closed */ }
        if (retry) throw new Error(SYNC_TAG + ': queued drafts are waiting for a retry');
        return true;
      });
    });
  });
}

self.addEventListener('sync', function (event) {
  if (!event || event.tag !== SYNC_TAG) return;
  event.waitUntil(syncAll());
});
