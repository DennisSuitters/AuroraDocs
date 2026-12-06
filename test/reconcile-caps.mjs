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

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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
  const doctored = JSON.parse(JSON.stringify(saved));
  for (const { section, name } of CAPPED) {
    if (section === 'types') doctored.types.maxKB = 1;
    else doctored[section][name].maxKB = 1;
  }
  fs.writeFileSync(budgetFile, JSON.stringify(doctored, null, 2) + '\n');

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
  check('the reason is recorded in CHANGELOG.md',
    fs.readFileSync(path.join(copy, 'CHANGELOG.md'), 'utf8').includes(REASON));
} finally {
  fs.rmSync(copy, { recursive: true, force: true });
}

console.log(ok + '/' + total + ' cap reconcile checks pass');
process.exit(ok === total ? 0 : 1);
