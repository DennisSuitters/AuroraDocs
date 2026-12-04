#!/usr/bin/env node
/**
 * What each size ceiling owes.
 *
 * `npm run sizes:explain` answers "how much room is left". This answers the other half: how that
 * room was obtained. Every ceiling in size-budget.json carries its history, and a raise is a
 * transfer from the future (the bytes the budget promised to leave free) to the present change.
 * The report makes that ledger visible:
 *
 *   - granted  the sum of every increase in the ceiling's history, in KB;
 *   - earned   the size the surface actually measures now (from size-baseline.json);
 *   - slack    the ceiling minus the measured size: what is left to spend;
 *   - above    slack minus the floor: room the check does not require be kept.
 *
 * A surface whose `above` is large was granted more than its floor demands; one that has never
 * been ratcheted has only ever moved up. Neither is an error (a raise carries a reason in
 * CHANGELOG.md), but together they say how much of the budget is accumulated rather than earned.
 *
 * Read-only. `--json` prints the rows for another program; `--top N` limits the table (default 20).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const JSON_OUT = args.includes('--json');
const topArg = args.find((a) => a.startsWith('--top='));
const TOP = topArg ? Number(topArg.split('=')[1]) : (args.includes('--top') ? Number(args[args.indexOf('--top') + 1]) : 20);

const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8'));
const baselinePath = path.join(ROOT, 'size-baseline.json');
const baseline = fs.existsSync(baselinePath) ? JSON.parse(fs.readFileSync(baselinePath, 'utf8')) : {};

/** Every `{ ceiling, floor, history }` rule in the budget, with the dotted path that names it. */
function rules(node, prefix = '', out = []) {
  if (!node || typeof node !== 'object') return out;
  if (typeof node.ceiling === 'number') {
    out.push({ path: prefix, rule: node });
    return out;
  }
  for (const key of Object.keys(node)) {
    if (key === 'history' || key.startsWith('$')) continue;
    rules(node[key], prefix ? prefix + '.' + key : key, out);
  }
  return out;
}

/**
 * The measured size in KB for a rule, from the recorded baseline. Paths are
 * `<family>.<file>.<metric>`; the baseline stores bytes under the same names, except that the
 * budget's dot-separated file names are single keys there (`dist/auroradocs.min.js`).
 */
function measuredKB(rulePath) {
  const parts = rulePath.split('.');
  const metric = parts[parts.length - 1];
  const family = parts[0];
  const file = parts.slice(1, -1).join('.');
  const raw = baseline?.[family]?.[file]?.[metric];
  return typeof raw === 'number' ? raw / 1024 : null;
}

const rows = rules(budget).map(({ path: rulePath, rule }) => {
  const history = Array.isArray(rule.history) ? rule.history : [];
  let granted = 0;
  let raised = 0;
  let ratcheted = 0;
  for (let i = 1; i < history.length; i++) {
    const delta = (history[i].ceiling ?? 0) - (history[i - 1].ceiling ?? 0);
    if (delta > 0) { granted += delta; raised++; } else if (delta < 0) ratcheted++;
  }
  const measured = measuredKB(rulePath);
  const slack = measured === null ? null : rule.ceiling - measured;
  return {
    path: rulePath,
    ceilingKB: rule.ceiling,
    floorKB: rule.floor ?? 0,
    measuredKB: measured === null ? null : Number(measured.toFixed(2)),
    slackKB: slack === null ? null : Number(slack.toFixed(2)),
    aboveFloorKB: slack === null ? null : Number((slack - (rule.floor ?? 0)).toFixed(2)),
    grantedKB: Number(granted.toFixed(2)),
    raised,
    ratcheted,
    entries: history.length,
    lastDate: history.length ? history[history.length - 1].date : null,
    neverRatcheted: history.length > 0 && ratcheted === 0,
  };
});

// Biggest grant first: that is where the budget moved most, and where a ratchet would pay.
rows.sort((a, b) => (b.grantedKB - a.grantedKB) || ((b.aboveFloorKB ?? 0) - (a.aboveFloorKB ?? 0)) || a.path.localeCompare(b.path));

const totals = rows.reduce((t, r) => {
  t.grantedKB += r.grantedKB;
  t.raised += r.raised;
  t.ratcheted += r.ratcheted;
  if (r.neverRatcheted) t.neverRatcheted++;
  return t;
}, { grantedKB: 0, raised: 0, ratcheted: 0, neverRatcheted: 0 });
totals.grantedKB = Number(totals.grantedKB.toFixed(2));

if (JSON_OUT) {
  console.log(JSON.stringify({ ceilings: rows.length, totals, rows }, null, 2));
  process.exit(0);
}

const pad = (s, n) => String(s).padEnd(n);
const num = (n, w = 8) => (n === null ? pad('n/a', w) : String(n).padStart(w));
console.log('## Size budget debt');
console.log('');
console.log(rows.length + ' ceilings, ' + totals.raised + ' raises, ' + totals.ratcheted + ' ratchets, '
  + totals.grantedKB + ' KB granted in total, ' + totals.neverRatcheted + ' ceilings never ratcheted.');
console.log('');
console.log('| Ceiling | Granted | Measured | Ceiling | Slack | Above floor | Raised | Ratcheted |');
console.log('| --- | --- | --- | --- | --- | --- | --- | --- |');
for (const r of rows.slice(0, TOP)) {
  console.log('| `' + r.path + '` | ' + num(r.grantedKB, 0) + ' KB | ' + num(r.measuredKB, 0) + ' KB | '
    + num(r.ceilingKB, 0) + ' KB | ' + num(r.slackKB, 0) + ' KB | ' + num(r.aboveFloorKB, 0) + ' KB | '
    + r.raised + ' | ' + r.ratcheted + ' |');
}
if (rows.length > TOP) console.log('');
if (rows.length > TOP) console.log('_' + (rows.length - TOP) + ' more ceilings; `--top=' + rows.length + '` for all of them._');
console.log('');
console.log('Granted is the sum of every ceiling increase in the rule\'s history. Above floor is the');
console.log('room the check does not require keeping; `npm run sizes:ratchet` is how it is reclaimed.');
