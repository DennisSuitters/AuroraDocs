// The matrix decision was an `if` in the workflow, which has never run here. Every branch of it is
// now a case below, including the ones that must fail rather than quietly run fewer browsers.
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { browsersFor } from '../scripts/browsers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'browsers.mjs');
const MAIN = 'refs/heads/main';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};
const list = (array) => array.join(',');
const cli = (env) => spawnSync(process.execPath, [SCRIPT], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, ...env } });
const output = (run) => (run.stdout.match(/^browsers=(.*)$/m) || [])[1];

check('a push to the default branch runs every engine',
  list(browsersFor({ event: 'push', ref: MAIN, defaultBranch: 'main' })) === 'chromium,firefox,webkit');
check('a push to another branch runs Chromium alone',
  list(browsersFor({ event: 'push', ref: 'refs/heads/topic', defaultBranch: 'main' })) === 'chromium');
check('a tag push runs Chromium alone rather than failing a release',
  list(browsersFor({ event: 'push', ref: 'refs/tags/v1.0.0', defaultBranch: 'main' })) === 'chromium');
check('a pull request runs Chromium alone',
  list(browsersFor({ event: 'pull_request', labels: [] })) === 'chromium');
check('a pull request labelled cross-browser runs every engine',
  list(browsersFor({ event: 'pull_request', labels: ['ci', 'cross-browser'] })) === 'chromium,firefox,webkit');
check('the label is matched without case or padding',
  list(browsersFor({ event: 'pull_request', labels: [' Cross-Browser '] })) === 'chromium,firefox,webkit');
check('a differently named label is not the label',
  list(browsersFor({ event: 'pull_request', labels: ['cross-browsers'] })) === 'chromium');
check('a manual dispatch runs every engine',
  list(browsersFor({ event: 'workflow_dispatch' })) === 'chromium,firefox,webkit');

// The failures matter more than the passes: each one is a workflow mistake that would otherwise
// run less than intended and still look green.
const refuses = (name, args, pattern) => {
  let error = null;
  try {
    browsersFor(args);
  } catch (caught) {
    error = caught;
  }
  check(name, Boolean(error) && pattern.test(error.message), error ? error.message : 'no error');
};
refuses('an event the workflow does not run on is refused', { event: 'schedule' }, /unexpected event "schedule"/);
refuses('an event name that is missing is refused', {}, /unexpected event/);
refuses('a push without a ref is refused', { event: 'push', defaultBranch: 'main' }, /needs a ref/);
refuses('a push without a default branch is refused', { event: 'push', ref: MAIN }, /default branch name/);
refuses('a ref that is neither a branch nor a tag is refused',
  { event: 'push', ref: 'refs/pull/7/merge', defaultBranch: 'main' }, /unexpected ref/);
refuses('labels that are not a list are refused',
  { event: 'pull_request', labels: 'cross-browser' }, /labels must be a list/);

// The command line is what the workflow calls, so its output format is part of the contract.
const push = cli({ EVENT_NAME: 'push', REF: MAIN, DEFAULT_BRANCH: 'main', LABELS: 'null' });
check('the command line prints the matrix GitHub reads', push.status === 0
  && output(push) === '["chromium","firefox","webkit"]', push.stdout.trim());
const pr = cli({ EVENT_NAME: 'pull_request', REF: '', DEFAULT_BRANCH: 'main', LABELS: '["cross-browser"]' });
check('the command line reads the label list GitHub passes', pr.status === 0
  && output(pr) === '["chromium","firefox","webkit"]', pr.stdout.trim());
const plain = cli({ EVENT_NAME: 'pull_request', REF: '', DEFAULT_BRANCH: 'main', LABELS: 'null' });
check('a pull request without labels from the command line runs Chromium', plain.status === 0
  && output(plain) === '["chromium"]', plain.stdout.trim());
const broken = cli({ EVENT_NAME: 'push', REF: 'refs/pull/7/merge', DEFAULT_BRANCH: 'main' });
check('an unexpected combination fails the step with a reason', broken.status === 2
  && /unexpected ref "refs\/pull\/7\/merge"/.test(broken.stderr), broken.stderr.trim());
const malformed = cli({ EVENT_NAME: 'pull_request', LABELS: 'cross-browser' });
check('a malformed label list fails rather than running less', malformed.status === 2
  && /LABELS is not a JSON list/.test(malformed.stderr), malformed.stderr.trim());

console.log(ok + '/' + total + ' browser matrix checks pass');
process.exit(ok === total ? 0 : 1);
