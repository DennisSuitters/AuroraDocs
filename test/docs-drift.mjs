// Documentation drift guard.
//
// The README option table, the API reference and the example pages each list editor options by
// hand. This check keeps those lists honest against the two things that are actually true: the
// declarations in index.d.ts and the example files on disk. It catches the failures that have
// bitten this project before: an option that is documented but not typed, a typed option that is
// not documented, a documented method that does not exist, and an example page missing from the
// demo's list.
import fs from 'fs';
import os from 'node:os';
import path from 'path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { measureBuffer } from '../scripts/compressed-size.mjs';
import { DOC_PAGES, navigation, pageProblems, pluginPage } from '../scripts/docs-pages.mjs';
import { hostFileContents } from '../scripts/docs-host-files.mjs';
import { descriptionOf, descriptionProblems } from '../scripts/docs-descriptions.mjs';
import { pageListProblems } from '../scripts/docs-page-list.mjs';
import { splitReleases } from '../scripts/changelog-pages.mjs';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let ok = 0, total = 0;
const problems = [];
function check(name, pass, detail) {
  total++;
  if (pass) ok++;
  else problems.push({ name, detail: detail || '' });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || !detail ? '' : '\n      ' + String(detail).replace(/\n/g, '\n      ')));
}

const README = read('README.md');
const API = read('docs/API.md');
const FILES = read('docs/FILES.md');
const PLUGIN_REF = read('docs/PLUGIN-REFERENCE.md');
const OPTIONS = read('docs/OPTIONS.md');
const DTS = read('index.d.ts');

// The option interfaces that nest inside AuroraDocsOptions. Each one's fields are documented either
// as a table row or as an object key in backticks, and the check derives them from the types: there
// is no hand-written list of nested names to fall behind.
const OPTION_INTERFACES = ['AuroraDocsOptions', 'AuroraCallbacks', 'AuroraSaveOptions',
  'AuroraAutosaveOptions', 'AuroraDraftsOptions', 'AuroraDialogOptions', 'AuroraFileManagerOptions',
  'AuroraShortcutOptions', 'AuroraCodeViewOptions', 'AuroraSanitizeOverrides',
  'AuroraRibbonOptions', 'AuroraRibbonTab', 'AuroraPrintOptions'];

/** The body of a top-level interface, or '' when the declaration is missing. */
function interfaceSource(name) {
  const start = DTS.indexOf('export interface ' + name + ' ');
  if (start < 0) return '';
  return DTS.slice(start, DTS.indexOf('\n}', start));
}

/* ---------- README option table ---------- */

const optionsStart = README.indexOf('\n## Options');
const optionsEnd = README.indexOf('\n### CodeMirror source view', optionsStart);
if (optionsStart < 0 || optionsEnd < 0) {
  console.error('docs-drift: cannot find the Options section in README.md');
  process.exit(1);
}
const optionsSection = README.slice(optionsStart, optionsEnd);

/** Every `name` in the first cell of an option row; the callbacks row names four. */
const readmeOptions = new Set();
for (const line of optionsSection.split('\n')) {
  if (!line.startsWith('| `')) continue;
  const firstCell = line.slice(0, line.indexOf('|', 2));
  for (const m of firstCell.matchAll(/`([A-Za-z][\w.]*)`/g)) readmeOptions.add(m[1]);
}

const dtsOptionKeys = new Set();
{
  const start = DTS.indexOf('export interface AuroraDocsOptions');
  const body = DTS.slice(start, DTS.indexOf('\n}', start));
  for (const m of body.matchAll(/^\s+([A-Za-z][\w]*)\??:/gm)) dtsOptionKeys.add(m[1]);
}
const callbackKeys = new Set();
{
  const start = DTS.indexOf('export interface AuroraCallbacks');
  const body = DTS.slice(start, DTS.indexOf('\n}', start));
  for (const m of body.matchAll(/^\s+([A-Za-z][\w]*)\??:/gm)) callbackKeys.add(m[1]);
}

const missingFromTypes = [...readmeOptions].filter((n) => !dtsOptionKeys.has(n) && !callbackKeys.has(n));
check('every option in the README table is declared in index.d.ts', missingFromTypes.length === 0,
  missingFromTypes.map((n) => `README documents "${n}", index.d.ts does not declare it`).join('\n'));

const missingFromReadme = [...dtsOptionKeys].filter((n) => !readmeOptions.has(n));
check('every option declared in index.d.ts is in the README table', missingFromReadme.length === 0,
  missingFromReadme.map((n) => `index.d.ts declares "${n}", the README table does not list it`).join('\n'));

/* ---------- complete options reference ---------- */

// docs/OPTIONS.md is the exhaustive list. It must name every top-level typed option and every nested
// field that has caused a gap before; the README table is only the short overview.
const optionsDocNames = new Set([...OPTIONS.matchAll(/^\| `([A-Za-z][\w.]*)`/gm)].map((m) => m[1]));
const missingFromOptionsDoc = [...dtsOptionKeys].filter((n) => !optionsDocNames.has(n) && !callbackKeys.has(n));
check('every top-level option is in docs/OPTIONS.md', missingFromOptionsDoc.length === 0,
  missingFromOptionsDoc.map((n) => `index.d.ts declares "${n}", docs/OPTIONS.md does not list it`).join('\n'));
// A nested field counts as documented when it has its own row, or when it is shown as an object key
// in backticks (`{ id, label, members: [...] }`), which is how the tab and shortcut shapes are
// written. The field list comes from the interfaces, not from a list kept here.
const documentedNestedKeys = new Set();
const missingOptionInterfaces = [];
for (const name of OPTION_INTERFACES) {
  if (name === 'AuroraDocsOptions' || name === 'AuroraCallbacks') continue;
  const body = interfaceSource(name);
  if (!body) { missingOptionInterfaces.push(name); continue; }
  for (const m of body.matchAll(/^\s+([A-Za-z][\w]*)\??:/gm)) documentedNestedKeys.add(m[1]);
}
const keyMentioned = (name) => new RegExp('`[^`\\n]*\\b' + name + '\\s*[:,}]').test(OPTIONS);
const missingNested = [...documentedNestedKeys]
  .filter((name) => !optionsDocNames.has(name) && !keyMentioned(name))
  .sort();
check('every nested option field in index.d.ts is documented in docs/OPTIONS.md',
  missingOptionInterfaces.length === 0 && missingNested.length === 0,
  missingOptionInterfaces.length
    ? 'index.d.ts is missing ' + missingOptionInterfaces.join(', ')
    : missingNested.map((name) => '"' + name + '" is declared but has no row or object-key mention').join('\n'));

// The other direction: a row that no longer names a declared field is stale documentation.
const inventedOptions = [...optionsDocNames]
  .filter((name) => !new RegExp('\\b' + name + '\\??\\s*:').test(DTS))
  .sort();
check('every option named in docs/OPTIONS.md is declared in index.d.ts',
  inventedOptions.length === 0,
  inventedOptions.map((name) => 'docs/OPTIONS.md documents "' + name + '", index.d.ts does not declare it').join('\n'));

/* ---------- documented defaults ---------- */

// OPTIONS.md states the value used when an option is omitted. Read that table from the file and the
// real values from DEFAULT_OPTIONS in the core, so a changed default cannot leave the reference
// saying something the editor no longer does. Prose defaults ("on coarse pointers") are skipped.
const coreSource = read('js/auroradocs.js');
const fontsStart = coreSource.indexOf('var DEFAULT_FONTS =');
const defaultsStart = coreSource.indexOf('var DEFAULT_OPTIONS =');
const featuresStart = coreSource.indexOf('var FEATURE_DEFAULTS =');
let defaults = null;
if (fontsStart >= 0 && defaultsStart > fontsStart && featuresStart > defaultsStart) {
  try {
    defaults = vm.runInNewContext(coreSource.slice(fontsStart, featuresStart) + '\nDEFAULT_OPTIONS',
      Object.create(null));
  } catch { /* reported by the check below */ }
}

let section = '';
let comparedDefaults = 0;
const wrongDefaults = [];
for (const line of OPTIONS.split('\n')) {
  if (/^##\s+/.test(line)) { section = ''; continue; }
  const heading = /^###\s+`([A-Za-z][\w]*)` object/.exec(line);
  if (heading) { section = heading[1]; continue; }
  if (!line.startsWith('| `')) continue;
  const cells = line.split('|').map((cell) => cell.trim());
  const name = (/^`([A-Za-z][\w.]*)`$/.exec(cells[1]) || [])[1];
  const literal = cells[2] && /^`([^`]+)`$/.exec(cells[2]);
  if (!name || !literal || !/^(?:null|true|false|-?\d|\[|\{|['"])/.test(literal[1])) continue;
  let expected;
  try { expected = vm.runInNewContext('(' + literal[1] + ')', Object.create(null)); } catch { continue; }
  const parent = section ? defaults && defaults[section] : defaults;
  const actual = parent && typeof parent === 'object' ? parent[name] : undefined;
  if (actual === undefined) continue;
  comparedDefaults++;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    wrongDefaults.push('`' + (section ? section + '.' : '') + name + '` says ' + literal[1]
      + ', DEFAULT_OPTIONS has ' + JSON.stringify(actual));
  }
}
check('every documented default matches DEFAULT_OPTIONS',
  comparedDefaults >= 25 && wrongDefaults.length === 0,
  defaults === null
    ? 'cannot evaluate DEFAULT_OPTIONS in js/auroradocs.js'
    : wrongDefaults.join('\n') || 'only ' + comparedDefaults + ' defaults were comparable');

/* ---------- API reference: public methods ---------- */

const methodsStart = API.indexOf('\n## Public methods');
const methodsEnd = API.indexOf('\n## Events', methodsStart);
const methodsSection = API.slice(methodsStart, methodsEnd);
const apiMethods = new Set();
for (const m of methodsSection.matchAll(/^\|\s*`([a-zA-Z][\w]*)\(/gm)) apiMethods.add(m[1]);

const undocumentedTypes = [];
for (const name of apiMethods) {
  if (!new RegExp('\\b' + name + '\\s*\\(').test(DTS)) undocumentedTypes.push(name);
}
check('every method in the API reference is declared in index.d.ts', undocumentedTypes.length === 0,
  undocumentedTypes.map((n) => `docs/API.md documents ${n}(), index.d.ts does not declare it`).join('\n'));

/* ---------- example pages ---------- */

const examplesDir = path.join(ROOT, 'examples');
const examplePages = fs.readdirSync(examplesDir).filter((f) => f.endsWith('.html')).sort();
const indexHtml = read('index.html');
const linked = new Set();
for (const m of indexHtml.matchAll(/examples\/([a-z0-9-]+\.html)/g)) linked.add(m[1]);
const unlisted = examplePages.filter((f) => !linked.has(f));
const dangling = [...linked].filter((f) => !fs.existsSync(path.join(examplesDir, f)));
check('index.html links every example page', unlisted.length === 0,
  unlisted.map((f) => `examples/${f} is not linked from index.html`).join('\n'));
check('every example page index.html links exists', dangling.length === 0,
  dangling.map((f) => `index.html links examples/${f}, which is not on disk`).join('\n'));

/* ---------- options tables on the example pages ---------- */

// Example tables name plugin options without their pluginOptions wrapper (snippets.index) and the
// two AuroraFM pages list AuroraFM's own options, so those bases are legitimate too.
const manifest = JSON.parse(read('plugins/manifest.json'));
const shippedPlugins = (manifest.modules || []).concat(manifest.plugins || []);
const pluginNames = new Set(shippedPlugins.map((p) => p.name));

/* ---------- shipped plugin catalog ---------- */

// The plugin reference carries the site's plugin index in Markdown. Keep it equal to the manifest
// and make its example references real pages, or the primary documentation drifts from what ships.
const catalogStart = PLUGIN_REF.indexOf('### Shipped plugins');
const catalogEnd = PLUGIN_REF.indexOf('### Writing a plugin', catalogStart);
const catalogRows = catalogStart >= 0 && catalogEnd > catalogStart
  ? PLUGIN_REF.slice(catalogStart, catalogEnd).split('\n').filter((line) => line.startsWith('| `')).map((line) => {
    const cells = line.split('|').map((cell) => cell.trim());
    return {
      name: (cells[1].match(/`([^`]+)`/) || [])[1],
      source: (cells[2].match(/`([^`]+)`/) || [])[1],
      needs: [...(cells[3] || '').matchAll(/`([^`]+)`/g)].map((m) => m[1]),
      examples: [...(cells[4] || '').matchAll(/`([^`]+)`/g)].map((m) => m[1])
    };
  }) : [];
const catalogNames = new Set(catalogRows.map((row) => row.name));
check('the shipped plugin table lists every manifest entry',
  catalogRows.length === shippedPlugins.length && shippedPlugins.every((p) => catalogNames.has(p.name)),
  catalogRows.length + ' rows for ' + shippedPlugins.length + ' entries');
check('every shipped plugin table source exists',
  catalogRows.every((row) => row.source && fs.existsSync(path.join(ROOT, row.source))),
  catalogRows.filter((row) => !row.source || !fs.existsSync(path.join(ROOT, row.source))).map((row) => row.name).join(', '));
const needsDrift = shippedPlugins.flatMap((entry) => {
  const row = catalogRows.find((r) => r.name === entry.name);
  const expected = (entry.requires || []).slice().sort().join(',');
  const actual = (row ? row.needs : []).slice().sort().join(',');
  return expected === actual ? [] : [entry.name + ': manifest needs ' + (expected || 'nothing')
    + ', table says ' + (actual || 'nothing')];
});
check('the shipped plugin table needs column matches the manifest',
  needsDrift.length === 0, needsDrift.join('\n'));
check('every example named by the shipped plugin table exists',
  catalogRows.every((row) => row.examples.every((name) => fs.existsSync(path.join(examplesDir, name + '.html')))),
  catalogRows.flatMap((row) => row.examples.filter((name) => !fs.existsSync(path.join(examplesDir, name + '.html'))).map((name) => row.name + ': ' + name)).join(', '));
const fmOptions = new Set();
{
  const fm = read('vendor/fm.d.ts');
  for (const m of fm.matchAll(/^\s+([a-zA-Z][\w]*)\??:/gm)) fmOptions.add(m[1]);
}
const knownOptions = new Set([...readmeOptions, ...pluginNames, ...fmOptions, 'pluginOptions', 'features']);
const optionBase = (text) => text.replace(/[.[].*$/, '').replace(/^['"]|['"]$/g, '');
const badExampleOptions = [];
let optionRows = 0;

for (const file of examplePages) {
  const html = fs.readFileSync(path.join(examplesDir, file), 'utf8');
  const section = html.slice(html.indexOf('class="ao-options"'));
  if (!html.includes('class="ao-options"')) continue;
  // Each options table: its caption says what it lists, then the first cell of each row names
  // the option. Function tables are labelled differently and are not options.
  for (const table of section.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/g)) {
    const body = table[1];
    const caption = (/<caption[^>]*>([\s\S]*?)<\/caption>/.exec(body) || [, ''])[1];
    const head = (/<thead[^>]*>([\s\S]*?)<\/thead>/.exec(body) || [, ''])[1];
    if (!/option/i.test(caption) || !/option/i.test(head)) continue;
    for (const row of body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
      const cell = (/<td[^>]*>([\s\S]*?)<\/td>/.exec(row[1]) || null);
      if (!cell) continue;
      const code = /<code>([\s\S]*?)<\/code>/.exec(cell[1]);
      if (!code) continue;
      const name = optionBase(code[1].replace(/<[^>]+>/g, '').trim());
      if (!name) continue;
      optionRows++;
      if (!knownOptions.has(name)) badExampleOptions.push(`${file}: "${name}" is not an editor option (row: ${code[1].slice(0, 60)})`);
    }
  }
}
check('every option named in an example options table is a real option', badExampleOptions.length === 0,
  badExampleOptions.join('\n'));
check('the example pages document their options', optionRows > 60, `only ${optionRows} option rows found across ${examplePages.length} pages`);

// The gallery promises that every example ends with its own options section. An example that has
// none is easy to miss because the aggregate row count above still passes.
const examplesWithoutOptions = examplePages.filter((file) => !read('examples/' + file).includes('class="ao-options"'));
check('every example page has an options section', examplesWithoutOptions.length === 0,
  examplesWithoutOptions.map((file) => 'examples/' + file + ' has no class="ao-options" section').join('\n'));

/* ---------- source links ---------- */

// The Markdown is shipped and read on its own, not only through the build. Every relative link and
// image must resolve from the source file's own folder, so a moved screenshot fails here rather
// than only in a rendered page that the build rewrote.
const sourceFiles = ['README.md', 'SECURITY-NOTES.md', 'CHANGELOG.md',
  ...fs.readdirSync(path.join(ROOT, 'docs')).filter((f) => f.endsWith('.md')).sort().map((f) => 'docs/' + f),
  ...fs.readdirSync(path.join(ROOT, 'examples'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(ROOT, 'examples', entry.name, 'README.md')))
    .map((entry) => 'examples/' + entry.name + '/README.md')];
const missingSourceLinks = [];
for (const file of sourceFiles) {
  for (const match of read(file).matchAll(/!?\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const href = match[1];
    if (/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(href)) continue;
    const target = path.resolve(path.dirname(path.join(ROOT, file)), href.split('#')[0]);
    if (!fs.existsSync(target)) missingSourceLinks.push(file + ' -> ' + href);
  }
}
check('every relative link and image in a Markdown source resolves from its own folder',
  missingSourceLinks.length === 0, missingSourceLinks.join('\n'));

/* ---------- bundle and plugin sizes ---------- */

// Size numbers are the easiest documentation to leave stale. Compare every published figure with
// the file it describes: the API table (size, gzip, brotli), the plugin table, and the README prose.
// Same measurement as the report and the budget check (scripts/compressed-size.mjs).
const kb = (bytes) => (bytes / 1024).toFixed(1);
const gzipKB = (buf) => kb(measureBuffer(buf).gzip);
const brotliKB = (buf) => kb(measureBuffer(buf).brotli);

const sizeRows = [...FILES.matchAll(/^\| `(dist\/[\w.]+?\.min\.(?:js|css))` \| ([\d.]+) KB(?: \(([\d.]+) KB gzip(?:, ([\d.]+) KB brotli)?\))? \|$/gm)]
  .map((m) => ({ file: m[1], size: m[2], gzip: m[3], brotli: m[4] }));
const wrongSizes = [];
for (const row of sizeRows) {
  const full = path.join(ROOT, row.file);
  if (!fs.existsSync(full)) { wrongSizes.push(row.file + ' is documented but not on disk'); continue; }
  const buf = fs.readFileSync(full);
  if (kb(buf.length) !== row.size) wrongSizes.push(row.file + ': says ' + row.size + ' KB, is ' + kb(buf.length) + ' KB');
  if (row.gzip && gzipKB(buf) !== row.gzip) wrongSizes.push(row.file + ': says ' + row.gzip + ' KB gzip, is ' + gzipKB(buf) + ' KB');
  if (row.brotli && brotliKB(buf) !== row.brotli) wrongSizes.push(row.file + ': says ' + row.brotli + ' KB brotli, is ' + brotliKB(buf) + ' KB');
}
check('the documented bundle sizes match the files', sizeRows.length >= 4 && wrongSizes.length === 0,
  wrongSizes.join('\n') || 'no size rows found in docs/FILES.md');

// A plugin's size row names its file inside its folder: `search/aurora-search.js`.
const pluginRows = [...FILES.matchAll(/^\| `((?:[\w-]+\/)?aurora-[\w-]+\.js)` \| ([\d.]+) KB \| ([\d.]+) KB \| ([\d.]+) KB \| ([\d.]+) KB \|$/gm)];
const wrongPluginSizes = [];
for (const m of pluginRows) {
  const compressed = [[m[1].replace(/\.js$/, '.min.js'), m[4], 'gzip'], [m[1].replace(/\.js$/, '.min.js'), m[5], 'brotli']];
  for (const [file, documented] of [[m[1], m[2]], [m[1].replace(/\.js$/, '.min.js'), m[3]]]) {
    const full = path.join(ROOT, file.endsWith('.min.js') ? 'dist/plugins' : 'plugins', file);
    if (!fs.existsSync(full)) { wrongPluginSizes.push(file + ' is documented but not on disk'); continue; }
    const actual = kb(fs.statSync(full).size);
    if (actual !== documented) wrongPluginSizes.push(file + ': says ' + documented + ' KB, is ' + actual + ' KB');
  }
  for (const [file, documented, kind] of compressed) {
    const actual = kb(measureBuffer(fs.readFileSync(path.join(ROOT, 'dist', 'plugins', file)))[kind]);
    if (actual !== documented) wrongPluginSizes.push(file + ' ' + kind + ': says ' + documented + ' KB, is ' + actual + ' KB');
  }
}
check('the documented plugin sizes match the files', pluginRows.length >= 30 && wrongPluginSizes.length === 0,
  wrongPluginSizes.join('\n') || 'no plugin rows found in docs/FILES.md');

const fullBuf = fs.readFileSync(path.join(ROOT, 'dist/auroradocs.full.min.js'));
const liteBuf = fs.readFileSync(path.join(ROOT, 'dist/auroradocs.lite.min.js'));
const coreBuf = fs.readFileSync(path.join(ROOT, 'dist/auroradocs.min.js'));
const readmeFull = /full\.min\.js` is the core \*\*plus every shipped plugin\*\* in one file \(([\d.]+) KB,\s*([\d.]+) KB gzip\)/.exec(README);
const readmeLite = /lite\.min\.js` leaves out table editing and column resizing \(([\d.]+) KB, ([\d.]+) KB\s*gzip, against ([\d.]+) KB/.exec(README);
const readmeProblems = [];
if (!readmeFull) readmeProblems.push('README full-bundle sentence not found');
else {
  if (readmeFull[1] !== kb(fullBuf.length)) readmeProblems.push('full bundle: says ' + readmeFull[1] + ' KB, is ' + kb(fullBuf.length) + ' KB');
  if (readmeFull[2] !== gzipKB(fullBuf)) readmeProblems.push('full bundle gzip: says ' + readmeFull[2] + ', is ' + gzipKB(fullBuf));
}
if (!readmeLite) readmeProblems.push('README lite-bundle sentence not found');
else {
  if (readmeLite[1] !== kb(liteBuf.length)) readmeProblems.push('lite bundle: says ' + readmeLite[1] + ' KB, is ' + kb(liteBuf.length) + ' KB');
  if (readmeLite[2] !== gzipKB(liteBuf)) readmeProblems.push('lite bundle gzip: says ' + readmeLite[2] + ', is ' + gzipKB(liteBuf));
  if (readmeLite[3] !== gzipKB(coreBuf)) readmeProblems.push('core gzip: says ' + readmeLite[3] + ', is ' + gzipKB(coreBuf));
}
check('the README bundle figures match the files', readmeProblems.length === 0, readmeProblems.join('\n'));

/* ---------- shipped plugin count ---------- */

const shippedCount = (manifest.modules || []).length + (manifest.plugins || []).length;
// 45 entries are plugins and 3 are shared modules, so a sentence that counts plugins must not use
// the file count, and a sentence that counts files must not use the plugin count.
const pluginCount = (manifest.plugins || []).length;
const countClaims = [
  ['README', /(\d+) optional plugins/, README, pluginCount, 'plugins'],
  ['docs/FILES.md', /all (\d+) plugin files/, FILES, shippedCount, 'files']
];
const wrongCounts = countClaims
  .map(([where, re, text, expected, kind]) => {
    const m = re.exec(text);
    if (!m) return where + ' does not state how many ' + kind + ' ship';
    return Number(m[1]) === expected ? null : where + ' says ' + m[1] + ', the manifest has ' + expected;
  })
  .filter(Boolean);
check('the documented plugin count matches the manifest', wrongCounts.length === 0, wrongCounts.join('\n'));


/* ---------- changelog claims ---------- */

// A stale "known limit" once described the regex sanitiser in save.php after it had been replaced.
const CHANGELOG = read('CHANGELOG.md');
check('the changelog does not describe the removed regex sanitiser as current',
  !/Its regex sanitiser can be bypassed/i.test(CHANGELOG),
  'CHANGELOG.md still says filemanager/save.php uses a regex sanitiser');

/* ---------- the demo page's options block ---------- */

// index.html is hand-written and is the page a reader copies from, so its sample is the most likely
// place to fall behind the types. The markers around the sample let this check compare it with
// index.d.ts instead of trusting it to stay complete.
const DEMO = read('index.html');
const demoStart = DEMO.indexOf('<!-- options:start -->');
const demoEnd = DEMO.indexOf('<!-- options:end -->', demoStart + 1);
const demoOptions = demoStart >= 0 && demoEnd > demoStart ? DEMO.slice(demoStart, demoEnd) : '';
const declaredOptionKeys = new Set();
const missingDemoInterfaces = [];
for (const name of OPTION_INTERFACES) {
  const body = interfaceSource(name);
  if (!body) { missingDemoInterfaces.push(name); continue; }
  for (const m of body.matchAll(/^\s+([A-Za-z][\w]*)\??:/gm)) declaredOptionKeys.add(m[1]);
}
const missingFromDemo = [...declaredOptionKeys]
  .filter((name) => !new RegExp('(?:^|[^\\w.$])' + name + '\\s*:', 'm').test(demoOptions))
  .sort();
check('the demo options block names every option and nested field',
  demoOptions.length > 0 && missingDemoInterfaces.length === 0 && missingFromDemo.length === 0,
  demoOptions.length === 0
    ? 'the <!-- options:start --> / <!-- options:end --> markers are missing from index.html'
    : missingDemoInterfaces.length
      ? 'index.d.ts is missing ' + missingDemoInterfaces.join(', ')
      : 'index.html does not name: ' + missingFromDemo.join(', '));

/* ---------- the page lists and menus ---------- */

// README.md and docs/DEVELOPING.md carry page lists that `npm run docs:pages` writes from the
// manifest. They used to be kept by hand and guarded by two checks; now one check asks the writer
// whether its own output is on disk.
const listProblems = pageListProblems();
check('the README and developer-guide page lists match the manifest', listProblems.length === 0,
  listProblems.join('; '));

const manifestProblems = pageProblems();
check('the page manifest has no broken or repeated entries', manifestProblems.length === 0,
  manifestProblems.join('; '));
// A page target that matches a root file the project ships, or that another build writes, would
// replace it. The page list is the one thing a person edits to add a page, so it is where to refuse.
const reservedTarget = pageProblems([
  { target: 'index.html', source: 'README.md', title: 'Guide', label: 'Guide' },
  { target: '404.html', source: 'README.md', title: 'Missing', label: 'Missing' }
]);
check('a page target that would replace a root file the project ships is refused',
  reservedTarget.length === 2 && reservedTarget.every((problem) => /ships this file/.test(problem)),
  reservedTarget.join('; ') || 'no problem was reported');

// A menu needs a second page to be a menu, and a page outside the flat bar needs a menu, so a new
// page cannot quietly lengthen the row the groups shortened.
const FLAT_PAGES = new Set(['docs.html', 'features.html', 'options.html', 'api.html', 'examples.html',
  'builder.html', 'save.html', 'frameworks.html', 'search.html']);
const menuCounts = new Map();
for (const page of DOC_PAGES) if (page.menu) menuCounts.set(page.menu, (menuCounts.get(page.menu) || 0) + 1);
const thinMenus = [...menuCounts].filter(([, count]) => count < 2).map(([label]) => label);
check('every navigation menu holds at least two pages', thinMenus.length === 0, thinMenus.join(', '));
const strayPages = DOC_PAGES.filter((page) => !page.menu && !FLAT_PAGES.has(page.target)).map((page) => page.target);
check('every page is in a menu or the short flat bar', strayPages.length === 0, strayPages.join(', '));

// The navigation draws each menu at its last member, so a menu's pages need not sit in one block
// of the manifest. What must not happen is a member drawn twice, left out, or moved out of reading
// order. Read the bar the function draws: one group per menu, its members once, in page-set order.
const drawnNav = navigation('');
const menuProblems = [];
for (const menu of new Set(DOC_PAGES.filter((page) => page.menu).map((page) => page.menu))) {
  const block = new RegExp('<details><summary[^>]*>' + menu + '</summary><div>([\\s\\S]*?)</div></details>')
    .exec(drawnNav);
  const members = DOC_PAGES.filter((page) => page.menu === menu).map((page) => page.target);
  const drawn = block ? [...block[1].matchAll(/href="([^"]+)"/g)].map((m) => m[1]) : null;
  if (!drawn) menuProblems.push(menu + ': not drawn in the bar');
  else if (drawn.join(',') !== members.join(',')) menuProblems.push(menu + ': drawn as ' + drawn.join(', '));
}
check('each navigation menu draws its pages once, in reading order', menuProblems.length === 0,
  menuProblems.join('; '));

/* ---------- the generated sitemap, robots and redirects ---------- */

// The build writes sitemap.xml and robots.txt only when an origin is set: a sitemap full of
// http://localhost:8080 addresses would be wrong on a public host. The gate builds without one, so
// neither file may be on disk. Their text is checked through the function the build writes with,
// so this reads no file and runs no build.
const kept = ['sitemap.xml', 'robots.txt'].filter((rel) => fs.existsSync(path.join(ROOT, rel)));
check('the build writes no sitemap or robots without an origin', kept.length === 0,
  kept.join(', ') + ' exist; a public host would serve those addresses');
const TEST_ORIGIN = 'https://docs.example.test';
check('the redirect file is the one the build writes',
  read('docs-redirects.conf') === hostFileContents([], '')['docs-redirects.conf'],
  read('docs-redirects.conf').split('\n').filter((line) => line.startsWith('Redirect ')).join(', '));
// The not-found page is written for the host to serve; the directive is what tells it to.
check('the host files serve the not-found page for a missing address',
  hostFileContents([], '')['docs-redirects.conf'].includes('ErrorDocument 404 /404.html')
    && hostFileContents([], TEST_ORIGIN)['docs-redirects.conf'].includes('ErrorDocument 404 /404.html'),
  'docs-redirects.conf has no ErrorDocument line');

// What the sitemap covers is a decision, so it is checked against the text the build writes: every
// documentation page and every plugin page, and never the hand-written editor demo, the example
// pages or the not-found page, even when the build wrote them. robots.txt names that sitemap.
const PLUGIN_PAGE = pluginPage('toc');
const hostFiles = hostFileContents(['index.html', '404.html', 'examples/tables.html', PLUGIN_PAGE], TEST_ORIGIN);
const scoped = [...hostFiles['sitemap.xml'].matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const outOfScope = scoped.map((url) => url.slice(TEST_ORIGIN.length + 1))
  .filter((target) => /^(?:index\.html|404\.html|search\.html|examples\/)/.test(target));
// search.html is a page of the manifest but a tool, not a page to find: it keeps its noindex and
// the sitemap leaves it out.
check('the sitemap covers the documentation and plugin pages, and robots.txt names it',
  outOfScope.length === 0 && scoped.length === DOC_PAGES.length
    && scoped.includes(TEST_ORIGIN + '/' + PLUGIN_PAGE)
    && scoped.every((url) => url.startsWith(TEST_ORIGIN + '/'))
    && hostFiles['robots.txt'] === 'User-agent: *\nAllow: /\n\nSitemap: ' + TEST_ORIGIN + '/sitemap.xml\n',
  outOfScope.join(', ') || 'the sitemap holds ' + scoped.length + ' of ' + DOC_PAGES.length + ' addresses');

// The sitemap is XML a crawler parses, not text: a character that needs escaping in an address
// would otherwise make the whole file unreadable.
const parseXml = (text) => {
  try { return new JSDOM(text, { contentType: 'text/xml' }); } catch { return null; }
};
const MAP = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const sitemapDom = parseXml(hostFiles['sitemap.xml']);
const sitemapRoot = sitemapDom ? sitemapDom.window.document.documentElement : null;
const urlsIn = (dom) => (dom ? [...dom.window.document.getElementsByTagNameNS(MAP, 'url')] : []);
check('the sitemap parses as XML in the sitemap namespace',
  Boolean(sitemapRoot) && sitemapRoot.nodeName === 'urlset'
    && sitemapRoot.namespaceURI === MAP
    && urlsIn(sitemapDom).length === scoped.length,
  sitemapRoot ? sitemapRoot.nodeName + ' ' + sitemapRoot.namespaceURI
    + ', ' + urlsIn(sitemapDom).length + ' urls' : 'the sitemap does not parse');
const escapedDom = parseXml(hostFileContents([], 'https://a&b.test')['sitemap.xml']);
const escapedLoc = escapedDom ? escapedDom.window.document.getElementsByTagNameNS(MAP, 'loc')[0] : null;
check('an address with a character that needs escaping still parses',
  Boolean(escapedLoc) && escapedLoc.textContent.startsWith('https://a&b.test/'),
  escapedLoc ? escapedLoc.textContent : 'the escaped sitemap does not parse');

// A page the build did not render for an address carries no address: a preview tag naming one, or a
// canonical tag, would tell a crawler the wrong thing about a local copy.
check('a build without an origin writes no canonical or preview tag',
  !/rel="canonical"|property="og:/.test(read('docs.html')),
  'docs.html names an address; the gate builds without an origin');

// The host files and the search index are written by the build and are not part of the tree: a
// commit that adds one would pin a test address, or a page a host generates itself.
const ignoreLines = read('.gitignore').split('\n').map((line) => line.trim());
const ignoredHostFiles = ['/sitemap.xml', '/robots.txt', '/search-index.json', '/404.html']
  .filter((line) => !ignoreLines.includes(line));
check('the generated host files stay out of git', ignoredHostFiles.length === 0,
  ignoredHostFiles.join(', ') + ' are not in .gitignore');

// A moved page is the one case this file has no page for yet, so the check hands the writer a
// sample manifest and reads the rule it produces.
const movedRedirects = hostFileContents([], TEST_ORIGIN, {
  manifest: [{ target: 'moved.html', title: 'Moved', label: 'Moved', source: 'README.md',
    oldTargets: ['old-moved.html'] }]
})['docs-redirects.conf'];
check('a moved page keeps its old address as a redirect',
  movedRedirects.includes('Redirect 301 /old-moved.html /moved.html'),
  movedRedirects.split('\n').filter((line) => line.startsWith('Redirect ')).join(', ') || 'no Redirect line');

/* ---------- a page that leaves the page set ---------- */

// The redirect writer is checked above with a sample manifest. Whether the build really deletes the
// old page and accepts the retirement is a build behaviour, so this runs two builds in a copy of the
// tree: the manifest loses a page, and the first build must stop and keep the file, because nothing
// names its old address. The second build, with an `oldTargets` entry on the page that adopts it,
// must delete the file and write the 301. A copy, because a build here would delete a page the rest
// of the suite reads.
const retiredCopy = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-retired-'));
const retiredPages = path.join(retiredCopy, 'scripts', 'docs-pages.mjs');
const RETIRED = 'recipes.html';
const RETIRED_LINE = /\s*\{ target: 'recipes\.html'[^\n]*\n/;
const GUIDE_ENTRY = "{ target: 'docs.html', source: 'README.md', title: 'Guide', label: 'Guide', note: 'this guide' },";
const buildCopy = () => spawnSync(process.execPath, ['build-docs.mjs'], { cwd: retiredCopy, encoding: 'utf8' });
let retireProblem = '';
try {
  fs.cpSync(ROOT, retiredCopy, {
    recursive: true,
    preserveTimestamps: true,
    filter: (src) => !['node_modules', '.git', 'test'].includes(path.relative(ROOT, src).split(path.sep)[0])
  });
  // The copy's page set, minus the page this check retires.
  const manifest = fs.readFileSync(retiredPages, 'utf8');
  if (!RETIRED_LINE.test(manifest) || !manifest.includes(GUIDE_ENTRY)) {
    retireProblem = 'the copy has no ' + RETIRED + ' entry or no guide entry to change';
  } else {
    fs.writeFileSync(retiredPages, manifest.replace(RETIRED_LINE, '\n'));
    const refused = buildCopy();
    const kept = fs.existsSync(path.join(retiredCopy, RETIRED));
    // Now the page that adopts the old address names it, which is the decision the build accepts.
    fs.writeFileSync(retiredPages, fs.readFileSync(retiredPages, 'utf8')
      .replace(GUIDE_ENTRY, GUIDE_ENTRY.replace(' },', ", oldTargets: ['" + RETIRED + "'] },")));
    const retired = buildCopy();
    const redirects = fs.existsSync(path.join(retiredCopy, 'docs-redirects.conf'))
      ? fs.readFileSync(path.join(retiredCopy, 'docs-redirects.conf'), 'utf8') : '';
    const deleted = !fs.existsSync(path.join(retiredCopy, RETIRED));
    const redirect = redirects.includes('Redirect 301 /' + RETIRED + ' /docs.html');
    check('a page that leaves the manifest is deleted and redirects, and one without an old address stops the build',
      refused.status === 1 && kept && retired.status === 0 && deleted && redirect,
      [
        refused.status === 1 ? '' : 'the drop built with status ' + refused.status,
        kept ? '' : 'the drop deleted the page it should have refused',
        retired.status === 0 ? '' : 'the retirement built with status ' + retired.status,
        deleted ? '' : RETIRED + ' is still on disk',
        redirect ? '' : 'docs-redirects.conf holds: '
          + (redirects.split('\n').filter((line) => line.startsWith('Redirect ')).join(', ') || '(no Redirect line)')
      ].filter(Boolean).join('; '));
  }
} finally {
  fs.rmSync(retiredCopy, { recursive: true, force: true });
}
if (retireProblem) check('a page that leaves the manifest is deleted and redirects', false, retireProblem);

// The sitemap dates a page from the newest commit that touched its source, when the build gives it
// one; the writer keeps that date on its own URL and leaves the others without a lastmod.
const dated = hostFileContents([], TEST_ORIGIN, { lastmod: { 'docs.html': '2026-01-02' } })['sitemap.xml'];
const datedUrls = [...dated.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]*)<\/lastmod>)?<\/url>/g)];
check('a commit date becomes the sitemap lastmod of its page',
  datedUrls.length === DOC_PAGES.length - 1 && datedUrls.filter((m) => m[2]).length === 1
    && datedUrls.find((m) => m[2])[1] === TEST_ORIGIN + '/docs.html'
    && datedUrls.find((m) => m[2])[2] === '2026-01-02',
  dated.match(/<lastmod>[^<]*<\/lastmod>/g)?.join(', ') || 'no lastmod in the sitemap');

// A long description is cut between words, so a preview never ends with half a word.
const longText = Array.from({ length: 80 }, (_, i) => 'word' + i).join(' ') + '.';
const cutDescription = descriptionOf('<h1>Page</h1><p>' + longText + '</p>');
const cutPrefix = cutDescription.replace(/…$/, '');
check('a long description is cut between words at 160 characters',
  cutDescription.length <= 160 && cutDescription.endsWith('…') && longText.startsWith(cutPrefix + ' '),
  cutDescription.slice(-24));

// The build refuses a page with no description and two pages that share one.
const refused = descriptionProblems([
  { target: 'a.html', description: 'x'.repeat(30) },
  { target: 'b.html', description: 'x'.repeat(30) },
  { target: 'c.html', description: 'short' }
]);
check('a repeated or too-short description is refused', refused.length === 2, refused.join('; '));

/* ---------- a build stamp that cannot answer ---------- */

// The stamp answers a build without rendering. It must not answer one whose scripts changed, even
// when the file times say nothing changed: a copy or a cache can restore an old time. The edit here
// keeps the length of `scripts/md-to-html.mjs` and puts back its file time, so only its content can
// tell the two trees apart.
const digestCopy = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-digest-'));
let digestProblem = '';
try {
  fs.cpSync(ROOT, digestCopy, {
    recursive: true,
    preserveTimestamps: true,
    filter: (src) => !['node_modules', '.git', 'test'].includes(path.relative(ROOT, src).split(path.sep)[0])
  });
  // The stamp is written only when test/ is there. A copy has no suite, so make the folder.
  fs.mkdirSync(path.join(digestCopy, 'test'), { recursive: true });
  const buildHere = (...args) => spawnSync(process.execPath, ['build-docs.mjs', ...args],
    { cwd: digestCopy, encoding: 'utf8' });
  buildHere();
  const script = path.join(digestCopy, 'scripts', 'md-to-html.mjs');
  const before = fs.statSync(script);
  const lines = fs.readFileSync(script, 'utf8').split('\n');
  const comment = lines.findIndex((line) => /^\/\/ [a-z]/.test(line));
  if (comment < 0) throw new Error('no comment line to edit');
  lines[comment] = lines[comment].replace(/^(\/\/ )([a-z])/, (m, lead, c) => lead + c.toUpperCase());
  fs.writeFileSync(script, lines.join('\n'));
  fs.utimesSync(script, before.atime, before.mtime);
  const again = buildHere();
  check('a script that changes with no change of size or file time rebuilds the pages',
    !/inputs unchanged/.test(again.stdout),
    'build-docs answered "inputs unchanged" after scripts/md-to-html.mjs changed');

  // A copy has no git history, so no page has a commit date. The sitemap must still hold every
  // address, and the build must say why the dates are missing instead of shipping them silently.
  const withOrigin = buildHere('--origin', TEST_ORIGIN);
  const copySitemap = fs.existsSync(path.join(digestCopy, 'sitemap.xml'))
    ? fs.readFileSync(path.join(digestCopy, 'sitemap.xml'), 'utf8') : '';
  const copyUrls = [...copySitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const copyManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/manifest.json'), 'utf8'));
  const pluginCount = (copyManifest.modules || []).concat(copyManifest.plugins || []).length;
  // Each older changelog release gets its own page, so the sitemap holds those addresses too.
  const releasePages = splitReleases(fs.readFileSync(path.join(digestCopy, 'CHANGELOG.md'), 'utf8')).releases.length - 1;
  const expectedUrls = DOC_PAGES.length - 1 + pluginCount + releasePages;
  check('a tree with no git history still writes every sitemap address, and says why the dates are missing',
    /no git history here/.test(withOrigin.stdout)
      && copyUrls.length === expectedUrls
      && copyUrls.every((url) => url.startsWith(TEST_ORIGIN + '/'))
      && !/<lastmod>/.test(copySitemap),
    copyUrls.length + ' addresses for ' + expectedUrls + ' pages; '
      + (withOrigin.stdout.includes('no git history here') ? 'the note is there' : 'no note'));
} catch (err) {
  digestProblem = err.message;
} finally {
  fs.rmSync(digestCopy, { recursive: true, force: true });
}
if (digestProblem) check('a copy of the tree builds and its sitemap is complete', false, digestProblem);

console.log(ok + '/' + total + ' documentation drift checks pass');
process.exit(ok === total ? 0 : 1);
