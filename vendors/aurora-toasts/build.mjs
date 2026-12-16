#!/usr/bin/env node
/* AuroraToasts — rebuild the minified package files, or check them without writing.
 *
 *   node build.mjs            write aurora-toasts.min.js + .map, .min.css, aurora-toastr.min.js
 *   node build.mjs --check    compare the shipped minified files with a fresh build
 *
 * The minifiers are pinned and fetched with npx, so the same source gives the same bytes on any
 * machine. The source map uses the repository path `vendors/aurora-toasts/aurora-toasts.js` to
 * match the standalone copy used by AuroraDocs.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const TERSER = 'terser@5.19.2';
const ESBUILD = 'esbuild@0.25.0';
const CHECK = process.argv.includes('--check');

const versionProblems = () => {
  const pkg = JSON.parse(readFileSync(join(HERE, 'package.json'), 'utf8'));
  const js = readFileSync(join(HERE, 'aurora-toasts.js'), 'utf8');
  const m = js.match(/var VERSION = '([^']+)'/);
  const out = [];
  if (!m) out.push('aurora-toasts.js has no VERSION constant');
  if (!pkg.version) out.push('package.json has no version');
  if (m && pkg.version !== m[1]) out.push('package.json says ' + pkg.version + ' but aurora-toasts.js says ' + m[1]);
  for (const file of ['aurora-toasts.min.js', 'aurora-toasts.min.js.map', 'aurora-toasts.min.css', 'aurora-toastr.min.js',
    'aurora-toastr.js', 'aurora-toasts.mjs', 'aurora-toastr.mjs', 'index.d.ts', 'toastr.d.ts']) {
    if (!existsSync(join(HERE, file))) out.push('missing ' + file);
  }
  return { problems: out, version: m ? m[1] : '?' };
};

function build() {
  const tmp = mkdtempSync(join(tmpdir(), 'aurora-toasts-build-'));
  try {
    const repoVendor = join(tmp, 'vendors', 'aurora-toasts');
    mkdirSync(repoVendor, { recursive: true });
    copyFileSync(join(HERE, 'aurora-toasts.js'), join(repoVendor, 'aurora-toasts.js'));
    copyFileSync(join(HERE, 'aurora-toastr.js'), join(repoVendor, 'aurora-toastr.js'));
    execFileSync('npx', ['--yes', TERSER, 'vendors/aurora-toasts/aurora-toasts.js',
      '--compress', 'passes=3', '--mangle', '--format', 'comments=false',
      '--source-map', "filename='aurora-toasts.min.js',url=false",
      '-o', join(repoVendor, 'aurora-toasts.min.js')], { cwd: tmp, stdio: ['ignore', 'ignore', 'inherit'] });
    execFileSync('npx', ['--yes', TERSER, 'vendors/aurora-toasts/aurora-toastr.js',
      '--compress', 'passes=3', '--mangle', '--format', 'comments=false',
      '-o', join(repoVendor, 'aurora-toastr.min.js')], { cwd: tmp, stdio: ['ignore', 'ignore', 'inherit'] });
    execFileSync('npx', ['--yes', ESBUILD, join(HERE, 'aurora-toasts.css'),
      '--bundle', '--minify', '--outfile=' + join(tmp, 'aurora-toasts.min.css'), '--log-level=warning'],
      { stdio: ['ignore', 'ignore', 'inherit'] });
    return {
      'aurora-toasts.min.js': readFileSync(join(repoVendor, 'aurora-toasts.min.js')),
      'aurora-toasts.min.js.map': readFileSync(join(repoVendor, 'aurora-toasts.min.js.map')),
      'aurora-toastr.min.js': readFileSync(join(repoVendor, 'aurora-toastr.min.js')),
      'aurora-toasts.min.css': readFileSync(join(tmp, 'aurora-toasts.min.css'))
    };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const { problems, version } = versionProblems();
if (problems.length) {
  for (const p of problems) console.error('aurora-toasts: ' + p);
  process.exit(1);
}
const built = build();
if (CHECK) {
  let stale = 0;
  for (const [name, data] of Object.entries(built)) {
    const file = join(HERE, name);
    if (!existsSync(file) || !readFileSync(file).equals(data)) {
      console.error('stale: ' + name + ' (run node build.mjs)');
      stale++;
    }
  }
  if (stale) process.exit(1);
  console.log('aurora-toasts ' + version + ' package is current');
} else {
  for (const [name, data] of Object.entries(built)) writeFileSync(join(HERE, name), data);
  console.log('aurora-toasts ' + version + ' minified files rebuilt');
}
