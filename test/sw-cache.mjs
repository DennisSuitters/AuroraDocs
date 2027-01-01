// The offline worker is a cache with no size budget: a second visit should be served from it, and
// the cache must not grow without bound. This registers the real worker, reloads under its
// control, and inspects the cache entries and their bytes.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8')).sw || {};
const version = /var VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'sw', 'aurora-offline-sw.js'), 'utf8'))[1];
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await b.newContext();
// The worker lives in /sw/, so a page at the root needs the Service-Worker-Allowed header that a
// production host sends. The static test server does not, so add it here rather than widen scope.
await ctx.route('**/sw/aurora-offline-sw.js', async (route) => {
  const response = await route.fetch();
  await route.fulfill({ response, headers: { ...response.headers(), 'service-worker-allowed': '/' } });
});
const p = await ctx.newPage();
await p.goto(BASE + '/playground.html', { waitUntil: 'load' });
await p.waitForFunction(() => document.querySelector('#editor [data-aurora-instance]') !== null, null, { timeout: 20000 });

await p.evaluate(async () => {
  await navigator.serviceWorker.register('/sw/aurora-offline-sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;
});
await p.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 });
await p.reload({ waitUntil: 'load' });
await p.waitForFunction(() => document.querySelector('#editor [data-aurora-instance]') !== null, null, { timeout: 20000 });
await p.waitForTimeout(500);

const cache = await p.evaluate(async (version) => {
  const c = await caches.open(version);
  const keys = await c.keys();
  let bytes = 0;
  for (const key of keys) {
    const response = await c.match(key);
    if (response) bytes += (await response.clone().blob()).size;
  }
  return { entries: keys.length, bytes, paths: keys.map((k) => new URL(k.url).pathname) };
}, version);

check('the service worker caches the editor assets', cache.paths.some((u) => u.endsWith('/dist/auroradocs.min.js'))
  && cache.paths.some((u) => u.endsWith('/dist/auroradocs.min.css')), cache.paths.slice(0, 5).join(', '));
check('the cache stays under ' + budget.cacheMaxEntries + ' entries', cache.entries <= budget.cacheMaxEntries,
  cache.entries + ' entries');
check('the cache stays under ' + budget.cacheMaxMB + ' MB', cache.bytes / 1024 / 1024 <= budget.cacheMaxMB,
  (cache.bytes / 1024 / 1024).toFixed(2) + ' MB');

// Plugin content is network-first: a template list cached on an earlier visit must not hide a
// template that was added since. Plant a stale copy, then read the list through the worker.
const fresh = await p.evaluate(async (version) => {
  const c = await caches.open(version);
  await c.put('/plugins/templates/content/index.json',
    new Response('[{"id":"stale"}]', { headers: { 'content-type': 'application/json' } }));
  const list = await (await fetch('/plugins/templates/content/index.json')).json();
  return { count: list.length, stale: list.some((x) => x.id === 'stale') };
}, version);
check('plugin content is network-first, so an added template is not hidden by the cache',
  fresh.count === 9 && !fresh.stale, JSON.stringify(fresh));

// The reported path, end to end: a visitor whose worker cached the list before the new templates
// existed opens the picker from the toolbar. The fetch above proves the worker's branch; this
// proves the plugin and the dialog on top of it, which is where the missing templates were seen.
const INDEX = '/plugins/templates/content/index.json';
// Let the worker finish writing the response the check above made it cache; otherwise its late
// cache.put can overwrite the old list planted here and the check would pass without the fix.
await p.waitForTimeout(500);
const planted = await p.evaluate(async ([version, index]) => {
  const c = await caches.open(version);
  const stale = () => new Response('[{"id":"stale","name":"Stale template","file":"stale.html"}]',
    { headers: { 'content-type': 'application/json' } });
  const ids = async () => (await (await c.match(index)).json()).map((tpl) => tpl.id);
  await c.put(index, stale());
  // Read back until the old list is what the cache holds, so the picker really opens against it.
  for (let i = 0; i < 40; i++) {
    const now = await ids();
    if (now.length === 1 && now[0] === 'stale') return now;
    await c.put(index, stale());
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return ids();
}, [version, INDEX]);
check('the worker holds an old template list before the picker opens',
  planted.length === 1 && planted[0] === 'stale', JSON.stringify(planted));

await p.locator('button[aria-label="Insert"]').first().click();
// The toolbar menu is portalled to the body, so it is not inside the editor element.
await p.locator('[role="menuitemradio"]:has-text("Templates"), [role="menuitem"]:has-text("Templates")')
  .first().click();
await p.waitForSelector('.aurora-tpl-tile', { timeout: 10000 });
const tiles = await p.$$eval('.aurora-tpl-tile', (els) => els.map((el) => el.getAttribute('aria-label')));
const added = ['Product email', 'Product grid', 'Newsletter', 'Announcement', 'Receipt'];
check('the picker behind the old cache lists every template',
  tiles.length === 9 && added.every((name) => tiles.indexOf(name) !== -1) && tiles.indexOf('Stale template') === -1,
  JSON.stringify(tiles));
const rewritten = await p.evaluate(async ([version, index]) => {
  const c = await caches.open(version);
  return (await (await c.match(index)).json()).length;
}, [version, INDEX]);
check('opening the picker replaces the old cached list', rewritten === 9, String(rewritten));
await p.keyboard.press('Escape');
await p.waitForSelector('.aurora-tpl-tile', { state: 'detached', timeout: 8000 }).catch(() => {});

// Lazy plugin chunks cache on first use like other same-origin files, so an editor that was
// opened once in the app still has its builder and email dialogs offline.
const chunkUrls = [
  '/plugins/forms/forms-builder.js?v=' + version,
  '/plugins/templates/templates-email.js?v=' + version
];
const chunkSizes = await p.evaluate(async (urls) => {
  const out = [];
  for (const url of urls) {
    try {
      const response = await fetch(url);
      out.push(response.ok ? (await response.text()).length : 0);
    } catch (e) { out.push(0); }
  }
  return out;
}, chunkUrls);
check('the service worker caches both lazy plugin chunks',
  chunkSizes.every((n) => n > 1000), JSON.stringify(chunkSizes));
await ctx.setOffline(true);
const offlineChunks = await p.evaluate(async (urls) => {
  const out = [];
  for (const url of urls) {
    try {
      const response = await fetch(url);
      out.push(response.ok ? (await response.text()).length : 0);
    } catch (e) { out.push(0); }
  }
  return out;
}, chunkUrls);
await ctx.setOffline(false);
check('both lazy plugin chunks are served offline from the cache',
  offlineChunks.every((n) => n > 1000), JSON.stringify(offlineChunks));

// The point of the cache is to serve without a network. Fetch a cached asset with the network off.
await ctx.setOffline(true);
const offline = await p.evaluate(async () => {
  try {
    const r = await fetch('/dist/auroradocs.min.js');
    return r.ok && (await r.text()).length > 1000;
  } catch (e) { return false; }
});
await ctx.setOffline(false);
check('a cached editor asset is served with the network off', offline);

// The content that was just revalidated still answers when the network is gone.
await ctx.setOffline(true);
const offlineContent = await p.evaluate(async () => {
  try {
    const list = await (await fetch('/plugins/templates/content/index.json')).json();
    return list.length;
  } catch (e) { return 0; }
});
await ctx.setOffline(false);
check('cached plugin content is still served offline', offlineContent === 9, String(offlineContent));

// The cache policy, checked directly on the worker functions: private or no-store material must
// never enter the app-shell cache, even when the path looks like a static asset.
const workerSource = fs.readFileSync(path.join(ROOT, 'sw', 'aurora-offline-sw.js'), 'utf8');
const workerScope = { self: { addEventListener() {} }, caches: {}, URL, Response, Headers, console };
vm.createContext(workerScope);
vm.runInContext(workerSource, workerScope);
const headerSet = (headers) => new Headers(headers);
const cacheableResponse = (headers = {}, type = 'basic', ok = true) =>
  workerScope.responseIsCacheable({ ok, type, headers: headerSet(headers) });
const cacheableRequest = (headers = {}, cache = 'default') =>
  workerScope.requestUsesCache({ cache, headers: headerSet(headers) });
check('the cache policy skips Authorization requests and no-store fetches',
  cacheableRequest() && !cacheableRequest({ authorization: 'Bearer token' }) && !cacheableRequest({}, 'no-store'));
check('the cache policy skips private, no-store and uncacheable response headers',
  cacheableResponse()
    && !cacheableResponse({ 'cache-control': 'no-store' })
    && !cacheableResponse({ 'cache-control': 'private, max-age=60' })
    && !cacheableResponse({ 'set-cookie': 'sid=1; HttpOnly' })
    && !cacheableResponse({ 'www-authenticate': 'Basic' })
    && !cacheableResponse({ vary: '*' })
    && !cacheableResponse({ vary: 'Accept-Encoding, Cookie' })
    && !cacheableResponse({ vary: 'Authorization' })
    && !cacheableResponse({}, 'opaque')
    && !cacheableResponse({}, 'basic', false));

// Dynamic and non-static responses must stay out of the app-shell cache.
const probeFile = path.join(ROOT, '_sw-probe.json');
fs.writeFileSync(probeFile, '{"private":true}');
try {
  const probe = await p.evaluate(async (version) => {
    const response = await fetch('/_sw-probe.json');
    const text = await response.text();
    const c = await caches.open(version);
    return { ok: response.ok, text, cached: !!(await c.match('/_sw-probe.json')) };
  }, version);
  check('a non-static JSON response is not stored in the app-shell cache',
    probe.ok && /private/.test(probe.text) && probe.cached === false, JSON.stringify(probe));
  await ctx.setOffline(true);
  const probeOffline = await p.evaluate(async () => {
    try {
      const response = await fetch('/_sw-probe.json');
      return { ok: response.ok, status: response.status };
    } catch (e) { return { error: true }; }
  });
  await ctx.setOffline(false);
  check('a non-static response is not served from the cache offline', !probeOffline.ok, JSON.stringify(probeOffline));
} finally {
  try { fs.unlinkSync(probeFile); } catch (e) { /* best effort */ }
}

await p.evaluate(async (version) => { await caches.delete(version); }, version);
await b.close();
console.log(ok + '/' + total + ' service-worker cache checks pass');
process.exit(ok === total ? 0 : 1);
