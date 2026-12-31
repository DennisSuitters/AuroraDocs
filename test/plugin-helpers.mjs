// Shared plugin helpers: plugins build small DOM elements with AuroraDocs.make() and escape
// text with AuroraDocs.escapeText() / AuroraDocs.dialog.escape(), so no plugin carries its own
// copy of those routines. A copy that drifts from the core one is a silent bug: it can miss a
// character in an attribute, or forget a case the core helper handles.
//
// Plain Node: it reads the shipped plugin sources and the core files, no browser.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pluginFiles, pluginChunkFiles } from '../scripts/plugin-files.mjs';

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

// Lazy chunks ship beside their plugins, so the same guard covers them too.
const files = pluginFiles(ROOT).concat(pluginChunkFiles(ROOT)).sort();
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
// Thin local names around the shared helpers are intentional, so name the files that use them:
// a new copy or a removed helper shows as a mismatch here instead of a loose lower bound.
const EXPECTED_ESCAPE_FILES = [
  'content-index/aurora-content-index.js', 'content-links/aurora-content-links.js',
  'docx/aurora-docx.js', 'ebook-export/aurora-ebook-export.js', 'forms/aurora-forms.js',
  'math/aurora-math.js', 'preview/aurora-preview.js', 'spreadsheet-paste/aurora-spreadsheet-paste.js',
  'templates/aurora-templates.js'
];
const EXPECTED_BUILDER_FILES = [
  'content-index/aurora-content-index.js', 'content-links/aurora-content-links.js',
  'forms/aurora-forms.js', 'google-fonts/aurora-google-fonts.js',
  'media-files/aurora-media-files.js', 'media-library/aurora-media-library.js',
  'preview/aurora-preview.js', 'publish-queue/aurora-publish-queue.js',
  'relations/aurora-relations.js', 'sitemap/aurora-sitemap.js',
  'slug-history/aurora-slug-history.js', 'snippets/aurora-snippets.js',
  'templates/aurora-templates.js', 'workflow/aurora-workflow.js'
];
const filesWith = (entries) => [...new Set(entries.map((entry) => entry.split(': ')[0]))].sort();
const escapeFiles = filesWith(escapeDelegates);
const builderFiles = filesWith(builderDelegates);
const missingFrom = (expected, actual) => expected.filter((f) => !actual.includes(f));
const extraIn = (expected, actual) => actual.filter((f) => !expected.includes(f));
check('the shared escape helper is used through the expected plugin files',
  missingFrom(EXPECTED_ESCAPE_FILES, escapeFiles).length === 0 && extraIn(EXPECTED_ESCAPE_FILES, escapeFiles).length === 0,
  'missing: ' + missingFrom(EXPECTED_ESCAPE_FILES, escapeFiles).join(', ')
    + '; extra: ' + extraIn(EXPECTED_ESCAPE_FILES, escapeFiles).join(', '));
check('the shared element builder is used through the expected plugin files',
  missingFrom(EXPECTED_BUILDER_FILES, builderFiles).length === 0 && extraIn(EXPECTED_BUILDER_FILES, builderFiles).length === 0,
  'missing: ' + missingFrom(EXPECTED_BUILDER_FILES, builderFiles).join(', ')
    + '; extra: ' + extraIn(EXPECTED_BUILDER_FILES, builderFiles).join(', '));
check('both lazy plugin chunks are in the helper scan',
  sources.has('forms/forms-builder.js') && sources.has('templates/templates-email.js'),
  files.filter((f) => f.includes('forms-builder') || f.includes('templates-email')).join(', '));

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

// The non-splitting range probe and normalized form attributes are shared core/runtime helpers,
// not copies inside plugins.
const format = fs.readFileSync(path.join(ROOT, 'js', 'aurora-format.js'), 'utf8');
check('the core defines and exports AuroraDocs.textNodesProbe',
  /function textNodesProbe\s*\(\s*range\s*\)/.test(format)
  && /AuroraDocs\.textNodesProbe\s*=\s*textNodesProbe\s*;/.test(format));
check('track-changes uses the shared range probe',
  /AuroraDocs\.textNodesProbe\s*\(/.test(sources.get('track-changes/aurora-track-changes.js') || ''));
const probeCopies = [];
for (const [file, source] of sources) {
  if (/NodeFilter\.SHOW_TEXT/.test(source) && /intersectsNode/.test(source)) probeCopies.push(file);
}
check('no shipped plugin keeps its own non-splitting range probe', probeCopies.length === 0, probeCopies.join('; '));
const formsRuntime = fs.readFileSync(path.join(ROOT, 'plugins', 'forms-runtime', 'aurora-forms-runtime.js'), 'utf8');
check('forms-runtime exports attributes(form)',
  /function attributes\s*\(\s*form\s*\)/.test(formsRuntime) && /\battributes:\s*attributes\b/.test(formsRuntime));
check('forms reads form attributes through forms-runtime',
  /window\.AuroraFormsRuntime\.attributes\s*\(/.test(sources.get('forms/aurora-forms.js') || ''));

// Broad source scan: no plugin should carry the old inline escape map or replace-chain pattern.
const inlineEscape = [];
for (const [file, source] of sources) {
  if (ESCAPE_EXCEPTIONS[file]) continue;
  if (/replace\(\/\[&<>"\]\/g/.test(source) || /replace\(\/&\/g,\s*'&amp;'\)/.test(source)) inlineEscape.push(file);
}
check('no plugin source contains an inline HTML-escape replace chain', inlineEscape.length === 0,
  inlineEscape.join(', '));

// Trigger menus share one caret query instead of each plugin keeping its own copy.
const triggerCopies = [];
for (const [file, source] of sources) {
  if (/lastIndexOf\s*\(\s*\w+\.trigger\s*\)/.test(source)) triggerCopies.push(file);
}
check('no shipped plugin finds the trigger before the caret itself', triggerCopies.length === 0,
  triggerCopies.join(', '));
check('the core defines and exports AuroraDocs.triggerQuery',
  /function triggerQuery\s*\(\s*ed,\s*trigger\s*\)/.test(extras)
  && /AuroraDocs\.triggerQuery\s*=\s*triggerQuery\s*;/.test(extras));
check('mention and slash use the shared trigger query',
  /AuroraDocs\.triggerQuery\s*\(/.test(sources.get('mention/aurora-mention.js') || '')
  && /AuroraDocs\.triggerQuery\s*\(/.test(sources.get('slash/aurora-slash.js') || ''));

const pending = Object.keys(ESCAPE_EXCEPTIONS).filter((f) => sources.has(f));
if (pending.length) console.log('note: allowed exceptions: ' + pending.map((f) => f + ' (' + ESCAPE_EXCEPTIONS[f] + ')').join('; '));
console.log(files.length + ' plugin files scanned');
console.log(ok + '/' + total + ' shared plugin helper checks pass');
process.exit(ok === total ? 0 : 1);
