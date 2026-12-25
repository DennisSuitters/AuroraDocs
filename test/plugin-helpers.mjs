// Shared plugin helpers: plugins build small DOM elements with AuroraDocs.make() and escape
// text with AuroraDocs.escapeText() / AuroraDocs.dialog.escape(), so no plugin carries its own
// copy of those routines. A copy that drifts from the core one is a silent bug: it can miss a
// character in an attribute, or forget a case the core helper handles.
//
// Plain Node: it reads the shipped plugin sources and the core files, no browser.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pluginFiles } from '../scripts/plugin-files.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

// markdown-core is a standalone UMD module: the Node Markdown tests require() it directly, with
// no browser and no AuroraDocs global, so it keeps its own escape. Every other shipped plugin
// delegates to the core helpers.
const ESCAPE_EXCEPTIONS = {
  'markdown-core/aurora-markdown-core.js': 'standalone UMD module, runs in Node without AuroraDocs'
};

/** The body of a function whose opening brace starts at `open` (the index of `{`). */
function bodyOf(source, open) {
  let depth = 1, i = open + 1;
  while (i < source.length && depth) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') depth--;
    i++;
  }
  return source.slice(open + 1, i - 1);
}

/** Every named function declaration with its parameter list and body. */
function functionsIn(source) {
  const out = [];
  const re = /function\s+([A-Za-z0-9_$]+)\s*\(([^)]*)\)\s*\{/g;
  let m;
  while ((m = re.exec(source)) !== null) {
    out.push({ name: m[1], params: m[2].trim(), body: bodyOf(source, m.index + m[0].length - 1) });
  }
  return out;
}

const files = pluginFiles(ROOT);
const sources = new Map(files.map((f) => [f, fs.readFileSync(path.join(ROOT, 'plugins', f), 'utf8')]));

const escapeCopies = [];
const escapeDelegates = [];
const builderCopies = [];
const builderDelegates = [];
const makeDelegatesMissing = [];
const ESCAPE_NAME = /^(escapeHtml|escapeHTML|escapeXml|esc|escText|escAttr)$/;

for (const [file, source] of sources) {
  for (const fn of functionsIn(source)) {
    const isEscapeName = ESCAPE_NAME.test(fn.name);
    const hasEscapeBody = /&amp;/.test(fn.body) && /\.replace\(/.test(fn.body);
    if (isEscapeName || hasEscapeBody) {
      if (hasEscapeBody) {
        if (!ESCAPE_EXCEPTIONS[file]) escapeCopies.push(file + ': ' + fn.name + '()');
        continue;
      }
      if (/AuroraDocs\.escapeText\s*\(/.test(fn.body) || /AuroraDocs\.dialog\.escape\s*\(/.test(fn.body)) {
        escapeDelegates.push(file + ': ' + fn.name);
      } else {
        makeDelegatesMissing.push(file + ': ' + fn.name + '() does not call a core escape helper');
      }
    }
    // A DOM element builder is the one that takes (tag, attrs, ...). Semantic helpers called make
    // (the callout box, an equation) are not element builders and do not match.
    if (fn.name === 'make' && /^tag\s*(,|$)/.test(fn.params)) {
      if (/document\.createElement\s*\(/.test(fn.body)) {
        if (!ESCAPE_EXCEPTIONS[file]) builderCopies.push(file + ': ' + fn.name + '()');
      } else if (/AuroraDocs\.make\s*\(/.test(fn.body) || /AuroraContentIndex\.make\s*\(/.test(fn.body)) {
        builderDelegates.push(file + ': ' + fn.name);
      } else {
        makeDelegatesMissing.push(file + ': ' + fn.name + '() does not call AuroraDocs.make()');
      }
    }
  }
}

check('no shipped plugin keeps its own HTML-escaping implementation', escapeCopies.length === 0,
  escapeCopies.join('; '));
check('no shipped plugin keeps its own DOM element-builder implementation', builderCopies.length === 0,
  builderCopies.join('; '));
check('every local escape helper delegates to the core escape', makeDelegatesMissing.length === 0,
  makeDelegatesMissing.join('; '));
check('the shared escape helper is used through thin local names where code calls it often',
  escapeDelegates.length >= 3, escapeDelegates.length + ' delegates: ' + escapeDelegates.join(', '));
check('the shared element builder is used through thin local names where code calls it often',
  builderDelegates.length >= 4, builderDelegates.length + ' delegates: ' + builderDelegates.join(', '));

// The helpers must exist in the core, and be exported on AuroraDocs for plugins to call.
const core = fs.readFileSync(path.join(ROOT, 'js', 'auroradocs.js'), 'utf8');
const extras = fs.readFileSync(path.join(ROOT, 'js', 'aurora-extras.js'), 'utf8');
const modals = fs.readFileSync(path.join(ROOT, 'js', 'aurora-modals.js'), 'utf8');
check('the core defines and exports AuroraDocs.make', /function make\s*\(\s*tag,\s*attrs,\s*children\s*\)/.test(core)
  && /AuroraDocs\.make\s*=\s*make\s*;/.test(core));
check('the core defines and exports AuroraDocs.escapeText',
  /AuroraDocs\.escapeText\s*=\s*escapeText\s*;/.test(extras));
check('the dialog kit exposes escape() on top of escapeText',
  /AuroraDocs\.dialog\s*=\s*\{/.test(modals) && /\bescape:\s*escape\b/.test(modals)
  && /AuroraDocs\.escapeText\s*\(/.test(modals));

// Broad source scan: no plugin should carry the old inline escape map or replace-chain pattern.
const inlineEscape = [];
for (const [file, source] of sources) {
  if (ESCAPE_EXCEPTIONS[file]) continue;
  if (/replace\(\/\[&<>"\]\/g/.test(source) || /replace\(\/&\/g,\s*'&amp;'\)/.test(source)) inlineEscape.push(file);
}
check('no plugin source contains an inline HTML-escape replace chain', inlineEscape.length === 0,
  inlineEscape.join(', '));

const pending = Object.keys(ESCAPE_EXCEPTIONS).filter((f) => sources.has(f));
if (pending.length) console.log('note: allowed exceptions: ' + pending.map((f) => f + ' (' + ESCAPE_EXCEPTIONS[f] + ')').join('; '));
console.log(files.length + ' plugin files scanned');
console.log(ok + '/' + total + ' shared plugin helper checks pass');
process.exit(ok === total ? 0 : 1);
