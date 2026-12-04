// The offline worker is a cache with no size budget: a second visit should be served from it, and
// the cache must not grow without bound. This registers the real worker, reloads under its
// control, and inspects the cache entries and their bytes.
import fs from 'node:fs';
import path from 'node:path';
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

await p.evaluate(async (version) => { await caches.delete(version); }, version);
await b.close();
console.log(ok + '/' + total + ' service-worker cache checks pass');
process.exit(ok === total ? 0 : 1);
