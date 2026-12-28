// Transfer budgets, page payloads, asset caps and history growth: everything that can be checked
// without a browser, so this runs in `npm run check` before the browser suite. This is the fast,
// detailed check; the gate itself is `npm run sizes:check`, which enforces the same
// ceiling-minus-floor rule for every section (see test/sizes-check.mjs).
//
// The limits live in size-budget.json. A failure names the artifact, the measured size and the
// headroom, so the fix is obvious: shrink the build, or move the ceiling deliberately with
// `npm run sizes:raise` (which records why) and re-measure with `npm run sizes:write`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ENVIRONMENT, ENVIRONMENT_KEYS, artifactSizes, assetSizes, kb, pagePayload, pluginSizes, setPayload, ARTIFACTS, ROOT as SIZE_ROOT,
} from '../scripts/compressed-size.mjs';
import { budgetCeilings } from '../scripts/ratchet-rule.mjs';
import { collectRaises, raiseRows } from '../scripts/size-raises.mjs';
import { fileCaps } from '../scripts/file-caps.mjs';
import { checkStamp } from '../scripts/build-stamp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8'));
const sizes = artifactSizes();

// This file decides pass/fail for every pull request, and the tooling reads it defensively (??
// defaults), so a misspelt key would silently disable a gate. Unknown keys are an error instead.
const KNOWN_TOP = ['artifacts', 'pages', 'configs', 'sources', 'site', 'assets', 'plugins', 'pack', 'history',
  'ratchet', 'perf', 'requestOverheadBytes', 'duplicates', 'runtime', 'renderBlocking',
  'output', 'types', 'styles', 'icons', 'time', 'sw'];
const unknownTop = Object.keys(budget).filter((key) => !key.startsWith('$') && !KNOWN_TOP.includes(key));
check('every top-level budget key is one the tooling reads', unknownTop.length === 0, unknownTop.join(', '));

// A floor is the room the next change gets. Below the 0.1 KB the tooling reports, it cannot be seen;
// above a few KB it is not tightness any more, it is a ceiling that never binds. (Floors derived
// from measurement noise need environment-tagged samples, which this history does not yet keep.)
const floors = budgetCeilings(budget).map((entry) => entry.rule.floor).filter((floor) => typeof floor === 'number');
check('every ceiling has a floor', floors.length === budgetCeilings(budget).length,
  floors.length + ' of ' + budgetCeilings(budget).length);
check('no floor is below the 0.1 KB measurement resolution', Math.min(...floors) >= 0.1,
  'smallest ' + Math.min(...floors) + ' KB');
check('no floor hands back more than 4 KB', Math.max(...floors) <= 4, 'largest ' + Math.max(...floors) + ' KB');

const SECTION_KEYS = {
  artifacts: ['gzip', 'brotli', 'raw', 'brotli9', 'maxBrotliRatio'],
  pages: ['gzip', 'brotli', 'maxFiles', 'wireKB', 'htmlKB', 'maxBrotliRatio'],
  configs: ['files', 'gzip', 'brotli', 'maxFiles', 'wire'],
  sources: ['raw'],
  styles: ['maxKB', 'history'],
  icons: ['maxKB', 'history'],
};
const METRIC_KEYS = ['ceiling', 'floor', 'history', '$comment'];
const unknownRules = [];
for (const [section, allowed] of Object.entries(SECTION_KEYS)) {
  for (const [name, rule] of Object.entries(budget[section] || {})) {
    if (name.startsWith('$')) continue;
    for (const key of Object.keys(rule)) {
      if (!allowed.includes(key)) unknownRules.push(section + '/' + name + '/' + key);
      if (rule[key] && typeof rule[key] === 'object' && !Array.isArray(rule[key])) {
        for (const inner of Object.keys(rule[key])) {
          if (!METRIC_KEYS.includes(inner)) unknownRules.push(section + '/' + name + '/' + key + '/' + inner);
        }
      }
    }
  }
}
check('every budget rule is one the tooling reads', unknownRules.length === 0, unknownRules.join(', '));
// One limit, not two: a ceiling minus its floor is what a change may add. A `growth` block would be
// a second number that either duplicates that or contradicts it, so it is not allowed back.
check('there is no second growth limit beside the ceiling and its floor', budget.growth === undefined,
  JSON.stringify(budget.growth || null));
check('the ratchet slack is a usable number',
  Number.isFinite(budget.ratchet?.minSlackKB) && budget.ratchet.minSlackKB > 0,
  JSON.stringify(budget.ratchet || null));
check('one ratchet run lowers a reviewable number of ceilings',
  Number.isInteger(budget.ratchet?.maxPerRun) && budget.ratchet.maxPerRun >= 1 && budget.ratchet.maxPerRun <= 20,
  String(budget.ratchet?.maxPerRun));
check('the suite duration budget records its minutes and reason',
  Number.isInteger(budget.time?.suiteMinutes) && budget.time.suiteMinutes >= 20
    && typeof budget.time?.$comment === 'string' && budget.time.$comment.trim().length >= 20,
  JSON.stringify(budget.time || null));
const raises = collectRaises(budget);
const raiseKinds = new Set(raises.map((raise) => raise.kind));
const raiseRowsByKey = new Map(raiseRows(budget)
  .map((row) => [row[0].replace(/^`|`$/g, '') + '|' + row[1], row[2]]));
const hiddenRaises = raises.filter((raise) => !(raiseRowsByKey.get(raise.file + '|' + raise.kind) || '')
  .includes(raise.date + ' ' + raise.from + '→' + raise.to));
check('the documented raise view includes every metric and every raise',
  raises.length > 0 && hiddenRaises.length === 0
    && ['raw', 'gzip', 'brotli', 'brotli9', 'wire', 'htmlKB', 'maxKB'].every((kind) => raiseKinds.has(kind)),
  hiddenRaises.length ? hiddenRaises.slice(0, 3).map((raise) => raise.file + ' ' + raise.kind).join(', ')
    : 'kinds: ' + [...raiseKinds].sort().join(', '));

const stamp = checkStamp();
check('the distribution was built from the current sources', stamp.ok,
  stamp.ok ? 'build-stamp.json matches' : 'build-stamp.json is missing or stale; run `npm run build`');

const baselineFile = path.join(ROOT, 'size-baseline.json');
const baseline = fs.existsSync(baselineFile) ? JSON.parse(fs.readFileSync(baselineFile, 'utf8')) : null;
const envChanged = baseline?.environment
  ? ENVIRONMENT_KEYS.filter((k) => baseline.environment[k] !== ENVIRONMENT[k]) : [];
check('the baseline was measured in this environment', envChanged.length === 0,
  envChanged.length ? envChanged.map((k) => k + ' ' + baseline.environment[k] + ' → ' + ENVIRONMENT[k]).join(', ')
    + '; run `npm run sizes:write` to re-measure' : 'Node ' + ENVIRONMENT.node + ', zlib ' + ENVIRONMENT.zlib);

check('every published artifact has a budget', ARTIFACTS.every((f) => budget.artifacts[f]),
  ARTIFACTS.filter((f) => !budget.artifacts[f]).join(', ') || 'all ' + ARTIFACTS.length);

for (const [file, rule] of Object.entries(budget.artifacts)) {
  for (const kind of Object.keys(rule).filter((k) => rule[k] && rule[k].ceiling !== undefined)) {
    const measured = sizes[file] ? sizes[file][kind] / 1024 : Infinity;
    const free = rule[kind].ceiling - rule[kind].floor - measured;
    check(file + ' ' + kind + ' stays ' + rule[kind].floor + ' KB under its ' + rule[kind].ceiling + ' KB ceiling',
      free >= 0,
      measured.toFixed(1) + ' KB used, ' + free.toFixed(1) + ' KB free'
      + (free < 0 ? ' — shrink it, or raise the ceiling deliberately with `npm run sizes:raise`' : ''));
  }
  if (rule.maxBrotliRatio) {
    const ratio = sizes[file].brotli / sizes[file].raw;
    check(file + ' stays compressible (brotli/raw under ' + rule.maxBrotliRatio + ')', ratio <= rule.maxBrotliRatio,
      (ratio * 100).toFixed(1) + '%' + (ratio <= rule.maxBrotliRatio
        ? '' : ' — an incompressible blob (base64 image, embedded asset) is the usual cause'));
  }
}

const overhead = budget.requestOverheadBytes || 0;
for (const [name, rule] of Object.entries(budget.configs || {})) {
  const payload = setPayload(rule.files);
  for (const kind of ['gzip', 'brotli']) {
    const free = rule[kind].ceiling - rule[kind].floor - payload[kind] / 1024;
    check('reference configuration ' + name + ' ' + kind + ' stays under its ceiling', free >= 0,
      payload.files + ' files, ' + (payload[kind] / 1024).toFixed(1) + ' KB used, ' + free.toFixed(1) + ' KB free');
  }
  if (rule.maxFiles) {
    check('reference configuration ' + name + ' stays under ' + rule.maxFiles + ' requests', payload.files <= rule.maxFiles,
      payload.files + ' files — a request costs latency even when its bytes are small');
  }
  if (rule.wire) {
    const wire = (payload.gzip + payload.files * overhead) / 1024;
    const free = rule.wire.ceiling - (rule.wire.floor || 0) - wire;
    check('reference configuration ' + name + ' stays under ' + rule.wire.ceiling + ' KB on the wire', free >= 0,
      wire.toFixed(1) + ' KB including ' + overhead + ' B framing per file, ' + free.toFixed(1) + ' KB free');
  }
}

for (const [page, rule] of Object.entries(budget.pages || {})) {
  const payload = pagePayload(page);
  for (const kind of ['gzip', 'brotli']) {
    const measured = payload[kind] / 1024;
    const free = rule[kind].ceiling - rule[kind].floor - measured;
    check(page + ' ' + kind + ' payload stays under its ceiling', free >= 0,
      payload.files + ' files, ' + measured.toFixed(1) + ' KB used, ' + free.toFixed(1) + ' KB free');
  }
}

// Documentation sources are budgeted like anything else: measured here, because they are the only
// ceiling whose measured value is a plain file size rather than a build artifact.
for (const [file, rule] of Object.entries(budget.sources || {})) {
  const measured = fs.statSync(path.join(SIZE_ROOT, file)).size / 1024;
  const free = rule.raw.ceiling - rule.raw.floor - measured;
  check(file + ' stays ' + rule.raw.floor + ' KB under its ' + rule.raw.ceiling + ' KB ceiling', free >= 0,
    measured.toFixed(2) + ' KB used, ' + free.toFixed(2) + ' KB free');
}

// The generated documentation pages are measured after a rebuild, so this cannot pass on yesterday's HTML.
for (const [page, rule] of Object.entries(budget.site?.pages || {})) {
  if (!rule.htmlKB || typeof rule.htmlKB !== 'object') continue;
  const measured = fs.statSync(path.join(SIZE_ROOT, page)).size / 1024;
  const free = rule.htmlKB.ceiling - rule.htmlKB.floor - measured;
  check(page + ' stays ' + rule.htmlKB.floor + ' KB under its ' + rule.htmlKB.ceiling + ' KB ceiling', free >= 0,
    measured.toFixed(2) + ' KB used, ' + free.toFixed(2) + ' KB free');
}

const assets = assetSizes();
for (const [dir, cap] of Object.entries(budget.assets || {})) {
  const size = assets[dir] ? assets[dir].raw / 1024 : Infinity;
  check(dir + '/ stays under ' + cap.maxKB + ' KB', size <= cap.maxKB,
    size.toFixed(1) + ' KB across ' + (assets[dir]?.files ?? 0) + ' files');
  if (cap.maxFileKB) {
    const root = path.join(SIZE_ROOT, dir);
    const oversized = [];
    const walk = (current) => {
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (fs.statSync(full).size / 1024 > cap.maxFileKB) oversized.push(path.relative(SIZE_ROOT, full));
      }
    };
    if (fs.existsSync(root)) walk(root);
    check('no file in ' + dir + '/ exceeds ' + cap.maxFileKB + ' KB', oversized.length === 0, oversized.slice(0, 5).join(', '));
  }
}

// Files capped with one number: the declarations and the example pages' shared stylesheets. The
// same helper backs the `npm run sizes:check` gate, so both report the same limits.
const caps = fileCaps(budget, ROOT);
for (const cap of caps) {
  check(cap.label + ' stays under its ' + cap.maxKB + ' KB cap', cap.measuredKB <= cap.maxKB,
    Number.isFinite(cap.measuredKB)
      ? cap.measuredKB.toFixed(1) + ' KB used, ' + (cap.maxKB - cap.measuredKB).toFixed(1) + ' KB free'
      : 'missing');
}
check('every capped file exists', caps.every((cap) => Number.isFinite(cap.measuredKB)),
  caps.filter((cap) => !Number.isFinite(cap.measuredKB)).map((cap) => cap.file).join(', ') || caps.length + ' files');
// The caps are the only limit on files too small for a ceiling and a floor. The loop above iterates
// whatever the budget declares, so deleting a section would quietly remove its cap and still pass:
// name the transports the distribution relies on, and prove every declared cap is measured.
const REQUIRED_CAPS = ['index.d.ts', 'examples/options.css', 'examples/shell.css', 'icons/sprite.svg', 'icons/inline.js'];
const capNames = new Set(caps.map((cap) => cap.file));
check('the declaration, stylesheet and icon transports are still capped',
  REQUIRED_CAPS.every((file) => capNames.has(file)),
  REQUIRED_CAPS.filter((file) => !capNames.has(file)).join(', ') || REQUIRED_CAPS.length + ' files');
const declaredCaps = ['styles', 'icons']
  .flatMap((section) => Object.keys(budget[section] || {}).filter((key) => !key.startsWith('$')));
check('every declared style and icon cap is measured',
  declaredCaps.every((file) => capNames.has(file)),
  declaredCaps.filter((file) => !capNames.has(file)).join(', ') || declaredCaps.length + ' files');

const plugins = pluginSizes();
const largest = [...plugins].sort((a, b) => b.minified - a.minified)[0];
const bestBrotli = [...plugins].sort((a, b) => b.brotli - a.brotli)[0];
const pluginTotal = plugins.reduce((n, p) => n + p.minified, 0) / 1024;
const pluginBrotli = plugins.reduce((n, p) => n + p.brotli, 0) / 1024;
check('no plugin exceeds ' + budget.plugins.maxEachKB + ' KB minified', largest.minified / 1024 <= budget.plugins.maxEachKB,
  'largest is ' + largest.file + ' at ' + kb(largest.minified) + ' KB');
check('no plugin exceeds ' + budget.plugins.maxEachBrotliKB + ' KB brotli', bestBrotli.brotli / 1024 <= budget.plugins.maxEachBrotliKB,
  'largest is ' + bestBrotli.file + ' at ' + kb(bestBrotli.brotli) + ' KB');
check('the plugin set stays under ' + budget.plugins.totalMinifiedKB + ' KB minified', pluginTotal <= budget.plugins.totalMinifiedKB,
  pluginTotal.toFixed(1) + ' KB across ' + plugins.length + ' plugins');
check('the plugin set stays under ' + budget.plugins.totalBrotliKB + ' KB brotli', pluginBrotli <= budget.plugins.totalBrotliKB,
  pluginBrotli.toFixed(1) + ' KB across ' + plugins.length + ' plugins');

// Growth guard: one change may not swallow the budget a chunk at a time. The history only gains a
// row when the shipped numbers change, so this compares the last two real measurements.
const historyFile = path.join(ROOT, 'size-history.jsonl');
const history = fs.existsSync(historyFile)
  ? fs.readFileSync(historyFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
  : [];
if (history.length >= 2) {
  const prev = history[history.length - 2], last = history[history.length - 1];
  const comparable = (!prev.environment || !last.environment)
    || ENVIRONMENT_KEYS.every((k) => !prev.environment[k] || !last.environment[k]
      || prev.environment[k] === last.environment[k]);
  const growths = [['core', last.core.brotli - prev.core.brotli]];
  if (last.pages?.['playground.html'] && prev.pages?.['playground.html']) {
    growths.push(['playground', last.pages['playground.html'].brotli - prev.pages['playground.html'].brotli]);
  }
  if (last.plugins && prev.plugins) growths.push(['plugins', last.plugins.brotli - prev.plugins.brotli]);
  for (const [name, growth] of growths) {
    check('the last size change grew ' + name + ' by at most ' + budget.history.maxGrowthBrotliBytes + ' B',
      !comparable || growth <= budget.history.maxGrowthBrotliBytes,
      comparable ? (growth >= 0 ? '+' : '') + growth + ' B' + (growth > budget.history.maxGrowthBrotliBytes
        ? ' — split the change or raise history.maxGrowthBrotliBytes deliberately' : '')
        : 'measurement environments differ; not comparable');
  }
} else {
  check('the history has a previous measurement to compare', true, 'one entry so far');
}

console.log(ok + '/' + total + ' size and payload checks pass');
process.exit(ok === total ? 0 : 1);
