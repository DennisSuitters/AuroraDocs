// `sizes:reconcile` raised a cap on the wrong file once — an overage on an icon transport moved
// `index.d.ts`'s cap — and every gate stayed green, because nothing ran the command. This runs the
// real reconcile in a copy of the tree with the caps doctored low, and checks that each overage
// raises the file that is over: the caps it moves, the history each move records, and the
// `--dry-run` that must write nothing at all.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TOASTS_ROOT } from '../scripts/toasts-project.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// A copied tree has no sibling project; point child builds at the real one.
process.env.AURORA_TOASTS = TOASTS_ROOT;
const REASON = 'the reconcile test proves each cap overage raises its own file';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-caps-'));
try {
  fs.cpSync(ROOT, copy, {
    recursive: true,
    preserveTimestamps: true,
    filter: (src) => !['node_modules', '.git', 'test'].includes(path.relative(ROOT, src).split(path.sep)[0]),
  });
  // Measuring runs the workspace's esbuild, so the copy borrows node_modules instead of carrying it.
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(copy, 'node_modules'),
    process.platform === 'win32' ? 'junction' : 'dir');

  const budgetFile = path.join(copy, 'size-budget.json');
  const saved = JSON.parse(fs.readFileSync(budgetFile, 'utf8'));
  // Every cap kind over at once, so a rule that consults the wrong section cannot pass by accident.
  const CAPPED = [
    { section: 'types', name: 'index.d.ts' },
    { section: 'styles', name: 'examples/options.css' },
    { section: 'icons', name: 'icons/sprite.svg' },
    { section: 'icons', name: 'icons/inline.js' },
  ];
  // A cap that never moved has no history to show, so each one is seeded with an earlier row below
  // the doctored cap: the raise then has to appear in the generated history table as well as in the
  // budget file.
  const SEED = 'the size tooling grows';
  const doctored = JSON.parse(JSON.stringify(saved));
  for (const { section, name } of CAPPED) {
    const rule = section === 'types' ? doctored.types : doctored[section][name];
    rule.maxKB = 1;
    rule.history = [{ date: '2026-01-01', maxKB: 0.5, measured: 0.4, reason: SEED }];
  }
  fs.writeFileSync(budgetFile, JSON.stringify(doctored, null, 2) + '\n');
  // The fixture rewinds every cap, so an announcement about the real file's current cap is stale
  // here. Drop the earlier cap lines; the reconcile appends its own and that is what the run checks.
  const changelogFile = path.join(copy, 'CHANGELOG.md');
  fs.writeFileSync(changelogFile, fs.readFileSync(changelogFile, 'utf8')
    .replace(/^- Size budget: `(?:index\.d\.ts|examples\/options\.css|icons\/sprite\.svg|icons\/inline\.js)` \S+ cap raised to [\d.]+ KB.*(?:\n|$)/gm, ''));

  const script = path.join(copy, 'scripts', 'size-reconcile.mjs');
  const run = (extra) => spawnSync(process.execPath, [script, ...extra, REASON],
    { cwd: copy, encoding: 'utf8', timeout: 120000 });
  const capOf = (section, name) => {
    const current = JSON.parse(fs.readFileSync(budgetFile, 'utf8'));
    return section === 'types' ? current.types.maxKB : current[section][name].maxKB;
  };

  const dry = run(['--dry-run']);
  check('the cap overages are reported by name', dry.status === 0
    && CAPPED.every(({ name }) => dry.stdout.includes('would raise ' + name + ' cap')),
  'exit ' + dry.status + ' ' + (dry.stdout || dry.stderr).split('\n').slice(0, 6).join(' | '));
  check('a dry run raises nothing', CAPPED.every(({ section, name }) => capOf(section, name) === 1));

  const real = run([]);
  check('reconcile raises every cap over its limit', real.status === 0
    && CAPPED.every(({ section, name }) => capOf(section, name) > 1),
  'exit ' + real.status + ' ' + (real.stderr || real.stdout).split('\n').slice(0, 6).join(' | '));

  const budget = JSON.parse(fs.readFileSync(budgetFile, 'utf8'));
  const historyOf = (section, name) => (section === 'types' ? budget.types : budget[section][name]).history || [];
  check('each raise records the cap and the reason in that file\'s own history',
    CAPPED.every(({ section, name }) => {
      const rows = historyOf(section, name);
      const last = rows[rows.length - 1];
      return last && last.maxKB === capOf(section, name) && last.reason === REASON;
    }),
  JSON.stringify(CAPPED.map(({ section, name }) => [name, historyOf(section, name).length])));

  check('the reconcile leaves the ceilings alone',
    budget.artifacts['dist/auroradocs.min.js'].gzip.ceiling === saved.artifacts['dist/auroradocs.min.js'].gzip.ceiling
    && budget.sources['README.md'].raw.ceiling === saved.sources['README.md'].raw.ceiling);
  check('the reason is recorded in each cap history, and CHANGELOG.md is not changed',
    !fs.readFileSync(path.join(copy, 'CHANGELOG.md'), 'utf8').includes(REASON));
  const filesPage = path.join(copy, 'docs', 'FILES.md');
  const documented = fs.existsSync(filesPage) ? fs.readFileSync(filesPage, 'utf8') : '';
  check('the generated size history shows the cap raise',
    /\| `icons\/sprite\.svg` \| maxKB \| \d{4}-\d{2}-\d{2} 0\.5→\d/.test(documented),
    documented ? documented.split('\n').filter((line) => /maxKB/.test(line)).slice(0, 3).join(' | ') : 'no docs/FILES.md');

  // The raise tool only moves a cap up, so a lower row in the recorded history is a hand edit and
  // has to fail the check rather than pass as something the tool did.
  const handEdited = JSON.parse(fs.readFileSync(budgetFile, 'utf8'));
  handEdited.icons['icons/sprite.svg'].history.push({
    date: '2026-12-06', maxKB: 0.4, measured: 0.3, reason: SEED,
  });
  fs.writeFileSync(budgetFile, JSON.stringify(handEdited, null, 2) + '\n');
  const audited = spawnSync(process.execPath, [path.join(copy, 'scripts', 'size-report.mjs'), '--check'],
    { cwd: copy, encoding: 'utf8', timeout: 240000 });
  const auditOut = String(audited.stdout || '') + String(audited.stderr || '');
  check('a cap history that moves down fails the check',
    audited.status !== 0 && /the cap went down from/.test(auditOut),
    auditOut.split('\n').filter((line) => /cap/.test(line)).slice(0, 4).join(' | ') || 'exit ' + audited.status);
} finally {
  fs.rmSync(copy, { recursive: true, force: true });
}

console.log(ok + '/' + total + ' cap reconcile checks pass');
process.exit(ok === total ? 0 : 1);
