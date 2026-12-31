#!/usr/bin/env node
// Builds the documentation into the project root as plain HTML: the guide, the reference pages, a
// page per plugin, the examples gallery, the builder, security notes, the changelog, a developer
// guide and a search page. Every page shares one cross-linked navigation, a table of contents and
// previous/next links, and links are rewritten so the Markdown sources' relative paths resolve.
//
// The pages sit beside the files they describe (css/, js/, dist/, examples/, docs/), so there is
// nothing to copy and no server of its own: open docs.html through the local Apache vhost.
//
// Usage: node build-docs.mjs [--force]
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync, existsSync, writeFileSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderMarkdown, documentPage, escapeHtml, slugify } from './scripts/md-to-html.mjs';
import { splitReleases } from './scripts/changelog-pages.mjs';
import { DOC_PAGES, navigation, pageProblems, pluginPage } from './scripts/docs-pages.mjs';
import { hostFileContents } from './scripts/docs-host-files.mjs';
import { descriptionOf, descriptionProblems } from './scripts/docs-descriptions.mjs';
import { pluginDemo } from './scripts/plugin-demos.mjs';
import {
  setupSource as readSetupSource,
  escapeHtml as escapeSnippet,
  loadedAssets,
  scriptsForFile
} from './scripts/example-pages.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));

if (!existsSync(join(ROOT, 'dist', 'auroradocs.min.js'))) {
  console.error('build-docs: run npm run build first');
  process.exit(1);
}
for (const required of ['examples', 'plugins', 'docs']) {
  if (!existsSync(join(ROOT, required))) {
    console.error('build-docs: ' + required + '/ is missing');
    process.exit(1);
  }
}

// The manifest is the page set, so a broken entry stops the build before it writes 74 pages.
const manifestProblems = pageProblems();
for (const page of DOC_PAGES) {
  if (page.source && !existsSync(join(ROOT, page.source))) {
    manifestProblems.push(page.target + ': the source ' + page.source + ' is missing');
  }
}
if (manifestProblems.length) {
  console.error('build-docs: the page manifest has problems:\n  ' + manifestProblems.join('\n  '));
  process.exit(1);
}

/* ---------- reuse an unchanged build ---------- */

// The suite builds these pages about ten times per run — docs-site, site-payload, docs-drift,
// site-freshness and the size tools each want a built tree — and every build renders all 75 pages
// again. The inputs are hashed, so a tree the last build already covered is answered without
// rendering a page again. The stamp also records the origin, because the pages name it in their
// canonical and preview tags: a stamp made for another address, or for none, is rebuilt. The check
// is deliberately conservative: a page that is missing or older than the sources is rebuilt, which
// is also how `test/site-freshness.mjs` ages a page and gets a real rebuild out of the size tooling.
// `--force` (or AD_DOCS_FORCE=1) is for a caller that needs the write itself rather than the output,
// and it is the only bypass.
const STAMP = join(ROOT, 'test', '.docs-build.json');
const FORCE = process.argv.includes('--force') || process.env.AD_DOCS_FORCE === '1';

/* ---------- sitemap, robots and redirects ---------- */

// The pages are served beside the project root, so the sitemap needs the address they answer on.
// `--origin` or AD_DOCS_ORIGIN names it. Without one the build writes neither sitemap.xml nor
// robots.txt and removes an older copy: a sitemap full of http://localhost:8080 would send a
// public host's crawlers to the wrong machine. `docs-redirects.conf` holds page paths only, so it
// is always written. The text comes from scripts/docs-host-files.mjs, where a check can read it.
const originAt = process.argv.indexOf('--origin');
const ORIGIN = ((originAt >= 0 ? process.argv[originAt + 1] : '') || process.env.AD_DOCS_ORIGIN || '')
  .trim().replace(/\/+$/, '');
if (ORIGIN && !/^https?:\/\/[^/\s]+$/.test(ORIGIN)) {
  console.error('build-docs: --origin and AD_DOCS_ORIGIN need an http:// or https:// address, without a path: "' + ORIGIN + '"');
  process.exit(1);
}
// The preview tags name one image at the root. Without the file, every social service would ask
// for a picture that is not there, so the build stops instead of writing the tags.
if (ORIGIN && !existsSync(join(ROOT, 'og-image.png'))) {
  console.error('build-docs: og-image.png is missing at the project root; the preview tags name it');
  process.exit(1);
}

/**
 * The date of the newest commit that touched each page's inputs, in the sitemap's form. One pass
 * over the log: the newest commit comes first, so the first date a page's inputs are named in is
 * the date to use. A Markdown page has one source; a generated page says what it reads, so a plugin
 * page moves with its plugin and the catalog with the manifest. A tree without git, or an input not
 * committed yet, has no date, which is allowed.
 */
function lastmodDates() {
  const dates = {};
  let log;
  try {
    log = execFileSync('git', ['log', '--format=@%cs', '--name-only'],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    // A tree without git, such as a copy or an archive, has no history to date a page from.
    return null;
  }
  const byFile = new Map();
  const add = (target, files) => {
    for (const file of files) {
      const targets = byFile.get(file) || [];
      if (!targets.includes(target)) targets.push(target);
      byFile.set(file, targets);
    }
  };
  const markdown = DOC_PAGES.filter((page) => page.source).map((page) => page.source);
  for (const page of DOC_PAGES) if (page.source) add(page.target, [page.source]);
  const manifest = JSON.parse(readFileSync(join(ROOT, 'plugins/manifest.json'), 'utf8'));
  const entries = (manifest.modules || []).concat(manifest.plugins || []);
  const pluginFiles = [];
  for (const entry of entries) {
    const files = ['plugins/' + entry.file, 'dist/plugins/' + entry.file.replace(/\.js$/, '.min.js')];
    pluginFiles.push(...files);
    add(pluginPage(entry.name), ['plugins/manifest.json'].concat(files));
  }
  add('plugins.html', ['plugins/manifest.json'].concat(pluginFiles));
  add('examples.html', ['index.html'].concat(readdirSync(join(ROOT, 'examples'))
    .filter((file) => file.endsWith('.html')).map((file) => 'examples/' + file)));
  add('search.html', markdown.concat(['scripts/docs-pages.mjs']));
  add('builder.html', ['scripts/build-builder.mjs']);
  const iconFiles = readdirSync(join(ROOT, 'icons'))
    .filter((file) => file.endsWith('.svg')).map((file) => 'icons/' + file);
  add('icons.html', ['icons/names.json'].concat(iconFiles));
  let date = '';
  for (const line of log.split('\n')) {
    if (line.startsWith('@')) { date = line.slice(1).trim(); continue; }
    const targets = byFile.get(line.trim());
    if (!date || !targets) continue;
    for (const target of targets) if (!dates[target]) dates[target] = date;
  }
  return dates;
}

/** Writes the host files for the page set, and removes the two a build without an origin drops. */
function writeHostFiles(pages) {
  const dates = ORIGIN ? lastmodDates() : null;
  // Say it: a sitemap without dates is valid, but a reader who expected them should learn why.
  if (ORIGIN && !dates) console.log('build-docs: no git history here; the sitemap has no <lastmod> dates');
  // A changelog release page is generated from the same file as the changelog itself.
  if (dates) {
    for (const target of pages) {
      if (!dates[target] && /^changelog-.+\.html$/.test(target)) dates[target] = dates['changelog.html'] || '';
    }
  }
  const files = hostFileContents(pages, ORIGIN, { lastmod: dates });
  for (const [name, text] of Object.entries(files)) {
    if (text === null) rmSync(join(ROOT, name), { force: true });
    else writeFileSync(join(ROOT, name), text);
  }
  console.log(ORIGIN
    ? 'build-docs: sitemap.xml and robots.txt are current for ' + ORIGIN
    : 'build-docs: no origin set; sitemap.xml and robots.txt are not written (use --origin <url> or AD_DOCS_ORIGIN)');
  console.log('build-docs: docs-redirects.conf is current');
}

/**
 * Every file the build reads, minus the pages it writes. Over-including is safe; missing one is not,
 * so the whole of `scripts/` is walked: a helper the build imports through another module changes the
 * output just as much as the one it imports by name.
 */
function buildInputs() {
  // `plugins/manifest.json`, `icons/names.json` and everything under docs/, examples/, icons/,
  // plugins/ and scripts/ comes from the walk.
  const files = ['README.md', 'CHANGELOG.md', 'SECURITY.md', 'SECURITY-NOTES.md', 'index.html', 'package.json',
    'build-docs.mjs'];
  const walk = (rel) => {
    for (const entry of readdirSync(join(ROOT, rel), { withFileTypes: true })) {
      const child = rel + '/' + entry.name;
      // The demo page in a plugin folder is an output; a page must not be its own input.
      if (entry.isDirectory()) walk(child);
      else if (!/^plugins\/[^/]+\/index\.html$/.test(child)) files.push(child);
    }
  };
  for (const dir of ['docs', 'examples', 'icons', 'plugins', 'dist/plugins', 'scripts']) walk(dir);
  return files;
}

/**
 * The tree the build would render from, and the newest moment any of it changed. Text the build
 * renders or copies is hashed whole, and so is every script: a helper that shapes a page changes
 * the output as much as a Markdown file does. A plugin's own `.js` is an asset its page names, so
 * that one is read by its presence and size only.
 */
function inputDigest() {
  const hash = createHash('sha256');
  hash.update('docs-build\0');
  let newest = 0;
  for (const file of buildInputs().sort()) {
    const stat = statSync(join(ROOT, file));
    newest = Math.max(newest, stat.mtimeMs);
    hash.update(file + '\0' + stat.size + '\0');
    if (/\.(?:md|html|json|mjs|svg)$/.test(file)) hash.update(readFileSync(join(ROOT, file)));
    hash.update('\0');
  }
  return { digest: hash.digest('hex'), newest };
}

/** The stamp of an unchanged build, or null when there is nothing reusable. */
function reusableBuild() {
  if (FORCE) return null;
  let stamp;
  try {
    stamp = JSON.parse(readFileSync(STAMP, 'utf8'));
  } catch {
    return null;
  }
  if (!stamp || !Array.isArray(stamp.pages) || !stamp.pages.length) return null;
  if ((stamp.origin || '') !== ORIGIN) return null;
  const { digest, newest } = inputDigest();
  if (stamp.inputs !== digest) return null;
  for (const page of stamp.pages) {
    let stat;
    try {
      stat = statSync(join(ROOT, page));
    } catch {
      return null;
    }
    if (stat.mtimeMs < newest) return null;
  }
  console.log('build-docs: inputs unchanged; ' + stamp.pages.length + ' pages are current.');
  return stamp;
}

const reused = reusableBuild();
if (reused) {
  writeHostFiles(reused.pages);
  process.exit(0);
}

/* ---------- navigation ---------- */

// The footer already names the version, so the bar does not repeat it.
const VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;

// The page set and its menus come from the manifest. Every link stays inside the nav, so the
// docs-site check still finds each page, and <details> opens without a script.

/** `base` is the prefix back to the project root: empty at the root, '../../' in a plugin folder. */
const navFor = (page, base = '') => {
  const nav = '<a class="brand" href="docs.html">AuroraDocs</a>' + navigation(page) +
    '<a href="index.html">Editor</a>';
  return base ? nav.replace(/href="(?!https?:|#)/g, 'href="' + base) : nav;
};

/** The reading order for previous/next links (search is a tool, not a chapter). */
const CHAIN = DOC_PAGES.filter((page) => page.target !== 'search.html');

function prevNextFor(target) {
  const i = CHAIN.findIndex((page) => page.target === target);
  if (i < 0) return '';
  const prev = CHAIN[i - 1], next = CHAIN[i + 1];
  if (!prev && !next) return '';
  return '<nav class="prev-next" aria-label="Documentation pages">' +
    (prev ? '<a rel="prev" href="' + prev.target + '"><span>Previous</span>' + escapeHtml(prev.title) + '</a>' : '') +
    (next ? '<a rel="next" class="next" href="' + next.target + '"><span>Next</span>' + escapeHtml(next.title) + '</a>' : '') +
    '</nav>';
}

/** Markdown source file name -> generated page, from the manifest. */
const SOURCE_TARGET = new Map(DOC_PAGES.filter((page) => page.source)
  .map((page) => [page.source.split('/').pop(), page.target]));

/** Rewrites a Markdown link for the documentation layout, where .md files are rendered pages. */
function siteLink(href, source = '') {
  const md = /^(?:\.\.\/)?(?:docs\/)?([A-Za-z0-9._-]+\.md)(#.*)?$/.exec(href);
  if (md && SOURCE_TARGET.has(md[1])) return SOURCE_TARGET.get(md[1]) + (md[2] || '');
  const map = [
    [/^\.\.\/README\.md(#.*)?$/, (m, hash) => 'docs.html' + (hash || '')],
    [/^\.\.\/README\.md$/, () => 'docs.html'],
    [/^docs\/(#.*)?$/, (m, hash) => 'docs.html' + (hash || '')],
    [/^README\.md(#.*)?$/, (m, hash) => 'docs.html' + (hash || '')],
    [/^\.\.\/docs\/API\.md(#.*)?$/, (m, hash) => 'api.html' + (hash || '')],
    [/^docs\/API\.md(#.*)?$/, (m, hash) => 'api.html' + (hash || '')],
    [/^API\.md(#.*)?$/, (m, hash) => 'api.html' + (hash || '')],
    [/^\.\.\/docs\/FEATURES\.md(#.*)?$/, (m, hash) => 'features.html' + (hash || '')],
    [/^docs\/FEATURES\.md(#.*)?$/, (m, hash) => 'features.html' + (hash || '')],
    [/^FEATURES\.md(#.*)?$/, (m, hash) => 'features.html' + (hash || '')],
    [/^\.\.\/docs\/OPTIONS\.md(#.*)?$/, (m, hash) => 'options.html' + (hash || '')],
    [/^docs\/OPTIONS\.md(#.*)?$/, (m, hash) => 'options.html' + (hash || '')],
    [/^OPTIONS\.md(#.*)?$/, (m, hash) => 'options.html' + (hash || '')],
    [/^\.\.\/docs\/TRANSLATING\.md(#.*)?$/, (m, hash) => 'translating.html' + (hash || '')],
    [/^docs\/TRANSLATING\.md(#.*)?$/, (m, hash) => 'translating.html' + (hash || '')],
    [/^\.\.\/docs\/FRAMEWORKS\.md(#.*)?$/, (m, hash) => 'frameworks.html' + (hash || '')],
    [/^docs\/FRAMEWORKS\.md(#.*)?$/, (m, hash) => 'frameworks.html' + (hash || '')],
    [/^\.\.\/docs\/SAVE-ENDPOINTS\.md(#.*)?$/, (m, hash) => 'save.html' + (hash || '')],
    [/^docs\/SAVE-ENDPOINTS\.md(#.*)?$/, (m, hash) => 'save.html' + (hash || '')],
    [/^\.\.\/docs\/A11Y-TESTING\.md(#.*)?$/, (m, hash) => 'a11y.html' + (hash || '')],
    [/^docs\/A11Y-TESTING\.md(#.*)?$/, (m, hash) => 'a11y.html' + (hash || '')],
    [/^\.\.\/docs\/MIGRATING\.md(#.*)?$/, (m, hash) => 'migrating.html' + (hash || '')],
    [/^docs\/MIGRATING\.md(#.*)?$/, (m, hash) => 'migrating.html' + (hash || '')],
    [/^\.\.\/docs\/DEVELOPING\.md(#.*)?$/, (m, hash) => 'developing.html' + (hash || '')],
    [/^docs\/DEVELOPING\.md(#.*)?$/, (m, hash) => 'developing.html' + (hash || '')],
    [/^\.\.\/SECURITY-NOTES\.md(#.*)?$/, (m, hash) => 'security.html' + (hash || '')],
    [/^SECURITY-NOTES\.md(#.*)?$/, (m, hash) => 'security.html' + (hash || '')],
    [/^\.\.\/SECURITY\.md(#.*)?$/, (m, hash) => 'security-deployment.html' + (hash || '')],
    [/^SECURITY\.md(#.*)?$/, (m, hash) => 'security-deployment.html' + (hash || '')],
    [/^\.\.\/CHANGELOG\.md(#.*)?$/, (m, hash) => 'changelog.html' + (hash || '')],
    [/^CHANGELOG\.md(#.*)?$/, (m, hash) => 'changelog.html' + (hash || '')],
    // docs/*.md links are written relative to docs/; the rendered page sits in the project root.
    [/^\.\.\/(?!\.\.\/)(.+)$/, (m, rest) => rest]
  ];
  for (const [re, make] of map) {
    const m = re.exec(href);
    if (m) return make(m[0], m[1]);
  }
  // A docs source names its neighbours and images relative to docs/, but the rendered page sits in
  // the project root. Resolve the source-relative path, and use it when the file is really there.
  if (source && !/^(?:[a-z][a-z0-9+.-]*:|\/|#)/i.test(href)) {
    const [pathPart, ...hashParts] = href.split('#');
    const rel = join(dirname(source), pathPart).split(sep).join('/');
    if (rel && existsSync(join(ROOT, rel))) return rel + (hashParts.length ? '#' + hashParts.join('#') : '');
  }
  return href;
}

const seen = new Map();
const anchor = (text) => {
  const base = slugify(text);
  const n = (seen.get(base) || 0) + 1;
  seen.set(base, n);
  return n === 1 ? base : base + '-' + n;
};

/* ---------- page furniture ---------- */

const stripTags = (html) => html.replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/\s+/g, ' ').trim();

const excerpt = (html, limit = 200) => {
  const text = stripTags(html);
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), 40)).trim() + '…';
};

function headingsIn(html) {
  return [...html.matchAll(/<h([23]) id="([^"]+)">([\s\S]*?)<\/h\1>/g)]
    .map((m) => ({ level: Number(m[1]), id: m[2], text: stripTags(m[3]) }));
}

/** A compact "On this page" list, inserted after the page lead. */
function withToc(body) {
  const headings = headingsIn(body);
  if (!headings.length) return body;
  const h2s = headings.filter((h) => h.level === 2).length;
  const shown = headings.filter((h) => h.level === 2 || (h2s <= 10 && h.level === 3));
  if (shown.length < 3) return body;
  const toc = '<nav class="toc" aria-label="On this page"><p class="toc-title">On this page</p><ol>' +
    shown.map((h) => '<li' + (h.level === 3 ? ' class="toc-sub"' : '') + '><a href="#' + escapeHtml(h.id) + '">' +
      escapeHtml(h.text) + '</a></li>').join('') + '</ol></nav>';
  const lead = /<p class="lead">[\s\S]*?<\/p>/.exec(body);
  if (lead) return body.replace(lead[0], lead[0] + '\n' + toc);
  const heading = /<h1>[\s\S]*?<\/h1>/.exec(body);
  return heading ? body.replace(heading[0], heading[0] + '\n' + toc) : toc + body;
}

/* ---------- search index ---------- */

const SEARCH = [];
// The prose excerpt is short, so option and command names are indexed separately from <code> tokens.
// Otherwise a search for `submitBy` would miss the table row that documents it.
// A table's first column names the thing it documents, so those rows are indexed before the rest of
// the code tokens. Document order alone let a growing table push a later option name out of the
// budget, which made an exact option search rank a page that merely mentioned it above the table.
const keywords = (html, limit = 80) => {
  const rowNames = [...html.matchAll(/<tr[^>]*>\s*<t[dh][^>]*>\s*<code>([\s\S]*?)<\/code>/g)]
    .map((m) => stripTags(m[1])).filter(Boolean);
  const codeTerms = [...html.matchAll(/<code>([\s\S]*?)<\/code>/g)]
    .map((m) => stripTags(m[1])).filter(Boolean);
  const words = [...new Set([...rowNames, ...codeTerms])];
  // Keep whole tokens: a hard slice would cut the last option name in half and make it unfindable.
  const kept = [];
  let length = 0;
  for (const word of words) {
    if (length + word.length + 1 > limit) break;
    kept.push(word);
    length += word.length + 1;
  }
  return kept.join(' ');
};

function indexPage(target, title, html) {
  // A code sample is documentation, not prose. The gallery embeds a setup block on every card,
  // and indexing those would let a snippet's identifiers outrank the prose or table that
  // explains them, so samples are removed before an excerpt or a keyword set is taken.
  const prose = html.replace(/<pre\b[\s\S]*?<\/pre>/g, ' ');
  SEARCH.push({ p: target, t: title, h: '', a: '', x: excerpt(prose, 200), k: keywords(prose, 160) });
  const all = [...html.matchAll(/<h([23]) id="([^"]+)">([\s\S]*?)<\/h\1>/g)];
  all.forEach((m, i) => {
    const start = m.index + m[0].length;
    const end = i + 1 < all.length ? all[i + 1].index : html.length;
    const section = html.slice(start, end).replace(/<pre\b[\s\S]*?<\/pre>/g, ' ');
    SEARCH.push({
      p: target,
      t: title,
      h: stripTags(m[3]),
      a: m[2],
      x: excerpt(section, 150),
      k: keywords(section)
    });
  });
}

/* ---------- writing ---------- */

// Search engines and link previews read the page's opening sentence. It comes from the rendered
// body, so a page that changes its first sentence changes its description too. The rule lives in
// scripts/docs-descriptions.mjs, where the checks read it as well.
const written = [];
// The description each page was written with, checked together once every page is written.
const descriptions = [];

// The previous build's page set, so a page removed from the manifest does not keep being served.
const STATE_FILE = join(ROOT, '.docs-pages.json');
let previousPages = [];
try { previousPages = JSON.parse(readFileSync(STATE_FILE, 'utf8')); } catch { /* first build */ }

/**
 * The address a page answers on, and the tags a search engine and a link preview read. Without an
 * origin the pages are local files, so a preview would name no address a reader could open, and the
 * build writes none of these tags.
 */
const previewHead = (target, title, description) => {
  if (!ORIGIN) return '';
  const address = escapeHtml(ORIGIN + '/' + target);
  return '<link rel="canonical" href="' + address + '">\n' +
    '<meta property="og:url" content="' + address + '">\n' +
    '<meta property="og:type" content="website">\n' +
    '<meta property="og:site_name" content="AuroraDocs">\n' +
    '<meta property="og:title" content="' + escapeHtml(title + ' · AuroraDocs') + '">\n' +
    '<meta property="og:description" content="' + escapeHtml(description) + '">\n' +
    '<meta property="og:image" content="' + escapeHtml(ORIGIN + '/og-image.png') + '">\n' +
    '<meta property="og:image:alt" content="The AuroraDocs editor toolbar">\n' +
    '<meta name="twitter:card" content="summary_large_image">';
};

function writePage(target, { title, body, toc = true, source = '', from = '', head = '' }) {
  const finalBody = toc ? withToc(body) : body;
  const entry = DOC_PAGES.find((page) => page.target === target);
  const provenance = from || source || (entry && (entry.source || entry.from));
  if (!provenance) throw new Error('build-docs: ' + target + ' needs a source or `from` for its footer');
  // A plugin page sits in plugins/<name>/, two levels below the root the assets and links use.
  const base = '../'.repeat(target.split('/').length - 1);
  mkdirSync(dirname(join(ROOT, target)), { recursive: true });
  const description = descriptionOf(finalBody);
  descriptions.push({ target, description });
  writeFileSync(join(ROOT, target), documentPage({
    base,
    title,
    description,
    body: finalBody,
    head: [head, previewHead(target, title, description)].filter(Boolean).join('\n'),
    nav: navFor(target, base),
    prevNext: prevNextFor(target),
    meta: 'AuroraDocs v' + escapeHtml(VERSION) + ' · generated from ' + escapeHtml(provenance)
  }));
  written.push(target);
}

/* ---------- plugins ---------- */

// Read once: the Markdown loop expands api.html's plugin index from these entries, and the catalog
// below reuses them.
const manifest = JSON.parse(readFileSync(join(ROOT, 'plugins/manifest.json'), 'utf8'));
const moduleNames = new Set((manifest.modules || []).map((e) => e.name));
const pluginEntries = (manifest.modules || []).concat(manifest.plugins || []);

// The plugin sections moved off the API reference, so this is the page that owns their anchors. The
// set comes from the Markdown source rather than a second list, so a section cannot be documented
// in a file nothing links to.
const PLUGIN_REFERENCE = 'plugin-reference.html';
const referenceSource = existsSync(join(ROOT, 'docs/PLUGIN-REFERENCE.md'))
  ? readFileSync(join(ROOT, 'docs/PLUGIN-REFERENCE.md'), 'utf8') : '';
/**
 * The first sentence of the text after a heading, as one plain line. The index row for a section the
 * manifest does not describe (the guide, the small-screen notes) needs words of its own, and the
 * section's own opening sentence is the only description that cannot fall behind it.
 */
function leadSentence(markdown) {
  const para = String(markdown || '').replace(/^\s+/, '').split(/\n\s*\n/)[0] || '';
  if (!para || /^(```|\||<)/.test(para) || /^#{1,6}\s/.test(para)) return '';
  const text = para
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  const first = /^(.+?[.!?])(?:\s|$)/.exec(text);
  const sentence = first ? first[1] : text;
  return sentence.length > 160 ? sentence.slice(0, 157).replace(/[,;:\s]+$/, '') + '…' : sentence;
}

const referenceHeadings = [...referenceSource.matchAll(/^(#{2,3})\s+(.+)$/gm)]
  .map((m) => ({
    anchor: slugify(m[2]), text: m[2].trim(),
    lead: leadSentence(referenceSource.slice(m.index + m[0].length))
  }))
  .filter((h) => h.anchor !== 'plugins');
const referenceAnchors = new Set(referenceHeadings.map((h) => h.anchor));
// The manifest describes the plugin sections; the other moved sections (the catalog, the guide,
// the small-screen notes) only need their heading.
const anchorDescriptions = new Map();
for (const e of pluginEntries) {
  if (e.api && e.description && !anchorDescriptions.has(e.api)) anchorDescriptions.set(e.api, e.description);
}

/**
 * api.html keeps one row per moved plugin section, carrying its old anchor id, so a bookmarked
 * `api.html#templates-plugin` lands on the row that links to the section's new home.
 */
function pluginIndex(html) {
  // The index goes after the stub's lead paragraph: Markdown escapes HTML comments, so the source
  // carries no marker for it to find.
  const heading = html.indexOf('<h2 id="plugins">');
  if (heading < 0) return html;
  const lead = html.indexOf('</p>', heading);
  const at = lead >= 0 ? lead + '</p>'.length : html.indexOf('</h2>', heading) + '</h2>'.length;
  const seen = new Set();
  const rows = [];
  for (const h of referenceHeadings) {
    if (seen.has(h.anchor)) continue;
    seen.add(h.anchor);
    const description = anchorDescriptions.get(h.anchor) || h.lead || '';
    rows.push('<tr id="' + escapeHtml(h.anchor) + '"><td><a href="' + PLUGIN_REFERENCE + '#' + escapeHtml(h.anchor)
      + '">' + escapeHtml(h.text) + '</a></td><td>' + escapeHtml(description || '—') + '</td></tr>');
  }
  const table = rows.length
    ? '<div class="table-wrap"><table><caption>Plugin reference</caption><thead><tr><th>Section</th>'
      + '<th>What it covers</th></tr></thead><tbody>' + rows.join('\n') + '</tbody></table></div>'
    : '<p>No plugin section has moved off this page.</p>';
  return html.slice(0, at) + '\n' + table + html.slice(at);
}

/* ---------- the Markdown pages ---------- */

// Filled from the rendered API and plugin reference pages below, so the plugin pages point at the
// anchors the page that owns them actually has (duplicate headings get a suffix while rendering).
let apiSections = [];
let referenceSections = [];

for (const page of DOC_PAGES) {
  if (!page.source) continue;
  seen.clear();
  const raw = readFileSync(join(ROOT, page.source), 'utf8');
  // The document's own H1 becomes the page heading, so the body does not start with a second one.
  const headingMatch = /^#\s+(.+)$/m.exec(raw);
  const heading = headingMatch ? headingMatch[1].trim() : page.title;
  const markdown = raw.replace(/^#\s+[^\n]*\n+/, '');
  if (page.target === 'changelog.html') {
    // Newest release on this page; each older one gets its own, so the page a reader lands on does
    // not grow with the project's history. With one release this is the whole file, unchanged.
    const { preamble, releases } = splitReleases(markdown);
    const latest = releases[0];
    const older = releases.slice(1);
    const renderRelease = (release) => renderMarkdown(release.markdown, {
      link: (href) => siteLink(href, page.source), anchor,
    });
    for (const release of older) {
      seen.clear();
      const releaseBody = '<h1>' + escapeHtml(heading) + ': ' + escapeHtml(release.title) + '</h1>\n'
        + '<p class="lead"><a href="changelog.html">All releases</a></p>\n'
        + renderRelease(release);
      writePage('changelog-' + release.slug + '.html', {
        title: 'Changelog · ' + release.title, body: releaseBody, from: 'CHANGELOG.md',
      });
    }
    const list = releases.map((release) => '<li>' +
      (release === latest
        ? '<strong>' + escapeHtml(release.title) + '</strong> <span class="tag">on this page</span>'
        : '<a href="changelog-' + release.slug + '.html">' + escapeHtml(release.title) + '</a>') +
      '</li>').join('\n');
    const index = releases.length > 1
      ? '<h2>Releases</h2>\n<ul class="cards">' + list + '</ul>\n'
      : '';
    const body = '<h1>' + escapeHtml(heading) + '</h1>\n'
      + (preamble ? renderMarkdown(preamble, { link: (href) => siteLink(href, page.source), anchor }) : '')
      + index
      + (latest ? renderRelease(latest) : '');
    indexPage(page.target, page.title, body);
    writePage(page.target, { title: page.title, body });
    continue;
  }
  const rendered = '<h1>' + escapeHtml(heading) + '</h1>\n' +
    renderMarkdown(markdown, { link: (href) => siteLink(href, page.source), anchor });
  const body = page.target === 'api.html' ? pluginIndex(rendered) : rendered;
  if (page.target === 'api.html') apiSections = headingsIn(body);
  if (page.target === PLUGIN_REFERENCE) referenceSections = headingsIn(body);
  indexPage(page.target, page.title, body);
  writePage(page.target, { title: page.title, body });
}

/* ---------- the examples gallery ---------- */

// The list in index.html is the curated one (docs-drift fails if an example page is missing from
// it), so the gallery is generated from it rather than kept as a third hand-written list.
const indexSource = readFileSync(join(ROOT, 'index.html'), 'utf8');
const entries = [];
for (const m of indexSource.matchAll(/<li><a href="examples\/([a-z0-9-]+\.html)">([^<]+)<\/a>:\s*([\s\S]*?)<\/li>/g)) {
  entries.push({ file: m[1], title: m[2], description: m[3].replace(/<[^>]+>/g, '').trim() });
}
// A page needs a backend when its scripts call one, not because a hand-written list says so.
// Only the scripts are read: the setup block a page shows is documentation and can mention an
// endpoint without using it.
const needsBackend = (file) => /(?:filemanager\/save\.php|vendor\/fm\.php|revisions\/index\.php)/
  .test(scriptsForFile(join(ROOT, 'examples', file)));
// Which plugins an example loads comes from its own source — the `plugins` option and any
// `<script src="plugins/...">` — so the gallery links the plugin pages without a third list.
const pluginsInExample = (file, html = readFileSync(join(ROOT, 'examples', file), 'utf8')) => {
  const names = new Set();
  for (const m of html.matchAll(/plugins:\s*\[([^\]]*)\]/g)) {
    for (const name of m[1].matchAll(/'([A-Za-z0-9_-]+)'|"([A-Za-z0-9_-]+)"/g)) names.add(name[1] || name[2]);
  }
  for (const m of html.matchAll(/plugins\/([\w-]+)\/aurora-[\w-]+\.js/g)) names.add(m[1]);
  return [...names].filter((name) => pluginEntries.some((e) => e.name === name && !moduleNames.has(name)));
};
// The setup block is inserted as text, never as markup: `readSetupSource` returns the decoded
// code, and a page can legitimately show `<p>` or `&` in it. Escaping is checked rather than
// assumed, so a page whose sample could inject HTML fails the build instead of the docs site.
const gallerySource = (file, html) => {
  const code = readSetupSource(html);
  if (!code) return '';
  const escaped = escapeSnippet(code);
  if (/</.test(escaped) || /&(?!(?:amp|lt|gt|quot|#39);)/.test(escaped)) {
    throw new Error('build-docs: examples/' + file + ' has a setup block that cannot be escaped for HTML');
  }
  return escaped;
};
// What a copied snippet still needs: the page's own script and stylesheet tags. A reader who
// copies only the call gets no toolbar, and the gallery cannot show every file, so the list is
// capped and says how many it left out.
const assetName = (url) => url.split(/[?#]/)[0].split('/').filter(Boolean).pop();
const assetList = (urls, max = 6) => {
  const names = [...new Set(urls.map(assetName).filter(Boolean))];
  return names.slice(0, max).join(', ') + (names.length > max ? ' +' + (names.length - max) + ' more' : '');
};
const loadsLine = (html) => {
  const { scripts, styles } = loadedAssets(html);
  const parts = [];
  if (scripts.length) parts.push('js: <code>' + escapeHtml(assetList(scripts)) + '</code>');
  if (styles.length) parts.push('css: <code>' + escapeHtml(assetList(styles)) + '</code>');
  return parts.length ? '<p class="loads"><strong>Loads</strong> ' + parts.join(' · ') + '</p>' : '';
};
const cards = entries.map((e) => {
  const html = readFileSync(join(ROOT, 'examples', e.file), 'utf8');
  const used = pluginsInExample(e.file, html);
  const source = gallerySource(e.file, html);
  const codeId = 'src-' + e.file.replace(/\.html$/, '');
  return '<li><a href="examples/' + e.file + '">' + escapeHtml(e.title) + '</a>' +
    '<p>' + escapeHtml(e.description) + '</p>' +
    (used.length ? '<p>Plugins: ' + used.map((name) => '<a href="' + pluginPage(name) + '">' + escapeHtml(name) + '</a>').join(', ') + '</p>' : '') +
    (source ? '<details class="source"><summary>Source</summary>' +
      '<button type="button" class="ad-copy" data-copy="' + codeId + '">Copy</button>' +
      '<pre><code id="' + codeId + '">' + source + '</code></pre>' +
      loadsLine(html) +
      '<p class="source-page"><a href="examples/' + e.file + '#setup">Open the setup on the page</a></p>' +
      '</details>' : '') +
    (needsBackend(e.file) ? '<p class="tag">Needs PHP and a backend</p>' : '') + '</li>';
}).join('\n');
// One subfolder page needs its own server. The curated list in index.html names top-level pages
// only, so it gets a card here instead of staying invisible.
const serverExample = {
  href: 'examples/cms/save.html',
  title: 'Save a page to the CMS',
  description: 'The editor saves its body and its cms.* data to the reference host, then loads the page again.',
  command: 'node examples/cms/server.mjs --root ./cms-data --port 8820 --site .',
  note: 'Needs the reference CMS host'
};
const serverCard = '<li><a href="' + serverExample.href + '">' + escapeHtml(serverExample.title) + '</a>' +
  '<p>' + escapeHtml(serverExample.description) + '</p>' +
  '<p class="loads"><strong>Start</strong> <code>' + escapeHtml(serverExample.command) + '</code></p>' +
  '<p class="tag">' + escapeHtml(serverExample.note) + '</p></li>';
const otherExamples = '<h2>More examples</h2>' +
  '<p>These folders hold a small server and a README, not a page of their own. Read the README in ' +
  'the folder before you start one.</p><ul>' +
  '<li><code>examples/save-endpoint/</code>: a minimal save endpoint, with ' +
  '<a href="examples/save-endpoint/server.mjs"><code>server.mjs</code></a>.</li>' +
  '<li><code>examples/forms-endpoint/</code>: a form submission endpoint and its schema, with ' +
  '<a href="examples/forms-endpoint/server.mjs"><code>server.mjs</code></a>.</li>' +
  '</ul>';
const galleryBody = '<h1>Examples</h1>' +
  '<p class="lead">Every page below is the complete source in <code>examples/</code>. Each card repeats ' +
  'the setup source its page shows and lists the scripts and styles that page loads. Every top-level ' +
  'page ends with an <strong>Options on this page</strong> section: the options it sets and the functions it calls.</p>' +
  '<ul class="cards">' + cards + '</ul>' +
  '<h2>Hosted examples</h2><p>These pages need a server. Start it with the command on the card.</p>' +
  '<ul class="cards">' + serverCard + '</ul>' +
  otherExamples;
indexPage('examples.html', 'Examples', galleryBody);
SEARCH.push({ p: serverExample.href, t: serverExample.title, h: '', a: '', x: serverExample.description });
for (const e of entries) {
  SEARCH.push({ p: 'examples/' + e.file, t: e.title, h: '', a: '', x: e.description });
}
writePage('examples.html', {
  title: 'Examples',
  body: galleryBody,
  from: 'index.html',
  head: '<script src="docs-copy.js" defer></script>\n<style>\n' +
    '  .cards .source { position: relative; }\n' +
    '  .cards .source .ad-copy { position: absolute; right: .5rem; top: .4rem; z-index: 1; font: inherit; font-size: 13px; padding: .2rem .55rem; border: 1px solid var(--line); border-radius: 6px; background: var(--bg); color: inherit; cursor: pointer; }\n' +
    '  .cards .source pre { margin-top: .3rem; }\n' +
    '  .cards .loads { margin: .45rem 0 0; color: var(--muted); font-size: .9em; }\n' +
    '  .cards .source-page { margin: .3rem 0 0; font-size: .9em; }\n' +
    '</style>'
});

/* ---------- the icon gallery ---------- */

// The manifest and the SVG files are the source of truth: every icon ships, and the gallery shows
// each one with its owner and mirror metadata straight from icons/names.json.
const iconManifest = JSON.parse(readFileSync(join(ROOT, 'icons', 'names.json'), 'utf8'));
const iconNames = Array.isArray(iconManifest.names) ? iconManifest.names : [];
const iconExtras = Array.isArray(iconManifest.extra) ? iconManifest.extra : [];
const mirrorIcons = new Set(Array.isArray(iconManifest.mirror) ? iconManifest.mirror : []);
const iconOwners = iconManifest.owners && typeof iconManifest.owners === 'object' ? iconManifest.owners : {};
const iconAliases = iconManifest.aliases && typeof iconManifest.aliases === 'object' ? iconManifest.aliases : {};
const aliasesByIcon = {};
for (const [old, target] of Object.entries(iconAliases)) {
  (aliasesByIcon[target] = aliasesByIcon[target] || []).push(old);
}
const ownerName = (part) => part === 'editor' ? 'Editor' : part === 'file-manager' ? 'File manager (AuroraFM)' : part;
const ownerLabel = (name) => String(iconOwners[name] || '').split(',')
  .map((part) => ownerName(part.trim())).join(' + ');
const iconCard = (name) => {
  const owner = ownerLabel(name);
  const aliases = aliasesByIcon[name] || [];
  return '<li class="icon-card">' +
    '<svg class="icon-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<use href="icons/sprite.svg#ad-' + escapeHtml(name) + '"></use></svg>' +
    '<div class="icon-info"><a href="icons/' + escapeHtml(name) + '.svg"><code>' + escapeHtml(name) + '</code></a>' +
    '<span class="icon-owner">' + escapeHtml(owner) + '</span>' +
    (mirrorIcons.has(name) ? '<span class="tag">RTL mirror</span>' : '') +
    (aliases.length ? '<span class="tag">Alias: ' + escapeHtml(aliases.join(', ')) + '</span>' : '') + '</div></li>';
};
const iconSection = (title, lead, names) => '<section class="icon-section"><h2>' + title + '</h2><p>' + lead + '</p>' +
  '<ul class="icon-grid">' + names.map(iconCard).join('') + '</ul></section>';
const iconFilterScript = '<script>\n' +
  '(function () {\n' +
  '  var input = document.getElementById("icon-filter");\n' +
  '  var count = document.getElementById("icon-count");\n' +
  '  if (!input || !count) return;\n' +
  '  var cards = Array.prototype.slice.call(document.querySelectorAll(".icon-grid .icon-card"));\n' +
  '  function apply() {\n' +
  '    var query = input.value.trim().toLowerCase();\n' +
  '    var shown = 0;\n' +
  '    cards.forEach(function (card) {\n' +
  '      var hit = !query || (card.textContent || "").toLowerCase().indexOf(query) !== -1;\n' +
  '      card.hidden = !hit;\n' +
  '      if (hit) shown++;\n' +
  '    });\n' +
  '    Array.prototype.forEach.call(document.querySelectorAll(".icon-section"), function (section) {\n' +
  '      section.hidden = !section.querySelector(".icon-card:not([hidden])");\n' +
  '    });\n' +
  '    count.textContent = shown + " of " + cards.length + " icons shown.";\n' +
  '  }\n' +
  '  input.addEventListener("input", apply);\n' +
  '  apply();\n' +
  '})();\n' +
  '</script>';
const iconsBody = '<h1>Icons</h1>' +
  '<p class="lead">Every editor and plugin icon is an SVG file in <code>icons/</code>. The gallery shows ' +
  'each icon with its command name, owner and right-to-left mirror flag. The sprite, name list and ' +
  'inline map are generated from these files by <code>scripts/build-icons.mjs</code>.</p>' +
  '<p class="icon-filter"><label for="icon-filter">Filter icons</label> ' +
  '<input id="icon-filter" type="search" placeholder="Name, owner or alias"> ' +
  '<span id="icon-count" role="status" aria-live="polite"></span></p>' +
  iconSection('Editor icons', 'The icons the editor names in <code>ICON_NAMES</code>, one per toolbar command.', iconNames) +
  iconSection('Plugin icons', 'Icons used by plugin commands, listed in <code>names.json</code> under <code>extra</code>.', iconExtras) +
  iconFilterScript;
indexPage('icons.html', 'Icons', iconsBody);
writePage('icons.html', {
  title: 'Icons',
  body: iconsBody,
  head: '<style>\n' +
    '  .icon-filter { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; }\n' +
    '  .icon-filter input { font: inherit; padding: .3rem .5rem; min-width: 12rem; }\n' +
    '  #icon-count { color: var(--muted); font-size: 13px; }\n' +
    '  .icon-section[hidden], .icon-card[hidden] { display: none; }\n' +
    '  .icon-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: .5rem; padding: 0; list-style: none; }\n' +
    '  .icon-card { display: flex; align-items: center; gap: .6rem; border: 1px solid var(--line); border-radius: 8px; padding: .5rem .6rem; min-width: 0; }\n' +
    '  .icon-glyph { width: 24px; height: 24px; flex: 0 0 auto; color: var(--fg); }\n' +
    '  .icon-info { display: flex; flex-direction: column; gap: .1rem; min-width: 0; font-size: 13px; }\n' +
    '  .icon-info a { text-decoration: none; overflow-wrap: anywhere; }\n' +
    '  .icon-owner { color: var(--muted); font-size: 12px; }\n' +
    '</style>'
});

/* ---------- one page per plugin, generated from the manifest ---------- */

// The pages say only what the repository says: file names and sizes from disk, dependencies from
// plugins/manifest.json, and the example pages that actually load the file. No prose to drift.
const examplePages = readdirSync(join(ROOT, 'examples')).filter((f) => f.endsWith('.html')).sort();
// Every page that can load a plugin, not just the examples: the demo and the playground do too, and
// "Loaded by" is the catalog's main discovery signal.
const loaderSources = ['index.html', 'playground.html']
  .concat(examplePages.map((f) => 'examples/' + f))
  .filter((target) => existsSync(join(ROOT, target)))
  .map((target) => ({ target, html: readFileSync(join(ROOT, target), 'utf8') }));
const kb = (bytes) => (bytes / 1024).toFixed(1) + ' KB';
const loadedBy = (entry) => {
  // Pages load the readable file; accept the minified twin too, so a page that switches does not
  // silently lose its place on the plugin page.
  const names = ['plugins/' + entry.file, 'dist/plugins/' + entry.file.replace(/\.js$/, '.min.js')];
  return loaderSources
    .filter((source) => names.some((name) => source.html.indexOf(name) >= 0))
    .map((source) => source.target);
};
const apiHeading = (id) => {
  const section = apiSections.find((h) => h.id === id) || referenceSections.find((h) => h.id === id);
  return section ? section.text : '';
};

const loaderList = (targets, base = '') => targets.length
  ? targets.slice(0, 2).map((t) => '<a href="' + base + t + '">' + escapeHtml(t) + '</a>').join(', ') +
    (targets.length > 2 ? ' +' + (targets.length - 2) : '')
  : '—';

const pluginSourceCell = (e) => '<td><a href="plugins/' + escapeHtml(e.file) + '"><code>' + escapeHtml(e.file.split('/').pop()) + '</code></a></td>';
const pluginSizeCells = (e) =>
  '<td>' + kb(statSync(join(ROOT, 'plugins', e.file)).size) + '</td>' +
  '<td>' + kb(statSync(join(ROOT, 'dist', 'plugins', e.file.replace(/\.js$/, '.min.js'))).size) + '</td>';

// Base modules and optional plugins are different things to a reader choosing what to load, so the
// catalog shows them as two tables instead of one undifferentiated list.
const tableHead = (cells) => '<thead><tr>' + cells.map((c) => '<th scope="col">' + c + '</th>').join('') + '</tr></thead>';
const moduleRows = pluginEntries.filter((e) => moduleNames.has(e.name)).map((e) =>
  '<tr><td><a href="' + pluginPage(e.name) + '"><code>' + escapeHtml(e.name) + '</code></a></td>' +
  '<td><code>' + escapeHtml(e.global || '—') + '</code></td>' +
  '<td>' + pluginSourceCell(e) + '</td>' + pluginSizeCells(e) +
  '<td>' + loaderList(loadedBy(e)) + '</td></tr>').join('\n');
const pluginRows = pluginEntries.filter((e) => !moduleNames.has(e.name)).map((e) =>
  '<tr><td><a href="' + pluginPage(e.name) + '"><code>' + escapeHtml(e.name) + '</code></a></td>' +
  '<td>' + (e.requires && e.requires.length ? e.requires.map((r) => '<a href="' + pluginPage(r) + '"><code>' + escapeHtml(r) + '</code></a>').join(', ') : '—') + '</td>' +
  '<td>' + (e.content ? '<a href="plugins/' + escapeHtml(e.content) + '/index.json"><code>' + escapeHtml(e.content) + '</code></a>' : '—') + '</td>' +
  pluginSourceCell(e) + pluginSizeCells(e) +
  '<td>' + loaderList(loadedBy(e)) + '</td></tr>').join('\n');
const modulesBody = moduleRows
  ? '<h2>Base modules</h2><div class="table-wrap"><table>' +
    tableHead(['Module', 'Global', 'Source', 'Minified', 'Loaded by']) + '<tbody>' + moduleRows + '</tbody></table></div>'
  : '';
const pluginsTableBody = '<h2>Plugins</h2><div class="table-wrap"><table>' +
  tableHead(['Plugin', 'Needs', 'Content', 'Source', 'Minified', 'Loaded by']) + '<tbody>' + pluginRows + '</tbody></table></div>';

// A plugin's own folder does not always hold everything it reads: the Blocks picker's library is in
// plugins/blocks/content/, next to the unrelated Block outlines plugin. Say where each one is.
const contentNotes = pluginEntries.filter((e) => e.content)
  .map((e) => '<code>' + escapeHtml(e.name) + '</code> reads <code>plugins/' + escapeHtml(e.content) + '/</code>');

const pluginsBody = '<h1>Plugins</h1>' +
  '<p class="lead">' + pluginEntries.length + ' shipped files, each optional. Every page below is generated from ' +
  '<code>plugins/manifest.json</code> and the files on disk, and every example links back to the one it demonstrates. ' +
  'Pick only what you need on <a href="builder.html">Build a bundle</a>.</p>' +
  (contentNotes.length ? '<p class="lead">Content folders: ' + contentNotes.join(', ') + '. A plugin\'s demo page names the folder it reads.</p>' : '') +
  '<p class="lead">Each plugin has its own page with a live editor: <strong>Try it</strong> mounts the ' +
  'plugin exactly as the snippet below the demo shows. The <a href="plugin-guide.html">plugin guide</a> ' +
  'explains the folder layout, the manifest and the packaging rules. <a href="plugins/registry.json">plugins/registry.json</a> ' +
  'is the same list with sizes and SHA-256 hashes, for a CDN or an integrity pin.</p>' +
  // 38 rows are a list, not a lookup: a filter keeps browser find from being the only way to reach
  // a name. It only hides rows; without JavaScript the whole table is still there.
  '<p class="lead"><label for="plugin-filter">Filter</label> ' +
  '<input id="plugin-filter" type="search" placeholder="name, feature or example" ' +
  'style="font: inherit; padding: .35rem .5rem; border: 1px solid var(--line); border-radius: 8px;"> ' +
  '<button type="button" id="plugin-filter-clear" style="font: inherit; padding: .35rem .6rem; border: 1px solid var(--line); border-radius: 8px; background: var(--code); color: inherit; cursor: pointer;" hidden>Clear</button></p>' +
  '<p class="search-meta" id="plugin-filter-count" role="status" aria-live="polite"></p>' +
  modulesBody + pluginsTableBody +
  '<p class="search-meta" id="plugin-filter-empty" hidden>No plugin matches that filter. Try a name, a feature or an example page.</p>' +
  '<script>(function () {\n' +
  "  var input = document.getElementById('plugin-filter');\n" +
  "  var clear = document.getElementById('plugin-filter-clear');\n" +
  "  var count = document.getElementById('plugin-filter-count');\n" +
  "  var empty = document.getElementById('plugin-filter-empty');\n" +
  "  var rows = [].slice.call(document.querySelectorAll('.table-wrap tbody tr'));\n" +
  '  function apply() {\n' +
  "    var query = input.value.trim().toLowerCase();\n" +
  '    var shown = 0;\n' +
  '    rows.forEach(function (row) {\n' +
  "      var match = !query || row.textContent.toLowerCase().indexOf(query) >= 0;\n" +
  '      row.hidden = !match;\n' +
  '      if (match) shown++;\n' +
  '    });\n' +
  '    clear.hidden = !query;\n' +
  "    count.textContent = query ? shown + ' of ' + rows.length + ' rows' : '';\n" +
  '    empty.hidden = !query || shown > 0;\n' +
  '  }\n' +
  "  input.addEventListener('input', apply);\n" +
  "  clear.addEventListener('click', function () { input.value = ''; apply(); input.focus(); });\n" +
  '  apply();\n' +
  '})();</script>';
indexPage('plugins.html', 'Plugins', pluginsBody);
writePage('plugins.html', { title: 'Plugins', body: pluginsBody, from: 'plugins/manifest.json' });

/**
 * The demo harness: options as JSON, a status line, and a setup button when a plugin needs one.
 * `demo.loadByName` mounts through AuroraDocs.loadPlugins() instead of <script> tags;
 * `demo.focus` puts the caret where a selection-dependent command becomes enabled.
 */
function demoJs(demo, options) {
  const name = options.plugins[0];
  const caretSelector = demo.focus === 'code' ? 'pre code' : demo.focus === 'cell' ? 'td'
    : demo.focus === 'text' ? 'p' : null;
  const caret = caretSelector
    ? "        var target = ed.editable && ed.editable.querySelector('" + caretSelector + "');\n" +
      '        if (target) {\n' +
      '          var range = document.createRange();\n' +
      '          range.setStart(target.firstChild || target, 0);\n' +
      '          range.collapse(true);\n' +
      '          var selection = window.getSelection();\n' +
      '          if (selection) { selection.removeAllRanges(); selection.addRange(range); }\n' +
      '          if (ed.focus) ed.focus();\n' +
      '        }\n'
    : '';
  const status = demo.loadByName
    ? 'The editor above is live, loaded by name from plugins/manifest.json.'
    : 'The editor above is live. The plugin is loaded and its button is in the toolbar.';
  return '(function () {\n' +
    "  var status = document.getElementById('ad-demo-status');\n" +
    '  function set(text) { status.textContent = text; }\n' +
    "  window.addEventListener('unhandledrejection', function (e) {\n" +
    "    set('The demo reported an error: ' + ((e.reason && e.reason.message) || e.reason));\n" +
    '  });\n' +
    "  try {\n" +
    (demo.loadByName
      ? "    AuroraDocs.loadPlugins(['" + name + "'], { base: '../../plugins/' })\n" +
        '      .then(function () {\n' +
        "        return AuroraDocs.create(document.getElementById('ad-demo-editor'), " + JSON.stringify(options) + ');\n' +
        '      })\n'
      : "    Promise.resolve(AuroraDocs.create(document.getElementById('ad-demo-editor'), " + JSON.stringify(options) + '))\n') +
    '      .then(function (ed) {\n' +
    '        window.adDemoEditor = ed;\n' +
    "        set('" + status + "');\n" +
    caret +
    '      })\n' +
    "      .catch(function (err) { set('The demo could not start: ' + (err && err.message ? err.message : err)); });\n" +
    "  } catch (err) { set('The demo could not start: ' + (err && err.message ? err.message : err)); }\n" +
    (demo.setup ? "  document.getElementById('ad-demo-setup').addEventListener('click', function () {\n" +
      demo.setup.code + '  });\n' : '') +
    '})();';
}

const pluginHead = '<link rel="stylesheet" href="../../dist/auroradocs.min.css">\n<style>\n' +
  '  .ad-demo { border: 1px solid var(--line); border-radius: 10px; margin: 1rem 0; overflow: hidden; }\n' +
  '  #ad-demo-editor { min-height: 280px; }\n' +
  '  .ad-demo-setup { padding: 0 .75rem; }\n' +
  '  .ad-demo-button { font: inherit; padding: .4rem .75rem; border-radius: 8px; border: 1px solid var(--line); background: var(--code); color: inherit; cursor: pointer; }\n' +
  '  .ad-demo-status { color: var(--muted); font-size: 13px; margin: .5rem 0 0; padding: 0 .75rem .75rem; }\n' +
  '  .snippet { position: relative; }\n' +
  '  .snippet .ad-copy { position: absolute; right: .5rem; top: .5rem; font: inherit; font-size: 13px; padding: .25rem .55rem; border-radius: 6px; border: 1px solid var(--line); background: var(--bg); color: inherit; cursor: pointer; }\n' +
  '</style>\n<script src="../../docs-copy.js" defer></script>';

for (const e of pluginEntries) {
  const source = join(ROOT, 'plugins', e.file);
  const min = e.file.replace(/\.js$/, '.min.js');
  const minRel = 'dist/plugins/' + min;
  const loaded = loadedBy(e);
  // This page lives two folders down, so every link out of it goes back to the root first.
  const deps = (e.requires || []).map((r) => {
    const dep = pluginEntries.find((p) => p.name === r);
    return dep ? '<a href="../../' + pluginPage(r) + '"><code>' + escapeHtml(r) + '</code></a>' : '<code>' + escapeHtml(r) + '</code>';
  });
  // The anchor comes from the manifest, so a new plugin's page links its section without a second
  // map; which page owns it comes from where that section was written.
  const apiAnchor = e.api || 'plugins';
  const apiPage = referenceAnchors.has(apiAnchor) ? PLUGIN_REFERENCE : 'api.html';
  const apiPageName = apiPage === PLUGIN_REFERENCE ? 'plugin reference' : 'API reference';
  const apiText = apiHeading(apiAnchor);
  // Entries that read files from another folder say so in the table and in a sentence under the lead.
  const contentDir = e.content ? join(ROOT, 'plugins', e.content) : null;
  const contentFiles = contentDir && existsSync(contentDir) ? readdirSync(contentDir).length : 0;
  const contentRow = e.content
    ? '<tr><th scope="row">Content</th><td><code><a href="../../plugins/' + escapeHtml(e.content) + '/index.json">plugins/' +
      escapeHtml(e.content) + '/</a></code> · ' + contentFiles + ' files</td></tr>'
    : '';
  const snippet = ['<script src="dist/auroradocs.min.js"></script>']
    .concat((e.requires || []).map((r) => {
      const dep = pluginEntries.find((p) => p.name === r);
      return dep ? '<script src="dist/plugins/' + dep.file.replace(/\.js$/, '.min.js') + '"></script>' : '';
    }))
    .filter(Boolean)
    .concat(['<script src="' + minRel + '"></script>'])
    .join('\n');
  // A live editor is the point of the page: the plugin is loaded exactly as the snippet shows below it.
  const demo = pluginDemo(e);
  const demoOptions = {
    id: 'demo-' + e.name,
    iconPath: '../../icons/',
    langPath: '../../lang/',
    plugins: [e.name],
    theme: 'auto',
    initialContent: demo.html || ''
  };
  if (demo.options) demoOptions.pluginOptions = demo.options;
  // A by-name demo loads the plugin (and its dependencies) through the manifest, so it carries no
  // plugin <script> tags at all: the loader is what the page exercises.
  const demoScript = demo.skip ? '' :
    ['<script src="../../dist/auroradocs.min.js"></script>']
      .concat(demo.loadByName ? [] : (e.requires || []).map((r) => {
        const dep = pluginEntries.find((p) => p.name === r);
        return dep ? '<script src="../../dist/plugins/' + escapeHtml(dep.file.replace(/\.js$/, '.min.js')) + '"></script>' : '';
      }))
      .filter(Boolean)
      .concat(demo.loadByName ? [] : ['<script src="../../' + escapeHtml(minRel) + '"></script>'])
      .concat(['<script>' + demoJs(demo, demoOptions) + '</script>'])
      .join('\n');
  const demoBlock = demo.skip
    ? '<h2 id="try-it">Try it</h2><p class="plugin-note">' + demo.skip + '</p>'
    : '<h2 id="try-it">Try it</h2>' +
      '<p class="lead">' + (demo.loadByName
        ? 'A real editor with this plugin loaded by name from <code>plugins/manifest.json</code>: ' +
          '<code>AuroraDocs.loadPlugins(\'' + escapeHtml(e.name) + '\', { base: \'../../plugins/\' })</code>. ' +
          'There is no plugin <code>&lt;script&gt;</code> tag on this page.'
        : 'A real editor with this plugin loaded, from <code>plugins/' + escapeHtml(e.file) + '</code>. ' +
          'The same load order is in the snippet under it.') + '</p>' +
      '<div class="ad-demo"' + (demo.loadByName ? ' data-load="by-name"' : '') + '><div id="ad-demo-editor"></div>' +
      (demo.setup ? '<p class="ad-demo-setup"><button type="button" class="ad-demo-button" id="ad-demo-setup">' +
        escapeHtml(demo.setup.label) + '</button></p>' : '') +
      '<p class="ad-demo-status" id="ad-demo-status" role="status">Loading the plugin…</p></div>' +
      demoScript;
  const body = '<h1><code>' + escapeHtml(e.name) + '</code></h1>' +
    '<p class="lead">' + (moduleNames.has(e.name) ? 'Base module' : 'Plugin') +
      (e.description ? ' · ' + escapeHtml(e.description) : '.') + '</p>' +
    '<p class="lead">' + (loaded.length
      ? 'Loaded by ' + loaded.map((t) => '<a href="../../' + escapeHtml(t) + '">' + escapeHtml(t) + '</a>').join(', ') + '.'
      : 'No page loads it by default; the demo below is where to try it.') + '</p>' +
    (e.note ? '<p class="plugin-note">' + escapeHtml(e.note) + '</p>' : '') +
    '<div class="table-wrap"><table><tbody>' +
    '<tr><th scope="row">Source</th><td><a href="../../plugins/' + escapeHtml(e.file) + '"><code>plugins/' + escapeHtml(e.file) + '</code></a> · ' + kb(statSync(source).size) + '</td></tr>' +
    '<tr><th scope="row">Minified</th><td><a href="../../' + escapeHtml(minRel) + '"><code>' + escapeHtml(minRel) + '</code></a> · ' + kb(statSync(join(ROOT, 'dist', 'plugins', min)).size) + '</td></tr>' +
    contentRow +
    '<tr><th scope="row">Needs</th><td>' + (deps.length ? deps.join(', ') : 'only the core') + '</td></tr>' +
    '<tr><th scope="row">Options</th><td><a href="../../' + apiPage + '#' + escapeHtml(apiAnchor) + '">' +
      (apiText ? 'In the ' + apiPageName + ', under ' + escapeHtml(apiText) : 'In the ' + apiPageName) + '</a>.</td></tr>' +
    '<tr><th scope="row">Guide</th><td><a href="../../plugins.html">The plugin catalog</a> · ' +
      '<a href="../../plugin-guide.html">folders, manifest and packaging</a></td></tr>' +
    '</tbody></table></div>' +
    demoBlock +
    '<h2>Load it</h2><div class="snippet"><button type="button" class="ad-copy" data-copy="snippet-' + escapeHtml(e.name) + '">Copy snippet</button>' +
    '<pre><code id="snippet-' + escapeHtml(e.name) + '">' + escapeHtml(snippet) + '</code></pre></div>' +
    '<p>Or let the page load it by name: <code>AuroraDocs.loadPlugins(\'' + escapeHtml(e.name) + '\')</code>. ' +
    'A page inside <code>plugins/&lt;name&gt;/</code> passes the folder as the base: ' +
    '<code>{ base: \'../../plugins/\' }</code>. Add the CSS once, from <code>dist/auroradocs.min.css</code>.</p>';
  indexPage(pluginPage(e.name), e.name, body);
  writePage(pluginPage(e.name), { title: e.name, body, toc: false, from: 'plugins/manifest.json', head: pluginHead });
}

// A plugin that no longer ships must not keep a page, and pages from the old flat layout
// (plugin-<name>.html at the root) are removed rather than left behind.
const current = new Set(written);
for (const f of readdirSync(ROOT)) {
  if (/^plugin-[A-Za-z0-9_-]+\.html$/.test(f) && !current.has(f)) rmSync(join(ROOT, f));
}

/* ---------- search ---------- */

const SEARCH_JS = String.raw`(function () {
  // The index arrives as a file of its own, so the page paints before it and a later visit can
  // reuse the copy the browser kept.
  var data = null;
  var form = document.getElementById('search-form');
  var input = document.getElementById('q');
  var list = document.getElementById('search-results');
  var meta = document.getElementById('search-meta');
  function esc(text) {
    return String(text).replace(/[&<>"]/g, function (c) {
      return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;';
    });
  }
  function mark(text, terms) {
    var out = esc(text);
    terms.forEach(function (t) {
      if (!t) return;
      var safe = t.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
      out = out.replace(new RegExp('(' + safe + ')', 'gi'), '<mark>$1</mark>');
    });
    return out;
  }
  function run(query) {
    if (!data) return;
    var terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    var hits = [];
    data.forEach(function (entry) {
      var haystack = (entry.t + ' ' + entry.h + ' ' + entry.x + ' ' + (entry.k || '')).toLowerCase();
      var score = 0;
      var every = true;
      var title = entry.t.toLowerCase(), heading = entry.h.toLowerCase(), keys = (entry.k || '').toLowerCase();
      terms.forEach(function (t) {
        var count = haystack.split(t).length - 1;
        if (!count) { every = false; return; }
        score += count;
        // An exact heading or keyword is a stronger signal than a mention in the prose: a search
        // for an option name should land on the row that documents it, not on a page that only
        // mentions it in passing.
        if (heading === t) score += 40;
        else if (heading.indexOf(t) === 0) score += 18;
        else if (heading.indexOf(t) >= 0) score += 10;
        if (title === t) score += 24;
        else if (title.indexOf(t) >= 0) score += 5;
        if (keys.split(/\s+/).indexOf(t) >= 0) score += 14;
        else if (keys.indexOf(t) >= 0) score += 4;
        if (entry.p.toLowerCase().indexOf(t) >= 0) score += 3;
      });
      // A section is narrower than the page it belongs to, so it wins when both match.
      if (entry.h) score += 2;
      if (every) hits.push({ entry: entry, score: score });
    });
    hits.sort(function (a, b) { return b.score - a.score; });
    var shown = hits.slice(0, 60);
    list.innerHTML = shown.map(function (hit) {
      var entry = hit.entry;
      var href = entry.p + (entry.a ? '#' + entry.a : '');
      var head = entry.h || entry.t;
      var sub = entry.h ? entry.t : '';
      return '<li><a href="' + href + '">' + mark(head, terms) + '</a>' +
        (sub ? ' <span class="search-meta">' + esc(sub) + '</span>' : '') +
        '<p>' + mark(entry.x, terms) + '</p></li>';
    }).join('');
    if (!terms.length) { meta.textContent = 'Type a word to search.'; return; }
    meta.textContent = hits.length
      ? hits.length + (hits.length === 1 ? ' result' : ' results') + (hits.length > shown.length ? ' (first 60 shown)' : '')
      : 'No matches. Try a shorter or different word.';
  }
  function setQuery(query) {
    history.replaceState(null, '', query ? '?q=' + encodeURIComponent(query) : location.pathname);
  }
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var query = input.value.trim();
    setQuery(query);
    run(query);
  });
  // The address follows what is typed, so a copied URL and the Back button agree with the results.
  input.addEventListener('input', function () {
    var query = input.value.trim();
    setQuery(query);
    run(query);
  });
  function links() { return [].slice.call(list.querySelectorAll('a')); }
  input.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      input.value = '';
      setQuery('');
      run('');
      return;
    }
    if (event.key === 'ArrowDown') {
      var first = links()[0];
      if (first) { event.preventDefault(); first.focus(); }
    }
  });
  list.addEventListener('keydown', function (event) {
    var all = links(), i = all.indexOf(document.activeElement);
    if (i < 0) return;
    if (event.key === 'ArrowDown' && all[i + 1]) { event.preventDefault(); all[i + 1].focus(); }
    if (event.key === 'ArrowUp') { event.preventDefault(); (i ? all[i - 1] : input).focus(); }
  });
  document.addEventListener('keydown', function (event) {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    var el = document.activeElement;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
    event.preventDefault();
    input.focus();
    input.select();
  });
  var initial = new URLSearchParams(location.search).get('q') || '';
  input.value = initial;
  if (!initial) input.focus();
  meta.textContent = 'Loading the index…';
  fetch('search-index.json')
    .then(function (response) {
      if (!response.ok) throw new Error(response.status);
      return response.json();
    })
    .then(function (index) { data = index; run(input.value.trim()); })
    .catch(function () {
      // A page opened from disk has no fetch, so say what search needs instead of staying silent.
      meta.textContent = 'The index could not be loaded. Open the pages through a web server, ' +
        'or use the navigation above.';
    });
})();`;

// One page carries the index and filters it in the browser. The index is its own file: the page
// shell stays small, and the browser keeps the index after the first visit instead of parsing it
// out of the HTML again. A page made by its own generator is still a page a reader can search for.
for (const page of DOC_PAGES) {
  if (!SEARCH.some((entry) => entry.p === page.target)) {
    SEARCH.push({ p: page.target, t: page.title, h: '', a: '', x: page.description || '', k: '' });
  }
}
const PAGE_COUNT = DOC_PAGES.length + pluginEntries.length;
const searchBody = '<h1>Search the documentation</h1>' +
  '<p class="lead">Every section of the ' + PAGE_COUNT + ' documentation pages, filtered in your browser. ' +
  'Nothing is sent anywhere.</p>' +
  '<form class="search-form" id="search-form" role="search" action="search.html" method="get">' +
  '<input id="q" name="q" type="search" aria-label="Search the documentation" placeholder="e.g. save, submitBy, ribbon, plugins">' +
  '<button type="submit">Search</button></form>' +
  '<noscript><p>JavaScript is off, so the filter cannot run. Every page is in the navigation above, ' +
  'and the <a href="docs.html">guide</a> is the place to start.</p></noscript>' +
  '<p class="search-meta" id="search-meta" role="status" aria-live="polite"></p>' +
  '<p class="search-meta">Press <kbd>/</kbd> anywhere on this page to search; <kbd>↓</kbd> and <kbd>↑</kbd> move through results, <kbd>Enter</kbd> opens one.</p>' +
  '<ul class="search-results" id="search-results"></ul>' +
  '<script>' + SEARCH_JS + '</script>';
writeFileSync(join(ROOT, 'search-index.json'), JSON.stringify(SEARCH).replace(/</g, '\\u003c') + '\n');
const searchDescription = DOC_PAGES.find((page) => page.target === 'search.html').description;
descriptions.push({ target: 'search.html', description: searchDescription });
writeFileSync(join(ROOT, 'search.html'), documentPage({
  title: 'Search',
  description: searchDescription,
  body: searchBody,
  // A search page answers an address and nothing else, so a crawler has no reason to keep it.
  head: [previewHead('search.html', 'Search', searchDescription),
    '<meta name="robots" content="noindex">'].filter(Boolean).join('\n'),
  nav: navFor('search.html'),
  prevNext: prevNextFor('search.html'),
  meta: 'AuroraDocs v' + escapeHtml(VERSION) + ' · generated from the search index collected at build time'
}));
written.push('search.html');

/* ---------- the not-found page ---------- */

// A host serves this file for an address that matches no page. It carries the same navigation as
// every other page, so a mistyped link still lands somewhere that leads back into the guide. It is
// not a documentation page: it stays out of the sitemap and the developer guide's page table.
const notFoundDescription = 'This address does not match a page of the AuroraDocs documentation. ' +
  'The page may have moved, or the link may have a typing mistake.';
descriptions.push({ target: '404.html', description: notFoundDescription });
// It answers for any address, so it must not be indexed and must not claim an address of its own.
writeFileSync(join(ROOT, '404.html'), documentPage({
  title: 'Page not found',
  description: notFoundDescription,
  body: '<h1>Page not found</h1>\n' +
    '<p class="lead">This address does not match a page of the documentation. The page may have ' +
    'moved, or the link may have a typing mistake.</p>\n' +
    '<p>Start at the <a href="docs.html">guide</a>, look through the ' +
    '<a href="plugins.html">plugins</a>, or <a href="search.html">search every page</a>. ' +
    'The navigation above reaches every page as well.</p>',
  nav: navFor('404.html'),
  head: '<meta name="robots" content="noindex">',
  meta: 'AuroraDocs v' + escapeHtml(VERSION) + ' · served for an address that matches no page'
}));
written.push('404.html');

/* ---------- the descriptions ---------- */

// A description is what a search engine and a link preview show. A page without one, or two pages
// that share one, makes both harder to find and tell apart, so the build refuses them.
const descriptionIssues = descriptionProblems(descriptions);
if (descriptionIssues.length) {
  console.error('build-docs: the page descriptions have problems:\n  ' + descriptionIssues.join('\n  '));
  process.exit(1);
}

/* ---------- a page that left the page set ---------- */

// A page that was there last build and is gone from this one is a decision, not a diff: its
// replacement names it in `oldTargets`, so the old address redirects, or a person deletes the file.
// The build stops before it writes the host files, so a page cannot disappear because an entry was
// dropped by accident. This runs after rendering, and the proper way to drop a page is to edit the
// manifest, which is a hashed input: the reuse path cannot hide a removal.
const retired = new Set(DOC_PAGES.flatMap((page) => page.oldTargets || []));
const dropped = previousPages.filter((rel) => /^[a-z0-9-]+\.html$/.test(rel)
  && !written.includes(rel) && !retired.has(rel));
if (dropped.length) {
  console.error('build-docs: these pages were in the last build and are not in the manifest:\n  '
    + dropped.join('\n  ')
    + '\n  add the old name to the `oldTargets` of the page that replaces it, or delete the file yourself');
  process.exit(1);
}

/* ---------- sitemap, robots and redirects ---------- */

writeHostFiles(written);

/* ---------- stale pages ---------- */

// The page set is the manifest: a page that left it must not keep answering on the server.
// Only generated pages are ever deleted, at the root or inside a plugin folder.
const GENERATED_PAGE = /^(?:[a-z0-9-]+\.html|plugins\/[A-Za-z0-9_-]+\/index\.html)$/;
for (const stale of previousPages) {
  if (!written.includes(stale) && GENERATED_PAGE.test(stale)) rmSync(join(ROOT, stale), { force: true });
}
writeFileSync(STATE_FILE, JSON.stringify(written.slice().sort(), null, 2) + '\n');

// Record what this build read and wrote, so the next caller can answer from the same tree. A build
// that cannot write the stamp still wrote every page; it just cannot be reused. A copy of the tree
// may have no test/ folder at all (`test/site-freshness.mjs` copies without one), which is not an
// error worth reporting on every build.
if (existsSync(dirname(STAMP))) {
  try {
    writeFileSync(STAMP, JSON.stringify({
      origin: ORIGIN,
      inputs: inputDigest().digest,
      pages: written.slice().sort()
    }, null, 2) + '\n');
  } catch (err) {
    console.error('build-docs: could not record the build stamp: ' + err.message);
  }
}

/* ---------- report ---------- */

console.log('build-docs: wrote ' + written.length + ' documentation pages into the project root');
console.log('build-docs: ' + DOC_PAGES.map((p) => p.target).join(', ') + ', ' + pluginEntries.length + ' plugin pages');
console.log('build-docs: search index ' + SEARCH.length + ' entries; open docs.html through Apache, e.g. http://localhost/docs.html');
