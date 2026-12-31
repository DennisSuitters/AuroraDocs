// A consumer's build, from the tarball the registry would serve.
//
// test/package-install.mjs proves every `exports` subpath resolves inside the tarball. That is not
// the same as an app building: a bundler follows `import`/`require`, reads `sideEffects`, resolves
// CSS, and a custom element loads a second file that expects a global. Each of those failed
// silently before this check. It packs, extracts into a clean project, bundles an ESM consumer with
// esbuild, loads the element through plain script tags, imports the server renderer in Node, and
// drives the result in Chromium.
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
import { build } from 'esbuild';
import { launchBrowser, freshPage } from './helpers/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ad-consumer-'));
const app = path.join(tmp, 'app');
let server = null;
let browser = null;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8',
};

function serve(root) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
      const file = path.resolve(root, rel);
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end('not found'); return;
      }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

try {
  // 1. The package as npm would publish it, extracted into a clean project's node_modules.
  const out = execFileSync('npm', ['pack', '--pack-destination', tmp, '--json'], { cwd: ROOT, encoding: 'utf8' });
  const tarball = path.join(tmp, JSON.parse(out)[0].filename);
  check('npm pack produces a tarball', fs.existsSync(tarball));

  const pkgDir = path.join(app, 'node_modules', 'auroradocs');
  fs.mkdirSync(pkgDir, { recursive: true });
  // The tarball's top folder is package/; stripping it makes pkgDir the package root, so Node's
  // resolver reads the shipped package.json and exports exactly as it would after `npm install`.
  execFileSync('tar', ['-xzf', tarball, '-C', pkgDir, '--strip-components=1']);
  check('the tarball extracts into node_modules/auroradocs',
    fs.existsSync(path.join(pkgDir, 'dist', 'auroradocs.esm.js')));

  fs.mkdirSync(path.join(app, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: 'consumer', private: true, type: 'module' }, null, 2));

  // 2. An ESM consumer: `import AuroraDocs from 'auroradocs'` plus the stylesheet.
  fs.writeFileSync(path.join(app, 'main.mjs'), [
    "import AuroraDocs from 'auroradocs';",
    "import 'auroradocs/dist/auroradocs.min.css';",
    "const host = document.createElement('div');",
    "host.id = 'host';",
    "document.body.appendChild(host);",
    "AuroraDocs.create(host, { initialContent: '<p>From the bundle</p>' })",
    "  .then((ed) => { window.__ed = ed; document.body.dataset.ready = '1'; })",
    "  .catch((err) => { document.body.dataset.error = String(err && err.message || err); });",
    '',
  ].join('\n'));

  const result = await build({
    entryPoints: [path.join(app, 'main.mjs')],
    bundle: true, format: 'iife', outfile: path.join(app, 'dist', 'bundle.js'),
    absWorkingDir: app, logLevel: 'silent', metafile: true, loader: { '.css': 'css' },
  });
  const inputs = Object.keys(Object.values(result.metafile.outputs)[0].inputs);
  check('the consumer bundle builds', fs.existsSync(path.join(app, 'dist', 'bundle.js')));
  check('the bundle follows the ESM entry, not the UMD file', inputs.some((f) => f.endsWith('dist/auroradocs.esm.js')),
    inputs.filter((f) => f.includes('auroradocs')).slice(0, 3).join(', '));
  check('the bundle includes one copy of the core', inputs.filter((f) => /auroradocs\.(esm\.)?js$/.test(f)).length === 1);
  check('the stylesheet is emitted beside the bundle', fs.existsSync(path.join(app, 'dist', 'bundle.css')));

  // 2a. The unminified package stylesheet, which imports the toast stylesheet beside it.
  fs.writeFileSync(path.join(app, 'plain.css'), "@import 'auroradocs/css/auroradocs.css';\n");
  await build({
    entryPoints: [path.join(app, 'plain.css')], bundle: true,
    outfile: path.join(app, 'dist', 'plain.css'), absWorkingDir: app, logLevel: 'silent',
  });
  const plainCss = fs.existsSync(path.join(app, 'dist', 'plain.css'))
    ? fs.readFileSync(path.join(app, 'dist', 'plain.css'), 'utf8') : '';
  check('the unminified package stylesheet bundles its toast styles',
    plainCss.includes('.aurora-toast') && plainCss.includes('--aurora-toast-bg-ok'),
    plainCss.slice(0, 120));

  // 2b. The same package through ES module plugin twins: no script tags, one core.
  fs.writeFileSync(path.join(app, 'esm-plugins.mjs'), [
    "import AuroraDocs from 'auroradocs';",
    "import 'auroradocs/plugins/mention/esm';",
    "import 'auroradocs/plugins/footnotes/esm';",
    "const host = document.createElement('div');",
    "host.id = 'esm-host';",
    "document.body.appendChild(host);",
    "AuroraDocs.create(host, { plugins: ['mention', 'footnotes'], initialContent: '<p>Plugins</p>' })",
    "  .then((ed) => { document.body.dataset.plugins = ['mention', 'footnotes'].filter((n) => ed.getPlugin(n)).join(','); })",
    "  .catch((err) => { document.body.dataset.pluginError = String(err && err.message || err); });",
    '',
  ].join('\n'));

  const pluginBuild = await build({
    entryPoints: [path.join(app, 'esm-plugins.mjs')],
    bundle: true, format: 'iife', outfile: path.join(app, 'dist', 'esm-plugins.js'),
    absWorkingDir: app, logLevel: 'silent', metafile: true,
  });
  const pluginInputs = Object.keys(Object.values(pluginBuild.metafile.outputs)[0].inputs);
  check('an app importing plugin twins builds', fs.existsSync(path.join(app, 'dist', 'esm-plugins.js')));
  check('the plugin bundle has one copy of the core',
    pluginInputs.filter((f) => /auroradocs\.(esm\.)?js$/.test(f)).length === 1,
    pluginInputs.filter((f) => f.includes('auroradocs')).slice(0, 4).join(', '));
  check('the plugin twins resolve to the classic plugin scripts', ['mention', 'footnotes'].every((n) =>
    pluginInputs.some((f) => f.endsWith('plugins/' + n + '/aurora-' + n + '.js'))),
    pluginInputs.filter((f) => f.includes('plugins/')).slice(0, 4).join(', '));

  // 2c. Lazy chunks in a bundle: explicit URLs load the builder and email dialogs.
  fs.writeFileSync(path.join(app, 'esm-chunks.mjs'), [
    "import AuroraDocs from 'auroradocs';",
    "import 'auroradocs/plugins/forms/esm';",
    "import 'auroradocs/plugins/templates/esm';",
    "const host = document.createElement('div');",
    "host.id = 'chunks-host';",
    "document.body.appendChild(host);",
    "AuroraDocs.create(host, {",
    "  plugins: ['forms', 'templates'],",
    "  pluginOptions: {",
    "    forms: { builderUrl: '/node_modules/auroradocs/plugins/forms/forms-builder.js' },",
    "    templates: { emailUrl: '/node_modules/auroradocs/plugins/templates/templates-email.js' }",
    "  },",
    "  initialContent: '<div class=\"ad-email\"><p>Mail</p></div><p>Tail</p>'",
    "}).then((ed) => { window.__chunkEd = ed; document.body.dataset.chunks = 'ready'; })",
    "  .catch((err) => { document.body.dataset.chunkError = String(err && err.message || err); });",
    '',
  ].join('\n'));
  await build({
    entryPoints: [path.join(app, 'esm-chunks.mjs')],
    bundle: true, format: 'iife', outfile: path.join(app, 'dist', 'esm-chunks.js'),
    absWorkingDir: app, logLevel: 'silent',
  });

  fs.writeFileSync(path.join(app, 'index.html'), [
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>consumer</title>',
    '<link rel="stylesheet" href="/dist/bundle.css"></head><body>',
    '<div id="host"></div>',
    '<script src="/dist/bundle.js"></script>',
    '</body></html>',
  ].join(''));

  fs.writeFileSync(path.join(app, 'chunks.html'), [
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>bundle chunks</title>',
    '<link rel="stylesheet" href="/node_modules/auroradocs/dist/auroradocs.min.css"></head><body>',
    '<script src="/dist/esm-chunks.js"></script>',
    '</body></html>',
  ].join(''));

  fs.writeFileSync(path.join(app, 'plugins.html'), [
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>esm plugins</title></head><body>',
    '<script src="/dist/esm-plugins.js"></script>',
    '</body></html>',
  ].join(''));

  // 3. A page that uses the custom element the documented way: core and adapter as scripts.
  fs.writeFileSync(path.join(app, 'element.html'), [
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>element</title>',
    '<link rel="stylesheet" href="/node_modules/auroradocs/dist/auroradocs.min.css"></head><body>',
    '<aurora-docs id="doc" content="<p>Element content</p>"></aurora-docs>',
    '<script src="/node_modules/auroradocs/dist/auroradocs.min.js"></script>',
    '<script src="/node_modules/auroradocs/adapters/element.js"></script>',
    '</body></html>',
  ].join(''));

  const { srv, port } = await serve(app);
  server = srv;
  const BASE = 'http://127.0.0.1:' + port;

  browser = await launchBrowser();
  const { context, page } = await freshPage(browser);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + '/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.dataset.ready || document.body.dataset.error, null, { timeout: 15000 })
    .catch(() => {});
  const state = await page.evaluate(() => ({
    ready: document.body.dataset.ready === '1',
    error: document.body.dataset.error || null,
    mounted: !!document.querySelector('#host [data-aurora-instance]'),
    html: window.__ed ? window.__ed.getHTML() : '',
    toolbarDisplay: (() => {
      const bar = document.querySelector('.aurora-toolbar');
      return bar ? getComputedStyle(bar).display : null;
    })(),
  }));
  check('the bundled consumer creates an editor', state.ready, state.error || '');
  check('the editor is mounted in the page', state.mounted);
  check('the editor renders its initial content', /From the bundle/.test(state.html));
  check('the imported stylesheet applies', state.toolbarDisplay === 'flex', String(state.toolbarDisplay));
  check('the bundled page has no script errors', errors.length === 0, errors.slice(0, 2).join(' | '));

  // 3b. The ES module plugins, in a page with no script tags for them.
  const pluginsPage = await context.newPage();
  const pluginErrors = [];
  pluginsPage.on('pageerror', (e) => pluginErrors.push(e.message));
  await pluginsPage.goto(BASE + '/plugins.html', { waitUntil: 'load' });
  await pluginsPage.waitForFunction(() => document.body.dataset.plugins || document.body.dataset.pluginError, null, { timeout: 15000 })
    .catch(() => {});
  const pluginState = await pluginsPage.evaluate(() => ({
    loaded: document.body.dataset.plugins || '',
    error: document.body.dataset.pluginError || null,
    mounted: !!document.querySelector('#esm-host [data-aurora-instance]'),
  }));
  check('the ES module twins register both plugins', pluginState.loaded === 'mention,footnotes',
    pluginState.error || pluginState.loaded);
  check('the ES module page creates an editor', pluginState.mounted);
  check('the ES module page has no script errors', pluginErrors.length === 0, pluginErrors.slice(0, 2).join(' | '));
  await pluginsPage.close();

  // 3c. A bundle with lazy chunks: explicit chunk URLs load both dialogs.
  const chunksPage = await context.newPage();
  const chunkErrors = [];
  chunksPage.on('pageerror', (e) => chunkErrors.push(e.message));
  await chunksPage.goto(BASE + '/chunks.html', { waitUntil: 'load' });
  await chunksPage.waitForFunction(() => document.body.dataset.chunks || document.body.dataset.chunkError,
    null, { timeout: 15000 }).catch(() => {});
  const chunkState = await chunksPage.evaluate(async () => {
    if (!window.__chunkEd) return { error: document.body.dataset.chunkError || 'no editor' };
    const ed = window.__chunkEd;
    const opened = await ed.getPlugin('forms').openBuilder();
    await new Promise((r) => setTimeout(r, 250));
    const builder = !!document.querySelector('.aurora-dialog[data-modal="forms"] .ad-form-builder');
    ed.closeModals();
    await new Promise((r) => setTimeout(r, 350));
    ed.exec('templatesEmailExport');
    await new Promise((r) => setTimeout(r, 300));
    const email = !!document.querySelector('.aurora-dialog[data-modal="templates-email"] .aurora-tpl-email-options');
    const scripts = [...document.querySelectorAll('script[src]')].map((s) => s.getAttribute('src'))
      .filter((s) => /forms-builder|templates-email/.test(s));
    return { opened, builder, email, scripts };
  });
  check('a bundle with explicit chunk URLs opens the forms builder and email dialog',
    chunkState.opened === true && chunkState.builder && chunkState.email
      && chunkState.scripts.length === 2
      && chunkState.scripts.some((s) => /\/plugins\/forms\/forms-builder\.js\?v=/.test(s))
      && chunkState.scripts.some((s) => /\/plugins\/templates\/templates-email\.js\?v=/.test(s)),
    JSON.stringify(chunkState));
  check('the bundled chunk page has no script errors', chunkErrors.length === 0,
    chunkErrors.slice(0, 2).join(' | '));
  await chunksPage.close();

  // 4. The custom element, loaded the way its documentation shows.
  const elementPage = await context.newPage();
  const elementErrors = [];
  elementPage.on('pageerror', (e) => elementErrors.push(e.message));
  await elementPage.goto(BASE + '/element.html', { waitUntil: 'load' });
  const element = await elementPage.evaluate(async () => {
    const el = document.getElementById('doc');
    if (!el || !el.ready) return { registered: false };
    const ed = await el.ready;
    const before = el.getHTML ? el.getHTML() : '';
    el.value = '<p>Changed</p>';
    return { registered: true, before, after: el.getHTML(), hasEditor: !!ed };
  }).catch((err) => ({ error: String(err.message || err) }));
  check('the custom element registers from the installed adapter', element.registered === true, JSON.stringify(element).slice(0, 160));
  check('the element seeds from its content attribute', /Element content/.test(element.before || ''), element.before);
  check('the element accepts a new value', /Changed/.test(element.after || ''), element.after);
  check('the element page has no script errors', elementErrors.length === 0, elementErrors.slice(0, 2).join(' | '));
  await elementPage.close();
  await context.close();

  // 5. The server renderer, imported from the installed package in plain Node.
  const serverOut = execFileSync(process.execPath, ['--input-type=module', '-e', [
    "import { render } from 'auroradocs/server/render';",
    "const r = render('<p onclick=\"alert(1)\">ok</p><script>bad()</script>');",
    "process.stdout.write(JSON.stringify(r));",
  ].join('\n')], { cwd: app, encoding: 'utf8' });
  const rendered = JSON.parse(serverOut);
  check('server/render.mjs imports from the installed package', typeof rendered.html === 'string');
  check('the server renderer applies the policy', /ok/.test(rendered.html) && !/onclick|<script/i.test(rendered.html), rendered.html);

  // The same file through `require`. Node 22.12+ can load an ES module from require(); older
  // releases refuse with ERR_REQUIRE_ESM. Either is acceptable, but a confusing path error is not.
  let requireResult = '';
  let requireError = '';
  try {
    requireResult = execFileSync(process.execPath,
      ['--input-type=commonjs', '-e', "const m=require('auroradocs/server/render');process.stdout.write(typeof m.render)"],
      { cwd: app, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    requireError = String(err.stderr || err.message);
  }
  check('require() resolves the renderer, or says why it cannot',
    requireResult === 'function' || /ERR_REQUIRE_ESM|require\(\) of ES Module/i.test(requireError),
    requireError ? requireError.split('\n')[0] : 'resolved to ' + requireResult);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server) await new Promise((r) => server.close(r));
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('\n' + ok + '/' + total + ' consumer-build checks pass');
process.exit(ok === total ? 0 : 1);
