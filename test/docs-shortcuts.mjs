// Keyboard-shortcut documentation drift.
//
// docs/SHORTCUTS.md lists every default key. The defaults live in the command definitions and the
// plugins' registerShortcut() calls, so this check reads those files and compares both directions:
// a new default must be documented, and a documented key must still exist. It also keeps the page's
// two contract sentences (what Mod means, and where getShortcuts() fits) from being dropped.
//
//   node test/docs-shortcuts.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let ok = 0, total = 0;
const problems = [];
function check(name, pass, detail) {
  total++;
  if (pass) ok++;
  else problems.push({ name, detail: detail || '' });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || !detail ? '' : '\n      ' + String(detail).replace(/\n/g, '\n      ')));
}

/* ---------- the defaults, read from the same files the editor loads ---------- */

// Core commands and the extras that extend the same registry; the editor registers both before any
// plugin, so their keys cannot be taken by a plugin.
// The five built-in text and image tools live in core files of their own and register their keys
// there, so they are read like the rest of the core.
const CORE_FILES = ['js/aurora-commands.js', 'js/aurora-extras.js', 'js/aurora-search.js',
  'js/aurora-wordcount.js', 'js/aurora-image-resize.js', 'js/aurora-image-slots.js', 'js/aurora-alt-prompt.js'];

// Commands whose feature default is false are registered but their key does nothing until the option
// turns them on; docs/SHORTCUTS.md mentions them in prose, not as default keys.
const FEATURE_SOURCE = read('js/auroradocs.js')
  .slice(read('js/auroradocs.js').indexOf('var FEATURE_DEFAULTS ='), read('js/auroradocs.js').indexOf('/* ---------- small helpers'));
const DEFAULT_ON = new Map();
for (const match of FEATURE_SOURCE.matchAll(/([A-Za-z][\w]*):\s*(true|false)\b/g)) {
  DEFAULT_ON.set(match[1], match[2] === 'true');
}
const isDefaultOn = (name) => DEFAULT_ON.get(name) !== false;
// Plugins from the manifest, not every file in plugins/: the skeleton in plugins/_template/ is not shipped as a plugin.
const manifest = JSON.parse(read('plugins/manifest.json'));
const PLUGIN_FILES = manifest.plugins.map((plugin) => 'plugins/' + plugin.file);
const SOURCE_FILES = [...CORE_FILES, ...PLUGIN_FILES];

/** Mod/Ctrl/Cmd/Meta all become `mod`, as normaliseCombo() in js/auroradocs.js does. */
function normalise(combo) {
  const parts = String(combo).trim().split('+').map((part) => part.trim()).filter(Boolean);
  if (!parts.length) return '';
  const key = parts.pop().toLowerCase();
  let mod = false, alt = false, shift = false;
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (lower === 'mod' || lower === 'ctrl' || lower === 'cmd' || lower === 'meta' || lower === 'control') mod = true;
    else if (lower === 'alt' || lower === 'option') alt = true;
    else if (lower === 'shift') shift = true;
  }
  return (mod ? 'mod+' : '') + (alt ? 'alt+' : '') + (shift ? 'shift+' : '') + key;
}

const source = new Map();
const unpaired = [];
let registerCalls = 0, quotedRegisterCalls = 0;
for (const file of SOURCE_FILES) {
  const text = read(file);
  const add = (combo, origin) => {
    // 'Mod+\\' in a JS literal is the shortcut Mod+\, so unescape the doubled backslash.
    const key = normalise(combo.replace(/\\\\/g, '\\'));
    if (!key) return;
    if (!source.has(key)) source.set(key, { combo: combo.trim(), file, origin });
  };
  // A command object may put name and shortcut on separate lines, so pair each literal with the
  // nearest preceding name rather than requiring one line.
  for (const match of text.matchAll(/\bshortcut:\s*'((?:\\.|[^'])+)'/g)) {
    const before = text.slice(Math.max(0, match.index - 600), match.index);
    const names = [...before.matchAll(/\bname:\s*'([^']+)'/g)];
    if (!names.length) { unpaired.push(file + ' shortcut ' + match[1]); continue; }
    const name = names[names.length - 1][1];
    if (isDefaultOn(name)) add(match[1], 'command ' + name);
  }
  // Registered keys are not commands and have no feature flag, so they are always live.
  for (const match of text.matchAll(/\bregisterShortcut\(\s*(['"])([^'"]+)\1/g)) {
    quotedRegisterCalls++;
    add(match[2], 'registerShortcut');
  }
  registerCalls += [...text.matchAll(/\bregisterShortcut\(/g)].length;
}
check('every shortcut: literal belongs to a named command', unpaired.length === 0,
  unpaired.join('\n') + (unpaired.length ? '\n      keep the command name within 600 characters of its shortcut' : ''));
check('every registerShortcut() call uses a string literal', registerCalls === quotedRegisterCalls,
  `${registerCalls} calls, ${quotedRegisterCalls} with a quoted combo: a variable combo cannot be checked or documented`);

check('default shortcuts were found in the sources', source.size >= 25,
  `only ${source.size} found in ${SOURCE_FILES.join(', ')}`);

/* ---------- the page ---------- */

const PAGE = 'docs/SHORTCUTS.md';
const page = read(PAGE);

// Only command-shortcut tables count. The separate "Keys that are not command shortcuts" table lists
// editing keys (Tab, Alt+Arrow, Escape) that are not in the command registry, and prose mentions
// examples such as Mod+Alt+B in the override instructions; neither is part of the default set.
const NON_COMMAND_HEADING = '## Keys that are not command shortcuts';
const commandSection = page.split(NON_COMMAND_HEADING)[0];
check('the page separates editing keys from command shortcuts', page.includes(NON_COMMAND_HEADING),
  `${PAGE} no longer has a "${NON_COMMAND_HEADING}" section`);
const documented = new Map();
for (const line of commandSection.split('\n')) {
  if (!line.trim().startsWith('|')) continue;
  for (const match of line.matchAll(/`([^`]+)`/g)) {
    const token = match[1].trim();
    // A combo is one token with modifiers or a function key; this skips prose and identifiers.
    if (/\s/.test(token)) continue;
    if (!token.includes('+') && !/^f\d{1,2}$/i.test(token)) continue;
    const key = normalise(token);
    if (key && !documented.has(key)) documented.set(key, token);
  }
}
check('the page lists shortcuts in tables', documented.size >= 25,
  `found ${documented.size} in table rows of ${PAGE}`);

const missing = [...source.entries()].filter(([key]) => !documented.has(key));
check('every default shortcut is documented', missing.length === 0,
  missing.map(([, info]) => `${info.combo} (${info.origin} in ${info.file}) is not in ${PAGE}`).join('\n'));

const stale = [...documented.entries()].filter(([key]) => !source.has(key));
check('no documented shortcut is stale', stale.length === 0,
  stale.map(([, combo]) => `${combo} is in ${PAGE} but no command or registerShortcut() defines it`).join('\n'));

check('the page explains what Mod means', /`Mod`[^.]*\b(⌘|Cmd|Command)\b[\s\S]{0,80}\bCtrl\b/.test(page) ||
  /`Mod` is ⌘ on macOS and Ctrl/.test(page), 'the Mod paragraph is missing or no longer names Cmd and Ctrl');
check('the page points at getShortcuts()', /getShortcuts\(\)/.test(page),
  `${PAGE} no longer mentions getShortcuts()`);

const matched = [...source.keys()].filter((key) => documented.has(key)).length;
console.log(`\n${matched}/${source.size} shortcuts documented`);
if (problems.length) {
  for (const problem of problems) if (!problem.detail) console.log('FAIL ' + problem.name);
  console.log(`${ok}/${total} checks passed`);
  process.exit(1);
}
console.log(`${ok}/${total} checks passed`);
