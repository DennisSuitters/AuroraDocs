// The gate between a check and its own timeout decides whether a green suite becomes a red one, so
// its arithmetic is tested rather than trusted: a check exactly at the limit, one just under it, a
// malformed row, and the `never` a shared CI runner asks for.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { raisedLimit, suiteCheck, summaryMarkdown, timingRows, timingVerdicts } from '../scripts/check-durations.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'check-durations.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-check-durations-'));
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};
const write = (name, text) => {
  const file = path.join(tmp, name);
  fs.writeFileSync(file, text);
  return file;
};
const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: ROOT, encoding: 'utf8' });

const rows = timingRows('1200 fast 150\n90000 slow 150\n\n');
check('the suite\'s rows are read as a duration, a name and a limit',
  rows.length === 2 && rows[1].name === 'slow' && rows[1].ms === 90000 && rows[1].limit === 150,
  JSON.stringify(rows));

check('a row without a limit is not a timing', timingRows('1200 fast\n').length === 0);
check('a duration that is not a number is ignored', timingRows('oops fast 150\n1200 fast soon\n').length === 0);

const near = timingVerdicts([{ ms: 136000, name: 'nearly', limit: 150 }]);
check('a check at 90% of its limit fails', near.fails.length === 1 && near.fails[0].name === 'nearly');
check('a check at 89% does not fail',
  timingVerdicts([{ ms: 133500, name: 'nearly', limit: 150 }]).fails.length === 0);
const warned = timingVerdicts([{ ms: 97500, name: 'creeping', limit: 150 }]);
check('a check at 65% is noted without failing',
  warned.warns.length === 1 && warned.fails.length === 0, JSON.stringify(warned));
check('a check at 59% is quiet',
  timingVerdicts([{ ms: 88500, name: 'fine', limit: 150 }]).warns.length === 0);
check('a limit of zero says nothing rather than dividing by it',
  timingVerdicts([{ ms: 1000, name: 'odd', limit: 0 }]).fails.length === 0);

const never = timingVerdicts([{ ms: 149000, name: 'shared-runner', limit: 150 }], { failAt: Infinity });
check('"never" reports a check at its limit without failing it',
  never.fails.length === 0 && never.warns.length === 1, JSON.stringify(never));

const failing = write('timings', '136000 nearly 150\n90000 creeping 150\n1000 fast 150\n');
const results = path.join(tmp, 'results');
const failed = run('--timings', failing, '--results', results);
check('the command names the check that used too much of its limit',
  failed.status === 1 && /FAIL {2}check-duration {2}nearly used 136\.0s of its 150s limit/.test(failed.stdout),
  failed.stdout.trim());
check('the near miss is a note, not a failure', /note: creeping/.test(failed.stdout));
check('the failure is written where the suite counts it',
  fs.readFileSync(results, 'utf8') === 'fail check-duration-nearly\n',
  JSON.stringify(fs.readFileSync(results, 'utf8')));
const cleanFile = write('clean-timings', '1000 fast 150\n');
const cleanResults = path.join(tmp, 'clean-results');
const cleanRun = run('--timings', cleanFile, '--results', cleanResults);
check('a comfortable run exits clean and writes nothing',
  cleanRun.status === 0 && !fs.existsSync(cleanResults), cleanRun.stdout.trim());
const loosened = run('--timings', failing, '--fail', '0.95');
check('--fail moves where the failure starts', loosened.status === 0 && /note: nearly/.test(loosened.stdout),
  loosened.stdout.trim());
check('the environment can make the gate report only',
  spawnSync(process.execPath, [SCRIPT, '--timings', failing], {
    cwd: ROOT, encoding: 'utf8', env: { ...process.env, CHECK_DURATION_FAIL: 'never' },
  }).status === 0);
const missing = run('--timings', path.join(tmp, 'absent'));
check('missing timings are a note rather than a failure',
  missing.status === 0 && /no timings/.test(missing.stdout), missing.stdout.trim());
check('a flag without a value is refused', run('--timings').status === 2);
check('an unknown option is refused rather than ignored',
  run('--timings', failing, '--bogus').status === 2);

// CI's step summary is where a check near its limit has to be seen; a note inside a 250-check log
// is not. The same verdicts render as a table, and a quiet run says so in one line.
const summaryFile = write('summary-timings', '136000 nearly 150\n97500 creeping 150\n1000 fast 150\n');
const summary = run('--timings', summaryFile, '--fail', 'never', '--summary');
check('the summary renders the checks near their limits as a table', summary.status === 0
  && /^## Checks near their limits$/m.test(summary.stdout)
  && /\| Check \| Time \| Limit \| Used \|/.test(summary.stdout)
  && /^\| `nearly` \| 136\.0s \| 150s \| 91% \|$/m.test(summary.stdout)
  && /^\| `creeping` \| 97\.5s \| 150s \| 65% \|$/m.test(summary.stdout),
  summary.stdout.trim().split('\n')[0]);
check('the summary still exits 1 when a check is over the failure line',
  run('--timings', failing, '--summary').status === 1);
check('the summary says nothing is near a limit when all checks are comfortable',
  run('--timings', cleanFile, '--summary').stdout.trim() === 'No check is near its own timeout.');
const missingSummary = run('--timings', path.join(tmp, 'absent-summary'), '--summary');
check('a missing timings file is one markdown-safe note', missingSummary.status === 0
  && /no timings/.test(missingSummary.stdout) && !/##/.test(missingSummary.stdout),
  missingSummary.stdout.trim());

// A raise has to come from a measured run and keep its reason beside the check, or the limit is a
// number someone edited until the red went away.
check('a raise rounds up to 50 s steps at least 1.5x the measurement',
  raisedLimit(140000) === 250 && raisedLimit(102300) === 200 && raisedLimit(1000) === 50,
  [raisedLimit(140000), raisedLimit(102300), raisedLimit(1000)].join(', '));
const suiteBody = ['run fast            node fast.mjs', '# keep this note',
  'run slow            node slow.mjs', 'run_slow heavy      node heavy.mjs',
  'run untimed         node untimed.mjs', ''].join('\n');
const parsedSuite = suiteCheck(suiteBody, 'slow');
check('the suite line names the limit the check runs under',
  parsedSuite && parsedSuite.limit === 150 && parsedSuite.index === 2, JSON.stringify(parsedSuite));
check('a raised check is read from its own launch line',
  suiteCheck('launch 250 slow node slow.mjs\n', 'slow')?.limit === 250);

const raiseTimings = write('raise-timings', '140000 slow 150\n102300 heavy 400\n1000 fast 150\n');
const reason = 'the saved-link picker now measures its own dialog';
const suiteFile = write('suite.sh', suiteBody);
const raised = run('--timings', raiseTimings, '--raise', 'slow', '--reason', reason, '--suite', suiteFile);
check('a raise prints the changelog sentence', raised.status === 0
  && raised.stdout.trim() === '- `slow` check limit raised to 250s from 150s (measured 140.0s): ' + reason + '.',
  raised.stdout.trim());
const raisedSuite = fs.readFileSync(suiteFile, 'utf8');
check('the raised line spells out its limit', /^launch 250 slow\s+node slow\.mjs$/m.test(raisedSuite), raisedSuite);
check('the reason sits directly above the check it moved', raisedSuite.includes(
  '# slow raised to 250s from 150s: ' + reason + '.\nlaunch 250 slow'));
check('the rest of the suite is left as it was', raisedSuite.includes('# keep this note')
  && raisedSuite.includes('run fast            node fast.mjs')
  && raisedSuite.includes('run_slow heavy      node heavy.mjs'));

const againTimings = write('raise-again-timings', '240000 slow 250\n');
const again = run('--timings', againTimings, '--raise', 'slow', '--reason', reason, '--suite', suiteFile);
const againSuite = fs.readFileSync(suiteFile, 'utf8');
check('a second raise moves the same check and replaces its note', again.status === 0
  && (againSuite.match(/^# slow raised to /gm) || []).length === 1
  && /^launch 400 slow/m.test(againSuite), againSuite);

const untouched = (arguments_) => {
  const file = write('suite-untouched.sh', suiteBody);
  const before = fs.readFileSync(file, 'utf8');
  const result = run('--timings', raiseTimings, '--suite', file, ...arguments_);
  return { status: result.status, stderr: result.stderr, unchanged: fs.readFileSync(file, 'utf8') === before };
};
const unknownCheck = untouched(['--raise', 'absent', '--reason', reason]);
check('a raise refuses a check the suite does not run', unknownCheck.status === 2
  && /not a check/.test(unknownCheck.stderr) && unknownCheck.unchanged, unknownCheck.stderr.split('\n')[0]);
const aloneFile = write('suite-alone.sh', 'run_alone fm-backend node fm-backend.mjs\n');
const aloneRun = run('--timings', write('alone-timings', '140000 fm-backend 150\n'),
  '--raise', 'fm-backend', '--reason', reason, '--suite', aloneFile);
check('a raise refuses a fixed-port check, whose limit lives in its wrapper',
  aloneRun.status === 2 && /run_alone/.test(aloneRun.stderr)
    && fs.readFileSync(aloneFile, 'utf8').trim() === 'run_alone fm-backend node fm-backend.mjs',
  aloneRun.stderr.split('\n')[0]);
const noTiming = untouched(['--raise', 'untimed', '--reason', reason]);
check('a raise refuses a check with no measured run', noTiming.status === 2
  && /no recorded timing/.test(noTiming.stderr) && noTiming.unchanged, noTiming.stderr.split('\n')[0]);
const shortReason = untouched(['--raise', 'slow', '--reason', 'too short']);
check('a raise refuses a reason that says nothing', shortReason.status === 2
  && /at least 10/.test(shortReason.stderr) && shortReason.unchanged, shortReason.stderr.split('\n')[0]);
const noReason = untouched(['--raise', 'slow']);
check('a raise without a reason is refused', noReason.status === 2 && noReason.unchanged);
const comfortable = untouched(['--raise', 'fast', '--reason', reason]);
check('a raise refuses a check that still has room', comfortable.status === 2
  && /no raise is needed/.test(comfortable.stderr) && comfortable.unchanged,
  comfortable.stderr.split('\n')[0]);
const unmeasured = run('--timings', path.join(tmp, 'absent-raise'), '--raise', 'slow',
  '--reason', reason, '--suite', suiteFile);
check('a raise with no timings file at all is refused rather than noted', unmeasured.status === 2
  && /no recorded timings/.test(unmeasured.stderr), unmeasured.stderr.split('\n')[0]);
check('summaryMarkdown names a failing check too', /`nearly`/.test(summaryMarkdown([] ,
  [{ ms: 136000, name: 'nearly', limit: 150, pct: 0.906 }])));

fs.rmSync(tmp, { recursive: true, force: true });
console.log(ok + '/' + total + ' check duration checks pass');
process.exit(ok === total ? 0 : 1);
