// Re-baselining is the one operation that can legitimise growth, so it must be previewable and its
// history has to agree with the baseline it was written with. This checks both: the last history
// row describes exactly the committed baseline, dates only move forward, and `--write --dry-run`
// reports without touching a byte.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ARTIFACTS, TOOL_VERSIONS } from '../scripts/compressed-size.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['docs/API.md', 'docs/FILES.md', 'README.md', 'CHANGELOG.md', 'size-baseline.json', 'size-history.jsonl', 'size-budget.json'];
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};
const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, file))).digest('hex');

const baseline = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-baseline.json'), 'utf8'));
const rows = fs.readFileSync(path.join(ROOT, 'size-history.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
const last = rows[rows.length - 1];

check('the last history row is a full measurement', Boolean(last?.artifacts && last.pages && last.plugins),
  last?.date || 'no history');
const artifactMismatch = ARTIFACTS.filter((file) => {
  const a = last.artifacts[file];
  const b = baseline.artifacts[file];
  return !a || !b || a.gzip !== b.gzip || a.brotli !== b.brotli;
});
check('the last history row matches the committed baseline for every artifact', artifactMismatch.length === 0,
  artifactMismatch.join(', '));
const pageMismatch = Object.entries(baseline.pages).filter(([file, payload]) => {
  const stored = last.pages[file];
  return !stored || stored.gzip !== payload.gzip || stored.brotli !== payload.brotli;
});
check('the last history row matches the baseline for every page', pageMismatch.length === 0,
  pageMismatch.map(([file]) => file).join(', '));
const pluginMin = Object.values(baseline.plugins).reduce((n, p) => n + p.minified, 0);
const pluginBrotli = Object.values(baseline.plugins).reduce((n, p) => n + p.brotli, 0);
check('the last history row matches the baseline plugin totals',
  last.plugins.minified === pluginMin && last.plugins.brotli === pluginBrotli,
  last.plugins.minified + '/' + last.plugins.brotli + ' vs ' + pluginMin + '/' + pluginBrotli);

const dates = rows.map((row) => row.date);
check('history dates are ISO days and never go backwards',
  dates.every((date, i) => /^\d{4}-\d{2}-\d{2}$/.test(date) && (i === 0 || date >= dates[i - 1])),
  dates.join(', '));
check('a recorded row names its commit when CI wrote it',
  !last.commit || /^[0-9a-f]{40}$/.test(last.commit), String(last.commit));
check('the last history row records the installed minifiers',
  last.environment?.esbuild === TOOL_VERSIONS.esbuild && last.environment?.terser === TOOL_VERSIONS.terser,
  'esbuild ' + last.environment?.esbuild + ' / terser ' + last.environment?.terser
    + ' vs installed esbuild ' + TOOL_VERSIONS.esbuild + ' / terser ' + TOOL_VERSIONS.terser);
check('a recorded row carries the packed tarball', !last.pack
  || (last.pack.packedBytes > 0 && last.pack.files > 0),
  last.pack ? last.pack.packedBytes + ' B, ' + last.pack.files + ' files' : 'older row');

const before = Object.fromEntries(FILES.map((file) => [file, hash(file)]));
const dry = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'size-report.mjs'), '--write', '--dry-run'], {
  cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
});
const after = Object.fromEntries(FILES.map((file) => [file, hash(file)]));
const touched = FILES.filter((file) => before[file] !== after[file]);
check('a dry run succeeds and says it wrote nothing', /dry run; nothing written/.test(dry), dry.split('\n')[0]);
check('a dry run leaves every generated file untouched', touched.length === 0, touched.join(', '));

console.log(ok + '/' + total + ' size history checks pass');
process.exit(ok === total ? 0 : 1);
