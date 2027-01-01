// The large-document trend file has the same shape as the edit-path trend, so the same summary
// compares it. This checks the shape the browser check writes and the verdict logic with
// synthetic files, without launching a browser.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'perf-large-summary.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-perf-large-'));
const latestFile = path.join(tmp, 'latest.json');
const baselineFile = path.join(tmp, 'baseline.json');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const run = (...args) => spawnSync(process.execPath, [SCRIPT, '--latest', latestFile, '--baseline', baselineFile, ...args], {
  cwd: ROOT, encoding: 'utf8', env: { ...process.env, CI: '' },
});
const environment = { class: 'local', node: '22.23.5', platform: 'linux-x64', cpus: 8 };
const names = ['setHTML-50k', 'getHTML-50k', 'save-50k', 'type-middle-50k', 'type-end-50k',
  'createInitial-50k', 'paste-200p', 'docxExport-50k', 'outline-50k', 'historyUndo-50k',
  'setHTML-100k', 'getHTML-100k', 'save-100k', 'type-end-100k'];
write(baselineFile, {
  environment,
  metrics: Object.fromEntries(names.map((name) => [name, 10]))
});
write(latestFile, {
  environment,
  metrics: Object.fromEntries(names.map((name) => [name, 10]))
});

// The shape the browser check writes: environment plus a sorted metrics object of numbers.
const shape = JSON.parse(fs.readFileSync(latestFile, 'utf8'));
check('the trend file carries the environment block the summary needs',
  ['class', 'node', 'platform', 'cpus'].every((k) => k in shape.environment), JSON.stringify(shape.environment));
check('the trend file holds every measured large-document metric as a number',
  names.every((name) => typeof shape.metrics[name] === 'number' && Number.isFinite(shape.metrics[name])),
  Object.keys(shape.metrics).join(', '));

const same = run();
check('equal measurements are within noise and no row is slower',
  same.status === 0 && /\| `type-middle-50k` \| 10\.0ms \| 10\.0ms \| 0\.0% \| within noise \|/.test(same.stdout)
    && /every measurement is within 20% of the committed baseline/.test(same.stdout),
  same.stdout.trim().split('\n').pop());

write(latestFile, { environment, metrics: { ...shape.metrics, 'type-end-50k': 30, 'save-100k': 11 } });
const slower = run();
check('a 200% typing slowdown is named as slower and raises an annotation-friendly line',
  slower.status === 0 && /\| `type-end-50k` \| 10\.0ms \| 30\.0ms \| \+200\.0% \| slower \|/.test(slower.stdout)
    && /1 measurement\(s\) more than 20% slower: `type-end-50k`/.test(slower.stdout),
  slower.stdout.trim().split('\n').pop());
check('a 10% move stays within noise', /\| `save-100k` \| 10\.0ms \| 11\.0ms \| \+10\.0% \| within noise \|/.test(slower.stdout));

write(latestFile, { environment: { ...environment, class: 'ci' }, metrics: shape.metrics });
const runner = run();
check('a CI runner measurement is not judged against a local baseline',
  runner.status === 0 && /not comparable/.test(runner.stdout) && /class/.test(runner.stdout)
    && !/slower:/.test(runner.stdout), runner.stdout.trim().split('\n').pop());

write(latestFile, { environment, metrics: { ...shape.metrics, 'new-metric': 4 } });
const added = run();
check('a new measurement is marked as new', /\| `new-metric` \| — \| 4\.0ms \| — \| new \|/.test(added.stdout));

write(latestFile, { environment, metrics: { 'save-50k': 12 } });
const recorded = run('--write');
const saved = JSON.parse(fs.readFileSync(baselineFile, 'utf8'));
check('--write records the latest measurements as the baseline',
  recorded.status === 0 && saved.environment.class === 'local' && saved.metrics['save-50k'] === 12
    && Object.keys(saved.metrics).join(',') === 'save-50k', recorded.stdout.trim());

const missing = spawnSync(process.execPath, [SCRIPT, '--latest', path.join(tmp, 'absent.json'), '--baseline', baselineFile], {
  cwd: ROOT, encoding: 'utf8', env: { ...process.env, CI: '' },
});
check('a missing measurement file is a note, not a failure',
  missing.status === 0 && /No performance measurement/.test(missing.stdout), missing.stdout.trim());

fs.rmSync(tmp, { recursive: true, force: true });
console.log(ok + '/' + total + ' large-document trend checks pass');
process.exit(ok === total ? 0 : 1);
