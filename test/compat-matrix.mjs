// The compatibility page's capability matrix.
//
// `test/docs-site.mjs` proves the page renders; this check proves it still says something. The
// "Feature support" table is the page's claim about what each engine has actually run, so it has to
// keep every capability the repository relies on, use only the four agreed verdicts, and keep the
// engine rows that name how the suite is run. It reads Markdown only: no browser, no network.
//
//   node test/compat-matrix.mjs
//
// A capability named in README.md or package.json requirements must have a row, so removing a row
// while the guide still promises the feature fails here rather than quietly shrinking the matrix.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let ok = 0;
let total = 0;
const problems = [];
function check(name, pass, detail) {
  total++;
  if (pass) ok++;
  else problems.push({ name, detail: detail || '' });
  console.log((pass ? 'PASS ' : 'FAIL ') + name
    + (pass || !detail ? '' : '\n      ' + String(detail).replace(/\n/g, '\n      ')));
}

const DOC = read('docs/COMPATIBILITY.md');
const README = read('README.md');
const PKG = JSON.parse(read('package.json'));

/* ---------- reading the page ---------- */

/** The Markdown under `## <heading>`, up to the next level-two heading. */
function section(heading) {
  const start = new RegExp('^## ' + heading + '\\s*$', 'm').exec(DOC);
  if (!start) return null;
  const rest = DOC.slice(start.index + start[0].length);
  const end = /^## /m.exec(rest);
  return end ? rest.slice(0, end.index) : rest;
}

/** Table rows in a section: cells split on the pipes Markdown uses, header excluded. */
function tableRows(text) {
  const lines = (text || '').split('\n').filter((line) => line.trim().startsWith('|'));
  if (lines.length < 2) return { header: [], rows: [] };
  const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|')
    .map((cell) => cell.trim());
  return { header: cells(lines[0]), rows: lines.slice(2).map(cells) };
}

/* ---------- the feature table ---------- */

const featureSection = section('Feature support');
check('the page has a "## Feature support" section', featureSection !== null,
  'no "## Feature support" heading in docs/COMPATIBILITY.md');

const feature = tableRows(featureSection);
const engineNames = ['chromium', 'firefox', 'webkit'];
const header = feature.header.map((cell) => cell.toLowerCase());
const engineIndex = Object.fromEntries(engineNames.map((name) => [name, header.indexOf(name)]));
check('the feature table names Chromium, Firefox and WebKit columns',
  header.includes('capability') && engineNames.every((name) => engineIndex[name] >= 0)
    && header.includes('notes'),
  'header: ' + (feature.header.join(' | ') || '(no table)'));

check('the feature table has at least 10 capability rows', feature.rows.length >= 10,
  feature.rows.length + ' row(s)');

const VERDICTS = new Set(['supported', 'partial', 'untested', 'not used']);
const badCells = [];
const emptyCells = [];
for (const row of feature.rows) {
  const label = row[0] || '(unnamed row)';
  if (row.some((cell) => cell === '')) emptyCells.push(label);
  for (const engine of engineNames) {
    const i = engineIndex[engine];
    const verdict = i >= 0 ? String(row[i] || '').trim().toLowerCase() : '';
    if (!VERDICTS.has(verdict)) badCells.push(label + ' / ' + engine + ' = "' + (row[i] || '') + '"');
  }
  const notesIndex = header.indexOf('notes');
  if (notesIndex < 0 || !String(row[notesIndex] || '').trim()) emptyCells.push(label + ' (no notes)');
}
check('every row fills every column', emptyCells.length === 0, emptyCells.slice(0, 8).join(', '));
check('every engine cell is supported, partial, untested or not used',
  badCells.length === 0, badCells.slice(0, 8).join('\n'));

/* ---------- capabilities the rest of the repository promises ---------- */

// A requirement is present when its keyword appears in the guide or the package metadata; the
// matrix then has to have a row that names it. The keyword and row patterns are deliberately
// different: the guide says "web component", the table says "Custom elements / Web Components".
const REQUIREMENTS = [
  { name: 'Selection and Range editing', keyword: /\bselection\b/i, row: /\bselection\b|\brange\b/i },
  { name: 'contenteditable and input events', keyword: /contenteditable/i, row: /contenteditable/i },
  { name: 'Clipboard API', keyword: /clipboard/i, row: /clipboard/i },
  { name: 'IndexedDB drafts', keyword: /indexeddb/i, row: /indexeddb/i },
  { name: 'Service Worker offline', keyword: /service worker/i, row: /service worker/i },
  { name: 'ResizeObserver', keyword: /resizeobserver/i, row: /resizeobserver/i },
  { name: 'Custom elements / Web Components', keyword: /web components?|custom elements?/i, row: /custom elements?|web components?/i },
  { name: 'Trusted Types', keyword: /trusted types/i, row: /trusted types/i },
  { name: '<dialog> and modal focus management', keyword: /<dialog>/i, row: /<dialog>/i },
  { name: 'FileReader image drops', keyword: /filereader/i, row: /filereader/i },
  { name: 'fetch for language, icon and plugin files', keyword: /\bfetch\b/i, row: /\bfetch\b/i },
  { name: 'crypto.subtle plugin integrity', keyword: /crypto\.subtle/i, row: /crypto\.subtle/i },
  { name: 'CSS custom properties', keyword: /custom propert/i, row: /css custom propert/i }
];
const promised = README + '\n' + JSON.stringify(PKG);
const labels = feature.rows.map((row) => row[0] || '');
const missingRequirements = REQUIREMENTS
  .filter((requirement) => requirement.keyword.test(promised))
  .filter((requirement) => !labels.some((label) => requirement.row.test(label)))
  .map((requirement) => requirement.name);
check('every capability the guide or package requirements name has a row',
  missingRequirements.length === 0, missingRequirements.join(', '));

/* ---------- the engine table ---------- */

const browserSection = section('Browsers');
const browsers = tableRows(browserSection);
const engineRows = browsers.rows.map((row) => String(row[0] || '').toLowerCase());
const runEngines = [
  { label: 'Chromium', pattern: /^chromium$/ },
  { label: 'Firefox', pattern: /^firefox$/ },
  { label: 'WebKit', pattern: /^webkit$/ },
  { label: 'Edge', pattern: /^edge$/ },
  { label: 'Mobile browsers', pattern: /^mobile browsers$/ }
];
const missingEngines = runEngines.filter((engine) => !engineRows.some((row) => engine.pattern.test(row)));
check('the browsers table keeps Chromium, Firefox, WebKit, Edge and Mobile rows',
  browserSection !== null && browsers.rows.length >= 5 && missingEngines.length === 0,
  missingEngines.map((engine) => engine.label).join(', ')
    || (browsers.rows.length + ' browser row(s)'));

// package.json `engines` is the runtime requirement next to the browser ones; each key needs a row
// in the Build and runtime table, so a new minimum version cannot be declared only in the package.
const runtime = tableRows(section('Build and runtime'));
const runtimeRows = runtime.rows.map((row) => String(row[0] || '').toLowerCase());
const missingRuntime = Object.keys(PKG.engines || {}).filter((key) => {
  const name = key === 'node' ? /node(\.js)?/ : new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return !runtimeRows.some((row) => name.test(row));
});
check('every package.json engine has a Build and runtime row', missingRuntime.length === 0,
  missingRuntime.join(', '));

/* ---------- result ---------- */

console.log(ok + '/' + total + ' compatibility matrix checks pass ('
  + feature.rows.length + ' capabilities, ' + browsers.rows.length + ' engine rows)');
if (problems.length) {
  console.error('\n' + problems.length + ' check(s) failed:');
  for (const problem of problems) console.error('  - ' + problem.name);
  process.exit(1);
}
