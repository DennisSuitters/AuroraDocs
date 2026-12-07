// The gate between a check and its own timeout decides whether a green suite becomes a red one, so
// its arithmetic is tested rather than trusted: a check exactly at the limit, one just under it, a
// malformed row, and the `never` a shared CI runner asks for.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { timingRows, timingVerdicts } from '../scripts/check-durations.mjs';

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

fs.rmSync(tmp, { recursive: true, force: true });
console.log(ok + '/' + total + ' check duration checks pass');
process.exit(ok === total ? 0 : 1);
