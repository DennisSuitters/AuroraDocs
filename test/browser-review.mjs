// The scheduled Playwright review must compare versions by number (1.10.0 is newer than 1.9.0),
// print the exact upgrade commands when a review is due, and never need the network in this test.
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { compareVersions, pinnedPlaywright, review } from '../scripts/browser-review.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'browser-review.mjs');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + detail : ''));
};

check('versions compare numerically', compareVersions('1.10.0', '1.9.0') === 1
  && compareVersions('1.9.0', '1.10.0') === -1 && compareVersions('1.65.0', '1.65.0') === 0);
const current = review({ pinned: '1.65.0', latest: '1.65.0' });
check('the same version is current', current.due === false && /is current/.test(current.text), current.text);
const older = review({ pinned: '1.65.0', latest: '1.64.0' });
check('an older npm release does not ask for a downgrade', older.due === false, older.text);
const due = review({ pinned: '1.65.0', latest: '1.66.0' });
check('a newer release asks for a review with exact commands', due.due === true
  && /playwright-core 1\.65\.0 is behind npm latest 1\.66\.0/.test(due.text)
  && due.text.includes('npm install --save-dev --save-exact playwright-core@1.66.0')
  && due.text.includes('npm test') && due.text.includes('AD_BROWSER=firefox') && due.text.includes('AD_BROWSER=webkit'),
  due.text);
let bad = '';
try { review({ pinned: '1.65.0', latest: 'not-a-version' }); } catch (error) { bad = error.message; }
check('an invalid latest version is refused', /not an x\.y\.z version/.test(bad), bad);

const pinned = pinnedPlaywright();
check('package.json pins playwright-core to an exact x.y.z version', /^\d+\.\d+\.\d+$/.test(pinned), pinned);
const run = (args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: ROOT, encoding: 'utf8' });
const currentRun = run(['--latest', pinned]);
check('the CLI passes when the pinned version is the latest', currentRun.status === 0
  && /is current/.test(currentRun.stdout), currentRun.stdout + currentRun.stderr);
const dueRun = run(['--latest', '99.0.0']);
check('the CLI exits 1 when a review is due and prints the upgrade command', dueRun.status === 1
  && dueRun.stdout.includes('playwright-core@99.0.0'), dueRun.stdout + dueRun.stderr);
const badRun = run(['--latest', 'nope']);
check('the CLI exits 2 for an invalid version', badRun.status === 2 && /not an x\.y\.z version/.test(badRun.stderr),
  badRun.stderr);
const missingRun = run(['--latest']);
check('the CLI exits 2 when --latest has no value', missingRun.status === 2 && /--latest needs a version/.test(missingRun.stderr),
  missingRun.stderr);

console.log(ok + '/' + total + ' browser review checks pass');
process.exit(ok === total ? 0 : 1);
