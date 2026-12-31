// Runtime CSP drift check for every manifest plugin and module demo.
//
// `test/plugin-csp.mjs` proves the manifest metadata is valid and that one representative per
// distinct policy profile boots. This check goes further: it runs every manifest plugin and module
// demo under the exact policy built from its own `csp` metadata, captures securitypolicyviolation
// events and every request (including WebSocket endpoints), and fails when a demo is blocked or
// reaches a host or scheme its entry did not declare. External requests are never sent to the
// internet: an allowed external URL is answered by a local stub, and a blocked one is never
// allowed through. The network probes use the plugin APIs that make the external calls.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { chromePath } from './lib/browser.mjs';
import { policyForPlugin, validateManifest } from '../scripts/plugin-csp.mjs';
import { pluginDemo } from '../scripts/plugin-demos.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/manifest.json'), 'utf8'));
const ENTRIES = [...(MANIFEST.modules || []), ...(MANIFEST.plugins || [])];
const BY_NAME = new Map(ENTRIES.map((entry) => [entry.name, entry]));

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name
    + (pass || !detail ? '' : '  ' + String(detail).slice(0, 700)));
};

// --- CSP parsing and request matching ---------------------------------------------------
function parsePolicy(policy) {
  const directives = new Map();
  for (const part of String(policy || '').split(';')) {
    const pieces = part.trim().split(/\s+/);
    if (!pieces[0]) continue;
    directives.set(pieces[0].toLowerCase(), pieces.slice(1));
  }
  return directives;
}

const DIRECTIVE_FALLBACKS = {
  script: ['script-src', 'default-src'],
  stylesheet: ['style-src', 'default-src'],
  image: ['img-src', 'default-src'],
  font: ['font-src', 'default-src'],
  media: ['media-src', 'default-src'],
  fetch: ['connect-src', 'default-src'],
  xhr: ['connect-src', 'default-src'],
  eventsource: ['connect-src', 'default-src'],
  websocket: ['connect-src', 'default-src'],
  worker: ['worker-src', 'child-src', 'script-src', 'default-src'],
  sharedworker: ['worker-src', 'child-src', 'script-src', 'default-src'],
  serviceworker: ['worker-src', 'child-src', 'script-src', 'default-src'],
  frame: ['frame-src', 'child-src', 'default-src'],
  iframe: ['frame-src', 'child-src', 'default-src'],
  document: ['frame-src', 'child-src', 'default-src'],
  manifest: ['manifest-src', 'default-src'],
  texttrack: ['media-src', 'default-src'],
  other: ['default-src']
};

function defaultPort(protocol) {
  return protocol === 'https:' || protocol === 'wss:' ? '443'
    : protocol === 'http:' || protocol === 'ws:' ? '80' : '';
}

function sourceMatches(source, url, baseOrigin) {
  if (source === "'none'") return false;
  if (source === "'self'") {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    return url.origin === baseOrigin;
  }
  if (source === "'strict-dynamic'" || source === "'unsafe-inline'") return false;
  if (/^(?:https?|wss?|data|blob):$/i.test(source)) {
    return url.protocol === source.toLowerCase();
  }
  let src;
  try { src = new URL(source); } catch (e) { return false; }
  if (url.protocol !== src.protocol) return false;
  if (url.hostname.toLowerCase() !== src.hostname.toLowerCase()) return false;
  if ((url.port || defaultPort(url.protocol)) !== (src.port || defaultPort(src.protocol))) return false;
  const sourcePath = src.pathname && src.pathname !== '/' ? src.pathname : '';
  if (sourcePath && !url.pathname.startsWith(sourcePath)) return false;
  return true;
}

function policyAllows(directives, urlString, resourceType, baseOrigin) {
  let url;
  try { url = new URL(urlString); } catch (e) { return false; }
  const chain = DIRECTIVE_FALLBACKS[resourceType] || ['default-src'];
  let directive = null;
  for (const name of chain) {
    if (directives.has(name)) { directive = name; break; }
  }
  if (!directive) return false;
  const sources = directives.get(directive) || [];
  if (!sources.length) return false;
  return sources.some((source) => sourceMatches(source, url, baseOrigin));
}

// --- local stubs for allowed external requests -------------------------------------------
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const WAV = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(40)]);
const GOOGLE_CSS = '@font-face{font-family:"Roboto";font-style:normal;font-weight:400;'
  + 'src:url("https://fonts.gstatic.com/s/roboto/v30/cspdrift.woff2") format("woff2");}';

function externalStub(url, request) {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': '*',
    'Cache-Control': 'no-store'
  };
  if (request.method() === 'OPTIONS') return { status: 204, headers, body: '' };
  if (url.hostname === 'fonts.googleapis.com' && url.pathname.startsWith('/css2')) {
    return { status: 200, headers: { ...headers, 'Content-Type': 'text/css; charset=utf-8' }, body: GOOGLE_CSS };
  }
  if (url.hostname === 'fonts.gstatic.com' || /\.woff2?$/i.test(url.pathname)) {
    return { status: 200, headers: { ...headers, 'Content-Type': 'font/woff2' }, body: Buffer.from('wOF2') };
  }
  if (url.hostname === 'tile.openstreetmap.org' || /\.(?:png|jpe?g|gif|webp|svg)$/i.test(url.pathname)) {
    return { status: 200, headers: { ...headers, 'Content-Type': 'image/png' }, body: PNG };
  }
  if (/\.(?:wav|mp3|ogg)$/i.test(url.pathname) || url.hostname === 'csp-drift.invalid' && /tone/.test(url.pathname)) {
    return { status: 200, headers: { ...headers, 'Content-Type': 'audio/wav' }, body: WAV };
  }
  if (url.hostname === 'nominatim.openstreetmap.org') {
    const body = JSON.stringify([{ display_name: 'CSP drift', lat: '51.5072', lon: '-0.1276' }]);
    return { status: 200, headers: { ...headers, 'Content-Type': 'application/json' }, body };
  }
  if (url.hostname === 'example.com') {
    return { status: 200, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' }, body: '<!doctype html><p>stub</p>' };
  }
  return { status: 200, headers: { ...headers, 'Content-Type': 'application/json' }, body: '{"ok":true}' };
}

// --- harness page for one manifest entry -------------------------------------------------
function demoOptionsFor(entry) {
  const demo = pluginDemo(entry);
  const options = {
    id: 'demo-' + entry.name,
    iconPath: '../../icons/',
    langPath: '../../lang/',
    plugins: [entry.name],
    theme: 'auto',
    initialContent: demo.html || ''
  };
  if (demo.options) options.pluginOptions = { ...demo.options };
  // Options that make an otherwise lazy external call happen during the demo run. They use
  // documented plugin options, not a bypass of the plugin code.
  if (entry.name === 'google-fonts') {
    options.pluginOptions = { ...(options.pluginOptions || {}), 'google-fonts': { preload: ['Roboto'] } };
  } else if (entry.name === 'collab') {
    options.pluginOptions = { ...(options.pluginOptions || {}), collab: { url: 'ws://127.0.0.1:1/', room: 'csp-drift' } };
  } else if (entry.name === 'offline') {
    options.pluginOptions = { ...(options.pluginOptions || {}), offline: { serviceWorker: { url: '/sw/aurora-offline-sw.js' } } };
  }
  return { demo, options };
}

function htmlFor(entry, manifest) {
  const all = [...(manifest.modules || []), ...(manifest.plugins || [])];
  const byName = new Map(all.map((item) => [item.name, item]));
  const wanted = [];
  const seen = new Set();
  const add = (name) => {
    if (seen.has(name)) return;
    const item = byName.get(name);
    if (!item) return;
    seen.add(name);
    for (const dep of item.requires || []) add(dep);
    wanted.push(item);
  };
  add(entry.name);
  const demo = pluginDemo(entry);
  const scripts = ['/dist/auroradocs.min.js'];
  // A by-name demo loads its plugin through the manifest loader, just like its generated page.
  if (!demo.loadByName) {
    for (const item of wanted) scripts.push('/plugins/' + item.file);
  }
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>csp drift</title>'
    + '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head>'
    + '<body><div id="ad-demo-editor"></div>'
    + scripts.map((src) => '<script src="' + src + '"></script>').join('')
    + '</body></html>';
}

async function runProbes(page, name) {
  const result = await page.evaluate(async (pluginName) => {
    const ed = window.adDemoEditor;
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const errors = [];
    const attempt = async (fn) => { try { await fn(); } catch (err) { errors.push(String(err && err.message || err)); } };
    if (pluginName === 'google-fonts') {
      await attempt(async () => {
        // The plugin's preload option added the Roboto stylesheet. Use the family so the
        // browser also fetches its font file from the host declared for font-src.
        const p = document.createElement('p');
        p.style.fontFamily = "'Roboto', sans-serif";
        p.textContent = 'CSP drift font sample';
        document.body.appendChild(p);
        if (document.fonts && document.fonts.load) await document.fonts.load('16px Roboto').catch(() => {});
      });
    } else if (pluginName === 'map') {
      await attempt(async () => {
        const map = ed.getPlugin('map');
        map.insertMap(51.5072, -0.1276, { zoom: 1, width: 200, height: 150 });
        await map.search('CSP drift').catch(() => {});
      });
    } else if (pluginName === 'link-check') {
      await attempt(async () => {
        await ed.getPlugin('link-check').run({ remote: true });
      });
    } else if (pluginName === 'office-paste') {
      await attempt(async () => {
        await window.AuroraDocs.fetchImage('https://csp-drift.invalid/img.png', {
          types: /^image\/png$/i, maxBytes: 1024 * 1024
        });
      });
    } else if (pluginName === 'docx' || pluginName === 'ebook-export') {
      await attempt(async () => {
        // Both exporters fetch remote pictures through AuroraDocs.fetchImage under connect-src.
        // Probe that helper directly: inserting a remote <img> in a live or detached parser also
        // tests the host's img-src content policy, which is separate from this plugin's metadata.
        await window.AuroraDocs.fetchImage('https://csp-drift.invalid/img.png', {
          types: /^image\/png$/i, maxBytes: 1024 * 1024
        });
      });
    } else if (pluginName === 'audio-note') {
      await attempt(async () => {
        const data = document.createElement('audio');
        data.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=';
        data.preload = 'auto';
        document.body.appendChild(data);
        const remote = document.createElement('audio');
        remote.src = 'https://csp-drift.invalid/tone.wav';
        remote.preload = 'auto';
        document.body.appendChild(remote);
        await sleep(150);
      });
    } else if (pluginName === 'collab') {
      // The plugin connects during init because the harness passed its documented `url` option.
      await attempt(async () => { await sleep(150); });
    } else if (pluginName === 'offline') {
      await attempt(async () => {
        await sleep(200);
        if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((reg) => reg.unregister().catch(() => false)));
        }
      });
    }
    await sleep(150);
    return { errors };
  }, name);
  await page.waitForTimeout(200);
  return result;
}

async function runEntry(context, base, entry, manifest) {
  const name = entry.name;
  const policy = policyForPlugin(name, manifest);
  const directives = parsePolicy(policy);
  const baseOrigin = new URL(base).origin;
  const page = await context.newPage();
  const violations = [];
  const requests = [];
  const websockets = [];
  const undeclared = [];
  const simulated = [];
  const pageErrors = [];

  page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
  page.on('request', (req) => {
    const url = req.url();
    const type = req.resourceType();
    requests.push({ url, type });
    // A top-level navigation is not governed by the page's own policy. Requests to the local
    // harness server are still checked, because `'self'` is what allows them.
    if (type === 'document' && req.isNavigationRequest() && url.startsWith(base + '/')) return;
    if (/^(?:about|chrome|devtools):/i.test(url)) return;
    if (!policyAllows(directives, url, type, baseOrigin)) {
      undeclared.push({ url, type, directive: (DIRECTIVE_FALLBACKS[type] || ['default-src'])[0] });
    }
  });
  page.on('websocket', (ws) => {
    websockets.push(ws.url());
    if (!policyAllows(directives, ws.url(), 'websocket', baseOrigin)) {
      undeclared.push({ url: ws.url(), type: 'websocket', directive: 'connect-src' });
    }
  });
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      window.__cspViolations.push({
        directive: event.violatedDirective,
        blocked: event.blockedURI || '',
        disposition: event.disposition
      });
    });
  });
  await page.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    let parsed;
    try { parsed = new URL(url); } catch (e) { return route.continue(); }
    if (parsed.origin === baseOrigin) return route.continue();
    if (!/^https?:$/.test(parsed.protocol)) return route.continue();
    const type = req.resourceType();
    if (!policyAllows(directives, url, type, baseOrigin)) {
      // The browser normally blocks this before routing; abort anyway so no external call leaves.
      undeclared.push({ url, type, directive: (DIRECTIVE_FALLBACKS[type] || ['default-src'])[0] });
      return route.abort('blockedbyclient');
    }
    simulated.push({ url, type });
    const stub = externalStub(parsed, req);
    return route.fulfill(stub);
  });

  let started = false;
  try {
    await page.goto(base + '/plugins/' + name + '/__csp-drift.html', { waitUntil: 'load', timeout: 15000 });
    const { demo, options } = demoOptionsFor(entry);
    const created = await page.evaluate(async ({ pluginName, opts, loadByName }) => {
      window.__demoErrors = [];
      try {
        if (loadByName) await AuroraDocs.loadPlugins([pluginName], { base: '../../plugins/' });
        const ed = await AuroraDocs.create('#ad-demo-editor', opts);
        window.adDemoEditor = ed;
        return true;
      } catch (err) {
        window.__demoErrors.push(String(err && err.message || err));
        return false;
      }
    }, { pluginName: name, opts: options, loadByName: demo.loadByName });
    started = created;
    if (created) await runProbes(page, name);
  } catch (err) {
    pageErrors.push(String(err && err.message || err));
  }
  try {
    violations.push(...await page.evaluate(() => window.__cspViolations || []));
  } catch (err) { /* page closed or navigation failed */ }
  // A blocked request may produce no `request` event; the violation event names its URI.
  for (const v of violations) {
    if (v.blocked) {
      undeclared.push({ url: v.blocked, type: 'blocked', directive: v.directive });
    }
  }
  await page.close();
  const okEntry = started && violations.length === 0 && undeclared.length === 0 && pageErrors.length === 0;
  return {
    ok: okEntry,
    started,
    violations,
    undeclared,
    pageErrors,
    requests,
    websockets,
    simulated,
    policy
  };
}

// --- server and run -----------------------------------------------------------------------
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png',
  '.wav': 'audio/wav'
};

const manifestProblems = validateManifest(MANIFEST);
check('the manifest CSP metadata is valid before the drift run', manifestProblems.length === 0,
  manifestProblems.slice(0, 5).join('; '));

const bin = chromePath();
if (!fs.existsSync(bin)) {
  console.log('SKIP  browser plugin CSP drift checks (Chromium is not installed at ' + bin + ')');
  process.exit(0);
}

let activeManifest = MANIFEST;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const harness = /^\/plugins\/([A-Za-z0-9-]+)\/__csp-drift\.html$/.exec(url.pathname);
  if (harness) {
    const entry = [...(activeManifest.modules || []), ...(activeManifest.plugins || [])]
      .find((item) => item.name === harness[1]);
    if (!entry || !entry.file) {
      res.writeHead(404).end('not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': policyForPlugin(entry.name, activeManifest)
    });
    res.end(htmlFor(entry, activeManifest));
    return;
  }
  let rel;
  try { rel = decodeURIComponent(url.pathname).replace(/^\/+/, ''); } catch (e) {
    res.writeHead(400).end('bad path');
    return;
  }
  const file = path.resolve(ROOT, rel);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404).end('not found');
    return;
  }
  const headers = { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' };
  if (url.pathname === '/sw/aurora-offline-sw.js') headers['Service-Worker-Allowed'] = '/';
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const PORT = server.address().port;
const BASE = 'http://127.0.0.1:' + PORT;
const browser = await chromium.launch({ executablePath: bin, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1000, height: 700 } });
try {
  // Run several pages at once so all 80 entries stay within seconds. Each page gets its own
  // route handler, so a request is always checked against that page's own policy.
  const queue = ENTRIES.slice();
  const results = new Array(ENTRIES.length);
  let cursor = 0;
  async function worker() {
    while (cursor < queue.length) {
      const index = cursor++;
      const entry = queue[index];
      results[index] = await runEntry(context, BASE, entry, MANIFEST);
    }
  }
  await Promise.all(Array.from({ length: 5 }, () => worker()));
  for (let i = 0; i < ENTRIES.length; i++) {
    const entry = ENTRIES[i];
    const result = results[i];
    const detail = JSON.stringify({
      started: result.started,
      violations: result.violations.slice(0, 3),
      undeclared: result.undeclared.slice(0, 3),
      errors: result.pageErrors.slice(0, 2)
    });
    check(entry.name + ' runs its demo under its declared CSP and only requests allowed sources',
      result.ok, detail);
    if (process.env.CSP_DRIFT_DEBUG) {
      console.log('  debug ' + entry.name + ': ' + JSON.stringify({
        simulated: result.simulated.map((item) => item.type + ' ' + item.url),
        websockets: result.websockets,
        workers: result.requests.filter((item) => /\/sw\//.test(item.url)).map((item) => item.type + ' ' + item.url)
      }));
    }
  }

  // Negative check: an under-declared map policy must be caught by the same runtime monitor.
  const underDeclared = JSON.parse(JSON.stringify(MANIFEST));
  const mapEntry = underDeclared.plugins.find((entry) => entry.name === 'map');
  mapEntry.csp = {};
  activeManifest = underDeclared;
  const negative = await runEntry(context, BASE, mapEntry, underDeclared);
  activeManifest = MANIFEST;
  check('an under-declared map policy raises a CSP violation or undeclared request',
    !negative.ok && (negative.violations.length > 0 || negative.undeclared.length > 0),
    JSON.stringify({
      started: negative.started,
      violations: negative.violations.slice(0, 3),
      undeclared: negative.undeclared.slice(0, 3),
      errors: negative.pageErrors.slice(0, 2)
    }));
} finally {
  await context.close().catch(() => {});
  await browser.close();
  server.close();
}

console.log(ok + '/' + total + ' plugin CSP drift checks pass');
process.exit(ok === total ? 0 : 1);
