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
