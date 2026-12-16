// Theming documentation drift.
//
// The theming page lists every custom property the editor reads or sets. That list is easy to get
// wrong in both directions: a new --aurora-* property ships undocumented, or the page keeps a
// property that was removed. This check compares the page's table rows with the tokens actually
// present in css/, js/ and the sibling AuroraToasts project.
//
//   node test/docs-tokens.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toastPath } from '../scripts/toasts-project.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/** Every `--aurora-*` name in a string. */
const tokensIn = (text) => new Set([...text.matchAll(/--aurora-[a-z0-9]+(?:-[a-z0-9]+)*(?!-)/gi)].map((m) => m[0].toLowerCase()));

function filesUnder(dir, re) {
  const out = [];
  const walk = (rel) => {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) return;
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      const child = rel + '/' + entry.name;
      if (entry.isDirectory()) walk(child);
      else if (re.test(entry.name)) out.push(child);
    }
  };
  walk(dir);
  return out;
}
const styleFiles = filesUnder('css', /\.css$/).map((file) => path.join(ROOT, file));
const scriptFiles = filesUnder('js', /\.js$/).map((file) => path.join(ROOT, file));
const toastFiles = ['auroratoasts.css', 'auroratoasts.js'].map((name) => toastPath(name));

const codeTokens = new Set();
for (const file of [...styleFiles, ...scriptFiles, ...toastFiles]) {
  for (const token of tokensIn(fs.readFileSync(file, 'utf8'))) codeTokens.add(token);
}

const page = read('docs/THEMING.md');

// Only table rows count as documentation: a token mentioned in prose or a snippet does not give the
// property a purpose, and the recipes would otherwise hide a missing row.
const documented = new Set([...page.matchAll(/^\|\s*`(--aurora-[a-z0-9]+(?:-[a-z0-9]+)*)`\s*\|/gim)].map((m) => m[1].toLowerCase()));

// Unknown names are checked against every mention, so a typo in a recipe fails too.
const mentioned = tokensIn(page);

const missing = [...codeTokens].filter((token) => !documented.has(token)).sort();
const unknown = [...mentioned].filter((token) => !codeTokens.has(token)).sort();

let failures = 0;
const check = (name, list, detail) => {
  if (list.length === 0) {
    console.log('PASS ' + name);
    return;
  }
  failures++;
  console.log('FAIL ' + name);
  for (const token of list) console.log('      ' + token + (detail ? ' — ' + detail : ''));
};

check('every --aurora-* property in css/, js/ and AuroraToasts/ has a table row in docs/THEMING.md', missing,
  'add it to the right group table, with what it controls and its default');
check('every --aurora-* property on docs/THEMING.md exists in css/, js/ or AuroraToasts/', unknown,
  'remove the row, or define the property in css/, js/ or AuroraToasts/');

console.log(`${documented.size}/${codeTokens.size} theming tokens documented`);
process.exit(failures === 0 ? 0 : 1);
