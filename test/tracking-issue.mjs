// A scheduled failure has to become one issue somebody owns, updated while it keeps failing and
// closed when a run passes — without fighting a person who opened, or deliberately reopened, an
// issue. `gh` is stubbed, so this checks the decisions rather than the GitHub connection.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'track-issue.sh');
const TITLE = 'Scheduled size-latest run is failing';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-track-'));
const log = path.join(tmp, 'gh.log');
const body = path.join(tmp, 'body.md');
const copy = path.join(tmp, 'body-copy.md');
fs.writeFileSync(body, 'The report body.\n');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

// `gh issue list --jq` is emulated: print the number only when this issue carries the marker.
// `gh api --jq` prints GH_REOPEN when set. Every call is appended to GH_LOG.
const gh = path.join(tmp, 'gh');
fs.writeFileSync(gh, [
  '#!/usr/bin/env bash',
  'first=$1; second=$2',
  'printf "%s\\n" "$*" >> "$GH_LOG"',
  'all="$*"',
  'while [ $# -gt 0 ]; do',
  '  if [ "$1" = "--body-file" ]; then cp "$2" "$GH_BODY_COPY"; fi',
  '  shift',
  'done',
  'if [ "$first $second" = "issue list" ] && [ "${GH_SEARCH_EMPTY:-}" = true ] && echo "$all" | grep -q -- "--search"; then exit 0; fi',
  'if [ "$first $second" = "issue list" ] && [ -n "${GH_NUMBER:-}" ] && [ "${GH_MATCH:-true}" = true ]; then',
  '  printf "%s\\n" "$GH_NUMBER"',
  'fi',
  'if [ "$first" = api ] && [ -n "${GH_REOPEN:-}" ]; then printf "%s\\n" "$GH_REOPEN"; fi',
  'exit 0',
  '',
].join('\n'), { mode: 0o755 });

const run = (mode, number = '', env = {}) => {
  fs.rmSync(log, { force: true });
  fs.rmSync(copy, { force: true });
  const result = spawnSync('bash', [SCRIPT, mode, TITLE, mode === 'fail' ? body : ''], {
    env: {
      ...process.env,
      PATH: tmp + ':' + process.env.PATH,
      GH_LOG: log,
      GH_NUMBER: number,
      GH_BODY_COPY: copy,
      GITHUB_SERVER_URL: 'https://example.test',
      GITHUB_REPOSITORY: 'acme/docs',
      GITHUB_RUN_ID: '42',
      ...env,
    },
    encoding: 'utf8',
  });
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n') : [];
  const sent = fs.existsSync(copy) ? fs.readFileSync(copy, 'utf8') : '';
  return { status: result.status, calls, sent, stderr: result.stderr };
};

const created = run('fail');
check('a failure with no issue opens one with the report',
  created.status === 0 && created.calls.some((call) => /^issue create --title .* --body-file .+ --label ci-tracking$/.test(call)),
  created.calls.join(' | '));
check('the new issue is labelled and carries the marker',
  created.calls.some((call) => call.startsWith('label create ci-tracking'))
    && created.sent.includes('<!-- aurora-track -->'), created.sent.split('\n')[0]);
check('the search matches on the title and the marker, not the title alone',
  created.calls.some((call) => call.startsWith('issue list') && call.includes('select(.title ==')
    && call.includes('contains("<!-- aurora-track -->")')),
  created.calls.find((call) => call.startsWith('issue list')));
check('the lookup asks GitHub to search the title rather than paging the tracker',
  created.calls.some((call) => call.startsWith('issue list') && call.includes('--search') && call.includes('in:title')),
  created.calls.find((call) => call.startsWith('issue list')));

// A repository with more open issues than any page uses search; when search misses (fuzzy match,
// punctuation) the fallback still finds the issue instead of opening a duplicate.
const fallback = run('fail', '7', { GH_SEARCH_EMPTY: 'true' });
const listCalls = fallback.calls.filter((call) => call.startsWith('issue list'));
check('a search that finds nothing falls back to the open list',
  listCalls.length === 2 && listCalls.some((call) => call.includes('--search'))
    && listCalls.some((call) => !call.includes('--search')),
  listCalls.join(' | '));
check('the fallback still updates the issue instead of opening another',
  fallback.status === 0 && fallback.calls.some((call) => /^issue edit 7 /.test(call))
    && !fallback.calls.some((call) => call.startsWith('issue create')), fallback.calls.join(' | '));

const updated = run('fail', '7');
check('a failure with an open issue replaces its body',
  updated.status === 0 && updated.calls.some((call) => /^issue edit 7 --body-file .+$/.test(call)),
  updated.calls.join(' | '));
check('a second failure does not open another issue',
  !updated.calls.some((call) => call.startsWith('issue create')), updated.calls.join(' | '));

const closed = run('pass', '7');
check('a passing run closes the issue with the run link',
  closed.status === 0 && closed.calls.some((call) => call.startsWith('issue close 7 --comment ')
    && call.includes('https://example.test/acme/docs/actions/runs/42')), closed.calls.join(' | '));
check('the reopen check reads every timeline page',
  closed.calls.some((call) => call.startsWith('api --paginate repos/acme/docs/issues/7/timeline')), closed.calls.join(' | '));

const quiet = run('pass');
check('a passing run with no issue touches nothing', quiet.status === 0
  && !quiet.calls.some((call) => call.startsWith('issue create') || call.startsWith('issue close')),
  quiet.calls.join(' | '));

// A person opened an issue with the same title: without the marker it is not the bot's.
const human = run('pass', '9', { GH_MATCH: 'false' });
check('a passing run leaves an issue without the marker alone', human.status === 0
  && !human.calls.some((call) => call.startsWith('issue edit') || call.startsWith('issue close')),
  human.calls.join(' | '));

// The bot's issue, reopened by a person: say it passes, but do not take it back.
const reopened = run('pass', '7', { GH_REOPEN: 'User' });
check('a passing run does not close an issue a person reopened',
  reopened.status === 0 && !reopened.calls.some((call) => call.startsWith('issue close'))
    && reopened.calls.some((call) => call.startsWith('issue comment 7 --body ')), reopened.calls.join(' | '));

const botReopened = run('pass', '7', { GH_REOPEN: 'Bot' });
check('a reopening by the bot still closes', botReopened.status === 0
  && botReopened.calls.some((call) => call.startsWith('issue close 7 --comment ')), botReopened.calls.join(' | '));

const invalid = spawnSync('bash', [SCRIPT, 'maybe', TITLE], { encoding: 'utf8' });
check('an unknown mode is a usage error', invalid.status === 2, 'exit ' + invalid.status);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(ok + '/' + total + ' tracking issue checks pass');
process.exit(ok === total ? 0 : 1);
