#!/usr/bin/env node
/* Reports which media files the pages use, which are unused, and which are referenced
 * but missing from the media index.
 *
 * Usage:
 *   node scripts/media-usage.mjs --root pages --media media.json [--json report.json] \
 *     [--ignore GLOBS] [--fail-on-missing] [--fail-on-unused]
 *
 * --ignore takes a comma-separated list of glob patterns (`.` is literal, `*` and `?` are
 * wildcards), matched against the normalised src and case-sensitive; repeat the option to add
 * more. An ignored src is left out of both the unused and the missing list, so a known-but-odd
 * file can stay in the index without failing a check.
 *
 * It reads <img src|srcset>, <source src|srcset>, <video src|poster>, <a href> to a media
 * file, and url(...) inside style attributes and <style> blocks. Absolute URLs are ignored:
 * this checks the local index.
 * Output: { used: [{ src, pages[] }], unused: [src], missing: [{ src, pages[] }] }
 * Exit 1 with --fail-on-missing and a missing file, or with --fail-on-unused and an unused
 * file; 0 otherwise.
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const MEDIA_EXT = /\.(pdf|mp4|webm|ogg|mp3|wav|m4a|svg|png|jpe?g|gif|webp|avif)$/i;

function fail(message) {
  process.stderr.write('media-usage: ' + message + '\n');
  process.exit(1);
}

function parseArgs(argv) {
  const out = { failOnMissing: false, failOnUnused: false, json: '', ignore: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--fail-on-missing') { out.failOnMissing = true; continue; }
    if (arg === '--fail-on-unused') { out.failOnUnused = true; continue; }
    if (!arg.startsWith('--')) fail('unknown argument: ' + arg);
    const eq = arg.indexOf('=');
    const key = eq < 0 ? arg.slice(2) : arg.slice(2, eq);
    const value = eq < 0 ? argv[++i] : arg.slice(eq + 1);
    if (value === undefined || value === '') fail('--' + key + ' needs a value');
    if (key === 'root') out.root = value;
    else if (key === 'media') out.media = value;
    else if (key === 'json') out.json = value;
    else if (key === 'ignore') out.ignore.push(...value.split(',').map((part) => part.trim()).filter(Boolean));
    else fail('unknown option: --' + key);
  }
  if (!out.root) fail('--root is required');
  if (!out.media) fail('--media is required');
  return out;
}

async function walk(dir) {
  const found = [];
  const entries = await readdir(dir, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...await walk(full));
    else if (/\.html?$/i.test(entry.name)) found.push(full);
  }
  return found;
}

/** A comparable local path: no query, fragment, leading ./ or /. */
function normalise(src) {
  let value = String(src == null ? '' : src).trim().replace(/&amp;/g, '&');
  if (!value || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(value)) return '';
  value = value.split('#')[0].split('?')[0].replace(/\\/g, '/');
  while (value.startsWith('./')) value = value.slice(2);
  while (value.startsWith('/')) value = value.slice(1);
  try { value = decodeURI(value); } catch (err) { /* keep the raw value */ }
  return value;
}

function attr(html, tag, name) {
  const out = [];
  const tags = new RegExp('<' + tag + '\\b[^>]*>', 'gi');
  const wanted = new RegExp('\\b' + name + '\\s*=\\s*("([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i');
  let match;
  while ((match = tags.exec(html))) {
    const a = wanted.exec(match[0]);
    if (a) out.push(a[2] !== undefined ? a[2] : a[3] !== undefined ? a[3] : a[4]);
  }
  return out;
}

/** One glob: every character is literal except `*` (any run) and `?` (one character). */
function globOf(pattern) {
  let out = '';
  for (const ch of pattern) {
    if (ch === '*') out += '.*';
    else if (ch === '?') out += '.';
    else out += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + out + '$');
}

/** Each URL in a srcset, without its width or density descriptor. */
function srcsetUrls(value) {
  return String(value).split(',').map((part) => part.trim().split(/\s+/)[0]).filter(Boolean);
}

/** Every url(...) in a CSS string that names a media file. */
function cssUrls(css, refs) {
  const url = /url\(\s*['"]?([^'")]+)['"]?\s*\)/gi;
  let item;
  while ((item = url.exec(css))) if (MEDIA_EXT.test(item[1])) refs.push(item[1]);
}

function refsOf(html) {
  const refs = [];
  refs.push(...attr(html, 'img', 'src'));
  refs.push(...attr(html, 'source', 'src'));
  refs.push(...attr(html, 'video', 'src'));
  refs.push(...attr(html, 'video', 'poster'));
  attr(html, 'img', 'srcset').forEach((value) => refs.push(...srcsetUrls(value)));
  attr(html, 'source', 'srcset').forEach((value) => refs.push(...srcsetUrls(value)));
  attr(html, 'a', 'href').forEach((href) => { if (MEDIA_EXT.test(href)) refs.push(href); });
  const style = /style\s*=\s*("([^"]*)"|'([^']*)')/gi;
  let match;
  while ((match = style.exec(html))) cssUrls(match[2] !== undefined ? match[2] : match[3], refs);
  const block = /<style[^>]*>([\s\S]*?)<\/style>/gi;
  while ((match = block.exec(html))) cssUrls(match[1], refs);
  return refs;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let data;
  try {
    data = JSON.parse(await readFile(args.media, 'utf8'));
  } catch (err) {
    fail('cannot read --media ' + args.media + ': ' + err.message);
  }
  const rows = Array.isArray(data) ? data : data && Array.isArray(data.items) ? data.items : [];
  const ignores = args.ignore.map(globOf);
  const ignored = (src) => ignores.some((re) => re.test(src));

  // An index stores srcs relative to the media folder; a page may write them with a prefix
  // such as media/ or /media/. Exact matches win, then a unique suffix match is accepted.
  const known = new Map();
  rows.forEach((row) => {
    if (!row || typeof row !== 'object' || typeof row.src !== 'string') return;
    const src = normalise(row.src);
    if (src) known.set(src, row);
  });
  function canonical(src) {
    if (known.has(src)) return src;
    let hit = '';
    for (const key of known.keys()) {
      if (src.endsWith('/' + key) || key.endsWith('/' + src)) {
        if (hit) return '';
        hit = key;
      }
    }
    return hit;
  }

  let files;
  try {
    files = await walk(path.resolve(args.root));
  } catch (err) {
    fail('cannot read --root ' + args.root + ': ' + err.message);
  }

  const used = new Map();
  const missing = new Map();
  for (const file of files) {
    const page = path.relative(path.resolve(args.root), file).split(path.sep).join('/');
    const html = await readFile(file, 'utf8');
    const seen = new Set();
    refsOf(html).forEach((ref) => {
      const src = normalise(ref);
      if (!src || seen.has(src)) return;
      seen.add(src);
      const match = canonical(src);
      if (match) {
        if (!used.has(match)) used.set(match, []);
        if (!used.get(match).includes(page)) used.get(match).push(page);
      } else if (MEDIA_EXT.test(src) && !ignored(src)) {
        if (!missing.has(src)) missing.set(src, []);
        if (!missing.get(src).includes(page)) missing.get(src).push(page);
      }
    });
  }

  const usedRows = [...used].map(([src, pages]) => ({ src, pages: pages.sort() }))
    .sort((a, b) => (a.src < b.src ? -1 : 1));
  const unused = [...known.keys()].filter((src) => !used.has(src) && !ignored(src)).sort();
  const missingRows = [...missing].map(([src, pages]) => ({ src, pages: pages.sort() }))
    .sort((a, b) => (a.src < b.src ? -1 : 1));
  const report = { used: usedRows, unused, missing: missingRows };

  process.stdout.write('media-usage: ' + usedRows.length + ' used, ' + unused.length
    + ' unused, ' + missingRows.length + ' missing\n');
  if (args.json) {
    try {
      await writeFile(args.json, JSON.stringify(report, null, 2) + '\n', 'utf8');
    } catch (err) {
      fail('cannot write --json ' + args.json + ': ' + err.message);
    }
  }
  if (args.failOnMissing && missingRows.length) process.exit(1);
  if (args.failOnUnused && unused.length) process.exit(1);
}

main().catch((err) => fail(err && err.message ? err.message : String(err)));
