// The example pages are documentation as well as demos: each one ends with an
// "Options on this page" section that must describe the options the page really sets.
//
// This check has two parts.
//
// 1. Options tables. For every examples/*.html it reads the `AuroraDocs.create(...)` calls
//    (inline script and same-folder scripts the page loads) and compares them with the two
//    option tables:
//
//      - a row counts as claimed when its "This page" / "Value here" cell is not a dash or
//        "not set". Rows with a dash document the plugin's full option list without claiming
//        the page changes them, so they are reference material and are checked for name
//        validity only;
//      - every claimed editor row must be an option the page actually sets, and every
//        top-level option the page sets must have a claimed row;
//      - the same rule applies to plugin options, written `name.key`,
//        `'name'.key` or `pluginOptions.name.key`;
//      - every row must name a real option: an editor option in DEFAULT_OPTIONS, or a key
//        the plugin documents in its source (an `Options:` comment or an
//        `Object.assign({...}, opts)` default block).
//
//    Options are found in object literals, including a shared `var opts = {...}` passed as
//    the second argument. Comments, both quote styles, nested objects and arrays are
//    tolerated. A page that configures the editor some other way is listed in INDIRECT
//    with the reason; a page with no AuroraDocs editor at all is listed in NOT_AN_EDITOR.
//
// 2. Shared shell. Every example links examples/shell.css, which holds the page chrome that
//    used to be copied into every page (body width, headings, code blocks, panels, rows,
//    buttons, logs). The rules live in an `@layer`, so a page's own rule still wins without
//    depending on link order, and they are scoped to `body.ao-page` so a page that does not
//    use the shell is untouched. Two things are checked against it:
//
//      - no page re-declares something the shell already declares for that selector. The test
//        is per declaration, not per rule, so a page that keeps a copy with one value changed
//        (a different min-height, say) is caught as well;
//      - a page that overrides the background of a shell rule also sets the text colour. The
//        shell's code block is dark with light text, so a page that swapped only the
//        background kept unreadable light-on-light text — a contrast bug no option check sees.
//
// 3. Setup source. Every page shows the code that implements its demo, and the block is
//    hand-copied, so it can drift from the call the page runs. The block is compared with the
//    page for every API the demos document — create()/createAll() options, AuroraFM.open/mount,
//    render() options and the <aurora-docs> attributes — by option names, over every setup block
//    on the page, not only the first. Short literal values are compared too (a flipped `warnH1`
//    is drift), while long demo HTML and expressions are left alone: they are presentation or
//    cannot be read statically. A framework element sample (`:content`, `content={html}`) is
//    skipped because its names belong to that framework, not to the element. Every JavaScript
//    setup block must also compile, so a broken hand edit cannot pass as "no options".
//
//    `node test/example-options.mjs --write` repairs a block's keys from its page, like
//    `scripts/option-tables.mjs --write` repairs the Default column. It refuses — with the
//    reason — when the options are an expression or a spread, or when a page has several calls,
//    rather than guessing at a rewrite.
//
//   The page reading (blocks, scripts, calls, literal values, the element) lives in
//   scripts/example-pages.mjs so the docs generator can read the same pages the same way.
//
//   node test/example-options.mjs
//
// Plain Node, no browser and no network.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import {
  decodeHtml as decode, elementAttributes, objectProperties, setupBlocks,
  scriptsForFile, configuredCalls, configuredPaths, syncSetupBlock
} from '../scripts/example-pages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXAMPLES = path.join(ROOT, 'examples');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const pages = fs.readdirSync(EXAMPLES).filter((file) => file.endsWith('.html')).sort();
// The page's own scripts, read by the shared reader. `html` is accepted so call sites can keep
// the html they already loaded; the reader needs the file to resolve same-folder scripts.
const pageScript = (html, page) => scriptsForFile(path.join(EXAMPLES, page));

let ok = 0;
let total = 0;
const problems = [];
function check(name, pass, detail) {
  total++;
  if (pass) ok++;
  else problems.push({ name, detail: detail || '' });
  console.log((pass ? 'PASS ' : 'FAIL ') + name +
    (pass || !detail ? '' : '\n      ' + String(detail).replace(/\n/g, '\n      ')));
}

// `--write` repairs a block's keys from the page, like `scripts/option-tables.mjs --write` repairs
// the Default column. It refuses rather than guesses: an expression value, a spread, or several
// calls have no single correct rewrite. Repairs happen before the checks below, so the run that
// wrote the pages also reports whether the result passes.
if (process.argv.includes('--write')) {
  let repaired = 0;
  const refused = [];
  for (const page of pages) {
    const file = path.join(EXAMPLES, page);
    const html = fs.readFileSync(file, 'utf8');
    const result = syncSetupBlock(html, pageScript(html, page));
    if (result.changed) {
      fs.writeFileSync(file, result.html);
      repaired++;
    }
    if (result.problems.length) refused.push(page + ': ' + [...new Set(result.problems)].join('; '));
  }
  console.log((repaired ? 'rewrote the setup block in ' + repaired + ' page(s)' : 'no setup block needed a rewrite') +
    (refused.length ? '\n' + refused.length + ' page(s) could not be repaired:\n  ' + refused.join('\n  ') : ''));
}

/* ---------- the option tables ---------- */
const stripTags = (text) => decode(String(text).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const NOT_CLAIMED = /^(?:—|–|-|not set|none|)$/i;

/** Tables in a page's options section, with their caption, rows, claims and row names. */
function optionTables(html) {
  const section = /<section class="ao-options"[\s\S]*?<\/section>/.exec(html);
  if (!section) return null;
  const tables = [];
  for (const table of section[0].matchAll(/<table>([\s\S]*?)<\/table>/g)) {
    const body = table[1];
    const caption = stripTags((/<caption>([\s\S]*?)<\/caption>/.exec(body) || [, ''])[1]);
    const header = [...body.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => stripTags(m[1]));
    const claimIndex = header.findIndex((cell) => /this page|value here|value on this page/i.test(cell));
    const rows = [];
    for (const tr of body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
      const cells = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
      if (!cells.length) continue;
      const codes = [...cells[0].matchAll(/<code>([\s\S]*?)<\/code>/g)].map((m) => stripTags(m[1]));
      const names = (codes.length ? codes : [stripTags(cells[0])])
        .flatMap((text) => text.split(','))
        .map((name) => name.trim())
        .filter((name) => /^'?[A-Za-z_$][\w$.'"-]*(?:\.[A-Za-z_$][\w$.'"-]*)*$/.test(name));
      const claimCell = cells[claimIndex >= 0 ? claimIndex : Math.max(cells.length - 2, 1)] || '';
      const claimText = stripTags(claimCell);
      rows.push({ names, claim: !NOT_CLAIMED.test(claimText), claimText });
    }
    tables.push({ caption, rows });
  }
  return tables;
}

/* ---------- the option shapes the tables may name ---------- */

const docsSource = read('js/auroradocs.js');
const defaultsOpen = docsSource.indexOf('{', docsSource.indexOf('var DEFAULT_OPTIONS = {'));
const DEFAULT_OPTIONS = new Set(objectProperties(docsSource, defaultsOpen).map((prop) => prop.key));

const manifest = JSON.parse(read('plugins/manifest.json'));
const pluginNames = new Set((manifest.modules || []).concat(manifest.plugins || []).map((entry) => entry.name));

/** The keys a plugin documents in its source: its `Options:` comment and default objects. */
function pluginOptionShape(name) {
  const dir = path.join(ROOT, 'plugins', name);
  if (!fs.existsSync(dir)) return new Set();
  const sourceFile = fs.readdirSync(dir).find((file) => /^aurora-.*\.js$/.test(file) && !file.includes('.min.') && !file.endsWith('.esm.js'));
  if (!sourceFile) return new Set();
  const source = fs.readFileSync(path.join(dir, sourceFile), 'utf8');
  const keys = new Set();

  const commentStart = source.indexOf('Options:');
  if (commentStart >= 0) {
    const end = source.indexOf('*/', commentStart);
    const block = source.slice(commentStart, end < 0 ? commentStart + 2000 : end);
    let started = false;
    for (const rawLine of block.split('\n')) {
      const line = rawLine.replace(/^\s*\*?\s?/, '').trim();
      if (!started) {
        if (!/^Options:/.test(line)) continue;
        started = true;
        const inline = line.slice('Options:'.length);
        for (const m of inline.matchAll(/([A-Za-z_$][\w$]*)\s*:/g)) keys.add(m[1]);
        // `Options: allowHtml (default false).` has no colon.
        const bare = /^Options:\s*([A-Za-z_$][\w$]*)\s*(?:\(|$)/.exec(line);
        if (bare) keys.add(bare[1]);
        continue;
      }
      if (!line || /^(?:Public API|Also|Methods|API|Command|With )/.test(line)) break;
      const m = /^([A-Za-z_$][\w$]*)\s*:/.exec(line);
      if (m) keys.add(m[1]);
    }
  }

  // Plugins that build their defaults with Object.assign() document them there.
  for (const m of source.matchAll(/(?:Object\.assign\(\s*\{|defaults\s*=\s*\{)/g)) {
    const open = source.indexOf('{', m.index);
    for (const prop of objectProperties(source, open)) keys.add(prop.key);
  }
  return keys;
}

const PLUGIN_OPTIONS = new Map();
for (const name of pluginNames) PLUGIN_OPTIONS.set(name, pluginOptionShape(name));

/* ---------- pages that cannot be compared the ordinary way ---------- */

// No AuroraDocs editor is created: these pages demonstrate the AuroraFM picker/embed and
// document AuroraFM's own options, which are not the editor's option set.
const NOT_AN_EDITOR = new Map([
  ['fm-dialog.html', 'demonstrates the AuroraFM picker; no AuroraDocs editor is created'],
  ['fm-embed.html', 'demonstrates the embedded AuroraFM manager; no AuroraDocs editor is created']
]);

// The editor is configured through something other than an options literal, or the page
// documents another API on purpose. Their tables are still checked for valid option names.
const INDIRECT = new Map([
  ['render.html', 'documents the AuroraDocs.render() options; its create() call is a separate example'],
  ['web-component.html', 'configured through <aurora-docs> attributes and the adapter defaults'],
  ['collapsed-side-toolbar.html', 'builds its three editors through its own opts() helper, which merges shared base options'],
  ['multiple-editors.html', 'mounts its three editors with per-element options from a function, so there is no single options literal'],
  ['dialog-transitions.html', 'builds the dialog option with Object.assign({}, state) from the form, so it is not an object literal'],
  ['dialogs.html', 'takes its lang from the ?lang= query, so the options are not a single literal']
]);

const RENDER_OPTIONS = new Set(['className', 'id', 'sanitize']);

/* ---------- run the option check ---------- */

function normaliseRowName(name) {
  const value = name.replace(/^`|`$/g, '');
  const prefixed = /^pluginOptions\.([\w-]+)\.(.+)$/.exec(value);
  if (prefixed) return { plugin: prefixed[1], key: prefixed[2] };
  // A dotted name is a plugin option only when its first segment is a shipped plugin;
  // `dialog.engine`, `save.url` and `codeView.mode` are nested editor options.
  const dotted = /^'?([\w-]+)'?\.(.+)$/.exec(value);
  if (dotted && pluginNames.has(dotted[1])) return { plugin: dotted[1], key: dotted[2] };
  return { plugin: null, key: value.replace(/^'|'$/g, '') };
}

const optionProblems = [];
for (const page of pages) {
  const html = fs.readFileSync(path.join(EXAMPLES, page), 'utf8');
  const tables = optionTables(html);
  if (!tables) {
    // A page with neither an editor nor options has nothing to document; anything else must
    // carry the section, or a reader has no way to see what the page configures.
    const hasEditor = /AuroraDocs\.create|new\s+AuroraDocs|<aurora-docs/.test(html);
    const configured = configuredPaths(pageScript(html, page));
    if (!hasEditor && configured.length === 0) continue;
    optionProblems.push(page + ': no "Options on this page" section (class="ao-options")');
    continue;
  }
  const isEditorTable = tables.filter((table) => /^Editor options/i.test(table.caption));
  const isPluginTable = tables.filter((table) => /^Plugin options/i.test(table.caption));
  const isRenderTable = tables.filter((table) => /^Options passed to AuroraDocs\.render/i.test(table.caption));

  const paths = configuredPaths(pageScript(html, page));
  const editorPaths = new Set(paths.filter((p) => p !== 'pluginOptions' && !p.startsWith('pluginOptions.')));
  const pluginPaths = new Set(paths.filter((p) => p.startsWith('pluginOptions.'))
    .map((p) => p.slice('pluginOptions.'.length)));

  if (NOT_AN_EDITOR.has(page)) {
    if (isEditorTable.length || isPluginTable.length) {
      optionProblems.push(page + ': ' + NOT_AN_EDITOR.get(page) + ', so it must not have an Editor options table');
    }
    continue;
  }
  if (isRenderTable.length) {
    for (const table of isRenderTable) {
      for (const row of table.rows) {
        for (const name of row.names) {
          if (!RENDER_OPTIONS.has(name)) {
            optionProblems.push(page + ': render table names "' + name + '", which AuroraDocs.render does not take');
          }
        }
      }
    }
  }
  if (INDIRECT.has(page)) continue;

  if (editorPaths.size && !isEditorTable.length) {
    optionProblems.push(page + ': sets editor options but has no "Editor options" table');
  }

  const claimedEditor = new Set();
  const claimedPlugin = new Set();
  for (const table of tables) {
    for (const row of table.rows) {
      for (const name of row.names) {
        const { plugin, key } = normaliseRowName(name);
        if (plugin) {
          if (!pluginNames.has(plugin)) {
            optionProblems.push(page + ': table names plugin "' + plugin + '", which is not in the manifest');
            continue;
          }
          const shape = PLUGIN_OPTIONS.get(plugin);
          const leaf = key.split('.')[0];
          if (!shape || !shape.size) {
            optionProblems.push(page + ': plugin "' + plugin + '" documents no options, so "' + key + '" cannot be checked');
          } else if (!shape.has(leaf)) {
            optionProblems.push(page + ': "' + plugin + '.' + key + '" is not an option ' + plugin + ' documents (' +
              [...shape].join(', ') + ')');
          }
          if (row.claim) claimedPlugin.add(plugin + '.' + key);
        } else if (/^Editor options/i.test(table.caption)) {
          if (!DEFAULT_OPTIONS.has(key.split('.')[0])) {
            optionProblems.push(page + ': "' + key + '" is not an option in AuroraDocs.DEFAULT_OPTIONS');
          }
          if (row.claim) claimedEditor.add(key);
        }
      }
    }
  }

  // Every option the page sets must be documented as set, and every claimed row must be real.
  for (const key of editorPaths) {
    const top = key.split('.')[0];
    if (!claimedEditor.has(key) && ![...claimedEditor].some((row) => row === top || row.startsWith(top + '.'))) {
      optionProblems.push(page + ': sets "' + top + '", but no "Editor options" row claims it');
    }
  }
  for (const row of claimedEditor) {
    if (!editorPaths.has(row) && ![...editorPaths].some((key) => key.startsWith(row + '.'))) {
      optionProblems.push(page + ': table claims "' + row + '", but the page does not set it');
    }
  }
  for (const key of pluginPaths) {
    const plugin = key.split('.')[0];
    const option = key.split('.').slice(1).join('.');
    if (!option) continue; // the plugin object itself, its keys are checked below
    const covered = [...claimedPlugin].some((row) => row === plugin + '.' + option ||
      row.startsWith(plugin + '.' + option + '.') || (plugin + '.' + option).startsWith(row + '.'));
    if (!covered) {
      optionProblems.push(page + ': sets "pluginOptions.' + plugin + '.' + option + '", but no table row claims it');
    }
  }
  for (const row of claimedPlugin) {
    const plugin = row.split('.')[0];
    const option = row.split('.').slice(1).join('.');
    if (!pluginPaths.has(plugin + '.' + option) &&
      ![...pluginPaths].some((key) => key.startsWith(plugin + '.' + option + '.'))) {
      optionProblems.push(page + ': table claims "' + plugin + '.' + option + '", but the page does not set it');
    }
  }
}

const uniqueOptionProblems = [...new Set(optionProblems)];
check('every example\'s option tables match the options it sets', uniqueOptionProblems.length === 0,
  uniqueOptionProblems.join('\n'));

/* ---------- the shared shell ---------- */

const shellPath = path.join(EXAMPLES, 'shell.css');
const shellCss = fs.existsSync(shellPath) ? fs.readFileSync(shellPath, 'utf8') : '';
check('examples/shell.css exists and holds layered shared rules',
  /@layer\s+examples-shell\s*\{/.test(shellCss), shellPath);

/** selector{declarations} pairs in a stylesheet, normalised for comparison. */
function cssRules(css) {
  const rules = [];
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1].trim().replace(/\s+/g, ' ');
    const declarations = m[2].trim().replace(/\s+/g, ' ').replace(/\s*([:;,])\s*/g, '$1');
    if (selector && !selector.startsWith('@')) rules.push({ selector, declarations });
  }
  return rules;
}

/** `a: x; b: y` as [{prop, value}], ignoring the semicolons inside a value's parentheses. */
function declarations(text) {
  const out = [];
  let depth = 0;
  let current = '';
  const add = () => {
    const colon = current.indexOf(':');
    if (colon > 0) out.push({ prop: current.slice(0, colon).trim(), value: current.slice(colon + 1).trim() });
    current = '';
  };
  for (const char of text) {
    if (char === '(') depth++;
    else if (char === ')') depth = Math.max(0, depth - 1);
    if (char === ';' && depth === 0) add();
    else current += char;
  }
  add();
  return out;
}

// `.ao-page h2` and `body.ao-page` are the same rule as the page's own `h2` / `body`.
const pageSelector = (selector) => selector.replace(/^body\.ao-page$/, 'body').replace(/^\.ao-page\s+/, '');

/** The declarations the shell sets, per selector a page would write. */
const shellBySelector = new Map();
for (const rule of cssRules(shellCss)) {
  const selector = pageSelector(rule.selector);
  const props = shellBySelector.get(selector) || new Map();
  for (const declaration of declarations(rule.declarations)) props.set(declaration.prop, declaration.value);
  shellBySelector.set(selector, props);
}

const missingShell = pages.filter((page) => {
  const html = fs.readFileSync(path.join(EXAMPLES, page), 'utf8');
  return !/<link\s+rel="stylesheet"\s+href="\.\.\/examples\/shell\.css">/.test(html);
});
check('every example page links examples/shell.css', missingShell.length === 0,
  missingShell.join(', '));

const BACKGROUNDS = ['background', 'background-color'];
const duplicated = [];
const partial = [];
for (const page of pages) {
  const html = fs.readFileSync(path.join(EXAMPLES, page), 'utf8');
  // The shell only reaches a page that marks its body, so a page that keeps its own chrome is
  // not compared with it at all.
  if (!/<body[^>]*class="ao-page"/.test(html)) continue;
  const styles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
  // A page may write one selector twice; what matters is what it ends up setting.
  const inline = new Map();
  for (const rule of cssRules(styles)) {
    const props = inline.get(rule.selector) || new Map();
    for (const declaration of declarations(rule.declarations)) props.set(declaration.prop, declaration.value);
    inline.set(rule.selector, props);
  }
  for (const [selector, props] of inline) {
    const shared = shellBySelector.get(selector);
    if (!shared) continue;
    for (const [prop, value] of props) {
      if (shared.get(prop) === value) duplicated.push(page + ': ' + selector + ' ' + prop + ': ' + value);
    }
    // A background override without a colour keeps the shell's text colour, which is light for
    // the dark code block and unreadable on a light one.
    const background = BACKGROUNDS.find((prop) => props.has(prop));
    if (background && !props.has('color') && shared.has('color')) {
      partial.push(page + ': ' + selector + ' sets ' + background + ' but not color, so it keeps the shell\'s '
        + shared.get('color') + ' text');
    }
  }
}
check('no example redeclares a declaration the shared shell already sets', duplicated.length === 0,
  duplicated.slice(0, 10).join('\n'));
check('an example that overrides a background also sets the text colour', partial.length === 0,
  partial.slice(0, 10).join('\n'));

// A page that marks itself as using the shell must load it, and the marker belongs on the
// body (the selector is body.ao-page), not on a wrapper. Pages that keep all their own chrome
// have no marker and are untouched by the layered rules.
const shellClassProblems = pages.filter((page) => {
  const html = fs.readFileSync(path.join(EXAMPLES, page), 'utf8');
  if (!/class="ao-page"/.test(html)) return false;
  return !/<body[^>]*class="ao-page"/.test(html) ||
    !/<link\s+rel="stylesheet"\s+href="\.\.\/examples\/shell\.css">/.test(html);
});
check('every page marked class="ao-page" puts it on the body and loads the shell',
  shellClassProblems.length === 0, shellClassProblems.join(', '));

// The demos are documentation: a page has to show the source that implements it, not only an
// options table. The setup is a create()/createAll()/render() call, the file manager call, or the
// custom element's own markup, in a code block a reader can copy.
const SETUP = /(?:AuroraDocs\.(?:create|createAll|render)|AuroraFM\.(?:open|mount))\s*\(|&lt;aurora-docs\b/;
const withoutSource = pages.filter((page) => {
  const html = fs.readFileSync(path.join(EXAMPLES, page), 'utf8');
  return ![...html.matchAll(/<pre[^>]*>\s*<code[^>]*>([\s\S]*?)<\/code><\/pre>/g)]
    .some((block) => SETUP.test(block[1]));
});
check('every example page shows the setup source its demo needs', withoutSource.length === 0,
  withoutSource.join(', '));

// The setup block is hand-copied, so it can drift from the call the page actually runs — the same
// failure the Default column had before it was generated. Every block that makes an editor call
// is compared, not only the first, and the comparison covers all three APIs the demos document:
// create()/createAll() options, the AuroraFM calls, render() options and the element attributes.
//
// A key missing or invented is drift. Values are compared separately, and only where both sides
// write a short literal: a demo deliberately shortens a long initialContent, which is
// presentation, but a flipped `warnH1` or a different `minWords` is the reader copying the wrong
// behaviour.
const JS_SETUP = /(?:AuroraDocs\.(?:createAll|create|render)|AuroraFM\.(?:open|mount))\s*\(/;
const setupBlocksOf = (html) => setupBlocks(html).filter((code) => JS_SETUP.test(code));
const pathSet = (calls) => [...new Set(calls.flatMap((call) => call.paths))].sort();

/** The single literal value for a path across the calls, or undefined when unknown/ambiguous. */
function agreedValue(calls, key) {
  const found = [];
  for (const call of calls) {
    if (!call.values.has(key)) continue;
    const literal = call.values.get(key);
    if (!literal) return undefined;
    found.push(JSON.stringify(literal.value));
  }
  const unique = [...new Set(found)];
  return unique.length === 1 ? JSON.parse(unique[0]) : undefined;
}

/** Short literals are the page's claim; long demo HTML and ellipses are presentation. */
function comparable(value) {
  if (typeof value === 'number' || typeof value === 'boolean' || value === null) return true;
  if (typeof value === 'string') return value.length <= 80 && !value.includes('…') && !value.includes('...');
  if (Array.isArray(value)) {
    return JSON.stringify(value).length <= 120 && value.every((item) =>
      typeof item === 'string' ? item.length <= 40 && !item.includes('…') :
        typeof item === 'number' || typeof item === 'boolean' || item === null);
  }
  return false;
}

const kindLabel = { create: 'create()', createAll: 'createAll()', render: 'render()', 'fm-open': 'AuroraFM.open()', 'fm-mount': 'AuroraFM.mount()' };

/** Compare one kind of call between the page and its blocks; returns problem lines. */
function compareSetup(page, blocks, fromPage, kind) {
  const problems = [];
  // A call whose options are an expression this reader cannot read (`opts({...})`, a shared
  // variable it cannot resolve, a render() with no options) has no name set to compare with.
  const wanted = fromPage.filter((call) => call.kind === kind && call.paths.length > 0);
  const found = blocks.flatMap((block) => block.calls.filter((call) => call.kind === kind));
  if (!wanted.length || !found.length) return problems;
  const scriptPaths = pathSet(wanted);
  const blockPaths = pathSet(found);
  const missing = scriptPaths.filter((key) => !blockPaths.includes(key));
  const invented = blockPaths.filter((key) => !scriptPaths.includes(key));
  if (missing.length || invented.length) {
    problems.push(page + ': ' + kindLabel[kind] + ' block ' +
      [missing.length ? 'omits ' + missing.join(', ') : '',
        invented.length ? 'adds ' + invented.join(', ') : ''].filter(Boolean).join('; '));
  }
  return problems;
}

const editorDrift = [];
const fmDrift = [];
const renderDrift = [];
const valueDrift = [];
let valueComparisons = 0;
for (const page of pages) {
  const html = fs.readFileSync(path.join(EXAMPLES, page), 'utf8');
  const fromPage = configuredCalls(pageScript(html, page));
  const blocks = setupBlocksOf(html).map((code) => ({ code, calls: configuredCalls(code) }));
  if (!blocks.length) continue;
  editorDrift.push(...compareSetup(page, blocks, fromPage, 'create'));
  editorDrift.push(...compareSetup(page, blocks, fromPage, 'createAll'));
  fmDrift.push(...compareSetup(page, blocks, fromPage, 'fm-open'));
  fmDrift.push(...compareSetup(page, blocks, fromPage, 'fm-mount'));
  renderDrift.push(...compareSetup(page, blocks, fromPage, 'render'));

  for (const kind of ['create', 'createAll', 'fm-open', 'fm-mount', 'render']) {
    const wanted = fromPage.filter((call) => call.kind === kind && call.paths.length > 0);
    const found = blocks.flatMap((block) => block.calls.filter((call) => call.kind === kind));
    if (!wanted.length || !found.length) continue;
    for (const key of new Set(found.flatMap((call) => call.paths))) {
      const inBlock = agreedValue(found, key);
      const inPage = agreedValue(wanted, key);
      if (inBlock === undefined || inPage === undefined) continue;
      if (!comparable(inBlock) || !comparable(inPage)) continue;
      valueComparisons++;
      if (JSON.stringify(inBlock) !== JSON.stringify(inPage)) {
        valueDrift.push(page + ': ' + kindLabel[kind] + ' block sets "' + key + '" to ' +
          JSON.stringify(inBlock) + ', the page runs ' + JSON.stringify(inPage));
      }
    }
  }
}
check('every setup source block sets the options its page\'s call sets',
  editorDrift.length === 0, editorDrift.slice(0, 12).join('\n'));
check('every AuroraFM setup block sets the options its page\'s call sets',
  fmDrift.length === 0, fmDrift.slice(0, 12).join('\n'));
check('every render() setup block sets the options its page\'s call sets',
  renderDrift.length === 0, renderDrift.slice(0, 12).join('\n'));
check('every setup source block\'s short literal values match the page\'s call',
  valueDrift.length === 0, valueDrift.slice(0, 12).join('\n'));
// A parser that silently stopped finding literals would pass the check above without comparing
// anything, so say how many values were actually read.
check('the setup comparison reads the pages\' literal values (not an empty set)',
  valueComparisons >= 30, 'compared only ' + valueComparisons + ' literal value(s)');

// The custom element is configured through attributes, so its sample is compared the same way:
// an attribute the page sets but the sample omits (or one the element does not take) is drift.
// Framework samples (`:content`, `content={html}`, `[attr.content]`) are skipped: their names are
// that framework's syntax, not attributes of <aurora-docs>.
const elementDrift = [];
for (const page of pages) {
  const html = fs.readFileSync(path.join(EXAMPLES, page), 'utf8');
  const real = elementAttributes(html).filter((tag) => !tag.framework);
  if (!real.length) continue;
  const sampleNames = new Set();
  for (const block of setupBlocks(html)) {
    for (const tag of elementAttributes(block)) {
      if (tag.framework) continue;
      for (const name of tag.attrs.keys()) sampleNames.add(name);
    }
  }
  const realNames = new Set(real.flatMap((tag) => [...tag.attrs.keys()]));
  const missing = [...realNames].filter((name) => !sampleNames.has(name));
  const invented = [...sampleNames].filter((name) => !realNames.has(name));
  if (missing.length || invented.length) {
    elementDrift.push(page + ': element sample ' +
      [missing.length ? 'omits ' + missing.join(', ') : '',
        invented.length ? 'adds ' + invented.join(', ') : ''].filter(Boolean).join('; '));
  }
}
check('every <aurora-docs> sample uses the attributes the page\'s element uses',
  elementDrift.length === 0, elementDrift.slice(0, 12).join('\n'));

// A hand edit can leave a block that no longer parses, which the name comparison happily reads
// as "no options". Compile it instead. A block that demonstrates top-level await compiles inside
// an async function; HTML lines a mixed sample starts with (`<body ...>`) are not JavaScript and
// are dropped first.
const syntaxProblems = [];
for (const page of pages) {
  const html = fs.readFileSync(path.join(EXAMPLES, page), 'utf8');
  for (const code of setupBlocksOf(html)) {
    const js = code.split('\n').filter((line) => !/^\s*<[A-Za-z/!]/.test(line)).join('\n');
    const body = /\bawait\b/.test(js) ? '(async function () {\n' + js + '\n})' : js;
    try {
      new vm.Script(body, { filename: page });
    } catch (error) {
      syntaxProblems.push(page + ': ' + String(error.message).replace(/\s+/g, ' ').trim());
    }
  }
}
check('every setup block compiles as JavaScript', syntaxProblems.length === 0,
  syntaxProblems.slice(0, 12).join('\n'));

console.log(ok + '/' + total + ' example checks pass' + (pages.length ? ' (' + pages.length + ' pages)' : ''));
if (problems.length) {
  console.error('\n' + problems.length + ' check(s) failed:');
  for (const problem of problems) console.error('  - ' + problem.name);
  process.exit(1);
}
