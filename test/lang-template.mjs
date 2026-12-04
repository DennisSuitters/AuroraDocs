// Translators start from lang/_template.json. It must carry every key the editor ships,
// and every real language file must be a subset of it (missing keys fall back to English).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LANG = path.join(ROOT, 'lang');
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

const read = (f) => JSON.parse(fs.readFileSync(path.join(LANG, f), 'utf8'));
const keys = (obj) => Object.keys(obj).filter(k => !k.startsWith('_')).sort();
const template = read('_template.json');
const en = read('en.json');
const templateKeys = keys(template);
const enKeys = keys(en);

check('the template exists and has a note for translators', typeof template._readme === 'string' && template._readme.length > 20);
check('the template carries every English key', templateKeys.length === enKeys.length && enKeys.every(k => templateKeys.includes(k)),
  templateKeys.length + ' template vs ' + enKeys.length + ' en keys');
check('the template has no extra editor keys', templateKeys.every(k => enKeys.includes(k)));

const shipped = fs.readdirSync(LANG).filter(f => f.endsWith('.json') && !f.startsWith('_')).sort();
check('there is at least one translated language', shipped.length >= 2, shipped.join(', '));

const problems = [];
for (const f of shipped) {
  const data = read(f);
  for (const k of keys(data)) {
    if (!enKeys.includes(k)) problems.push(f + ': unknown key ' + k);
    if (typeof data[k] !== 'string' || !data[k].trim()) problems.push(f + ': empty value for ' + k);
  }
}
check('every shipped language uses known keys with non-empty values', problems.length === 0, problems.slice(0, 5).join('; '));

const guide = path.join(ROOT, 'docs', 'TRANSLATING.md');
check('a short translation guide exists', fs.existsSync(guide) && /lang\//.test(fs.readFileSync(guide, 'utf8')));

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
check('the language files are published', pkg.files.includes('lang/'));
check('the guide is published', pkg.files.includes('docs/'));

console.log(ok + '/' + total + ' translation checks pass');
process.exit(ok === total ? 0 : 1);
