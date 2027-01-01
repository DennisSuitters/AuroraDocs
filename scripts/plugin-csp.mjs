#!/usr/bin/env node
// Records the Content-Security-Policy sources each plugin needs and generates the matching
// documentation table and CSP example page from plugins/manifest.json.
//
//   node scripts/plugin-csp.mjs           writes the generated blocks and example policy
//   node scripts/plugin-csp.mjs --check   exits 1 when either file is out of date
//
// The manifest's `csp` field maps a directive name to extra sources for that directive. An empty
// object means the plugin needs nothing beyond the base policy. The base policy below matches
// examples/csp.html and the README section on Content Security Policy.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const MANIFEST = join(ROOT, 'plugins/manifest.json');
export const DOCS = join(ROOT, 'docs/PLUGIN-REFERENCE.md');
export const EXAMPLE = join(ROOT, 'examples/csp.html');

export const DOCS_START = '<!-- plugin-csp:start -->';
export const DOCS_END = '<!-- plugin-csp:end -->';
export const EXAMPLE_START = '<!-- plugin-csp:start -->';
export const EXAMPLE_END = '<!-- plugin-csp:end -->';

/** Directives a plugin may add sources to. */
export const ALLOWED_DIRECTIVES = [
  'default-src', 'script-src', 'style-src', 'img-src', 'font-src', 'media-src',
  'frame-src', 'connect-src', 'worker-src', 'child-src', 'object-src', 'base-uri',
  'form-action', 'frame-ancestors'
];

/** The base policy every AuroraDocs page needs, in directive order. */
export const BASE_CSP = Object.freeze({
  'default-src': Object.freeze(["'self'"]),
  'script-src': Object.freeze(["'self'"]),
  'style-src': Object.freeze(["'self'", "'unsafe-inline'"]),
  'img-src': Object.freeze(["'self'", 'data:']),
  'media-src': Object.freeze(["'self'"]),
  'frame-src': Object.freeze(["'self'", 'https://www.youtube.com']),
  'connect-src': Object.freeze(["'self'"]),
  'object-src': Object.freeze(["'none'"]),
  'base-uri': Object.freeze(["'none'"])
});

const DIRECTIVE_ORDER = [
  'default-src', 'script-src', 'style-src', 'img-src', 'font-src', 'media-src',
  'frame-src', 'connect-src', 'worker-src', 'child-src', 'object-src', 'base-uri',
  'form-action', 'frame-ancestors'
];

// A source expression safe to put in a policy. Host sources need a host, an optional port and an
// optional path; scheme sources allow that scheme only. No wildcard, no script hash, no eval.
const SCHEME_SOURCE = /^(?:https?|wss?|data|blob):$/;
const HOST_SOURCE = /^(?:https?|wss?):\/\/[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?(?::\d{1,5})?(?:\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]*)?$/;
const KEYWORD_SOURCE = /^'(?:self|none|strict-dynamic)'$/;
const FORBIDDEN_INLINE = /'unsafe-(?:inline|eval|hashes|wasm-unsafe-eval)'|\*/i;

export function validSource(value) {
  if (typeof value !== 'string' || !value || /\s/.test(value) || /[\u0000-\u001F\u007F]/.test(value)) return false;
  if (FORBIDDEN_INLINE.test(value)) return false;
  return KEYWORD_SOURCE.test(value) || SCHEME_SOURCE.test(value) || HOST_SOURCE.test(value);
}

/** Problems in one manifest entry's `csp` object. */
export function validateCsp(csp, label = 'entry') {
  const problems = [];
  if (!csp || typeof csp !== 'object' || Array.isArray(csp)) {
    return [label + ': csp must be an object mapping directive names to source lists'];
  }
  for (const [directive, sources] of Object.entries(csp)) {
    if (!ALLOWED_DIRECTIVES.includes(directive)) {
      problems.push(label + ': unknown CSP directive ' + directive);
      continue;
    }
    if (!Array.isArray(sources) || !sources.length) {
      problems.push(label + ': ' + directive + ' must be a non-empty array of sources');
      continue;
    }
    if (new Set(sources).size !== sources.length) {
      problems.push(label + ': ' + directive + ' repeats a source');
    }
    for (const source of sources) {
      if (!validSource(source)) problems.push(label + ': ' + directive + ' has an unsafe or invalid source ' + JSON.stringify(source));
    }
  }
  return problems;
}

/** Problems across the whole manifest, including missing metadata. */
export function validateManifest(manifest) {
  const entries = [...(manifest.modules || []), ...(manifest.plugins || [])];
  const problems = [];
  for (const entry of entries) {
    if (!Object.prototype.hasOwnProperty.call(entry, 'csp')) {
      problems.push(entry.name + ': missing csp metadata');
      continue;
    }
    problems.push(...validateCsp(entry.csp, entry.name));
  }
  return problems;
}

function cloneBase() {
  const out = {};
  for (const name of DIRECTIVE_ORDER) {
    if (BASE_CSP[name]) out[name] = BASE_CSP[name].slice();
  }
  return out;
}

function addSources(map, csp) {
  for (const [directive, sources] of Object.entries(csp || {})) {
    if (!map[directive]) map[directive] = [];
    for (const source of sources) {
      if (!map[directive].includes(source)) map[directive].push(source);
    }
  }
}

/** The full policy string for a list of manifest entries. */
export function policyForEntries(entries) {
  const map = cloneBase();
  for (const entry of entries) addSources(map, entry.csp || {});
  const names = DIRECTIVE_ORDER.filter((name) => map[name]).concat(
    Object.keys(map).filter((name) => !DIRECTIVE_ORDER.includes(name)).sort()
  );
  return names.map((name) => name + ' ' + map[name].join(' ')).join('; ');
}

/** The full policy string when a plugin and every entry it requires are loaded. */
export function policyForPlugin(name, manifest) {
  const all = [...(manifest.modules || []), ...(manifest.plugins || [])];
  const byName = new Map(all.map((entry) => [entry.name, entry]));
  const list = [];
  const seen = new Set();
  const add = (key) => {
    if (seen.has(key)) return;
    const entry = byName.get(key);
    if (!entry) return;
    seen.add(key);
    for (const dep of entry.requires || []) add(dep);
    list.push(entry);
  };
  add(name);
  return policyForEntries(list);
}

/** The policy for every plugin and module in the manifest. */
export function policyForAll(manifest) {
  return policyForEntries([...(manifest.modules || []), ...(manifest.plugins || [])]);
}

/** One-line description of an entry's extra sources, or None. */
export function cspSummary(csp) {
  const parts = Object.entries(csp || {}).map(([directive, sources]) => '`' + directive + ' ' + sources.join(' ') + '`');
  return parts.length ? parts.join('<br>') : 'None';
}

/** One-line description of an entry's declared permissions, or None. */
export function permissionsSummary(permissions) {
  const p = permissions || {};
  const parts = [];
  const list = (value) => value.map((item) => '`' + item + '`').join(', ');
  if (p.network && p.network.length) parts.push('network ' + list(p.network));
  if (p.storage && p.storage.length) parts.push('storage ' + list(p.storage));
  if (p.clipboard && p.clipboard.length) parts.push('clipboard ' + list(p.clipboard));
  if (p.download === true) parts.push('download');
  if (p.media && p.media.length) parts.push('media ' + list(p.media));
  if (p.serviceWorker === true) parts.push('serviceWorker');
  if (p.notifications === true) parts.push('notifications');
  if (p.geolocation === true) parts.push('geolocation');
  return parts.length ? parts.join('<br>') : 'None';
}

/** The generated documentation block, without the surrounding markers. */
export function buildDocsBlock(manifest) {
  const entries = [...(manifest.modules || []), ...(manifest.plugins || [])];
  const rows = entries.map((entry) => {
    const kind = (manifest.modules || []).some((m) => m.name === entry.name) ? 'module' : 'plugin';
    return '| `' + entry.name + '` | ' + kind + ' | ' + cspSummary(entry.csp) + ' | '
      + permissionsSummary(entry.permissions) + ' |';
  });
  const allPolicy = policyForAll(manifest);
  return [
    'The table below is generated from the `csp` and `permissions` fields in `plugins/manifest.json`.',
    'An entry with **None** needs no sources beyond the base policy; permission columns list the',
    'capabilities the entry declares, checked by `scripts/plugin-permissions.mjs`. Add the listed',
    'sources to a page\'s policy only when that plugin is loaded. Run `node scripts/plugin-csp.mjs`',
    'after changing the manifest; `node scripts/plugin-csp.mjs --check` fails when this table or',
    '`examples/csp.html` is out of date.',
    '',
    '| Entry | Kind | Additional CSP sources | Permissions |',
    '| --- | --- | --- | --- |',
    ...rows,
    '',
    'Base policy for the core alone:',
    '',
    '```http',
    'Content-Security-Policy: ' + policyForEntries([]),
    '```',
    '',
    'Policy when every plugin is loaded:',
    '',
    '```http',
    'Content-Security-Policy: ' + allPolicy,
    '```'
  ].join('\n');
}

/** Converts the inline Markdown returned by the summary helpers into safe HTML. */
function summaryHtml(text) {
  return String(text).split('<br>').map((part) => part
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/`([^`]+)`/g, '<code>$1</code>')).join('<br>');
}

/** The generated example-page block, without the surrounding markers. */
export function buildExampleBlock(manifest) {
  const entries = [...(manifest.modules || []), ...(manifest.plugins || [])]
    .filter((entry) => (entry.csp && Object.keys(entry.csp).length)
      || (entry.permissions && Object.keys(entry.permissions).length));
  return [
    '<h2 id="plugin-csp">Plugin CSP needs</h2>',
    '<p>This table is generated from <code>plugins/manifest.json</code> by <code>scripts/plugin-csp.mjs</code>.',
    'Plugins not listed need no sources beyond the policy in this page\'s meta tag and declare no extra permissions.</p>',
    '<table>',
    '<caption>Additional sources and declared permissions for each plugin</caption>',
    '<thead><tr><th>Plugin</th><th>Additional CSP sources</th><th>Permissions</th></tr></thead>',
    '<tbody>',
    ...entries.map((entry) => '<tr><td><code>' + entry.name + '</code></td><td>'
      + summaryHtml(cspSummary(entry.csp)) + '</td><td>'
      + summaryHtml(permissionsSummary(entry.permissions)) + '</td></tr>'),
    '</tbody>',
    '</table>',
    '<p>The full policy in the meta tag merges the base policy with every plugin\'s sources. A page',
    'that loads only a few plugins can use the base policy plus those rows. Permission declarations',
    'are checked against the plugin source by <code>scripts/plugin-permissions.mjs --check</code>.</p>'
  ].join('\n');
}

function replaceBlock(text, start, end, block, label) {
  const a = text.indexOf(start);
  const b = text.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw new Error(label + ': plugin-csp markers are missing');
  return text.slice(0, a + start.length) + '\n' + block + '\n' + text.slice(b);
}

const META_RE = /<meta http-equiv="Content-Security-Policy" content="[^"]*">/;

/** The example page with its generated policy and table block applied. */
export function buildExample(manifest, current) {
  const policy = policyForAll(manifest);
  if (!META_RE.test(current)) throw new Error('examples/csp.html: CSP meta tag is missing');
  const withPolicy = current.replace(META_RE, '<meta http-equiv="Content-Security-Policy" content="' + policy + '">');
  return replaceBlock(withPolicy, EXAMPLE_START, EXAMPLE_END, buildExampleBlock(manifest), 'examples/csp.html');
}

/** The plugin reference with its generated section applied. */
export function buildDocs(manifest, current) {
  return replaceBlock(current, DOCS_START, DOCS_END, buildDocsBlock(manifest), 'docs/PLUGIN-REFERENCE.md');
}

function main() {
  const check = process.argv.includes('--check');
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  const problems = validateManifest(manifest);
  if (problems.length) {
    for (const problem of problems) console.error('plugin-csp: ' + problem);
    process.exit(1);
  }
  if (!existsSync(DOCS) || !existsSync(EXAMPLE)) {
    console.error('plugin-csp: docs/PLUGIN-REFERENCE.md or examples/csp.html is missing');
    process.exit(1);
  }
  const docsCurrent = readFileSync(DOCS, 'utf8');
  const exampleCurrent = readFileSync(EXAMPLE, 'utf8');
  const docsNext = buildDocs(manifest, docsCurrent);
  const exampleNext = buildExample(manifest, exampleCurrent);
  const stale = [];
  if (docsNext !== docsCurrent) stale.push('docs/PLUGIN-REFERENCE.md');
  if (exampleNext !== exampleCurrent) stale.push('examples/csp.html');
  if (check) {
    if (stale.length) {
      console.error('plugin-csp: out of date: ' + stale.join(', ') + ' — run node scripts/plugin-csp.mjs');
      process.exit(1);
    }
    console.log('plugin-csp: generated CSP table and example policy are up to date');
    return;
  }
  if (stale.includes('docs/PLUGIN-REFERENCE.md')) writeFileSync(DOCS, docsNext);
  if (stale.includes('examples/csp.html')) writeFileSync(EXAMPLE, exampleNext);
  console.log('plugin-csp: wrote ' + (stale.length ? stale.join(', ') : 'nothing (already current)'));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
