/* AuroraDocs offline app shell.
 *
 * Register it with plugins/offline/aurora-offline.js:
 *
 *   AuroraDocs.create('#editor', { plugins: ['offline'],
 *     pluginOptions: { offline: { serviceWorker: { url: '/sw/aurora-offline-sw.js', scope: '/' } } } });
 *
 * The worker caches same-origin GET responses as they are first used, so a second visit works
 * with no network at all, and serves a navigation from the cache when the network fails. It
 * never caches POSTs and never touches another origin. Bump VERSION to drop old caches.
 */
'use strict';

var VERSION = 'auroradocs-offline-v2';
// The sprite is the whole icon set in one file, so precaching it makes the toolbar work on the
// first offline visit instead of only after every icon happened to be fetched once.
var SHELL = ['./', './icons/sprite.svg'];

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

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(VERSION).then(function (cache) {
      return cache.match(request).then(function (hit) {
        var network = fetch(request).then(function (response) {
          if (response && response.ok && response.type === 'basic') cache.put(request, response.clone());
          return response;
        }).catch(function () {
          // A navigation offline falls back to the cached shell entry.
          if (request.mode === 'navigate') return cache.match(SHELL[0]) || cache.match('./index.html');
          return hit;
        });
        return hit || network;
      });
    })
  );
});
