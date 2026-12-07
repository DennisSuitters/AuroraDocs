#!/usr/bin/env node
/**
 * Which checks fail intermittently.
 *
 * `test/run-all.sh` records each check's outcome in `test/.results.json`. One red run is already
 * visible; the expensive kind is a check that fails one run in three, which looks like a regression
 * every time it happens, costs a full rerun to dismiss, and never gets fixed because nothing
 * remembers it. This keeps the last few runs and names the checks that failed some but not all.
 *
 *   node scripts/run-history.mjs --current test/.results.json
 *   node scripts/run-history.mjs --current a.json --previous history.json --write history.json
 *
 * It never fails a run. The check that failed is red on its own; this only says whether it has done
 * that before.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEEP = 5;

/**
 * What took a run, in a form that stays the same for every run on one machine and changes with a new
 * one. Durations are only comparable within a machine: a runner image change or a faster laptop
 * would otherwise make every check look slower at once, and the false median that follows would
 * hide the real creep.
 */
export function machineFingerprint() {
  const cpus = os.cpus() || [];
  const model = (cpus[0]?.model || 'unknown cpu').replace(/\s+/g, ' ').trim();
  return [
    process.platform,
    process.arch,
    cpus.length + 'cpu',
    model,
    'node' + process.versions.node.split('.')[0],
    process.env.CI ? 'ci' : 'local',
  ].join('|');
}

/**
 * Append one run (a `{name: 'pass'|'fail'|'skip'}` map) and keep the newest `keep`. The durations
 * ride along when the caller has them: the same file then answers "which check is failing" and
 * "which check is creeping", and neither question needs a second artifact. The machine records
 * where those durations came from, so a later run only compares like with like.
 */
export function addRun(history, results, { date, keep = KEEP, timings, machine } = {}) {
  const row = { date, results };
  if (timings && typeof timings === 'object' && !Array.isArray(timings)) row.timings = timings;
  if (machine) row.machine = machine;
  const runs = [...(history?.runs || []), row].slice(-keep).map((older) => {
    // A duration from before the machine was recorded cannot be compared with this run, and
    // slowerChecks already refuses to use it. Dropping the unusable timing (keeping the outcome
    // for the flake ledger) stops the history from carrying a measurement nobody may compare.
    if (!machine || older.machine !== undefined || !older.timings) return older;
    const { timings, ...rest } = older;
    return rest;
  });
  return { runs };
}

/**
 * Checks that failed in some runs and passed in others. A check that failed in every run is simply
 * broken and already red, so calling that flaky would bury the real signal.
 *
 * A name the duration gate writes (`check-duration-<name>`) is a measurement, not a check: it only
 * appears when a real check came within 90% of its timeout. Counting it would open the flake issue
 * for the gate's own arithmetic, so those names are ignored by default.
 */
export function flakyChecks(history, { minFails = 2, ignore = /^check-duration-/ } = {}) {
  const seen = new Map();
  for (const run of history?.runs || []) {
    for (const [name, status] of Object.entries(run.results || {})) {
      if (ignore && ignore.test(name)) continue;
      if (!seen.has(name)) seen.set(name, []);
      seen.get(name).push(status);
    }
  }
  const out = [];
  for (const [name, statuses] of seen) {
    const ran = statuses.filter((status) => status !== 'skip').length;
    const fails = statuses.filter((status) => status === 'fail').length;
    if (fails >= minFails && fails < ran) out.push({ name, fails, ran, last: statuses[statuses.length - 1] });
  }
  return out.sort((a, b) => b.fails / b.ran - a.fails / a.ran || a.name.localeCompare(b.name));
}

/**
 * Checks slower than the runs before them. The per-check gate only sees the limit a check is
 * heading for; a check that went from 8 s to 14 s is several runs away from that and invisible
 * without comparing the runs the history kept. The median rather than the previous run, so one
 * noisy run does not name every check. Only runs from the same machine are compared: a run on a
 * faster or slower one would name every check at once, and a row recorded before the machine was
 * kept (an older history file) is not compared with a run that has one.
 */
export function slowerChecks(history, { threshold = 50, minMs = 2000 } = {}) {
  const runs = history?.runs || [];
  const last = runs[runs.length - 1];
  const current = last?.timings;
  if (!current || typeof current !== 'object') return [];
  const sameMachine = runs.slice(0, -1).filter((run) => run?.machine === last.machine);
  const rows = [];
  for (const [name, ms] of Object.entries(current)) {
    if (!Number.isFinite(ms)) continue;
    const before = sameMachine
      .map((run) => run?.timings?.[name])
      .filter((value) => Number.isFinite(value));
    if (!before.length) continue;
    const sorted = [...before].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    if (!(median > 0)) continue;
    const pct = ((ms - median) / median) * 100;
    // A check under a couple of seconds cannot be meaningfully slower in percentage terms.
    if (pct > threshold && ms - median > minMs) rows.push({ name, ms, before: median, pct });
  }
  return rows.sort((a, b) => b.pct - a.pct);
}

const seconds = (ms) => (ms / 1000).toFixed(1) + 's';

// Imported by test/run-history.mjs for its functions; only the command line prints a report.
const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) main();

function main() {
const args = process.argv.slice(2);
const USAGE = 'usage: run-history.mjs --current <results.json> [--previous <history.json>] [--write <history.json>] [--keep <n>] [--flaky <file>] [--slower <file>] [--github]';
const fail = (message) => {
  console.error('run-history: ' + message + '\n' + USAGE);
  process.exit(2);
};
const valueOf = (name) => {
  const at = args.indexOf(name);
  if (at < 0) return undefined;
  const value = args[at + 1];
  if (!value || value.startsWith('--')) fail(name + ' needs a value');
  return value;
};
// File options are resolved against the project; a number is not a path.
const option = (name) => {
  const value = valueOf(name);
  return value === undefined ? undefined : path.resolve(ROOT, value);
};
const read = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

if (args.length === 0) fail('no arguments');
const KNOWN = new Set(['--current', '--previous', '--write', '--keep', '--flaky', '--slower', '--github', '--timings']);
const unknown = args.filter((arg) => arg.startsWith('--') && !KNOWN.has(arg));
if (unknown.length) fail('unknown option ' + unknown[0]);

const currentFile = option('--current');
if (!currentFile) fail('--current is required');
const previousFile = option('--previous');
const writeFile = option('--write');
const timingsFile = option('--timings');
const keepArg = valueOf('--keep');
const keep = keepArg === undefined ? KEEP : Number(keepArg);
if (!Number.isInteger(keep) || keep < 2) fail('--keep needs a whole number of runs, at least 2');

const current = read(currentFile);
if (!current || typeof current !== 'object' || Array.isArray(current)) {
  console.log('**Flakes:** no check results at `' + path.relative(ROOT, currentFile) + '`; nothing to compare.');
  process.exit(0);
}
const timings = timingsFile ? read(timingsFile) : null;
if (timingsFile && (!timings || typeof timings !== 'object' || Array.isArray(timings))) {
  console.log('**Timings:** no check timings at `' + path.relative(ROOT, timingsFile)
    + '`, so nothing is compared for speed.');
}
const history = addRun(previousFile ? read(previousFile) : null, current, {
  date: new Date().toISOString().slice(0, 10), keep,
  timings: timings && typeof timings === 'object' && !Array.isArray(timings) ? timings : undefined,
  machine: machineFingerprint(),
});
if (writeFile) fs.writeFileSync(writeFile, JSON.stringify(history, null, 2) + '\n');

const runs = history.runs.length;
const flaky = flakyChecks(history);
// CI turns the same report into an annotation and a tracking issue, so the names have to leave
// this process as data as well as prose.
const flakyFile = option('--flaky');
if (flakyFile) fs.writeFileSync(flakyFile, flaky.map((row) => row.name + ' failed ' + row.fails + ' of ' + row.ran + ' runs').join('\n') + (flaky.length ? '\n' : ''));
if (args.includes('--github')) {
  for (const row of flaky) {
    console.log('::warning title=Flaky check::' + row.name + ' failed ' + row.fails + ' of ' + row.ran + ' recorded runs');
  }
}
if (runs < 2) {
  console.log('**Flakes:** this is the first recorded run, so no check can be called intermittent yet.');
} else if (!flaky.length) {
  console.log('**Flakes:** no check failed in more than one of the last ' + runs + ' runs.');
} else {
  console.log('## Checks that fail intermittently');
  console.log('');
  console.log('These failed more than once and not every time over the last ' + runs + ' runs, so a red');
  console.log('run of one of them is as likely to be the check as the change:');
  console.log('');
  for (const row of flaky) {
    console.log('- `' + row.name + '` failed ' + row.fails + ' of ' + row.ran + ' runs ('
      + (row.last === 'fail' ? 'failed last run' : 'passed last run') + ')');
  }
}
const slower = slowerChecks(history);
// A run on another machine is not a regression, and saying "nothing got slower" would hide that
// nothing was compared at all: the kept runs were taken somewhere else, or before the machine was
// recorded. Distinct from a missing timings file, which its own note already covers.
const lastRun = history.runs[runs - 1];
const sameMachineRuns = history.runs.slice(0, -1)
  .filter((run) => run.machine === lastRun.machine).length;
const anotherMachine = Boolean(lastRun.timings && lastRun.machine && runs > 1 && sameMachineRuns === 0);
// A full local run prints these itself, so they leave as data too, in the shape its slowest-check
// list uses. Nothing slower writes an empty file, and the suite then prints no line at all.
const slowerFile = option('--slower');
if (slowerFile) {
  fs.writeFileSync(slowerFile, slower.map((row) => row.name + ' ' + row.ms + ' ' + row.before
    + ' ' + row.pct.toFixed(0)).join('\n') + (slower.length ? '\n' : ''));
}
if (slower.length) {
  console.log('');
  console.log('## Checks that got slower');
  console.log('');
  console.log('Each took more than 50% and 2 s longer than the median of the runs kept before it, so a');
  console.log('check can be named before it reaches its own note at 60% of the limit:');
  console.log('');
  for (const row of slower) {
    console.log('- `' + row.name + '` took ' + seconds(row.ms) + ' against ' + seconds(row.before)
      + ' (+' + row.pct.toFixed(0) + '%)');
  }
} else if (anotherMachine) {
  // One line, because the suite reprints it locally; a wrapped sentence would leave its second half
  // unprefixed and unreadable.
  console.log('**Timings:** the runs kept were recorded on another machine (or before it was recorded),'
    + ' so nothing is compared for speed.');
}
}
