// `npm run sizes:check` is the gate, so it has to enforce the ceiling-minus-floor rule itself for
// every section, not leave that to test/size-budget.mjs. This runs the real command against a
// doctored copy of the budget: same measurements, ceilings lowered so a source file and a generated
// page are over their limit. The real budget must still pass.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'size-report.mjs');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8'));
const doctored = JSON.parse(JSON.stringify(budget));
doctored.sources['README.md'].raw.ceiling = 1;
doctored.site.pages['docs.html'].htmlKB.ceiling = 1;
doctored.artifacts['dist/auroradocs.min.js'].gzip.ceiling = 1;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-check-'));
const budgetFile = path.join(tmp, 'size-budget.json');
fs.writeFileSync(budgetFile, JSON.stringify(doctored, null, 2));

const run = (env) => spawnSync(process.execPath, [SCRIPT, '--check'], {
  cwd: ROOT, encoding: 'utf8', env: { ...process.env, ...env },
});

const over = run({ AURORA_BUDGET: budgetFile });
check('a doctrine over-budget tree fails the check with the budget exit code', over.status === 4, 'exit ' + over.status);
check('an artifact over its ceiling is reported',
  /dist\/auroradocs\.min\.js gzip is .* over its 1 KB ceiling/.test(over.stderr), over.stderr);
check('a documentation source over its ceiling is reported',
  /source: README\.md raw is .* over its 1 KB ceiling/.test(over.stderr), over.stderr);
check('a generated site page over its ceiling is reported',
  /docs\.html htmlKB is .* over its 1 KB ceiling/.test(over.stderr), over.stderr);
check('the report names the measured size and the floor',
  /measured [\d.]+ KB/.test(over.stderr) && /KB floor/.test(over.stderr), over.stderr);

const clean = run({ AURORA_BUDGET: '' });
check('the real budget still passes, so the gate is not simply always red', clean.status === 0,
  'exit ' + clean.status + ' ' + clean.stderr.split('\n').slice(0, 3).join(' | '));

fs.rmSync(tmp, { recursive: true, force: true });
console.log(ok + '/' + total + ' sizes-check gate checks pass');
process.exit(ok === total ? 0 : 1);
