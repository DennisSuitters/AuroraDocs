// A flake report is only worth having if it distinguishes an intermittent check from a broken one,
// so the merge and the definition are tested rather than the happy path alone.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { addRun, flakyChecks, machineFingerprint, slowerChecks } from '../scripts/run-history.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'run-history.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-run-history-'));
const MACHINE = machineFingerprint();
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};
const write = (name, value) => {
  const file = path.join(tmp, name);
  fs.writeFileSync(file, JSON.stringify(value));
  return file;
};
const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: ROOT, encoding: 'utf8' });

let history = { runs: [] };
for (const [date, results] of [
  ['2026-11-01', { a: 'fail', b: 'pass', c: 'fail' }],
  ['2026-11-02', { a: 'pass', b: 'pass', c: 'fail' }],
  ['2026-11-03', { a: 'pass', b: 'pass', c: 'fail' }],
  ['2026-11-04', { a: 'fail', b: 'pass', c: 'fail' }],
]) history = addRun(history, results, { date });
check('the history keeps one run per day in order', history.runs.length === 4
  && history.runs[3].date === '2026-11-04', history.runs.map((r) => r.date).join(', '));

const trimmed = addRun({ runs: [1, 2, 3, 4, 5, 6].map((n) => ({ date: String(n), results: {} })) }, {}, { date: '7', keep: 3 });
check('only the newest runs are kept', trimmed.runs.length === 3 && trimmed.runs[2].date === '7',
  trimmed.runs.map((r) => r.date).join(', '));

const flaky = flakyChecks(history);
check('a check that failed some but not all runs is intermittent',
  flaky.length === 1 && flaky[0].name === 'a' && flaky[0].fails === 2 && flaky[0].ran === 4, JSON.stringify(flaky));
check('a check that failed every run is broken, not intermittent', !flaky.some((row) => row.name === 'c'));

// One failure is an ordinary red run, already visible on its own.
check('a single failure is not called intermittent',
  flakyChecks({ runs: [{ results: { a: 'fail' } }, { results: { a: 'pass' } }] }).length === 0);
check('a skipped run is not counted as a pass or a failure',
  flakyChecks({ runs: [{ results: { a: 'fail' } }, { results: { a: 'skip' } }, { results: { a: 'fail' } }] })
    .every((row) => row.ran === 2));

const currentFile = write('current.json', { a: 'fail', b: 'pass' });
const historyFile = write('history.json', { runs: [
  { date: '2026-11-01', results: { a: 'fail', b: 'fail' } },
  { date: '2026-11-02', results: { a: 'pass', b: 'pass' } },
] });
const outFile = path.join(tmp, 'merged.json');
const report = run('--current', currentFile, '--previous', historyFile, '--write', outFile);
check('the report names the intermittent check', report.status === 0
  && /Checks that fail intermittently/.test(report.stdout)   && /`a` failed 2 of 3 runs/.test(report.stdout),
  report.stdout.split('\n').filter(Boolean).pop());
const merged = JSON.parse(fs.readFileSync(outFile, 'utf8'));
check('the merged history is written for the next run', merged.runs.length === 3
  && merged.runs[2].results.a === 'fail');

const first = run('--current', write('first.json', { a: 'pass' }));
check('the first run says it cannot judge yet', first.status === 0 && /first recorded run/.test(first.stdout),
  first.stdout.trim());
const quiet = run('--current', write('quiet.json', { a: 'pass', b: 'pass' }),
  '--previous', write('quiet-history.json', { runs: [{ date: '2026-11-01', results: { a: 'pass' } }] }));
check('two clean runs report no intermittent checks', quiet.status === 0
  && /no check failed in more than one/.test(quiet.stdout), quiet.stdout.trim());

const missing = run('--current', path.join(tmp, 'absent.json'));
check('missing results are a note rather than a failure', missing.status === 0
  && /nothing to compare/.test(missing.stdout), missing.stdout.trim());
check('a flag without a value is refused', run('--current').status === 2);
const unknown = run('--current', currentFile, '--bogus');
check('an unknown option is refused rather than ignored', unknown.status === 2
  && /unknown option --bogus/.test(unknown.stderr), unknown.stderr.split('\n')[0]);
const tooShort = run('--current', currentFile, '--keep', '1');
check('a history of one run is refused', tooShort.status === 2
  && /at least 2/.test(tooShort.stderr), tooShort.stderr.split('\n')[0]);
const kept = run('--current', currentFile, '--previous', historyFile, '--keep', '2', '--write', outFile);
check('--keep trims the history to that many runs', kept.status === 0
  && JSON.parse(fs.readFileSync(outFile, 'utf8')).runs.length === 2);
// CI needs the names as data and as annotations, not only as a paragraph in the step summary.
const flakyFile = path.join(tmp, 'flaky.txt');
const annotated = run('--current', currentFile, '--previous', historyFile, '--flaky', flakyFile, '--github');
check('the intermittent checks leave the report as data', annotated.status === 0
  && fs.readFileSync(flakyFile, 'utf8').trim() === 'a failed 2 of 3 runs',
  fs.readFileSync(flakyFile, 'utf8').trim());
check('each intermittent check becomes a CI annotation',
  /::warning title=Flaky check::a failed 2 of 3 recorded runs/.test(annotated.stdout),
  annotated.stdout.split('\n').pop());
const noFlakes = path.join(tmp, 'no-flakes.txt');
const cleanRun = run('--current', write('clean.json', { z: 'pass' }), '--flaky', noFlakes);
check('a clean run writes an empty flake file, so a tracker issue closes',
  cleanRun.status === 0 && fs.readFileSync(noFlakes, 'utf8') === '');

// The durations ride in the same history file, so a check that is getting slower is named before it
// reaches the note at 60% of its own limit.
const timed = addRun({ runs: [] }, { a: 'pass' }, { date: '2026-11-01', timings: { a: 8000 } });
check('a run keeps each check duration beside its outcome',
  timed.runs[0].timings.a === 8000 && timed.runs[0].results.a === 'pass', JSON.stringify(timed.runs[0]));
const trend = slowerChecks({ runs: [
  { date: '1', results: {}, timings: { a: 10000, b: 30000, c: 600 } },
  { date: '2', results: {}, timings: { a: 11000, b: 31000, c: 700 } },
  { date: '3', results: {}, timings: { a: 18000, b: 32000, c: 800 } },
] });
check('a check well past the median of earlier runs is named',
  trend.length === 1 && trend[0].name === 'a' && trend[0].before === 11000, JSON.stringify(trend));
check('a small or sub-second change is not called slower', slowerChecks({ runs: [
  { timings: { a: 10000 } }, { timings: { a: 10500 } }, { timings: { a: 11000 } },
] }).length === 0);
const timingsFile = write('timings.json', { a: 18000, b: 30000 });
const trendHistory = write('trend-history.json', { runs: [
  { date: '2026-11-01', results: {}, timings: { a: 10000, b: 30000 }, machine: MACHINE },
] });
const trendReport = run('--current', write('trend.json', { a: 'pass', b: 'pass' }),
  '--previous', trendHistory, '--timings', timingsFile);
check('the report names a check that got slower', trendReport.status === 0
  && /Checks that got slower/.test(trendReport.stdout)
  && /`a` took 18\.0s against 10\.0s/.test(trendReport.stdout), trendReport.stdout.trim().split('\n').pop());
const noSlowerFile = run('--current', currentFile, '--previous', historyFile, '--slower', path.join(tmp, 'no-slower.txt'));
check('--slower with no regression still succeeds', noSlowerFile.status === 0
  && fs.readFileSync(path.join(tmp, 'no-slower.txt'), 'utf8') === '');
// A full local run prints the trend itself, so the same rows leave the report as data.
const slowerFile = path.join(tmp, 'slower.txt');
const slowerRun = run('--current', write('slower.json', { a: 'pass', b: 'pass' }),
  '--previous', trendHistory, '--timings', timingsFile, '--slower', slowerFile);
check('the slower checks leave the report as data', slowerRun.status === 0
  && fs.readFileSync(slowerFile, 'utf8').trim() === 'a 18000 10000 80',
  JSON.stringify(fs.readFileSync(slowerFile, 'utf8')));
const steadyFile = path.join(tmp, 'steady-slower.txt');
const steadyRun = run('--current', write('steady.json', { a: 'pass' }), '--slower', steadyFile);
check('a run with nothing slower writes an empty file, so the suite prints no line',
  steadyRun.status === 0 && fs.readFileSync(steadyFile, 'utf8') === '');
const noTimings = run('--current', currentFile, '--timings', path.join(tmp, 'absent-timings.json'));
check('missing timings are a note rather than a failure', noTimings.status === 0
  && /nothing is compared for speed/.test(noTimings.stdout), noTimings.stdout.trim());

// Durations are only comparable within the machine that took them, and the duration gate's own
// entries are measurements rather than checks.
const stamped = addRun({ runs: [] }, { a: 'pass' }, { date: '2026-11-01', machine: MACHINE });
check('a run keeps the machine that took its durations', stamped.runs[0].machine === MACHINE);
check('the machine fingerprint is stable across runs', machineFingerprint() === MACHINE, MACHINE);
check('a check is not compared with a run from another machine', slowerChecks({ runs: [
  { date: '1', timings: { a: 10000 }, machine: 'machine-a' },
  { date: '2', timings: { a: 18000 }, machine: 'machine-b' },
] }).length === 0);
check('a check is compared with runs from the same machine', slowerChecks({ runs: [
  { date: '1', timings: { a: 10000 }, machine: 'machine-a' },
  { date: '2', timings: { a: 18000 }, machine: 'machine-a' },
] }).length === 1);
check('a row from before the machine was recorded is not compared with one that has it',
  slowerChecks({ runs: [
    { date: '1', timings: { a: 10000 } },
    { date: '2', timings: { a: 18000 }, machine: 'machine-a' },
  ] }).length === 0);
const pruned = addRun({ runs: [
  { date: '2026-11-01', results: { a: 'fail' }, timings: { a: 10000 } },
] }, { a: 'pass' }, { date: '2026-11-02', timings: { a: 11000 }, machine: MACHINE });
check('a timing from before the machine was recorded is dropped when a machine-aware run arrives',
  pruned.runs[0].timings === undefined && pruned.runs[0].results.a === 'fail'
    && pruned.runs[1].timings.a === 11000, JSON.stringify(pruned.runs));
const unstamped = addRun({ runs: [{ date: '1', timings: { a: 10000 } }] }, {}, { date: '2' });
check('a run without a machine leaves the kept timings alone',
  unstamped.runs[0].timings.a === 10000);
const gateLedger = flakyChecks({ runs: [
  { results: { 'check-duration-seo-marks': 'fail', seo: 'fail' } },
  { results: { 'check-duration-seo-marks': 'pass', seo: 'pass' } },
  { results: { 'check-duration-seo-marks': 'fail', seo: 'fail' } },
] });
check('a duration-gate entry is never called an intermittent check',
  gateLedger.length === 1 && gateLedger[0].name === 'seo', JSON.stringify(gateLedger));
const otherMachineHistory = write('other-machine.json', { runs: [
  { date: '2026-11-01', results: {}, timings: { a: 10000 }, machine: 'machine-elsewhere' },
] });
const otherMachineReport = run('--current', write('other-current.json', { a: 'pass' }),
  '--previous', otherMachineHistory, '--timings', write('other-timings.json', { a: 18000 }));
check('the report says when the kept runs came from another machine', otherMachineReport.status === 0
  && /recorded on another machine/.test(otherMachineReport.stdout)
  && /nothing is compared for speed/.test(otherMachineReport.stdout),
  otherMachineReport.stdout.trim().split('\n').pop());
const sameMachineHistory = write('same-machine.json', { runs: [
  { date: '2026-11-01', results: {}, timings: { a: 10000 }, machine: MACHINE },
] });
const sameMachineReport = run('--current', write('same-current.json', { a: 'pass' }),
  '--previous', sameMachineHistory, '--timings', write('same-timings.json', { a: 18000 }));
check('a run on the same machine still compares the trend', sameMachineReport.status === 0
  && /`a` took 18\.0s against 10\.0s/.test(sameMachineReport.stdout),
  sameMachineReport.stdout.trim().split('\n').pop());

fs.rmSync(tmp, { recursive: true, force: true });
console.log(ok + '/' + total + ' run history checks pass');
process.exit(ok === total ? 0 : 1);
