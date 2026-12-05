// API documentation coverage.
//
// `docs-drift.mjs` keeps the options and the example list honest. This check does the same for the
// rest of the editor's public surface: a method added to `AuroraEditor` in index.d.ts must be
// described in docs/API.md, a method in the reference's method tables must still exist in the
// types, and an event in `AuroraEventMap` must be in the Events table (and nothing else there).
//
// The types are the source of truth, so this fails when the code grows a public method nobody
// wrote down, and when the reference keeps a method that was renamed or removed.
//
//   node test/docs-coverage.mjs
//
// Plain Node, no browser and no network: it only reads index.d.ts and docs/API.md.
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

const DTS = read('index.d.ts');
const API = read('docs/API.md');
// The guide is part of the documentation too: a few editor methods (the theme name, the dialog
// transitions) are documented there rather than in the API reference.
const GUIDE = read('README.md');
// The plugin reference is part of the documentation too: plugin methods such as `addFont()` are
// described where the plugin that provides them is documented.
const PLUGIN_REF = read('docs/PLUGIN-REFERENCE.md');

/* ---------- the type's public surface ---------- */

/** The body of a top-level `export interface Name { ... }`, up to its closing brace. */
function interfaceBody(name) {
  const start = DTS.indexOf('export interface ' + name + ' {');
  if (start < 0) throw new Error('index.d.ts does not declare interface ' + name);
  const end = DTS.indexOf('\n}', start);
  if (end < 0) throw new Error('cannot find the end of interface ' + name);
  return DTS.slice(start, end);
}

/**
 * The methods declared directly on an interface: two-space indented `name(` signatures, including
 * generic overloads. Properties and event-map keys do not match because they have no `(`.
 */
function methodsOf(name) {
  const found = new Set();
  for (const line of interfaceBody(name).split('\n')) {
    const m = /^\s{2}([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\s*\(/.exec(line);
    if (m) found.add(m[1]);
  }
  return found;
}

// `AuroraDocs extends AuroraEditor {}` is the constructor's type; every documented method is on the
// shared editor interface.
const typedMethods = methodsOf('AuroraEditor');
const typedEvents = new Set();
for (const line of interfaceBody('AuroraEventMap').split('\n')) {
  const m = /^\s{2}([a-z][\w]*)\s*:/.exec(line);
  if (m) typedEvents.add(m[1]);
}

/* ---------- the reference ---------- */

const publicStart = API.indexOf('## Public methods');
const eventsStart = API.indexOf('\n## Events');
const commandsStart = API.indexOf('\n## Commands');
if (publicStart < 0 || eventsStart < 0 || commandsStart < 0) {
  console.error('docs-coverage: docs/API.md must keep the "Public methods", "Events" and "Commands" headings');
  process.exit(1);
}

/**
 * Method names from the first cell of a method table row. A row may document a pair
 * (`undo()` / `redo()`) or an overloaded call, so take every identifier before an opening bracket.
 */
const tableMethods = new Set();
for (const line of API.slice(publicStart, eventsStart).split('\n')) {
  if (!line.startsWith('| `')) continue;
  const cell = line.slice(2, line.indexOf('|', 2));
  for (const m of cell.matchAll(/([A-Za-z_$][\w$]*)\s*\(/g)) tableMethods.add(m[1]);
}

/** Event names from the Events table; a cell may hold a pair (`focus` / `blur`). */
const tableEvents = new Set();
for (const line of API.slice(eventsStart, commandsStart).split('\n')) {
  if (!line.startsWith('| `')) continue;
  const cell = line.slice(2, line.indexOf('|', 2));
  for (const m of cell.matchAll(/`([a-z][\w]*)`/g)) tableEvents.add(m[1]);
}

/**
 * A method is described when it has a row in the public method tables, or when the reference, the
 * plugin reference or the guide shows a call to it in backticks (`editor.themeName()`). A bare
 * mention is not a description: it does not say what the method does or what it returns.
 */
const described = (name) => tableMethods.has(name) ||
  new RegExp('`[^`\\n]*\\b' + name + '\\s*\\([^`\\n]*`').test(API + '\n' + PLUGIN_REF + '\n' + GUIDE);

/* ---------- checks ---------- */

const undescribed = [...typedMethods].filter((name) => !described(name)).sort();
check('every method on AuroraEditor is described in the documentation', undescribed.length === 0,
  undescribed.map((name) => 'AuroraEditor declares "' + name + '()", but no method-table row or backticked call describes it').join('\n'));

const missingFromTypes = [...tableMethods].filter((name) => !typedMethods.has(name)).sort();
check('every method in the public method tables exists on AuroraEditor', missingFromTypes.length === 0,
  missingFromTypes.map((name) => 'docs/API.md documents "' + name + '()", index.d.ts does not declare it').join('\n'));

const undocumentedEvents = [...typedEvents].filter((name) => !tableEvents.has(name)).sort();
check('every event in AuroraEventMap is in the Events table', undocumentedEvents.length === 0,
  undocumentedEvents.map((name) => 'AuroraEventMap declares "' + name + '", the Events table does not list it').join('\n'));

const inventedEvents = [...tableEvents].filter((name) => !typedEvents.has(name)).sort();
check('every event in the Events table exists in AuroraEventMap', inventedEvents.length === 0,
  inventedEvents.map((name) => 'docs/API.md documents "' + name + '", AuroraEventMap does not declare it').join('\n'));

/* ---------- event payloads ---------- */

// The table's "Data" column names the fields each listener receives. Compare those keys with the
// payload type, so a renamed field fails instead of only a renamed event. Payloads that are a
// single value (the editor, a string, a user) have no keys and are checked by name only.
const typedPayloads = new Map();
for (const line of interfaceBody('AuroraEventMap').split('\n')) {
  const payload = /^\s{2}([a-z][\w]*)\s*:\s*\{([^}]*)\}/.exec(line);
  if (!payload) continue;
  const keys = new Set([...payload[2].matchAll(/(?:^|[,;])\s*([A-Za-z_$][\w$]*)\??\s*:/g)].map((m) => m[1]));
  typedPayloads.set(payload[1], keys);
}
const tablePayloads = new Map();
for (const line of API.slice(eventsStart, commandsStart).split('\n')) {
  if (!line.startsWith('| `')) continue;
  const cells = line.split('|').map((cell) => cell.trim());
  const names = [...(cells[1] || '').matchAll(/`([a-z][\w]*)`/g)].map((m) => m[1]);
  const object = /^`?\{([^}]+)\}`?$/.exec(cells[2] || '');
  if (!object) continue;
  const keys = new Set([...object[1].matchAll(/(?:^|,)\s*([A-Za-z_$][\w$]*)/g)].map((m) => m[1]));
  for (const name of names) tablePayloads.set(name, keys);
}
const payloadProblems = [];
for (const [event, keys] of typedPayloads) {
  const documented = tablePayloads.get(event);
  if (!documented) { payloadProblems.push(event + ': no object payload in the Events table'); continue; }
  for (const key of keys) if (!documented.has(key)) payloadProblems.push(event + ': index.d.ts has "' + key + '", the table does not');
  for (const key of documented) if (!keys.has(key)) payloadProblems.push(event + ': the table has "' + key + '", index.d.ts does not');
}
check('every event payload key in the Events table matches AuroraEventMap',
  typedPayloads.size >= 7 && payloadProblems.length === 0,
  payloadProblems.join('\n') || 'only ' + typedPayloads.size + ' object payloads were found in index.d.ts');

/* Commands are deliberately not checked: the built-in registry in js/aurora-commands.js is stable,
 * but docs/API.md's Commands section documents the addCommand contract rather than listing every
 * built-in name (the toolbar and menu pages own that), so a name-by-name comparison would be a
 * second, competing list. Shortcut coverage has its own check in test/docs-shortcuts.mjs. */

console.log(ok + '/' + total + ' API coverage checks pass'
  + (typedMethods.size ? ' (' + typedMethods.size + ' methods, ' + typedEvents.size + ' events)' : ''));
if (problems.length) {
  console.error('\n' + problems.length + ' check(s) failed:');
  for (const p of problems) console.error('  - ' + p.name);
  process.exit(1);
}
