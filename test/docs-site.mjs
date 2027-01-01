// The local documentation: the generated pages in the project root, their cross-links, anchors,
// table of contents, previous/next links, search and the demo's link into them. This builds the
// pages the way `npm run docs` does, checks the files, then loads them in a browser.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
import { chromium } from 'playwright-core';
import { DOC_PAGES, pluginPage } from '../scripts/docs-pages.mjs';
import { splitReleases } from '../scripts/changelog-pages.mjs';
import { DEMOS } from '../scripts/plugin-demos.mjs';

// Plugin commands that are disabled on purpose, with the state that enables them. It is empty today:
// every plugin command is reachable from its demo because the demo either supplies the content it
// needs or places the caret (plugin-demos.mjs `focus`). An entry here needs a reason — a command
// that is greyed out for a reader is a demo nobody can use, not an exception to add casually.
const DISABLED_BY_DESIGN = new Map();

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TARGETS = DOC_PAGES.map((page) => page.target);
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/manifest.json'), 'utf8'));
const shipped = (manifest.modules || []).concat(manifest.plugins || []);
const PLUGIN_PAGES = shipped.map((entry) => pluginPage(entry.name));
// The not-found page is generated too and carries the same shell, so the shared checks below read it
// as well; nothing in the manifest owns it.
const ALL_PAGES = [...TARGETS, ...PLUGIN_PAGES, '404.html'];
// search.html is a tool, not a page to find: it carries noindex, and the sitemap leaves it out.
const SITEMAP_PAGES = TARGETS.concat(PLUGIN_PAGES).filter((target) => target !== 'search.html');
// Every changelog release except the newest also gets its own page, and the sitemap lists it.
const releasePages = splitReleases(fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8')).releases.length - 1;
const SITEMAP_COUNT = SITEMAP_PAGES.length + releasePages;
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 200) : ''));
};

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const buildDocs = (...args) => execFileSync(process.execPath, ['build-docs.mjs', ...args],
  { cwd: ROOT, encoding: 'utf8' });

buildDocs();
// The docs build reuses its pages when no input changed; a broken stamp would rebuild all 75 pages
// on every run and, worse, serve pages from a tree that did change.
const reused = buildDocs();
check('a docs build with no changed input reuses the pages it wrote',
  /inputs unchanged/.test(reused), reused.trim().split('\n').pop());

// The pages name the origin in their canonical and preview tags, so a stamp made for another
// address, or for none, must not answer a build for a different one. Build for a test host, read
// what it writes, then build plainly again: the pages must lose the address.
const TEST_ORIGIN = 'https://docs.example.test';
const withOrigin = buildDocs('--origin', TEST_ORIGIN);
check('a build for another origin renders the pages again',
  !/inputs unchanged/.test(withOrigin) && /wrote \d+ documentation pages/.test(withOrigin),
  withOrigin.trim().split('\n').pop());
const sitemap = read('sitemap.xml');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
check('the origin build writes a sitemap for the address it was given',
  locs.length === SITEMAP_COUNT
    && locs.every((url) => url.startsWith(TEST_ORIGIN + '/'))
    && SITEMAP_PAGES.every((target) => locs.includes(TEST_ORIGIN + '/' + target)),
  locs.length + ' addresses for ' + SITEMAP_COUNT + ' pages');

// The generated pages name what they are generated from, so their sitemap date is the commit that
// touched those files too, not only the Markdown sources.
const dated = new Set([...sitemap.matchAll(/<url><loc>([^<]+)<\/loc><lastmod>/g)].map((m) => m[1]));
const undated = SITEMAP_PAGES.filter((target) => !dated.has(TEST_ORIGIN + '/' + target));
check('the sitemap dates every page from the commit that touched its inputs',
  undated.length === 0, undated.slice(0, 6).join(', '));

const guide = read('docs.html');
check('the origin build names the address in the page head',
  guide.includes('<link rel="canonical" href="' + TEST_ORIGIN + '/docs.html">')
    && guide.includes('<meta property="og:url" content="' + TEST_ORIGIN + '/docs.html">')
    && guide.includes('<meta property="og:title" content="Guide · AuroraDocs">')
    && guide.includes('<meta property="og:site_name" content="AuroraDocs">')
    && guide.includes('<meta property="og:type" content="website">')
    && /<meta property="og:description" content="[^"]{20,}">/.test(guide)
    && guide.includes('<meta property="og:image" content="' + TEST_ORIGIN + '/og-image.png">')
    && guide.includes('<meta name="twitter:card" content="summary_large_image">'),
  'the canonical or preview tags are missing from docs.html');
check('the search page stays out of the sitemap and out of search results',
  !locs.includes(TEST_ORIGIN + '/search.html')
    && /<meta name="robots" content="noindex">/.test(read('search.html')),
  'search.html is in the sitemap, or it lost its noindex');

// The head is written from the page's own target, so the guide is not a special case: a page in a
// plugin folder and the search page must name themselves, and the not-found page must claim no
// address at all.
const previewOf = (target) => {
  const html = read(target);
  const address = TEST_ORIGIN + '/' + target;
  const missing = ['og:type', 'og:site_name', 'og:title', 'og:description']
    .filter((name) => !new RegExp('<meta property="' + name + '" content="[^"]+">').test(html));
  const named = html.includes('<link rel="canonical" href="' + address + '">')
    && html.includes('<meta property="og:url" content="' + address + '">');
  return { pass: named && missing.length === 0,
    detail: missing.length ? target + ' lacks ' + missing.join(', ')
      : target + ' names another address in its canonical or og:url tag' };
};
const pluginPreview = previewOf(PLUGIN_PAGES[0]);
check('a plugin page names its own address in the canonical and preview tags', pluginPreview.pass,
  pluginPreview.detail);
const searchPreview = previewOf('search.html');
check('the search page names its own address in the canonical and preview tags', searchPreview.pass,
  searchPreview.detail);
const notFound = read('404.html');
check('the not-found page claims no address and carries no preview tags',
  !/rel="canonical"/.test(notFound) && !/property="og:/.test(notFound)
    && /<meta name="robots" content="noindex">/.test(notFound),
  '404.html carries a canonical or preview tag, or lost its noindex');

const plain = buildDocs();
check('a build without an origin renders the pages again and drops the address',
  /wrote \d+ documentation pages/.test(plain)
    && !/inputs unchanged/.test(plain)
    && !fs.existsSync(path.join(ROOT, 'sitemap.xml'))
    && !fs.existsSync(path.join(ROOT, 'robots.txt'))
    && !read('docs.html').includes('rel="canonical"')
    && !read('docs.html').includes('og:title'),
  plain.trim().split('\n').pop());
const examplePages = fs.readdirSync(path.join(ROOT, 'examples')).filter((f) => f.endsWith('.html')).sort();

// Plugin pages live in plugins/<name>/, so their links are relative to that folder. Resolve every
// href to a project-relative path before comparing it with the page set.
const resolveHref = (page, href) => {
  const [target, ...hash] = href.split('#');
  if (!target) return { target: page, hash: hash.join('#') };
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(page), target));
  return { target: resolved.replace(/^\.\//, ''), hash: hash.join('#') };
};

check('the build writes the full page set into the project root',
  ALL_PAGES.every((f) => fs.existsSync(path.join(ROOT, f))), ALL_PAGES.filter((f) => !fs.existsSync(path.join(ROOT, f))).join(', '));

// Every page carries the same navigation, so the documentation can be walked from any page.
const navLinks = [...TARGETS, 'index.html'];
const missingNav = ALL_PAGES.filter((page) => {
  const html = read(page);
  const nav = (/<nav aria-label="Documentation">([\s\S]*?)<\/nav>/.exec(html) || [, ''])[1];
  const hrefs = new Set([...nav.matchAll(/href="([^"]+)"/g)].map((m) => resolveHref(page, m[1]).target));
  return !/<nav[\s>]/.test(html) || navLinks.some((link) => !hrefs.has(link));
});
check('every documentation page cross-links the rest of the documentation', missingNav.length === 0, missingNav.slice(0, 8).join(', '));
check('the demo index.html links the documentation', /href="docs\.html"/.test(read('index.html')));

// Links and anchors must resolve inside the project folder. A renamed heading is the failure this
// catches: the page still exists, so a file-only check would pass. Code samples are text a reader
// copies, not links on the page, so <pre> and <code> blocks are skipped.
const pageMarkup = new Map(ALL_PAGES.map((page) => [page,
  read(page).replace(/<pre\b[\s\S]*?<\/pre>/g, '').replace(/<code\b[\s\S]*?<\/code>/g, '')]));
const ids = new Map(ALL_PAGES.map((page) => [page, new Set(
  [...pageMarkup.get(page).matchAll(/id="([^"]+)"/g)].map((m) => m[1]))]));
const broken = [];
for (const page of ALL_PAGES) {
  for (const m of pageMarkup.get(page).matchAll(/href="([^"]+)"/g)) {
    const href = m[1];
    if (/^(?:https?:|mailto:|data:)/.test(href)) continue;
    if (href.startsWith('#')) {
      if (href.length > 1 && !ids.get(page).has(href.slice(1))) broken.push(page + ' -> ' + href);
      continue;
    }
    const { target, hash } = resolveHref(page, href);
    if (!/\.html$/.test(target)) continue;
    if (!ids.has(target)) {
      // Example pages are hand-written sources, not generated pages: check the file, not its ids.
      if (!fs.existsSync(path.join(ROOT, target))) broken.push(page + ' -> ' + target + ' (missing page)');
      continue;
    }
    if (hash && !ids.get(target).has(hash)) broken.push(page + ' -> ' + target + '#' + hash);
  }
}
check('every page link and anchor in the documentation resolves', broken.length === 0, broken.slice(0, 8).join(', '));

// Linked files are as easy to break as links: a moved screenshot, stylesheet or plugin file.
const missingAssets = [];
for (const page of ALL_PAGES) {
  // A code sample's `src=` is text a reader copies, not a resource the page loads: the snippets
  // quote paths such as `../dist/auroradocs.min.js` that are only right inside examples/.
  const markup = read(page).replace(/<pre\b[\s\S]*?<\/pre>/g, '');
  for (const m of markup.matchAll(/src="([^"]+)"/g)) {
    const src = m[1].split('?')[0];
    if (/^(?:https?:|data:|blob:)/.test(src)) continue;
    if (!/\.(?:png|jpe?g|gif|svg|webp|css|js)$/i.test(src)) continue;
    const { target } = resolveHref(page, src);
    if (!fs.existsSync(path.join(ROOT, target))) missingAssets.push(page + ' -> ' + target);
  }
}
check('every image, script and stylesheet a page references exists', missingAssets.length === 0,
  missingAssets.slice(0, 8).join(', '));

// The not-found page has no source, so it names the role it plays instead of a source file.
const sourced = ALL_PAGES.filter((page) => page !== '404.html');
check('every page names its version and the source it came from',
  sourced.every((page) => /<footer class="doc-meta">AuroraDocs v[^<]*generated from/.test(read(page))),
  sourced.filter((page) => !/<footer class="doc-meta">AuroraDocs v[^<]*generated from/.test(read(page))).slice(0, 8).join(', '));
check('the not-found page names its version and its role',
  /<footer class="doc-meta">AuroraDocs v[^<]*served for an address that matches no page/.test(read('404.html')));
// It answers for any address, so it must not be indexed, and it must not claim one of its own.
check('the not-found page is not indexed and claims no address',
  /<meta name="robots" content="noindex">/.test(read('404.html')) && !/rel="canonical"/.test(read('404.html')),
  '404.html lacks noindex or carries a canonical tag');

const docs = read('docs.html');
check('the guide renders its sections', /id="options"/.test(docs) && /id="quick-start"/.test(docs) && (docs.match(/<table>/g) || []).length >= 5);
check('the guide links the API page instead of the Markdown file', /href="api\.html/.test(docs) && !/href="docs\/API\.md/.test(docs));

// The page shell provides the contents list and previous/next links on every Markdown page.
check('the guide has a table of contents', /class="toc"/.test(docs) && /class="toc-title">On this page/.test(docs) && /href="#quick-start"/.test(docs));
check('the options page contents link the nested save object', /class="toc"[\s\S]*href="#save-object"/.test(read('options.html')));
const save = read('save.html');
check('pages link the previous and next page', /class="prev-next"/.test(save) && /rel="prev" href="builder\.html"/.test(save) && /rel="next"[^>]*href="frameworks\.html"/.test(save));

// Accessibility and print support live in the shared shell.
check('every page is reachable by keyboard without the navigation',
  /class="skip" href="#main"/.test(docs) && /<main id="main">/.test(docs) && /@media print/.test(docs));
check('the navigation is labelled and tables name their headers',
  /<nav aria-label="Documentation">/.test(docs) && /<th scope="col">/.test(docs));

const migrating = read('migrating.html');
check('the migration page renders its sections', /Trusted Types/.test(migrating) && /Printing/.test(migrating) && /id="web-component"/.test(migrating));
check('the guide links the migration page', /href="migrating\.html"/.test(docs));

const api = read('api.html');
check('the API reference includes the draft methods', /Draft recovery/.test(api) && /saveDraft/.test(api));

// A plugin page sends readers to one heading for its options. An anchor that resolves but lands on
// a section that never mentions the plugin is a dead end the link check cannot see. The plugin
// sections live on the plugin reference page; the API reference keeps an index row per moved
// section, so both pages are read for the section text.
const sectionMap = (html) => {
  const headings = [...html.matchAll(/<h[23] id="([^"]+)">([\s\S]*?)<\/h[23]>/g)];
  const map = {};
  headings.forEach((m, i) => {
    const start = m.index + m[0].length;
    const end = i + 1 < headings.length ? headings[i + 1].index : html.length;
    map[m[1]] = html.slice(start, end).toLowerCase();
  });
  return map;
};
const pluginReference = read('plugin-reference.html');
const apiSections = { ...sectionMap(pluginReference), ...sectionMap(api) };
const vagueAnchors = shipped.filter((e) => e.api && e.api !== 'plugins').filter((e) => {
  const section = apiSections[e.api] || '';
  return !section || (!section.includes(e.name.toLowerCase()) && !section.includes('pluginoptions'));
});
check('every plugin links an API section that names it or its options', vagueAnchors.length === 0,
  vagueAnchors.map((e) => e.name + ' -> ' + e.api).slice(0, 6).join(', '));
check('headings get stable anchors', /id="draft-recovery"/.test(api) && /id="public-methods"/.test(api));

const examples = read('examples.html');
const galleryLinks = [...examples.matchAll(/href="examples\/([a-z0-9-]+\.html)"/g)].map((m) => m[1]);
check('the gallery lists every example page', galleryLinks.length === examplePages.length && examplePages.every((f) => galleryLinks.includes(f)),
  galleryLinks.length + ' links for ' + examplePages.length + ' pages');
// The gallery is documentation too: a card that links a demo without showing what it takes to
// build one sends the reader to the page for the very thing the list should answer.
const cards = [...examples.matchAll(/<li><a href="examples\/([a-z0-9-]+\.html)">/g)].map((m) => m[1]);
const cardsWithoutSource = cards.filter((file) => {
  const at = examples.indexOf('href="examples/' + file + '"');
  const end = examples.indexOf('</li>', at);
  return !/details class="source"/.test(examples.slice(at, end < 0 ? undefined : end));
});
check('the gallery shows every example\'s setup source',
  cards.length === examplePages.length && cardsWithoutSource.length === 0,
  cardsWithoutSource.slice(0, 6).join(', '));
// Which pages call a backend comes from the page source, not a list in the generator.
const backendPages = examplePages.filter((f) => /(?:filemanager\/save\.php|vendor\/fm\.php|revisions\/index\.php)/
  .test(read('examples/' + f)));
check('the gallery marks every example that needs a backend',
  (examples.match(/Needs PHP and a backend/g) || []).length === backendPages.length,
  backendPages.join(', ') + ' need a backend');
check('the examples gallery names the source it was generated from',
  /<footer class="doc-meta">[^<]*generated from (?:<code>)?index\.html/.test(examples), 'footer does not name index.html');
check('the example pages keep their shared options stylesheet', fs.existsSync(path.join(ROOT, 'examples', 'options.css')));
check('the gallery links the plugin pages each example loads',
  /href="plugins\/footnotes\/index\.html"/.test(examples) && /Plugins:/.test(examples));
check('the example pages link the HTML documentation instead of Markdown files',
  examplePages.every((f) => !/href="\.\.\/(README|docs\/[A-Z-]+)\.md/.test(fs.readFileSync(path.join(ROOT, 'examples', f), 'utf8'))));

const features = read('features.html');
check('the features page is a complete feature rundown',
  /<h1>Features<\/h1>/.test(features) && /id="plugins"/.test(features) && /shipped plugin catalog/.test(features));
const options = read('options.html');
check('the options page lists top-level and nested save/toolbar options',
  /<h1>Options reference<\/h1>/.test(options) && /submitBy/.test(options) && /maxBytes/.test(options) && /quickAccess/.test(options));
check('the guide links the dedicated features and options pages',
  /href="features\.html"/.test(docs) && /href="options\.html"/.test(docs));

// Per-plugin pages, generated from the manifest.
const pluginsPage = read('plugins.html');
check('the plugin index lists every shipped file',
  (pluginsPage.match(/<tr><td><a href="plugins\//g) || []).length === shipped.length,
  String((pluginsPage.match(/<tr><td><a href="plugins\//g) || []).length) + ' rows for ' + shipped.length);
check('the catalog separates base modules from optional plugins',
  /<h2>Base modules<\/h2>/.test(pluginsPage) && /<h2>Plugins<\/h2>/.test(pluginsPage) &&
  /<h2>Base modules<\/h2>[\s\S]*<h2>Plugins<\/h2>/.test(pluginsPage));
check('every catalog row links its source file as well as its page',
  (pluginsPage.match(/href="plugins\/[^"]+\.js"/g) || []).length >= shipped.length,
  String((pluginsPage.match(/href="plugins\/[^"]+\.js"/g) || []).length) + ' source links');
check('the catalog links the machine-readable registry', /href="plugins\/registry\.json"/.test(pluginsPage));
check('the catalog has a client-side filter over the rows',
  /id="plugin-filter"/.test(pluginsPage) && /querySelectorAll\('\.table-wrap tbody tr'\)/.test(pluginsPage));
check('the filter reports its match count, offers Clear and says when nothing matches',
  /id="plugin-filter-count"/.test(pluginsPage) && /id="plugin-filter-clear"/.test(pluginsPage) &&
  /id="plugin-filter-empty"/.test(pluginsPage));

const markdownPage = read(pluginPage('markdown'));
check('a plugin page names its dependency and loads it first',
  new RegExp('href="\\.\\./\\.\\./' + pluginPage('markdown-core').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"').test(markdownPage) &&
  /aurora-markdown-core\.min\.js[\s\S]*aurora-markdown\.min\.js/.test(markdownPage));
check('a plugin page links the section for its own options',
  /href="\.\.\/\.\.\/plugin-reference\.html#markdown-plugin"/.test(markdownPage));
check('a plugin page has an addressable demo section', /id="try-it"/.test(markdownPage));
check('the by-name pages mount through the loader', ['toc', 'snippets', 'outline']
  .every((name) => /data-load="by-name"/.test(read(pluginPage(name)))),
  ['toc', 'snippets', 'outline'].filter((name) => !/data-load="by-name"/.test(read(pluginPage(name)))).join(', '));
// The plugin page's Loaded by is the full list; the catalog keeps the compact two-plus-N form.
const loaderPages = ['index.html', 'playground.html']
  .concat(examplePages.map((f) => 'examples/' + f))
  .filter((file) => read(file).includes('plugins/markdown/aurora-markdown'));
const searchPluginPage = read(pluginPage('markdown'));
check('a plugin page lists every page that loads it',
  loaderPages.length > 2 && loaderPages.every((file) => searchPluginPage.includes('href="../../' + file + '"')),
  loaderPages.filter((file) => !searchPluginPage.includes('href="../../' + file + '"')).join(', '));
check('a plugin page links its source and minified files',
  /href="\.\.\/\.\.\/plugins\/markdown\/aurora-markdown\.js"/.test(markdownPage) &&
  /href="\.\.\/\.\.\/dist\/plugins\/markdown\/aurora-markdown\.min\.js"/.test(markdownPage));
check('a plugin page has a copy button for its load snippet',
  /class="ad-copy" data-copy="snippet-markdown"/.test(markdownPage) &&
  /<code id="snippet-markdown">/.test(markdownPage) && fs.existsSync(path.join(ROOT, 'docs-copy.js')));
check('a plugin page lists the example that loads it',
  /href="\.\.\/\.\.\/examples\/office-paste\.html"/.test(read(pluginPage('office-paste'))));
const snippetFiles = [...markdownPage.replace(/&quot;/g, '"')
  .matchAll(/src="((?:dist\/)?plugins\/[^"]+)"/g)].map((m) => m[1]);
check('a plugin page names real files', snippetFiles.length > 0 && snippetFiles.every((f) => fs.existsSync(path.join(ROOT, f))), snippetFiles.join(', '));

const tableWrapperCount = ALL_PAGES.reduce((n, page) => n + [...read(page).matchAll(/<div class="table-wrap"/g)].length, 0);
const unfocusableTables = ALL_PAGES.filter((page) =>
  [...read(page).matchAll(/<div class="table-wrap"(?![^>]*\btabindex="0")[^>]*>/g)].length > 0);
check('every scrollable table wrapper on a generated page is keyboard focusable',
  tableWrapperCount > 0 && unfocusableTables.length === 0, unfocusableTables.slice(0, 5).join(', '));

check('the builder comes with the documentation', fs.existsSync(path.join(ROOT, 'builder.html')) && /id="bundle-data"/.test(read('builder.html')));
check('the builder links back to the guide', /href="docs\.html"/.test(read('builder.html')));
check('the builder names the content folders a chosen plugin needs copied',
  /"content":"blocks\/content"/.test(read('builder.html')) && /id="assets"/.test(read('builder.html')));
check('plugin pages name the manifest as their source',
  /generated from plugins\/manifest\.json/.test(read(pluginPage('markdown'))));
const footerOf = (page) => (/<footer class="doc-meta">([\s\S]*?)<\/footer>/.exec(read(page)) || [, ''])[1];
check('only the generated plugin pages name the manifest',
  ALL_PAGES.filter((page) => !page.startsWith('plugins/') && page !== 'plugins.html'
    && /generated from plugins\/manifest\.json/.test(footerOf(page))).length === 0);
const pkgVersion = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
check('the security notes and changelog are pages',
  /<h1>/.test(read('security.html'))
    && new RegExp('<h2 id="' + pkgVersion.replace(/\./g, '') + '-[^"]*">'
      + pkgVersion.replace(/\./g, '\\.') + ' ').test(read('changelog.html')));
check('the developer guide is a page', /<h1>Developing AuroraDocs<\/h1>/.test(read('developing.html')));
check('the framework, saving, accessibility and translating pages render',
  /<h1>Framework integration<\/h1>/.test(read('frameworks.html')) &&
  /<h1>Saving and serving<\/h1>/.test(save) &&
  /<h1>Accessibility testing<\/h1>/.test(read('a11y.html')) &&
  /<h1>Translating/.test(read('translating.html')));
check('the guide links the new pages instead of Markdown files',
  /href="frameworks\.html"/.test(docs) && /href="save\.html"/.test(docs) && /href="developing\.html"/.test(docs) && !/docs\/(FRAMEWORKS|SAVE-ENDPOINTS|A11Y-TESTING)\.md/.test(docs));
check('the pages show the package version', docs.includes('v' + pkgVersion), 'v' + pkgVersion + ' missing');
check('the new reference pages render', ['theming.html', 'shortcuts.html', 'troubleshooting.html', 'compatibility.html', 'a11y-statement.html']
  .every((page) => /<h1>[^<]+<\/h1>/.test(read(page))));
check('the recipes page collects the common tasks and server rendering',
  /<h1>Recipes<\/h1>/.test(read('recipes.html')) && /server\/render/.test(read('recipes.html'))
  && /toolbar/.test(read('recipes.html')) && /save/.test(read('recipes.html')));
check('the guide links the recipes page', /href="recipes\.html"/.test(docs));
check('the troubleshooting page covers the common failures',
  /CSP/.test(read('troubleshooting.html')) && /save/.test(read('troubleshooting.html')) && /toolbar/.test(read('troubleshooting.html')));
check('the theming page names custom properties', /--aurora-[a-z-]+/.test(read('theming.html')));
check('the compatibility page states the PHP requirement', /PHP/.test(read('compatibility.html')));
check('the documentation links the search page', /href="search\.html"/.test(docs));

// Every browser-free budget is asserted once, in test/site-payload.mjs, which `npm run check` and
// this suite each run as their own check. Repeating that pass here spent most of this check's time
// limit on the same answer, so this file keeps the rendering checks below and nothing else.

// Rendering, in a real browser. The dev server serves the project root, so the pages are at /.
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1100, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
for (const target of TARGETS) {
  await p.goto(BASE + '/' + target, { waitUntil: 'load' });
  const h1 = (await p.textContent('h1')) || '';
  check(target + ' renders a heading', h1.trim().length > 0, h1);
  const width = await p.evaluate(() => getComputedStyle(document.querySelector('main')).maxWidth);
  check(target + ' is styled', width !== 'none', width);
  await p.addScriptTag({ path: path.join(ROOT, 'node_modules/axe-core/axe.min.js') });
  const axeProblems = await p.evaluate(async () => (await window.axe.run(document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }
  })).violations.map((v) => v.id + '×' + v.nodes.length));
  check(target + ' has no axe violations', axeProblems.length === 0, axeProblems.join(', '));
}
// The plugin pages are generated as well, and each one mounts a real editor. The editor's own UI is
// left out of axe here: the a11y checks load the editor directly, and this page only has to be a
// sound shell around it.
for (const entry of shipped) {
  const page = pluginPage(entry.name);
  await p.goto(BASE + '/' + page, { waitUntil: 'load' });
  const heading = (await p.textContent('h1')) || '';
  check(page + ' renders a heading', heading.trim().length > 0, heading);
  const width = await p.evaluate(() => getComputedStyle(document.querySelector('main')).maxWidth);
  check(page + ' is styled', width !== 'none', width);
  await p.waitForFunction(() => {
    const status = document.getElementById('ad-demo-status');
    return !status || !/^Loading/.test(status.textContent || '');
  }, { timeout: 3000 }).catch(() => {});
  const { demo, skipped, byName } = await p.evaluate(() => {
    const status = document.getElementById('ad-demo-status');
    const box = document.querySelector('.ad-demo');
    return {
      demo: status ? status.textContent || '' : '',
      // A skipped plugin page has no editor at all; a note under the title is not a skip.
      skipped: !document.getElementById('ad-demo-editor'),
      byName: Boolean(box && box.getAttribute('data-load') === 'by-name')
    };
  });
  const demoOk = demo
    ? !/^Loading/.test(demo) && !/could not start/i.test(demo)
    : skipped;
  check(page + ' starts its demo', demoOk, demo.slice(0, 120));
  // Axe runs before the interaction below: a popover opened by a click is a transient state. The
  // editor renders into a shadow root, so excluding #ad-demo cannot hide its UI anyway — the
  // editor's own controls are audited here and by the page that loads them directly.
  await p.addScriptTag({ path: path.join(ROOT, 'node_modules/axe-core/axe.min.js') });
  const axeProblems = await p.evaluate(async () => (await window.axe.run({
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }
  })).violations.map((v) => v.id + '×' + v.nodes.length));
  check(page + ' has no axe violations', axeProblems.length === 0, axeProblems.join(', '));
  // A status line that stopped saying “Loading” is not a demo: the editor has to have height and a
  // toolbar, and the plugin has to answer a click on the command it adds.
  if (demoOk && !skipped) {
    const ui = await p.evaluate(() => {
      const editor = document.getElementById('ad-demo-editor');
      return {
        height: editor ? editor.offsetHeight : 0,
        width: editor ? editor.offsetWidth : 0,
        commands: editor ? editor.querySelectorAll('[data-cmd]').length : 0
      };
    });
    check(page + ' renders a usable editor', ui.height >= 200 && ui.width >= 400 && ui.commands >= 20, JSON.stringify(ui));

    // Every command the plugin adds is a toolbar button: it has to be on the page and enabled, or
    // the demo advertises a control nobody can use. The precondition-sensitive plugins get their
    // caret placed by the generated demo script (plugin-demos.mjs `focus`).
    const pluginSource = read('plugins/' + entry.file);
    const commands = [...pluginSource.matchAll(/addCommand\(\{\s*name:\s*'([^']+)'/g)].map((m) => m[1]);
    const wanted = commands.filter((name) => !DISABLED_BY_DESIGN.has(name));
    if (wanted.length) {
      const states = await p.evaluate((names) => {
        const editor = document.getElementById('ad-demo-editor');
        const out = {};
        for (const name of names) {
          const button = editor.querySelector('[data-cmd="' + name + '"]');
          out[name] = button ? (button.disabled ? 'disabled' : 'enabled') : 'absent';
        }
        return out;
      }, wanted);
      const bad = wanted.filter((name) => states[name] !== 'enabled').map((name) => name + ' is ' + states[name]);
      check(page + ' leaves its plugin commands enabled', bad.length === 0, bad.join(', '));
    }

    // The three by-name pages must mount without a plugin <script> tag, so the loader is what
    // registered the plugin.
    if (byName) {
      const tags = [...read(page).matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
      check(page + ' loads its plugin by name without a plugin script tag',
        !tags.some((src) => /aurora-[^/]+\.min\.js$/.test(src)), tags.join(', '));
      check(page + ' reports the by-name load', /loaded by name/i.test(demo), demo.slice(0, 120));
    }

    // The offline page is the only demo with a setup step; clicking it must report a result, not
    // hang. The worker scope is refused by the test server, so either message is a pass.
    if (entry.name === 'offline' && await p.locator('#ad-demo-setup').count()) {
      const before = await p.textContent('#ad-demo-status');
      await p.click('#ad-demo-setup');
      const reported = await p.waitForFunction((previous) => {
        const status = document.getElementById('ad-demo-status');
        const text = status ? status.textContent || '' : '';
        return text !== previous && /registered|Registration failed/i.test(text);
      }, before, { timeout: 5000 }).then(() => true).catch(() => false);
      const after = await p.textContent('#ad-demo-status');
      check(page + ' reports the service-worker setup result', reported && /registered|Registration failed/i.test(after), after);
      // Do not leave a worker behind for the rest of the run, if the server did allow it.
      await p.evaluate(() => navigator.serviceWorker
        ? navigator.serviceWorker.getRegistrations().then((list) => Promise.all(list.map((r) => r.unregister())))
        : null).catch(() => {});
    }

    // A demo whose button builds a file instead of changing the document reports the result in
    // the status line, which is the only proof the export path ran.
    if (entry.name === 'ebook-export' && await p.locator('#ad-demo-setup').count()) {
      await p.click('#ad-demo-setup');
      const status = await p.waitForFunction(() => {
        const text = (document.getElementById('ad-demo-status') || {}).textContent || '';
        return /EPUB built: \d+ KB|EPUB failed/i.test(text) ? text : null;
      }, null, { timeout: 10000 }).then((handle) => handle.jsonValue()).catch(() => '');
      check(page + ' builds an EPUB and reports it', /EPUB built: \d+ KB/i.test(status), status);
    }

    const cmd = DEMOS[entry.name] && DEMOS[entry.name].interact;
    if (cmd) {
      const before = await p.evaluate(() => document.getElementById('ad-demo-editor').innerHTML.length);
      const errsBefore = errs.length;
      const direct = '#ad-demo-editor .aurora-toolbar [data-cmd="' + cmd + '"]';
      const shown = await p.locator(direct).first().evaluate((b) => b.getClientRects().length > 0).catch(() => false);
      if (shown) {
        await p.click(direct, { timeout: 2000 }).catch(() => {});
      } else {
        // A narrow demo folds trailing commands into More; reach the command through that menu.
        await p.click('#ad-demo-editor .aurora-toolbar-more', { timeout: 2000 }).catch(() => {});
        await p.waitForTimeout(100);
        await p.click('#ad-demo-editor .aurora-more-item[data-cmd="' + cmd + '"]', { timeout: 2000 }).catch(() => {});
      }
      await p.waitForTimeout(150);
      const after = await p.evaluate((name) => {
        const editor = document.getElementById('ad-demo-editor');
        const button = editor.querySelector('[data-cmd="' + name + '"]');
        const overlays = [...document.querySelectorAll('[role="dialog"], dialog[open], [role="menu"], .aurora-popover, .aurora-outline')]
          .filter((el) => el.getClientRects().length > 0).length;
        return { length: editor.innerHTML.length, expanded: button ? button.getAttribute('aria-expanded') : null, overlays };
      }, cmd);
      check(page + ' answers its ' + cmd + ' command',
        errs.length === errsBefore && (after.length !== before || after.expanded === 'true' || after.overlays > 0),
        JSON.stringify({ before, after }));
    }
  }
}
// Narrow screens: the plugin pages carry the widest layout (a full toolbar inside a docs page).
await p.setViewportSize({ width: 360, height: 800 });
for (const name of ['toc', 'snippets', 'cell-style']) {
  const page = pluginPage(name);
  await p.goto(BASE + '/' + page, { waitUntil: 'load' });
  await p.waitForFunction(() => {
    const status = document.getElementById('ad-demo-status');
    return !status || !/^Loading/.test(status.textContent || '');
  }, { timeout: 3000 }).catch(() => {});
  const narrow = await p.evaluate(() => {
    const button = document.querySelector('#ad-demo-editor [data-cmd]');
    const rect = button ? button.getBoundingClientRect() : null;
    return {
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      toolbar: rect ? rect.width > 0 && rect.height > 0 : false
    };
  });
  check(page + ' fits a 360 px viewport with its toolbar visible',
    narrow.scrollWidth <= narrow.clientWidth + 1 && narrow.toolbar,
    JSON.stringify(narrow));
}
await p.setViewportSize({ width: 1100, height: 800 });

check('the documentation pages have no runtime errors', errs.length === 0, errs.slice(0, 3).join(' | '));

// Search fetches the index once, then filters it in the page with no dependency.
await p.goto(BASE + '/search.html?q=' + encodeURIComponent('Find and replace'), { waitUntil: 'load' });
await p.waitForSelector('#search-results a');
const demoHits = await p.$$eval('#search-results a', (links) => links.map((a) => a.getAttribute('href')));
check('search finds a section by its own text',
  demoHits.some((href) => href && href.startsWith('api.html#built-in-text-and-image-tools')), demoHits.slice(0, 5).join(', '));

await p.goto(BASE + '/search.html?q=submitBy', { waitUntil: 'load' });
await p.waitForSelector('#search-results a');
const hits = await p.$$eval('#search-results a', (links) => links.map((a) => a.getAttribute('href')));
check('search finds an option by name', hits.some((href) => href && href.startsWith('options.html')), hits.slice(0, 5).join(', '));
await p.fill('#q', 'ribbon');
await p.press('#q', 'Enter');
await p.waitForTimeout(100);
const ribbonHits = await p.$$eval('#search-results a', (links) => links.map((a) => a.getAttribute('href')));
check('search updates as the query changes', ribbonHits.length > 0 && ribbonHits.some((href) => /options\.html|api\.html/.test(href || '')), ribbonHits.slice(0, 5).join(', '));
check('the search query follows what was typed into the address',
  new URL(p.url()).searchParams.get('q') === 'ribbon', p.url());
// Ranking: an exact keyword (a plugin name) must beat a page that only mentions it.
await p.goto(BASE + '/search.html?q=theme-select', { waitUntil: 'load' });
await p.waitForSelector('#search-results a');
const ranked = await p.$$eval('#search-results a', (links) => links.map((a) => a.getAttribute('href')));
check('search ranks the plugin page first for an exact plugin name',
  ranked[0] === 'plugins/theme-select/index.html', ranked.slice(0, 4).join(', '));
await p.goto(BASE + '/search.html?q=submitBy', { waitUntil: 'load' });
await p.waitForSelector('#search-results a');
const optionRank = await p.$$eval('#search-results a', (links) => links.map((a) => a.getAttribute('href')));
check('search ranks the options page first for an exact option name',
  Boolean(optionRank[0] && optionRank[0].startsWith('options.html')), optionRank.slice(0, 4).join(', '));
const optionKeyword = (() => {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'search-index.json'), 'utf8'));
  const entry = data.find((e) => e.a === 'save-object');
  return entry ? entry.k.split(/\s+/).includes('submitBy') : false;
})();
check('an option table name stays an exact keyword in the original budget', optionKeyword);
await p.fill('#q', 'ribbon');
await p.press('#q', 'Escape');
check('Escape clears the search field and the query',
  (await p.inputValue('#q')) === '' && new URL(p.url()).search === '', p.url());

await p.goto(BASE + '/search.html', { waitUntil: 'load' });
await p.waitForFunction(() => document.getElementById('search-meta').textContent === 'Type a word to search.');
await p.evaluate(() => document.activeElement && document.activeElement.blur());
await p.keyboard.press('/');
check('pressing / focuses the search field',
  (await p.evaluate(() => document.activeElement && document.activeElement.id)) === 'q');
await p.keyboard.type('submitBy');
await p.waitForTimeout(200);
await p.keyboard.press('ArrowDown');
check('arrow keys move focus into the results',
  Boolean(await p.evaluate(() => document.activeElement && document.activeElement.getAttribute('href'))));

await p.goto(BASE + '/docs.html', { waitUntil: 'load' });
await p.emulateMedia({ media: 'print' });
check('printing hides the navigation, contents and previous/next links',
  (await p.evaluate(() => ['nav', '.toc', '.prev-next'].map((s) => getComputedStyle(document.querySelector(s)).display)))
    .every((display) => display === 'none'));
check('printing keeps the source footer visible',
  (await p.evaluate(() => getComputedStyle(document.querySelector('.doc-meta')).display)) !== 'none');
await p.emulateMedia({ media: 'screen' });

// A phone gets a wrapped bar, not a sideways scrollbar that hides links, and each group keeps its
// own links. The closed panels do not widen the bar. The builder draws the same bar.
await p.setViewportSize({ width: 320, height: 800 });
for (const target of ['docs.html', 'features.html', 'options.html', 'api.html', 'security.html', 'cms.html', 'save.html', 'search.html']) {
  await p.goto(BASE + '/' + target, { waitUntil: 'load' });
  const narrow = await p.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    openPanels: [...document.querySelectorAll('nav details > div')]
      .filter((panel) => !panel.parentElement.open && getComputedStyle(panel).display !== 'none').length
  }));
  check(target + ' reflows at 320 px and hides closed navigation menus',
    narrow.overflow <= 1 && narrow.openPanels === 0, JSON.stringify(narrow));
}
await p.setViewportSize({ width: 360, height: 780 });
for (const target of ['docs.html', 'builder.html']) {
  await p.goto(BASE + '/' + target, { waitUntil: 'load' });
  const narrowNav = await p.evaluate(() => {
    const nav = document.querySelector('nav[aria-label="Documentation"]');
    const groups = [...nav.querySelectorAll('details')];
    return {
      overflow: nav.scrollWidth - nav.clientWidth,
      groups: groups.length,
      links: groups.map((group) => group.querySelectorAll('div a').length)
    };
  });
  check(target + ' wraps its navigation at phone width and keeps its links in groups',
    narrowNav.overflow <= 1 && narrowNav.groups === 3 && narrowNav.links.every((n) => n >= 2),
    JSON.stringify(narrowNav));
}
// A short window: an open menu scrolls inside itself instead of running off the bottom of the
// screen, where a sticky bar would keep its lower links out of reach.
await p.setViewportSize({ width: 1280, height: 300 });
for (const target of ['docs.html', 'builder.html']) {
  await p.goto(BASE + '/' + target, { waitUntil: 'load' });
  await p.locator('nav[aria-label="Documentation"] summary', { hasText: 'More' }).click();
  const panel = await p.evaluate(() => {
    const box = document.querySelector('nav details[open] > div');
    const rect = box.getBoundingClientRect();
    return {
      bottom: Math.round(rect.bottom),
      innerHeight: window.innerHeight,
      overflow: getComputedStyle(box).overflowY,
      scrolls: box.scrollHeight > box.clientHeight
    };
  });
  check(target + ' keeps an open menu inside a short window',
    panel.bottom <= panel.innerHeight && panel.overflow === 'auto' && panel.scrolls, JSON.stringify(panel));
}
await p.setViewportSize({ width: 1280, height: 900 });

// The demo page is the way in: its documentation link must reach the guide.
await p.goto(BASE + '/index.html', { waitUntil: 'load' });
await p.click('a[href="docs.html"]');
await p.waitForLoadState('load');
check('the demo page documents itself', (p.url().endsWith('/docs.html')) && /id="quick-start"/.test(await p.content()), p.url());

await b.close();
console.log(ok + '/' + total + ' docs site checks pass');
process.exit(ok === total ? 0 : 1);
