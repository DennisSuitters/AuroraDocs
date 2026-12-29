#!/usr/bin/env node
/**
 * Cross-file duplication report.
 *
 * The plugins are built to be independent, which is good for loading and bad for maintenance: a
 * helper copied into several plugins costs bytes in every file that ships it, and the per-plugin
 * budgets never see it. This finds the longest shared run of tokens between any two minified files
 * (the core and every plugin) and reports it in tokens and approximate bytes.
 *
 *   node scripts/duplicates.mjs                 top pairs with a run of at least 20 tokens
 *   node scripts/duplicates.mjs --min-run 40    longer, more meaningful clones only
 *   node scripts/duplicates.mjs --json          machine-readable output for a check
 *
 * It is a candidate list, not proof: shared run length counts the tokens, and the byte estimate is
 * the text of that run in the first file.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './compressed-size.mjs';
import { pluginFiles } from './plugin-files.mjs';

const args = process.argv.slice(2);
const minRunAt = args.indexOf('--min-run');
const minRun = minRunAt >= 0 ? Number(args[minRunAt + 1]) : 20;
const json = args.includes('--json');

function files() {
  const list = ['dist/auroradocs.min.js'];
  for (const f of pluginFiles(ROOT, { minified: true })) list.push('dist/plugins/' + f);
  return list.sort();
}

function tokens(file) {
  return fs.readFileSync(path.join(ROOT, file), 'utf8')
    .match(/[A-Za-z_$][\w$]*|\d+(?:\.\d+)?|[^\s\w]/g) || [];
}

const SHINGLE = 8;
const list = files();
const tokenLists = list.map(tokens);
const hash = (arr, i) => {
  let h = 0x811c9dc5;
  for (let k = i; k < i + SHINGLE; k++) {
    const t = arr[k];
    for (let c = 0; c < t.length; c++) {
      h ^= t.charCodeAt(c);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= 0x20;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
};

const indexes = tokenLists.map((t) => {
  const index = new Map();
  for (let i = 0; i + SHINGLE <= t.length; i++) {
    const h = hash(t, i);
    if (!index.has(h)) index.set(h, []);
    index.get(h).push(i);
  }
  return index;
});

const pairs = [];
for (let i = 0; i < list.length; i++) {
  for (let j = i + 1; j < list.length; j++) {
    const a = tokenLists[i], b = tokenLists[j];
    let best = 0, bestBytes = 0;
    for (let bi = 0; bi + SHINGLE <= b.length; bi++) {
      const positions = indexes[i].get(hash(b, bi));
      if (!positions) continue;
      for (const ai of positions) {
        let run = 0;
        while (ai + run < a.length && bi + run < b.length && a[ai + run] === b[bi + run]) run++;
        if (run > best) {
          best = run;
          bestBytes = a.slice(ai, ai + run).join(' ').length;
          // Skip the windows this run just covered.
          bi += Math.max(0, run - SHINGLE);
        }
      }
    }
    if (best >= minRun) pairs.push({ a: list[i], b: list[j], tokens: best, bytes: bestBytes });
  }
}

pairs.sort((x, y) => y.bytes - x.bytes);
if (json) {
  console.log(JSON.stringify({ files: list.length, minRun, pairs }));
} else {
  console.log('Scanned ' + list.length + ' minified files; shared runs of at least ' + minRun + ' tokens:');
  if (!pairs.length) console.log('  none — no cross-file copy above the threshold');
  for (const p of pairs.slice(0, 15)) {
    console.log('  ' + String(p.bytes).padStart(6) + ' B  ' + p.tokens + ' tokens  '
      + p.a + ' <> ' + p.b);
  }
  console.log('\nA shared run is a candidate; the fix is a shared helper or a module, not a longer budget.');
}
