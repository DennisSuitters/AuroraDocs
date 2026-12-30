// The packed tarball as a consumer loads it: pack with npm, unpack it into a temp folder, serve
// that folder and run the shipped core and every exported plugin in a browser. package-install.mjs
// proves the subpaths resolve; this proves the files behind them run, that the readable mirror and
// integrity registry work with loadPlugins({ base: 'dist/plugins/' }), and that every ES module
// export imports. The demo page is built from the unpacked tarball; the package does not ship the
// site's own demo pages.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.wav': 'audio/wav',
  '.pdf': 'application/pdf'
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ad-packed-'));
let browser = null;
let server = null;
try {
  const out = execFileSync('npm', ['pack', '--pack-destination', tmp, '--json', '--ignore-scripts'],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  const packed = JSON.parse(out)[0];
  const tarball = path.join(tmp, packed.filename);
  const unpacked = path.join(tmp, 'unpacked');
  fs.mkdirSync(unpacked);
  execFileSync('tar', ['-xzf', tarball, '-C', unpacked]);
  const pkgDir = path.join(unpacked, 'package');
  const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(pkgDir, 'plugins', 'manifest.json'), 'utf8'));
  const entries = (manifest.modules || []).concat(manifest.plugins || []);

  const classic = [];
  const missingExports = [];
  for (const entry of entries) {
    const target = pkg.exports && pkg.exports['./plugins/' + entry.name];
    if (typeof target !== 'string' || target.includes('*')) {
      missingExports.push(entry.name + ': no named export');
      continue;
    }
    const rel = target.replace(/^\.\//, '');
    if (!fs.existsSync(path.join(pkgDir, rel))) missingExports.push(entry.name + ': ' + target);
    classic.push({ name: entry.name, rel });
  }
  check('every manifest plugin export names a file in the tarball', missingExports.length === 0,
    missingExports.slice(0, 5).join(', '));

  const esmTargets = Object.entries(pkg.exports || {})
    .filter(([key, value]) => /\/esm$/.test(key) && typeof value === 'string')
    .map(([, value]) => value.replace(/^\.\//, ''));
  const missingEsm = esmTargets.filter((rel) => !fs.existsSync(path.join(pkgDir, rel)));
  check('every ES module plugin export names a file in the tarball',
    esmTargets.length > 0 && missingEsm.length === 0, missingEsm.slice(0, 5).join(', '));

  const classicTags = classic.map(({ rel }) => '<script src="/' + rel + '"></script>').join('\n');
  fs.writeFileSync(path.join(pkgDir, '_packed-demo.html'), `<!doctype html>
<html><head><meta charset="utf-8"><title>Packed package</title>
<link rel="stylesheet" href="/dist/auroradocs.min.css"></head>
<body><div id="editor"><p>Hello from the packed package.</p></div>
<script src="/dist/auroradocs.min.js"></script>
${classicTags}
<script>
window.__packed = { done: false };
AuroraDocs.create('#editor', { plugins: ['toc', 'callouts'] }).then(function (ed) {
  window.__packed.editor = ed;
  window.__packed.toolbar = !!document.querySelector('.aurora-toolbar');
  window.__packed.plugins = Object.keys(ed.plugins || {});
  window.__packed.done = true;
}).catch(function (err) {
  window.__packed.error = err && err.message ? err.message : String(err);
  window.__packed.done = true;
});
</script></body></html>
`);
  fs.writeFileSync(path.join(pkgDir, '_packed-loadplugins.html'), `<!doctype html>
<html><head><meta charset="utf-8"><title>Packed loadPlugins</title>
<link rel="stylesheet" href="/dist/auroradocs.min.css"></head>
<body><div id="editor"><p>Loaded through dist/plugins/.</p></div>
<script src="/dist/auroradocs.min.js"></script></body></html>
`);

  server = http.createServer((req, res) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
    catch { res.writeHead(400); res.end(); return; }
    const file = path.join(pkgDir, pathname.replace(/^\/+/, '') || 'index.html');
    if (file !== pkgDir && !file.startsWith(pkgDir + path.sep)) { res.writeHead(403); res.end(); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const base = 'http://127.0.0.1:' + server.address().port;

  browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--no-sandbox']
  });
  const errs = [], bad = [], requested = new Set();
  const attach = (page) => {
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
    page.on('request', (r) => requested.add(new URL(r.url()).pathname));
  };

  const page = await browser.newPage();
  attach(page);
  await page.goto(base + '/_packed-demo.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__packed && window.__packed.done, null, { timeout: 20000 });
  const state = await page.evaluate(() => ({
    error: window.__packed.error || '',
    toolbar: !!window.__packed.toolbar,
    plugins: window.__packed.plugins || []
  }));
  check('the packed core and plugin scripts start an editor', !state.error && state.toolbar
    && state.plugins.includes('toc') && state.plugins.includes('callouts'),
    state.error || state.plugins.join(', '));
  const notRequested = classic.filter(({ rel }) => !requested.has('/' + rel));
  check('every exported plugin script in the tarball is loaded', notRequested.length === 0,
    notRequested.slice(0, 5).map((x) => x.rel).join(', '));

  const registered = await page.evaluate((names) =>
    names.filter((name) => !window.AuroraDocs.getPlugin(name)), manifest.plugins.map((p) => p.name));
  check('every manifest plugin registers from the packed tarball', registered.length === 0,
    registered.join(', '));
  const missingGlobals = await page.evaluate((mods) =>
    mods.filter((mod) => typeof window[mod.global] === 'undefined').map((mod) => mod.name),
    manifest.modules || []);
  check('every manifest module publishes its global from the packed tarball',
    missingGlobals.length === 0, missingGlobals.join(', '));

  const loadPage = await browser.newPage();
  requested.clear();
  attach(loadPage);
  await loadPage.goto(base + '/_packed-loadplugins.html', { waitUntil: 'load' });
  const loaded = await loadPage.evaluate(async () => {
    try {
      const names = await AuroraDocs.loadPlugins(['toc', 'callouts'], { base: 'dist/plugins/', verify: 'strict' });
      const ed = await AuroraDocs.create('#editor', { plugins: ['toc', 'callouts'] });
      return {
        names,
        registered: ['toc', 'callouts'].every((name) => !!AuroraDocs.getPlugin(name)),
        toolbar: !!document.querySelector('.aurora-toolbar'),
        hasEditor: !!ed
      };
    } catch (err) {
      return { error: err && err.message ? err.message : String(err) };
    }
  });
  check('loadPlugins() with base dist/plugins/ loads and pins plugins from the tarball',
    !loaded.error && loaded.names && loaded.names.length === 2 && loaded.registered
      && loaded.toolbar && loaded.hasEditor, loaded.error || JSON.stringify(loaded));
  const readableRequests = ['/dist/plugins/manifest.json', '/dist/plugins/registry.json',
    '/dist/plugins/toc/aurora-toc.js', '/dist/plugins/callouts/aurora-callouts.js'];
  check('loadPlugins() reads the packed manifest, registry and readable scripts',
    readableRequests.every((url) => requested.has(url)),
    readableRequests.filter((url) => !requested.has(url)).join(', '));

  const esmResult = await loadPage.evaluate(async (targets) => {
    const out = { rootDefault: '', loaded: 0, failed: [] };
    try {
      const core = await import('/dist/auroradocs.esm.js');
      out.rootDefault = typeof core.default;
    } catch (err) {
      out.failed.push('dist/auroradocs.esm.js: ' + (err && err.message ? err.message : String(err)));
    }
    for (const rel of targets) {
      try { await import('/' + rel); out.loaded++; }
      catch (err) { out.failed.push(rel + ': ' + (err && err.message ? err.message : String(err))); }
    }
    return out;
  }, esmTargets);
  check('every ES module export imports from the packed tarball',
    esmResult.rootDefault === 'function' && esmResult.loaded === esmTargets.length
      && esmResult.failed.length === 0,
    esmResult.failed.slice(0, 3).join(' | ') || (esmResult.loaded + ' plugin modules'));

  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('no missing files', bad.length === 0, bad.slice(0, 3).join(' | '));
} catch (err) {
  check('the packed package test runs', false, err && err.message ? err.message : String(err));
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server && server.listening) await new Promise((resolve) => server.close(resolve));
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(ok + '/' + total + ' packed package checks pass');
process.exit(ok === total ? 0 : 1);
