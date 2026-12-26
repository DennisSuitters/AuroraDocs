// Size tools: core-cost leave-one-out and grouped costs agree, an unknown module is rejected, and
// css-cost covers every section with a positive byte count.
import { coreModules, leaveOneOut, costWithout } from '../scripts/core-cost.mjs';
import { cssCosts } from '../scripts/css-cost.mjs';

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const names = coreModules();
const one = leaveOneOut();
check('leave-one-out lists every core module with a positive cost',
  names.length > 0 && Object.keys(one.modules).length === names.length &&
  names.every((n) => one.modules['js/' + n + '.js'] > 0),
  JSON.stringify({ names: names.length, modules: Object.keys(one.modules).length }));

const grouped = costWithout(['aurora-extras']);
check('costWithout matches the leave-one-out cost for one file',
  grouped === one.modules['js/aurora-extras.js'],
  JSON.stringify({ grouped, expected: one.modules['js/aurora-extras.js'] }));

let bad = '';
try { costWithout(['not-a-module']); } catch (e) { bad = e.message; }
check('costWithout rejects an unknown module', /not a core module/.test(bad), bad);

const css = cssCosts();
const costs = Object.values(css.sections);
check('css-cost covers every section with positive bytes',
  css.total > 0 && costs.length > 1 && costs.every((bytes) => bytes > 0),
  JSON.stringify({ total: css.total, sections: costs.length }));

console.log(ok + '/' + total + ' size tool checks pass');
process.exit(ok === total ? 0 : 1);
