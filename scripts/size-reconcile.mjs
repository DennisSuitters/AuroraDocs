#!/usr/bin/env node
/* Reconciles every measured size overage in one pass.
 *
 *   npm run sizes:reconcile -- "the reason this batch is larger"
 *   npm run sizes:reconcile -- --dry-run "reason"
 *
 * It reads the same `size-report --check` output a release run reads, raises the matching ceiling
 * to the measured size plus its floor plus a small working margin, writes one changelog entry and
 * rebuilds the generated pages once. Doing this by hand used to append one changelog line per
 * ceiling, which made changelog.html stale and forced another docs build between each raise.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CAP_SECTIONS } from './file-caps.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUDGET = path.join(ROOT, 'size-budget.json');
const CHANGELOG = path.join(ROOT, 'CHANGELOG.md');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const maxAt = args.indexOf('--max');
const maxRounds = maxAt >= 0 ? Number(args[maxAt + 1]) || 3 : 3;
const reason = args.filter((a, i) => a !== '--dry-run' && a !== '--max' && (maxAt < 0 || i !== maxAt + 1)).join(' ').trim();

if (!reason) {
  console.error('usage: npm run sizes:reconcile -- [--dry-run] [--max N] "the reason"');
  process.exit(2);
}

function check() {
  const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'size-report.mjs'), '--check'], {
    cwd: ROOT, encoding: 'utf8'
  });
  return { status: run.status, out: String(run.stdout || '') + String(run.stderr || '') };
}

function ruleFor(budget, file, metric) {
  if (metric === 'cap') {
    if (file === 'index.d.ts') return budget.types || null;
    for (const section of CAP_SECTIONS) {
      const rule = budget?.[section]?.[file];
      if (rule) return rule;
    }
    return null;
  }
  const name = file.replace(/^(?:config|source):\s*/, '');
  const places = [
    budget.artifacts && budget.artifacts[file],
    budget.pages && budget.pages[file],
    budget.configs && budget.configs[name],
    budget.site && budget.site.pages && budget.site.pages[file],
    budget.assets && budget.assets[file],
    budget.sources && (budget.sources[file] || budget.sources[name]),
    budget.styles && budget.styles[file]
  ];
  for (const place of places) {
    if (place && place[metric] && typeof place[metric] === 'object') return place[metric];
  }
  return null;
}

function overages(text) {
  const found = [];
  const lineRe = /\[budget\] ((?:config|source): \S+|\S+) (\S+) is [\d.]+ KB over its [\d.]+ KB ceiling minus (?:the )?([\d.]+) KB floor \(measured ([\d.]+) KB\)/g;
  let m;
  while ((m = lineRe.exec(text))) found.push({ file: m[1], metric: m[2], floor: Number(m[3]), measured: Number(m[4]) });
  const capRe = /\[budget\] (\S+) is ([\d.]+) KB, over its [\d.]+ KB cap/g;
  while ((m = capRe.exec(text))) found.push({ file: m[1], metric: 'cap', measured: Number(m[2]) });
  return found;
}

/** A short content hash, recorded with a source raise so an unchanged file cannot be raised twice. */
function contentHash(name) {
  try {
    return crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, name))).digest('hex').slice(0, 12);
  } catch (error) {
    return null;
  }
}

function changelogLine() {
  // "raised for <reason>" made the reason's own clause the object of "for", so a reason beginning
  // "the prefetch gate waits..." produced a sentence that did not parse. The move is announced, and
  // the reason is given after it.
  return '- Reconciled size ceilings: ' + reason + '.';
}

function writeChangelog() {
  let text = fs.readFileSync(CHANGELOG, 'utf8');
  const marker = changelogLine();
  if (text.includes(marker)) return;
  const lines = text.split('\n');
  // The same section `sizes:raise` writes into: a budget move is build tooling, not an edit to the
  // editor, and the two tools must not disagree about where its record belongs.
  const at = lines.indexOf('### Build and tests');
  lines.splice(at >= 0 ? at + 1 : 1, 0, marker);
  text = lines.join('\n');
  fs.writeFileSync(CHANGELOG, text);
}

function rebuildDocs() {
  const run = spawnSync(process.execPath, [path.join(ROOT, 'build-docs.mjs')], { cwd: ROOT, encoding: 'utf8' });
  if (run.status !== 0) {
    console.error(String(run.stdout || '') + String(run.stderr || ''));
    process.exit(run.status || 1);
  }
}

let total = 0;
let skipped = 0;
for (let round = 0; round < maxRounds; round++) {
  const result = check();
  const found = overages(result.out);
  if (!found.length) {
    if (!result.status) break;
    // The raises and the changelog line make the generated size blocks stale. Re-measure and
    // render them once, then check again; any other failure is reported rather than papered over.
    if (/size state is stale|npm run sizes:write|generated size block is stale/i.test(result.out)) {
      const write = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'size-report.mjs'), '--write'], { cwd: ROOT, encoding: 'utf8' });
      if (write.status !== 0) { console.error(write.stdout, write.stderr); process.exit(write.status || 1); }
      if (!dryRun) rebuildDocs();
      continue;
    }
    console.error(result.out.trim());
    process.exit(result.status || 1);
  }
  const budget = JSON.parse(fs.readFileSync(BUDGET, 'utf8'));
  let touched = 0;
  for (const item of found) {
    const rule = ruleFor(budget, item.file, item.metric);
    if (!rule) {
      console.error('sizes:reconcile: no budget entry for ' + item.file + ' ' + item.metric);
      process.exit(1);
    }
    if (item.metric === 'cap') {
      rule.maxKB = Math.ceil((item.measured + 1) * 10) / 10;
      // Caps carry the same audit as a ceiling: the move and the reason that explains it. Without
      // this the check could not tell a deliberate cap from a hand edit.
      if (!Array.isArray(rule.history)) rule.history = [];
      rule.history.push({
        date: new Date().toISOString().slice(0, 10), maxKB: rule.maxKB, measured: item.measured, reason,
      });
    } else {
      const ceiling = Math.round((item.measured + item.floor + 0.9) * 100) / 100;
      if (!(ceiling > item.measured + item.floor)) continue;
      // Documentation and other source files are measured directly. An unchanged file that is over
      // its ceiling is a stale measurement, not growth: re-measure it rather than handing it more
      // headroom it did not earn. This is what used to raise untouched files in a batch.
      const hash = budget.sources && budget.sources[item.file] ? contentHash(item.file) : null;
      if (hash) {
        const last = Array.isArray(rule.history) ? rule.history[rule.history.length - 1] : null;
        if (last && last.hash === hash) {
          console.log('sizes:reconcile: ' + item.file + ' is over budget but unchanged since its last raise; run `npm run sizes:write` to re-measure instead of granting headroom.');
          skipped++;
          continue;
        }
      }
      rule.ceiling = ceiling;
      if (Array.isArray(rule.history)) {
        const last = rule.history[rule.history.length - 1];
        const entry = { date: new Date().toISOString().slice(0, 10), ceiling, measured: item.measured, reason };
        if (hash) entry.hash = hash;
        if (!last || last.ceiling !== ceiling || last.reason !== reason) rule.history.push(entry);
      }
    }
    touched++;
    total++;
    console.log((dryRun ? 'would raise ' : 'raised ') + item.file + ' ' + item.metric + ' to ' + (item.metric === 'cap' ? rule.maxKB : rule.ceiling) + ' KB');
  }
  if (!touched) break;
  if (!dryRun) {
    fs.writeFileSync(BUDGET, JSON.stringify(budget, null, 2) + '\n');
    writeChangelog();
    rebuildDocs();
  } else {
    break;
  }
}
console.log((dryRun ? 'would reconcile ' : 'reconciled ') + total + ' ceiling(s)'
  + (skipped ? ', skipped ' + skipped + ' unchanged source(s)' : ''));
