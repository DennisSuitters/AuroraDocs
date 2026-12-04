// The aggregate plugin cap hides a single plugin doubling, so growth against the baseline is
// checked per plugin. The limit is inclusive of nothing: exactly the limit passes, one byte over
// fails.
import { pluginGrowthProblems } from '../scripts/plugin-growth.mjs';

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + detail : ''));
};

const baseline = { 'a.js': { minified: 3000 }, 'b.js': { minified: 9000 } };
const plugins = [
  { file: 'a.js', minified: 3000 + 2048 },
  { file: 'b.js', minified: 9000 },
  { file: 'new.js', minified: 50000 },
];

check('growth exactly at the limit passes', pluginGrowthProblems(plugins, baseline, 2).length === 0,
  pluginGrowthProblems(plugins, baseline, 2).join(' | '));
const over = pluginGrowthProblems([{ file: 'a.js', minified: 3000 + 2049 }], baseline, 2);
check('one byte over the limit fails', over.length === 1 && /a\.js grew 2\.0 KB/.test(over[0]), over[0]);
check('a plugin with no baseline entry is not judged',
  pluginGrowthProblems([{ file: 'new.js', minified: 99999 }], baseline, 2).length === 0);
check('a shrinking plugin is never a problem',
  pluginGrowthProblems([{ file: 'a.js', minified: 10 }], baseline, 2).length === 0);
check('the message says how to record an accepted change', /sizes:write/.test(over[0] || ''));
check('a missing baseline is not growth',
  pluginGrowthProblems([{ file: 'a.js', minified: 99999 }], undefined, 2).length === 0);

console.log(ok + '/' + total + ' plugin growth checks pass');
process.exit(ok === total ? 0 : 1);
