#!/usr/bin/env node
/**
 * Trend summary for the large-document measurements.
 *
 * A thin wrapper around scripts/perf-summary.mjs with the large-document file names as defaults,
 * so `node scripts/perf-large-summary.mjs` compares perf-large-latest.json with
 * perf-large-baseline.json and any option (--latest, --baseline, --write) still works.
 */
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const passthrough = [...args];

if (!has('--latest')) passthrough.push('--latest', path.join(ROOT, 'perf-large-latest.json'));
if (!has('--baseline')) passthrough.push('--baseline', path.join(ROOT, 'perf-large-baseline.json'));

execFileSync(process.execPath, [path.join(HERE, 'perf-summary.mjs'), ...passthrough], {
  cwd: ROOT,
  stdio: 'inherit'
});
