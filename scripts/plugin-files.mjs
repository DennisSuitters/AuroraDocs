/**
 * The plugin files on disk, now that every plugin has its own folder:
 *
 *   plugins/<name>/aurora-<name>.js
 *   plugins/<name>/aurora-<name>.min.js
 *   plugins/<name>/index.html          (the generated demo page)
 *
 * Paths are relative to the project root, so callers can print them and join them once.
 * The skeleton lives in `plugins/_template/plugin.js` and has no aurora- prefix, so it is never
 * listed here.
 */
import fs from 'node:fs';
import path from 'node:path';

export function pluginFiles(ROOT, { minified = false } = {}) {
  const dir = path.join(ROOT, 'plugins');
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
  for (const chunk of chunks) {
    const rel = minified ? chunk.file.replace(/\.js$/, '.min.js') : chunk.file;
    if (fs.existsSync(path.join(ROOT, 'plugins', rel))) out.push(rel);
  }
  return out.sort();
}
