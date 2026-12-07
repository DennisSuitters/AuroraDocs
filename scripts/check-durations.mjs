#!/usr/bin/env node
/**
 * Whether a check is creeping toward its own timeout.
 *
 * `test/run-all.sh` runs every check under `timeout <limit>` and records `<ms> <name> <limit>` for
 * each one. The suite's total budget cannot see a single check at 85% of its limit: it passes today
 * and becomes an intermittent timeout once the machine is a little busier, which reads as a broken
 * change rather than a slow check. This notes a check from 60% of its own limit and fails it at 90%,
 * where the machine speed, not the code, decides the outcome.
 *
 *   node scripts/check-durations.mjs --timings test/.timings
 *   node scripts/check-durations.mjs --timings <file> --results <file> --fail 0.95
 *
 * `--fail never` (or CHECK_DURATION_FAIL=never) reports every check near its limit without failing:
 * CI's shared runner is not the machine the limits were measured on, so failing there would name
 * the wrong cause. A real timeout still fails that check, and `timings-report` names the growth.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = 'usage: check-durations.mjs --timings <file> [--results <file>] [--warn <fraction>] [--fail <fraction>|never]';

/** The `<ms> <name> <limit>` rows the suite writes; anything else is not a timing. */
export function timingRows(text) {
  const rows = [];
  for (const line of String(text || '').split('\n')) {
    const parts = line.trim().split(/\s+/);
    if (parts.length !== 3) continue;
    const [ms, name, limit] = parts;
    if (!/^\d+$/.test(ms) || !/^\d+$/.test(limit) || !name) continue;
    rows.push({ ms: Number(ms), name, limit: Number(limit) });
  }
  return rows;
}

/**
 * One verdict per check that is close to its limit. `failAt` of Infinity means "never fail": a
 * shared runner slower than the machine the limits were recorded on should report the check rather
 * than redden the run.
 */
export function timingVerdicts(rows, { warnAt = 0.6, failAt = 0.9 } = {}) {
  const warns = [];
  const fails = [];
  for (const row of rows) {
    if (!(row.limit > 0)) continue;
    const pct = row.ms / (row.limit * 1000);
    if (pct >= failAt) fails.push({ ...row, pct });
    else if (pct >= warnAt) warns.push({ ...row, pct });
  }
  return { warns, fails };
}

const seconds = (ms) => (ms / 1000).toFixed(1) + 's';

// Imported by `test/check-durations.mjs` for its two functions; only the command line reads files.
const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) main();

function main() {
  const args = process.argv.slice(2);
  const fail = (message) => {
    console.error('check-durations: ' + message + '\n' + USAGE);
    process.exit(2);
  };
  const KNOWN = new Set(['--timings', '--results', '--warn', '--fail']);
  for (const arg of args) {
    if (arg.startsWith('--') && !KNOWN.has(arg)) fail('unknown option ' + arg);
  }
  // A flag whose value is missing or is the next flag is a mistake, not a default.
  const option = (name) => {
    const at = args.indexOf(name);
    if (at < 0) return undefined;
    const value = args[at + 1];
    if (!value || value.startsWith('--')) fail(name + ' needs a value');
    return value;
  };
  const fraction = (value, fallback) => {
    if (value === undefined) return fallback;
    if (value === 'never') return Infinity;
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) fail('a threshold must be a positive fraction or "never"');
    return number;
  };

  const timingsFile = option('--timings');
  if (!timingsFile) fail('--timings is required');
  let text;
  try {
    text = fs.readFileSync(path.resolve(ROOT, timingsFile), 'utf8');
  } catch {
    console.log('check-durations: no timings at `' + path.relative(ROOT, path.resolve(ROOT, timingsFile))
      + '`, so no check is near its limit.');
    return;
  }
  // A flag wins over the environment: CI sets the variable, a developer can ask for one run.
  const warnAt = fraction(option('--warn') ?? process.env.CHECK_DURATION_WARN, 0.6);
  const failAt = fraction(option('--fail') ?? process.env.CHECK_DURATION_FAIL, 0.9);
  const { warns, fails } = timingVerdicts(timingRows(text), { warnAt, failAt });
  for (const row of warns) {
    console.log('note: ' + row.name + ' used ' + seconds(row.ms) + ' of its ' + row.limit
      + 's limit (' + Math.round(row.pct * 100) + '%)');
  }
  for (const row of fails) {
    console.log('FAIL  check-duration  ' + row.name + ' used ' + seconds(row.ms) + ' of its '
      + row.limit + 's limit');
  }
  const resultsFile = option('--results');
  if (resultsFile && fails.length) {
    fs.appendFileSync(path.resolve(ROOT, resultsFile),
      fails.map((row) => 'fail check-duration-' + row.name + '\n').join(''));
  }
  process.exit(fails.length ? 1 : 0);
}
