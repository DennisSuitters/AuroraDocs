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
//   node test/example-options.mjs
//
// Plain Node, no browser and no network.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXAMPLES = path.join(ROOT, 'examples');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const pages = fs.readdirSync(EXAMPLES).filter((file) => file.endsWith('.html')).sort();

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

/* ---------- reading option names out of source ---------- */

/** Skips a JavaScript string, template literal or comment; returns the index after it. */
function skipLiteral(src, start) {
  const quote = src[start];
  if (quote === '/' && src[start + 1] === '/') {
    let i = start + 2;
    while (i < src.length && src[i] !== '\n') i++;
    return i;
  }
  if (quote === '/' && src[start + 1] === '*') {
    let i = start + 2;
    while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
    return Math.min(i + 2, src.length);
  }
  let i = start + 1;
  while (i < src.length) {
    if (src[i] === '\\') { i += 2; continue; }
    if (quote === '`' && src[i] === '$' && src[i + 1] === '{') {
      // Template expression: skip the balanced braces, then continue in the template.
      let depth = 0;
      i += 2;
      while (i < src.length) {
        if (src[i] === '\\') { i += 2; continue; }
        if (src[i] === '"' || src[i] === "'" || src[i] === '`') { i = skipLiteral(src, i); continue; }
        if (src[i] === '{') depth++;
        else if (src[i] === '}') { if (depth === 0) { i++; break; } depth--; }
        i++;
      }
      continue;
    }
    if (src[i] === quote) return i + 1;
    i++;
  }
  return i;
}

/**
 * The properties of the object literal at `open` (the index of its `{`), as
 * [{key, valueStart}]. Only top-level keys are returned; nested objects are left for the
 * caller to recurse into, which is what lets `pluginOptions` keep its shape.
 */
function objectProps(src, open) {
  const props = [];
  let i = open + 1;
  let brace = 0;
  let paren = 0;
  let bracket = 0;
  let atKey = true;
  while (i < src.length) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') { i = skipLiteral(src, i); continue; }
    if (c === '/' && (src[i + 1] === '/' || src[i + 1] === '*')) { i = skipLiteral(src, i); continue; }
    if (c === '{') { brace++; i++; atKey = false; continue; }
    if (c === '}') {
      if (brace === 0) break;
      brace--; i++; atKey = false; continue;
    }
    if (c === '(') { paren++; i++; continue; }
    if (c === ')') { paren--; i++; continue; }
    if (c === '[') { bracket++; i++; continue; }
    if (c === ']') { bracket--; i++; continue; }
    if (c === ',' && brace === 0 && paren === 0 && bracket === 0) {
      atKey = true; i++; continue;
    }
    if (atKey && brace === 0 && paren === 0 && bracket === 0) {
      // A comment may sit between the comma and the next key; skip it with the whitespace.
      for (;;) {
        while (i < src.length && /\s/.test(src[i])) i++;
        if (src[i] === '/' && (src[i + 1] === '/' || src[i + 1] === '*')) { i = skipLiteral(src, i); continue; }
        break;
      }
      if (src[i] === '}') break;
      let key = null;
      if (src[i] === '"' || src[i] === "'") {
        const end = skipLiteral(src, i);
        key = src.slice(i + 1, end - 1);
        i = end;
      } else if (/[A-Za-z_$]/.test(src[i] || '')) {
        let j = i;
        while (j < src.length && /[\w$]/.test(src[j])) j++;
        key = src.slice(i, j);
        i = j;
      } else {
        // Not a property start (a spread, a stray token): skip to the next top-level comma.
        atKey = false;
        i++;
        continue;
      }
      while (i < src.length && /\s/.test(src[i])) i++;
      if (key !== null && src[i] === ':') {
        props.push({ key, valueStart: i + 1 });
        atKey = false;
        i++;
      } else {
        atKey = false;
      }
      continue;
    }
    i++;
  }
  return props;
}

/** The start index of an object literal value, or -1 when the value is not one. */
function objectValueStart(src, valueStart) {
  let i = valueStart;
  while (i < src.length && /\s/.test(src[i])) i++;
  return src[i] === '{' ? i : -1;
}

/** Splits the arguments of the call whose `(` is at `open`. */
function callArgs(src, open) {
  const args = [];
  let start = open + 1;
  let depth = 0;
  let i = open + 1;
  while (i < src.length) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') { i = skipLiteral(src, i); continue; }
    if (c === '/' && (src[i + 1] === '/' || src[i + 1] === '*')) { i = skipLiteral(src, i); continue; }
    if (c === '{' || c === '(' || c === '[') depth++;
    else if (c === '}' || c === ')' || c === ']') {
      if (depth === 0 && c === ')') {
        if (src.slice(start, i).trim()) args.push({ start, end: i });
        return args;
      }
      depth--;
    } else if (c === ',' && depth === 0) {
      args.push({ start, end: i });
      start = i + 1;
    }
    i++;
  }
  return args;
}

/** Every dot path an options object sets, e.g. ['dialog', 'dialog.engine']. */
function optionPaths(src, open, prefix = '') {
  const out = [];
  for (const prop of objectProps(src, open)) {
    const full = prefix ? prefix + '.' + prop.key : prop.key;
    out.push(full);
    const nested = objectValueStart(src, prop.valueStart);
    if (nested >= 0) out.push(...optionPaths(src, nested, full));
  }
  return out;
}

/** The option paths set by every AuroraDocs.create()/new AuroraDocs() call in a script. */
function configuredPaths(script) {
  const paths = [];
  const call = /(?:AuroraDocs\.create|new\s+AuroraDocs)\s*\(/g;
  let match;
  while ((match = call.exec(script))) {
    const open = script.indexOf('(', match.index);
    const args = callArgs(script, open);
    if (args.length < 2) continue;
    const raw = script.slice(args[1].start, args[1].end).trim();
    let objectStart = -1;
    if (raw.startsWith('{')) objectStart = script.indexOf('{', args[1].start);
    else if (/^[A-Za-z_$][\w$]*$/.test(raw)) {
      // A shared `var opts = {...}` is still the page's configuration; read the literal.
      const declaration = new RegExp('(?:var|let|const)\\s+' + raw + '\\s*=\\s*\\{');
      const found = declaration.exec(script);
      if (found) objectStart = script.indexOf('{', found.index);
    }
    if (objectStart >= 0) paths.push(...optionPaths(script, objectStart));
  }
  return paths;
}

/** A page's inline scripts plus same-folder scripts it loads (csp-demo.js). */
function pageScripts(html, page) {
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => m[1]);
  for (const m of html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)) {
    const src = m[1];
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(src) || !src.endsWith('.js')) continue;
    const file = path.resolve(EXAMPLES, src);
    if (file.startsWith(EXAMPLES + path.sep) && fs.existsSync(file)) {
      scripts.push(fs.readFileSync(file, 'utf8'));
    }
  }
  return scripts.join('\n;\n');
}

/* ---------- the option tables ---------- */

const decode = (text) => text
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&amp;/g, '&');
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
const DEFAULT_OPTIONS = new Set(objectProps(docsSource, defaultsOpen).map((prop) => prop.key));

const manifest = JSON.parse(read('plugins/manifest.json'));
const pluginNames = new Set((manifest.modules || []).concat(manifest.plugins || []).map((entry) => entry.name));

/** The keys a plugin documents in its source: its `Options:` comment and default objects. */
function pluginOptionShape(name) {
  const dir = path.join(ROOT, 'plugins', name);
  if (!fs.existsSync(dir)) return new Set();
  const sourceFile = fs.readdirSync(dir).find((file) => /^aurora-.*\.js$/.test(file) && !file.includes('.min.'));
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
    for (const prop of objectProps(source, open)) keys.add(prop.key);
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
  ['dialog-transitions.html', 'builds the dialog option with Object.assign({}, state) from the form, so it is not an object literal']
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
    const configured = configuredPaths(pageScripts(html, page));
    if (!hasEditor && configured.length === 0) continue;
    optionProblems.push(page + ': no "Options on this page" section (class="ao-options")');
    continue;
  }
  const isEditorTable = tables.filter((table) => /^Editor options/i.test(table.caption));
  const isPluginTable = tables.filter((table) => /^Plugin options/i.test(table.caption));
  const isRenderTable = tables.filter((table) => /^Options passed to AuroraDocs\.render/i.test(table.caption));

  const paths = configuredPaths(pageScripts(html, page));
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

// The setup block is hand-copied, so it can drift from the create() call the page actually runs —
// the same failure the Default column had before it was generated. Compare the option names each
// side sets, not the values: a short value or a comment in the snippet is presentation, a missing
// or invented key is a reader who copies the wrong thing.
const setupBlocks = (html) => [...html.matchAll(/<pre[^>]*>\s*<code[^>]*>([\s\S]*?)<\/code><\/pre>/g)]
  .map((block) => decode(block[1]))
  .filter((code) => /(?:AuroraDocs\.create|new\s+AuroraDocs)\s*\(/.test(code));
const pathSet = (configs) => [...new Set(configs)].sort();
const sourceDrift = [];
for (const page of pages) {
  const html = fs.readFileSync(path.join(EXAMPLES, page), 'utf8');
  const fromScript = pathSet(configuredPaths(pageScripts(html, page)));
  // A page whose script configures the editor some other way is already listed in INDIRECT; there
  // is no literal to compare, and the block is checked for itself.
  if (!fromScript.length) continue;
  const block = setupBlocks(html)[0];
  if (!block) continue;                       // AuroraFM, render() and element pages say it already
  const fromBlock = pathSet(configuredPaths(block));
  if (!fromBlock.length) continue;             // the block shows an API call, not the setup
  const missing = fromScript.filter((path) => !fromBlock.includes(path));
  const invented = fromBlock.filter((path) => !fromScript.includes(path));
  if (missing.length || invented.length) {
    sourceDrift.push(page + ': ' +
      [missing.length ? 'block omits ' + missing.join(', ') : '',
        invented.length ? 'block adds ' + invented.join(', ') : ''].filter(Boolean).join('; '));
  }
}
check('every setup source block sets the options its page\'s create() call sets',
  sourceDrift.length === 0, sourceDrift.slice(0, 12).join('\n'));

console.log(ok + '/' + total + ' example checks pass' + (pages.length ? ' (' + pages.length + ' pages)' : ''));
if (problems.length) {
  console.error('\n' + problems.length + ' check(s) failed:');
  for (const problem of problems) console.error('  - ' + problem.name);
  process.exit(1);
}
