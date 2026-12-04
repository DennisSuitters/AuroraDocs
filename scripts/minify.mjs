/** One esbuild invocation, used by every cost tool so they all measure the same transform. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from './compressed-size.mjs';

const ESBUILD = process.env.ESBUILD || path.join(ROOT, 'node_modules', '.bin', 'esbuild');

/** Minify `source` with the build's flags and return the bytes. */
export function minified(source, ext = '.js') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-min-'));
  const input = path.join(dir, 'in' + ext);
  const output = path.join(dir, 'out' + ext);
  try {
    fs.writeFileSync(input, source);
    execFileSync(ESBUILD, [input, '--minify', '--outfile=' + output, '--log-level=warning'], {
      cwd: ROOT,
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return fs.readFileSync(output);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
