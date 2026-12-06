#!/usr/bin/env node
/**
 * The bytes of the published output, pinned.
 *
 * `npm run build:twice` proves two builds on this machine agree. It says nothing about the build on
 * a different runner, where a new zlib or esbuild can move every byte at once — and then every
 * documented size, the baseline and the published tarball all disagree for reasons nobody chose.
 * Recording the hashes turns that into an explicit diff: the check fails, and re-recording it is a
 * reviewed change. The generated guide and API page are hashed too: their sizes are budgeted, but a
 * renderer change across environments would alter their bytes without moving a ceiling.
 *
 *   node scripts/dist-hashes.mjs --write    record the current dist/ (and generated page) bytes
 *   node scripts/dist-hashes.mjs --check    fail when they differ from dist-hashes.json
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOC_PAGES } from './docs-pages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = 'dist-hashes.json';

function filesUnder(dir) {
  return fs.readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? filesUnder(full) : [full];
    });
}

const rel = (root, file) => path.relative(root, file).split(path.sep).join('/');

/**
 * The generated documentation pages, which sit beside the project's own source pages at the root.
 * Built from the page manifest, so a page added there is pinned without a second list to update.
 */
const pageTargets = DOC_PAGES.map((page) => page.target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
export const DOC_PAGE = new RegExp('^(?:' + pageTargets.join('|') + ')$|^plugins\\/[A-Za-z0-9_-]+\\/index\\.html$');

/** Generated pages: the documentation pages at the root and each plugin's demo page in its folder. */
function generatedPages(root) {
  const pages = fs.readdirSync(root)
    .filter((name) => DOC_PAGE.test(name))
    .map((name) => path.join(root, name));
  const plugins = path.join(root, 'plugins');
  if (fs.existsSync(plugins)) {
    for (const entry of fs.readdirSync(plugins, { withFileTypes: true })) {
      const page = path.join(plugins, entry.name, 'index.html');
      if (entry.isDirectory() && fs.existsSync(page)) pages.push(page);
    }
  }
  return pages;
}

/** `sha256` per file, relative to `root`, for the built output and the generated pages. */
export function hashTree(root) {
  const files = filesUnder(path.join(root, 'dist'));
  // Artwork is runtime input, so it is versioned with the code: a changed icon file has to be a
  // visible diff, not a stale cached picture behind a pinned URL.
  const iconDir = path.join(root, 'icons');
  if (fs.existsSync(iconDir)) files.push(...filesUnder(iconDir));
  // index.html, playground.html and the example pages are sources, not build output.
  files.push(...generatedPages(root));
  return Object.fromEntries(files
    .map((file) => rel(root, file))
    .sort()
    .map((name) => [name, crypto.createHash('sha256').update(fs.readFileSync(path.join(root, name))).digest('hex')]));
}

/** The names whose bytes differ (or moved in or out). */
export function diffHashes(saved, now) {
  const names = [...new Set([...Object.keys(saved || {}), ...Object.keys(now || {})])].sort();
  return names.filter((name) => (saved || {})[name] !== (now || {})[name]);
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) main();

function main() {
  const write = process.argv.includes('--write');
  const savedFile = path.join(ROOT, FILE);

  if (write) {
    const hashes = hashTree(ROOT);
    fs.writeFileSync(savedFile, JSON.stringify({ algorithm: 'sha256', files: hashes }, null, 2) + '\n');
    console.log('dist-hashes: recorded ' + Object.keys(hashes).length + ' files in ' + FILE);
    process.exit(0);
  }

  if (!fs.existsSync(savedFile)) {
    console.error('dist-hashes: ' + FILE + ' is missing; record it with `npm run build:hashes`');
    process.exit(2);
  }
  const saved = JSON.parse(fs.readFileSync(savedFile, 'utf8')).files || {};
  const now = hashTree(ROOT);
  const changed = diffHashes(saved, now);
  if (!changed.length) {
    console.log('dist-hashes: the build output matches ' + FILE + ' (' + Object.keys(now).length + ' files)');
    process.exit(0);
  }
  console.error('dist-hashes: the build output differs from ' + FILE + '; a different toolchain or renderer moved these bytes:');
  for (const name of changed) {
    console.error('  ' + name + ': ' + (saved[name] || 'missing').slice(0, 12) + ' -> ' + (now[name] || 'missing').slice(0, 12));
  }
  console.error('Review the change, then re-record it with `npm run build:hashes`.');
  process.exit(1);
}
