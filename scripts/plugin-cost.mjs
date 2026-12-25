/**
 * What each plugin costs inside the full bundle.
 *
 * This is the expensive counterpart to `pluginSizes()`: it uses the already-minified parts (the
 * core plus every `plugins/*.min.js` except the example demo the full bundle omits), then drops
 * one plugin at a time and compresses the result. That is a close approximation of the build's one-pass minification and
 * takes about twenty seconds at brotli quality 11, so it is on demand (`npm run cost -- --plugins`)
 * rather than part of `npm run check`.
 *
 * For the download decision, the standalone compressed sizes in the plugin table are the real
 * number: pages load plugins as separate scripts.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { ROOT, BROTLI_OPTIONS } from './compressed-size.mjs';
import { pluginFiles } from './plugin-files.mjs';

function brotli(buf) {
  return zlib.brotliCompressSync(buf, BROTLI_OPTIONS).length;
}

/** @returns {{ total: number, costs: Record<string, number> }} */
export function pluginCosts() {
  const dir = path.join(ROOT, 'plugins');
  const files = pluginFiles(ROOT, { minified: true }).filter((f) => f !== 'example/aurora-example.min.js');
  const core = fs.readFileSync(path.join(ROOT, 'dist', 'auroradocs.min.js'));
  const chunks = files.map((f) => fs.readFileSync(path.join(dir, f)));
  const total = brotli(Buffer.concat([core, ...chunks]));
  const costs = {};
  for (let i = 0; i < files.length; i++) {
    const without = Buffer.concat([core, ...chunks.filter((_, j) => j !== i)]);
    costs['plugins/' + files[i]] = total - brotli(without);
  }
  return { total, costs };
}
