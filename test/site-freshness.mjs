// Only the modes that assert a measurement may rebuild the generated pages. A read-only command
// (`--explain`) must leave the tree alone, `--check` must build stale pages before judging them,
// and a page ceiling may not be moved from a page older than its sources.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'size-report.mjs');
const PAGE = path.join(ROOT, 'docs.html');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};
const run = (args, env = {}) => spawnSync(process.execPath, [SCRIPT, ...args], {
  cwd: ROOT, encoding: 'utf8', env: { ...process.env, ...env },
});

// A page older than its sources, as if README.md had been edited since the last build.
const OLD = new Date('2001-01-01T00:00:00Z');
const ageSite = () => fs.utimesSync(PAGE, OLD, OLD);
const siteAge = () => fs.statSync(PAGE).mtimeMs;

if (!fs.existsSync(PAGE)) {
  console.log('SKIP  page freshness (the documentation has not been built; run npm run docs)');
  process.exit(0);
}

ageSite();
const before = siteAge();
const explain = run(['--explain']);
check('--explain does not rebuild the generated pages', siteAge() === before,
  'mtime moved from ' + before + ' to ' + siteAge());
check('--explain still works on a stale page', explain.status === 0, 'exit ' + explain.status);

const report = run([]);
check('the report says the pages are stale rather than rebuilding them',
  /is older than/.test(report.stdout) && siteAge() === before,
  'exit ' + report.status + ' ' + report.stdout.split('\n').slice(0, 2).join(' | '));

const checkRun = run(['--check']);
check('--check rebuilds stale pages before judging them', siteAge() > before,
  'mtime still ' + new Date(siteAge()).toISOString());
check('--check passes once the pages are fresh', checkRun.status === 0,
  'exit ' + checkRun.status + ' ' + checkRun.stderr.split('\n').slice(0, 4).join(' | '));

// Moving a site ceiling from a stale page is refused, and nothing is written: the budget under test
// is a temporary copy.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-fresh-'));
const budgetFile = path.join(tmp, 'size-budget.json');
const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8'));
fs.writeFileSync(budgetFile, JSON.stringify(budget, null, 2));
ageSite();
const beforeRaise = JSON.parse(fs.readFileSync(budgetFile, 'utf8')).site.pages['docs.html'].htmlKB.ceiling;
const raise = run(['--raise', 'docs.html', 'htmlKB', String(beforeRaise + 1), 'test reason'], { AURORA_BUDGET: budgetFile });
check('a site ceiling cannot be raised from a stale page', raise.status === 2 && /older than/.test(raise.stderr),
  'exit ' + raise.status + ' ' + raise.stderr.split('\n')[0]);
check('the refused raise writes nothing',
  JSON.parse(fs.readFileSync(budgetFile, 'utf8')).site.pages['docs.html'].htmlKB.ceiling === beforeRaise);

// Leave the tree fresh for whatever runs after this test, without another full measurement.
execFileSync(process.execPath, ['build-docs.mjs'], { cwd: ROOT, stdio: 'pipe' });
check('the tree is left fresh for the next check', siteAge() > before);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(ok + '/' + total + ' page freshness checks pass');
process.exit(ok === total ? 0 : 1);
