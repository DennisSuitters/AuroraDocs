// The documentation's structure, not just its words.
//
// The API reference was once rebuilt from its generated HTML, and the plain text matched while the
// Markdown had 200+ lines split around inline code, table rows cut at a pipe and a fence that no
// longer closed. Those defects are invisible to a text diff and to the link checks. This checks the
// Markdown source against the renderer both ways: every fence closes and renders as one <pre>, every
// table row has the header's cell count and renders with that many cells, no line is a leftover
// fragment (an inline code span or punctuation alone), and every in-page anchor has a heading.
// The not-found page has no source, so its own checks live with the page set in test/docs-site.mjs.
//
//   node test/docs-structure.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { DOC_PAGES } from '../scripts/docs-pages.mjs';
import { PAGE_CSS, compactCss, renderMarkdown } from '../scripts/md-to-html.mjs';
import { descriptionProblems } from '../scripts/docs-descriptions.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  if (!pass) console.log('FAIL ' + name + (detail ? '  ' + String(detail).slice(0, 300) : ''));
};

/** Cell texts of a table row, split the way the renderer splits them (escaped pipes stay inside). */
const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '')
  .split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
const isSeparator = (line) => /^\s*\|[\s:|-]+\|\s*$/.test(line);

for (const page of DOC_PAGES) {
  if (!page.source) continue;
  const file = path.join(ROOT, page.source);
  const raw = fs.readFileSync(file, 'utf8');
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const label = page.source;

  // ---- fences ----
  let fence = false, fenceLine = 0, fences = 0;
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*```\w*\s*$/.test(lines[i])) continue;
    if (!fence) { fence = true; fenceLine = i + 1; fences++; }
    else fence = false;
  }
  check(label + ': every code fence closes', !fence, 'opened at line ' + fenceLine);

  // ---- tables ----
  const tables = [];
  const badRows = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*\|/.test(lines[i]) || i + 1 >= lines.length || !isSeparator(lines[i + 1])) continue;
    const head = cells(lines[i]);
    if (cells(lines[i + 1]).length !== head.length) badRows.push(i + 1);
    const rows = [];
    let r = i + 2;
    while (r < lines.length && /^\s*\|/.test(lines[r])) {
      const row = cells(lines[r]);
      if (row.length !== head.length) badRows.push(r + 1);
      rows.push(row);
      r++;
    }
    tables.push({ head, rows });
    i = r - 1;
  }
  check(label + ': every table row has its header\'s cell count', badRows.length === 0,
    'rows ' + badRows.slice(0, 8).join(', '));

  // ---- recovery leftovers ----
  fence = false;
  const fragments = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) { fence = !fence; continue; }
    if (fence) continue;
    if (/^\s*(`[^`]+`|[,.;:)])\s*$/.test(line)) fragments.push(i + 1);
    const prev = (lines[i - 1] || '').trim();
    if (/(\(|\[)$/.test(prev) && /^\s*`/.test(line)) fragments.push(i + 1);
  }
  check(label + ': no line is a leftover fragment', fragments.length === 0,
    fragments.length + ' line(s): ' + fragments.slice(0, 8).join(', '));

  // ---- rendered shape ----
  const markdown = raw.replace(/^#\s+[^\n]*\n+/, '');
  const html = renderMarkdown(markdown);
  const pre = (html.match(/<pre\b/g) || []).length;
  check(label + ': every fence renders as one code block', pre === fences, pre + ' <pre> for ' + fences + ' fences');

  const rendered = [...html.matchAll(/<div class="table-wrap" tabindex="0"><table>([\s\S]*?)<\/table><\/div>/g)];
  check(label + ': every table renders', rendered.length === tables.length, rendered.length + ' vs ' + tables.length);
  const shape = [];
  rendered.forEach((m, t) => {
    if (!tables[t]) return;
    const head = [...m[1].matchAll(/<th scope="col">[\s\S]*?<\/th>/g)].length;
    const rows = [...m[1].matchAll(/<tr>([\s\S]*?)<\/tr>/g)]
      .map((r) => [...r[1].matchAll(/<td>[\s\S]*?<\/td>/g)].length).filter((n) => n > 0);
    if (head !== tables[t].head.length) shape.push('table ' + (t + 1) + ' header ' + head + ' vs ' + tables[t].head.length);
    if (rows.length !== tables[t].rows.length) shape.push('table ' + (t + 1) + ' rows ' + rows.length + ' vs ' + tables[t].rows.length);
    rows.forEach((n, q) => { if (n !== head) shape.push('table ' + (t + 1) + ' row ' + (q + 1) + ': ' + n + ' cells'); });
  });
  check(label + ': rendered tables keep their shape', shape.length === 0, shape.slice(0, 6).join('; '));

  // ---- anchors ----
  const ids = new Set([...html.matchAll(/<h[1-6][^>]* id="([^"]*)"/g)].map((m) => m[1]));
  const broken = [...html.matchAll(/<a href="#([^"]*)"/g)].map((m) => m[1]).filter((id) => !ids.has(id));
  check(label + ': every in-page anchor resolves', broken.length === 0, broken.slice(0, 6).join(', '));
}

// ---- the page shell's CSS ----
// Every page carries a compacted copy of the shell CSS. Compaction must not change a rule: a quoted
// value keeps its text, and a damaged value parses differently, so it fails here.
const parsedRules = (css) => {
  const dom = new JSDOM('<style>' + css + '</style>');
  return [...dom.window.document.styleSheets[0].cssRules].map((rule) => rule.cssText).join('\n');
};
const quoted = "a{content:\"A, B: C; D\";}b{font-family:'X, Y',serif;}";
check('compacting CSS leaves quoted text as it is',
  compactCss('a { content: "A, B: C; D"; } b { font-family: \'X, Y\', serif; }') === quoted,
  compactCss('a { content: "A, B: C; D"; } b { font-family: \'X, Y\', serif; }'));
check('compacting CSS keeps the spaces around a calc() operator',
  compactCss('c { width: calc(100% + 6px); }') === 'c{width:calc(100% + 6px);}',
  compactCss('c { width: calc(100% + 6px); }'));
const sourceRules = parsedRules(PAGE_CSS);
const compactRules = parsedRules(compactCss(PAGE_CSS));
const ruleDiff = (() => {
  const source = sourceRules.split('\n'), compact = compactRules.split('\n');
  const line = source.findIndex((text, i) => text !== compact[i]);
  return line === -1 ? '' : 'rule ' + (line + 1) + ': ' + (compact[line] || '(missing)') +
    ' vs ' + (source[line] || '(missing)');
})();
check('the compacted shell CSS parses to the same rules as its source', compactRules === sourceRules, ruleDiff);
// builder.html has its own generator and stylesheet, so it does not carry the shell CSS.
const staleCss = DOC_PAGES.filter((page) => page.target !== 'builder.html').filter((page) => {
  const html = fs.readFileSync(path.join(ROOT, page.target), 'utf8');
  const styles = [...html.matchAll(/<style>\n([\s\S]*?)\n<\/style>/g)].map((m) => m[1]);
  return !styles.includes(compactCss(PAGE_CSS));
}).map((page) => page.target);
check('every page carries the current compacted shell CSS', staleCss.length === 0, staleCss.slice(0, 8).join(', '));

// ---- search results ----
// A result is a promise that a page and a heading exist. Some entries are added by hand (the
// example pages), so a moved page used to leave a hit that went nowhere.
// The index is its own file, so the search page stays small and the browser can keep the index.
const searchData = JSON.parse(fs.readFileSync(path.join(ROOT, 'search-index.json'), 'utf8'));
check('the search page loads the index from its own file instead of carrying it',
  !/id="search-data"/.test(fs.readFileSync(path.join(ROOT, 'search.html'), 'utf8'))
    && /search-index\.json/.test(fs.readFileSync(path.join(ROOT, 'search.html'), 'utf8')),
  'search.html still carries the index inline, or does not name search-index.json');
const idsCache = new Map();
const idsOf = (file) => {
  if (!idsCache.has(file)) {
    idsCache.set(file, new Set([...fs.readFileSync(path.join(ROOT, file), 'utf8')
      .matchAll(/id="([^"]+)"/g)].map((m) => m[1])));
  }
  return idsCache.get(file);
};
const badHits = searchData.filter((entry) => !fs.existsSync(path.join(ROOT, entry.p))
  || (entry.a && !idsOf(entry.p).has(entry.a)));
check('every search result names a page and anchor that exist', badHits.length === 0,
  badHits.slice(0, 5).map((entry) => entry.p + (entry.a ? '#' + entry.a : '')).join(', '));
const indexed = new Set(searchData.map((entry) => entry.p));
const unindexed = DOC_PAGES.filter((page) => !indexed.has(page.target)).map((page) => page.target);
check('every page in the manifest is in the search index', unindexed.length === 0, unindexed.join(', '));

// ---- descriptions ----
// Search engines and link previews read this tag, and every page derives one from its opening
// sentence. Read what the build wrote: a page without one, one over the 160-character cut that a
// preview would shorten again, or two pages that share one cannot be told apart in a result list.
const descriptions = DOC_PAGES.map((page) => {
  const found = /<meta name="description" content="([^"]*)">/.exec(fs.readFileSync(path.join(ROOT, page.target), 'utf8'));
  const description = (found ? found[1] : '')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  return { target: page.target, description };
});
const descriptionIssues = descriptionProblems(descriptions);
check('every page names its own description, between 20 and 160 characters',
  descriptionIssues.length === 0, descriptionIssues.slice(0, 6).join('; '));

// The not-found page is checked with the rest of the page set in test/docs-site.mjs, which reads its
// navigation, links, noindex tag and footer beside every other generated page.

console.log((ok === total ? 'PASS ' : 'FAIL ') + ok + '/' + total + ' documentation structure checks pass');
process.exit(ok === total ? 0 : 1);
