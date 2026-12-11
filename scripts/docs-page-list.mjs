#!/usr/bin/env node
// Writes the two page lists that come from the page manifest: the sentence in README.md that says
// what `npm run docs` writes, and the generated-page table in docs/DEVELOPING.md.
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

/** README.md: one sentence that names every page and its note, wrapped to a readable width. */
const readmeList = (() => {
  const names = DOC_PAGES.map((page) => '`' + page.target + '`' + (page.note ? ' (' + page.note + ')' : ''));
  const lines = [];
  let line = '';
  names.forEach((name, i) => {
    const item = name + (i === names.length - 1 ? '' : ',');
    if (line && (line + ' ' + item).length > 100) {
      lines.push(line);
      line = item;
    } else line = line ? line + ' ' + item : item;
  });
  if (line) lines.push(line);
  return '`npm run docs` renders those sources into HTML pages in the project root:\n' + lines.join('\n') + '.';
})();

/** docs/DEVELOPING.md: one row per page, then the plugin pages that come from the file tree. */
const developingTable = '| Generated page | Source |\n| --- | --- |\n' + DOC_PAGES.map((page) => '| `'
  + page.target + '` | ' + (page.source ? '`' + page.source + '`' : page.from)
  + (page.tableNote ? ' (' + page.tableNote + ')' : '') + ' |').join('\n')
  + '\n| `plugins/<name>/index.html` | `plugins/manifest.json` and the plugin\'s own files |';

// Each list sits between a start marker and the text that follows it.
const LISTS = [
  { name: 'README.md', block: readmeList, start: '`npm run docs` renders those sources into HTML pages in the project root:',
    end: ' Every page carries the same navigation', missing: 'the generated page sentence' },
  { name: 'docs/DEVELOPING.md', block: developingTable, start: '| Generated page | Source |', end: '\n\n',
    missing: 'the generated-page table' }
];

/** The file text with its list replaced, or null when a marker is missing. */
function withList(text, { block, start, end }) {
  const at = text.indexOf(start);
  const stop = at < 0 ? -1 : text.indexOf(end, at + start.length);
  return stop < 0 ? null : text.slice(0, at) + block + text.slice(stop);
}

/** What is wrong with the lists, as one line each; an empty list means both match the manifest. */
export function pageListProblems() {
  const problems = [];
  for (const list of LISTS) {
    const text = readFileSync(join(ROOT, list.name), 'utf8');
    const next = withList(text, list);
    if (next === null) problems.push(list.name + ' no longer has ' + list.missing);
    else if (next !== text) problems.push(list.name + ' does not match the page manifest; run `npm run docs:pages`');
  }
  return problems;
}

if (process.argv[1] && join(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv.includes('--write') && !process.argv.includes('--check')) {
    console.error('usage: node scripts/docs-page-list.mjs --write|--check');
    process.exit(2);
  }
  const problems = pageListProblems();
  if (process.argv.includes('--check')) {
    if (problems.length) {
      for (const problem of problems) console.error('docs-page-list: ' + problem);
      process.exit(1);
    }
    console.log('docs-page-list: README.md and docs/DEVELOPING.md match the page manifest');
  } else {
    let written = 0;
    for (const list of LISTS) {
      const text = readFileSync(join(ROOT, list.name), 'utf8');
      const next = withList(text, list);
      if (next === null || next === text) continue;
      writeFileSync(join(ROOT, list.name), next);
      written++;
    }
    for (const problem of problems) console.error('docs-page-list: ' + problem);
    console.log('docs-page-list: wrote ' + written + ' of ' + LISTS.length + ' page lists');
  }
}
