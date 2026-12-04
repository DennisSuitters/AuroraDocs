#!/usr/bin/env node
/**
 * What each core file costs, in compressed bytes.
 *
 *   node scripts/feature-cost.mjs                       rank every core file (brotli, leave-one-out)
 *   node scripts/feature-cost.mjs --without aurora-tables,aurora-col-resize
 *                                                       what a group of files costs together
 *   node scripts/feature-cost.mjs --plugins             each plugin's cost inside the full bundle
 *                                                       (about twenty seconds; not in the check)
 *   node scripts/feature-cost.mjs --features            list the named feature groups
 *   node scripts/feature-cost.mjs --feature tables      what one product feature costs together
 *   node scripts/feature-cost.mjs --json                machine-readable output for a check
 *
 * The numbers come from minifying a real concatenation with the build's flags, so they measure
 * what a build would ship rather than the size of the source files.
 */
import { coreModules, leaveOneOut, costWithout } from './core-cost.mjs';
import { pluginCosts } from './plugin-cost.mjs';
import { kb } from './compressed-size.mjs';

const args = process.argv.slice(2);
const json = args.includes('--json');
const withoutAt = args.indexOf('--without');

// A feature spans files (markup, commands, dialogs, CSS), so file rankings under-report it. These
// groups name the files a product area owns; the cost is measured by leaving the group out.
const FEATURES = {
  editor: ['auroradocs'],
  tables: ['aurora-tables', 'aurora-col-resize'],
  tools: ['aurora-search', 'aurora-wordcount', 'aurora-image-resize', 'aurora-image-slots', 'aurora-alt-prompt'],
  history: ['aurora-diff'],
  dialogs: ['aurora-ui', 'aurora-modals', 'aurora-commands'],
  fields: ['aurora-field'],
  sanitizer: ['aurora-sanitize'],
  formatting: ['aurora-format'],
  extras: ['aurora-extras'],
};

if (args.includes('--features')) {
  for (const [name, files] of Object.entries(FEATURES)) {
    console.log(name.padEnd(12) + files.map((f) => f + '.js').join(', '));
  }
  process.exit(0);
}

const featureAt = args.indexOf('--feature');
if (featureAt >= 0) {
  const name = args[featureAt + 1];
  const files = FEATURES[name];
  if (!files) {
    console.error('feature-cost: unknown feature ' + name + '; try --features');
    process.exit(2);
  }
  const bytes = costWithout(files);
  if (json) console.log(JSON.stringify({ feature: name, files, bytes }));
  else console.log(name + ': ' + kb(bytes) + ' KB brotli (' + files.join(', ') + ')');
  process.exit(0);
}

if (args.includes('--plugins')) {
  const { total, costs } = pluginCosts();
  const rows = Object.entries(costs).sort((a, b) => b[1] - a[1]);
  if (json) console.log(JSON.stringify({ total, costs }));
  else {
    console.log('Full bundle: ' + kb(total) + ' KB brotli, ' + rows.length + ' plugins (leave-one-out)');
    for (const [file, bytes] of rows) console.log('  ' + kb(bytes).padStart(5) + ' KB  ' + file);
  }
  process.exit(0);
}

if (withoutAt >= 0) {
  const drop = (args[withoutAt + 1] || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!drop.length) {
    console.error('usage: node scripts/feature-cost.mjs --without aurora-tables,aurora-col-resize');
    process.exit(2);
  }
  const bytes = costWithout(drop);
  if (json) console.log(JSON.stringify({ without: drop, bytes }));
  else console.log('removing ' + drop.join(', ') + ' saves ' + kb(bytes) + ' KB brotli');
  process.exit(0);
}

const { total, modules } = leaveOneOut();
const rows = Object.entries(modules).sort((a, b) => b[1] - a[1]);

if (json) {
  console.log(JSON.stringify({ total, modules, coreModules: coreModules() }));
} else {
  console.log('Core: ' + kb(total) + ' KB brotli, ' + rows.length + ' files (leave-one-out cost)');
  for (const [file, bytes] of rows) {
    const share = ((bytes / total) * 100).toFixed(0);
    console.log('  ' + kb(bytes).padStart(5) + ' KB  ' + share.padStart(3) + '%  ' + file);
  }
}
