// The trend compares timings the same way the size history compares bytes: same environment, an
// explicit tolerance, and no pass/fail of its own. This checks the verdicts and the recording mode
// with synthetic files, so it needs no browser.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'perf-summary.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-perf-'));
const latestFile = path.join(tmp, 'latest.json');
const baselineFile = path.join(tmp, 'baseline.json');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};
const run = (...args) => execFileSync(process.execPath, [SCRIPT, '--latest', latestFile, '--baseline', baselineFile, ...args], {
  cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
});
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value));

const environment = { class: 'local', node: '22.23.5', platform: 'linux-x64', cpus: 8 };
write(baselineFile, {
  environment,
  metrics: { create: 100, afterEdit: 10, newThing: 5 },
});
write(latestFile, {
  environment,
  metrics: { create: 150, afterEdit: 10.5, newThing: 6, added: 3 },
});

const trend = run();
check('the trend is a Markdown table with a verdict per measurement', /\| Measurement \| Baseline \| Now \| Change \| Verdict \|/.test(trend)
  && /\| `create` \| 100ms \| 150ms \| \+50\.0% \| slower \|/.test(trend), trend.split('\n').find((l) => l.includes('`create`')));
check('a small move is within the noise tolerance', /\| `afterEdit` \| 10\.0ms \| 10\.5ms \| \+5\.0% \| within noise \|/.test(trend));
check('a new measurement is marked as new', /\| `added` \| — \| 3\.0ms \| — \| new \|/.test(trend));
check('the summary names the slower measurements', /1 measurement\(s\) more than 20% slower: `create` \+50\.0%/.test(trend),
  trend.trim().split('\n').pop());

// A different environment is shown, but not judged: the numbers are not comparable.
write(latestFile, { environment: { ...environment, node: '24.0.0' }, metrics: { create: 150 } });
const foreign = run();
check('a different environment is not called slower', /not comparable/.test(foreign) && /environment differs/.test(foreign)
  && !/more than 20% slower/.test(foreign), foreign.trim().split('\n').pop());

// The same Node on a laptop and on a shared runner is not comparable: that was the whole reason a
// CI run reported every measurement as slower against a desktop baseline.
write(latestFile, { environment: { ...environment, class: 'ci' }, metrics: { create: 400 } });
const runner = run();
check('a shared runner is not compared with a local measurement', /not comparable/.test(runner)
  && /class/.test(runner) && !/slower:/.test(runner), runner.trim().split('\n').pop());

write(latestFile, { environment: { ...environment, cpus: 2 }, metrics: { create: 400 } });
const fewerCores = run();
check('a different core count is not compared', /not comparable/.test(fewerCores) && /cpus/.test(fewerCores),
  fewerCores.trim().split('\n').pop());

// A run that only has a Node version and a platform, like the committed baseline before the runner
// class was recorded, is still not comparable rather than wrongly judged.
write(latestFile, { environment: { node: '22.23.5', platform: 'linux-x64' }, metrics: { create: 150 } });
const legacy = run();
check('a baseline without a runner class is not judged', /not comparable/.test(legacy), legacy.trim().split('\n').pop());

// Recording accepts the latest readings, sorted, with their environment.
write(latestFile, { environment, metrics: { z: 2, a: 1 } });
const recorded = run('--write');
check('--write records the baseline', /recorded 2 measurements/.test(recorded) && fs.existsSync(baselineFile), recorded.trim());
const saved = JSON.parse(fs.readFileSync(baselineFile, 'utf8'));
check('the recorded baseline keeps the environment and sorts the measurements',
  saved.environment.node === '22.23.5' && saved.environment.class === 'local' && saved.environment.cpus === 8
    && Object.keys(saved.metrics).join(',') === 'a,z', JSON.stringify(saved));

const missing = execFileSync(process.execPath, [SCRIPT, '--latest', path.join(tmp, 'absent.json'), '--baseline', baselineFile], {
  cwd: ROOT, encoding: 'utf8',
});
check('a missing measurement is a note rather than a failure', /No performance measurement/.test(missing), missing.trim());

// In CI the committed baseline is the developer machine, so an implicit baseline must not be judged —
// the suite itself calls this script without arguments.
write(latestFile, { environment: { ...environment, class: 'ci', cpus: 4 }, metrics: { create: 400 } });
const ciImplicit = spawnSync(process.execPath, [SCRIPT, '--latest', latestFile], {
  cwd: ROOT, encoding: 'utf8', env: { ...process.env, CI: 'true' },
});
check('CI without a CI baseline judges nothing', ciImplicit.status === 0
  && /no CI baseline was given/.test(ciImplicit.stdout)
  && !/\| Measurement \|/.test(ciImplicit.stdout), ciImplicit.stdout.trim().split('\n')[0]);
check('the skip explains which baseline was not used', /recorded on a developer machine/.test(ciImplicit.stdout)
  && /perf-baseline\.json/.test(ciImplicit.stdout));

const ciExplicit = spawnSync(process.execPath, [SCRIPT, '--latest', latestFile, '--baseline', baselineFile], {
  cwd: ROOT, encoding: 'utf8', env: { ...process.env, CI: 'true' },
});
check('CI with an explicit CI baseline still reports', ciExplicit.status === 0
  && /\| Measurement \|/.test(ciExplicit.stdout), ciExplicit.stdout.trim().split('\n')[0]);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(ok + '/' + total + ' performance trend checks pass');
process.exit(ok === total ? 0 : 1);
