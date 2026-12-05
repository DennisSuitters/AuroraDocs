// The duplicate report must keep scanning every minified file and produce usable pairs. No fixed
// duplication is required: a clean tree legitimately reports none, and the check asserts the shape
// and the threshold rather than an expected number of clones.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const run = (...args) => JSON.parse(execFileSync(process.execPath,
  [path.join(ROOT, 'scripts', 'duplicates.mjs'), '--json', ...args], {
    cwd: ROOT, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 120000,
  }));

const all = run();
const pluginTwins = fs.readdirSync(path.join(ROOT, 'plugins'), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .reduce((n, d) => n + fs.readdirSync(path.join(ROOT, 'plugins', d.name))
    .filter((f) => /^aurora-.*\.min\.js$/.test(f)).length, 0);
check('the report scans the core and every plugin', all.files === pluginTwins + 1, all.files + ' files for ' + pluginTwins + ' plugin twins');
check('pairs are at or above the requested run length', all.pairs.every((p) => p.tokens >= all.minRun));
check('a pair names two real files and a byte estimate',
  all.pairs.every((p) => p.a !== p.b && p.bytes > 0 && /\.min\.js$/.test(p.a) && /\.min\.js$/.test(p.b)));

const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8')).duplicates || {};
const sharedBytes = all.pairs.reduce((n, p) => n + p.bytes, 0);
const longest = all.pairs.reduce((n, p) => Math.max(n, p.tokens), 0);
const largest = all.pairs.reduce((n, p) => Math.max(n, p.bytes), 0);
check('total shared bytes stay under the duplication ratchet', sharedBytes <= budget.maxTotalBytes,
  sharedBytes + ' B of ' + budget.maxTotalBytes + ' B');
check('the longest shared run stays under the ratchet', longest <= budget.maxRunTokens, longest + ' tokens of ' + budget.maxRunTokens);
check('the largest single pair stays under the ratchet', largest <= budget.maxPairBytes, largest + ' B of ' + budget.maxPairBytes);

const strict = run('--min-run', '80');
check('a stricter threshold only removes pairs',
  strict.pairs.every((p) => p.tokens >= 80) && strict.pairs.length <= all.pairs.length,
  strict.pairs.length + ' of ' + all.pairs.length);

console.log(ok + '/' + total + ' duplicate checks pass');
process.exit(ok === total ? 0 : 1);
