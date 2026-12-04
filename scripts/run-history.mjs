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
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEEP = 5;

/** Append one run (a `{name: 'pass'|'fail'|'skip'}` map) and keep the newest `keep`. */
export function addRun(history, results, { date, keep = KEEP } = {}) {
  const runs = [...(history?.runs || []), { date, results }].slice(-keep);
  return { runs };
}

/**
 * Checks that failed in some runs and passed in others. A check that failed in every run is simply
 * broken and already red, so calling that flaky would bury the real signal.
 */
export function flakyChecks(history, { minFails = 2 } = {}) {
  const seen = new Map();
  for (const run of history?.runs || []) {
    for (const [name, status] of Object.entries(run.results || {})) {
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

// Imported by test/run-history.mjs for its two functions; only the command line prints a report.
const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) main();

function main() {
const args = process.argv.slice(2);
const USAGE = 'usage: run-history.mjs --current <results.json> [--previous <history.json>] [--write <history.json>] [--keep <n>] [--flaky <file>] [--github]';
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
const KNOWN = new Set(['--current', '--previous', '--write', '--keep', '--flaky', '--github']);
const unknown = args.filter((arg) => arg.startsWith('--') && !KNOWN.has(arg));
if (unknown.length) fail('unknown option ' + unknown[0]);

const currentFile = option('--current');
if (!currentFile) fail('--current is required');
const previousFile = option('--previous');
const writeFile = option('--write');
const keepArg = valueOf('--keep');
const keep = keepArg === undefined ? KEEP : Number(keepArg);
if (!Number.isInteger(keep) || keep < 2) fail('--keep needs a whole number of runs, at least 2');

const current = read(currentFile);
if (!current || typeof current !== 'object' || Array.isArray(current)) {
  console.log('**Flakes:** no check results at `' + path.relative(ROOT, currentFile) + '`; nothing to compare.');
  process.exit(0);
}
const history = addRun(previousFile ? read(previousFile) : null, current, {
  date: new Date().toISOString().slice(0, 10), keep,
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
}
