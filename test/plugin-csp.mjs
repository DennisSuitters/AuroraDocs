// Each plugin declares the Content-Security-Policy sources it needs in plugins/manifest.json.
// This check proves the manifest metadata is complete and safe, the generated plugin reference
// table and examples/csp.html are current, and every distinct plugin policy profile still loads
// its plugin in Chromium without a CSP violation or a page error.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { chromePath } from './lib/browser.mjs';
import {
  validateManifest, validateCsp, policyForPlugin, policyForAll, BASE_CSP
} from '../scripts/plugin-csp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/manifest.json'), 'utf8'));
const entries = [...MANIFEST.modules, ...MANIFEST.plugins];
const byName = new Map(entries.map((entry) => [entry.name, entry]));

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || !detail ? '' : '  ' + String(detail).slice(0, 500)));
};

// --- metadata and generated files -------------------------------------------------------
const problems = validateManifest(MANIFEST);
check('every manifest entry declares valid CSP metadata', problems.length === 0, problems.slice(0, 5).join('; '));
check('every entry has its own csp object', entries.every((entry) => entry.csp && typeof entry.csp === 'object' && !Array.isArray(entry.csp)));

const bad = [
  ['unsafe-eval', { 'script-src': ["'unsafe-eval'"] }],
  ['unsafe-inline addition', { 'style-src': ["'unsafe-inline'"] }],
  ['wildcard host', { 'img-src': ['https://*.example.com'] }],
  ['unknown directive', { 'script-src-elem': ["'self'"] }],
  ['empty source list', { 'connect-src': [] }],
  ['array instead of object', ['https://example.com']],
  ['duplicate source', { 'img-src': ['https://example.com', 'https://example.com'] }],
  ['control character', { 'img-src': ['https://example.com/\u0001'] }]
];
for (const [label, value] of bad) {
  check('metadata validation rejects ' + label, validateCsp(value, 'test').length > 0, JSON.stringify(value));
}
check('metadata validation accepts a host, scheme, data and self source',
  validateCsp({ 'img-src': ['https://example.com', 'data:'], 'connect-src': ['wss:', "'self'"] }, 'test').length === 0);

const checkRun = spawnSync(process.execPath, [path.join(ROOT, 'scripts/plugin-csp.mjs'), '--check'], { encoding: 'utf8' });
check('the generated plugin CSP table and example policy are current',
  checkRun.status === 0, (checkRun.stderr || checkRun.stdout || '').trim());
const docsText = fs.readFileSync(path.join(ROOT, 'docs/PLUGIN-REFERENCE.md'), 'utf8');
const exampleText = fs.readFileSync(path.join(ROOT, 'examples/csp.html'), 'utf8');
check('the docs table names every plugin and module',
  entries.every((entry) => docsText.includes('| `' + entry.name + '` |')), 'docs/PLUGIN-REFERENCE.md');
const meta = /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(exampleText);
check('examples/csp.html carries the policy generated from every entry',
  Boolean(meta) && meta[1] === policyForAll(MANIFEST), meta ? meta[1] : 'meta tag missing');
check('examples/csp.html lists every plugin with additional sources as HTML code cells',
  entries.filter((entry) => Object.keys(entry.csp).length)
    .every((entry) => exampleText.includes('<td><code>' + entry.name + '</code></td>'))
    && !/<td>[^<]*`/.test(exampleText));

function needs(name, directive, source) {
  const policy = policyForPlugin(name, MANIFEST);
  const directiveText = policy.split('; ').find((part) => part.startsWith(directive + ' ')) || '';
  return directiveText.split(/\s+/).includes(source);
}
check('Google Fonts declares its style and font hosts',
  needs('google-fonts', 'style-src', 'https://fonts.googleapis.com')
    && needs('google-fonts', 'font-src', 'https://fonts.gstatic.com'));
check('Map declares its tile image host and search endpoint',
  needs('map', 'img-src', 'https://tile.openstreetmap.org')
    && needs('map', 'connect-src', 'https://nominatim.openstreetmap.org'));
check('Link checker allows remote link hosts', needs('link-check', 'connect-src', 'https:') && needs('link-check', 'connect-src', 'http:'));
check('Collaboration allows WebSocket endpoints', needs('collab', 'connect-src', 'ws:') && needs('collab', 'connect-src', 'wss:'));
check('Audio note allows data and blob audio playback',
  needs('audio-note', 'media-src', 'data:') && needs('audio-note', 'media-src', 'blob:'));
check('Offline declares the same-origin worker source', needs('offline', 'worker-src', "'self'"));
check('Office paste, Word and ebook export allow remote image reads',
  ['office-paste', 'docx', 'ebook-export'].every((name) => needs(name, 'connect-src', 'https:') && needs(name, 'connect-src', 'data:')));
check('the base policy keeps scripts same-origin only',
  BASE_CSP['script-src'].join(' ') === "'self'" && BASE_CSP['object-src'].join(' ') === "'none'");

// Each distinct policy profile, represented by the first plugin that needs it.
const profiles = new Map();
for (const entry of MANIFEST.plugins) {
  const policy = policyForPlugin(entry.name, MANIFEST);
  if (!profiles.has(policy)) profiles.set(policy, entry.name);
}
check('the manifest defines several distinct CSP profiles', profiles.size >= 6, profiles.size + ' profiles');

// --- the browser ------------------------------------------------------------------------
const bin = chromePath();
if (!fs.existsSync(bin)) {
  console.log('SKIP  browser plugin CSP profiles (Chromium is not installed at ' + bin + ')');
} else {
  const TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png'
  };
  function htmlFor(name) {
    const entry = byName.get(name);
    const wanted = new Set();
    const add = (key) => {
      if (wanted.has(key)) return;
      const item = byName.get(key);
      if (!item) return;
      wanted.add(key);
      for (const dep of item.requires || []) add(dep);
    };
    add(name);
    const scripts = ['/dist/auroradocs.min.js'].concat(
      entries.filter((item) => wanted.has(item.name)).map((item) => '/plugins/' + item.file)
    );
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>plugin csp</title>'
      + '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head>'
      + '<body><div id="host"><p>Start</p></div>'
      + scripts.map((src) => '<script src="' + src + '"></script>').join('')
      + '</body></html>';
  }
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/__plugin-csp.html') {
      const name = url.searchParams.get('plugin') || '';
      if (!byName.has(name) || !byName.get(name).file) {
        res.writeHead(404).end('not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': policyForPlugin(name, MANIFEST)
      });
      res.end(htmlFor(name));
      return;
    }
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const file = path.resolve(ROOT, rel);
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404).end('not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const browser = await chromium.launch({ executablePath: bin, args: ['--no-sandbox'] });
  try {
    for (const [policy, name] of profiles) {
      const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.addInitScript(() => {
        window.__csp = [];
        document.addEventListener('securitypolicyviolation', (event) => {
          window.__csp.push(event.violatedDirective + ' ' + (event.blockedURI || ''));
        });
      });
      await page.goto('http://127.0.0.1:' + port + '/__plugin-csp.html?plugin=' + encodeURIComponent(name), { waitUntil: 'load' });
      const result = await page.evaluate(async (pluginName) => {
        const editor = await AuroraDocs.create('#host', {
          initialContent: '<p>Profile</p>', iconPath: '/icons/', langPath: '/lang/', plugins: [pluginName]
        });
        window.__editor = editor;
        if (pluginName === 'google-fonts') {
          const link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = 'https://fonts.googleapis.com/css2?family=Roboto';
          document.head.appendChild(link);
        } else if (pluginName === 'map') {
          const tile = new Image();
          tile.src = 'https://tile.openstreetmap.org/0/0/0.png';
          fetch('https://nominatim.openstreetmap.org/search?format=json&q=test', { mode: 'no-cors' }).catch(() => {});
        } else if (pluginName === 'link-check') {
          fetch('https://example.com/', { mode: 'no-cors' }).catch(() => {});
        } else if (pluginName === 'collab') {
          try { new WebSocket('wss://127.0.0.1:9'); } catch (e) { /* refused or blocked */ }
        } else if (pluginName === 'audio-note') {
          const audio = document.createElement('audio');
          audio.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=';
          audio.load();
          document.body.appendChild(audio);
        } else if (['office-paste', 'docx', 'ebook-export'].includes(pluginName)) {
          fetch('https://example.com/', { mode: 'no-cors' }).catch(() => {});
        }
        await new Promise((resolve) => setTimeout(resolve, 150));
        return { violations: window.__csp.slice(), ready: Boolean(editor && editor.root), plugins: editor.plugins ? editor.plugins.length : null };
      }, name);
      await page.waitForTimeout(150);
      const violations = await page.evaluate(() => window.__csp.slice());
      check('browser: ' + name + ' starts under its generated CSP profile',
        result.ready && errors.length === 0 && violations.length === 0,
        JSON.stringify({ errors, violations, policy }));
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
}

console.log(ok + '/' + total + ' plugin CSP checks pass');
process.exit(ok === total ? 0 : 1);
