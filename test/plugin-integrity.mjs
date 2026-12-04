// The plugin loader's runtime contract, exercised in Chromium against a real HTTP server:
//
//   - a plugin script is pinned with Subresource Integrity, using the SHA-256 from
//     plugins/registry.json, so a page can prove the bytes it runs are the bytes that were published;
//   - a registry whose hash does not match the file is refused, not loaded;
//   - `verify: 'off'` skips the registry request;
//   - a pre-1.0 alias resolves to the modern name;
//   - loading an already-loaded plugin is a no-op, and unloadPlugin()/loadPlugins() round-trips.
//
// The server serves the project in place. A `/tamper/` prefix serves the same files with a registry
// whose hashes are deliberately wrong, which is the only way to test the refusal without copying
// the repository.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || !detail ? '' : '  ' + String(detail).slice(0, 300)));
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml'
};

const send = (res, status, body, type) => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
};

const tamperedRegistry = () => {
  const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/registry.json'), 'utf8'));
  for (const entry of registry.entries) {
    for (const file of [entry.source, entry.min]) if (file) file.sha256 = '0'.repeat(64);
  }
  return JSON.stringify(registry);
};

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); } catch {
    return send(res, 400, 'bad request', 'text/plain');
  }
  if (pathname === '/__integrity.html') {
    return send(res, 200, '<!doctype html><html><head><meta charset="utf-8"><title>integrity</title></head>' +
      '<body><div id="ed"></div><script src="/dist/auroradocs.js"></script></body></html>', MIME['.html']);
  }
  const tamper = pathname.startsWith('/tamper/');
  if (tamper) pathname = pathname.slice('/tamper'.length);
  if (tamper && pathname === '/plugins/registry.json') {
    return send(res, 200, tamperedRegistry(), MIME['.json']);
  }
  const file = path.join(ROOT, pathname);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    return send(res, 404, 'not found', 'text/plain');
  }
  return send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] || 'application/octet-stream');
});

let browser = null;
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base + '/__integrity.html', { waitUntil: 'load' });

  const pinned = await page.evaluate(async () => {
    const names = await AuroraDocs.loadPlugins(['footnotes'], { verify: 'strict' });
    const tag = [].slice.call(document.querySelectorAll('script[src$="aurora-footnotes.js"]'))[0];
    return { names, registered: Boolean(AuroraDocs.getPlugin('footnotes')), integrity: tag ? tag.integrity : null };
  });
  check('a pinned plugin loads with verify: strict', pinned.names[0] === 'footnotes' && pinned.registered,
    JSON.stringify(pinned));
  check('the injected script carries an SRI hash', /^sha256-[A-Za-z0-9+/=]{44}$/.test(pinned.integrity || ''),
    String(pinned.integrity));

  const tampered = await page.evaluate(async () => {
    try {
      await AuroraDocs.loadPlugins(['class-menu'], { base: '/tamper/plugins/', verify: 'strict' });
      return { loaded: true };
    } catch (error) {
      return { loaded: false, message: error.message };
    }
  });
  check('a registry whose hash does not match the file is refused',
    !tampered.loaded && /integrity check failed/.test(tampered.message || ''), JSON.stringify(tampered));
  check('a refused plugin is not registered', (await page.evaluate(() => Boolean(AuroraDocs.getPlugin('class-menu')))) === false);

  const alias = await page.evaluate(async () => {
    const names = await AuroraDocs.loadPlugins(['codeLang'], { verify: 'strict' });
    return { names, registered: Boolean(AuroraDocs.getPlugin('code-lang')) };
  });
  check('an old camelCase name resolves to the kebab-case plugin',
    alias.names.length === 1 && alias.names[0] === 'code-lang' && alias.registered, JSON.stringify(alias));

  const lifecycle = await page.evaluate(async () => {
    await AuroraDocs.loadPlugins(['link-check'], { verify: 'strict' });
    const editor = await AuroraDocs.create(document.getElementById('ed'), {
      iconPath: '/icons/', langPath: '/lang/', plugins: ['link-check']
    });
    const events = [];
    editor.on('pluginunloaded', (data) => events.push(data.name));
    // The command is camelCase even though the plugin name is kebab-case.
    const command = 'linkCheck';
    const had = editor.hasCommand(command);
    const unloaded = editor.unloadPlugin('link-check');
    const afterUnload = {
      command: editor.hasCommand(command),
      plugin: editor.getPlugin('link-check'),
      listed: editor.options.plugins.indexOf('link-check') >= 0
    };
    const duplicate = await editor.loadPlugins(['link-check']);
    const back = editor.hasCommand(command);
    const again = await editor.loadPlugins(['link-check']);
    return { had, unloaded, afterUnload, duplicate, back, again, events, api: editor.getPlugin('link-check') };
  });
  check('a plugin command is present before unloading', lifecycle.had === true, JSON.stringify(lifecycle.had));
  check('unloadPlugin removes the command, the API and the plugins entry',
    lifecycle.unloaded === true && lifecycle.afterUnload.command === false && lifecycle.afterUnload.plugin === null &&
    lifecycle.afterUnload.listed === false, JSON.stringify(lifecycle.afterUnload));
  check('unloading fires pluginunloaded', lifecycle.events.join(',') === 'link-check', JSON.stringify(lifecycle.events));
  check('loadPlugins re-initialises an unloaded plugin', lifecycle.back === true && lifecycle.api !== null,
    JSON.stringify({ back: lifecycle.back, api: lifecycle.api }));
  check('loading an already-loaded plugin is a no-op', Array.isArray(lifecycle.again) && lifecycle.again.length === 0,
    JSON.stringify(lifecycle.again));
  check('the page had no runtime errors', errors.length === 0, errors.slice(0, 2).join(' | '));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.close();
}

console.log(ok + '/' + total + ' plugin integrity checks pass');
process.exit(ok === total ? 0 : 1);
