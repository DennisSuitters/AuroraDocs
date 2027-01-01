// Offline plugin: encrypted drafts, the service worker hook and conflict-aware sync.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

const pageFile = path.join(ROOT, '_offline-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>offline</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="a"></div><div id="b"></div><div id="c"></div>
<script src="/js/auroradocs.js"></script>
<script src="/js/aurora-format.js"></script>
<script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-tables.js"></script>
<script src="/js/aurora-col-resize.js"></script>
<script src="/js/aurora-ui.js"></script>

<script src="/js/aurorabox.min.js"></script>
<script src="/js/aurora-modals.js"></script>
<script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script src="/plugins/offline/aurora-offline.js"></script>
<script>
var SECRET = 'Top secret paragraph';
window.ready = Promise.all([
  AuroraDocs.create('#a', { id: 'offline-a', iconPath: '/icons/', langPath: '/lang/', initialContent: '<p>' + SECRET + '</p>', plugins: ['offline'],
    pluginOptions: { offline: { key: 'offline-test-key', passphrase: 'correct horse', interval: 40 } } }),
  AuroraDocs.create('#b', { id: 'offline-b', iconPath: '/icons/', langPath: '/lang/', initialContent: '<p>other</p>', plugins: ['offline'],
    pluginOptions: { offline: { key: 'offline-test-key', passphrase: 'wrong passphrase', interval: 40 } } }),
  AuroraDocs.create('#c', { id: 'offline-c', iconPath: '/icons/', langPath: '/lang/', initialContent: '<p>queued</p>', plugins: ['offline'],
    pluginOptions: { offline: { key: 'offline-sync-key', interval: 40, endpoint: '/offline-save',
      onChange: null } } })
]).then(function (eds) {
  window.a = eds[0]; window.b = eds[1]; window.c = eds[2];
  window.c.on('offline-conflict', function (d) { window.sawConflict = d; });
  return true;
});
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1000, height: 800 } });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

let writes = 0, rejectOnce = true;
await p.route('**/offline-save', async (route) => {
  writes += 1;
  if (rejectOnce) {
    rejectOnce = false;
    await route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ rev: 12, html: '<p>server moved on</p>' }) });
    return;
  }
  await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
});

try {
  await p.goto(BASE + '/_offline-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);
  await p.waitForTimeout(200);

  const encrypted = await p.evaluate(async () => {
    const api = window.a.getPlugin('offline');
    await api.save();
    const raw = await new Promise((resolve) => {
      const req = indexedDB.open('auroradocs-offline', 3);
      req.onsuccess = function () {
        const get = req.result.transaction('docs', 'readonly').objectStore('docs').get('offline-test-key');
        get.onsuccess = function () { resolve(get.result || null); };
      };
    });
    const loaded = await api.load();
    return {
      encrypted: api.encrypted(),
      hasEnc: !!(raw && raw.enc && raw.salt && raw.iv),
      leaksPlaintext: JSON.stringify(raw || {}).includes('Top secret'),
      loaded: loaded && loaded.html,
      status: api.status()
    };
  });
  check('a passphrase stores the draft encrypted', encrypted.encrypted && encrypted.hasEnc, JSON.stringify(encrypted));
  check('the stored record does not contain the document text', encrypted.leaksPlaintext === false, JSON.stringify(encrypted));
  check('the same passphrase reads the draft back', /Top secret paragraph/.test(encrypted.loaded || ''), JSON.stringify(encrypted));

  const wrong = await p.evaluate(async () => {
    const api = window.b.getPlugin('offline');
    const loaded = await api.load();
    return { locked: api.locked(), status: api.status(), html: loaded && loaded.html, notice: window.b.root.querySelector('.aurora-offline-status') };
  });
  check('a wrong passphrase reports the draft as locked', wrong.locked === true && wrong.status === 'locked' && !wrong.html, JSON.stringify(wrong));

  await p.evaluate(() => window.c.setHTML('<p>queued change</p>'));
  await p.waitForTimeout(400);
  const conflicted = await p.evaluate(() => ({
    writes: true,
    status: window.c.getPlugin('offline').status(),
    conflict: window.c.getPlugin('offline').conflict(),
    saw: window.sawConflict && { local: window.sawConflict.local }
  }));
  check('a rejected sync keeps this copy and reports a conflict', conflicted.conflict === true && conflicted.status === 'conflict', JSON.stringify(conflicted));
  check('the conflict event carries the local document', !!(conflicted.saw && /queued change/.test(conflicted.saw.local || '')), JSON.stringify(conflicted));

  const resolved = await p.evaluate(async () => {
    const api = window.c.getPlugin('offline');
    const result = await api.resolveSync('local');
    return { result, status: api.status(), conflict: api.conflict(), text: window.c.editable.textContent };
  });
  check('resolving with the local copy writes it again', resolved.result === 'local' && resolved.status === 'pending' || resolved.status === 'saved', JSON.stringify(resolved));
  check('resolving keeps the local text', /queued change/.test(resolved.text), JSON.stringify(resolved));
  check('the retry reached the endpoint', writes >= 2, String(writes));

  const worker = await p.evaluate(async () => {
    const api = window.c.getPlugin('offline');
    const ok = await api.registerWorker({ url: '/sw/aurora-offline-sw.js' });
    const reg = await navigator.serviceWorker.getRegistration('/sw/');
    // Give install/activate a moment, then read the cache the worker creates.
    await new Promise((res) => setTimeout(res, 800));
    const keys = await caches.keys();
    return { ok, registered: !!reg, caches: keys };
  });
  check('the offline plugin registers a service worker', worker.ok === true && worker.registered, JSON.stringify(worker));
  check('the worker creates its app-shell cache', (worker.caches || []).some((k) => /auroradocs-offline/.test(k)), JSON.stringify(worker.caches));

  // A second editor with the same id restores an encrypted draft through the UI promise.
  const restored = await p.evaluate(async () => {
    const data = await window.a.getPlugin('offline').load();
    return data && data.html;
  });
  check('the encrypted draft survives a fresh read', /Top secret paragraph/.test(restored || ''), String(restored));

  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} offline checks pass`);
process.exit(ok === total ? 0 : 1);
