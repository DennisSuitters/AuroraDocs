// The pre-1.0 plugin names still resolve.
//
// Four plugins were renamed from camelCase to kebab-case. A page that kept the old name must not
// fail silently: the loader maps the alias, warns, and loads the modern file. This check keeps the
// three copies of that map — the manifest, the registry and the loader's own fallback — in step,
// and fails when an alias points at a plugin that does not exist or collides with a real name.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || !detail ? '' : '  ' + String(detail).slice(0, 300)));
};

const manifest = JSON.parse(read('plugins/manifest.json'));
const registry = JSON.parse(read('plugins/registry.json'));
const names = new Set((manifest.modules || []).concat(manifest.plugins || []).map((entry) => entry.name));
const aliases = manifest.aliases || {};

check('the manifest declares the renamed plugin names', Object.keys(aliases).length >= 4,
  JSON.stringify(aliases));
const renamed = Object.keys(aliases).filter((key) => names.has(key));
check('no alias is also a current plugin name', renamed.length === 0, renamed.join(', '));
const dangling = Object.entries(aliases).filter(([, value]) => !names.has(value)).map(([key, value]) => key + ' -> ' + value);
check('every alias points at a shipped plugin', dangling.length === 0, dangling.join(', '));
const selfAliases = Object.entries(aliases).filter(([key, value]) => key === value);
check('no alias points at itself', selfAliases.length === 0, selfAliases.map(([key]) => key).join(', '));

check('the registry carries the same alias map', JSON.stringify(registry.aliases) === JSON.stringify(aliases),
  'registry: ' + JSON.stringify(registry.aliases));

// The loader keeps a small copy for the `plugins: ['codeLang']` path, which never fetches the
// manifest. It has to agree with the manifest or the two paths would resolve differently.
const loader = read('js/auroradocs.js');
const block = /var LEGACY_PLUGIN_NAMES = \{([\s\S]*?)\};/.exec(loader);
const loaderAliases = {};
if (block) {
  for (const m of block[1].matchAll(/([A-Za-z0-9]+):\s*'([^']+)'/g)) loaderAliases[m[1]] = m[2];
}
check('the loader fallback matches the manifest aliases', JSON.stringify(loaderAliases) === JSON.stringify(aliases),
  'loader: ' + JSON.stringify(loaderAliases));

check('the plugin reference documents the alias behaviour',
  /aliases/.test(read('docs/PLUGIN-REFERENCE.md'))
    && /loadPlugins\(\['codeLang'\]\)/.test(read('docs/PLUGIN-REFERENCE.md')));
check('the migration guide names the old plugin names',
  /themeSelect/.test(read('docs/MIGRATING.md')) && /google-fonts/.test(read('docs/MIGRATING.md')));

console.log(ok + '/' + total + ' plugin alias checks pass');
process.exit(ok === total ? 0 : 1);
