// The budget-debt report reads size-budget.json's histories, so its arithmetic is checkable:
// every ceiling must appear once, every delta must be counted as a raise or a ratchet, and a
// measured surface's slack must equal ceiling - measured. A report nobody verifies is a comment.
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

const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts/budget-debt.mjs'), '--json'], {
  cwd: ROOT, encoding: 'utf8',
});
const report = JSON.parse(out);
const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8'));

const ceilings = [];
(function walk(node, prefix = '') {
  if (!node || typeof node !== 'object') return;
  if (typeof node.ceiling === 'number') { ceilings.push({ path: prefix, rule: node }); return; }
  for (const key of Object.keys(node)) {
    if (key === 'history' || key.startsWith('$')) continue;
    walk(node[key], prefix ? prefix + '.' + key : key);
  }
})(budget);

check('the report has one row per ceiling', report.rows.length === ceilings.length,
  report.rows.length + ' rows, ' + ceilings.length + ' ceilings');
check('every ceiling path appears once', new Set(report.rows.map((r) => r.path)).size === ceilings.length);

const byPath = new Map(report.rows.map((r) => [r.path, r]));
let arithmetic = 0;
let measured = 0;
for (const { path: p, rule } of ceilings) {
  const row = byPath.get(p);
  if (!row) { arithmetic++; continue; }
  const history = rule.history || [];
  let granted = 0, raised = 0, ratcheted = 0;
  for (let i = 1; i < history.length; i++) {
    const delta = (history[i].ceiling || 0) - (history[i - 1].ceiling || 0);
    if (delta > 0) { granted += delta; raised++; } else if (delta < 0) ratcheted++;
  }
  if (Math.abs(row.grantedKB - granted) > 0.01 || row.raised !== raised || row.ratcheted !== ratcheted) arithmetic++;
  if (row.measuredKB !== null) {
    measured++;
    if (Math.abs(row.slackKB - (rule.ceiling - row.measuredKB)) > 0.02) arithmetic++;
    if (Math.abs(row.aboveFloorKB - (row.slackKB - (rule.floor ?? 0))) > 0.02) arithmetic++;
    if (row.slackKB < 0) arithmetic++;   // measured over the ceiling means the gate is red, not a report
  }
}
check('grants, raises and ratchets match every history', arithmetic === 0, arithmetic + ' mismatch(es)');
check('measured surfaces were matched to the baseline', measured > 30, measured + ' ceilings with a measurement');
check('no measured surface is over its ceiling', report.rows.every((r) => r.slackKB === null || r.slackKB >= 0));
check('the totals are the sum of the rows',
  Math.abs(report.totals.grantedKB - report.rows.reduce((n, r) => n + r.grantedKB, 0)) < 0.05,
  report.totals.grantedKB + ' KB');
check('the report is sorted by granted bytes, largest first',
  report.rows.every((r, i) => i === 0 || report.rows[i - 1].grantedKB >= r.grantedKB),
  report.rows.slice(0, 3).map((r) => r.path + ' ' + r.grantedKB).join(', '));

console.log('\n' + ok + '/' + total + ' budget-debt checks pass');
process.exit(ok === total ? 0 : 1);
