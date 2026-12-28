// Plugin API type contract: every plugin in the manifest returns a public API object from
// getPlugin(name), and index.d.ts must name every one of those methods and properties, and no
// others. The declarations are also checked for dead overloads or orphaned interfaces, and each
// member declared as a method must be a function at runtime.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 800) : ''));
};

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/manifest.json'), 'utf8'));
const plugins = manifest.plugins || [];
const ids = plugins.map((p) => p.name);
const dts = fs.readFileSync(path.join(ROOT, 'index.d.ts'), 'utf8');

/** The text of `export interface Name { ... }`, matched by braces. */
function interfaceBlock(name) {
  const start = dts.indexOf('export interface ' + name + ' {');
  if (start < 0) return null;
  let depth = 0;
  for (let i = dts.indexOf('{', start); i < dts.length; i++) {
    if (dts[i] === '{') depth++;
    else if (dts[i] === '}' && --depth === 0) return dts.slice(start, i + 1);
  }
  return null;
}

/** Declared members of an interface: { methods: string[], properties: string[] }. */
function membersOf(block) {
  const methods = [], properties = [];
  for (const line of block.split('\n')) {
    const m = /^ {2}(readonly\s+)?([A-Za-z_$][\w$]*)(\?)?\s*([(:])/.exec(line);
    if (!m) continue;
    if (m[4] === '(') methods.push(m[2]);
    else properties.push(m[2]);
  }
  return { methods: [...new Set(methods)], properties: [...new Set(properties)] };
}

const overloads = {};
for (const m of dts.matchAll(/getPlugin\(name: '([^']+)'\): (\w+);/g)) overloads[m[1]] = m[2];
const declaredInterfaces = [...new Set([...dts.matchAll(/export interface (Aurora\w+PluginApi) \{/g)].map((m) => m[1]))];

const missingOverload = ids.filter((id) => !overloads[id]);
check('every manifest plugin has a typed getPlugin() overload in index.d.ts',
  missingOverload.length === 0, missingOverload.join(', '));
const missingInterface = ids.filter((id) => overloads[id] && !interfaceBlock(overloads[id]));
check('every plugin overload names an interface that exists',
  missingInterface.length === 0, missingInterface.map((id) => id + ' -> ' + overloads[id]).join(', '));
const unknownOverload = Object.keys(overloads).filter((id) => !ids.includes(id));
check('no getPlugin() overload names a plugin that is not in the manifest',
  unknownOverload.length === 0, unknownOverload.join(', '));
const unusedInterface = declaredInterfaces.filter((name) => !Object.values(overloads).includes(name));
check('no Aurora*PluginApi interface is left without a getPlugin() overload',
  unusedInterface.length === 0, unusedInterface.join(', '));
const moduleNames = (manifest.modules || []).map((m) => m.name).filter(Boolean);
const typedModules = moduleNames.filter((name) => overloads[name]);
check('helper modules are not declared as editor plugins', typedModules.length === 0, typedModules.join(', '));

// Load every plugin from the manifest, exactly as a page using all of them does.
const tags = (manifest.modules || []).map((m) => `<script src="/plugins/${m.file}"></script>`)
  .concat(plugins.map((p) => `<script src="/plugins/${p.file}"></script>`)).join('\n');
const pageFile = path.join(ROOT, '_plugin-api-types-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>plugin api types</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="a"></div>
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
${tags}
<script>
window.pluginIds = ${JSON.stringify(ids)};
window.ready = AuroraDocs.create('#a', { id: 'api-types', iconPath: '/icons/', langPath: '/lang/', plugins: window.pluginIds })
  .then(function (ed) { window.ed = ed; return true; });
</script></body></html>`);

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--ignore-certificate-errors']
});
const errs = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + '/_plugin-api-types-test.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.ready, null, { timeout: 30000 });
  await page.evaluate(() => window.ready);
  await page.waitForTimeout(400);
  const runtime = await page.evaluate((names) => {
    const out = {};
    for (const name of names) {
      const api = window.ed.getPlugin(name);
      const keys = {}, kinds = {};
      if (api && typeof api === 'object') {
        for (const key of Object.keys(api)) {
          keys[key] = true;
          kinds[key] = typeof api[key];
        }
      }
      out[name] = { keys: Object.keys(keys), kinds };
    }
    return out;
  }, ids);

  const emptyApis = ids.filter((id) => !runtime[id] || runtime[id].keys.length === 0);
  check('every manifest plugin returns a non-empty API object', emptyApis.length === 0, emptyApis.join(', '));

  const missingDecl = [], extraDecl = [], wrongKind = [];
  for (const id of ids) {
    const iface = overloads[id];
    const block = iface && interfaceBlock(iface);
    if (!block || !runtime[id]) continue;
    const declared = membersOf(block);
    const declaredNames = declared.methods.concat(declared.properties);
    const runtimeKeys = runtime[id].keys.filter((k) => !k.startsWith('_'));
    const missing = runtimeKeys.filter((k) => !declaredNames.includes(k));
    const extra = declaredNames.filter((k) => !runtime[id].keys.includes(k));
    if (missing.length) missingDecl.push(id + ' (' + iface + '): ' + missing.join(', '));
    if (extra.length) extraDecl.push(id + ' (' + iface + '): ' + extra.join(', '));
    for (const method of declared.methods) {
      if (runtime[id].keys.includes(method) && runtime[id].kinds[method] !== 'function') {
        wrongKind.push(id + '.' + method + ' is declared as a method but is ' + runtime[id].kinds[method]);
      }
    }
  }
  check('every public runtime API member is declared in its interface',
    missingDecl.length === 0, missingDecl.slice(0, 8).join(' | '));
  check('every declared interface member exists on the runtime API object',
    extraDecl.length === 0, extraDecl.slice(0, 8).join(' | '));
  check('every member declared as a method is a function at runtime',
    wrongKind.length === 0, wrongKind.slice(0, 8).join(' | '));
  check('no page errors while loading the plugins', errs.length === 0, errs.slice(0, 3).join('; '));
} finally {
  await browser.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already removed */ }
}

console.log(ok + '/' + total + ' plugin API type checks pass');
process.exit(ok === total ? 0 : 1);
