#!/usr/bin/env node
/**
 * Ratchet when there is headroom, not when someone remembers.
 *
 * `npm run sizes:ratchet` lowers a ceiling to the measured size plus its floor. Requiring every
 * ceiling to clear a percentage of its artifact held the whole ratchet back on whichever artifact
 * happened to be tightest, and a ceiling that was just lowered can never clear a percentage again.
 * This asks per ceiling instead: see scripts/ratchet-rule.mjs, and `ratchet` in size-budget.json.
 *
 * It covers every section of the budget — the published artifacts, the pages and the reference
 * configurations — because they are all downloaded by a visitor and a ceiling nobody lowers drifts
 * loose. One run lowers at most `ratchet.maxPerRun` ceilings (`--max` overrides it) so its pull
 * request can actually be reviewed; the rest stay due and are reported.
 *
 *   node scripts/ratchet-check.mjs                report the ceilings that could be lowered
 *   node scripts/ratchet-check.mjs --apply        run sizes:ratchet when any ceiling is due
 *   node scripts/ratchet-check.mjs --slack 1      require 1 KB of slack instead of the budget's value
 *   node scripts/ratchet-check.mjs --max 3        lower at most 3 ceilings with --apply
 *
 * The scheduled workflow uses `--apply`; a local run is read-only unless asked.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, artifactSizes, pagePayload, setPayload } from './compressed-size.mjs';
import { measureSitePages } from './site-measure.mjs';
import {
  budgetCeilings, ceilingLabel, measuredBytes, ratchetMaxPerRun, ratchetSlackKB, ratchetState,
} from './ratchet-rule.mjs';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const valueOf = (name) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
};
const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8'));

// Both options override a value the budget already sets; a wrong value is a mistake, not a default.
const numberArg = (name, { integer = false, min, message }) => {
  const raw = valueOf(name);
  if (raw === undefined) return undefined;
  const value = Number(raw);
  if (integer ? !Number.isInteger(value) || value < min : !Number.isFinite(value) || value < min) {
    console.error('ratchet-check: ' + name + ' ' + message);
    process.exit(2);
  }
  return value;
};
const minSlackKB = numberArg('--slack', { min: 0, message: 'needs a non-negative KB value' })
  ?? ratchetSlackKB(budget);
const max = numberArg('--max', { integer: true, min: 1, message: 'needs a positive whole number of ceilings' })
  ?? ratchetMaxPerRun(budget);
const effective = { ...budget, ratchet: { ...budget.ratchet, minSlackKB } };

const snapshot = { sizes: artifactSizes(), pages: {}, configs: {}, sources: {}, site: measureSitePages(budget, { build: true }) };
for (const file of Object.keys(budget.pages || {})) snapshot.pages[file] = pagePayload(file);
for (const [name, rule] of Object.entries(budget.configs || {})) {
  const payload = setPayload(rule.files);
  // The wire ceiling counts one request's framing per file, exactly as test/size-budget and
  // size-report do; without it the ratchet report would skip the two wire ceilings.
  snapshot.configs[name] = Object.assign({}, payload, {
    wire: payload.gzip + payload.files * (budget.requestOverheadBytes || 0),
  });
}
for (const file of Object.keys(budget.sources || {})) {
  snapshot.sources[file] = { raw: fs.statSync(path.join(ROOT, file)).size };
}


const rows = [];
for (const entry of budgetCeilings(budget)) {
  const measured = measuredBytes(entry, snapshot);
  if (measured === undefined) continue;
  const state = ratchetState(effective, { ceiling: entry.rule.ceiling, floor: entry.rule.floor, measuredKB: measured / 1024 });
  rows.push({ ...entry, ceiling: entry.rule.ceiling, ...state });
}

// Closest to being due first: the largest drop, which is the most negative when nothing is due.
rows.sort((a, b) => b.drop - a.drop);
const closest = rows[0];
const due = rows.filter((row) => row.due);

console.log('ratchet-check: ' + rows.length + ' ceilings, ' + due.length + ' due; closest '
  + ceilingLabel(closest) + ' at ' + closest.ceiling + ' KB, ratchet target ' + closest.next
  + ' KB (needs a ' + closest.slack.toFixed(2) + ' KB drop)');

if (!due.length) {
  console.log('ratchet-check: no ratchet; no ceiling would drop by the minimum ' + effective.ratchet.minSlackKB + ' KB');
  process.exit(0);
}
for (const row of due) console.log('ratchet-check: due ' + ceilingLabel(row) + ' (' + row.ceiling + ' -> ' + row.next + ' KB)');
if (!apply) {
  console.log('ratchet-check: `--apply` would lower the ceilings above');
  process.exit(0);
}
if (due.length > max) {
  console.log('ratchet-check: applying the ' + max + ' with the most slack; ' + (due.length - max) + ' stay due for the next run');
}
console.log('ratchet-check: applying the ratchet');
const result = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'size-report.mjs'), '--ratchet', '--max', String(max)], {
  cwd: ROOT, stdio: 'inherit', env: process.env,
});
process.exit(result.status || 0);
