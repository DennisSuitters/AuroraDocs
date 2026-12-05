// The markup profile command lists are written twice: in the code (`MARKUP_OFF` and `PLAIN_SAFE`
// in js/auroradocs.js) and for the reader (docs/OPTIONS.md). This check keeps them identical, so
// adding a command to a profile cannot leave the options page describing the old set.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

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

const SOURCE = read('js/auroradocs.js');
const OPTIONS = read('docs/OPTIONS.md');

const NAMES = /'([A-Za-z][\w-]*)'/g;
const namesIn = (text) => [...String(text || '').matchAll(NAMES)].map((m) => m[1]);
const sorted = (list) => [...new Set(list)].sort();
const same = (a, b) => sorted(a).join(',') === sorted(b).join(',');

const plainSafe = /var PLAIN_SAFE = \[([\s\S]*?)\];/.exec(SOURCE);
check('the code declares its plain-text keep list', !!plainSafe);
const offBlock = (/var MARKUP_OFF = \{([\s\S]*?)\n  \};/.exec(SOURCE) || [])[1];
const entry = (mode) => {
  const body = offBlock && new RegExp(mode + ": \\[([\\s\\S]*?)\\]").exec(offBlock);
  return body ? namesIn(body[1]) : null;
};
const plainOff = entry('plain');
const emailOff = entry('email');
check('the code declares the plain and email off lists', !!plainOff && !!emailOff);
const plainKeep = plainSafe ? namesIn(plainSafe[1]) : null;

// The documented lists sit in one bullet each, so a reader and this check read the same sentence.
const documented = (mode, verb) => {
  const line = new RegExp("^- `'" + mode + "'` " + verb + ": (.+)$", 'm').exec(OPTIONS);
  return line ? [...line[1].matchAll(/`([^`]+)`/g)].map((m) => m[1]) : null;
};
const docPlainOff = documented('plain', 'turns off');
const docPlainKeep = documented('plain', 'keeps');
const docEmailOff = documented('email', 'turns off');

const compare = (name, doc, code) => {
  if (!doc) return check(name, false, 'docs/OPTIONS.md has no matching list bullet');
  const missing = sorted(code).filter((c) => !doc.includes(c));
  const extra = sorted(doc).filter((c) => !code.includes(c));
  check(name, missing.length === 0 && extra.length === 0,
    'missing from the docs: ' + (missing.join(', ') || '-') + '; not in the code: ' + (extra.join(', ') || '-'));
};

compare('the plain off list in docs/OPTIONS.md matches MARKUP_OFF', docPlainOff, plainOff || []);
compare('the plain keep list in docs/OPTIONS.md matches PLAIN_SAFE', docPlainKeep, plainKeep || []);
compare('the email off list in docs/OPTIONS.md matches MARKUP_OFF', docEmailOff, emailOff || []);

check('no command is both turned off and kept in plain',
  !(plainOff || []).some((name) => (plainKeep || []).includes(name)),
  (plainOff || []).filter((name) => (plainKeep || []).includes(name)).join(', '));
check('each documented list names a command once',
  [docPlainOff, docPlainKeep, docEmailOff].every((list) => list && new Set(list).size === list.length));

if (problems.length) {
  console.log('\ndocs-markup-lists: ' + problems.length + ' of ' + total + ' check(s) failed');
  process.exit(1);
}
console.log('\n' + total + ' markup profile documentation checks pass');
