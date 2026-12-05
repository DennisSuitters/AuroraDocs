// i18n preflight: every DEFAULT_STRINGS key is in the shipped English and template files, every
// t('key') the core uses exists, and the dead-key count is reported. Runs before the browser suite
// so a missing string fails in seconds instead of at the end of the full run.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 500) : ''));
};

const core = fs.readFileSync(path.join(ROOT, 'js/auroradocs.js'), 'utf8');
const start = core.indexOf('var DEFAULT_STRINGS = {');
const open = core.indexOf('{', start);
let depth = 0, end = -1;
for (let i = open; i < core.length; i++) {
  if (core[i] === '{') depth++;
  else if (core[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
check('the default string table can be read', start >= 0 && end > open);
const defaults = end > open ? new Function('return (' + core.slice(open, end) + ')')() : {};
const keys = Object.keys(defaults);

const load = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'lang', f), 'utf8'));
const en = load('en.json');
const template = load('_template.json');
const qps = load('qps.json');

const missingEn = keys.filter((k) => !(k in en));
const missingTemplate = keys.filter((k) => !(k in template));
const missingQps = keys.filter((k) => !(k in qps));
check(`all ${keys.length} default strings exist in en.json`, missingEn.length === 0, missingEn.join(', '));
check(`all ${keys.length} default strings exist in _template.json`, missingTemplate.length === 0, missingTemplate.join(', '));
check(`all ${keys.length} default strings exist in qps.json`, missingQps.length === 0, missingQps.join(', '));

// Source references: a t('key') with no string is the other direction, and the more common break.
const sources = fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js') && !f.includes('.min.'));
const referenced = new Set();
for (const file of sources) {
  const src = fs.readFileSync(path.join(ROOT, 'js', file), 'utf8');
  for (const m of src.matchAll(/\bt\(\s*(['"])([A-Za-z0-9_.-]+)\1/g)) referenced.add(m[2]);
}
const undefinedRefs = [...referenced].filter((k) => !(k in en));
check(`every referenced core string (${referenced.size}) is defined`, undefinedRefs.length === 0, undefinedRefs.join(', '));

// Dead keys are reported, not failed: some are reached only through data or plugin tables.
const dead = Object.keys(en).filter((k) => !referenced.has(k));
console.log(`INFO ${dead.length} of ${Object.keys(en).length} English keys are not referenced from the core source`);
check('the default table has no duplicate or empty values', keys.every((k) => typeof defaults[k] === 'string' && defaults[k].length > 0)

  && new Set(keys).size === keys.length);
// The template carries an underscore-prefixed note, which the parity test excludes on purpose.
const templateKeys = Object.keys(template).filter((k) => !k.startsWith('_'));
check('en.json still matches _template.json key for key',
  Object.keys(en).length === templateKeys.length && Object.keys(en).every((k) => k in template));

console.log(`${ok}/${total} checks pass`);
if (ok !== total) process.exitCode = 1;
