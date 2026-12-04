#!/usr/bin/env node
/**
 * The size report where a change is reviewed: Markdown for a pull-request comment or a CI job
 * summary. It measures the build on disk, compares it with a baseline from the base branch, and
 * lists every ceiling that is over.
 *
 *   node scripts/size-summary.mjs                         compare with size-baseline.json
 *   node scripts/size-summary.mjs --base /tmp/base.json   compare with another baseline
 *   node scripts/size-summary.mjs --json                  machine-readable output for a check
 *   node scripts/size-summary.mjs --fail-on-change        exit 1 when a source byte count moved
 *   node scripts/size-summary.mjs --budget-base <file>    diff the ceilings against a base budget
 *   node scripts/size-summary.mjs --modules               also name the core files that moved
 *   node scripts/size-summary.mjs --snapshot <file>       report a recorded measurement instead
 *
 * It never fails on a budget: the comment must be posted even when it reports a problem. Wire bytes
 * add one request's worth of framing per file, because a browser pays for connections as well as
 * payload. `--fail-on-change` is for the scheduled run on the newest Node: the numbers are compared
 * with the committed baseline and never written back, so only a real byte change fails. Raw and
 * minified bytes are compared before compressed ones: identical sources with different compressed
 * bytes is a compressor change, which is reported separately instead of as a size regression.
 *
 * A compressed-only move is classified by environment, because the two cases need different
 * actions: a different Node or zlib explains the bytes (exit 0, re-baseline when ready), while the
 * same compressor producing different bytes cannot happen without a corrupted baseline (exit 2).
 * There is no second growth limit here: a ceiling and its floor are the one limit a surface has
 * (`sizes:check` enforces it), so this report shows what changed and never invents a stricter rule.
 *
 * The comparison covers gzip and brotli for every artifact, page and reference configuration, and
 * both metrics for every plugin, rather than one aggregate brotli total. A surface that the budget
 * has but the committed baseline does not is an error, not a blank delta: a baseline that no longer
 * describes the build cannot say "no change". A base-branch baseline may legitimately be older than
 * the change under review, so new surfaces are listed instead of failing the comment there.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT, ENVIRONMENT, ARTIFACTS, artifactSizes, kb, pageFiles, pagePayload, pluginSizes, setPayload,
} from './compressed-size.mjs';
import { BASELINE_SCHEMA, BaselineError, baselineCoverage, readBaseline } from './size-baseline.mjs';
import { leaveOneOut } from './core-cost.mjs';
import { annotateError, annotateNotice } from './gh-annotate.mjs';

const args = process.argv.slice(2);
const json = args.includes('--json');
const failOnChange = args.includes('--fail-on-change');
// Leave-one-out attribution costs a few seconds, so only the pull-request report asks for it.
const withModules = args.includes('--modules');
const budgetAt = args.indexOf('--budget-base');
const baseBudgetFile = budgetAt >= 0 ? args[budgetAt + 1] : null;
const baseAt = args.indexOf('--base');
const foreign = baseAt >= 0;
const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8'));
const overhead = budget.requestOverheadBytes || 0;

const fail = (message) => {
  console.error('size-summary: ' + message);
  process.exit(2);
};

let baseBudget = null;
if (baseBudgetFile && fs.existsSync(baseBudgetFile)) {
  try {
    baseBudget = JSON.parse(fs.readFileSync(baseBudgetFile, 'utf8'));
  } catch (error) {
    fail(baseBudgetFile + ': cannot read the budget to compare with (' + error.message + ')');
  }
}

const baseFile = foreign ? args[baseAt + 1] : path.join(ROOT, 'size-baseline.json');
let base = null;
if (baseFile && fs.existsSync(baseFile)) {
  try {
    base = readBaseline(baseFile, { allowLegacy: foreign });
  } catch (error) {
    if (!(error instanceof BaselineError)) throw error;
    fail(error.message);
  }
  if (foreign && base.schemaVersion === undefined) {
    console.error('size-summary: ' + baseFile + ' predates schemaVersion ' + BASELINE_SCHEMA + '; compared as written');
  }
}
if (failOnChange && !base) fail('no baseline to compare with: ' + baseFile + ' is missing');

// `--snapshot` reads a measurement instead of taking one, so a caller that reports the same build
// several times (the test suite, a repeat run on one tree) pays for one measurement, not one per
// question. Everything below is the same either way.
const snapshotAt = args.indexOf('--snapshot');
const snapshotFile = snapshotAt >= 0 ? args[snapshotAt + 1] : null;
if (snapshotAt >= 0 && (!snapshotFile || snapshotFile.startsWith('--'))) fail('--snapshot needs a file');
let provided = null;
if (snapshotFile) {
  try {
    provided = JSON.parse(fs.readFileSync(snapshotFile, 'utf8'));
  } catch (error) {
    fail(snapshotFile + ': cannot read the measurement snapshot (' + error.message + ')');
  }
  // All or nothing: measuring only the missing sections would silently pay for what the option
  // exists to save, and a snapshot that does not describe this tree would be reported as this build.
  const absent = [];
  if (!provided || typeof provided !== 'object') fail(snapshotFile + ': not a measurement snapshot');
  for (const file of ARTIFACTS) if (!provided.sizes?.[file]) absent.push(file);
  for (const file of Object.keys(budget.pages || {})) if (!provided.pages?.[file]) absent.push(file);
  for (const name of Object.keys(budget.configs || {})) if (!provided.configs?.[name]) absent.push('config: ' + name);
  if (!Array.isArray(provided.plugins)) absent.push('plugins');
  if (absent.length) {
    fail(snapshotFile + ': the snapshot does not describe this tree (' + absent.join(', ')
      + '); measure it once with every budget surface');
  }
}

const sizes = provided ? provided.sizes : artifactSizes();
const plugins = provided ? provided.plugins : pluginSizes();
const pages = {};
for (const file of Object.keys(budget.pages || {})) pages[file] = provided ? provided.pages[file] : pagePayload(file);
const configs = {};
for (const [name, rule] of Object.entries(budget.configs || {})) {
  configs[name] = provided ? provided.configs[name] : setPayload(rule.files);
}

// The baseline must describe the same surfaces the budget and the build have.
const { missing, gone } = base ? baselineCoverage(base, {
  artifacts: ARTIFACTS,
  configs: Object.keys(configs),
  pages: Object.keys(pages),
  plugins: plugins.map((plugin) => plugin.file),
}) : { missing: [], gone: [] };
if (base && !foreign && (missing.length || gone.length)) {
  fail('size-baseline.json does not describe this build (' + [...missing, ...gone].join(', ')
    + '); run `npm run sizes:write` after reviewing the change');
}
const newSurfaces = foreign ? missing : [];
const removedSurfaces = foreign ? gone : [];

const wire = (payload) => payload.brotli + payload.files * overhead;
const change = (now, before) => (before === undefined ? null : now - before);
const fmt = (bytes) => {
  if (bytes === null) return '—';
  const sign = bytes > 0 ? '+' : '';
  return Math.abs(bytes) >= 1024 ? sign + (bytes / 1024).toFixed(1) + ' KB' : sign + bytes + ' B';
};

const rows = ARTIFACTS.map((file) => {
  const now = sizes[file];
  const before = base?.artifacts?.[file];
  return {
    surface: file.replace('dist/', ''), files: 1, gzip: now.gzip, brotli: now.brotli,
    wire: now.brotli + overhead,
    change: before ? now.brotli - before.brotli : null,
  };
});
for (const [name, payload] of Object.entries(configs)) {
  const before = base?.configs?.[name];
  rows.push({
    surface: 'config: ' + name, files: payload.files, gzip: payload.gzip, brotli: payload.brotli,
    wire: wire(payload), change: before ? payload.brotli - before.brotli : null,
  });
}
for (const [file, payload] of Object.entries(pages)) {
  const before = base?.pages?.[file];
  rows.push({
    surface: file, files: payload.files, gzip: payload.gzip, brotli: payload.brotli,
    wire: wire(payload), change: before ? payload.brotli - before.brotli : null,
  });
}
const pluginTotal = plugins.reduce((n, p) => n + p.brotli, 0);
// The baseline stores plugins per file, so its total is summed rather than read from one field.
const basePluginBrotli = base?.plugins
  ? Object.values(base.plugins).reduce((n, p) => n + (p.brotli || 0), 0)
  : null;
rows.push({
  surface: 'all ' + plugins.length + ' plugins', files: plugins.length,
  gzip: plugins.reduce((n, p) => n + p.gzip, 0), brotli: pluginTotal,
  wire: pluginTotal + plugins.length * overhead,
  change: basePluginBrotli === null ? null : pluginTotal - basePluginBrotli,
});

// Every byte count this build and the baseline both have, in both metrics.
const moves = [];
const move = (surface, kind, now, before) => {
  if (typeof before !== 'number' || typeof now !== 'number') return;
  const delta = now - before;
  if (delta) moves.push({ surface, kind, change: delta });
};
for (const file of ARTIFACTS) {
  const before = base?.artifacts?.[file];
  if (!before) continue;
  for (const kind of ['gzip', 'brotli']) move(file, kind, sizes[file][kind], before[kind]);
}
for (const [name, payload] of Object.entries(configs)) {
  const before = base?.configs?.[name];
  if (!before) continue;
  for (const kind of ['gzip', 'brotli']) move('config: ' + name, kind, payload[kind], before[kind]);
}
for (const [file, payload] of Object.entries(pages)) {
  const before = base?.pages?.[file];
  if (!before) continue;
  for (const kind of ['gzip', 'brotli']) move(file, kind, payload[kind], before[kind]);
}
for (const plugin of plugins) {
  const before = base?.plugins?.[plugin.file];
  if (!before) continue;
  for (const kind of ['gzip', 'brotli']) move('plugins/' + plugin.file, kind, plugin[kind], before[kind]);
}
moves.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));

// Raw and minified bytes are compressor-independent. Compare them first so a zlib or Node change
// is named as such instead of arriving as a size regression on identical sources.
const rawMoves = [];
const rawKnown = new Set();
const rawMove = (surface, kind, now, before) => {
  if (typeof before !== 'number' || typeof now !== 'number') return;
  rawKnown.add(surface);
  const delta = now - before;
  if (delta) rawMoves.push({ surface, kind, change: delta });
};
for (const file of ARTIFACTS) {
  const before = base?.artifacts?.[file];
  if (before) rawMove(file, 'raw', sizes[file].raw, before.raw);
}
for (const [name, payload] of Object.entries(configs)) {
  const before = base?.configs?.[name];
  if (before) rawMove('config: ' + name, 'raw', payload.raw, before.raw);
}
for (const [file, payload] of Object.entries(pages)) {
  const before = base?.pages?.[file];
  if (before) rawMove(file, 'raw', payload.raw, before.raw);
}
for (const plugin of plugins) {
  const before = base?.plugins?.[plugin.file];
  if (before) rawMove('plugins/' + plugin.file, 'minified', plugin.minified, before.minified);
}
rawMoves.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));

const rawSurfaces = new Set(rawMoves.map((move) => move.surface));
const sourceMoves = [...rawMoves];
const compressorMoves = [];
for (const move of moves) {
  // A compressed move on a surface whose sources moved belongs to that source change.
  if (rawSurfaces.has(move.surface)) continue;
  // An older baseline without raw bytes leaves the compressed count as the only evidence.
  if (rawKnown.has(move.surface)) compressorMoves.push(move);
  else sourceMoves.push(move);
}
sourceMoves.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
compressorMoves.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));

// Every ceiling the budget has, with what this build measures against it, so a review can see both
// a moved ceiling and the tightest remaining room.
const ceilingRows = (source) => {
  const out = [];
  const lastReason = (spec) => spec.history?.length ? spec.history[spec.history.length - 1].reason : '';
  for (const [file, rule] of Object.entries(source.artifacts || {})) {
    for (const [kind, spec] of Object.entries(rule)) {
      if (!spec || spec.ceiling === undefined) continue;
      out.push({ key: 'artifact:' + file + '|' + kind, surface: file, kind, ceiling: spec.ceiling,
        floor: spec.floor ?? 0, reason: lastReason(spec), measured: sizes[file]?.[kind] });
    }
  }
  for (const section of ['pages', 'configs']) {
    for (const [file, rule] of Object.entries(source[section] || {})) {
      for (const kind of ['gzip', 'brotli']) {
        const spec = rule[kind];
        if (!spec || spec.ceiling === undefined) continue;
        out.push({ key: section + ':' + file + '|' + kind,
          surface: (section === 'configs' ? 'config: ' : '') + file, kind,
          ceiling: spec.ceiling, floor: spec.floor ?? 0, reason: lastReason(spec),
          measured: (section === 'pages' ? pages : configs)[file]?.[kind] });
      }
    }
  }
  return out;
};
const nowCeilings = ceilingRows(budget);
const budgetChanges = [];
if (baseBudget) {
  const baseCeilings = new Map(ceilingRows(baseBudget).map((row) => [row.key, row]));
  const seen = new Set();
  for (const row of nowCeilings) {
    seen.add(row.key);
    const before = baseCeilings.get(row.key);
    if (!before) {
      budgetChanges.push({ surface: row.surface, kind: row.kind, from: null, to: row.ceiling, direction: 'added', reason: row.reason });
    } else if (before.ceiling !== row.ceiling) {
      budgetChanges.push({ surface: row.surface, kind: row.kind, from: before.ceiling, to: row.ceiling,
        direction: row.ceiling > before.ceiling ? 'raised' : 'lowered', reason: row.reason });
    }
  }
  for (const row of baseCeilings.values()) {
    if (!seen.has(row.key)) {
      budgetChanges.push({ surface: row.surface, kind: row.kind, from: row.ceiling, to: null, direction: 'removed', reason: '' });
    }
  }
}
const tightest = nowCeilings
  .filter((row) => typeof row.measured === 'number')
  .map((row) => ({ surface: row.surface, kind: row.kind, freeKB: Number((row.ceiling - row.floor - row.measured / 1024).toFixed(1)) }))
  .sort((a, b) => a.freeKB - b.freeKB)
  .slice(0, 3);

// Every ceiling that is over, across artifacts, pages and configurations.
const over = [];
const inspect = (name, kind, rule, measured) => {
  if (!rule || rule.ceiling === undefined) return;
  const free = rule.ceiling - rule.floor - measured / 1024;
  if (free < 0) over.push({ name, kind, overKB: -free });
};
for (const [file, rule] of Object.entries(budget.artifacts)) {
  for (const kind of Object.keys(rule)) if (rule[kind]?.ceiling !== undefined) inspect(file, kind, rule[kind], sizes[file][kind]);
}
for (const [file, rule] of Object.entries(budget.pages || {})) {
  for (const kind of ['gzip', 'brotli']) if (rule[kind]?.ceiling !== undefined) inspect(file, kind, rule[kind], pages[file][kind]);
}
for (const [name, rule] of Object.entries(budget.configs || {})) {
  for (const kind of ['gzip', 'brotli']) if (rule[kind]?.ceiling !== undefined) inspect(name, kind, rule[kind], configs[name][kind]);
}

// The measuring environment is part of the comparison: identical sources compressed by a different
// Node or zlib produce different bytes, which is a re-baseline event rather than a regression.
const environmentKeys = ['node', 'zlib', 'platform', 'minifier'];
const environmentChanges = base?.environment
  ? environmentKeys.filter((key) => base.environment[key] !== undefined
    && base.environment[key] !== ENVIRONMENT[key])
    .map((key) => key + ' ' + base.environment[key] + ' → ' + ENVIRONMENT[key])
  : [];
const sameEnvironment = Boolean(base?.environment) && environmentChanges.length === 0;
const driftKind = !compressorMoves.length ? null
  : sameEnvironment ? 'compressor drift (same environment)' : 'environment changed';

// Which core file the bytes went to: the baseline stores a leave-one-out cost per module, so the
// comment can name the file that grew instead of only the bundle.
const moduleMoves = base?.modules && withModules
  ? Object.entries(provided?.modules ?? leaveOneOut().modules)
    .map(([name, bytes]) => ({ name, change: bytes - (base.modules?.[name] ?? bytes) }))
    .filter((m) => m.change)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, 5)
  : [];

// What inside a page or reference configuration moved: the table says the surface got bigger, and
// the files it loads say which one did it. Only files with their own baseline entry can be named,
// which is exactly the set that also has its own budget.
const attribution = [];
if (base) {
  const pluginOf = (file) => (file.startsWith('plugins/') ? plugins.find((p) => p.file === file.slice(8)) : null);
  const surfaces = [
    ...Object.keys(configs).map((name) => ({ label: 'config: ' + name, files: budget.configs[name].files, payload: configs[name], before: base.configs?.[name] })),
    ...Object.keys(pages).map((name) => ({ label: name, files: pageFiles(name), payload: pages[name], before: base.pages?.[name] })),
  ];
  for (const surface of surfaces) {
    if (!surface.before || Math.abs(surface.payload.brotli - surface.before.brotli) < 512) continue;
    const parts = [];
    for (const file of surface.files) {
      const before = base.artifacts?.[file]?.brotli ?? (file.startsWith('plugins/') ? base.plugins?.[file.slice(8)]?.brotli : undefined);
      const now = sizes[file]?.brotli ?? pluginOf(file)?.brotli;
      if (typeof before !== 'number' || typeof now !== 'number' || before === now) continue;
      parts.push({ file, change: now - before });
    }
    parts.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
    if (parts.length) attribution.push({ surface: surface.label, parts: parts.slice(0, 3) });
  }
}

// Exit 1 is a source change, exit 2 is the same compressor producing different bytes, which needs a
// re-measurement rather than a code change. A ceiling is enforced by `sizes:check`, not here.
const status = () => {
  if (sourceMoves.length) return 1;
  if (failOnChange && driftKind === 'compressor drift (same environment)') return 2;
  return 0;
};

const isFile = (name) => /\.(?:js|css|html|json)$/.test(name);
for (const row of over) {
  annotateError(row.name + ' ' + row.kind + ' is ' + row.overKB.toFixed(1) + ' KB over its ceiling',
    { file: isFile(row.name) ? row.name : undefined, title: 'Size budget' });
}
if (base && !over.length) {
  annotateNotice('Every size ceiling is met; tightest is ' + tightest.map((t) => t.surface + ' ' + t.kind
    + ' ' + (t.freeKB < 0 ? 'over by ' + Math.abs(t.freeKB) : t.freeKB + ' KB free')).join(', ') + '.',
  { title: 'Size budget' });
}

if (json) {
  console.log(JSON.stringify({
    schemaVersion: base?.schemaVersion ?? null, environment: ENVIRONMENT, rows, over,
    changed: [...new Set(sourceMoves.map((m) => m.surface))], moves, rawMoves, sourceMoves, compressorMoves,
    compressorDrift: compressorMoves.length > 0, drift: driftKind,
    sameEnvironment, environmentChanges, modules: moduleMoves, attribution,
    budget: { changes: budgetChanges, tightest },
    newSurfaces, removedSurfaces,
  }));
  process.exit(status());
}

const table = (headers, body) => [
  '| ' + headers.join(' | ') + ' |',
  '| ' + headers.map(() => '---').join(' | ') + ' |',
  ...body.map((r) => '| ' + r.join(' | ') + ' |'),
].join('\n');

const lines = [
  '## Size report',
  '',
  'Measured with Node ' + ENVIRONMENT.node + ' (zlib ' + ENVIRONMENT.zlib + ', ' + ENVIRONMENT.platform + '), '
    + ENVIRONMENT.minifier + '. Wire bytes add ' + overhead + ' B of framing per request.',
  '',
  table(['Surface', 'Files', 'gzip', 'brotli', 'wire', 'Δ brotli'],
    rows.map((r) => ['`' + r.surface + '`', String(r.files), kb(r.gzip) + ' KB', kb(r.brotli) + ' KB',
      kb(r.wire) + ' KB', fmt(r.change)])),
  '',
  over.length
    ? '**Over budget (' + over.length + '):** ' + over.map((o) => o.name + ' ' + o.kind + ' by ' + o.overKB.toFixed(1) + ' KB').join(', ')
    : '**Every ceiling is met.**',
  '',
  '**Tightest headroom:** ' + tightest.map((t) => '`' + t.surface + '` ' + t.kind + ' '
    + (t.freeKB < 0 ? 'over by ' + Math.abs(t.freeKB) : t.freeKB + ' KB free')).join(', ') + '.',
  '',
  base ? 'Compared with `' + path.relative(ROOT, baseFile) + '`.' : 'No baseline to compare with.',
];
if (environmentChanges.length) {
  lines.push('', '**The measuring environment changed** (' + environmentChanges.join(', ')
    + '): compressed bytes are not comparable with that baseline. Re-measure with `npm run sizes:write`'
    + ' once the move is real.');
}
if (baseBudget) {
  lines.push('', budgetChanges.length
    ? '**Budget changes against the base branch:** ' + budgetChanges.map((c) => '`' + c.surface + '` ' + c.kind
      + (c.from === null ? ' added at ' + c.to + ' KB' : c.to === null ? ' removed (was ' + c.from + ' KB)'
        : ' ' + c.from + ' → ' + c.to + ' KB') + (c.reason ? ' (' + c.reason + ')' : '')).join('; ') + '.'
    : '**Budget:** no ceiling moved against the base branch.');
}
if (sourceMoves.length) {
  const shown = sourceMoves.slice(0, 12).map((m) => '`' + m.surface + '` ' + m.kind + ' ' + fmt(m.change));
  lines.push('', '**Source bytes moved (' + sourceMoves.length + '):** ' + shown.join(', ')
    + (sourceMoves.length > shown.length ? ' (and ' + (sourceMoves.length - shown.length) + ' more)' : '') + '.');
}
if (moduleMoves.length) {
  lines.push('', '**Core files that moved:** ' + moduleMoves.map((m) => '`' + m.name + '` ' + fmt(m.change)).join(', ') + '.');
}
if (attribution.length) {
  lines.push('', '**What moved inside them:** ' + attribution.map((a) => '`' + a.surface + '` '
    + a.parts.map((p) => '`' + p.file + '` ' + fmt(p.change)).join(', ')).join('; ') + '.');
}
if (compressorMoves.length) {
  const shown = compressorMoves.slice(0, 12).map((m) => '`' + m.surface + '` ' + m.kind + ' ' + fmt(m.change));
  lines.push('', '**Compressed bytes moved with identical sources (' + compressorMoves.length + '):** '
    + shown.join(', ') + (compressorMoves.length > shown.length ? ' (and ' + (compressorMoves.length - shown.length) + ' more)' : '')
    + (sameEnvironment
      ? '. This is compressor drift in the *same* environment, which the same Node, zlib and minifier'
        + ' cannot produce from identical sources: check for a hand-edited or stale baseline, then re-measure.'
      : '. The measuring environment changed (Node or zlib), so this is expected rather than a size'
        + ' regression: re-baseline deliberately with `npm run sizes:write` when it is intended.'));
}
if (newSurfaces.length) lines.push('', '**New since the baseline:** ' + newSurfaces.join(', ') + '.');
if (removedSurfaces.length) lines.push('', '**No longer built:** ' + removedSurfaces.join(', ') + '.');
console.log(lines.join('\n'));
process.exit(status());
