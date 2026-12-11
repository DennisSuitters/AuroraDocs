#!/usr/bin/env node
// Writes the two hand lists of documentation pages from the page manifest: the sentence in
// README.md that says what `npm run docs` writes, and the generated-page table in
// docs/DEVELOPING.md. Both were kept by hand and guarded by drift checks; the manifest is now the
// only list.
//
//   node scripts/docs-page-list.mjs --write    rewrite both lists
//   node scripts/docs-page-list.mjs --check    exit 1 when either list is out of date
//
// The build reads these files as sources, so this is a separate step: run it after a manifest
// change, then `npm run docs`.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOC_PAGES } from './docs-pages.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WRITE = process.argv.includes('--write');
const CHECK = process.argv.includes('--check');
if (!WRITE && !CHECK) {
  console.error('usage: node scripts/docs-page-list.mjs --write|--check');
  process.exit(2);
}

// README.md: one sentence that names every page, wrapped to a readable width.
const README_START = '`npm run docs` renders those sources into HTML pages in the project root:';
const README_END = ' Every page carries the same navigation';
const names = DOC_PAGES.map((page) => '`' + page.target + '`' + (page.note ? ' (' + page.note + ')' : '')
  + (page === DOC_PAGES[DOC_PAGES.length - 1] ? '' : ','));
const lines = [];
let line = '';
for (const name of names) {
  if (line && (line + ' ' + name).length > 100) { lines.push(line); line = name; }
  else line = line ? line + ' ' + name : name;
}
if (line) lines.push(line);
const readmeBlock = README_START + '\n' + lines.join('\n') + '.';

// docs/DEVELOPING.md: one row per page, then the plugin pages that come from the file tree.
const TABLE_START = '| Generated page | Source |';
const rows = DOC_PAGES.map((page) => '| `' + page.target + '` | '
  + (page.source ? '`' + page.source + '`' : page.from) + (page.tableNote ? ' (' + page.tableNote + ')' : '') + ' |');
rows.push('| `plugins/<name>/index.html` | `plugins/manifest.json` and the plugin\'s own files |');
const tableBlock = TABLE_START + '\n| --- | --- |\n' + rows.join('\n');

/** The text with the span from `start` up to `end` replaced; null when a marker is missing. */
function replaceBetween(text, start, end, block) {
  const at = text.indexOf(start);
  if (at < 0) return null;
  const stop = text.indexOf(end, at + start.length);
  if (stop < 0) return null;
  return text.slice(0, at) + block + text.slice(stop);
}

const files = [
  {
    name: 'README.md',
    next: replaceBetween(readFileSync(join(ROOT, 'README.md'), 'utf8'), README_START, README_END, readmeBlock),
    hint: 'README.md no longer has the generated page sentence'
  },
  {
    name: 'docs/DEVELOPING.md',
    next: (() => {
      const text = readFileSync(join(ROOT, 'docs/DEVELOPING.md'), 'utf8');
      const start = text.indexOf(TABLE_START);
      const end = start < 0 ? -1 : text.indexOf('\n\n', start);
      return end < 0 ? null : text.slice(0, start) + tableBlock + text.slice(end);
    })(),
    hint: 'docs/DEVELOPING.md no longer has the generated-page table'
  }
];

const stale = files.filter((file) => file.next === null);
if (stale.length) {
  for (const file of stale) console.error('docs-page-list: ' + file.hint);
  process.exit(1);
}
const changed = files.filter((file) => file.next !== readFileSync(join(ROOT, file.name), 'utf8'));
if (CHECK) {
  if (changed.length) {
    console.error('docs-page-list: ' + changed.map((file) => file.name).join(' and ') +
      ' do not match the page manifest; run `npm run docs:pages`');
    process.exit(1);
  }
  console.log('docs-page-list: README.md and docs/DEVELOPING.md match the page manifest');
  process.exit(0);
}
for (const file of changed) writeFileSync(join(ROOT, file.name), file.next);
console.log('docs-page-list: wrote ' + changed.length + ' of ' + files.length + ' page lists');
