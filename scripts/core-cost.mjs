/**
 * Where the core's compressed bytes come from.
 *
 * The core is a concatenation, not a module graph, so there is nothing for a metafile to attribute:
 * every byte belongs to one input file. Instead this measures each file by leaving it out —
 * concatenate the core minus one file, minify it with the same esbuild flags as the build, and
 * compress it. The difference from the whole core is what that file costs in brotli bytes.
 *
 * Leave-one-out is not additive: the files share one compression dictionary, so the column adds up
 * to slightly more (or less) than the whole. It is still the honest way to rank them, and it needs
 * no markers in the shipped build.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, brotliSize } from './compressed-size.mjs';
import { minified } from './minify.mjs';

/** The load order from build-core.js, so this can never drift from the shipped bundle. */
export function coreModules() {
  const source = fs.readFileSync(path.join(ROOT, 'build-core.js'), 'utf8');
  const start = source.indexOf('const CORE = [');
  const end = source.indexOf('];', start);
  if (start < 0 || end < 0) throw new Error('core-cost: cannot find the CORE list in build-core.js');
  return [...source.slice(start, end).matchAll(/'([\w-]+)'/g)].map((m) => m[1]);
}

function concat(names, read) {
  return names.map((n) => '\n/* ===== ' + n + '.js ===== */\n' + read(n) + '\n').join('');
}

function coreReader() {
  const cache = new Map();
  return (n) => {
    if (!cache.has(n)) cache.set(n, fs.readFileSync(path.join(ROOT, 'js', n + '.js'), 'utf8'));
    return cache.get(n);
  };
}

function coreTotal(names, read) {
  return brotliSize(minified(concat(names, read)));
}

/**
 * @returns {{ total: number, modules: Record<string, number> }} `total` is the brotli size of the
 * core's source as this tool builds it; `modules` is the brotli cost of each file, keyed by path.
 */
export function leaveOneOut() {
  const names = coreModules();
  const read = coreReader();
  const total = coreTotal(names, read);
  const modules = {};
  for (const name of names) {
    modules['js/' + name + '.js'] = total - coreTotal(names.filter((n) => n !== name), read);
  }
  return { total, modules };
}

/** One ad-hoc group, for "what would dropping these files save" questions. */
export function costWithout(drop) {
  const names = coreModules();
  const missing = drop.filter((n) => !names.includes(n));
  if (missing.length) throw new Error('core-cost: not a core module: ' + missing.join(', '));
  const read = coreReader();
  return coreTotal(names, read) - coreTotal(names.filter((n) => !drop.includes(n)), read);
}
