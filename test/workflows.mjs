// The workflows cannot be executed here, so their wiring is checked structurally instead: every
// file parses, every action is pinned to a commit, every job says where it runs, every workflow
// declares the token permissions it uses, and every artifact a job downloads is uploaded by a job
// in the same workflow. PyYAML ships with the runner image; without it this is a local skip.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, '.github', 'workflows');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const files = fs.readdirSync(DIR).filter((file) => /\.ya?ml$/.test(file)).sort();
const py = `
import json, sys, yaml
out = []
for f in sys.argv[1:]:
    with open(f) as handle:
        out.append({"file": f, "doc": yaml.safe_load(handle)})
print(json.dumps(out))
`;
const parsed = spawnSync('python3', ['-c', py, ...files.map((file) => path.join(DIR, file))], { encoding: 'utf8' });
if (parsed.status !== 0 || !parsed.stdout) {
  const missing = /No module named 'yaml'/.test(parsed.stderr || '');
  if (!process.env.CI) {
    console.log('SKIP  workflows (PyYAML is not installed locally; CI installs it)');
    console.log('0/0 workflow checks pass');
    process.exit(0);
  }
  check('every workflow parses as YAML', false, (parsed.stderr || 'python3 failed').split('\n')[0]);
  if (missing) console.error('workflows: install PyYAML (python3 -m pip install pyyaml)');
  console.log(ok + '/' + total + ' workflow checks pass');
  process.exit(1);
}

const documents = JSON.parse(parsed.stdout);
check('every workflow file parses as YAML', documents.length === files.length, files.length + ' files');

// PyYAML reads an unquoted `on:` as the boolean true, which JSON turns into the key "true".
const asMap = (doc, key) => (doc && typeof doc === 'object' ? doc[key] ?? doc['true'] : undefined);
const jobsOf = (doc) => Object.entries(doc.jobs || {});

for (const { file, doc } of documents) {
  const name = file;
  const triggers = asMap(doc, 'on');
  check(name + ' has a trigger', Boolean(triggers), typeof triggers === 'object' ? Object.keys(triggers).join(', ') : String(triggers));
  const permissions = doc.permissions || {};
  check(name + ' declares token permissions', Object.keys(permissions).length > 0,
    Object.keys(permissions).join(', ') || 'none');

  const jobs = jobsOf(doc);
  check(name + ' has at least one job', jobs.length > 0, jobs.length + ' jobs');
  const missingRunner = jobs.filter(([, job]) => !job?.['runs-on']).map(([id]) => id);
  check(name + ' gives every job a runner', missingRunner.length === 0, missingRunner.join(', '));

  // A hung browser or install step otherwise holds a runner for the six-hour default.
  const unbounded = jobs.filter(([, job]) => !job?.['timeout-minutes']).map(([id]) => id);
  check(name + ' caps every job\'s run time', unbounded.length === 0, unbounded.join(', ') || jobs.length + ' jobs');

  const uses = [];
  const uploads = [];
  const downloads = [];
  for (const [id, job] of jobs) {
    for (const step of job?.steps || []) {
      if (step.uses) uses.push({ job: id, uses: String(step.uses) });
      if (step.uses && /^actions\/upload-artifact@/.test(step.uses)) uploads.push(step.with?.name);
      if (step.uses && /^actions\/download-artifact@/.test(step.uses)) downloads.push(step.with?.name);
    }
  }
  const floating = uses.filter((entry) => !/@[0-9a-f]{40}$/.test(entry.uses));
  check(name + ' pins every action to a commit', floating.length === 0,
    floating.map((entry) => entry.job + ': ' + entry.uses).join(', ') || uses.length + ' pinned actions');

  const missingPersist = [];
  for (const [id, job] of jobs) {
    for (const step of job?.steps || []) {
      if (/^actions\/checkout@/.test(String(step.uses || '')) && step.with?.['persist-credentials'] !== false) {
        missingPersist.push(id);
      }
    }
  }
  check(name + ' keeps the GitHub token out of .git/config on every checkout', missingPersist.length === 0,
    missingPersist.join(', ') || 'all checkouts use persist-credentials: false');

  const orphaned = downloads.filter((artifact) => artifact && !uploads.includes(artifact));
  check(name + ' only downloads artifacts this workflow uploads', orphaned.length === 0,
    orphaned.join(', ') || downloads.length + ' downloads');

  // A job that writes issues exists to call the tracker; a typo there would fail only in production.
  const issueJobs = jobs.filter(([, job]) => ((job.permissions || permissions).issues === 'write'));
  if (issueJobs.length) {
    const tracker = issueJobs.every(([, job]) => (job.steps || []).some((step) => /track-issue\.sh/.test(step.run || '')));
    check(name + ' writes issues through the tracker script', tracker,
      issueJobs.map(([id]) => id).join(', '));
  }
}

// Pinned actions and exact-pinned devDependencies need an update path, or the pins rot silently.
const dependabot = path.join(ROOT, '.github', 'dependabot.yml');
const dependabotText = fs.existsSync(dependabot) ? fs.readFileSync(dependabot, 'utf8') : '';
check('dependabot keeps the action pins current', /package-ecosystem: github-actions/.test(dependabotText),
  dependabotText ? 'configured' : '.github/dependabot.yml is missing');
check('dependabot keeps the npm dependencies current', /package-ecosystem: npm/.test(dependabotText),
  dependabotText ? 'configured' : '.github/dependabot.yml is missing');

const byFile = Object.fromEntries(documents.map(({ file, doc }) => [path.basename(file), doc]));
const testsText = fs.readFileSync(path.join(DIR, 'tests.yml'), 'utf8');

// The browser version lives in package.json. A literal here drifts from the library, and the cache
// key then keeps serving the browser for the old version.
const literalVersion = testsText.match(/playwright@\d[\w.]*/g) || [];
check('the browser version comes from the installed library, not a literal', literalVersion.length === 0
  && /steps\.playwright\.outputs\.version/.test(testsText), literalVersion.join(', ') || 'derived');

// A documentation-only change needs the page-rendering check, not three browsers. The job must be
// gated by the scope output and required by `finish` so the branch stays protected.
const testsJobs = byFile['tests.yml']?.jobs || {};
const trackJob = testsJobs.track;
check('the pull-request test job has no issues-write token', (testsJobs.test?.permissions || {}).issues !== 'write',
  JSON.stringify(testsJobs.test?.permissions || null));
check('flake tracking runs in a trusted job that skips pull requests',
  Boolean(trackJob) && /github\.event_name != 'pull_request'/.test(String(trackJob.if || ''))
    && (trackJob.steps || []).some((step) => /track-issue\.sh/.test(step.run || '')),
  trackJob ? String(trackJob.if) : 'no track job');
check('tests has a documentation-only job gated by the scope decision',
  Boolean(testsJobs.docs) && /needs\.check\.outputs\.docs == 'true'/.test(String(testsJobs.docs?.if))
    && (testsJobs.docs?.steps || []).some((step) => /test\/docs-site\.mjs/.test(step.run || '')),
  testsJobs.docs ? String(testsJobs.docs.if) : 'no docs job');
check('finish requires the documentation-only job too',
  ['check', 'test', 'docs'].every((id) => (testsJobs.finish?.needs || []).includes(id)),
  String(testsJobs.finish?.needs));

// The browser matrix is chosen by a tested script; an inline `if` here could only be reasoned about.
check('tests.yml asks a tested script which browsers to run',
  /node scripts\/browsers\.mjs/.test(testsText) && /LABELS:/.test(testsText)
    && /browser: \$\{\{ fromJSON\(needs\.check\.outputs\.browsers\) \}\}/.test(testsText),
  'scripts/browsers.mjs');

// The duration gate is only useful in CI if it reports: the limits are measured on a developer
// machine, so a shared runner must not fail a correct change, but a note buried in a 250-check log
// is not seen. Both halves of that lever have to stay wired.
const chromiumSuite = (testsJobs.test?.steps || []).find((step) => /npm test/.test(step.run || ''));
const gateEnv = chromiumSuite?.env || {};
check('the Chromium suite reports a slow machine instead of failing on it',
  gateEnv.CHECK_DURATION_FAIL === 'never' && gateEnv.SUITE_DURATION_FAIL === 'never',
  JSON.stringify({ CHECK_DURATION_FAIL: gateEnv.CHECK_DURATION_FAIL, SUITE_DURATION_FAIL: gateEnv.SUITE_DURATION_FAIL }));
const gateSummary = (testsJobs.test?.steps || []).find((step) =>
  /scripts\/check-durations\.mjs/.test(step.run || '') && /GITHUB_STEP_SUMMARY/.test(step.run || ''));
check('the duration gate writes its notes into the step summary',
  Boolean(gateSummary) && /--summary/.test(gateSummary.run) && /--fail never/.test(gateSummary.run),
  gateSummary ? gateSummary.run.replace(/\s+/g, ' ').slice(0, 90) : 'no summary step');
// The local half of the same gate: a suite that stops calling it leaves the notes and the results
// line behind without failing anything.
const suiteText = fs.readFileSync(path.join(ROOT, 'test', 'run-all.sh'), 'utf8');
check('the suite runs the duration gate',
  /scripts\/check-durations\.mjs/.test(suiteText), 'test/run-all.sh');

// A disabled schedule is silent, so a default-branch merge checks the age of the last run.
check('finish checks that the scheduled workflows still run',
  (testsJobs.finish?.steps || []).some((step) => /A scheduled workflow has stopped running/.test(step.run || '')),
  testsJobs.finish ? 'checked' : 'no finish job');
const scheduledNames = documents.filter(({ doc }) => asMap(doc, 'on')?.schedule)
  .map(({ file }) => path.basename(file)).sort();
const finishRun = (testsJobs.finish?.steps || []).map((step) => step.run || '').join('\n');
const unmonitored = scheduledNames.filter((name) => !finishRun.includes(name));
check('finish names every scheduled workflow in the staleness check',
  scheduledNames.length > 0 && unmonitored.length === 0,
  unmonitored.join(', ') || scheduledNames.join(', '));

const actionPinsWorkflow = byFile['action-pins.yml'];
const actionPinsJob = actionPinsWorkflow?.jobs?.pins;
check('a scheduled workflow checks every pinned action against its tag',
  Boolean(asMap(actionPinsWorkflow, 'on')?.schedule) && Boolean(actionPinsJob)
    && (actionPinsJob.steps || []).some((step) => /scripts\/action-pins\.mjs/.test(step.run || '')),
  actionPinsJob ? 'action-pins.yml' : 'missing action-pins.yml');
const browserReviewJob = byFile['cross-engine.yml']?.jobs?.['browser-review'];
check('a scheduled job reviews Playwright and browser versions',
  Boolean(asMap(byFile['cross-engine.yml'], 'on')?.schedule) && Boolean(browserReviewJob)
    && (browserReviewJob.steps || []).some((step) => /scripts\/browser-review\.mjs/.test(step.run || '')),
  browserReviewJob ? 'cross-engine.yml browser-review' : 'missing browser-review job');

// Two Node versions, two questions: a pinned gate and an informational newest-Node probe.
const latestJobs = byFile['size-latest.yml']?.jobs || {};
// A build that fails on a new Node is a real failure; a compressed-byte difference is a notice.
// That means the probe job cannot be continue-on-error as a whole, only its measurement step.
check('size-latest separates the pinned gate from the Node probes',
  Boolean(latestJobs.pinned) && Boolean(latestJobs.probe)
    && /node-version-file/.test(JSON.stringify(latestJobs.pinned))
    && /node-version/.test(JSON.stringify(latestJobs.probe))
    && !latestJobs.probe['continue-on-error']
    && (latestJobs.probe.steps || []).some((step) => step['continue-on-error'] === true
      && /size-summary/.test(step.run || ''))
    && !(latestJobs.probe.steps || []).some((step) => step['continue-on-error'] === true
      && /npm run build/.test(step.run || '')),
  Object.keys(latestJobs).join(', '));
check('the probes cover the next 22.x patch and the newest release',
  /22\.x/.test(JSON.stringify(latestJobs.probe?.strategy)) && /newest release/.test(JSON.stringify(latestJobs.probe?.strategy)),
  JSON.stringify(latestJobs.probe?.strategy?.matrix || null));
check('size-latest does not let a dispatch race the weekly run', Boolean(byFile['size-latest.yml']?.concurrency));

// Publishing cannot be undone, so the tarball is checked first.
const releaseText = fs.readFileSync(path.join(DIR, 'release.yml'), 'utf8');
const packAt = releaseText.indexOf('node test/pack-budget.mjs');
check('release checks the tarball before publishing', packAt !== -1 && packAt < releaseText.indexOf('npm publish'),
  packAt === -1 ? 'no tarball check' : 'before publish');

// The weekly ratchet commits through create-pull-request. Every file `sizes:write` rewrites has to
// be in `add-paths`, or the pull request's own `npm run check` fails on a file it never committed.
const SIZE_OUTPUTS = ['size-budget.json', 'size-baseline.json', 'size-history.jsonl', 'CHANGELOG.md', 'docs/API.md', 'docs/FILES.md', 'README.md'];
const ratchetCreator = Object.values(byFile['size-ratchet.yml']?.jobs || {})
  .flatMap((job) => job.steps || [])
  .find((step) => /peter-evans\/create-pull-request/.test(step.uses || ''));
const addPaths = String(ratchetCreator?.with?.['add-paths'] || '').split('\n').map((line) => line.trim()).filter(Boolean);
const uncommitted = SIZE_OUTPUTS.filter((file) => !addPaths.includes(file));
check('the ratchet pull request commits every file its own check reads', uncommitted.length === 0,
  uncommitted.join(', ') || addPaths.length + ' paths');

// Workflow steps name commands, not modules: a wrong script name or a moved file is only discovered
// on the runner, which is the one place this project cannot check them.
// The toast source lives in its own repository, so every job that builds or tests the tree
// checks it out and points AURORA_TOASTS at it.
const toastJobs = {
  'tests.yml': ['check', 'docs', 'test'],
  'release.yml': ['publish'],
  'cross-engine.yml': ['engines'],
  'size-latest.yml': ['pinned', 'probe'],
  'size-ratchet.yml': ['ratchet'],
  'size-report.yml': ['report'],
};
for (const [file, ids] of Object.entries(toastJobs)) {
  const doc = byFile[file];
  for (const id of ids) {
    const job = doc?.jobs?.[id];
    const steps = job?.steps || [];
    const checkout = steps.find((step) => /^actions\/checkout@/.test(step.uses || '')
      && step.with?.path === 'AuroraToasts');
    const env = { ...(doc?.env || {}), ...(job?.env || {}) };
    check(file + ' job ' + id + ' checks out AuroraToasts and sets AURORA_TOASTS',
      Boolean(checkout)
        && checkout.with?.repository === "${{ vars.AURORA_TOASTS_REPOSITORY || format('{0}/AuroraToasts', github.repository_owner) }}"
        && checkout.with?.token === '${{ secrets.AURORA_TOASTS_TOKEN || github.token }}'
        && env.AURORA_TOASTS === '${{ github.workspace }}/AuroraToasts',
      'missing the toast checkout, repository/token or AURORA_TOASTS');
    const checkoutAt = checkout ? steps.indexOf(checkout) : -1;
    const guard = checkoutAt >= 0 ? steps[checkoutAt + 1] : null;
    check(file + ' job ' + id + ' explains a failed AuroraToasts checkout',
      Boolean(checkout) && checkout.id === 'toasts' && checkout['continue-on-error'] === true
        && guard && String(guard.if || '').includes("steps.toasts.outcome == 'failure'")
        && /AURORA_TOASTS_TOKEN/.test(guard.run || '') && /Dependabot secret/.test(guard.run || ''),
      'missing the guard that names the Dependabot secret');
  }
}

const packageJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const docsText = documents.map(({ doc }) => JSON.stringify(doc)).join('\n');
// A sentence often ends "run npm run sizes:write.", so the trailing punctuation is not part of the name.
const namedScripts = new Set([...docsText.matchAll(/npm run ([A-Za-z0-9:._-]+)/g)]
  .map((match) => match[1].replace(/\.+$/, '')));
const missingScripts = [...namedScripts].filter((name) => !packageJson.scripts?.[name]);
check('every npm script a workflow runs exists', missingScripts.length === 0,
  missingScripts.join(', ') || namedScripts.size + ' scripts');

const namedPaths = new Set([...docsText.matchAll(/(?:node|bash) ([A-Za-z0-9_./-]+\.(?:mjs|js|sh))/g)]
  .map((match) => match[1]));
const missingPaths = [...namedPaths].filter((rel) => !fs.existsSync(path.join(ROOT, rel)));
check('every script path a workflow runs exists', missingPaths.length === 0,
  missingPaths.join(', ') || namedPaths.size + ' paths');

// The plugin layout guards are only useful when CI runs them. The fast gate checks the minified
// files, the export map and the registry; the browser suite loads the minified plugins and tests
// the registry contents.
const checkScript = packageJson.scripts?.check || '';
const fastPluginGuards = ['build-min.mjs --check', 'scripts/plugin-exports.mjs --check',
  'scripts/plugin-registry.mjs --check'];
const missingFastPluginGuards = fastPluginGuards.filter((command) => !checkScript.includes(command));
check('the fast gate runs the plugin layout guards', missingFastPluginGuards.length === 0,
  missingFastPluginGuards.join(', ') || fastPluginGuards.join(', '));
const suitePluginGuards = ['plugin-min', 'plugin-registry'];
const missingSuitePluginGuards = suitePluginGuards.filter((name) =>
  !suiteText.split('\n').some((line) => new RegExp('^\\s*run(?:\\w+)?\\s+' + name + '\\b').test(line)));
check('the browser suite runs the plugin min and registry checks', missingSuitePluginGuards.length === 0,
  missingSuitePluginGuards.join(', ') || suitePluginGuards.join(', '));
const checkJobText = (testsJobs.check?.steps || []).map((step) => step.run || '').join('\n');
check('CI runs the fast gate and the browser suite on every change',
  /npm run check/.test(checkJobText) && /npm run build:check/.test(checkJobText)
    && Boolean(chromiumSuite) && /npm test/.test(chromiumSuite?.run || ''),
  'check job or Chromium suite');

// A pinned SHA with no version comment cannot be reviewed, and a floating image moves the toolchain
// under the size checks without a commit to blame.
const unlabelled = [];
const floatingRunners = [];
for (const { file, doc } of documents) {
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const use = line.match(/^\s*(?:- )?uses:\s*(\S+@[0-9a-f]{40})(.*)$/);
    if (use && !/#\s*v\d/.test(use[2])) unlabelled.push(path.basename(file) + ': ' + use[1]);
  }
  for (const [id, job] of Object.entries(doc.jobs || {})) {
    if (!/^(?:ubuntu|windows|macos)-\d/.test(String(job?.['runs-on'] || ''))) {
      floatingRunners.push(path.basename(file) + ': ' + id);
    }
  }
}
check('every pinned action says which version it is', unlabelled.length === 0, unlabelled.join(', ') || 'all labelled');
check('every job runs on a versioned runner image', floatingRunners.length === 0,
  floatingRunners.join(', ') || 'all pinned');

console.log(ok + '/' + total + ' workflow checks pass');
process.exit(ok === total ? 0 : 1);
