#!/usr/bin/env node
/* Builds the JSON indexes the CMS plugins read.
 *
 *   node scripts/cms-index.mjs --root pages --out index.json [--base /] \
 *     [--media media --media-out media.json]
 *
 * Pages are .html files with an optional <name>.json sidecar { id, slug, title, excerpt,
 * status, lang, updatedAt }. Missing fields fall back to the file, the HTML or a default.
 * updatedAt comes from the sidecar; without one the row has no date and no lastmod.
 * Output: { pages: [{ id, title, slug, url, path, status, lang, excerpt, summary,
 * updatedAt, lastmod? }] }, sorted by title.
 *
 * Media output keeps the shape plugins/media-files reads: { items: [{ id, name, title,
 * src, kind, label, size }] }. src is relative to the folder of --media-out and each of its
 * path segments is URL-encoded, so a file name with a space, '#', '?' or umlaut stays a working
 * link. A bad page is warned about and skipped. Exit 1 only for bad arguments or an output file
 * it cannot write.
 */
import { readdir, readFile, stat, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const STATUSES = ['draft', 'in-review', 'published', 'scheduled'];
const ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const KIND = {
  pdf: 'pdf', mp4: 'video', webm: 'video', ogg: 'video', mp3: 'audio', wav: 'audio', m4a: 'audio',
  svg: 'image', png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', avif: 'image'
};
const LABEL = { pdf: 'PDF', video: 'Video', audio: 'Audio', image: 'Image' };

function warn(text) { process.stderr.write('warn: ' + text + '\n'); }
function fail(text) { process.stderr.write('cms-index: ' + text + '\n'); process.exit(1); }

function options(argv) {
  const out = { base: '/' };
  const names = { root: 'root', out: 'out', base: 'base', media: 'media', 'media-out': 'mediaOut' };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) fail('unknown argument: ' + arg);
    const eq = arg.indexOf('=');
    const key = eq < 0 ? arg.slice(2) : arg.slice(2, eq);
    if (key === 'help') { process.stdout.write('usage: cms-index.mjs --root DIR --out FILE [--base /] [--media DIR --media-out FILE]\n'); process.exit(0); }
    const value = eq < 0 ? argv[++i] : arg.slice(eq + 1);
    if (!names[key]) fail('unknown option: --' + key);
    if (value === undefined || value === '') fail('--' + key + ' needs a value');
    out[names[key]] = value;
  }
  if (!out.root) fail('--root is required');
  if (!out.out) fail('--out is required');
  if (out.media && !out.mediaOut) fail('--media needs --media-out');
  return out;
}

/** '/', or one leading and one trailing slash: 'de/' becomes '/de/'. */
function baseOf(value) {
  let base = String(value == null ? '' : value).trim();
  if (!base || base === '/') return '/';
  if (!base.startsWith('/')) base = '/' + base;
  return base.endsWith('/') ? base : base + '/';
}

async function walk(dir, accept) {
  const found = [];
  const entries = await readdir(dir, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...await walk(full, accept));
    else if (accept(entry.name)) found.push(full);
  }
  return found;
}

function plain(html, max) {
  const text = String(html)
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  return text.slice(0, max - 1).trimEnd() + '…';
}

function clean(value, max) { return typeof value === 'string' ? value.trim().slice(0, max) : ''; }
function between(html, re) { const match = re.exec(html); return match ? match[1] : ''; }

/** A valid sidecar date as ISO, or '' when the sidecar has none. */
function dateOf(value) {
  const at = typeof value === 'string' ? Date.parse(value) : NaN;
  return isNaN(at) ? '' : new Date(at).toISOString();
}

/** The content of <meta name="description">, in either attribute order. */
function metaDescription(html) {
  return between(html, /<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i)
    || between(html, /<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i);
}

async function page(file, base) {
  const name = path.basename(file).replace(/\.html?$/i, '');
  const sidecar = file.replace(/\.html?$/i, '.json');
  let meta = {};
  try {
    meta = JSON.parse(await readFile(sidecar, 'utf8'));
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) {
      warn(path.basename(sidecar) + ': sidecar must be a JSON object, page skipped');
      return null;
    }
  } catch (err) {
    if (err.code !== 'ENOENT') { warn(path.basename(sidecar) + ': ' + err.message + ', page skipped'); return null; }
  }
  const id = clean(meta.id, 64) || name;
  if (!ID.test(id)) { warn(path.basename(file) + ': id "' + id + '" is not a safe page id, page skipped'); return null; }
  const slug = clean(meta.slug, 200) || id;
  if (!SLUG.test(slug)) { warn(path.basename(file) + ': slug "' + slug + '" is not a safe slug, page skipped'); return null; }
  const html = await readFile(file, 'utf8');
  const title = clean(meta.title, 120)
    || plain(between(html, /<title[^>]*>([\s\S]*?)<\/title>/i), 120)
    || plain(between(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i), 120)
    || name;
  const excerpt = clean(meta.excerpt, 200) || plain(metaDescription(html), 200)
    || plain(between(html, /<p[^>]*>([\s\S]*?)<\/p>/i), 200);
  const updatedAt = dateOf(meta.updatedAt);
  const status = STATUSES.includes(meta.status) ? meta.status : 'draft';
  if (meta.status !== undefined && !STATUSES.includes(meta.status)) {
    warn(path.basename(file) + ': unknown status "' + meta.status + '", using draft');
  }
  const url = base + slug;
  const row = { id, title, slug, url, path: url, status, lang: clean(meta.lang, 32),
    excerpt, summary: excerpt, updatedAt };
  if (updatedAt) row.lastmod = updatedAt.slice(0, 10);
  return row;
}

function mediaId(name, seen) {
  const base = name.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'item';
  const root = ID.test(base) ? base : 'item';
  let id = root;
  for (let n = 2; seen.has(id); n++) id = (root.slice(0, 60) + '-' + n).slice(0, 64);
  seen.add(id);
  return id;
}

async function media(dir, baseDir) {
  const files = await walk(dir, (name) => !!KIND[path.extname(name).slice(1).toLowerCase()]);
  const seen = new Set();
  const rows = await Promise.all(files.map(async (file) => {
    const ext = path.extname(file).slice(1).toLowerCase();
    const stem = path.basename(file).replace(/\.[^.]+$/, '');
    // Each segment is encoded, so a space, '#', '?' or umlaut in a file name cannot break the
    // link. The '/' separators stay, and src stays relative to the media index folder.
    const src = path.relative(baseDir, file).split(path.sep).join('/')
      .split('/').map(encodeURIComponent).join('/');
    return {
      id: mediaId(stem, seen), name: stem, title: stem,
      src,
      kind: KIND[ext], label: LABEL[KIND[ext]], size: (await stat(file)).size
    };
  }));
  return rows.sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0));
}

async function writeJson(file, value, summary) {
  try {
    await mkdir(path.dirname(path.resolve(file)), { recursive: true });
    await writeFile(file, JSON.stringify(value, null, 2) + '\n', 'utf8');
  } catch (err) { fail('cannot write ' + file + ': ' + err.message); }
  process.stdout.write('cms-index: ' + summary + ' -> ' + file + '\n');
}

async function main() {
  const cfg = options(process.argv.slice(2));
  const base = baseOf(cfg.base);
  let files;
  try { files = await walk(path.resolve(cfg.root), (name) => /\.html?$/i.test(name)); }
  catch (err) { fail('cannot read --root ' + cfg.root + ': ' + err.message); }

  const pages = [];
  const seen = new Set();
  for (const file of files) {
    let row = null;
    try { row = await page(file, base); }
    catch (err) { warn(path.basename(file) + ': ' + err.message + ', page skipped'); }
    if (!row) continue;
    if (seen.has(row.id)) { warn(path.basename(file) + ': duplicate id "' + row.id + '", page skipped'); continue; }
    seen.add(row.id);
    pages.push(row);
  }
  pages.sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : a.id < b.id ? -1 : 1));
  await writeJson(cfg.out, { pages }, pages.length + ' page' + (pages.length === 1 ? '' : 's'));
  if (!cfg.media) return;
  const mediaRoot = path.resolve(cfg.media);
  const mediaBase = path.dirname(path.resolve(cfg.mediaOut));
  const under = path.relative(mediaBase, mediaRoot);
  if (under === '..' || under.startsWith('..' + path.sep) || path.isAbsolute(under)) {
    fail('--media-out must be inside or above the media folder, so src has no parent segment');
  }
  let items;
  try { items = await media(mediaRoot, mediaBase); }
  catch (err) { fail('cannot read --media ' + cfg.media + ': ' + err.message); }
  await writeJson(cfg.mediaOut, { items }, items.length + ' media item' + (items.length === 1 ? '' : 's'));
}

main().catch((err) => fail(err && err.message ? err.message : String(err)));
