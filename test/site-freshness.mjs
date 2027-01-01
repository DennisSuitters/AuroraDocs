// Only the modes that assert a measurement may rebuild the generated pages. A read-only command
// (`--explain`) must leave the tree alone, `--check` must build stale pages before judging them,
// and a page ceiling may not be moved from a page older than its sources. A raise writes no
// changelog line, so the copy-based check below proves that the changelog stays untouched. The copy
// is a throwaway: the real CHANGELOG.md and pages never move.
//
// The page is themed from its Markdown source, not only from build-docs.mjs: that is the mapping
// the old hand-written list missed for most pages, and this is the check that notices it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TOASTS_ROOT } from '../scripts/toasts-project.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// A copied tree has no sibling project; point child builds at the real one.
process.env.AURORA_TOASTS = TOASTS_ROOT;
const SCRIPT = path.join(ROOT, 'scripts', 'size-report.mjs');
const PAGE = path.join(ROOT, 'theming.html');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};
const run = (args, env = {}) => spawnSync(process.execPath, [SCRIPT, ...args], {
  cwd: ROOT, encoding: 'utf8', env: { ...process.env, ...env },
});

// A page older than its sources, as if docs/THEMING.md had been edited since the last build.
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
  /theming\.html is older than .*docs\/THEMING\.md/.test(report.stdout) && siteAge() === before,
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

// A raise keeps its reason in the budget history and writes no changelog line. The page it raises
// must still be current, and the move must leave CHANGELOG.md untouched. Exercise both in a copy of
// the tree so the real changelog and pages are never touched by this test.
const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-raise-'));
fs.cpSync(ROOT, copy, {
  recursive: true,
  preserveTimestamps: true,
  filter: (src) => !['node_modules', '.git', 'test'].includes(path.relative(ROOT, src).split(path.sep)[0]),
});
// Measuring runs the workspace's esbuild, so the copy borrows node_modules instead of carrying it.
fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(copy, 'node_modules'),
  process.platform === 'win32' ? 'junction' : 'dir');
const copyScript = path.join(copy, 'scripts', 'size-report.mjs');
const copyPage = path.join(copy, 'changelog.html');
const copyChangelog = path.join(copy, 'CHANGELOG.md');
const copyBudget = path.join(copy, 'size-budget.json');
const stat = (file) => fs.statSync(file).mtimeMs;
const ceilingOf = () => JSON.parse(fs.readFileSync(copyBudget, 'utf8')).site.pages['changelog.html'].htmlKB.ceiling;
const raiseCopy = (ceiling) => spawnSync(process.execPath,
  [copyScript, '--raise', 'changelog.html', 'htmlKB', String(ceiling), 'the page raise leaves the changelog alone'],
  { cwd: copy, encoding: 'utf8', env: { ...process.env, AURORA_BUDGET: '' } });
// The live ceiling sits inside a kilobyte of the page, so the copy gets a paragraph of its own: the
// room the raise needs is then unambiguous, and the check measures the guard rather than today's
// headroom. The paragraph goes into the newest release, because older releases now render on their
// own pages and the root changelog page carries only the newest one.
const copyText = fs.readFileSync(copyChangelog, 'utf8');
const newest = /^## .*$/m.exec(copyText);
const insertAt = newest ? newest.index + newest[0].length : copyText.length;
fs.writeFileSync(copyChangelog, copyText.slice(0, insertAt) + '\n\n'
  + 'The page raise stays out of the changelog and measures the page on disk.\n'.repeat(36)
  + copyText.slice(insertAt));
execFileSync(process.execPath, [path.join(copy, 'build-docs.mjs')], { cwd: copy, stdio: 'pipe' });
check('the changelog page is current before the raise', stat(copyPage) >= stat(copyChangelog));

const startCeiling = ceilingOf();
const successCeiling = Math.round((startCeiling + 1) * 10) / 10;
const changelogBefore = fs.readFileSync(copyChangelog);
const raised = raiseCopy(successCeiling);
check('a current page ceiling is raised',
  raised.status === 0, 'exit ' + raised.status + ' ' + (raised.stderr || raised.stdout).split('\n')[0]);
check('the raise writes no line into CHANGELOG.md',
  fs.readFileSync(copyChangelog).equals(changelogBefore));
check('the raised ceiling is recorded in the budget', ceilingOf() === successCeiling,
  'ceiling is ' + ceilingOf() + ' KB');

// A ceiling beyond the measurement room is still refused, and the refusal changes nothing.
const keptPage = fs.readFileSync(copyPage);
const refused = raiseCopy(startCeiling + 100);
check('a raise beyond the measurement room is still refused',
  refused.status === 2 && /more than its floor and 1 KB above the measured/.test(refused.stderr),
  'exit ' + refused.status + ' ' + refused.stderr.split('\n')[0]);
check('the refused raise leaves CHANGELOG.md exactly as it found it',
  fs.readFileSync(copyChangelog).equals(changelogBefore));
check('the refused raise leaves the page exactly as it found it',
  fs.readFileSync(copyPage).equals(keptPage));
check('the refused raise leaves the budget ceiling alone', ceilingOf() === successCeiling,
  'ceiling is ' + ceilingOf() + ' KB');
fs.rmSync(copy, { recursive: true, force: true });

// Leave the tree fresh for whatever runs after this test, without another full measurement.
execFileSync(process.execPath, ['build-docs.mjs'], { cwd: ROOT, stdio: 'pipe' });
check('the tree is left fresh for the next check', siteAge() > before);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(ok + '/' + total + ' page freshness checks pass');
process.exit(ok === total ? 0 : 1);
