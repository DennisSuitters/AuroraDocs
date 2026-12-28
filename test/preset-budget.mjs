// The authoring plugins ship as one set (the builder's "Authoring set" preset), but the size
// budgets are per plugin or for all plugins together. Nothing watched the set itself, so it could
// grow one plugin at a time without any single ceiling moving.
//
// This guard reads the committed baseline (size-baseline.json), not a fresh measurement, so it is
// stable and needs no build. The names come from PRESETS.authoring, and each plugin's `requires`
// modules are added through the manifest, so a new dependency cannot ride along unseen.
//
// The limit is a deliberate constant: change it in a commit that says why, the same way a size
// ceiling is raised.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRESETS } from '../scripts/plugin-groups.mjs';
import { kb } from '../scripts/compressed-size.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// 23.7 KB brotli for the set in the committed baseline when this guard was written, about 28.4 KB
// once the set's then-pending changes were measured, 33.9 KB when the lorem ipsum plugin joined
// it, 35.4 KB after the citation metadata follow-up, 36.3 KB after the shared text reader and
// citation/comment storage work, 37.8 KB after the citation styles and the table of contents
// commands, and 38.1 KB after the undoable TOC and section updates, citation edge style rules and
// shared chunk loader, and 42.2 KB after the chart types, style-check persistence and language
// packs, ebook metadata and 43.4 KB after the follow-up batch. The limit is the last measurement
// plus a little headroom, rounded up. Lower it with a deliberate edit when the set settles.
const LIMIT_KB = 45;

// Per-plugin ceilings in KB brotli, each the committed baseline rounded up to the next 0.25 KB.
// They show where the set grows, so a change to one plugin is a one-line decision instead of a
// silent shift in the total. Raise a ceiling deliberately when its plugin grows.
const PLUGIN_LIMIT_KB = {
  'version-compare/aurora-version-compare.js': 2.25,
  'cross-references/aurora-cross-references.js': 2,
  'citations/aurora-citations.js': 8,
  'merge-fields/aurora-merge-fields.js': 2.75,
  'callouts/aurora-callouts.js': 1.25,
  'collapsible/aurora-collapsible.js': 1,
  'chart/aurora-chart.js': 8.25,
  'glossary/aurora-glossary.js': 2.5,
  'code-highlight/aurora-code-highlight.js': 2.25,
  'document-properties/aurora-document-properties.js': 1.5,
  'style-check/aurora-style-check.js': 5.25,
  'ebook-export/aurora-ebook-export.js': 7.5,
  'lorem-ipsum/aurora-lorem-ipsum.js': 1.25
};

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const preset = PRESETS.find((entry) => entry.id === 'authoring');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins', 'manifest.json'), 'utf8'));
const baseline = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-baseline.json'), 'utf8'));

// Every file the set loads: the preset's plugins, plus the platform modules any of them requires.
const files = new Set();
const addPlugin = (name) => {
  const plugin = manifest.plugins.find((entry) => entry.name === name);
  if (!plugin) return null;
  files.add(plugin.file);
  for (const mod of plugin.requires || []) {
    const module = manifest.modules.find((entry) => entry.name === mod);
    if (module) files.add(module.file);
  }
  return plugin;
};

check('the builder has an authoring preset', Boolean(preset));
const missing = (preset ? preset.plugins : []).filter((name) => !addPlugin(name));
check('every plugin in the preset is in the manifest', missing.length === 0, missing.join(', '));

const sizes = [...files].map((file) => {
  const entry = baseline.plugins && baseline.plugins[file];
  return { file, brotli: entry ? entry.brotli : null, cap: PLUGIN_LIMIT_KB[file] };
});
const unknown = sizes.filter((entry) => entry.brotli === null).map((entry) => entry.file);
check('every file in the set has a baseline size', unknown.length === 0, unknown.join(', '));

const withoutCeiling = sizes.filter((entry) => entry.cap === undefined).map((entry) => entry.file);
check('every file in the set has a per-plugin ceiling', withoutCeiling.length === 0,
  withoutCeiling.join(', '));
for (const entry of sizes) {
  if (entry.cap === undefined) continue;
  const bytes = entry.brotli || 0, capBytes = entry.cap * 1024;
  check(entry.file + ' stays under ' + entry.cap + ' KB brotli', bytes <= capBytes,
    kb(bytes) + ' KB of ' + entry.cap + ' KB' +
      (bytes > capBytes ? ' — over by ' + kb(bytes - capBytes) + ' KB; raise its ceiling deliberately' : ''));
}

const bytes = sizes.reduce((sum, entry) => sum + (entry.brotli || 0), 0);
const limit = LIMIT_KB * 1024;
const room = limit - bytes;
check('the ' + (preset ? preset.plugins.length : 0) + '-plugin authoring set stays under ' + LIMIT_KB + ' KB brotli',
  bytes <= limit,
  kb(bytes) + ' KB of ' + LIMIT_KB + ' KB, headroom ' + kb(Math.max(room, 0)) + ' KB' +
    (bytes > limit ? ' — over by ' + kb(bytes - limit) + ' KB; shrink the set or raise LIMIT_KB deliberately' : ''));

console.log(ok + '/' + total + ' preset budget checks pass');
process.exit(ok === total ? 0 : 1);
