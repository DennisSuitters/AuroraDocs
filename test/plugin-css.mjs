// The tabs, gallery and watermark content rules ship twice: in `css/auroradocs.css` scoped to
// `.aurora-editable` for the editor, and in the plugin stylesheets for published pages outside the
// editor. This check compares the two copies rule by rule, ignoring the editor scope and the
// fallback values the published copy carries for pages that do not define the editor variables.
// Watermark is generated from its plugin stylesheet into the core and the print styles.
// It reads files and runs no browser.
//
//   node test/plugin-css.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { styleRules, splitSelectors, skipString } from '../scripts/css-rules.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORE_CSS = 'css/auroradocs.css';

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 700) : ''));
};

/** Converts var(--name, fallback) to var(--name); flags a published reference without a fallback. */
function normaliseValue(value, requireFallback, problems, where) {
  const text = String(value).replace(/\s+/g, ' ').trim();
  let out = '';
  let i = 0;
  while (i < text.length) {
    const at = text.indexOf('var(', i);
    if (at < 0) { out += text.slice(i); break; }
    out += text.slice(i, at);
    let j = at + 4, depth = 1, comma = -1;
    while (j < text.length && depth) {
      const c = text[j];
      if (c === '"' || c === "'") { j = skipString(text, j); continue; }
      if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (c === ',' && depth === 1 && comma < 0) comma = j;
      j++;
    }
    if (depth) { out += text.slice(at); break; }
    const inner = text.slice(at + 4, j - 1);
    const name = (comma < 0 ? inner : inner.slice(0, comma - (at + 4))).trim();
    const fallback = comma < 0 ? '' : text.slice(comma + 1, j - 1).trim();
    if (requireFallback && !fallback) problems.push(where + ' ' + name + ' has no fallback');
    out += 'var(' + name + ')';
    i = j;
  }
  return out;
}

/** Declarations as sorted `prop:value` entries, with var() fallbacks normalised. */
function declarations(body, requireFallback, problems, selector) {
  const map = new Map();
  for (const part of String(body).split(';')) {
    const colon = part.indexOf(':');
    if (colon < 0) continue;
    const prop = part.slice(0, colon).trim().toLowerCase();
    if (!prop) continue;
    map.set(prop, normaliseValue(part.slice(colon + 1), requireFallback, problems, selector + ' ' + prop));
  }
  return [...map.entries()].sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
}

/** The rule list as sorted selector/declaration entries, with any problems collected. */
function readRules(rules, transformSelector, requireFallback) {
  const problems = [];
  const out = rules.map((rule) => {
    const scoped = transformSelector(splitSelectors(rule.selector));
    if (scoped === null) return null;
    const selector = scoped.join(', ');
    return { selector, declarations: declarations(rule.body, requireFallback, problems, selector) };
  }).filter(Boolean);
  out.sort((a, b) => a.selector < b.selector ? -1 : a.selector > b.selector ? 1 : 0);
  return { rules: out, problems };
}

const compareRules = (expected, actual) => {
  const problems = [];
  const index = (rules) => {
    const map = new Map();
    for (const rule of rules) {
      if (map.has(rule.selector)) problems.push('duplicate ' + rule.selector);
      else map.set(rule.selector, rule);
    }
    return map;
  };
  const expectedBy = index(expected);
  const actualBy = index(actual);
  for (const [selector, rule] of expectedBy) {
    if (!actualBy.has(selector)) problems.push('missing ' + selector);
    else if (JSON.stringify(rule.declarations) !== JSON.stringify(actualBy.get(selector).declarations)) {
      problems.push(selector + ' differs');
    }
  }
  for (const selector of actualBy.keys()) if (!expectedBy.has(selector)) problems.push('extra ' + selector);
  return problems;
};

const coreRules = styleRules(fs.readFileSync(path.join(ROOT, CORE_CSS), 'utf8'));
const publishedCopy = (css) => readRules(styleRules(css), (selectors) => selectors, true);

// The plugin stylesheets that copy editor content rules. Their `.ad-` classes say which scoped
// rules in the core stylesheet belong to each one.
const CONTENT_STYLESHEETS = [
  'plugins/tabs/aurora-tabs.css',
  'plugins/gallery/aurora-gallery.css',
  'plugins/timeline/aurora-timeline.css',
  'plugins/watermark/aurora-watermark.css'
];
const plugins = CONTENT_STYLESHEETS.map((file) => {
  const published = publishedCopy(fs.readFileSync(path.join(ROOT, file), 'utf8'));
  const roots = new Set();
  published.rules.forEach((rule) => splitSelectors(rule.selector).forEach((selector) => {
    const match = /^\.(ad-[\w-]+)/.exec(selector);
    if (match) roots.add(match[1]);
  }));
  const belongs = (selector) => {
    const match = /^\.(ad-[\w-]+)/.exec(selector);
    return !!match && roots.has(match[1]);
  };
  return { name: path.basename(path.dirname(file)), file, published, belongs };
});

for (const plugin of plugins) {
  const editor = readRules(coreRules, (selectors) => {
    if (!selectors.every((selector) => selector.startsWith('.aurora-editable '))) return null;
    const bare = selectors.map((selector) => selector.slice('.aurora-editable '.length));
    return bare.every(plugin.belongs) ? bare : null;
  }, false);
  const published = plugin.published;
  const problems = [
    ...published.problems,
    ...editor.problems,
    ...compareRules(published.rules, editor.rules)
  ];
  check(plugin.name + ' content rules in the editor match the published stylesheet',
    editor.rules.length > 0 && published.rules.length > 0 && problems.length === 0,
    (problems.length ? problems.join('; ') : '')
      + ' [editor ' + editor.rules.length + ', published ' + published.rules.length + ']');
  const unscoped = coreRules.flatMap((rule) => splitSelectors(rule.selector))
    .filter((selector) => !selector.startsWith('.aurora-editable ') && plugin.belongs(selector));
  check(plugin.name + ' content rules are scoped to .aurora-editable in the core stylesheet',
    unscoped.length === 0, unscoped.join(' | '));
}

// The comparison has to catch a one-value change, and require published fallbacks.
const sample = publishedCopy('.ad-gallery { margin: 12px 0; }');
const planted = compareRules(sample.rules, publishedCopy('.ad-gallery { margin: 10px 0; }').rules);
check('the comparison flags a changed declaration', planted.length === 1, JSON.stringify(planted));
const withFallback = publishedCopy('.ad-gallery { color: var(--aurora-muted, #555); }');
const editorVar = readRules(styleRules('.ad-gallery { color: var(--aurora-muted); }'),
  (selectors) => selectors, false).rules;
const noFallback = publishedCopy('.ad-gallery { color: var(--aurora-muted); }');
check('the comparison accepts a fallback in the published copy and flags a missing one',
  compareRules(withFallback.rules, editorVar).length === 0 && noFallback.problems.length === 1,
  JSON.stringify({ withFallback: withFallback.problems, noFallback: noFallback.problems }));

let generated = true, generatedNote = '';
try {
  execFileSync(process.execPath, [path.join(ROOT, 'build-watermark-css.mjs'), '--check'], { stdio: 'pipe' });
} catch (e) {
  generated = false;
  generatedNote = String(e.stderr || e.stdout || '').trim().split('\n')[0];
}
check('the watermark editor and print styles match the plugin stylesheet', generated, generatedNote);

console.log(ok + '/' + total + ' plugin CSS drift checks pass');
process.exit(ok === total ? 0 : 1);
