// The GitHub Wiki build and its live plugin example pages.
//
// `npm run docs` writes Markdown pages into `wiki/` and standalone plugin examples into
// `examples/plugins/`. Nothing else reads that output, so a broken link, a missing anchor, an image
// that was not copied or a live example that names a file that is not there would ship unnoticed.
// This runs the build with a fixed repository address and checks the result:
//
//   - one wiki page per documentation page and plugin, plus the sidebar and footer;
//   - every internal link and heading anchor resolves;
//   - every image is copied into `wiki/images/`;
//   - every plugin has a live example page and `index.html`, with no stale pages;
//   - every live example mounts its plugin or explains why it cannot, and every local file it
//     names exists.
//
//   node test/wiki-docs.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DOC_PAGES } from '../scripts/docs-pages.mjs';
import { wikiFileName, wikiPageName, pluginExamplePath } from '../scripts/docs-wiki.mjs';
import { pluginDemo } from '../scripts/plugin-demos.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WIKI = path.join(ROOT, 'wiki');
const EXAMPLES = path.join(ROOT, 'examples', 'plugins');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : detail ? '  ' + String(detail).slice(0, 400) : ''));
};

/* ---------- build ---------- */

let buildError = '';
try {
  execFileSync(process.execPath, ['scripts/build-wiki.mjs', '--repo', 'https://example.org/auroradocs', '--ref', 'main'],
    { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
} catch (err) {
  buildError = (err.stderr || err.stdout || err.message || String(err)).trim().split('\n').slice(-3).join(' | ');
}
check('the wiki build succeeds', buildError === '', buildError);
if (buildError) {
  console.log('FAIL 1/1 wiki documentation checks pass');
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins', 'manifest.json'), 'utf8'));
const entries = (manifest.modules || []).concat(manifest.plugins || []);

/* ---------- wiki pages ---------- */

const expectedPages = DOC_PAGES.map((page) => wikiFileName(page.target))
  .concat(entries.map((entry) => wikiFileName('plugins/' + entry.name + '/index.html')))
  .concat(['_Sidebar.md', '_Footer.md']);
const missingPages = expectedPages.filter((file) => !fs.existsSync(path.join(WIKI, file))
  || !fs.statSync(path.join(WIKI, file)).size);
check('the wiki build writes every documentation and plugin page, the sidebar and the footer',
  missingPages.length === 0, missingPages.slice(0, 8).join(', '));

const pageFiles = fs.readdirSync(WIKI).filter((file) => file.endsWith('.md'));
const pages = new Set(pageFiles);
const pageText = new Map(pageFiles.map((file) => [file, fs.readFileSync(path.join(WIKI, file), 'utf8')]));

// GitHub Wiki's heading anchor: text in code spans stays, punctuation goes, spaces become dashes,
// and a repeated heading gets a numeric suffix.
const anchorsFor = (markdown) => {
  const anchors = new Set();
  const seen = new Map();
  let fence = false;
  for (const line of markdown.split('\n')) {
    if (/^\s*(```+|~~~+)/.test(line)) { fence = !fence; continue; }
    if (fence) continue;
    const match = /^#{1,6}\s+(.+)$/.exec(line);
    if (!match) continue;
    const base = match[1].trim().toLowerCase().replace(/`/g, '')
      .replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s+/g, '-');
    if (!base) continue;
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    anchors.add(count ? base + '-' + count : base);
  }
  return anchors;
};
const anchors = new Map(pageFiles.map((file) => [file, anchorsFor(pageText.get(file))]));

const sidebar = pageText.get('_Sidebar.md') || '';
const notInSidebar = DOC_PAGES.filter((page) => page.target !== 'search.html')
  .filter((page) => !sidebar.includes('(' + wikiPageName(page.target) + ')')).map((page) => page.target);
const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const footer = pageText.get('_Footer.md') || '';
check('the sidebar links every documentation page and the footer names the version',
  notInSidebar.length === 0 && footer.includes('AuroraDocs v' + version),
  (notInSidebar.length ? 'missing from sidebar: ' + notInSidebar.join(', ') : 'footer does not name v' + version));

/* ---------- internal links, anchors and images ---------- */

const linkProblems = [];
const anchorProblems = [];
const imageProblems = [];
let linkCount = 0, anchorCount = 0, imageCount = 0;
const cleanTarget = (href) => {
  let value = href;
  try { value = decodeURIComponent(href); } catch { /* keep the raw value */ }
  return value;
};
for (const file of pageFiles) {
  let fence = false;
  for (const rawLine of pageText.get(file).split('\n')) {
    if (/^\s*(```+|~~~+)/.test(rawLine)) { fence = !fence; continue; }
    if (fence) continue;
    // Inline code is text, not a link: remove it before looking for links.
    const line = rawLine.replace(/`[^`]*`/g, ' ');
    for (const match of line.matchAll(/(!?)\[[^\]]*\]\(([^)\s]+)[^)]*\)/g)) {
      const image = match[1] === '!';
      const href = cleanTarget(match[2]);
      if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(href)) continue;
      linkCount++;
      const hashAt = href.indexOf('#');
      const pathPart = hashAt >= 0 ? href.slice(0, hashAt) : href;
      const hash = hashAt >= 0 ? href.slice(hashAt + 1) : '';
      let page = null;
      if (!pathPart) page = file;
      else {
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), pathPart));
        if (target.startsWith('..')) {
          linkProblems.push(file + ' -> ' + href + ' (outside wiki/)');
          continue;
        }
        const full = path.join(WIKI, target);
        const exists = fs.existsSync(full) && fs.statSync(full).isFile();
        if (pages.has(target)) page = target;
        else if (pages.has(target + '.md')) page = target + '.md';
        else if (exists) {
          if (image) {
            imageCount++;
            if (!target.startsWith('images/') || fs.statSync(full).size === 0) {
              imageProblems.push(file + ' -> ' + href);
            }
          }
        } else {
          const detail = file + ' -> ' + href + (target.endsWith('.html') ? ' (local HTML page)' : '');
          if (image) imageProblems.push(detail);
          else linkProblems.push(detail);
          continue;
        }
      }
      if (page && hash) {
        anchorCount++;
        if (!anchors.get(page).has(hash.toLowerCase())) anchorProblems.push(file + ' -> ' + href);
      } else if (image && page) {
        imageCount++;
        imageProblems.push(file + ' -> ' + href + ' (not an image file)');
      }
    }
  }
}
const wikiImages = fs.existsSync(path.join(WIKI, 'images'))
  ? fs.readdirSync(path.join(WIKI, 'images'), { recursive: true })
    .filter((name) => fs.statSync(path.join(WIKI, 'images', name)).isFile()).length : 0;
check('every internal wiki link resolves', linkProblems.length === 0,
  linkProblems.slice(0, 8).join('; ') + ' (' + linkCount + ' links checked)');
check('every wiki anchor resolves to a heading on its page', anchorProblems.length === 0,
  anchorProblems.slice(0, 8).join('; ') + ' (' + anchorCount + ' anchors checked)');
check('every wiki image is copied under wiki/images/',
  imageCount > 0 && wikiImages > 0 && imageProblems.length === 0,
  imageProblems.slice(0, 8).join('; ') + ' (' + imageCount + ' images checked, ' + wikiImages + ' copied)');

/* ---------- live plugin example pages ---------- */

const exampleFiles = fs.existsSync(EXAMPLES)
  ? fs.readdirSync(EXAMPLES).filter((file) => file.endsWith('.html')).sort() : [];
const expectedExamples = entries.map((entry) => path.basename(pluginExamplePath(entry.name))).concat('index.html').sort();
const expectedSet = new Set(expectedExamples);
const missingExamples = expectedExamples.filter((file) => !exampleFiles.includes(file));
const staleExamples = exampleFiles.filter((file) => !expectedSet.has(file));
check('every plugin has a live example page, with an index and no stale pages',
  missingExamples.length === 0 && staleExamples.length === 0,
  (missingExamples.length ? 'missing: ' + missingExamples.slice(0, 6).join(', ') : '')
  + (staleExamples.length ? ' stale: ' + staleExamples.slice(0, 6).join(', ') : ''));

const indexHtml = fs.existsSync(path.join(EXAMPLES, 'index.html'))
  ? fs.readFileSync(path.join(EXAMPLES, 'index.html'), 'utf8') : '';
const unlinked = entries.filter((entry) => !indexHtml.includes('href="' + entry.name + '.html"'));
const pageProblems = [];
for (const entry of entries) {
  const file = path.join(ROOT, pluginExamplePath(entry.name));
  if (!fs.existsSync(file)) continue;
  const html = fs.readFileSync(file, 'utf8');
  const demo = pluginDemo(entry);
  if (!html.includes('<title>AuroraDocs live example: ' + entry.name + '</title>')) {
    pageProblems.push(entry.name + ': no title');
  } else if (demo.skip) {
    if (!html.includes('No live editor is available for this plugin.')) pageProblems.push(entry.name + ': skip note missing');
  } else if (!html.includes('id="ad-demo-editor"') || !html.includes('id="ad-demo-status"')) {
    pageProblems.push(entry.name + ': no live editor');
  } else if (demo.loadByName
    ? !html.includes("AuroraDocs.loadPlugins(['" + entry.name + "']")
    : !html.includes('../../dist/plugins/' + entry.file.replace(/\.js$/, '.min.js'))) {
    pageProblems.push(entry.name + ': does not load the plugin');
  }
}
check('the example index links every plugin and each page mounts its plugin or says why not',
  unlinked.length === 0 && pageProblems.length === 0,
  (unlinked.length ? 'not in index: ' + unlinked.slice(0, 6).join(', ') : '') + pageProblems.slice(0, 6).join('; '));

// Every distinct file a live example page names: src/href attributes, plus relative paths in its
// inline script (plugin options, icon and language folders, the demo content). Escaped quotes in
// the inline JSON leave a trailing backslash on a path.
const localProblems = [];
const localSeen = new Set();
let localCount = 0;
const checkLocal = (file, value) => {
  const href = cleanTarget(value).replace(/\\+$/, '');
  if (!href || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(href)) return;
  const key = file + '\0' + href;
  if (localSeen.has(key)) return;
  localSeen.add(key);
  localCount++;
  const clean = href.split(/[?#]/)[0];
  if (!clean) return;
  const target = path.posix.normalize(path.posix.join('examples/plugins', clean));
  if (target.startsWith('..') || !fs.existsSync(path.join(ROOT, target))) {
    localProblems.push(file + ' -> ' + href);
  }
};
for (const file of exampleFiles) {
  const html = fs.readFileSync(path.join(EXAMPLES, file), 'utf8');
  for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) checkLocal(file, match[1]);
  for (const match of html.matchAll(/["']((?:\.\.\/|\.\/)[^"'\s<>]*)["']/g)) checkLocal(file, match[1]);
}
check('every local file a live example page names exists', localProblems.length === 0,
  [...new Set(localProblems)].slice(0, 8).join('; ') + ' (' + localCount + ' paths checked)');

console.log((ok === total ? 'PASS ' : 'FAIL ') + ok + '/' + total + ' wiki documentation checks pass');
process.exit(ok === total ? 0 : 1);
