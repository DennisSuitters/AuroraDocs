// plugins/manifest.json must describe the folder exactly: one entry per plugin file, no
// orphan entries, resolvable dependencies, and a load order that puts a dependency first.
// It also checks the demo page's script order, and that every plugin has a minified twin.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pluginFiles } from '../scripts/plugin-files.mjs';
import { minPluginPath } from '../scripts/plugin-paths.mjs';
import { GROUPS } from '../scripts/plugin-groups.mjs';
import { validateCsp, validateManifest } from '../scripts/plugin-csp.mjs';
import { validatePermissions } from '../scripts/plugin-permissions.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGINS = path.join(ROOT, 'plugins');
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

const manifest = JSON.parse(fs.readFileSync(path.join(PLUGINS, 'manifest.json'), 'utf8'));
const entries = [...manifest.modules, ...manifest.plugins];
const byName = new Map();
for (const e of entries) {
  if (byName.has(e.name)) console.log('  duplicate manifest name: ' + e.name);
  byName.set(e.name, e);
}
check('manifest names are unique', byName.size === entries.length, entries.length + ' entries');

// Only plugins/<folder>/aurora-*.js are shipped plugins. The skeleton (plugins/_template/plugin.js)
// is documentation for plugin authors and is deliberately not in the manifest.
const onDisk = pluginFiles(ROOT);
check('the plugin skeleton is present and not listed as a plugin',
  fs.existsSync(path.join(PLUGINS, '_template', 'plugin.js')) && !onDisk.some((f) => f.startsWith('_template/')));
const listed = entries.map(e => e.file).sort();
const missing = onDisk.filter(f => listed.indexOf(f) < 0);
const orphans = listed.filter(f => onDisk.indexOf(f) < 0);
check('every plugin file has a manifest entry', missing.length === 0, missing.join(', '));
check('every manifest entry has a file', orphans.length === 0, orphans.join(', '));
check('no manifest entry is listed twice', new Set(listed).size === listed.length);

// A plugin that reads files from a folder declares it as `content`; the folder must be real and
// hold the index the plugin fetches. The Blocks picker's library lives in another plugin's folder,
// so this is what keeps that arrangement honest.
const contentProblems = [];
for (const e of entries.filter((x) => x.content)) {
  if (/^\.\.|(?:^|\/)\.\.(?:\/|$)/.test(e.content)) contentProblems.push(e.name + ': content must stay inside plugins/');
  else if (!fs.existsSync(path.join(PLUGINS, e.content, 'index.json'))) {
    contentProblems.push(e.name + ' -> plugins/' + e.content + '/index.json is missing');
  }
}
check('every declared content folder has an index.json', contentProblems.length === 0, contentProblems.join('; '));

// The manifest is the source for the docs and the package, so its shape is checked, not only its
// file names. Each list is validated against its own definition in the schema — a module may not
// carry `requires`, `content` or `note` — and the required fields and patterns are read from the
// schema itself, so the file and this check cannot disagree about what an entry may hold.
const schema = JSON.parse(fs.readFileSync(path.join(PLUGINS, 'manifest.schema.json'), 'utf8'));
const shapeProblems = [];
const validateEntries = (list, def) => {
  const allowed = new Set(Object.keys(def.properties));
  const pattern = (name) => new RegExp(schema.$defs[name].pattern);
  for (const e of list) {
    const label = e.name || '(no name)';
    const unknown = Object.keys(e).filter((k) => !allowed.has(k));
    if (unknown.length) shapeProblems.push(label + ': field not allowed here: ' + unknown.join(', '));
    for (const field of def.required) {
      const value = e[field];
      if (field === 'csp') {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
          shapeProblems.push(label + ': csp must be an object mapping directives to sources');
        }
        continue;
      }
      const type = def.properties[field].type;
      if (type === 'array') {
        if (!Array.isArray(value) || value.some((v) => typeof v !== 'string')) {
          shapeProblems.push(label + ': ' + field + ' must be an array of names');
        }
      } else if (typeof value !== 'string' || !value.trim()) {
        shapeProblems.push(label + ': ' + field + ' must be a non-empty string');
      }
    }
    if (typeof e.name === 'string' && !pattern('name').test(e.name)) shapeProblems.push(label + ': not a valid name');
    if (typeof e.file === 'string' && !pattern('file').test(e.file)) {
      shapeProblems.push(label + ': ' + e.file + ' is not <folder>/aurora-<file>.js');
    }
    if (typeof e.file === 'string' && e.name !== path.basename(path.dirname(e.file))) {
      shapeProblems.push(label + ': file is not inside plugins/' + e.name + '/');
    }
    if (e.global !== undefined && (typeof e.global !== 'string' || !e.global.trim())) {
      shapeProblems.push(label + ': global must be a non-empty string');
    }
    if (e.content !== undefined &&
      (typeof e.content !== 'string' || !new RegExp(def.properties.content?.pattern || schema.$defs.plugin.properties.content.pattern).test(e.content))) {
      shapeProblems.push(label + ': content must be a folder under plugins/');
    }
    if (e.note !== undefined && (typeof e.note !== 'string' || !e.note.trim())) {
      shapeProblems.push(label + ': note must be a non-empty string');
    }
    if (e.csp !== undefined) shapeProblems.push(...validateCsp(e.csp, label));
    if (e.permissions !== undefined) shapeProblems.push(...validatePermissions(e.permissions, label));
  }
};
validateEntries(manifest.modules, schema.$defs.module);
validateEntries(manifest.plugins, schema.$defs.plugin);
check('modules and plugins match their own schema definitions', shapeProblems.length === 0, shapeProblems.join('; '));
check('the schema requires csp metadata for modules and plugins',
  schema.$defs.module.required.includes('csp') && schema.$defs.plugin.required.includes('csp')
    && Boolean(schema.$defs.csp) && Boolean(schema.$defs.cspSource),
  'schema $defs.csp');
check('the schema allows permissions metadata on modules and plugins',
  Boolean(schema.$defs.permissions)
    && Boolean(schema.$defs.module.properties.permissions) && Boolean(schema.$defs.plugin.properties.permissions),
  'schema $defs.permissions');
check('every manifest entry declares a permissions object',
  entries.every((e) => e.permissions && typeof e.permissions === 'object' && !Array.isArray(e.permissions)),
  entries.filter((e) => !e.permissions || typeof e.permissions !== 'object' || Array.isArray(e.permissions))
    .map((e) => e.name).join(', '));
const cspProblems = validateManifest(manifest);
check('every entry declares valid CSP metadata', cspProblems.length === 0, cspProblems.slice(0, 6).join('; '));

// A content folder's index is what the picker reads, so a file it names must exist beside it.
const contentIndexProblems = [];
for (const e of entries.filter((x) => x.content)) {
  const dir = path.join(PLUGINS, e.content);
  const indexPath = path.join(dir, 'index.json');
  if (!fs.existsSync(indexPath)) continue; // reported by the folder check above
  const media = e.name === 'media-library';
  let list;
  try { list = JSON.parse(fs.readFileSync(indexPath, 'utf8')); } catch { contentIndexProblems.push(e.content + '/index.json is not JSON'); continue; }
  if (!Array.isArray(list) || !list.length) { contentIndexProblems.push(e.content + '/index.json is not a non-empty array'); continue; }
  for (const item of list) {
    if (!item || typeof item.id !== 'string' || typeof item.name !== 'string') {
      contentIndexProblems.push(e.content + ': an entry has no id or name');
      continue;
    }
    if (media) {
      if (typeof item.src !== 'string' || /^[a-z]+:/i.test(item.src) || item.src.indexOf('..') >= 0
          || !fs.existsSync(path.join(dir, item.src))) {
        contentIndexProblems.push(e.content + '/' + item.id + ' -> ' + item.src + ' is missing or unsafe');
      }
      if (item.alt !== undefined && typeof item.alt !== 'string') {
        contentIndexProblems.push(e.content + '/' + item.id + ': alt must be a string');
      }
      continue;
    }
    if (typeof item.file !== 'string' || !fs.existsSync(path.join(dir, item.file))) {
      contentIndexProblems.push(e.content + '/' + item.id + ' -> ' + item.file + ' is missing');
    }
    for (const key of ['icon', 'thumb']) {
      if (item[key] && !fs.existsSync(path.join(dir, item[key]))) {
        contentIndexProblems.push(e.content + '/' + item.id + ' -> ' + item[key] + ' is missing');
      }
    }
    // A localised entry may name its own body; that file is as real as the English one.
    if (item.lang && typeof item.lang === 'object') {
      for (const code of Object.keys(item.lang)) {
        const v = item.lang[code];
        if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(code)) {
          contentIndexProblems.push(e.content + '/' + item.id + ': ' + code + ' is not a language subtag');
        }
        if (!v || typeof v !== 'object') { contentIndexProblems.push(e.content + '/' + item.id + ': lang.' + code + ' is not an object'); continue; }
        if (v.file && !fs.existsSync(path.join(dir, v.file))) {
          contentIndexProblems.push(e.content + '/' + item.id + ' -> lang.' + code + ' ' + v.file + ' is missing');
        }
      }
    }
  }
}
check('every content index entry points at a file that exists', contentIndexProblems.length === 0, contentIndexProblems.slice(0, 6).join('; '));

// A typo in a key is silently ignored by the picker, so the index entries are checked against the
// schema both the docs and the pickers describe, rather than against a list kept here.
const contentSchema = JSON.parse(fs.readFileSync(path.join(PLUGINS, 'content-index.schema.json'), 'utf8'));
const CONTENT_FIELDS = contentSchema.items.properties;
const CONTENT_KEYS = new Set(Object.keys(CONTENT_FIELDS));
const CONTENT_REQUIRED = contentSchema.items.required || [];
const contentShapeProblems = [];
for (const e of entries.filter((x) => x.content)) {
  const indexPath = path.join(PLUGINS, e.content, 'index.json');
  if (!fs.existsSync(indexPath)) continue;
  let list;
  try { list = JSON.parse(fs.readFileSync(indexPath, 'utf8')); } catch { continue; }
  if (!Array.isArray(list)) continue;
  const ids = new Set();
  const media = e.name === 'media-library';
  const MEDIA_KEYS = new Set(['id', 'name', 'src', 'alt', 'caption', 'width', 'height']);
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    if (media) {
      if (typeof item.id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(item.id)) {
        contentShapeProblems.push(e.content + '/index.json: a media entry has no simple id');
      } else if (ids.has(item.id)) {
        contentShapeProblems.push(e.content + '/index.json: duplicate id ' + item.id);
      } else ids.add(item.id);
      for (const key of Object.keys(item)) {
        if (!MEDIA_KEYS.has(key)) contentShapeProblems.push(e.content + '/' + item.id + ': unknown field ' + key);
      }
      continue;
    }
    const id = typeof item.id === 'string' ? item.id : '(no id)';
    for (const key of Object.keys(item)) {
      if (!CONTENT_KEYS.has(key)) contentShapeProblems.push(e.content + '/' + id + ': unknown field ' + key);
    }
    if (ids.has(id)) contentShapeProblems.push(e.content + ': duplicate id ' + id);
    ids.add(id);
    for (const key of CONTENT_REQUIRED) {
      if (typeof item[key] !== 'string' || !item[key]) contentShapeProblems.push(e.content + '/' + id + ': missing ' + key);
    }
    for (const key of Object.keys(CONTENT_FIELDS)) {
      const allowed = CONTENT_FIELDS[key].enum;
      if (item[key] !== undefined && allowed && allowed.indexOf(item[key]) < 0) {
        contentShapeProblems.push(e.content + '/' + id + ': ' + key + ' must be ' + allowed.join(' or '));
      }
    }
  }
}
check('content index entries use known fields, unique ids and a known mode', contentShapeProblems.length === 0,
  contentShapeProblems.slice(0, 6).join('; '));

// A content folder may keep its translations in `index.<lang>.json` beside the index, so the
// English list does not grow with every language. Each language entry names its own body, and that
// body has to fill the same placeholders as the English one: a dropped {{cta_url}} would silently
// remove a field from the German form.
const langProblems = [];
let langChecked = 0;
const placeholdersIn = (html) => [...new Set([...String(html).matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g)].map((m) => m[1]))].sort();
for (const e of entries.filter((x) => x.content)) {
  const dir = path.join(PLUGINS, e.content);
  const basePath = path.join(dir, 'index.json');
  if (!fs.existsSync(basePath)) continue;
  let base; try { base = JSON.parse(fs.readFileSync(basePath, 'utf8')); } catch { continue; }
  if (!Array.isArray(base)) continue;
  for (const name of fs.readdirSync(dir).filter((n) => /^index\.[a-z]{2,3}(?:-[a-z0-9]{2,8})?\.json$/.test(n))) {
    let map; try { map = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')); } catch { langProblems.push(e.content + '/' + name + ' is not JSON'); continue; }
    if (!map || typeof map !== 'object' || Array.isArray(map)) { langProblems.push(e.content + '/' + name + ' is not an object keyed by id'); continue; }
    for (const item of base) {
      const v = map[item.id];
      if (!v || typeof v !== 'object') { langProblems.push(e.content + '/' + name + ': ' + item.id + ' has no entry'); continue; }
      langChecked++;
      for (const key of Object.keys(v)) {
        if (['name', 'file', 'subject', 'preheader', 'thumb'].indexOf(key) < 0) langProblems.push(e.content + '/' + name + ': ' + item.id + ' has unknown field ' + key);
      }
      if (!v.name) langProblems.push(e.content + '/' + name + ': ' + item.id + ' has no name');
      for (const key of ['file', 'thumb']) {
        if (v[key] && !fs.existsSync(path.join(dir, v[key]))) langProblems.push(e.content + '/' + name + ': ' + item.id + ' -> ' + v[key] + ' is missing');
      }
      if (v.file) {
        const a = placeholdersIn(fs.readFileSync(path.join(dir, item.file), 'utf8')).join(',');
        const b = placeholdersIn(fs.readFileSync(path.join(dir, v.file), 'utf8')).join(',');
        if (a !== b) langProblems.push(e.content + '/' + name + ': ' + item.id + ' placeholders differ (' + a + ' vs ' + b + ')');
      }
    }
    for (const id of Object.keys(map)) {
      if (!base.some((x) => x && x.id === id)) langProblems.push(e.content + '/' + name + ': unknown id ' + id);
    }
  }
}
check('every language index covers every entry with matching placeholders', langProblems.length === 0,
  langProblems.slice(0, 8).join('; '));
check('the check reads a language index', langChecked >= 9, langChecked + ' translations');

// A dependency must be listed before the entry that needs it, because the files load in order.
let orderOk = true;
const problems = [];
entries.forEach((e, i) => {
  for (const dep of e.requires || []) {
    const at = entries.findIndex(x => x.name === dep);
    if (at < 0) { orderOk = false; problems.push(e.name + ' requires unknown ' + dep); }
    else if (at >= i) { orderOk = false; problems.push(e.name + ' needs ' + dep + ' earlier'); }
  }
});
check('dependencies exist and load earlier', orderOk, problems.join('; '));

// Each plugin entry really registers the plugin it claims, and a module provides its global.
const wrong = [];
for (const e of manifest.plugins) {
  const src = fs.readFileSync(path.join(PLUGINS, e.file), 'utf8');
  if (!/registerPlugin\s*\(/.test(src)) wrong.push(e.file + ': no registerPlugin');
  if (!new RegExp("name:\\s*'" + e.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'").test(src)) {
    wrong.push(e.file + ": no name: '" + e.name + "'");
  }
}
for (const e of manifest.modules) {
  const src = fs.readFileSync(path.join(PLUGINS, e.file), 'utf8');
  if (!src.includes(e.global)) wrong.push(e.file + ': no ' + e.global);
}
check('entries match what their files do', wrong.length === 0, wrong.join('; '));

// Minified twins exist, are current enough to be smaller, and are not listed as sources.
const twinProblems = [];
for (const e of entries) {
  const min = path.join(ROOT, minPluginPath(e.file));
  if (!fs.existsSync(min)) { twinProblems.push('missing ' + path.basename(min)); continue; }
  if (fs.statSync(min).size >= fs.statSync(path.join(PLUGINS, e.file)).size) twinProblems.push('not smaller: ' + path.basename(min));
}
check('every plugin has a smaller minified twin', twinProblems.length === 0, twinProblems.join(', '));

// index.html loads plugins by hand; its order must satisfy the same dependencies.
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
// The tags name the plugin's own folder: plugins/<name>/aurora-<name>.js
const files = [...html.matchAll(/<script src="(?:\.\.\/)?plugins\/([\w-]+\/aurora-[\w-]+)\.js"><\/script>/g)].map(m => m[1]);
const orderProblems = [];
files.forEach((file, i) => {
  const e = entries.find(x => x.file === file + '.js');
  if (!e) { orderProblems.push(file + '.js is not in the manifest'); return; }
  for (const dep of e.requires || []) {
    const depEntry = byName.get(dep);
    const depAt = files.indexOf(depEntry.file.replace(/\.js$/, ''));
    if (depAt < 0 || depAt > i) orderProblems.push(file + ' loads before ' + dep);
  }
});
check('index.html loads plugin dependencies first', orderProblems.length === 0, orderProblems.join('; '));
check('index.html loads every plugin in the manifest',
  manifest.plugins.every(p => files.includes(p.file.replace(/\.js$/, ''))),
  manifest.plugins.filter(p => !files.includes(p.file.replace(/\.js$/, ''))).map(p => p.file).join(', '));

// Lazy dialogs are chunks, not plugins: the main plugin loads one on first use, the full bundle
// inlines it, and neither the manifest nor the demo page may reference it as a plugin.
const CHUNKS = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'plugin-chunks.json'), 'utf8'));
const fullBundle = fs.readFileSync(path.join(ROOT, 'dist', 'auroradocs.full.js'), 'utf8');
for (const c of CHUNKS) {
  const chunkPath = path.join(PLUGINS, c.file);
  const chunkSize = fs.existsSync(chunkPath) ? fs.statSync(chunkPath).size : 0;
  const chunk = chunkSize ? fs.readFileSync(chunkPath, 'utf8') : '';
  const mainSrc = fs.readFileSync(path.join(PLUGINS, c.main), 'utf8');
  const base = path.basename(c.file, '.js');
  const minPath = path.join(ROOT, minPluginPath(c.file));
  check('the ' + c.label + ' chunk exists and stays under ' + c.maxKB + ' KB',
    chunkSize > 1000 && chunkSize < c.maxKB * 1024,
    chunkSize ? Math.round(chunkSize / 1024) + ' KB' : 'missing');
  check('the ' + c.label + ' chunk has a smaller minified twin',
    fs.existsSync(minPath) && fs.statSync(minPath).size < chunkSize,
    fs.existsSync(minPath) ? Math.round(fs.statSync(minPath).size / 1024) + ' KB' : 'missing');
  check('the ' + c.label + ' chunk defines the global the main plugin loads',
    new RegExp('window\\.' + c.global + '\\s*=').test(chunk)
      && /register\s*:\s*function|function register/.test(chunk));
  check('the ' + c.label + ' chunk is not a plugin and is not listed in the manifest',
    !/registerPlugin\s*\(/.test(chunk) && !entries.some((e) => e.file === c.file));
  check('the ' + c.label + ' chunk is named by the main plugin and the page loads it lazily',
    new RegExp(base + '\\.js').test(mainSrc) && mainSrc.includes(c.global)
      && !new RegExp('<script[^>]*' + base).test(html));
  check('the full bundle carries the ' + c.label + ' chunk so a bundled page never fetches it',
    fullBundle.includes(c.global));
}
const englishIndex = JSON.parse(fs.readFileSync(path.join(PLUGINS, 'templates', 'content', 'index.json'), 'utf8'));
check('the English index carries no inline language blocks', englishIndex.every((t) => !t.lang));

const groupedNames = GROUPS.flatMap((g) => g.plugins);
const missingGroups = manifest.plugins.map((p) => p.name).filter((n) => groupedNames.indexOf(n) < 0);
check('every plugin has a UI group in the builder', missingGroups.length === 0, missingGroups.join(', '));
check('no plugin is in two UI groups', new Set(groupedNames).size === groupedNames.length);

console.log(ok + '/' + total + ' plugin manifest checks pass');
process.exit(ok === total ? 0 : 1);
