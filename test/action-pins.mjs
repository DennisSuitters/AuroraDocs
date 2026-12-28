// A pinned action is only reviewable when its version comment names the commit's real tag. These
// checks cover the parser, annotated and lightweight tag resolution, and the mismatch message; they
// do not call GitHub. The scheduled workflow runs the live check.
import {
  checkPins, parsePins, pinsInWorkflows, tagCommit,
} from '../scripts/action-pins.mjs';

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + detail : ''));
};
const sha = (n) => String(n).repeat(40).slice(0, 40);
const response = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => '4999' },
  json: async () => body,
});

const sample = [
  'jobs:',
  '  a:',
  '    steps:',
  '      - uses: actions/checkout@' + sha('a') + ' # v1.2.3',
  '      - uses: ./local-action',
  '      - uses: owner/thing@' + sha('b') + ' # main',
  '      - uses: owner/repo/sub/action@' + sha('c') + ' # v2',
].join('\n');
const parsed = parsePins(sample, 'sample.yml');
check('the parser reads every pinned action line including a subpath', parsed.length === 3
  && parsed[0].action === 'actions/checkout' && parsed[0].version === 'v1.2.3'
  && parsed[0].line === 4 && parsed[1].action === 'owner/thing'
  && parsed[2].action === 'owner/repo/sub/action' && parsed[2].version === 'v2', JSON.stringify(parsed));
const allWorkflows = pinsInWorkflows();
const badLabels = allWorkflows.filter((pin) => !/^v\d+(?:\.\d+)*$/.test(pin.version));
check('every workflow pin has a v-prefixed version comment', allWorkflows.length > 0 && badLabels.length === 0,
  badLabels.map((pin) => pin.file + ':' + pin.line + ' ' + pin.version).join(', '));

const good = await checkPins(parsed.slice(0, 1), async () => sha('A'));
check('a pin whose tag resolves to its commit passes', good.problems.length === 0, good.problems.join('; '));
const wrong = await checkPins(parsed.slice(0, 1), async () => sha('b'));
check('a pin whose tag resolves to another commit fails with both values',
  wrong.problems.length === 1 && /says v1\.2\.3 but/.test(wrong.problems[0]) && wrong.problems[0].includes(sha('b')),
  wrong.problems.join('; '));
const badComment = await checkPins(parsed.filter((pin) => pin.version === 'main'), async () => sha('a'));
check('a comment that is not a v-prefixed version fails', badComment.problems.length === 1
  && /not a v-prefixed version/.test(badComment.problems[0]), badComment.problems.join('; '));
const missingTag = await checkPins(parsed.slice(0, 1), async () => { throw new Error('GitHub API 404'); });
check('a missing tag is reported instead of passing', missingTag.problems.length === 1
  && /could not resolve the tag/.test(missingTag.problems[0]), missingTag.problems.join('; '));

const requests = [];
const lightweight = await tagCommit('actions/checkout', 'v7.0.1', {
  token: '',
  fetchImpl: async (url) => {
    requests.push(url);
    return response(200, { object: { sha: sha('c'), type: 'commit' } });
  },
});
check('a lightweight tag resolves to its commit', lightweight === sha('c') && requests.length === 1,
  lightweight + ' ' + requests.length);
const annotatedRequests = [];
const subpathRequests = [];
await tagCommit('github/codeql-action/init', 'v3.28.0', {
  token: '',
  fetchImpl: async (url) => {
    subpathRequests.push(url);
    return response(200, { object: { sha: sha('f'), type: 'commit' } });
  },
});
check('a subpath action asks the repository, not the subfolder, for its tag',
  subpathRequests.length === 1 && subpathRequests[0].includes('/repos/github/codeql-action/git/ref/tags/'),
  subpathRequests.join(', '));
const annotated = await tagCommit('actions/checkout', 'v7.0.1', {
  token: '',
  fetchImpl: async (url) => {
    annotatedRequests.push(url);
    if (url.includes('/git/ref/tags/')) {
      return response(200, { object: { sha: sha('d'), type: 'tag' } });
    }
    return response(200, { object: { sha: sha('e'), type: 'commit' } });
  },
});
check('an annotated tag is followed to its commit', annotated === sha('e') && annotatedRequests.length === 2,
  annotated + ' ' + annotatedRequests.length);
let missingError = '';
try {
  await tagCommit('actions/checkout', 'v9.9.9', {
    token: '', fetchImpl: async () => response(404, {}),
  });
} catch (error) {
  missingError = error.message;
}
check('an API error names the action and status', /GitHub API 404/.test(missingError), missingError);

console.log(ok + '/' + total + ' action pin checks pass');
process.exit(ok === total ? 0 : 1);
