// Language coverage: every t('key') the source uses must exist in every shipped language, carry
// the same {placeholders} in each, and the pseudo-locale must actually translate it (a missing
// key silently falls back to English, which is what a pseudo-locale is there to expose).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

function flatten(obj, prefix, out) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? prefix + '.' + k : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}
function placeholders(value) {
  return [...String(value).matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort().join(',');
}

const langs = {};
for (const f of ['en.json', 'de.json', 'qps.json', '_template.json']) {
  langs[f.replace('.json', '')] = flatten(JSON.parse(fs.readFileSync(path.join(ROOT, 'lang', f), 'utf8')), '', {});
}

// Core files resolve through the shipped language files. Plugins carry their own string tables
// (test/i18n-keys.mjs reads every one of those), so their t() keys are not expected here.
const sources = fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js') && !f.includes('.min.')).map((f) => 'js/' + f);
const used = new Map();
for (const file of sources) {
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
  for (const m of src.matchAll(/\bt\(\s*(['"])([A-Za-z0-9_.-]+)\1\s*\)/g)) {
    if (!used.has(m[2])) used.set(m[2], file);
  }
}
const names = Object.keys(langs);
const missing = [];
for (const [key, file] of used) {
  for (const lang of names) {
    if (!(key in langs[lang])) missing.push(`${key} (${lang}) used in ${file}`);
  }
}
check(`all ${used.size} referenced keys exist in ${names.join(', ')}`, missing.length === 0, missing.slice(0, 8).join('; '));

const mismatched = [];
for (const key of Object.keys(langs.en)) {
  const en = placeholders(langs.en[key]);
  for (const lang of names) {
    if (!(key in langs[lang])) continue;
    const other = placeholders(langs[lang][key]);
    if (other !== en) mismatched.push(`${key}: en{${en}} ${lang}{${other}}`);
  }
}
check('translations keep the same {placeholders} as English', mismatched.length === 0, mismatched.slice(0, 8).join('; '));

const untranslated = [];
for (const [key] of used) {
  const qps = langs.qps[key];
  if (typeof qps === 'string' && !qps.includes('⟦')) untranslated.push(key);
}
check('the pseudo-locale translates every referenced key', untranslated.length === 0, untranslated.slice(0, 8).join(', '));

const unused = Object.keys(langs.en).filter((key) => !used.has(key));
console.log(`  coverage: ${used.size} of ${Object.keys(langs.en).length} English keys are referenced from source` +
  (unused.length ? `; not referenced: ${unused.slice(0, 6).join(', ')}${unused.length > 6 ? ', …' : ''}` : ''));

console.log(`${ok}/${total} language coverage checks pass`);
process.exit(ok === total ? 0 : 1);
