#!/usr/bin/env node
/**
 * Which check got slower.
 *
 * `test/run-all.sh` records how long every check took (in `test/.timings.json`) and prints the
 * slowest eight, but the suite's own budget only fails at the total — a check that doubles from
 * 10 s to 20 s is invisible until it has already cost everyone that time. This compares two runs.
 *
 *   node scripts/timings-report.mjs                                  compare with test/.timings.json
 *   node scripts/timings-report.mjs --baseline previous/.timings.json
 *   node scripts/timings-report.mjs --threshold 50                   report growth beyond 50%
 *
 * It never fails a run: a shared CI runner is noisy, and `time.suiteMinutes` in size-budget.json is
 * what decides pass/fail. CI compares each run with the previous successful one, never with a
 * committed baseline recorded on another machine.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const USAGE = 'usage: timings-report.mjs [--latest <file>] [--baseline <file>] [--threshold <pct>]';
const fail = (message) => {
  console.error('timings-report: ' + message + '\n' + USAGE);
  process.exit(2);
};
// A flag whose value is missing or is the next flag is a mistake, not a default.
const option = (name) => {
  const at = args.indexOf(name);
  if (at < 0) return undefined;
  const value = args[at + 1];
  if (!value || value.startsWith('--')) fail(name + ' needs a value');
  return value;
};
const latestArg = option('--latest');
const baselineArg = option('--baseline');
const thresholdArg = option('--threshold');
const threshold = thresholdArg === undefined ? 50 : Number(thresholdArg);
if (!Number.isFinite(threshold) || threshold <= 0) fail('--threshold needs a positive percentage');
const LATEST = latestArg ? path.resolve(ROOT, latestArg) : path.join(ROOT, 'test/.timings.json');
const BASELINE = baselineArg ? path.resolve(ROOT, baselineArg) : null;

const read = (file) => {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
};

const latest = read(LATEST);
if (!latest || !Object.keys(latest).length) {
  console.log('No check timings at `' + path.relative(ROOT, LATEST) + '`; run `npm test` first.');
  process.exit(0);
}
const baseline = BASELINE ? read(BASELINE) : null;
if (BASELINE && !baseline) {
  console.log('**Timings:** no previous timings at `' + path.relative(ROOT, BASELINE) + '`, so nothing is called slower.');
  process.exit(0);
}

const seconds = (ms) => (ms / 1000).toFixed(1) + 's';
const total = Object.values(latest).reduce((n, ms) => n + ms, 0);
const slowest = Object.entries(latest).sort((a, b) => b[1] - a[1]).slice(0, 8);

console.log('## Check timings');
console.log('');
console.log(Object.keys(latest).length + ' checks took ' + seconds(total) + ' in this run.');
console.log('');
console.log('| Check | Time |');
console.log('| --- | --- |');
for (const [name, ms] of slowest) console.log('| `' + name + '` | ' + seconds(ms) + ' |');
console.log('');

if (!baseline) {
  console.log('**Timings:** no previous run to compare with, so nothing is called slower.');
  process.exit(0);
}

const grew = [];
const added = [];
for (const [name, ms] of Object.entries(latest)) {
  const before = baseline[name];
  if (typeof before !== 'number') {
    if (ms >= 2000) added.push({ name, ms });
    continue;
  }
  if (before <= 0) continue;
  const pct = ((ms - before) / before) * 100;
  // Both conditions matter: a check under a second cannot grow meaningfully in percentage terms.
  if (pct > threshold && ms - before > 1000) grew.push({ name, ms, before, pct });
}
grew.sort((a, b) => b.pct - a.pct);

if (grew.length) {
  console.log('**Slower than the previous run** (more than ' + threshold + '% and 1 s):');
  console.log('');
  console.log('| Check | Previous | Now | Change |');
  console.log('| --- | --- | --- | --- |');
  for (const row of grew.slice(0, 8)) {
    console.log('| `' + row.name + '` | ' + seconds(row.before) + ' | ' + seconds(row.ms)
      + ' | +' + row.pct.toFixed(0) + '% |');
  }
  if (grew.length > 8) console.log('');
  if (grew.length > 8) console.log('(and ' + (grew.length - 8) + ' more slower checks)');
  console.log('');
} else {
  console.log('**Timings:** no check is more than ' + threshold + '% and 1 s slower than the previous run.');
  console.log('');
}
if (added.length) {
  added.sort((a, b) => b.ms - a.ms);
  const shown = added.slice(0, 8).map((row) => '`' + row.name + '` ' + seconds(row.ms));
  console.log('New or newly slow checks (2 s or more, no previous time): ' + shown.join(', ')
    + (added.length > shown.length ? ' (and ' + (added.length - shown.length) + ' more)' : '') + '.');
  console.log('');
}
const vanished = Object.keys(baseline).filter((name) => !(name in latest));
if (vanished.length) {
  console.log('Checks that ran before and did not this time: ' + vanished.map((name) => '`' + name + '`').join(', ') + '.');
}
