#!/usr/bin/env node
/**
 * The performance trend, next to the byte trend.
 *
 * `test/perf-budget.mjs` fails when a timing crosses its ceiling. That cannot see a change that
 * slows everything by a fifth while staying under a generous cap, which is what a trend is for.
 * This compares the latest readings with a committed baseline and names the largest movements.
 *
 *   node scripts/perf-summary.mjs                    compare perf-latest.json with perf-baseline.json
 *   node scripts/perf-summary.mjs --write            accept the latest readings as the baseline
 *   node scripts/perf-summary.mjs --latest a --baseline b
 *
 * It never fails a run: the ceilings decide pass/fail, and a throttled browser on a shared runner
 * is too noisy to gate on a percentage. A reading is only called slower when the whole environment
 * matches the baseline: the Node version and platform, but also whether it is a laptop or a shared
 * CI runner and how many cores it has. Node and platform alone matched on both, which made every
 * CI run judge a desktop baseline and call the shared runner slower across the board.
 *
 * CI therefore compares against the previous CI measurement (an artifact of the last successful run
 * on the default branch), never against the committed local baseline. That is enforced here rather
 * than in the workflow alone: a CI run that names no baseline is a caller that forgot, so it prints
 * a note and judges nothing. The suite itself invokes this script with no arguments, and a workflow
 * step is not the only thing that can do so.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { annotateError, annotateNotice } from './gh-annotate.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const argOf = (name, fallback) => {
  const at = args.indexOf(name);
  return at >= 0 && args[at + 1] ? path.resolve(ROOT, args[at + 1]) : path.join(ROOT, fallback);
};
const LATEST = argOf('--latest', 'perf-latest.json');
const BASELINE = argOf('--baseline', 'perf-baseline.json');
const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8'));
const tolerance = budget.perf?.tolerancePct ?? 20;

const readJSON = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

if (args.includes('--write')) {
  const latest = readJSON(LATEST);
  if (!latest?.metrics || !Object.keys(latest.metrics).length) {
    console.error('perf-summary: ' + path.relative(ROOT, LATEST) + ' has no measurements; run test/perf-budget.mjs first');
    process.exit(2);
  }
  fs.writeFileSync(BASELINE, JSON.stringify({
    date: new Date().toISOString().slice(0, 10),
    environment: latest.environment,
    metrics: Object.fromEntries(Object.entries(latest.metrics).sort(([a], [b]) => a.localeCompare(b))),
  }, null, 2) + '\n');
  console.log('perf-summary: recorded ' + Object.keys(latest.metrics).length + ' measurements in '
    + path.relative(ROOT, BASELINE));
  process.exit(0);
}

const latest = readJSON(LATEST);
if (!latest?.metrics) {
  console.log('No performance measurement at `' + path.relative(ROOT, LATEST) + '`; run `npm test` first.');
  process.exit(0);
}
// The committed baseline belongs to the machine that recorded it. In CI an implicit baseline is
// therefore the desktop-versus-runner comparison this trend exists to avoid: say so, judge nothing.
if (process.env.CI && !args.includes('--baseline')) {
  console.log('**Performance trend:** no CI baseline was given, so this run is not judged. The default');
  console.log('`' + path.relative(ROOT, BASELINE) + '` was recorded on a developer machine, and a shared CI runner is not');
  console.log('that machine. CI compares against the previous run\'s measurement artifact instead; see');
  console.log('\`.github/workflows/tests.yml\`.');
  process.exit(0);
}

const baseline = readJSON(BASELINE);
if (!baseline?.metrics) {
  console.log('No performance baseline at `' + path.relative(ROOT, BASELINE) + '`; run `npm run perf:write` on the recorded environment.');
  process.exit(0);
}

const same = (key) => latest.environment?.[key] === baseline.environment?.[key];
const ENVIRONMENT_KEYS = ['class', 'node', 'platform', 'cpus'];
const comparable = ENVIRONMENT_KEYS.every(same);
const describe = (environment) => (environment
  ? (environment.class || 'unknown') + ', Node ' + (environment.node || '—')
    + (environment.cpus ? ', ' + environment.cpus + ' CPUs' : '') + ', ' + (environment.platform || '—')
  : 'unknown environment');
const pct = (now, before) => (before ? ((now - before) / before) * 100 : null);
const rows = [];
for (const name of [...new Set([...Object.keys(baseline.metrics), ...Object.keys(latest.metrics)])].sort()) {
  const before = baseline.metrics[name];
  const now = latest.metrics[name];
  const delta = typeof before === 'number' && typeof now === 'number' ? pct(now, before) : null;
  const verdict = !comparable ? 'not comparable'
    : delta === null ? 'new'
      : delta > tolerance ? 'slower'
        : delta < -tolerance ? 'faster'
          : 'within noise';
  rows.push({ name, before, now, delta, verdict });
}

const fmt = (value) => (typeof value === 'number' ? value.toFixed(value < 100 ? 1 : 0) + 'ms' : '—');
const deltaText = (value) => (value === null ? '—' : (value > 0 ? '+' : '') + value.toFixed(1) + '%');
console.log('## Performance trend');
console.log('');
console.log('Measured on ' + describe(latest.environment) + ' against `' + path.relative(ROOT, BASELINE)
  + '` (' + describe(baseline.environment) + '). A reading counts as moved beyond ' + tolerance + '%');
console.log('');
console.log('| Measurement | Baseline | Now | Change | Verdict |');
console.log('| --- | --- | --- | --- | --- |');
for (const row of rows) console.log('| `' + row.name + '` | ' + fmt(row.before) + ' | ' + fmt(row.now) + ' | '
  + deltaText(row.delta) + ' | ' + row.verdict + ' |');
console.log('');
const slower = rows.filter((row) => row.verdict === 'slower');
// The step summary only exists for someone who opens the run. An annotation lands on the pull
// request, where a review of the change actually happens.
if (comparable && slower.length) {
  for (const row of slower) {
    annotateError('`' + row.name + '` is ' + deltaText(row.delta) + ' slower than the baseline',
      { title: 'Performance trend' });
  }
} else if (comparable) {
  annotateNotice('Every measurement is within ' + tolerance + '% of the baseline.', { title: 'Performance trend' });
}
if (!comparable) {
  const differs = ENVIRONMENT_KEYS.filter((key) => !same(key)).join(', ');
  console.log('**Performance trend:** the measurement environment differs (' + differs
    + '), so the deltas are shown but not judged.');
} else if (slower.length) {
  console.log('**Performance trend:** ' + slower.length + ' measurement(s) more than ' + tolerance + '% slower: '
    + slower.map((row) => '`' + row.name + '` ' + deltaText(row.delta)).join(', ') + '.');
} else {
  console.log('**Performance trend:** every measurement is within ' + tolerance + '% of the committed baseline.');
}
