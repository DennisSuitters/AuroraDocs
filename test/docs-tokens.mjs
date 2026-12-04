// Theming documentation drift.
//
// The theming page lists every custom property the editor reads or sets. That list is easy to get
// wrong in both directions: a new --aurora-* property ships undocumented, or the page keeps a
// property that was removed. This check compares the page's table rows with the tokens actually
// present in css/ and js/.
//
//   node test/docs-tokens.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/** Every `--aurora-*` name in a string. */
const tokensIn = (text) => new Set([...text.matchAll(/--aurora-[a-z0-9]+(?:-[a-z0-9]+)*(?!-)/gi)].map((m) => m[0].toLowerCase()));

const styleFiles = fs.readdirSync(path.join(ROOT, 'css'))
  .filter((name) => name.endsWith('.css'))
  .map((name) => 'css/' + name);
const scriptFiles = fs.readdirSync(path.join(ROOT, 'js'))
  .filter((name) => name.endsWith('.js'))
  .map((name) => 'js/' + name);

const codeTokens = new Set();
for (const file of [...styleFiles, ...scriptFiles]) {
  for (const token of tokensIn(read(file))) codeTokens.add(token);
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

check('every --aurora-* property in css/ and js/ has a table row in docs/THEMING.md', missing,
  'add it to the right group table, with what it controls and its default');
check('every --aurora-* property on docs/THEMING.md exists in css/ or js/', unknown,
  'remove the row, or define the property in css/ or js/');

console.log(`${documented.size}/${codeTokens.size} theming tokens documented`);
process.exit(failures === 0 ? 0 : 1);
