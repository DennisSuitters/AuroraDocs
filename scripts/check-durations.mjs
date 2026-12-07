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
 *   node scripts/check-durations.mjs --timings <file> --fail never --summary
 *   node scripts/check-durations.mjs --timings <file> --raise <check> --reason "<why>"
 *
 * `--fail never` (or CHECK_DURATION_FAIL=never) reports every check near its limit without failing:
 * CI's shared runner is not the machine the limits were measured on, so failing there would name
 * the wrong cause. A real timeout still fails that check, and `timings-report` names the growth.
 *
 * `--summary` writes the same verdicts as a markdown section for CI's step summary, where a note in
 * a 250-check log is not read; the prose stays the default so the local suite reads the same.
 *
 * `--raise` moves a limit from a measured run instead of a hand edit: the reason is kept beside the
 * check in the suite, and the new limit is 50 s steps at least 1.5x what the check just took. A
 * limit that is still comfortable for its measurement is refused, so the command cannot be used to
 * make a timeout disappear without a reason.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = 'usage: check-durations.mjs --timings <file> [--results <file>] [--warn <fraction>] [--fail <fraction>|never] [--summary]\n'
  + '       check-durations.mjs --timings <file> --raise <check> --reason "<why>" [--suite <file>]';

/** What `run` and `run_slow` pass to `launch`; a raised check spells its limit out instead. */
const SUITE_LIMITS = { run: 150, run_slow: 400, run_alone: 150 };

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

/**
 * The line that runs a check, and the limit it runs under. `run`/`run_slow`/`run_alone` carry the
 * limit in the function; a check raised once spells it out in a `launch <limit> <check>` line.
 */
export function suiteCheck(text, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const lines = String(text || '').split('\n');
  const raised = new RegExp('^(\\s*)launch\\s+(\\d+)\\s+' + escaped + '\\s');
  const plain = new RegExp('^(\\s*)(run|run_slow|run_alone)\\s+' + escaped + '\\s');
  for (let index = 0; index < lines.length; index++) {
    const high = lines[index].match(raised);
    if (high) return { index, limit: Number(high[2]), kind: 'launch' };
    const match = lines[index].match(plain);
    if (match) return { index, limit: SUITE_LIMITS[match[2]], kind: match[2] };
  }
  return null;
}

/** The smallest 50 s step at least 1.5x the measured time; a raise never shrinks a check's room. */
export function raisedLimit(ms) {
  return Math.ceil((ms / 1000) * 1.5 / 50) * 50;
}

const seconds = (ms) => (ms / 1000).toFixed(1) + 's';

/** The verdicts as markdown, for a step summary nobody has to open a log to read. */
export function summaryMarkdown(warns, fails) {
  const rows = [...warns, ...fails].sort((a, b) => b.pct - a.pct);
  if (!rows.length) return 'No check is near its own timeout.';
  return ['## Checks near their limits', '', '| Check | Time | Limit | Used |', '| --- | --- | --- | --- |',
    ...rows.map((row) => '| `' + row.name + '` | ' + seconds(row.ms) + ' | ' + row.limit + 's | '
      + Math.round(row.pct * 100) + '% |')].join('\n');
}

// Imported by `test/check-durations.mjs` for its two functions; only the command line reads files.
const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) main();

function main() {
  const args = process.argv.slice(2);
  const fail = (message) => {
    console.error('check-durations: ' + message + '\n' + USAGE);
    process.exit(2);
  };
  const KNOWN = new Set(['--timings', '--results', '--warn', '--fail', '--summary', '--raise', '--reason', '--suite']);
  for (const arg of args) {
    if (arg.startsWith('--') && !KNOWN.has(arg)) fail('unknown option ' + arg);
  }
  // A flag whose value is missing or is the next flag is a mistake, not a default.
  const valueOf = (name) => {
    const at = args.indexOf(name);
    if (at < 0) return undefined;
    const value = args[at + 1];
    if (!value || value.startsWith('--')) fail(name + ' needs a value');
    return value;
  };
  const option = (name) => {
    const value = valueOf(name);
    return value === undefined ? undefined : path.resolve(ROOT, value);
  };
  const fraction = (value, fallback) => {
    if (value === undefined) return fallback;
    if (value === 'never') return Infinity;
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) fail('a threshold must be a positive fraction or "never"');
    return number;
  };

  const timingsArg = valueOf('--timings');
  if (!timingsArg) fail('--timings is required');
  const timingsFile = path.resolve(ROOT, timingsArg);
  let text = null;
  try {
    text = fs.readFileSync(timingsFile, 'utf8');
  } catch {
    text = null;
  }

  // `--raise` is a different command in the same file: it reads one measurement and writes the
  // suite, so it has to run before the missing-file note would return successfully.
  const raiseName = valueOf('--raise');
  if (raiseName !== undefined) {
    const reason = (valueOf('--reason') || '').trim().replace(/\.$/, '');
    if (reason.length < 10) {
      fail('--raise needs a --reason of at least 10 characters, so the new limit keeps why it moved');
    }
    if (text === null) fail('no recorded timings at `' + path.relative(ROOT, timingsFile) + '`');
    const suiteRaw = valueOf('--suite') ?? 'test/run-all.sh';
    const suiteFile = path.resolve(ROOT, suiteRaw);
    let suiteText;
    try {
      suiteText = fs.readFileSync(suiteFile, 'utf8');
    } catch {
      fail('cannot read the suite at `' + path.relative(ROOT, suiteFile) + '`');
    }
    const found = suiteCheck(suiteText, raiseName);
    if (!found) fail(raiseName + ' is not a check in `' + path.relative(ROOT, suiteFile) + '`');
    // `run_alone` exists to keep a fixed-port check away from the pool; rewriting it to `launch`
    // would let it run beside the others and collide. Its limit lives in the wrapper, so the raise
    // is refused rather than silently changing what the check is.
    if (found.kind === 'run_alone') {
      fail(raiseName + ' runs under `run_alone`, whose 150 s limit is inside the wrapper;'
        + ' give it its own `launch <limit>` line first');
    }
    const measured = timingRows(text).filter((row) => row.name === raiseName).pop();
    if (!measured) {
      fail('no recorded timing for ' + raiseName + ' in `' + path.relative(ROOT, timingsFile) + '`');
    }
    const limit = raisedLimit(measured.ms);
    if (limit <= found.limit) {
      fail(raiseName + ' took ' + seconds(measured.ms) + ' of its ' + found.limit
        + 's limit; ' + limit + 's is not more room, so no raise is needed');
    }
    // `run` and `run_slow` carry the limit in the function; a raised check spells its own in a
    // `launch` line, which is the same call the wrappers make and keeps its neighbours readable.
    const escaped = raiseName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const line = new RegExp('^(\\s*)(?:launch\\s+\\d+\\s+|(?:run|run_slow|run_alone)\\s+)'
      + escaped + '(\\s+.*)$');
    const lines = suiteText.split('\n');
    const match = lines[found.index].match(line);
    if (!match) fail('cannot read the line that runs ' + raiseName);
    lines[found.index] = match[1] + 'launch ' + limit + ' ' + raiseName + match[2];
    const note = new RegExp('^\\s*#\\s*' + escaped + ' raised to \\d+s from \\d+s: ');
    const comment = '# ' + raiseName + ' raised to ' + limit + 's from ' + found.limit + 's: ' + reason + '.';
    const above = lines[found.index - 1];
    if (above !== undefined && note.test(above)) lines[found.index - 1] = comment;
    else lines.splice(found.index, 0, comment);
    fs.writeFileSync(suiteFile, lines.join('\n'));
    console.log('- `' + raiseName + '` check limit raised to ' + limit + 's from ' + found.limit
      + 's (measured ' + seconds(measured.ms) + '): ' + reason + '.');
    return;
  }

  if (text === null) {
    console.log('check-durations: no timings at `' + path.relative(ROOT, timingsFile)
      + '`, so no check is near its limit.');
    return;
  }
  // A flag wins over the environment: CI sets the variable, a developer can ask for one run.
  // Thresholds are fractions, not paths: `option` resolves a file, so these read the value itself.
  const warnAt = fraction(valueOf('--warn') ?? process.env.CHECK_DURATION_WARN, 0.6);
  const failAt = fraction(valueOf('--fail') ?? process.env.CHECK_DURATION_FAIL, 0.9);
  const { warns, fails } = timingVerdicts(timingRows(text), { warnAt, failAt });
  if (args.includes('--summary')) {
    console.log(summaryMarkdown(warns, fails));
  } else {
    for (const row of warns) {
      console.log('note: ' + row.name + ' used ' + seconds(row.ms) + ' of its ' + row.limit
        + 's limit (' + Math.round(row.pct * 100) + '%)');
    }
    for (const row of fails) {
      console.log('FAIL  check-duration  ' + row.name + ' used ' + seconds(row.ms) + ' of its '
        + row.limit + 's limit');
    }
  }
  const resultsFile = option('--results');
  if (resultsFile && fails.length) {
    fs.appendFileSync(resultsFile,
      fails.map((row) => 'fail check-duration-' + row.name + '\n').join(''));
  }
  process.exit(fails.length ? 1 : 0);
}
