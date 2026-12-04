// Language key parity: every string in one language file must exist in the others, with a
// non-empty value. English was once missing two strings German already had (the mention hint);
// this keeps that from recurring.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LANG = path.join(ROOT, 'lang');
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

// Underscore-prefixed files are fixtures other checks write and remove; they are not shipped
// languages, so they must not take part in the parity comparison.
const files = fs.readdirSync(LANG).filter(f => f.endsWith('.json') && !f.startsWith('_')).sort();
const langs = {};
for (const f of files) {
  try {
    langs[f] = JSON.parse(fs.readFileSync(path.join(LANG, f), 'utf8'));
  } catch (e) {
    check(f + ' is valid JSON', false, e.message);
  }
}

// Flatten to "a.b.c" keys so a nested object and a dotted key compare the same way.
function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? prefix + '.' + k : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

const flat = {};
for (const [f, data] of Object.entries(langs)) flat[f] = flatten(data);

const reference = files[0];
const refKeys = Object.keys(flat[reference] || {}).sort();
check('at least one language file with strings exists', refKeys.length > 0, reference + ': ' + refKeys.length + ' keys');

for (const f of files) {
  const keys = Object.keys(flat[f] || {});
  const missing = refKeys.filter(k => !(k in (flat[f] || {})));
  const extra = keys.filter(k => !(k in (flat[reference] || {})));
  check(f + ' has every key ' + reference + ' has', missing.length === 0, missing.slice(0, 8).join(', '));
  check(f + ' has no key ' + reference + ' lacks', extra.length === 0, extra.slice(0, 8).join(', '));
  const empty = Object.entries(flat[f] || {}).filter(([, v]) => v === '' || v === null || v === undefined);
  check(f + ' has no empty values', empty.length === 0, empty.map(([k]) => k).slice(0, 8).join(', '));
  const notString = Object.entries(flat[f] || {}).filter(([, v]) => typeof v !== 'string');
  check(f + ' has only string values', notString.length === 0, notString.map(([k]) => k).slice(0, 8).join(', '));
}

// Placeholders must survive translation: a {name} in one language has to exist in the others.
const placeholder = s => (String(s).match(/\{\w+\}/g) || []).sort().join(',');
const mismatch = [];
for (const k of refKeys) {
  const expected = placeholder(flat[reference][k]);
  for (const f of files.slice(1)) {
    const other = flat[f] && flat[f][k];
    if (other !== undefined && placeholder(other) !== expected) mismatch.push(k + ' (' + f + ')');
  }
}
check('placeholders match across languages', mismatch.length === 0, mismatch.slice(0, 8).join(', '));

// Plugins carry their own string tables (en and de) in their source. A table that is only
// half translated shows English words in a German editor, so check each one for parity too.
const PLUGINS = path.join(ROOT, 'plugins');
const pluginProblems = [];
const withTables = [];
const filesWithTables = fs.readdirSync(PLUGINS)
  .filter(f => f.endsWith('.js') && !f.endsWith('.min.js'))
  .filter(f => /strings:\s*strings|strings:\s*searchPlugin\.strings/.test(fs.readFileSync(path.join(PLUGINS, f), 'utf8')))
  .sort();

// Pull the object literal after `var strings =` out of the source by matching braces, so a
// table written on one line parses the same as one spread over six.
function readTables(src) {
  const at = src.indexOf('var strings = {');
  if (at < 0) return null;
  const start = src.indexOf('{', at);
  let depth = 0, end = -1, quote = null, escaped = false;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) { end = i; break; }
  }
  if (end < 0) return null;
  try { return new Function('return ' + src.slice(start, end + 1))(); } catch (e) { return null; }
}

for (const f of filesWithTables) {
  const tables = readTables(fs.readFileSync(path.join(PLUGINS, f), 'utf8'));
  if (!tables) { pluginProblems.push(f + ': strings are not readable'); continue; }
  withTables.push(f);
  if (!tables.en) { pluginProblems.push(f + ': no en table'); continue; }
  const enKeys = Object.keys(tables.en).sort();
  for (const lang of Object.keys(tables)) {
    // Extra keys are allowed: template plugins generate field labels per locale.
    const missing = enKeys.filter(k => !(k in tables[lang]));
    if (missing.length) pluginProblems.push(f + ' ' + lang + ': missing ' + missing.join(','));
    for (const [k, v] of Object.entries(tables[lang] || {})) {
      if (typeof v !== 'string' || !v) pluginProblems.push(f + ' ' + lang + '.' + k + ': empty');
      else if (tables.en[k] && placeholder(v) !== placeholder(tables.en[k])) pluginProblems.push(f + ' ' + lang + '.' + k + ': placeholders differ');
    }
  }
}
check('every plugin string table is complete in each language', pluginProblems.length === 0, pluginProblems.slice(0, 6).join('; '));
check('every plugin that uses a string table was read', withTables.length === filesWithTables.length,
  withTables.length + '/' + filesWithTables.length);

console.log(ok + '/' + total + ' language checks pass');
process.exit(ok === total ? 0 : 1);
