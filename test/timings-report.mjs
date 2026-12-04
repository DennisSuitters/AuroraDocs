// The timing report is informational, so the thing to prove is that it names the checks that grew,
// ignores noise, and never turns a slow check into a failed run.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'timings-report.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-timings-'));
const latestFile = path.join(tmp, 'latest.json');
const baselineFile = path.join(tmp, 'baseline.json');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value));
const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: ROOT, encoding: 'utf8' });

write(baselineFile, { quick: 3000, stable: 10000, slow: 20000 });
write(latestFile, { quick: 9000, stable: 10500, slow: 60000, brandnew: 4000 });

const report = run('--latest', latestFile, '--baseline', baselineFile);
check('the report compares two runs and exits successfully', report.status === 0, 'exit ' + report.status);
check('a check that grew beyond the threshold is named with its change',
  /\| `quick` \| 3\.0s \| 9\.0s \| \+200% \|/.test(report.stdout), report.stdout.split('\n').find((l) => l.includes('quick')) || '');
// `stable` is still in the slowest-checks table above; it must not be in the regressions.
const slower = report.stdout.split('**Slower than the previous run**')[1] || '';
check('a check inside the noise is not called slower', slower !== '' && !/`stable`/.test(slower));
check('the slowest checks are listed even without a comparison', /## Check timings/.test(report.stdout)
  && /`slow`/.test(report.stdout));
check('a new check is reported separately from a slower one', /New or newly slow checks/.test(report.stdout)
  && /`brandnew`/.test(report.stdout));

write(latestFile, { quick: 3000 });
const alone = run('--latest', latestFile);
check('without a previous run nothing is called slower', alone.status === 0
  && /no previous run to compare with/.test(alone.stdout), alone.stdout.trim().split('\n').pop());

const missing = run('--latest', path.join(tmp, 'absent.json'));
check('a missing timing file is a note rather than a failure', missing.status === 0
  && /No check timings/.test(missing.stdout), missing.stdout.trim());

// A faster check and a vanished one are information, never a regression.
write(latestFile, { quick: 1500 });
const faster = run('--latest', latestFile, '--baseline', baselineFile);
check('a faster check and a vanished one are reported, not called slower', faster.status === 0
  && !/Slower than the previous run/.test(faster.stdout)
  && /did not this time.*`stable`.*`slow`/.test(faster.stdout), faster.stdout.trim().split('\n').pop());
const absentBaseline = run('--latest', latestFile, '--baseline', path.join(tmp, 'absent.json'));
check('an unreadable baseline is a note rather than a failure', absentBaseline.status === 0
  && /no previous timings at/.test(absentBaseline.stdout), absentBaseline.stdout.trim());

// A flag without its value, or a bad one, is a mistake rather than a silent default.
const noValue = run('--latest', latestFile, '--baseline');
check('a flag with no value is refused', noValue.status === 2 && /--baseline needs a value/.test(noValue.stderr),
  'exit ' + noValue.status);
const badThreshold = run('--latest', latestFile, '--threshold', 'fast');
check('a non-numeric threshold is refused', badThreshold.status === 2
  && /positive percentage/.test(badThreshold.stderr), 'exit ' + badThreshold.status);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(ok + '/' + total + ' timing report checks pass');
process.exit(ok === total ? 0 : 1);
