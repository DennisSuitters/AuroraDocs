#!/usr/bin/env node
// Builds the documentation as GitHub Wiki Markdown pages and writes each plugin live example as a
// standalone page under examples/plugins/ that can be opened in a browser.
//
//   node scripts/build-wiki.mjs [--out wiki] [--repo https://github.com/owner/repo] [--ref main]
//
// The wiki folder is ready to copy or push to the GitHub wiki repository: Home.md, _Sidebar.md,
// _Footer.md, one page per documentation topic and plugin, generated catalogs and copied images.
// Links to repository files and live examples use the repository address so they work on GitHub.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DOC_PAGES, pageProblems, pluginPage } from './docs-pages.mjs';
import { wikiPageName, wikiFileName, pluginPageName, pluginExamplePath } from './docs-wiki.mjs';
import { pluginDemo, demoScript } from './plugin-demos.mjs';
import { slugify } from './md-to-html.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (name, fallback = '') => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const OUT = path.resolve(ROOT, arg('out', 'wiki'));
const REF = arg('ref', (() => {
  try { return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
  catch { return 'main'; }
})() || 'main');
const REPO = (() => {
  let url = arg('repo', process.env.AD_REPO_URL || '');
  if (!url) {
    try { url = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
    catch { url = ''; }
  }
  if (!url) return '';
  const ssh = /^git@github\.com:(.+?)(?:\.git)?$/.exec(url);
  if (ssh) return 'https://github.com/' + ssh[1];
  return url.replace(/\.git$/, '').replace(/^git\+/, '');
})();
const REPO_BLOB = (rel) => REPO ? REPO + '/blob/' + REF + '/' + rel.split('/').map(encodeURIComponent).join('/') : rel;
const REPO_TREE = (rel) => REPO ? REPO + '/tree/' + REF + '/' + rel.split('/').map(encodeURIComponent).join('/') : rel;

const problems = pageProblems();
if (problems.length) {
  console.error('build-wiki: the page manifest has problems:\n  ' + problems.join('\n  '));
  process.exit(1);
}
for (const required of ['dist/auroradocs.min.js', 'plugins/manifest.json']) {
  if (!fs.existsSync(path.join(ROOT, required))) {
    console.error('build-wiki: ' + required + ' is missing; run npm run build first');
    process.exit(1);
  }
}

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const isDir = (rel) => { try { return fs.statSync(path.join(ROOT, rel)).isDirectory(); } catch { return false; } };
const kb = (bytes) => (bytes / 1024).toFixed(1) + ' KB';

const manifest = JSON.parse(read('plugins/manifest.json'));
const moduleNames = new Set((manifest.modules || []).map((e) => e.name));
const pluginEntries = (manifest.modules || []).concat(manifest.plugins || []);
const pluginTargets = new Map(pluginEntries.map((entry) => [pluginPage(entry.name), pluginPageName(entry.name)]));
const VERSION = JSON.parse(read('package.json')).version;

const targetPage = new Map(DOC_PAGES.map((page) => [page.target, wikiPageName(page.target)]));
const sourceTarget = new Map(DOC_PAGES.filter((page) => page.source)
  .map((page) => [page.source.replace(/^\.\//, ''), page.target]));

/* ---------- output state ---------- */

const STATE = path.join(ROOT, 'test', '.wiki-pages.json');
const EXAMPLE_STATE = path.join(ROOT, 'test', '.live-examples.json');
let previous = [];
try { previous = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { /* first build */ }
const wikiWritten = new Map(); // relative path in OUT -> text or null for copied asset
const exampleWritten = new Set();
const copiedAssets = new Set();

function ensureOut() { fs.mkdirSync(OUT, { recursive: true }); }
function writeWiki(rel, text) {
  const target = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, text);
  wikiWritten.set(rel, text);
}
function copyWikiAsset(repoRel, destRel = 'images/' + repoRel) {
  if (copiedAssets.has(destRel)) return destRel;
  const from = path.join(ROOT, repoRel);
  if (!fs.existsSync(from) || !fs.statSync(from).isFile()) return null;
  const to = path.join(OUT, destRel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  copiedAssets.add(destRel);
  wikiWritten.set(destRel, null);
  return destRel;
}

/* ---------- link rewriting for repository Markdown ---------- */

function normalise(rel) {
  return path.posix.normalize(String(rel).replace(/\\/g, '/')).replace(/^\.\//, '');
}
function resolveRepoPath(target, sourceRel) {
  let clean = target.replace(/^\//, '');
  if (!sourceRel) return normalise(clean);
  return normalise(path.posix.join(path.posix.dirname(sourceRel), clean));
}
function repoHref(rel) {
  return isDir(rel) ? REPO_TREE(rel) : REPO_BLOB(rel);
}
function rewriteHref(href, sourceRel, image = false) {
  const raw = String(href || '').trim();
  if (!raw || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(raw)) return href;
  const hashAt = raw.indexOf('#');
  const pathPart = hashAt >= 0 ? raw.slice(0, hashAt) : raw;
  const hash = hashAt >= 0 ? raw.slice(hashAt) : '';
  const rel = resolveRepoPath(pathPart, sourceRel);
  if (image) {
    const copied = copyWikiAsset(rel);
    return copied ? copied + hash : href;
  }
  if (sourceTarget.has(rel)) return wikiPageName(sourceTarget.get(rel)) + hash;
  if (/\.md$/i.test(rel)) {
    if (exists(rel)) return REPO_BLOB(rel) + hash;
    return href;
  }
  if (targetPage.has(rel)) return targetPage.get(rel) + hash;
  if (pluginTargets.has(rel)) return pluginTargets.get(rel) + hash;
  if (/^examples\/[A-Za-z0-9_./-]+\.html$/.test(rel)) {
    return (exists(rel) ? REPO_BLOB(rel) : raw) + hash;
  }
  if (/\.html$/i.test(rel)) {
    if (exists(rel)) return REPO_BLOB(rel) + hash;
    return href;
  }
  if (exists(rel)) return repoHref(rel) + hash;
  return href;
}
function rewriteInline(text, sourceRel) {
  // Protect inline code so examples inside backticks stay literal.
  const codes = [];
  text = text.replace(/`[^`\n]+`/g, (m) => '\u0000' + (codes.push(m) - 1) + '\u0000');
  text = text.replace(/(!?)\[([^\]]*)\]\(([^)\s]+)([^)]*)\)/g, (m, bang, label, href, rest) =>
    bang + '[' + label + '](' + rewriteHref(href, sourceRel, bang === '!') + rest + ')');
  text = text.replace(/<a\b([^>]*?)\bhref="([^"]+)"([^>]*)>/gi, (m, pre, href, post) =>
    '<a' + pre + ' href="' + rewriteHref(href, sourceRel) + '"' + post + '>');
  text = text.replace(/<img\b([^>]*?)\bsrc="([^"]+)"([^>]*)>/gi, (m, pre, src, post) =>
    '<img' + pre + ' src="' + rewriteHref(src, sourceRel, true) + '"' + post + '>');
  return text.replace(/\u0000(\d+)\u0000/g, (m, i) => codes[Number(i)]);
}
function rewriteMarkdown(markdown, sourceRel) {
  const lines = String(markdown).replace(/\r\n/g, '\n').split('\n');
  let fence = false;
  const out = [];
  let chunk = [];
  const flush = () => {
    if (!chunk.length) return;
    out.push(rewriteInline(chunk.join('\n'), sourceRel));
    chunk = [];
  };
  for (const line of lines) {
    if (/^\s*(```+|~~~+)/.test(line)) { flush(); fence = !fence; out.push(line); continue; }
    if (fence) out.push(line);
    else chunk.push(line);
  }
  flush();
  return out.join('\n');
}

/* ---------- markdown helpers for generated pages ---------- */

const mdLink = (label, target) => '[' + label + '](' + target + ')';
const pluginLink = (name) => mdLink('`' + name + '`', pluginPageName(name));
const sourceLink = (rel, label = rel) => mdLink(label, REPO_BLOB(rel));
const highlightText = (value) => String(value || '').replace(/\s+/g, ' ').trim();
const escapeHtml = (text) => String(text == null ? '' : text)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const PAGE_STYLE = 'body{font-family:system-ui,sans-serif;margin:0;padding:20px;line-height:1.5;color:#1d1f23;background:#fff}' +
  'main{max-width:900px;margin:0 auto}h1{margin-top:0}li{margin:.2rem 0}' +
  'code{background:#f3f4f6;padding:0 3px;border-radius:3px}a{color:#1d4ed8}.note{color:#374151}';
const LIVE_STYLE = PAGE_STYLE +
  'body[data-theme="dark"]{color:#e5e7eb;background:#0b1220}' +
  '.ad-demo{border:1px solid #d1d5db;border-radius:10px;margin:1rem 0;overflow:hidden;background:#fff}' +
  '#ad-demo-editor{min-height:280px}.ad-demo-setup{padding:0 .75rem}' +
  '.ad-demo-button{font:inherit;padding:.4rem .75rem;border-radius:8px;border:1px solid #d1d5db;background:#f3f4f6;color:inherit;cursor:pointer}' +
  '.ad-demo-status{color:#4b5563;font-size:13px;margin:.5rem 0 0;padding:0 .75rem .75rem}';

/** One standalone page under examples/plugins/: same depth, so the relative paths are fixed. */
function webPage({ title, style, body, head = '' }) {
  return '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>' + escapeHtml(title) + '</title>\n' +
    '<link rel="icon" href="../../favicon.svg" type="image/svg+xml">\n' + head +
    '<style>\n' + style + '\n</style>\n</head>\n<body>\n' + body + '</body>\n</html>\n';
}

/** The heading anchor GitHub Wiki makes: it keeps code-span text and drops punctuation. */
const wikiAnchor = (text) => String(text).toLowerCase().replace(/`/g, '')
  .replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s+/g, '-');

/** The second- and third-level headings of a Markdown file, outside fenced code blocks. */
function markdownHeadings(markdown) {
  const headings = [];
  let fence = false;
  for (const line of String(markdown).split('\n')) {
    if (/^\s*(```+|~~~+)/.test(line)) { fence = !fence; continue; }
    if (fence) continue;
    const match = /^(#{2,3})\s+(.+)$/.exec(line);
    if (match) {
      const text = match[2].trim();
      headings.push({ text, anchor: slugify(text) });
    }
  }
  return headings;
}

/* ---------- plugin examples ---------- */

/** Resolve a relative demo asset from the legacy plugin folder and return its path from
 * `examples/plugins/`. Paths that do not resolve to an existing project file stay as they are. */
function demoAsset(value, entryName) {
  if (typeof value !== 'string' || !value) return value;
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#)/i.test(value)) return value;
  const clean = value.split(/[?#]/)[0];
  if (!clean) return value;
  const oldPath = path.posix.normalize('plugins/' + entryName + '/' + clean);
  if (oldPath.startsWith('..') || !exists(oldPath)) return value;
  return path.posix.relative('examples/plugins', oldPath) + value.slice(clean.length);
}

function rewriteOptionPaths(value, entryName) {
  if (Array.isArray(value)) return value.map((item) => rewriteOptionPaths(item, entryName));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = rewriteOptionPaths(item, entryName);
    return out;
  }
  return demoAsset(value, entryName);
}

function rewriteDemoHtml(html, entryName) {
  return String(html || '').replace(/\b(src|href|poster)="([^"]+)"/g,
    (m, attr, value) => attr + '="' + demoAsset(value, entryName) + '"');
}

function demoPage(entry, demo) {
  const sourceHref = '../../plugins/' + entry.file;
  const minHref = '../../dist/plugins/' + entry.file.replace(/\.js$/, '.min.js');
  if (demo.skip) {
    // The skip text is written for a page two levels down, the same depth as this page.
    const body = '<main>\n<h1>' + escapeHtml(entry.name) + ' example</h1>\n' +
      '<p>' + escapeHtml(entry.description || '') + '</p>\n' +
      '<p class="note">No live editor is available for this plugin. ' + demo.skip + '</p>\n' +
      '<p><a href="' + sourceHref + '">Source</a> · ' +
      '<a href="index.html">All plugin live examples</a></p>\n' +
      '</main>\n';
    return webPage({ title: 'AuroraDocs live example: ' + entry.name, style: PAGE_STYLE, body });
  }
  const options = {
    id: 'demo-' + entry.name,
    iconPath: '../../icons/',
    langPath: '../../lang/',
    plugins: [entry.name],
    theme: 'auto',
    initialContent: rewriteDemoHtml(demo.html, entry.name)
  };
  if (demo.options) options.pluginOptions = rewriteOptionPaths(demo.options, entry.name);
  const deps = (entry.requires || []).map((r) => pluginEntries.find((p) => p.name === r)).filter(Boolean);
  const scripts = ['../../dist/auroradocs.min.js']
    .concat(demo.loadByName ? [] : deps.map((dep) => '../../dist/plugins/' + dep.file.replace(/\.js$/, '.min.js')))
    .concat(demo.loadByName ? [] : [minHref]);
  const body = '<main>\n' +
    '<p><a href="index.html">All plugin live examples</a></p>\n' +
    '<h1>' + escapeHtml(entry.name) + '</h1>\n' +
    '<p>' + escapeHtml(entry.description || '') + '</p>\n' +
    '<div class="ad-demo"' + (demo.loadByName ? ' data-load="by-name"' : '') + '>' +
    '<div id="ad-demo-editor"></div>' +
    (demo.setup ? '<p class="ad-demo-setup"><button type="button" class="ad-demo-button" id="ad-demo-setup">' +
      escapeHtml(demo.setup.label) + '</button></p>' : '') +
    '<p class="ad-demo-status" id="ad-demo-status" role="status">Loading the plugin…</p></div>\n' +
    '<p><a href="' + sourceHref + '">Source</a> · <a href="' + minHref + '">Minified</a>' +
    ' · <a href="index.html">All plugin live examples</a></p>\n' +
    '</main>\n' +
    scripts.map((src) => '<script src="' + src + '"></script>').join('\n') +
    '\n<script>' + demoScript(demo, options) + '</script>\n';
  return webPage({
    title: 'AuroraDocs live example: ' + entry.name,
    style: LIVE_STYLE,
    head: '<link rel="stylesheet" href="../../dist/auroradocs.min.css">\n',
    body
  });
}

const exampleDir = path.join(ROOT, 'examples', 'plugins');
fs.mkdirSync(exampleDir, { recursive: true });
const previousExamples = (() => { try { return JSON.parse(fs.readFileSync(EXAMPLE_STATE, 'utf8')); } catch { return []; } })();
for (const entry of pluginEntries) {
  const demo = pluginDemo(entry);
  const rel = path.relative(ROOT, path.join(ROOT, pluginExamplePath(entry.name))).split(path.sep).join('/');
  fs.writeFileSync(path.join(ROOT, rel), demoPage(entry, demo));
  exampleWritten.add(rel);
}
// A small browser index for the live plugin examples.
const exampleIndex = webPage({
  title: 'AuroraDocs plugin live examples',
  style: PAGE_STYLE,
  body: '<main>\n<h1>AuroraDocs plugin live examples</h1>\n' +
    '<p>Open any page to run the real editor with that plugin loaded. ' +
    'The same pages are linked from the GitHub Wiki plugin pages.</p>\n' +
    '<p><a href="../../index.html">Editor demo</a> · <a href="../../playground.html">Playground</a></p>\n<ul>\n' +
    pluginEntries.map((entry) =>
      '<li><a href="' + entry.name + '.html"><code>' + entry.name + '</code></a> — ' +
      escapeHtml(entry.description || 'Plugin live example') + '</li>').join('\n') +
    '\n</ul>\n</main>\n'
});
fs.writeFileSync(path.join(exampleDir, 'index.html'), exampleIndex);
exampleWritten.add('examples/plugins/index.html');
for (const old of previousExamples) {
  if (!exampleWritten.has(old) && /^examples\/plugins\/[A-Za-z0-9_-]+\.html$/.test(old)) {
    fs.rmSync(path.join(ROOT, old), { force: true });
  }
}
fs.writeFileSync(EXAMPLE_STATE, JSON.stringify([...exampleWritten].sort(), null, 2) + '\n');

/* ---------- plugin metadata ---------- */

const examplePages = fs.readdirSync(path.join(ROOT, 'examples')).filter((f) => f.endsWith('.html')).sort();
const loaderSources = ['index.html', 'playground.html']
  .concat(examplePages.map((f) => 'examples/' + f))
  .filter((target) => exists(target))
  .map((target) => ({ target, html: read(target) }));
const loadedBy = (entry) => {
  const names = ['plugins/' + entry.file, 'dist/plugins/' + entry.file.replace(/\.js$/, '.min.js')];
  return loaderSources.filter((source) => names.some((name) => source.html.indexOf(name) >= 0))
    .map((source) => source.target);
};
const headingMap = new Map();
for (const target of ['plugin-reference.html', 'api.html']) {
  const pageName = wikiPageName(target);
  const page = DOC_PAGES.find((entry) => entry.target === target);
  for (const heading of markdownHeadings(read(page.source))) {
    if (!headingMap.has(heading.anchor)) headingMap.set(heading.anchor, { page: pageName, title: heading.text });
  }
}
const linkForResolved = (rel) => exists(rel) ? mdLink(rel, repoHref(rel)) : '`' + rel + '`';
const loaderList = (targets) => targets.length
  ? targets.slice(0, 3).map((t) => mdLink('`' + t + '`', REPO_BLOB(t))).join(', ') +
    (targets.length > 3 ? ' +' + (targets.length - 3) : '')
  : '—';

/* ---------- generated wiki pages ---------- */

function generatedPluginsPage() {
  const moduleRows = pluginEntries.filter((e) => moduleNames.has(e.name)).map((e) =>
    '| ' + pluginLink(e.name) + ' | `' + (e.global || '—') + '` | ' +
    sourceLink('plugins/' + e.file, '`' + e.file.split('/').pop() + '`') + ' | ' +
    kb(fs.statSync(path.join(ROOT, 'plugins', e.file)).size) + ' | ' +
    kb(fs.statSync(path.join(ROOT, 'dist/plugins', e.file.replace(/\.js$/, '.min.js'))).size) + ' | ' +
    loaderList(loadedBy(e)) + ' |').join('\n');
  const pluginRows = pluginEntries.filter((e) => !moduleNames.has(e.name)).map((e) => {
    const req = e.requires && e.requires.length
      ? e.requires.map((r) => pluginLink(r)).join(', ') : '—';
    const content = e.content ? sourceLink('plugins/' + e.content + '/index.json', '`' + e.content + '`') : '—';
    return     '| ' + pluginLink(e.name) + ' | ' + req + ' | ' + content + ' | ' +
      sourceLink('plugins/' + e.file, '`' + e.file.split('/').pop() + '`') + ' | ' +
      kb(fs.statSync(path.join(ROOT, 'plugins', e.file)).size) + ' | ' +
      kb(fs.statSync(path.join(ROOT, 'dist/plugins', e.file.replace(/\.js$/, '.min.js'))).size) + ' | ' +
      loaderList(loadedBy(e)) + ' |';
  }).join('\n');
  const notes = pluginEntries.filter((e) => e.content).map((e) =>
    '`' + e.name + '` reads `plugins/' + e.content + '/`').join(', ');
  return [
    '# Plugins',
    '',
    pluginEntries.length + ' shipped files, each optional. Every page below is generated from ' +
      '`plugins/manifest.json` and the files on disk. Every plugin page links its live example.',
    '',
    'Pick only what you need with the bundle builder (`npm run builder`). ' +
      'See ' + mdLink('Build a bundle', wikiPageName('builder.html')) +
      ', ' + mdLink('Plugin guide', wikiPageName('plugin-guide.html')) +
      ' and ' + mdLink('Plugin reference', wikiPageName('plugin-reference.html')) + '.',
    '',
    ...(notes ? ['Content folders: ' + notes + '.', ''] : []),
    '## Base modules',
    '',
    '| Module | Global | Source | Source size | Minified | Loaded by |',
    '| --- | --- | --- | ---: | ---: | --- |',
    moduleRows,
    '',
    '## Plugins',
    '',
    '| Plugin | Needs | Content | Source | Source size | Minified | Loaded by |',
    '| --- | --- | --- | --- | ---: | ---: | --- |',
    pluginRows,
    '',
    'Each plugin has a live example page under `examples/plugins/<name>.html`; open ' +
      mdLink('the plugin live examples index', wikiPageName('examples.html') + '#plugin-live-examples') +
      ' after `npm run serve`.',
    ''
  ].join('\n');
}

function generatedExamplesPage() {
  const indexSource = read('index.html');
  const entries = [];
  for (const m of indexSource.matchAll(/<li><a href="examples\/([a-z0-9-]+\.html)">([^<]+)<\/a>:\s*([\s\S]*?)<\/li>/g)) {
    entries.push({ file: m[1], title: m[2], description: m[3].replace(/<[^>]+>/g, '').trim() });
  }
  const listed = new Set(entries.map((e) => e.file));
  for (const file of examplePages) {
    if (listed.has(file)) continue;
    const html = read('examples/' + file);
    const title = (/<title>(?:AuroraDocs\s*[–-]\s*)?([^<]+)<\/title>/.exec(html) || [])[1] || file.replace(/\.html$/, '');
    entries.push({ file, title: title.trim(), description: 'Example page.' });
  }
  entries.sort((a, b) => a.title.localeCompare(b.title));
  const lines = [
    '# Examples',
    '',
    'Every example is a complete HTML page under `examples/`. Serve the repository with ' +
      '`npm run serve` and open the example page in a browser to run it.',
    '',
    '## Example pages',
    ''
  ];
  for (const e of entries) {
    lines.push('- **' + e.title + '** — ' + e.description + ' ' +
      mdLink('Open the source', REPO_BLOB('examples/' + e.file)));
  }
  lines.push('', '## Hosted example', '',
    '- **Save a page to the CMS** — ' +
    mdLink('`examples/cms/save.html`', REPO_BLOB('examples/cms/save.html')) +
    '. Start it with `node examples/cms/server.mjs --root ./cms-data --port 8820 --site .`.');
  lines.push('', '## Plugin live examples', '',
    'Each plugin has a standalone live page in `examples/plugins/<name>.html`. Open ' +
    '`examples/plugins/index.html` through `npm run serve` to browse them all.', '');
  for (const entry of pluginEntries) {
    const demo = pluginDemo(entry);
    const description = highlightText(entry.description || 'Plugin live example').replace(/\.+$/, '');
    lines.push('- ' + pluginLink(entry.name) + ' — ' + description + '. ' +
      (demo.skip ? 'No live editor: ' + highlightText(demo.skip.replace(/<[^>]+>/g, '')) + ' '
        : mdLink('Open the source', REPO_BLOB(pluginExamplePath(entry.name))) + '.'));
  }
  lines.push('');
  return lines.join('\n');
}

function generatedIconsPage() {
  const ic = JSON.parse(read('icons/names.json'));
  const names = Array.isArray(ic.names) ? ic.names : [];
  const extras = Array.isArray(ic.extra) ? ic.extra : [];
  const mirror = new Set(Array.isArray(ic.mirror) ? ic.mirror : []);
  const owners = ic.owners && typeof ic.owners === 'object' ? ic.owners : {};
  const aliases = ic.aliases && typeof ic.aliases === 'object' ? ic.aliases : {};
  const aliasesByIcon = {};
  for (const [old, target] of Object.entries(aliases)) (aliasesByIcon[target] = aliasesByIcon[target] || []).push(old);
  const ownerName = (part) => part === 'editor' ? 'Editor' : part === 'file-manager' ? 'File manager (AuroraFM)' : part;
  const ownerLabel = (name) => String(owners[name] || '').split(',').map((p) => ownerName(p.trim())).join(' + ');
  const rows = (list) => list.map((name) => {
    const rel = 'icons/' + name + '.svg';
    const img = copyWikiAsset(rel);
    return '| ' + (img ? '![' + name + '](' + img + ')' : '—') + ' | `' + name + '` | ' +
      (ownerLabel(name) || '—') + ' | ' +
      (mirror.has(name) ? 'RTL mirror' : '—') + ' | ' +
      ((aliasesByIcon[name] || []).join(', ') || '—') + ' |';
  }).join('\n');
  const table = (list) => [
    '| Icon | Name | Owner | Notes | Aliases |',
    '| --- | --- | --- | --- | --- |',
    rows(list)
  ].join('\n');
  const lines = [
    '# Icons',
    '',
    'Every editor and plugin icon is an SVG file in `icons/`. The gallery lists each icon with its ' +
      'command name, owner, right-to-left mirror flag and aliases. The sprite, name list and inline ' +
      'map are generated by `scripts/build-icons.mjs`.',
    '',
    '## Editor icons',
    '',
    table(names),
    '',
    '## Plugin icons',
    '',
    table(extras),
    ''
  ];
  return lines.join('\n');
}

function generatedBuilderPage() {
  const lines = [
    '# Build a bundle',
    '',
    'The bundle builder is a local page generated by `scripts/build-builder.mjs`. It lists every ' +
      'plugin, computes the real minified and compressed size, and writes the script tags for the ' +
      'plugins a page needs. Run `npm run builder` (or `npm run serve`) and open `builder.html` ' +
      'at the project root in a browser.',
    '',
    '## Shipped files',
    '',
    '| File | Kind | Minified size | SHA-256 (first 12) |',
    '| --- | --- | ---: | --- |'
  ];
  let registry = null;
  try { registry = JSON.parse(read('plugins/registry.json')); } catch { /* optional */ }
  const byName = new Map((registry && registry.entries || []).map((e) => [e.name, e]));
  for (const entry of pluginEntries) {
    const min = byName.get(entry.name) && byName.get(entry.name).min;
    const size = min ? kb(min.bytes) : kb(fs.statSync(path.join(ROOT, 'dist/plugins', entry.file.replace(/\.js$/, '.min.js'))).size);
    const hash = min && min.sha256 ? '`' + min.sha256.slice(0, 12) + '`' : '—';
    lines.push('| ' + pluginLink(entry.name) + ' | ' +
      (moduleNames.has(entry.name) ? 'Base module' : 'Plugin') + ' | ' + size + ' | ' + hash + ' |');
  }
  lines.push('', 'Full details are on the ' + mdLink('Plugins', wikiPageName('plugins.html')) + ' page and in `plugins/registry.json`.', '');
  return lines.join('\n');
}

function generatedSearchPage() {
  const lines = ['# Search', '',
    'GitHub Wiki has its own search in the sidebar. This page lists every documentation page and its headings.',
    ''];
  for (const page of DOC_PAGES) {
    if (page.target === 'search.html') continue;
    const name = wikiPageName(page.target);
    lines.push('- ' + mdLink(page.title, name));
    if (page.source) {
      for (const heading of markdownHeadings(read(page.source))) {
        lines.push('  - ' + mdLink(heading.text, name + '#' + wikiAnchor(heading.text)));
      }
    }
  }
  lines.push('- ' + mdLink('Plugin catalog', wikiPageName('plugins.html')), '');
  for (const entry of pluginEntries) {
    lines.push('  - ' + pluginLink(entry.name) + (entry.description ? ' — ' + entry.description : ''));
  }
  lines.push('');
  return lines.join('\n');
}

function generatedSidebar() {
  const pages = DOC_PAGES.filter((page) => page.target !== 'search.html');
  const link = (page) => '- ' + mdLink(page.label || page.title, wikiPageName(page.target));
  const lines = ['**AuroraDocs**', ''];
  for (const page of pages.filter((entry) => !entry.menu)) lines.push(link(page));
  for (const menu of [...new Set(pages.map((entry) => entry.menu).filter(Boolean))]) {
    lines.push('', '**' + menu + '**', '');
    for (const page of pages.filter((entry) => entry.menu === menu)) lines.push(link(page));
  }
  lines.push('', '**Live examples**', '',
    '- ' + mdLink('Plugin live examples', wikiPageName('examples.html') + '#plugin-live-examples'), '');
  return lines.join('\n');
}

/* ---------- write documentation pages ---------- */

ensureOut();
for (const page of DOC_PAGES) {
  const name = wikiPageName(page.target);
  const file = name + '.md';
  let markdown;
  if (page.target === 'plugins.html') markdown = generatedPluginsPage();
  else if (page.target === 'examples.html') markdown = generatedExamplesPage();
  else if (page.target === 'icons.html') markdown = generatedIconsPage();
  else if (page.target === 'builder.html') markdown = generatedBuilderPage();
  else if (page.target === 'search.html') markdown = generatedSearchPage();
  else if (page.source) {
    markdown = rewriteMarkdown(read(page.source), page.source);
  } else {
    markdown = '# ' + page.title + '\n\n' + (page.description || '') + '\n';
  }
  if (!markdown.endsWith('\n')) markdown += '\n';
  writeWiki(file, markdown);
}

/* ---------- write plugin pages ---------- */

for (const entry of pluginEntries) {
  const source = path.join(ROOT, 'plugins', entry.file);
  const minRel = 'dist/plugins/' + entry.file.replace(/\.js$/, '.min.js');
  const depLinks = (entry.requires || []).map((r) => pluginEntries.some((p) => p.name === r)
    ? pluginLink(r) : '`' + r + '`').join(', ') || 'only the core';
  const apiAnchor = entry.api || 'plugins';
  const heading = headingMap.get(apiAnchor);
  const optionsLink = heading
    ? mdLink('Under ' + heading.title + ' in ' + heading.page, heading.page + '#' + apiAnchor)
    : mdLink('Plugin reference', wikiPageName('plugin-reference.html'));
  const content = entry.content
    ? '| Content | ' + sourceLink('plugins/' + entry.content + '/index.json', '`plugins/' + entry.content + '/index.json`') +
      ' |\n' : '';
  const demo = pluginDemo(entry);
  const loaded = loadedBy(entry);
  const lines = [
    '# `' + entry.name + '`',
    '',
    (moduleNames.has(entry.name) ? 'Base module' : 'Plugin') +
      (entry.description ? ' · ' + entry.description : '.'),
    '',
    'Loaded by: ' + (loaded.length
      ? loaded.map((t) => mdLink('`' + t + '`', REPO_BLOB(t))).join(', ') + '.'
      : 'No page loads it by default; open the live example to try it.'),
    '',
    ...(entry.note ? [entry.note, ''] : []),
    '| Item | Value |',
    '| --- | --- |',
    '| Source | ' + sourceLink('plugins/' + entry.file, '`plugins/' + entry.file + '`') + ' · ' +
      kb(fs.statSync(source).size) + ' |',
    '| Minified | ' + sourceLink(minRel, '`' + minRel + '`') + ' · ' +
      kb(fs.statSync(path.join(ROOT, minRel)).size) + ' |',
    content + '| Needs | ' + depLinks + ' |',
    '| Options | ' + optionsLink + ' |',
    '| Guide | ' + mdLink('Plugin catalog', wikiPageName('plugins.html')) + ' · ' +
      mdLink('Folders, manifest and packaging', wikiPageName('plugin-guide.html')) + ' |',
    '',
    '## Try it',
    ''
  ];
  if (demo.skip) {
    const note = highlightText(demo.skip.replace(/<a\b[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g,
      (m, href, label) => '[' + label + '](' + rewriteHref(href, 'plugins/' + entry.name + '/index.html') + ')')
      .replace(/<code>(.*?)<\/code>/g, '`$1`'));
    lines.push('No live editor: ' + note.replace(/\.+$/, '') + '.');
  } else {
    lines.push('Live example page: ' +
      mdLink('`' + pluginExamplePath(entry.name) + '`', REPO_BLOB(pluginExamplePath(entry.name))) +
      '. Serve the repository with `npm run serve`, then open ' +
      '`http://127.0.0.1:8080/' + pluginExamplePath(entry.name) + '`.');
  }
  lines.push(
    '',
    '## Load it',
    '',
    '```html',
    '<script src="dist/auroradocs.min.js"></script>',
    ...(entry.requires || []).map((r) => pluginEntries.find((p) => p.name === r))
      .filter(Boolean).map((dep) => '<script src="dist/plugins/' + dep.file.replace(/\.js$/, '.min.js') + '"></script>'),
    '<script src="' + minRel + '"></script>',
    '```',
    '',
    'Or let the page load it by name: `AuroraDocs.loadPlugins(\'' + entry.name + '\')`. ' +
      'A page inside `examples/plugins/` passes the folder as the base: ' +
      '`{ base: \'../../plugins/\' }`. Add the CSS once, from `dist/auroradocs.min.css`.',
    ''
  );
  writeWiki(wikiFileName('plugins/' + entry.name + '/index.html'), lines.join('\n'));
}

/* ---------- sidebar, footer and state ---------- */

writeWiki('_Sidebar.md', generatedSidebar());
writeWiki('_Footer.md', 'AuroraDocs v' + VERSION + ' · ' +
  (REPO ? mdLink('Source, issues and examples', REPO) : 'Source and examples are in the repository') +
  ' · generated from the repository Markdown and plugin manifest.\n');

// Remove pages or copied images from an earlier build that are no longer written.
const current = new Set(wikiWritten.keys());
for (const old of previous) {
  if (!current.has(old) && !old.endsWith('.git') && !old.startsWith('.git/')) {
    const target = path.join(OUT, old);
    if (target.startsWith(OUT + path.sep)) fs.rmSync(target, { force: true });
  }
}
const stateDir = path.dirname(STATE);
fs.mkdirSync(stateDir, { recursive: true });
fs.writeFileSync(STATE, JSON.stringify([...current].filter((f) => !f.includes('.git/') && f !== '.git').sort(), null, 2) + '\n');

const pages = [...wikiWritten.keys()].filter((f) => f.endsWith('.md')).length;
console.log('build-wiki: wrote ' + pages + ' wiki pages into ' + path.relative(ROOT, OUT) + '/');
console.log('build-wiki: wrote ' + exampleWritten.size + ' live plugin example pages into examples/plugins/');
console.log('build-wiki: ' + (REPO ? 'repository links use ' + REPO + ' at ' + REF : 'no repository address found; links to repository files stay relative'));
