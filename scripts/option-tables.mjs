#!/usr/bin/env node
/**
 * The example pages end with an "Options on this page" table whose Default column is a copy of
 * the editor's own defaults. Hand-written, those copies drift: an option changes in
 * `DEFAULT_OPTIONS` and the table keeps describing the old value, which reads as documentation
 * that is wrong in exactly the place a reader goes to check it.
 *
 * So the copy is generated from the source instead:
 *
 *   - the option names come from `index.d.ts` (`AuroraDocsOptions`), the shipped surface a
 *     TypeScript user sees, so a table cannot document an option the types do not declare;
 *   - the Default cells come from `DEFAULT_OPTIONS` in js/auroradocs.js, the value the editor
 *     really starts with;
 *   - a value that is not a simple literal (an object, an array, a reference such as
 *     DEFAULT_FONTS) is left to the page, because there is no single short way to write it.
 *
 *   node scripts/option-tables.mjs           check every page, exit 1 on a stale row
 *   node scripts/option-tables.mjs --write   rewrite the stale Default cells in place
 *
 * The check prints the page, the option, the cell and the value the source has, so a failure
 * says what to read.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXAMPLES = path.join(ROOT, 'examples');
const WRITE = process.argv.includes('--write');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/* ---------- the option surface, from the declarations ---------- */

/** The members of an `export interface Name {` block, with the doc comment above each one. */
function interfaceMembers(source, name) {
  const start = source.indexOf('export interface ' + name + ' ');
  if (start < 0) return new Map();
  const open = source.indexOf('{', start);
  let depth = 0;
  let end = source.length;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }
  const body = source.slice(open + 1, end);
  const members = new Map();
  for (const match of body.matchAll(/^\s{2}([A-Za-z_$][\w$]*)\??\s*:\s*([^;]+);/gm)) {
    members.set(match[1], match[2].trim());
  }
  return members;
}

const types = read('index.d.ts');
const declared = interfaceMembers(types, 'AuroraDocsOptions');

/* ---------- the defaults, from the source ---------- */

/** The value text of each top-level key of DEFAULT_OPTIONS, comments removed. */
function defaultOptions(source) {
  const start = source.indexOf('var DEFAULT_OPTIONS = {');
  if (start < 0) throw new Error('js/auroradocs.js has no DEFAULT_OPTIONS');
  const open = source.indexOf('{', start);
  let depth = 0;
  let end = source.length;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }
  const body = source.slice(open + 1, end);
  const values = new Map();
  // Top-level `key: value,` pairs; a value runs to the comma at the same brace/paren depth.
  let i = 0;
  while (i < body.length) {
    // Whitespace, separators and comments sit between members; a `{key: text}` in a trailing
    // comment is not a member, so comments have to be skipped before a key is read.
    for (;;) {
      while (i < body.length && /[\s,]/.test(body[i])) i++;
      if (body[i] === '/' && body[i + 1] === '/') {
        while (i < body.length && body[i] !== '\n') i++;
        continue;
      }
      if (body[i] === '/' && body[i + 1] === '*') {
        const close = body.indexOf('*/', i + 2);
        i = close < 0 ? body.length : close + 2;
        continue;
      }
      break;
    }
    if (i >= body.length) break;
    const keyMatch = /^([A-Za-z_$][\w$]*)\s*:/.exec(body.slice(i));
    if (!keyMatch) { i++; continue; }
    const key = keyMatch[1];
    i += keyMatch[0].length;
    let value = '';
    let braces = 0;
    let brackets = 0;
    let parens = 0;
    let quote = '';
    while (i < body.length) {
      const char = body[i];
      if (quote) {
        value += char;
        if (char === '\\') { value += body[i + 1] || ''; i += 2; continue; }
        if (char === quote) quote = '';
        i++;
        continue;
      }
      if (char === '"' || char === "'" || char === '`') { quote = char; value += char; i++; continue; }
      if (char === '/' && body[i + 1] === '/') {
        while (i < body.length && body[i] !== '\n') i++;
        continue;
      }
      if (char === '{') braces++;
      else if (char === '}' && braces > 0) braces--;
      else if (char === '[') brackets++;
      else if (char === ']' && brackets > 0) brackets--;
      else if (char === '(') parens++;
      else if (char === ')' && parens > 0) parens--;
      else if (char === ',' && braces === 0 && brackets === 0 && parens === 0) break;
      value += char;
      i++;
    }
    values.set(key, value.trim());
  }
  return values;
}

const defaults = defaultOptions(read('js/auroradocs.js'));

/** What a table may state for an option: only a value with one obvious short spelling. */
const SIMPLE = /^(?:null|true|false|-?\d+(?:\.\d+)?|'[^']*'|"[^"]*"|\[\]|\{\})$/;

/* ---------- the tables ---------- */

const decode = (text) => text
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const stripTags = (text) => decode(String(text).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function sectionOf(html) {
  const match = /<section class="ao-options"[\s\S]*?<\/section>/.exec(html);
  return match ? match[0] : null;
}

/** The rows of the Editor options tables: option name, Default cell text and the row's HTML. */
function editorRows(section) {
  const rows = [];
  for (const table of section.matchAll(/<table>([\s\S]*?)<\/table>/g)) {
    const caption = stripTags((/<caption>([\s\S]*?)<\/caption>/.exec(table[1]) || [, ''])[1]);
    if (!/^Editor options/i.test(caption)) continue;
    const header = [...table[1].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => stripTags(m[1]));
    const nameIndex = header.findIndex((cell) => /^Option$/i.test(cell));
    const defaultIndex = header.findIndex((cell) => /^Default$/i.test(cell));
    for (const row of table[1].matchAll(/<tr[^>]*>[\s\S]*?<\/tr>/g)) {
      const cells = [...row[0].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)];
      if (!cells.length) continue;
      const code = [...cells[nameIndex < 0 ? 0 : nameIndex][1].matchAll(/<code>([\s\S]*?)<\/code>/g)]
        .map((m) => stripTags(m[1]));
      const name = (code[0] || stripTags(cells[nameIndex < 0 ? 0 : nameIndex][1])).split('.')[0].trim();
      rows.push({
        name,
        fullName: (code[0] || stripTags(cells[nameIndex < 0 ? 0 : nameIndex][1])).trim(),
        defaultIndex,
        defaultText: defaultIndex < 0 ? null : stripTags(cells[defaultIndex][1]),
        html: row[0],
        cells: cells.map((m) => m[1]),
      });
    }
  }
  return rows;
}

/* ---------- pages whose defaults come from somewhere else ---------- */

// The <aurora-docs> element resolves iconPath and langPath from the adapter file's own location,
// so its table documents the adapter's default rather than the editor's. Every other row on the
// page is still checked; only these two are not.
const ADAPTER_DEFAULTS = new Map([['web-component.html', new Set(['iconPath', 'langPath'])]]);

/* ---------- the check ---------- */

const problems = [];
const rewrites = [];
const pages = fs.readdirSync(EXAMPLES).filter((file) => file.endsWith('.html')).sort();

for (const page of pages) {
  const rel = 'examples/' + page;
  let html = read(rel);
  const section = sectionOf(html);
  if (!section) continue;
  const rows = editorRows(section);
  const updates = new Map();
  for (const row of rows) {
    if (!row.name) continue;
    if (!declared.has(row.name)) {
      problems.push(rel + ': the table documents "' + row.name + '", which index.d.ts does not declare');
      continue;
    }
    if (row.defaultIndex < 0 || row.defaultText === null) continue;
    // A nested option (codeView.mode, pluginOptions.collab.room) has its own default; the
    // top-level value is the object that holds it, which describes nothing about this row.
    if (row.fullName.includes('.')) continue;
    if (ADAPTER_DEFAULTS.get(page)?.has(row.name)) continue;
    const value = defaults.get(row.name);
    if (value === undefined || !SIMPLE.test(value)) continue;
    const documented = row.defaultText.replace(/^`|`$/g, '').trim();
    if (documented === value) continue;
    problems.push(rel + ': "' + row.name + '" says the default is "' + documented + '", the source has "' + value + '"');
    const cells = row.cells.slice();
    cells[row.defaultIndex] = '<code>' + escape(value) + '</code>';
    // Rebuild the row cell by cell: every <td> in order, with the Default cell replaced.
    let index = 0;
    updates.set(row.html, row.html.replace(/<td([^>]*)>[\s\S]*?<\/td>/g, (whole, attrs) => {
      const cell = index < cells.length ? '<td' + attrs + '>' + cells[index] + '</td>' : whole;
      index++;
      return cell;
    }));
  }
  if (!updates.size) continue;
  let updated = html;
  for (const [before, after] of updates) updated = updated.replace(before, after);
  rewrites.push({ rel, page, html: updated, count: updates.size });
}

if (WRITE) {
  for (const rewrite of rewrites) fs.writeFileSync(path.join(ROOT, rewrite.rel), rewrite.html);
  console.log(rewrites.length
    ? 'wrote ' + rewrites.reduce((n, r) => n + r.count, 0) + ' Default cells in ' + rewrites.length + ' page(s)'
    : 'every Default cell already matches the source');
  process.exit(0);
}

if (problems.length) {
  console.log('FAIL ' + problems.length + ' option-table row(s) do not match the source');
  for (const problem of problems) console.log('      ' + problem);
  console.log('\nRun `node scripts/option-tables.mjs --write` to regenerate the Default cells.');
  process.exit(1);
}

console.log('PASS ' + pages.length + ' example pages: every documented default matches index.d.ts and DEFAULT_OPTIONS');
process.exit(0);
