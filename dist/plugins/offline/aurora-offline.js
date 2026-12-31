/* Plugin: durable local drafts, an offline save queue, and an optional service worker.
 *
 * IndexedDB holds a copy that is larger and more durable than localStorage. With an endpoint,
 * every edit is also queued for POST; failures stay pending and retry when the browser comes
 * back online. The editor remains usable with no server at all.
 *
 * Options:
 *   key        IndexedDB key (default: per editor)
 *   endpoint   POST target for the draft; a 409 is treated as a conflict, not a failure
 *   interval   ms of quiet before a draft is written
 *   passphrase when set, drafts are encrypted with AES-GCM before they are stored
 *   serviceWorker  { url, scope } — register a worker that caches the app shell
 *
 * API: editor.getPlugin('offline') =>
 *   { status(), pending(), save(), load(), clear(), sync(), conflict(), resolveSync(),
 *     registerWorker(), encrypted(), locked() }
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      offlineSaved: 'Saved on this device', offlinePending: 'Saved on this device · waiting to sync',
      offlineSynced: 'Saved and synced', offlineFound: 'An offline copy of this document was found.',
      offlineRestore: 'Restore', offlineDiscard: 'Discard', offlineRestored: 'Offline copy restored',
      offlineEncrypted: 'Saved encrypted on this device', offlineLocked: 'The offline copy cannot be read with this passphrase',
      offlineConflict: 'This document changed on the server; your copy was kept'
    },
    de: {
      offlineSaved: 'Auf diesem Gerät gespeichert', offlinePending: 'Auf diesem Gerät gespeichert · Synchronisierung ausstehend',
      offlineSynced: 'Gespeichert und synchronisiert', offlineFound: 'Eine Offline-Kopie dieses Dokuments wurde gefunden.',
      offlineRestore: 'Wiederherstellen', offlineDiscard: 'Verwerfen', offlineRestored: 'Offline-Kopie wiederhergestellt',
      offlineEncrypted: 'Verschlüsselt auf diesem Gerät gespeichert', offlineLocked: 'Die Offline-Kopie lässt sich mit dieser Passphrase nicht lesen',
      offlineConflict: 'Das Dokument wurde auf dem Server geändert; Ihre Kopie wurde behalten'
    }
  };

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

  AuroraDocs.registerPlugin({
    name: 'offline',
    displayName: 'Offline drafts',
    strings: strings,
    init: function (ed, options) {
      var opts = Object.assign({ key: null, endpoint: null, interval: 600, passphrase: null, serviceWorker: null }, options || {});
      var key = opts.key || 'auroradocs:offline:' + (ed.options.id || 'editor');
      var db = null, timer = null, pending = false, record = null, conflictOpen = false, locked = false;
      var bar = AuroraDocs.make('div', { class: 'aurora-offline-status', role: 'status', 'aria-live': 'polite', hidden: true });
      ed.root.appendChild(bar);
      function say(text, kind) { bar.hidden = false; bar.textContent = text; bar.className = 'aurora-offline-status ' + (kind || ''); }

      function open() {
        return new Promise(function (resolve) {
          if (!window.indexedDB) return resolve(null);
          var req = indexedDB.open('auroradocs-offline', 2);
          req.onupgradeneeded = function () {
            if (!req.result.objectStoreNames.contains('docs')) req.result.createObjectStore('docs');
          };
          req.onsuccess = function () { db = req.result; resolve(db); };
          req.onerror = function () { resolve(null); };
        });
      }
      function put(data) {
        if (!db) return Promise.resolve(false);
        return new Promise(function (resolve) {
          var tx = db.transaction('docs', 'readwrite');
          tx.objectStore('docs').put(data, key);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
        });
      }
      function read() {
        if (!db) return Promise.resolve(null);
        return new Promise(function (resolve) {
          var req = db.transaction('docs', 'readonly').objectStore('docs').get(key);
          req.onsuccess = function () { resolve(req.result || null); };
          req.onerror = function () { resolve(null); };
        });
      }
      function remove() {
        if (!db) return Promise.resolve();
        return new Promise(function (resolve) {
          var tx = db.transaction('docs', 'readwrite'); tx.objectStore('docs').delete(key);
          tx.oncomplete = function () { resolve(); }; tx.onerror = function () { resolve(); };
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

      function sync() {
        if (!opts.endpoint || !record) return Promise.resolve(false);
        var payload = { html: record.html, at: record.at, id: ed.options.id, baseRev: record.rev || 0 };
        return AuroraDocs.request(opts.endpoint, {
          method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload), ok: false
        })
          .then(function (r) {
            if (r.status === 409) {
              // The server moved on. Keep this copy (never discard the writer's text), record
              // the new revision and let the caller decide with resolveSync().
              return AuroraDocs.readResponse(r, { as: 'json', maxBytes: 1024 * 1024 })
                .catch(function () { return {}; }).then(function (data) {
                if (!data) data = {};
                conflictOpen = true;
                record.rev = typeof data.rev === 'number' ? data.rev + 1 : (record.rev || 0) + 1;
                record.pending = true; pending = true;
                ed.emit('offline-conflict', { server: data, local: record.html });
                say(ed.t('offlineConflict'), 'conflict');
                return false;
              });
            }
            if (!r.ok) throw new Error('HTTP ' + r.status);
            conflictOpen = false;
            record.pending = false; pending = false;
            return put(record).then(function () { say(ed.t('offlineSynced'), 'ok'); return true; });
          })
          .catch(function () { pending = true; say(ed.t('offlinePending'), 'pending'); return false; });
      }

      function save() {
        var html = ed.getHTML();
        return encrypt(html).then(function (data) {
          record = Object.assign({ at: Date.now(), pending: !!opts.endpoint, rev: (record && record.rev) || 0 }, data);
          pending = !!opts.endpoint;
          return put(record).then(function (ok) {
            if (!ok) return false;
            if (opts.endpoint) return sync();
            say(ed.t(opts.passphrase ? 'offlineEncrypted' : 'offlineSaved'), 'ok');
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
        buttons[1].addEventListener('click', function () { remove(); box.remove(); });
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

      open().then(read).then(unlock).then(function (data) {
        record = data;
        if (!data) return;
        if (locked) { say(ed.t('offlineLocked'), 'locked'); return; }
        notice(data);
      });

      ed.on('change', function () {
        clearTimeout(timer);
        timer = setTimeout(function () { save(); }, opts.interval);
      });
      var online = function () { if (pending) sync(); };
      window.addEventListener('online', online);
      ed.on('destroy', function () { clearTimeout(timer); window.removeEventListener('online', online); bar.remove(); });
      if (opts.serviceWorker) registerWorker();

      return {
        status: function () {
          if (locked) return 'locked';
          if (conflictOpen) return 'conflict';
          return pending ? 'pending' : 'saved';
        },
        pending: function () { return pending; },
        conflict: function () { return conflictOpen; },
        /** 'local' keeps this copy and writes it, 'server' discards it and reloads the server copy. */
        resolveSync: function (strategy) {
          if (strategy === 'server') {
            conflictOpen = false; pending = false;
            record = null;
            return remove().then(function () { return 'server'; });
          }
          conflictOpen = false;
          return sync().then(function () { return 'local'; });
        },
        save: save,
        load: function () { return read().then(unlock); },
        clear: remove,
        sync: sync,
        registerWorker: registerWorker,
        encrypted: function () { return !!opts.passphrase; },
        locked: function () { return locked; }
      };
    }
  });
})(window.AuroraDocs);
