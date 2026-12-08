// A translated plugin has one string object with an `en` and a `de` block. A key added to English
// and not to German silently shows English to half the readers, and nothing else in the suite looks
// at the pairs together. Keys share lines and values contain colons and braces, so the parser reads
// the block rather than matching lines.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pluginFiles } from '../scripts/plugin-files.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

/** The keys of a `{ key: 'value', ... }` object, read outside its quoted values. */
function keysOf(block) {
  const keys = new Set();
  let quote = '', expectKey = true;
  for (let i = 0; i < block.length; i++) {
    const c = block[i];
    if (quote) {
      if (c === '\\') { i++; continue; }
      if (c === quote) { quote = ''; expectKey = true; }
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === ',') { expectKey = true; continue; }
    if (!expectKey) continue;
    const m = /^([A-Za-z_]\w*)\s*:\s*/.exec(block.slice(i, i + 120));
    if (m) { keys.add(m[1]); i += m[0].length - 1; expectKey = false; continue; }
    if (/[,{}\s]/.test(c)) continue;
    expectKey = false;
  }
  return keys;
}

/** One language block, found by its opening brace and closed with a string-aware brace walk. */
function blockOf(src, lang) {
  const at = src.search(new RegExp('\\b' + lang + '\\s*:\\s*\\{'));
  if (at < 0) return null;
  const open = src.indexOf('{', at);
  let depth = 0, i = open, quote = '';
  for (; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === '\\') { i++; continue; }
      if (c === quote) quote = '';
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) break; }
  }
  return src.slice(open + 1, i);
}

const gaps = [];
const read = [];
for (const file of pluginFiles(ROOT).sort()) {
  const src = fs.readFileSync(path.join(ROOT, 'plugins', file), 'utf8');
  if (!/\bstrings\s*:/.test(src)) continue;
  const en = blockOf(src, 'en');
  const de = blockOf(src, 'de');
  if (!en || !de) { gaps.push(file + ': no ' + (en ? 'de' : 'en') + ' block'); continue; }
  const enKeys = keysOf(en), deKeys = keysOf(de);
  read.push({ file, keys: enKeys.size });
  for (const key of enKeys) if (!deKeys.has(key)) gaps.push(file + ': ' + key);
}

check('the scan reads every translated plugin', read.length >= 8 && read.every((r) => r.keys > 0),
  read.map((r) => r.file.split('/')[0] + ':' + r.keys).join(' '));
check('every English key has a German translation', gaps.length === 0, gaps.slice(0, 12).join(', '));

console.log(ok + '/' + total + ' plugin string checks pass');
process.exit(ok === total ? 0 : 1);
