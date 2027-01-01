#!/usr/bin/env node
// Writes plugins/registry.json: the manifest's metadata joined with what the files actually are
// (sizes and hashes), so a CDN, an integrity pin or a release comparison can read one file instead
// of statting the folder. `--check` keeps it current in `npm run check`.
//
//   node scripts/plugin-registry.mjs            writes plugins/registry.json
//   node scripts/plugin-registry.mjs --check    exits 1 when the file is out of date
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLUGIN_DIR, minPluginPath } from './plugin-paths.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'plugins/registry.json');
const CHECK = process.argv.includes('--check');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const manifest = JSON.parse(readFileSync(join(ROOT, 'plugins/manifest.json'), 'utf8'));
const modules = new Set((manifest.modules || []).map((entry) => entry.name));

const fileInfo = (rel) => {
  const abs = join(ROOT, PLUGIN_DIR, rel);
  if (!existsSync(abs)) return null;
  const bytes = readFileSync(abs);
  return { name: rel, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
};

const minInfo = (file) => {
  const rel = minPluginPath(file);
  const abs = join(ROOT, rel);
  if (!existsSync(abs)) return null;
  const bytes = readFileSync(abs);
  return { name: rel, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
};

// A content folder is fetched at runtime (the picker's HTML blocks, the template thumbnails), so it
// belongs in the same integrity list as the code. A file above the limit is a mistake, not a
// library: every content file is a few kilobytes.
const CONTENT_FILE_LIMIT = 1024 * 1024;
const contentFiles = (relDir) => {
  const dir = join(ROOT, PLUGIN_DIR, relDir);
  if (!existsSync(dir)) return [];
  const walk = (sub) => readdirSync(join(dir, sub), { withFileTypes: true }).flatMap((item) => {
    const rel = sub ? sub + '/' + item.name : item.name;
    if (item.isDirectory()) return walk(rel);
    const bytes = readFileSync(join(dir, rel));
    if (bytes.length > CONTENT_FILE_LIMIT) {
      throw new Error('plugin-registry: ' + PLUGIN_DIR + '/' + relDir + '/' + rel + ' is ' + bytes.length +
        ' B, above the ' + CONTENT_FILE_LIMIT + ' B content-file limit');
    }
    return [{ name: rel, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }];
  });
  // Sorted so the registry is diffable: content folder order is the picker's, not the file listing's.
  return walk('').sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
};

const entries = (manifest.modules || []).concat(manifest.plugins || []).map((entry) => ({
  name: entry.name,
  kind: modules.has(entry.name) ? 'module' : 'plugin',
  description: entry.description,
  api: entry.api,
  requires: entry.requires || [],
  // `content` stays the folder path and `contentFiles` lists what a page will actually fetch, so
  // an integrity pin covers the library as well as the code.
  content: entry.content || null,
  contentFiles: entry.content ? contentFiles(entry.content) : [],
  // The declared browser capabilities travel with the registry metadata, so a CDN or an audit
  // reads the same permission list as plugins/manifest.json.
  permissions: entry.permissions || {},
  source: fileInfo(entry.file),
  min: minInfo(entry.file)
}));

const data = {
  version: pkg.version,
  generatedBy: 'scripts/plugin-registry.mjs',
  // Old camelCase names stay resolvable, and a CDN or loader reads the same map from here as from
  // plugins/manifest.json.
  aliases: manifest.aliases || {},
  entries
};
const serialized = JSON.stringify(data, null, 2) + '\n';

if (CHECK) {
  const current = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
  if (current !== serialized) {
    console.error('plugin-registry: plugins/registry.json is out of date (run node scripts/plugin-registry.mjs)');
    process.exit(1);
  }
  console.log('plugin-registry: ' + entries.length + ' entries are current');
} else {
  writeFileSync(OUT, serialized);
  console.log('plugin-registry: wrote ' + entries.length + ' entries');
}
