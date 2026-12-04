// The scheduled ratchet must be conservative per ceiling: one tight artifact cannot hold the rest
// back, a ceiling that was just lowered is not due again, and a plain run is read-only.
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  budgetCeilings, ceilingLabel, ratchetMaxPerRun, ratchetPlan, ratchetState, ratchetTargetKB,
} from '../scripts/ratchet-rule.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const budgetFile = path.join(ROOT, 'size-budget.json');
const before = fs.readFileSync(budgetFile, 'utf8');
const run = (...args) => execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'ratchet-check.mjs'), ...args], {
  cwd: ROOT, encoding: 'utf8', timeout: 60000,
});

const budget = JSON.parse(before);
const output = run('--slack', '0.01');
check('the check reports the closest ceiling and its ratchet target',
  /closest .* at [\d.]+ KB, ratchet target [\d.]+ KB \(needs a [\d.]+ KB drop\)/.test(output), output.trim());
check('the check says how many ceilings are due', /\d+ ceilings, \d+ due;/.test(output), output.split('\n')[0]);
check('a read-only run never changes the budget', fs.readFileSync(budgetFile, 'utf8') === before);
check('the decision is explicit', /(no ratchet|would lower)/.test(output));

const high = run('--slack', '1000');
check('an unreachable slack never proposes a ratchet', /no ratchet/.test(high), high.trim());

// Coverage is the difference between a ceiling that tightens and one that drifts loose forever:
// the report must count the pages and reference configurations, not only the published files.
const sections = new Set(budgetCeilings(budget).map((entry) => entry.section));
check('every budget section is ratcheted', ['artifacts', 'pages', 'configs'].every((s) => sections.has(s)),
  [...sections].join(', '));
const reported = Number((output.match(/ratchet-check: (\d+) ceilings,/) || [])[1]);
check('the report counts every ceiling in the budget', reported === budgetCeilings(budget).length,
  reported + ' of ' + budgetCeilings(budget).length);

// A wide drift is worked off a few at a time, so its pull request can be reviewed.
const plan = ratchetPlan([
  { name: 'a', kind: 'gzip', due: true, drop: 1 }, { name: 'b', kind: 'gzip', due: true, drop: 3 },
  { name: 'c', kind: 'gzip', due: false, drop: 9 }, { name: 'd', kind: 'gzip', due: true, drop: 2 },
], 2);
check('a ratchet run lowers the ceilings with the most slack first',
  plan.now.map((row) => row.name).join(',') === 'b,d' && plan.later.map((row) => row.name).join(',') === 'a',
  JSON.stringify(plan));
// Two ceilings that would move equally far are still ordered, so the same tree always lowers the
// same ones and an idempotent rerun cannot pick a different pair.
const tied = ratchetPlan([
  { name: 'b', kind: 'gzip', due: true, drop: 1 }, { name: 'a', kind: 'brotli', due: true, drop: 1 },
], 1);
check('equally large drops are ordered by name', tied.now[0].name === 'a' && tied.later[0].name === 'b');
check('the shared label names the section, not just the file',
  ceilingLabel({ section: 'configs', name: 'core', kind: 'gzip' }) === 'config: core gzip'
    && ceilingLabel({ section: 'artifacts', name: 'dist/a.js', kind: 'raw' }) === 'dist/a.js raw');
check('the cap comes from the budget with a default',
  ratchetMaxPerRun({ ratchet: { maxPerRun: 3 } }) === 3 && ratchetMaxPerRun({}) === 10);
const badMax = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'ratchet-check.mjs'), '--max', '0'], { cwd: ROOT, encoding: 'utf8' });
check('a cap of zero is refused', badMax.status === 2 && /--max needs a positive whole number/.test(badMax.stderr),
  'exit ' + badMax.status);
const script = path.join(ROOT, 'scripts', 'ratchet-check.mjs');
const badSlack = spawnSync(process.execPath, [script, '--slack', 'abc'], { cwd: ROOT, encoding: 'utf8' });
check('a non-numeric slack is refused instead of silently meaning zero',
  badSlack.status === 2 && /--slack needs a non-negative KB value/.test(badSlack.stderr),
  'exit ' + badSlack.status + ' ' + badSlack.stderr.trim());
const idleApply = spawnSync(process.execPath, [script, '--apply', '--slack', '1000'], { cwd: ROOT, encoding: 'utf8' });
check('an apply with nothing due leaves the budget alone', idleApply.status === 0
  && /no ratchet/.test(idleApply.stdout) && fs.readFileSync(budgetFile, 'utf8') === before,
'  exit ' + idleApply.status);

// The rule asks the ratchet's own question, so it is idempotent: a ceiling a ratchet just set is not
// due again, while one the build has shrunk well below is. A ratchet leaves exactly the floor, which
// is the room the ceiling check gives the next change (`measured <= ceiling - floor`).
check('a ratchet leaves exactly the floor as headroom',
  ratchetTargetKB({ measuredKB: 40, floor: 0.2 }) === 40.2,
  String(ratchetTargetKB({ measuredKB: 40, floor: 0.2 })));
check('a ceiling a ratchet just set is not due again',
  !ratchetState(budget, { ceiling: 42.7, floor: 0.5, measuredKB: 42.2 }).due);
check('a ceiling the build has shrunk well below is due',
  ratchetState(budget, { ceiling: 50, floor: 0.5, measuredKB: 42.4 }).due);
// The threshold is inclusive and the float rounding in 42.7 + 0.2 must not become 43.0.
check('a drop of exactly the slack is worth a ratchet',
  ratchetState(budget, { ceiling: 43.15, floor: 0.5, measuredKB: 42.4 }).due);
check('a drop just under the slack is not',
  !ratchetState(budget, { ceiling: 43.1, floor: 0.5, measuredKB: 42.4 }).due);
check('a 0.1 KB rounding difference is not worth a ratchet',
  !ratchetState(budget, { ceiling: 43, floor: 0.2, measuredKB: 42.7 }).due);
check('the rule never proposes a ceiling above the measurement',
  !ratchetState(budget, { ceiling: 43, floor: 0.1, measuredKB: 42.95 }).due);

console.log(ok + '/' + total + ' ratchet checks pass');
process.exit(ok === total ? 0 : 1);
