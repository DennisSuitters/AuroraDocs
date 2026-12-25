#!/usr/bin/env node
/**
 * The icon set as transport: one sprite, one name list, one optional inline map.
 *
 * icons/ holds one SVG per command, which is what a designer edits. Shipping 99 files is fine on
 * disk and wrong on the wire: every control that needs an icon costs a request, and a toolbar is
 * most of the set. This script packs the same artwork into three generated files:
 *
 *   icons/sprite.svg   one fetch, one <symbol id="ad-<name>"> per icon (the demand loader reads it)
 *   icons/names.json   the name list, so tests and hosts stop parsing the editor's source
 *   icons/inline.js    AuroraDocs.inlineIcons, for file:// pages and hosts that ship no icons folder
 *
 * Every SVG in icons/ ships, not only the names ICON_NAMES lists: a plugin command draws the icon
 * named after itself (code-lang), so a tool that only walked ICON_NAMES left it out of the sprite
 * and cost every page an extra request. Extras are listed under `extra` in names.json.
 *
 * The per-file SVGs stay the source of truth and stay usable: the loader falls back to them when the
 * sprite is missing, disabled or older than the set. Root paint attributes travel with each icon,
 * because stroke-only artwork sets fill="none" and stroke="currentColor" on its root. A root
 * `data-mirror="true"` is metadata for right-to-left mirroring: it travels with the icon so its
 * sprite symbol, inline copy and file fallback all carry the flag, and the names manifest lists
 * every flagged icon in `mirror`. An `icons/aliases.json` map gives a deprecated name its own
 * sprite symbol and inline entry that draw the current icon. Artwork changes are a rebuild, like js/.
 *
 *   node scripts/build-icons.mjs            write the three files
 *   node scripts/build-icons.mjs --check    fail when they are out of date
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ICONS = path.join(ROOT, 'icons');
const CORE = path.join(ROOT, 'js', 'auroradocs.js');
const MANIFEST = path.join(ROOT, 'plugins', 'manifest.json');
const ALIASES = path.join(ICONS, 'aliases.json');
const GENERATED = ['sprite.svg', 'names.json', 'inline.js'];
// Extra artwork that a plugin draws without naming it in an `icon: '...'` command field.
const EXTRA_OWNERS = { block: 'blocks', 'code-lang': 'code-lang', 'templates-email-export': 'templates' };
// Paint on the root is part of the picture: stroke-only icons set fill="none" and
// stroke="currentColor" there, so dropping those attributes turns every line blank. Every root
// attribute except transport metadata travels to both symbols and inline icons, so a new root
// presentation attribute (fill-rule, opacity, stroke-dasharray …) or state metadata such as
// data-mirror cannot be dropped silently.
export const ROOT_META = new Set(['xmlns', 'viewBox', 'width', 'height', 'aria-hidden', 'focusable', 'id']);

/** The root attributes that travel with an icon, in source order, minus transport metadata. */
export function rootPaint(open) {
  const out = [];
  const attrs = String(open || '').matchAll(/([\w:-]+)="([^"]*)"/g);
  for (const match of attrs) {
    if (ROOT_META.has(match[1])) continue;
    out.push(' ' + match[1] + '="' + match[2] + '"');
  }
  return out.join('');
}

/** ICON_NAMES is the editor's own list; the build and the tests share it instead of copying it. */
function readIconNames() {
  const source = fs.readFileSync(CORE, 'utf8');
  const start = source.indexOf('var ICON_NAMES = [');
  const end = source.indexOf('];', start);
  if (start < 0 || end < 0) throw new Error('build-icons: ICON_NAMES not found in js/auroradocs.js');
  const names = [...source.slice(start, end).matchAll(/'([^']+)'/g)].map((m) => m[1]);
  if (!names.length) throw new Error('build-icons: ICON_NAMES is empty');
  return names;
}

/** The artwork inside a one-icon SVG file, with its root viewBox. */
function readIcon(name) {
  const file = path.join(ICONS, name + '.svg');
  if (!fs.existsSync(file)) throw new Error('build-icons: icons/' + name + '.svg is missing');
  const text = fs.readFileSync(file, 'utf8');
  const open = text.match(/<svg\b[^>]*>/i);
  if (!open) throw new Error('build-icons: icons/' + name + '.svg has no <svg> root');
  const viewBox = (open[0].match(/viewBox="([^"]+)"/) || [])[1] || '0 0 24 24';
  const paint = rootPaint(open[0]);
  const body = text.slice(text.indexOf(open[0]) + open[0].length, text.lastIndexOf('</svg>'))
    .replace(/\s*\n\s*/g, ' ')
    .trim();
  if (!body) throw new Error('build-icons: icons/' + name + '.svg draws nothing');
  return { viewBox, paint, mirror: /\sdata-mirror="true"/.test(open[0]), body };
}

/** Artwork the editor does not name itself (plugin commands): every other SVG in icons/. */
function readExtraNames(names) {
  const known = new Set(names.map((name) => name + '.svg').concat(GENERATED));
  return fs.readdirSync(ICONS).filter((file) => file.endsWith('.svg') && !known.has(file))
    .map((file) => file.slice(0, -'.svg'.length)).sort();
}

/** Every icon has an owner: the editor, a plugin, or the file manager it draws artwork for. */
function readOwners(names, extras) {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const owners = {};
  for (const name of names) owners[name] = 'editor';
  const byIcon = {};
  for (const entry of manifest.plugins || []) {
    const file = path.join(ROOT, 'plugins', entry.file || '');
    if (!entry.file || !fs.existsSync(file)) continue;
    const source = fs.readFileSync(file, 'utf8');
    for (const match of source.matchAll(/icon:\s*['"]([a-z0-9-]+)['"]/g)) {
      (byIcon[match[1]] = byIcon[match[1]] || []).push(entry.name);
    }
  }
  for (const icon of extras) {
    if (byIcon[icon]) {
      owners[icon] = [...new Set(byIcon[icon])].join(', ');
      continue;
    }
    if (EXTRA_OWNERS[icon]) { owners[icon] = EXTRA_OWNERS[icon]; continue; }
    if (icon.indexOf('fm-') === 0) { owners[icon] = 'file-manager'; continue; }
    throw new Error('build-icons: icons/' + icon + '.svg has no owner; add an owner in build-icons or use it in a command');
  }
  return owners;
}

/** Deprecated icon names that still resolve to a current icon, keyed by old name. */
function readAliases(all) {
  if (!fs.existsSync(ALIASES)) return {};
  const raw = JSON.parse(fs.readFileSync(ALIASES, 'utf8'));
  const known = new Set(all);
  const out = {};
  for (const old of Object.keys(raw).sort()) {
    const target = raw[old];
    if (known.has(old)) throw new Error('build-icons: alias ' + old + ' is already an icon');
    if (!known.has(target)) throw new Error('build-icons: alias ' + old + ' points at missing icon ' + target);
    out[old] = target;
  }
  return out;
}

function render(names, extras) {
  const all = names.concat(extras);
  const icons = all.map((name) => ({ name, ...readIcon(name) }));
  const owners = readOwners(names, extras);
  const aliases = readAliases(all);
  const byName = new Map(icons.map((icon) => [icon.name, icon]));
  const transported = icons.concat(Object.keys(aliases).map((old) => ({ ...byName.get(aliases[old]), name: old })));
  const sprite = '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" style="display:none">\n'
    + transported.map((icon) => '  <symbol id="ad-' + icon.name + '" viewBox="' + icon.viewBox + '"'
      + icon.paint + '>' + icon.body + '</symbol>').join('\n')
    + '\n</svg>\n';

  const manifest = JSON.stringify({
    generated: 'scripts/build-icons.mjs',
    icons: icons.length,
    named: names.length,
    table: names.filter((name) => name.indexOf('table-') === 0).length,
    sprite: 'icons/sprite.svg',
    names,
    extra: extras,
    mirror: icons.filter((icon) => icon.mirror).map((icon) => icon.name),
    owners,
    aliases
  }, null, 2) + '\n';

  // The inline map is the same markup the loader would have fetched, so an editor with no icon
  // folder (file://, a strict CSP, a bundler that ships only dist/) can still draw its toolbar.
  const map = {};
  for (const icon of transported) {
    map[icon.name] = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + icon.viewBox
      + '"' + icon.paint + ' aria-hidden="true">' + icon.body + '</svg>';
  }
  const inline = '/* AuroraDocs inline icons — generated by scripts/build-icons.mjs; do not edit.\n'
    + ' * Load after the core script to skip every icon request:\n'
    + ' *   <script src="dist/auroradocs.min.js"></script>\n'
    + ' *   <script src="icons/inline.js"></script>\n'
    + ' * It is the whole set, so it costs about as much as the sprite; the demand loader prefers\n'
    + ' * options.icons, then this map, then the sprite, then one file per icon.\n'
    + ' */\n'
    + '(function (global) {\n'
    + '  var map = ' + JSON.stringify(map, null, 2).replace(/\n/g, '\n  ') + ';\n'
    + '  if (global.AuroraDocs) { global.AuroraDocs.inlineIcons = map; return; }\n'
    + '  // Loaded before the core: the editor adopts this when it starts.\n'
    + '  global.__auroraInlineIcons = map;\n'
    + '})(typeof window !== \'undefined\' ? window : this);\n';

  return { 'sprite.svg': sprite, 'names.json': manifest, 'inline.js': inline };
}

function main() {
  const check = process.argv.includes('--check');
  const names = readIconNames();
  const extras = readExtraNames(names);
  const files = render(names, extras);
  const stale = [];
  for (const [name, body] of Object.entries(files)) {
    const file = path.join(ICONS, name);
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    if (current === body) continue;
    if (check) stale.push('icons/' + name);
    else fs.writeFileSync(file, body);
  }
  if (stale.length) {
    console.error('build-icons: these generated icon files are stale: ' + stale.join(', '));
    console.error('Rebuild them with `node scripts/build-icons.mjs`.');
    process.exit(1);
  }
  const count = (names.length + extras.length) + ' icons (' + names.length + ' named, ' + extras.length + ' plugin)';
  console.log(check
    ? 'build-icons: ' + GENERATED.length + ' generated files match ' + count
    : 'build-icons: wrote ' + GENERATED.join(', ') + ' for ' + count);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
