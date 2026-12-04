// The feature-cost tool must keep naming every core file, and its numbers must be usable: each
// file costs something, the parts are in the same order of magnitude as the whole, and an ad-hoc
// group costs less than the full core. This guards the tool rather than a size budget.
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { coreModules } from '../scripts/core-cost.mjs';
import { kb } from '../scripts/compressed-size.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};
const run = (...args) => JSON.parse(execFileSync(process.execPath,
  [path.join(ROOT, 'scripts', 'feature-cost.mjs'), ...args], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }));

const modules = coreModules();
const data = run('--json');
check('the tool reports every core file', Object.keys(data.modules).length === modules.length,
  Object.keys(data.modules).length + ' of ' + modules.length);
check('every core file has a positive compressed cost', modules.every((n) => data.modules['js/' + n + '.js'] > 0),
  modules.filter((n) => !(data.modules['js/' + n + '.js'] > 0)).join(', '));
const sum = Object.values(data.modules).reduce((a, b) => a + b, 0);
check('the parts are the same order of magnitude as the whole', sum > data.total * 0.8 && sum < data.total * 2.5,
  'parts ' + kb(sum) + ' KB, whole ' + kb(data.total) + ' KB');

const group = run('--json', '--without', 'aurora-tables,aurora-col-resize');
check('an ad-hoc group reports a plausible saving', group.bytes > 0 && group.bytes < data.total,
  'tables save ' + kb(group.bytes) + ' KB of ' + kb(data.total) + ' KB');

const groups = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'feature-cost.mjs'), '--features'], { encoding: 'utf8' })
  .trim().split('\n')
  .map((line) => ({ name: line.split(/\s+/)[0], files: [...line.matchAll(/([\w-]+)\.js/g)].map((m) => m[1]) }));
const covered = groups.flatMap((g) => g.files);
check('the named feature groups cover every core module exactly once',
  modules.every((n) => covered.filter((f) => f === n).length === 1),
  groups.map((g) => g.name + ':' + g.files.length).join(' '));
const feature = run('--json', '--feature', 'tables');
check('a feature group prices its files together', feature.bytes > 0 && feature.bytes === group.bytes,
  'tables ' + kb(feature.bytes));

console.log(ok + '/' + total + ' feature-cost checks pass');
process.exit(ok === total ? 0 : 1);
