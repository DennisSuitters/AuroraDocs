/**
 * The plugin files on disk, now that every plugin has its own folder:
 *
 *   plugins/<name>/aurora-<name>.js       readable source
 *   dist/plugins/<name>/aurora-<name>.min.js   minified twin
 *   plugins/<name>/index.html            (the generated demo page)
 *
 * Paths are relative to the plugins folder they came from, so callers can print them and join them
 * once. The skeleton lives in `plugins/_template/plugin.js` and has no aurora- prefix, so it is
 * never listed here.
 */
import fs from 'node:fs';
import path from 'node:path';
import { PLUGIN_DIR, DIST_PLUGIN_DIR } from './plugin-paths.mjs';

export function pluginFiles(ROOT, { minified = false } = {}) {
  const dir = path.join(ROOT, minified ? DIST_PLUGIN_DIR : PLUGIN_DIR);
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    for (const file of fs.readdirSync(path.join(dir, entry.name))) {
      const re = minified ? /^aurora-[\w-]+\.min\.js$/ : /^aurora-[\w-]+\.js$/;
      if (re.test(file)) out.push(entry.name + '/' + file);
    }
  }
  return out.sort();
}

/**
 * Lazy plugin chunks listed in scripts/plugin-chunks.json, relative to `plugins/`:
 *
 *   forms/forms-builder.js
 *   templates/templates-email.js
 *
 * They ship beside their plugins but are not manifest entries. A missing file is skipped, so a
 * caller that scans the list still works before a build has copied or generated anything.
 */
export function pluginChunkFiles(ROOT, { minified = false } = {}) {
  const file = path.join(ROOT, 'scripts', 'plugin-chunks.json');
  if (!fs.existsSync(file)) return [];
  const chunks = JSON.parse(fs.readFileSync(file, 'utf8'));
  const out = [];
  const base = path.join(ROOT, minified ? DIST_PLUGIN_DIR : PLUGIN_DIR);
  for (const chunk of chunks) {
    const rel = minified ? chunk.file.replace(/\.js$/, '.min.js') : chunk.file;
    if (fs.existsSync(path.join(base, rel))) out.push(rel);
  }
  return out.sort();
}

/**
 * Runtime assets in plugins/, relative to `plugins/`: CSS, content folders, manifest and registry.
 * Readable JavaScript, JSON Schema files and generated demo pages are not runtime assets; the
 * schemas document the manifest and no page fetches them. The build writes the minified scripts
 * separately. These are the files mirrored into dist/plugins/.
 */
export function pluginAssetFiles(ROOT) {
  const dir = path.join(ROOT, PLUGIN_DIR);
  if (!fs.existsSync(dir)) return [];
  const out = [];
  const walk = (current, base) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const rel = base ? base + '/' + entry.name : entry.name;
      if (entry.isDirectory()) { walk(path.join(current, entry.name), rel); continue; }
      if (/\.js$/.test(entry.name)) continue;
      if (/\.schema\.json$/.test(entry.name)) continue;
      if (/^[^/]+\/index\.html$/.test(rel)) continue;
      out.push(rel);
    }
  };
  walk(dir, '');
  return out.sort();
}

/**
 * Readable plugin scripts and lazy chunks, relative to `plugins/`. These are mirrored into
 * dist/plugins/ as well, because manifest.json names the readable file and loadPlugins() fetches it.
 */
export function pluginReadableFiles(ROOT) {
  return pluginFiles(ROOT).concat(pluginChunkFiles(ROOT)).sort();
}
