#!/usr/bin/env node
// Builds dist/auroradocs.js: every core file (everything in js/ except plugins and the)
// demo-page glue), concatenated in the order they must load. auroradocs.js comes first,
// because it creates the AuroraDocs object that the other files extend.
//
// Usage: node build-core.js
// Plugins are not bundled: they stay in plugins/ and load separately, after this file.
// js/aurora-demo.js is the demo page's own setup, not part of the editor.
'use strict';
const fs = require('fs');
const path = require('path');
const { toastPath, toastRel } = require('./scripts/toasts-project.mjs');

const ROOT = path.join(__dirname, 'js');
const OUT = path.join(__dirname, 'dist', 'auroradocs.js');
const ESM_OUT = path.join(__dirname, 'dist', 'auroradocs.esm.js');
const LITE_OUT = path.join(__dirname, 'dist', 'auroradocs.lite.js');
const FULL_OUT = path.join(__dirname, 'dist', 'auroradocs.full.js');
const PLUGINS = path.join(__dirname, 'plugins');
const MANIFEST = path.join(PLUGINS, 'manifest.json');
const VENDOR_TOASTS = toastPath('dist', 'auroratoasts.min.js');
const VENDOR_TOASTS_LABEL = toastRel('dist', 'auroratoasts.min.js');

// Order matters. Keep auroradocs first; the rest attach helpers to AuroraDocs. The sanitiser's
// policy is generated into js/aurora-sanitize.js from sanitizer/rules.json by build-sanitize.js.
const CORE = [
  'auroradocs',
  'aurora-sanitize',
  'aurora-format',
  'aurora-tables',
  'aurora-col-resize',
  'aurora-search',
  'aurora-wordcount',
  'aurora-image-resize',
  'aurora-image-slots',
  'aurora-alt-prompt',
  'aurora-ui',
  'aurora-modals',
  'aurora-commands',
  'aurora-extras',
  'aurora-field',
  'aurora-diff',
];

const missing = CORE.filter(n => !fs.existsSync(path.join(ROOT, n + '.js')));
if (missing.length) {
  console.error('build-core: missing core files: ' + missing.join(', '));
  process.exit(1);
}

// Every js/*.js file must be either bundled here or knowingly excluded, so a new core file
// cannot be added and silently left out of the distribution.
const EXCLUDED = { 'aurora-demo': 'demo page setup, not part of the editor' };
const stray = fs.readdirSync(ROOT)
  .filter(f => f.endsWith('.js'))
  .map(f => f.slice(0, -3))
  .filter(n => CORE.indexOf(n) < 0 && !EXCLUDED[n]);
if (stray.length) {
  console.error('build-core: js/' + stray.join('.js, js/') + '.js is neither bundled nor excluded.\n'
    + 'Add it to CORE (in load order) or to EXCLUDED with a reason.');
  process.exit(1);
}

const header =
  '/* AuroraDocs — core script. Built by build-core.js from the files below; do not edit by hand.\n' +
  ' * Plugins are not included: load them from plugins/ after this file.\n' +
  ' * Minified twin: dist/auroradocs.min.js */\n';

function concatCore(names) {
  let body = '';
  for (const name of names) {
    body += '\n/* ===== ' + name + '.js ===== */\n';
    body += fs.readFileSync(path.join(ROOT, name + '.js'), 'utf8');
    body += '\n';
  }
  return body;
}

const body = concatCore(CORE);
// Every core build consumes the built toast script from the standalone AuroraToasts project, so an
// editor with `toasts: true` needs no extra script beside the core.
if (!fs.existsSync(VENDOR_TOASTS)) {
  console.error('build-core: missing ' + VENDOR_TOASTS_LABEL + ' (run npm run build in AuroraToasts)');
  process.exit(1);
}
const vendorBody = '\n/* ===== ' + VENDOR_TOASTS_LABEL + ' ===== */\n'
  + fs.readFileSync(VENDOR_TOASTS, 'utf8') + '\n';
// `main`/`require` point here, so a CommonJS consumer must get the constructor, not the namespace
// object the IIFE writes. The guard keeps the file a plain browser script.
const cjsFooter =
  '\n/* CommonJS: require(\'auroradocs\') returns the constructor. */\n' +
  'if (typeof module === \'object\' && module && module.exports) {\n' +
  '  module.exports = (typeof window !== \'undefined\' ? window : globalThis).AuroraDocs;\n' +
  '  module.exports.default = module.exports;\n' +
  '  module.exports.AuroraDocs = module.exports;\n' +
  '}\n';
const out = header + vendorBody + body + cjsFooter;

// The same core as an ES module, for bundlers: a default export plus a named one. The
// concatenated files already set window.AuroraDocs, so the footer only re-exports it.
const esmHeader =
  '/* AuroraDocs — core script as an ES module. Built by build-core.js; do not edit by hand.\n' +
  ' * import AuroraDocs from "./auroradocs.esm.js"; // or: import { AuroraDocs } from ...\n' +
  ' * Plugins are not included: load them from plugins/ after the core.\n' +
  ' * Minified twin: dist/auroradocs.min.js */\n';
const esmFooter =
  '\nconst AuroraDocsExport = (typeof window !== \'undefined\' ? window : globalThis).AuroraDocs;\n' +
  'export { AuroraDocsExport as AuroraDocs };\n' +
  'export default AuroraDocsExport;\n';
const esm = esmHeader + vendorBody + body + esmFooter;

// The lite build leaves out the table editor and column resizing (about 10 KB minified,
// 3 KB gzipped). The files that remain hide the table command, dialog and menu when
// AuroraDocs.hasTables is unset; everything else works unchanged.
const LITE_OMIT = ['aurora-tables', 'aurora-col-resize'];
const liteCore = CORE.filter(n => LITE_OMIT.indexOf(n) < 0);
const liteHeader =
  '/* AuroraDocs — lite core. Built by build-core.js; do not edit by hand.\n' +
  ' * No table editing and no column resizing: the table command and dialog are absent.\n' +
  ' * Content with tables still loads, sanitises and saves; it just cannot be edited as a grid.\n' +
  ' * Minified twin: dist/auroradocs.lite.min.js */\n';
const lite = liteHeader + vendorBody + concatCore(liteCore);

// The full bundle: the core plus every shipped plugin, in manifest order, except the `example`
// plugin (the API demo, useful on the catalog page but not needed by a production page). Plugins
// call AuroraDocs.registerPlugin() when they run, so concatenating them registers all of them.
const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
const pluginEntries = [...manifest.modules, ...manifest.plugins];
const missingPlugins = pluginEntries.filter(e => !fs.existsSync(path.join(PLUGINS, e.file)));
if (missingPlugins.length) {
  console.error('build-core: manifest lists missing plugin files: ' + missingPlugins.map(e => e.file).join(', '));
  process.exit(1);
}
const fullEntries = pluginEntries.filter(e => e.name !== 'example');
let pluginBody = '';
for (const e of fullEntries) {
  pluginBody += '\n/* ===== plugins/' + e.file + ' ===== */\n';
  pluginBody += fs.readFileSync(path.join(PLUGINS, e.file), 'utf8');
  pluginBody += '\n';
}
// Lazy chunks are plugin files the plugin loads on demand when it is not bundled (see
// plugins/templates/aurora-templates.js and plugins/forms/aurora-forms.js); the full bundle
// already carries every plugin, so it carries each chunk too and the plugin finds the global
// instead of fetching a file.
const CHUNKS = JSON.parse(fs.readFileSync(path.join(__dirname, 'scripts', 'plugin-chunks.json'), 'utf8'));
for (const chunk of CHUNKS) {
  const chunkPath = path.join(PLUGINS, chunk.file);
  if (!fs.existsSync(chunkPath)) continue;
  pluginBody += '\n/* ===== plugins/' + chunk.file + ' (' + chunk.label + ') ===== */\n';
  pluginBody += fs.readFileSync(chunkPath, 'utf8') + '\n';
}
const fullHeader =
  '/* AuroraDocs — full bundle: the core plus every shipped plugin except the example demo. Built by build-core.js; do not edit by hand.\n' +
  ' * One file for a page that wants the whole editor. For a smaller page load the core and\n' +
  ' * only the plugins it uses, or use AuroraDocs.loadPlugins([...]).\n' +
  ' * Minified twin: dist/auroradocs.full.min.js */\n';
const full = fullHeader + vendorBody + body + pluginBody;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out);
fs.writeFileSync(ESM_OUT, esm);
fs.writeFileSync(LITE_OUT, lite);
fs.writeFileSync(FULL_OUT, full);
console.log('build-core: wrote ' + path.relative(__dirname, OUT) + ' (' + out.length + ' bytes, ' + CORE.length + ' files)'
  + ', ' + path.relative(__dirname, ESM_OUT)
  + ', ' + path.relative(__dirname, LITE_OUT) + ' (' + liteCore.length + ' files)'
  + ' and ' + path.relative(__dirname, FULL_OUT) + ' (' + fullEntries.length + ' plugins, example left out)');
