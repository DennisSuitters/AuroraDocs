/**
 * The one way to measure a size in this project.
 *
 * The numbers in the docs, the budget check, the report and the drift guard all come from here,
 * with the options pinned, so a Node default change or a different call site cannot quietly move
 * every published figure. Source maps are never measured: they are for debugging, not transfer.
 *
 * gzip: level 9, the maximum a static host will apply.
 * brotli: quality 11, generic mode — the settings the documented numbers have always used.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { pluginFiles } from './plugin-files.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const GZIP_OPTIONS = { level: 9 };
export const BROTLI_OPTIONS = {
  params: {
    [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
    [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_GENERIC,
  },
};
// What a host that does not spend maximum effort will serve. Quality 11 is the like-for-like
// baseline; these are the realistic numbers for a CDN or `gzip -6` fallback.
export const GZIP6_OPTIONS = { level: 6 };
export const BROTLI9_OPTIONS = {
  params: {
    [zlib.constants.BROTLI_PARAM_QUALITY]: 9,
    [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_GENERIC,
  },
};

/**
 * The compressor output depends on the zlib build, not only on this project's code. Recording it
 * with the baseline means a Node upgrade asks for a deliberate re-measurement instead of reporting
 * a phantom size regression (or, worse, silently giving back budget headroom).
 */
const installedVersion = (name) => {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules', name, 'package.json'), 'utf8'));
    return pkg.version || 'unknown';
  } catch {
    return 'unknown';
  }
};

/** The installed JS and CSS minifier versions, shared by the baseline and the history rows. */
export const TOOL_VERSIONS = {
  esbuild: installedVersion('esbuild'),
  terser: installedVersion('terser'),
};

/** The toolchain that produced the numbers, not just the language. */
export const ENVIRONMENT = {
  node: process.versions.node,
  zlib: process.versions.zlib,
  platform: process.platform + '-' + process.arch,
  minifier: 'esbuild ' + TOOL_VERSIONS.esbuild + ' --minify (CSS); terser '
    + TOOL_VERSIONS.terser + ' (JS)',
  gzip: 'level 9',
  brotli: 'quality 11, generic mode',
};

/** The fields a saved baseline must agree on before its numbers are comparable. */
export const ENVIRONMENT_KEYS = ['node', 'zlib', 'platform', 'minifier'];

/** Brotli byte length with the project's pinned options. */
export function brotliSize(buf) {
  return zlib.brotliCompressSync(buf, BROTLI_OPTIONS).length;
}

/** What a browser downloads, plus the bytes on disk. */
export function measureBuffer(buf) {
  return {
    raw: buf.length,
    gzip: zlib.gzipSync(buf, GZIP_OPTIONS).length,
    gzip6: zlib.gzipSync(buf, GZIP6_OPTIONS).length,
    brotli: brotliSize(buf),
    brotli9: zlib.brotliCompressSync(buf, BROTLI9_OPTIONS).length,
  };
}

const measureCache = new Map();

export function measure(rel) {
  const file = path.join(ROOT, rel);
  const stat = fs.statSync(file);
  // Pages share most of their scripts and stylesheets; caching by file identity avoids compressing
  // the same bytes again for every page. A modified file gets a new stamp and is measured again.
  const stamp = [stat.size, stat.mtimeMs, stat.ctimeMs, stat.ino].join(':');
  const cached = measureCache.get(rel);
  if (cached && cached.stamp === stamp) return { ...cached.value };
  const value = measureBuffer(fs.readFileSync(file));
  measureCache.set(rel, { stamp, value });
  return { ...value };
}

export function kb(bytes) {
  return (bytes / 1024).toFixed(1);
}

/** The published files, in the order the documentation lists them. */
export const ARTIFACTS = [
  'dist/auroradocs.min.js',
  'dist/auroradocs.lite.min.js',
  'dist/auroradocs.full.min.js',
  'dist/auroradocs.min.css',
  'dist/auroradocs.js',
  'dist/auroradocs.esm.js',
  'dist/auroradocs.lite.js',
  'dist/auroradocs.full.js',
];

export function artifactSizes() {
  const out = {};
  for (const file of ARTIFACTS) out[file] = measure(file);
  return out;
}

/** Every shipped plugin, with its readable, minified and compressed sizes. */
export function pluginSizes() {
  const dir = path.join(ROOT, 'plugins');
  const minDir = path.join(ROOT, 'dist', 'plugins');
  return pluginFiles(ROOT)
    .map((file) => {
      const min = file.replace(/\.js$/, '.min.js');
      const minBuf = fs.readFileSync(path.join(minDir, min));
      return {
        file,
        min,
        source: fs.statSync(path.join(dir, file)).size,
        minified: minBuf.length,
        ...measureBuffer(minBuf),
      };
    });
}

/** The files a page loads, relative to the project root, in load order and without duplicates. */
export function pageFiles(htmlRel) {
  const html = fs.readFileSync(path.join(ROOT, htmlRel), 'utf8');
  const base = path.dirname(path.join(ROOT, htmlRel));
  const refs = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)]
    .map((m) => m[1].replace(/^\.\//, ''))
    .filter((p) => !/^(?:[a-z]+:)?\/\//i.test(p))
    .map((ref) => path.relative(ROOT, path.resolve(base, ref)))
    .filter((file) => fs.existsSync(path.join(ROOT, file)));
  return [...new Set(refs)];
}

/**
 * What a set of separate downloads costs. Files are counted and compressed one by one because a
 * browser fetches them separately, so the sum is the real transfer cost, not a concatenation.
 */
function sumPayload(files) {
  const totals = { files: 0, raw: 0, gzip: 0, brotli: 0 };
  for (const file of files) {
    const size = measure(file);
    totals.files++;
    totals.raw += size.raw;
    totals.gzip += size.gzip;
    totals.brotli += size.brotli;
  }
  return totals;
}

/** What a page actually downloads: every local script and stylesheet it references. */
export function pagePayload(htmlRel) {
  return sumPayload(pageFiles(htmlRel));
}

/** What a named set of separate downloads costs, for the reference configurations. */
export function setPayload(files) {
  return sumPayload(files);
}

/** The data folders that ship and load at run time but are not scripts or stylesheets. */
export function assetSizes() {
  const out = {};
  for (const dir of ['lang', 'plugins/blocks/content', 'plugins/templates/content', 'vendor', 'sw']) {
    const root = path.join(ROOT, dir);
    let files = 0, raw = 0;
    const walk = (current) => {
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) walk(full);
        else { files++; raw += fs.statSync(full).size; }
      }
    };
    if (fs.existsSync(root)) walk(root);
    out[dir] = { files, raw };
  }
  return out;
}

/** A one-line description used in tables: "170.3 KB (49.8 KB gzip, 42.7 KB brotli)". */
export function describe(m) {
  return kb(m.raw) + ' KB (' + kb(m.gzip) + ' KB gzip, ' + kb(m.brotli) + ' KB brotli)';
}
