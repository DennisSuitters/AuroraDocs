#!/usr/bin/env node
// Keeps the package's per-plugin export subpaths in step with the manifest.
//
// Every entry in plugins/manifest.json gets `./plugins/<name>` pointing at its minified twin, so
// adding or removing a plugin needs no hand edit of package.json. The keys stay where they are in
// the exports map (right after `./plugins/*`), so `--check` is stable when nothing changed.
//
//   node scripts/plugin-exports.mjs            writes package.json
//   node scripts/plugin-exports.mjs --check    exits 1 when package.json is out of date
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PKG = join(ROOT, 'package.json');
const CHECK = process.argv.includes('--check');

const pkg = JSON.parse(readFileSync(PKG, 'utf8'));
const manifest = JSON.parse(readFileSync(join(ROOT, 'plugins/manifest.json'), 'utf8'));
const entries = (manifest.modules || []).concat(manifest.plugins || []);

/**
 * The subpaths each plugin should be importable by: its minified twin as a classic script, and its
 * ES module twin under `/esm` for an app that imports the core as a module.
 */
export function pluginExports() {
  const map = {};
  const modules = new Set((manifest.modules || []).map((entry) => entry.name));
  for (const entry of entries) {
    map['./plugins/' + entry.name] = './plugins/' + entry.file.replace(/\.js$/, '.min.js');
    // A module (markdown-core) exports its own API; only a plugin has a core import to make, so
    // only a plugin gets the ES module twin.
    if (!modules.has(entry.name)) {
      map['./plugins/' + entry.name + '/esm'] = './plugins/' + entry.file.replace(/\.js$/, '.esm.js');
    }
  }
  return map;
}

/** The exports map with the plugin subpaths derived from the manifest, other keys untouched. */
export function withPluginExports(exportsMap) {
  const wanted = pluginExports();
  const next = {};
  let placed = false;
  for (const [key, value] of Object.entries(exportsMap)) {
    // The manifest owns the exact plugin names; every other `./plugins/...` key is a wildcard or
    // a hand-written path and stays as it is.
    if (key.startsWith('./plugins/') && key.slice('./plugins/'.length) in wanted) continue;
    next[key] = value;
    if (key === './plugins/*') {
      Object.assign(next, wanted);
      placed = true;
    }
  }
  // A package without the `./plugins/*` wildcard still gets the named subpaths.
  if (!placed) Object.assign(next, wanted);
  return next;
}

const next = withPluginExports(pkg.exports);
pkg.exports = next;
const serialized = JSON.stringify(pkg, null, 2) + '\n';

if (CHECK) {
  if (readFileSync(PKG, 'utf8') !== serialized) {
    console.error('plugin-exports: package.json exports are out of date (run node scripts/plugin-exports.mjs)');
    process.exit(1);
  }
  console.log('plugin-exports: package.json lists all ' + entries.length + ' plugin subpaths');
} else {
  writeFileSync(PKG, serialized);
  console.log('plugin-exports: wrote ' + entries.length + ' plugin subpaths');
}
