// The sanitiser policy has one source: sanitizer/rules.json. build-sanitize.js writes it into
// js/aurora-sanitize.js (the browser) and sanitizer/rules.php (the server). This check fails if
// either generated copy has drifted, or if the PHP mirror is missing a key or value.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

// 1. The generator sees no difference, in check mode (it writes nothing).
let upToDate = true, note = '';
try {
  execFileSync('node', [path.join(ROOT, 'build-sanitize.js'), '--check'], { stdio: 'pipe' });
} catch (e) {
  upToDate = false;
  note = (e.stderr || e.stdout || '').toString().trim().split('\n')[0];
}
check('the generated sanitiser files match sanitizer/rules.json', upToDate, note);

// 2. The JSON is valid and carries the keys the sanitiser reads.
const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'sanitizer/rules.json'), 'utf8'));
const required = ['tags', 'attrs', 'styles', 'urlAttrs', 'schemes', 'dropWithContent', 'dataAttrPattern',
  'classPattern', 'classPrefixDeny', 'styleValues', 'youtubeEmbed', 'youtubeAttrs'];
const missing = required.filter(k => rules[k] === undefined);
check('sanitizer/rules.json has every required key', missing.length === 0, missing.join(', '));

// 3. Every regex in the policy compiles, and every allowed style property has a value pattern.
let bad = [];
for (const k of ['dropWithContent', 'dataAttrPattern', 'classPattern', 'youtubeEmbed']) {
  try { new RegExp(rules[k]); } catch (e) { bad.push(k); }
}
for (const k of ['href', 'default', 'img']) {
  try { new RegExp(rules.schemes[k]); } catch (e) { bad.push('schemes.' + k); }
}
const styleMissing = rules.styles.filter((prop) => typeof rules.styleValues[prop] !== 'string');
check('every allowed style property has its own value pattern', styleMissing.length === 0, styleMissing.join(', '));
check('the style value policy has a conservative default for custom properties',
  typeof rules.styleValues.default === 'string' && rules.styleValues.default.length > 0);
for (const k of Object.keys(rules.styleValues || {})) {
  try { new RegExp(rules.styleValues[k]); } catch (e) { bad.push('styleValues.' + k); }
}
check('every policy pattern compiles', bad.length === 0, bad.join(', '));
check('the old global CSS deny regex is gone', rules.styleValueDeny === undefined && rules.transformPattern === undefined);

// 4. The PHP file returns the same data as the JSON.
let php = null;
try {
  const out = execFileSync('php', ['-r',
    'echo json_encode(require "' + path.join(ROOT, 'sanitizer/rules.php').replace(/"/g, '\\"') + '");'
  ], { stdio: 'pipe' }).toString();
  php = JSON.parse(out);
} catch (e) {
  php = null;
}
const policyKeys = required;
const slice = obj => JSON.stringify(policyKeys.map(k => obj && obj[k]));
check('sanitizer/rules.php loads and matches the policy', !!php && slice(php) === slice(rules));

// 5. The browser file really carries the policy (guards a missing generated block).
const js = fs.readFileSync(path.join(ROOT, 'js/aurora-sanitize.js'), 'utf8');
check('js/aurora-sanitize.js carries the generated policy',
  js.includes('generated from sanitizer/rules.json') && js.includes('"youtubeEmbed"'));
check('js/aurora-sanitize.js no longer hard-codes the tag list',
  !/var DEFAULT_ALLOWED = \{\s*tags: \['p'/.test(js));

console.log(ok + '/' + total + ' sanitiser policy checks pass');
process.exit(ok === total ? 0 : 1);
