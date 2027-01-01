/* Plugin: durable local drafts, a quota-aware offline save queue, background sync and an optional service worker.
 *
 * IndexedDB holds a copy that is larger and more durable than localStorage. With an endpoint,
 * every edit is also queued in an outbox and POSTed; transient failures retry with backoff and
 * stay pending when the page closes, so a service worker can finish the sync in the background.
 * The editor remains usable with no server at all.
 *
 * Options:
 *   key              IndexedDB key (default: per editor)
 *   endpoint         POST target for the draft; a 409 is treated as a conflict, not a failure
 *   interval         ms of quiet before a draft is written
 *   passphrase       when set, drafts are encrypted with AES-GCM before they are stored; such a
 *                    draft is not written to the shared outbox, because the service worker has
 *                    no passphrase to continue its sync
 *   serviceWorker    { url, scope } — register a worker that caches the app shell
 *   quotaShare       share of the storage quota drafts may use before old drafts are evicted (default 0.8)
 *   conflictStrategy 'keep-local' (default) | 'newest' | 'merge' | 'server' |
 *                    function(info) returning one of those (or a Promise of one)
 *   maxAttempts      retry cap for transient sync failures (default 5)
 *   retryDelay       base delay in ms for the retry backoff (default 1500)
 *   syncOrigins      extra origins the service worker may POST to (default: same origin only)
 *   persist          request persistent storage when available (default true, never blocks)
 *
 * Conflict strategies:
 *   keep-local  keep the local copy and the conflict flag until resolveSync() is called (default)
 *   local       re-send the local copy on top of the server revision
 *   server      load the server copy into the editor and drop the local draft
 *   merge       combine base, local and server changes when possible; otherwise rebase the local
 *               copy on the server revision. The base is the last synced HTML, kept in plaintext
 *               only when no passphrase is set; with a passphrase merge rebases instead.
 *   newest      use the server copy when its timestamp is newer than the local draft, otherwise
 *               re-send the local copy
 *
 * API: editor.getPlugin('offline') =>
 *   { status(), pending(), save(), load(), clear(), sync(), conflict(), conflictInfo(),
 *     attempts(), resolveSync(), storageInfo(), registerWorker(), encrypted(), locked() }
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      offlineSaved: 'Saved on this device', offlinePending: 'Saved on this device · waiting to sync',
      offlineSynced: 'Saved and synced', offlineFound: 'An offline copy of this document was found.',
      offlineRestore: 'Restore', offlineDiscard: 'Discard', offlineRestored: 'Offline copy restored',
      offlineEncrypted: 'Saved encrypted on this device', offlineLocked: 'The offline copy cannot be read with this passphrase',
      offlineConflict: 'This document changed on the server; your copy was kept',
      offlineEvicted: 'Old offline copies were removed to free storage',
      offlineQuota: 'Offline storage is full; this draft stays in this editor',
      offlineRetryFailed: 'Could not sync the offline copy; it stays on this device',
      offlineMerged: 'Local changes were sent on top of the server copy',
      offlineServerApplied: 'Loaded the server copy'
    },
    de: {
      offlineSaved: 'Auf diesem Gerät gespeichert', offlinePending: 'Auf diesem Gerät gespeichert · Synchronisierung ausstehend',
      offlineSynced: 'Gespeichert und synchronisiert', offlineFound: 'Eine Offline-Kopie dieses Dokuments wurde gefunden.',
      offlineRestore: 'Wiederherstellen', offlineDiscard: 'Verwerfen', offlineRestored: 'Offline-Kopie wiederhergestellt',
      offlineEncrypted: 'Verschlüsselt auf diesem Gerät gespeichert', offlineLocked: 'Die Offline-Kopie lässt sich mit dieser Passphrase nicht lesen',
      offlineConflict: 'Das Dokument wurde auf dem Server geändert; Ihre Kopie wurde behalten',
      offlineEvicted: 'Alte Offline-Kopien wurden entfernt, um Speicher freizugeben',
      offlineQuota: 'Der Offline-Speicher ist voll; dieser Entwurf bleibt in diesem Editor',
      offlineRetryFailed: 'Die Offline-Kopie konnte nicht abgeglichen werden; sie bleibt auf diesem Gerät',
      offlineMerged: 'Lokale Änderungen wurden auf die Server-Kopie gesetzt',
      offlineServerApplied: 'Server-Kopie geladen'
    }
  };

  var DB_NAME = 'auroradocs-offline';
  var DB_VERSION = 3;
  var STORE_DOCS = 'docs';
  var STORE_OUTBOX = 'outbox';
  var SYNC_TAG = 'aurora-offline-sync';
  var MAX_HTML_LENGTH = 4 * 1024 * 1024;

  var enc = typeof TextEncoder === 'function' ? new TextEncoder() : null;

  function toBase64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function fromBase64(text) {
    var raw = atob(text), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function randomBytes(n) { return crypto.getRandomValues(new Uint8Array(n)); }

  /** PBKDF2 → AES-GCM. The salt travels with the record; the passphrase never does. */
  function deriveKey(passphrase, salt) {
    var subtle = window.crypto && window.crypto.subtle;
    if (!subtle) return Promise.reject(new Error('WebCrypto is unavailable'));
    return subtle.importKey('raw', enc.encode(String(passphrase)), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 120000, hash: 'SHA-256' }, base,
          { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      });
  }

  function isQuotaError(name) {
    return /^(QuotaExceededError|NS_ERROR_DOM_QUOTA_REACHED|TransientError)$/i.test(String(name || ''));
  }

  function approxBytes(data) {
    if (!data || typeof data !== 'object') return 0;
    if (typeof data.enc === 'string') return data.enc.length + 64;
    if (typeof data.html === 'string') return data.html.length * 2;
    return 0;
  }

  /** One splice that turns a into b, used by the 3-way merge. */
  function diffText(a, b) {
    var start = 0, endA = a.length, endB = b.length;
    while (start < endA && start < endB && a.charAt(start) === b.charAt(start)) start++;
    while (endA > start && endB > start && a.charAt(endA - 1) === b.charAt(endB - 1)) { endA--; endB--; }
    return { start: start, remove: endA - start, insert: b.slice(start, endB) };
  }

  function changesOverlap(a, b) {
    if (a.remove === 0 && b.remove === 0) return a.start === b.start;
    if (a.remove === 0) return a.start > b.start && a.start < b.start + b.remove;
    if (b.remove === 0) return b.start > a.start && b.start < a.start + a.remove;
    return a.start < b.start + b.remove && b.start < a.start + a.remove;
  }

  /**
   * Simple 3-way text merge: local and server edits against the same base are applied together
   * when their ranges do not overlap. When they overlap (or the base is missing) the local copy
   * wins. The result is HTML text; the editor and the server sanitise it as usual.
   */
  function mergeHtml(base, local, server) {
    if (typeof base !== 'string' || !base) return local;
    if (local === base) return server || local;
    if (!server || server === base || server === local) return local;
    var lc = diffText(base, local);
    var sc = diffText(base, server);
    if (changesOverlap(lc, sc)) return local;
    var changes = [lc, sc].sort(function (a, b) {
      if (b.start !== a.start) return b.start - a.start;
      return b.remove - a.remove;
    });
    var out = base;
    changes.forEach(function (c) {
      out = out.slice(0, c.start) + c.insert + out.slice(c.start + c.remove);
    });
    return out;
  }

  function timestampOf(value) {
    if (!value || typeof value !== 'object') return 0;
    var raw = value.at !== undefined ? value.at : (value.saved !== undefined ? value.saved : value.updatedAt);
    if (typeof raw === 'number' && isFinite(raw)) return raw;
    if (typeof raw === 'string' && raw) {
      var parsed = Date.parse(raw);
      if (isFinite(parsed)) return parsed;
    }
    return 0;
  }

  function normalizeOrigins(list) {
    var out = [];
    if (!Array.isArray(list)) return out;
    list.forEach(function (value) {
      try {
        var u = new URL(String(value));
        if ((u.protocol === 'http:' || u.protocol === 'https:') && out.indexOf(u.origin) < 0) out.push(u.origin);
      } catch (err) { /* ignore a bad origin */ }
    });
    return out;
  }

  AuroraDocs.registerPlugin({
    name: 'offline',
    displayName: 'Offline drafts',
    strings: strings,
    init: function (ed, options) {
      var opts = Object.assign({
        key: null, endpoint: null, interval: 600, passphrase: null, serviceWorker: null,
        quotaShare: 0.8, conflictStrategy: 'keep-local', maxAttempts: 5, retryDelay: 1500,
        syncOrigins: [], persist: true
      }, options || {});
      var quotaShare = Number(opts.quotaShare);
      if (!isFinite(quotaShare) || quotaShare <= 0) quotaShare = 0.8;
      if (quotaShare > 0.99) quotaShare = 0.99;
      if (quotaShare < 0.05) quotaShare = 0.05;
      var maxAttempts = Number(opts.maxAttempts);
      if (!isFinite(maxAttempts) || maxAttempts < 0) maxAttempts = 5;
      var retryBase = Number(opts.retryDelay);
      if (!isFinite(retryBase) || retryBase < 1) retryBase = 1500;
      var syncOrigins = normalizeOrigins(opts.syncOrigins);
      var key = opts.key || 'auroradocs:offline:' + (ed.options.id || 'editor');
      var db = null, timer = null, retryTimer = null, pending = false, record = null;
      var conflictOpen = false, locked = false, attempts = 0, quotaState = 'ok';
      var conflictInfo = null, conflictRetries = 0, persistedState = false;
      var ready = Promise.resolve();
      var applying = false;
      var bar = AuroraDocs.make('div', { class: 'aurora-offline-status', role: 'status', 'aria-live': 'polite', hidden: true });
      ed.root.appendChild(bar);
      function say(text, kind) { bar.hidden = false; bar.textContent = text; bar.className = 'aurora-offline-status ' + (kind || ''); }
      function onlineNow() { return typeof navigator === 'undefined' || navigator.onLine !== false; }
      function storageManager() {
        return (typeof navigator !== 'undefined' && navigator.storage) ? navigator.storage : null;
      }

      function open() {
        return new Promise(function (resolve) {
          if (!window.indexedDB) return resolve(null);
          var req = indexedDB.open(DB_NAME, DB_VERSION);
          req.onupgradeneeded = function () {
            var database = req.result;
            if (!database.objectStoreNames.contains(STORE_DOCS)) database.createObjectStore(STORE_DOCS);
            if (!database.objectStoreNames.contains(STORE_OUTBOX)) database.createObjectStore(STORE_OUTBOX, { keyPath: 'id' });
          };
          req.onsuccess = function () { db = req.result; resolve(db); };
          req.onerror = function () { resolve(null); };
        });
      }

      /** An encrypted record keeps its plaintext only in memory, never in IndexedDB. */
      function persistable(data) {
        if (!data || typeof data !== 'object' || !data.enc) return data;
        var copy = Object.assign({}, data);
        delete copy.html;
        delete copy.baseHtml;
        return copy;
      }

      /** Writes one draft record; reports the error name so quota failures are visible. */
      function putDoc(data) {
        if (!db) return Promise.resolve({ ok: false, name: 'Unavailable' });
        var stored = persistable(data);
        return new Promise(function (resolve) {
          var tx;
          try { tx = db.transaction(STORE_DOCS, 'readwrite'); } catch (err) { return resolve({ ok: false, name: (err && err.name) || 'Error' }); }
          tx.oncomplete = function () { resolve({ ok: true }); };
          tx.onerror = function () { resolve({ ok: false, name: (tx.error && tx.error.name) || 'Error' }); };
          tx.onabort = function () { resolve({ ok: false, name: (tx.error && tx.error.name) || 'AbortError' }); };
          try { tx.objectStore(STORE_DOCS).put(stored, key); } catch (err) { resolve({ ok: false, name: (err && err.name) || 'Error' }); }
        });
      }
      function read() {
        if (!db) return Promise.resolve(null);
        return new Promise(function (resolve) {
          var req;
          try { req = db.transaction(STORE_DOCS, 'readonly').objectStore(STORE_DOCS).get(key); } catch (err) { return resolve(null); }
          req.onsuccess = function () { resolve(req.result || null); };
          req.onerror = function () { resolve(null); };
        });
      }
      function remove() {
        if (!db) return Promise.resolve();
        return new Promise(function (resolve) {
          var tx;
          try { tx = db.transaction(STORE_DOCS, 'readwrite'); } catch (err) { return resolve(); }
          tx.objectStore(STORE_DOCS).delete(key);
          tx.oncomplete = function () { resolve(); }; tx.onerror = function () { resolve(); }; tx.onabort = function () { resolve(); };
        });
      }
      function listDocs() {
        if (!db) return Promise.resolve([]);
        return new Promise(function (resolve) {
          var rows = [];
          var tx;
          try { tx = db.transaction(STORE_DOCS, 'readonly'); } catch (err) { return resolve(rows); }
          var req = tx.objectStore(STORE_DOCS).openCursor();
          req.onsuccess = function () {
            var cursor = req.result;
            if (!cursor) return resolve(rows);
            rows.push({ key: cursor.key, value: cursor.value });
            cursor.continue();
          };
          req.onerror = function () { resolve(rows); };
          tx.onabort = function () { resolve(rows); };
        });
      }
      /** Deletes a draft and its queued outbox entry. */
      function deleteDraft(docKey) {
        if (!db) return Promise.resolve();
        return new Promise(function (resolve) {
          var tx;
          try { tx = db.transaction([STORE_DOCS, STORE_OUTBOX], 'readwrite'); } catch (err) { return resolve(); }
          tx.oncomplete = function () { resolve(); }; tx.onerror = function () { resolve(); }; tx.onabort = function () { resolve(); };
          try {
            tx.objectStore(STORE_DOCS).delete(docKey);
            tx.objectStore(STORE_OUTBOX).delete(docKey);
          } catch (err) { resolve(); }
        });
      }
      function getOutbox() {
        if (!db) return Promise.resolve(null);
        return new Promise(function (resolve) {
          var req;
          try { req = db.transaction(STORE_OUTBOX, 'readonly').objectStore(STORE_OUTBOX).get(key); } catch (err) { return resolve(null); }
          req.onsuccess = function () { resolve(req.result || null); };
          req.onerror = function () { resolve(null); };
        });
      }
      function putOutbox(entry) {
        if (!db) return Promise.resolve(false);
        return new Promise(function (resolve) {
          var tx;
          try { tx = db.transaction(STORE_OUTBOX, 'readwrite'); } catch (err) { return resolve(false); }
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
          tx.onabort = function () { resolve(false); };
          try { tx.objectStore(STORE_OUTBOX).put(entry); } catch (err) { resolve(false); }
        });
      }
      function deleteOutbox() {
        if (!db) return Promise.resolve();
        return new Promise(function (resolve) {
          var tx;
          try { tx = db.transaction(STORE_OUTBOX, 'readwrite'); } catch (err) { return resolve(); }
          tx.objectStore(STORE_OUTBOX).delete(key);
          tx.oncomplete = function () { resolve(); }; tx.onerror = function () { resolve(); }; tx.onabort = function () { resolve(); };
        });
      }

      function estimate() {
        var sm = storageManager();
        if (!sm || typeof sm.estimate !== 'function') return Promise.resolve(null);
        return Promise.resolve().then(function () { return sm.estimate(); }).then(function (est) {
          if (!est) return null;
          var usage = Number(est.usage) || 0;
          var quota = Number(est.quota) || 0;
          return { usage: usage, quota: quota, share: quota > 0 ? usage / quota : 0 };
        }).catch(function () { return null; });
      }

      function requestPersist() {
        var sm = storageManager();
        if (!sm || typeof sm.persist !== 'function') return Promise.resolve(false);
        return Promise.resolve().then(function () { return sm.persist(); }).then(function (granted) {
          persistedState = !!granted;
          return persistedState;
        }).catch(function () { return false; });
      }

      /** Evicts other synced drafts, oldest first, until the write fits the share. Unsynced drafts
       *  and their outbox entries are never removed; if no synced drafts are left the write can
       *  fail with a quota error instead of losing someone else's unsent work. */
      function makeRoom(data) {
        return estimate().then(function (est) {
          if (!est || !est.quota) return [];
          var budget = est.quota * quotaShare;
          var incoming = approxBytes(data);
          if (est.usage + incoming <= budget) return [];
          return listDocs().then(function (rows) {
            var candidates = rows.filter(function (row) {
              return row.key !== key && !(row.value && row.value.pending);
            }).sort(function (a, b) {
              return ((a.value && a.value.at) || 0) - ((b.value && b.value.at) || 0);
            });
            var removed = [];
            var usage = est.usage + incoming;
            function step(index) {
              if (usage <= budget || index >= candidates.length) return Promise.resolve(removed);
              var row = candidates[index];
              return deleteDraft(row.key).then(function () {
                removed.push(row.key);
                usage -= approxBytes(row.value);
                return step(index + 1);
              });
            }
            return step(0);
          });
        });
      }

      function evictAllExceptKey() {
        return listDocs().then(function (rows) {
          var candidates = rows.filter(function (row) {
            return row.key !== key && !(row.value && row.value.pending);
          }).sort(function (a, b) {
            return ((a.value && a.value.at) || 0) - ((b.value && b.value.at) || 0);
          });
          var removed = [];
          var chain = Promise.resolve();
          candidates.forEach(function (row) {
            chain = chain.then(function () {
              return deleteDraft(row.key).then(function () { removed.push(row.key); });
            });
          });
          return chain.then(function () { return removed; });
        });
      }

      /** The record with its html decrypted, or with html left undefined when it is locked. */
      function unlock(data) {
        if (!data) return Promise.resolve(null);
        if (!data.enc) return Promise.resolve(data);
        locked = false;
        if (!opts.passphrase) { locked = true; return Promise.resolve(data); }
        var salt = fromBase64(data.salt), iv = fromBase64(data.iv);
        return deriveKey(opts.passphrase, salt).then(function (k) {
          return window.crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, k, fromBase64(data.enc));
        }).then(function (buf) {
          var out = Object.assign({}, data);
          out.html = new TextDecoder().decode(new Uint8Array(buf));
          locked = false;
          return out;
        }).catch(function () { locked = true; return data; });
      }

      function encrypt(html) {
        if (!opts.passphrase) return Promise.resolve({ v: 2, html: html });
        var salt = randomBytes(16), iv = randomBytes(12);
        return deriveKey(opts.passphrase, salt).then(function (k) {
          return window.crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, enc.encode(html));
        }).then(function (buf) {
          return { v: 2, salt: toBase64(salt), iv: toBase64(iv), enc: toBase64(new Uint8Array(buf)) };
        });
      }

      function queueOutbox() {
        // An encrypted draft keeps its plaintext out of IndexedDB, including the shared outbox.
        if (!opts.endpoint || !record || opts.passphrase) return Promise.resolve(false);
        var payload = {
          html: record.html, at: record.at, id: ed.options.id, key: key,
          rev: record.rev || 0, baseRev: record.baseRev || 0
        };
        return putOutbox({
          id: key, key: key, endpoint: opts.endpoint, body: JSON.stringify(payload),
          origins: syncOrigins.slice(), rev: record.rev || 0, baseRev: record.baseRev || 0,
          attempts: attempts, maxAttempts: maxAttempts, at: record.at || Date.now()
        });
      }

      function registerBackgroundSync() {
        if (!opts.endpoint || opts.passphrase || typeof navigator === 'undefined' || !navigator.serviceWorker) return Promise.resolve(false);
        return navigator.serviceWorker.ready.then(function (reg) {
          if (!reg || !reg.sync || typeof reg.sync.register !== 'function') return false;
          return Promise.resolve(reg.sync.register(SYNC_TAG)).then(function () { return true; }).catch(function () { return false; });
        }).catch(function () { return false; });
      }

      function retryDelayMs(attempt) {
        var delay = Math.min(30000, retryBase * Math.pow(2, Math.max(0, attempt - 1)));
        return Math.round(delay * (0.8 + Math.random() * 0.4));
      }

      function scheduleRetry() {
        clearTimeout(retryTimer);
        retryTimer = null;
        if (!opts.endpoint || !record || conflictOpen) return;
        if (!onlineNow()) { registerBackgroundSync(); return; }
        if (attempts > maxAttempts) return;
        retryTimer = setTimeout(function () {
          retryTimer = null;
          if (!opts.endpoint || !record || !pending || conflictOpen) return;
          if (!onlineNow()) { registerBackgroundSync(); return; }
          sync();
        }, retryDelayMs(attempts));
        registerBackgroundSync();
      }

      function handleSuccess(data) {
        if (!record) return Promise.resolve(false);
        conflictOpen = false;
        conflictInfo = null;
        pending = false;
        attempts = 0;
        conflictRetries = 0;
        quotaState = 'ok';
        if (record) {
          record.pending = false;
          record.attempts = 0;
          if (data && typeof data.rev === 'number' && isFinite(data.rev)) {
            record.baseRev = data.rev;
            record.rev = data.rev + 1;
          } else {
            record.baseRev = typeof record.rev === 'number' ? record.rev : 0;
            record.rev = record.baseRev + 1;
          }
          if (!opts.passphrase && typeof record.html === 'string') record.baseHtml = record.html;
        }
        return deleteOutbox().then(function () {
          return record ? putDoc(record) : null;
        }).then(function () {
          say(ed.t('offlineSynced'), 'ok');
          ed.emit('offline-synced', { key: key, rev: record ? record.baseRev : 0 });
          return true;
        });
      }

      function handleFailure(status) {
        pending = true;
        attempts++;
        if (record) { record.pending = true; record.attempts = attempts; }
        var retryable = status === 0 || status === 408 || status === 425 || status === 429 || status >= 500;
        var canRetry = retryable && attempts <= maxAttempts;
        return queueOutbox().then(function () {
          if (canRetry) {
            say(ed.t('offlinePending'), 'pending');
            ed.emit('offline-sync-retry', { key: key, attempts: attempts, status: status });
            scheduleRetry();
            return false;
          }
          say(ed.t('offlineRetryFailed'), 'error');
          ed.emit('offline-sync-failed', { key: key, attempts: attempts, status: status });
          return record ? putDoc(record).then(function () { return false; }) : false;
        });
      }

      function resolveServer(conflict) {
        var info = conflict || conflictInfo || { server: {} };
        var server = info.server || {};
        var html = typeof server.html === 'string' ? server.html : '';
        conflictOpen = false;
        conflictInfo = null;
        pending = false;
        attempts = 0;
        conflictRetries = 0;
        record = null;
        var tasks = Promise.all([remove(), deleteOutbox()]);
        return tasks.then(function () {
          if (html && html.length <= MAX_HTML_LENGTH) {
            applying = true;
            try { ed.setHTML(html); } finally { applying = false; }
            say(ed.t('offlineServerApplied'), 'ok');
          }
          ed.emit('offline-server-applied', { key: key });
          return 'server';
        });
      }

      function resolveLocal() {
        conflictOpen = false;
        conflictInfo = null;
        attempts = 0;
        if (!record) return Promise.resolve('local');
        pending = true;
        record.pending = true;
        return sync().then(function () { return 'local'; });
      }

      function resolveMerge(conflict) {
        var info = conflict || conflictInfo || { server: {} };
        var server = info.server || {};
        var serverHtml = typeof server.html === 'string' ? server.html : '';
        var localHtml = record && typeof record.html === 'string' ? record.html : ed.getHTML();
        var baseHtml = record && typeof record.baseHtml === 'string' ? record.baseHtml : '';
        var merged = mergeHtml(baseHtml, localHtml, serverHtml);
        var serverRev = typeof info.rev === 'number' ? info.rev : (record && record.baseRev) || 0;
        conflictOpen = false;
        conflictInfo = null;
        attempts = 0;
        if (!record) return Promise.resolve('merge');
        return encrypt(merged).then(function (data) {
          var next = Object.assign({}, record, data, {
            at: Date.now(), pending: true, attempts: 0, rev: serverRev + 1, baseRev: serverRev,
            html: merged
          });
          if (!opts.passphrase) {
            delete next.enc; delete next.salt; delete next.iv;
            next.baseHtml = typeof record.baseHtml === 'string' ? record.baseHtml : '';
          }
          record = next;
          pending = true;
          if (merged !== ed.getHTML()) {
            applying = true;
            try { ed.setHTML(merged); } finally { applying = false; }
          }
          return putDoc(record).then(function () { return queueOutbox(); }).then(function () {
            return sync();
          }).then(function (ok) {
            if (ok) {
              say(ed.t('offlineMerged'), 'ok');
              ed.emit('offline-merged', { key: key });
            }
            return 'merge';
          });
        });
      }

      function applyConflictStrategy(conflict) {
        var option = opts.conflictStrategy;
        if (option === undefined || option === null || option === 'keep-local' || option === 'local') {
          return Promise.resolve('conflict');
        }
        if (typeof option === 'function') {
          return Promise.resolve().then(function () { return option.call(ed, conflict, ed); }).then(function (choice) {
            if (choice === 'server') return resolveServer(conflict);
            if (choice === 'merge') return resolveMerge(conflict);
            if (choice === 'local') return resolveLocal();
            return 'conflict';
          }).catch(function () { return 'conflict'; });
        }
        if (option === 'newest') {
          var server = conflict.server || {};
          var serverAt = timestampOf(server);
          var localAt = record && record.at ? record.at : 0;
          if (typeof server.html === 'string' && serverAt && serverAt > localAt) return resolveServer(conflict);
          return resolveLocal();
        }
        if (option === 'merge') return resolveMerge(conflict);
        if (option === 'server') return resolveServer(conflict);
        return Promise.resolve('conflict');
      }

      function handleConflictResponse(data) {
        if (!data || typeof data !== 'object') data = {};
        conflictOpen = true;
        pending = true;
        attempts = 0;
        var serverRev = typeof data.rev === 'number' && isFinite(data.rev) ? data.rev : ((record && record.baseRev) || 0);
        if (record) {
          record.pending = true;
          record.baseRev = serverRev;
          record.rev = serverRev + 1;
        }
        conflictInfo = { server: data, local: record ? record.html : '', rev: serverRev, baseRev: serverRev, key: key };
        conflictRetries++;
        var detail = { server: data, local: conflictInfo.local, rev: serverRev, baseRev: serverRev, key: key };
        ed.emit('offline-conflict', detail);
        say(ed.t('offlineConflict'), 'conflict');
        return queueOutbox().then(function () {
          return record ? putDoc(record) : null;
        }).then(function () {
          if (conflictRetries > maxAttempts) return 'conflict';
          return applyConflictStrategy(conflictInfo);
        }).then(function (outcome) {
          return outcome !== 'conflict';
        });
      }

      function sync() {
        if (!opts.endpoint || !record) return Promise.resolve(false);
        clearTimeout(retryTimer);
        retryTimer = null;
        return queueOutbox().then(function () {
          var payload = {
            html: record.html, at: record.at, id: ed.options.id, key: key,
            rev: record.rev || 0, baseRev: record.baseRev || 0
          };
          return AuroraDocs.request(opts.endpoint, {
            method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload), ok: false
          });
        }).then(function (r) {
          if (r.status === 409) {
            return AuroraDocs.readResponse(r, { as: 'json', maxBytes: 1024 * 1024 })
              .catch(function () { return {}; }).then(function (data) {
                return handleConflictResponse(data);
              });
          }
          if (!r.ok) return handleFailure(r.status);
          return AuroraDocs.readResponse(r, { as: 'json', maxBytes: 1024 * 1024 })
            .catch(function () { return {}; }).then(function (data) {
              return handleSuccess(data);
            });
        }).catch(function () {
          return handleFailure(0);
        });
      }

      function save() {
        return ready.then(function () {
          var html = ed.getHTML();
          return encrypt(html).then(function (data) {
            var prev = record || {};
            var next = Object.assign({}, data, {
              at: Date.now(),
              pending: !!opts.endpoint,
              rev: typeof prev.rev === 'number' ? prev.rev : 0,
              baseRev: typeof prev.baseRev === 'number' ? prev.baseRev : 0,
              attempts: 0,
              html: html
            });
            if (!opts.passphrase) next.baseHtml = typeof prev.baseHtml === 'string' ? prev.baseHtml : '';
            record = next;
            pending = !!opts.endpoint;
            attempts = 0;
            conflictRetries = 0;
            quotaState = 'ok';
            clearTimeout(retryTimer);
            retryTimer = null;
            return writeDraft(next);
          });
        });
      }

      function writeDraft(data) {
        return makeRoom(data).then(function (evicted) {
          return putDoc(data).then(function (res) {
            if (!res.ok && isQuotaError(res.name)) {
              return evictAllExceptKey().then(function (more) {
                evicted = evicted.concat(more);
                return putDoc(data);
              });
            }
            return res;
          }).then(function (res) {
            if (!res.ok) {
              quotaState = 'quota';
              say(ed.t('offlineQuota'), 'quota');
              ed.emit('offline-quota', { key: key, name: res.name });
              return false;
            }
            if (evicted.length) {
              quotaState = 'evicted';
              say(ed.t('offlineEvicted'), 'evicted');
              ed.emit('offline-evicted', { key: key, keys: evicted.slice() });
            }
            if (opts.endpoint) return sync().then(function (ok) { return ok; });
            if (!evicted.length) say(ed.t(opts.passphrase ? 'offlineEncrypted' : 'offlineSaved'), 'ok');
            return true;
          });
        });
      }

      function notice(data) {
        if (!data || !data.html || data.html === ed.getHTML()) return;
        var box = AuroraDocs.make('div', { class: 'aurora-offline-notice', role: 'status' }, [
          AuroraDocs.make('span', { text: ed.t('offlineFound') }),
          AuroraDocs.make('button', { type: 'button', text: ed.t('offlineRestore') }),
          AuroraDocs.make('button', { type: 'button', text: ed.t('offlineDiscard') })
        ]);
        var buttons = box.querySelectorAll('button');
        buttons[0].addEventListener('click', function () { ed.setHTML(data.html); box.remove(); say(ed.t('offlineRestored'), 'ok'); });
        buttons[1].addEventListener('click', function () { deleteDraft(key); box.remove(); });
        ed.root.insertBefore(box, ed.root.firstChild);
      }

      function registerWorker(cfg) {
        var conf = cfg || opts.serviceWorker;
        if (!conf) return Promise.resolve(false);
        var url = typeof conf === 'string' ? conf : conf.url;
        if (!url) return Promise.reject(new Error('registerWorker needs a url'));
        if (!navigator.serviceWorker) return Promise.resolve(false);
        // No scope means the worker's own directory, which every server allows. A wider scope
        // needs the file served from that path or a Service-Worker-Allowed response header.
        var options = conf && conf.scope ? { scope: conf.scope } : undefined;
        return navigator.serviceWorker.register(url, options)
          .then(function () { return true; })
          .catch(function () { return false; });
      }

      /** Background sync finished an outbox item in the service worker; mirror its outcome here. */
      function onWorkerMessage(event) {
        var data = event && event.data;
        if (!data || data.type !== 'aurora-offline-sync' || data.key !== key) return;
        if (data.ok) {
          pending = false;
          conflictOpen = false;
          conflictInfo = null;
          attempts = 0;
          conflictRetries = 0;
          quotaState = 'ok';
          if (typeof data.rev === 'number' && isFinite(data.rev)) {
            if (record) { record.baseRev = data.rev; record.rev = data.rev + 1; }
          }
          if (record) {
            record.pending = false;
            record.attempts = 0;
            if (!opts.passphrase && typeof record.html === 'string') record.baseHtml = record.html;
            putDoc(record);
          }
          say(ed.t('offlineSynced'), 'ok');
          ed.emit('offline-synced', { key: key, rev: data.rev });
        } else if (data.conflict) {
          pending = true;
          conflictOpen = true;
          var serverRev = data.server && typeof data.server.rev === 'number' ? data.server.rev : ((record && record.baseRev) || 0);
          if (record) {
            record.pending = true;
            record.baseRev = serverRev;
            record.rev = serverRev + 1;
            putDoc(record);
          }
          conflictInfo = { server: data.server || {}, local: record ? record.html : '', rev: serverRev, baseRev: serverRev, key: key };
          ed.emit('offline-conflict', { server: data.server || {}, local: conflictInfo.local, rev: serverRev, baseRev: serverRev, key: key });
          say(ed.t('offlineConflict'), 'conflict');
          if (conflictRetries <= maxAttempts) applyConflictStrategy(conflictInfo);
          conflictRetries++;
        } else if (data.failed) {
          pending = true;
          say(ed.t('offlineRetryFailed'), 'error');
          ed.emit('offline-sync-failed', { key: key, status: data.status || 0 });
        }
      }
      function attachWorkerMessages() {
        if (typeof navigator === 'undefined' || !navigator.serviceWorker) return;
        if (typeof navigator.serviceWorker.addEventListener === 'function') {
          navigator.serviceWorker.addEventListener('message', onWorkerMessage);
        }
      }
      function detachWorkerMessages() {
        if (typeof navigator === 'undefined' || !navigator.serviceWorker) return;
        if (typeof navigator.serviceWorker.removeEventListener === 'function') {
          navigator.serviceWorker.removeEventListener('message', onWorkerMessage);
        }
      }

      ready = open().then(read).then(function (data) {
        if (data) {
          if (typeof data.rev !== 'number') data.rev = 0;
          if (typeof data.baseRev !== 'number') data.baseRev = 0;
        }
        return unlock(data);
      }).then(function (data) {
        record = data;
        if (!data) return;
        if (locked) { say(ed.t('offlineLocked'), 'locked'); return; }
        pending = !!data.pending;
        if (pending && opts.endpoint && !conflictOpen && onlineNow()) sync();
        notice(data);
      });

      if (opts.persist !== false) requestPersist();

      ed.on('change', function () {
        if (applying) return;
        clearTimeout(timer);
        timer = setTimeout(function () { if (!applying) save(); }, opts.interval);
      });
      var online = function () {
        if (pending && !conflictOpen) {
          attempts = 0;
          sync();
        }
      };
      window.addEventListener('online', online);
      attachWorkerMessages();
      ed.on('destroy', function () {
        clearTimeout(timer);
        clearTimeout(retryTimer);
        window.removeEventListener('online', online);
        detachWorkerMessages();
        bar.remove();
      });
      if (opts.serviceWorker) registerWorker();

      return {
        status: function () {
          if (locked) return 'locked';
          if (quotaState === 'quota') return 'quota';
          if (conflictOpen) return 'conflict';
          if (pending) return 'pending';
          if (quotaState === 'evicted') return 'evicted';
          return 'saved';
        },
        pending: function () { return pending; },
        conflict: function () { return conflictOpen; },
        conflictInfo: function () { return conflictInfo; },
        attempts: function () { return attempts; },
        /** The queued outbox entry for this editor, or null when nothing waits to sync. */
        outbox: function () { return ready.then(getOutbox); },
        storageInfo: function () {
          return estimate().then(function (est) {
            var sm = storageManager();
            var persisted = Promise.resolve(false);
            if (sm && typeof sm.persisted === 'function') {
              persisted = Promise.resolve().then(function () { return sm.persisted(); }).catch(function () { return persistedState; });
            }
            return persisted.then(function (isPersisted) {
              return {
                usage: est ? est.usage : null,
                quota: est ? est.quota : null,
                share: est ? est.share : null,
                quotaShare: quotaShare,
                persisted: !!isPersisted,
                evicted: quotaState === 'evicted',
                full: quotaState === 'quota'
              };
            });
          });
        },
        /** 'local' re-sends local, 'server' loads the server copy and drops local, 'merge' combines or rebases. */
        resolveSync: function (strategy) {
          if (strategy === 'server') return resolveServer();
          if (strategy === 'merge') return resolveMerge(conflictInfo);
          return resolveLocal();
        },
        save: save,
        load: function () { return ready.then(function () { return read().then(unlock); }); },
        clear: function () { return ready.then(function () { return deleteDraft(key); }); },
        sync: function () { return ready.then(sync); },
        registerWorker: registerWorker,
        registerBackgroundSync: registerBackgroundSync,
        encrypted: function () { return !!opts.passphrase; },
        locked: function () { return locked; }
      };
    }
  });
})(window.AuroraDocs);
