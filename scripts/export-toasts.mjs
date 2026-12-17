#!/usr/bin/env node
// Copy the public AuroraToasts files into <out>/AuroraToasts for a static host. Point the host's
// `/AuroraToasts/` alias at that folder, or copy it into the web root, so pages that load the
// standalone toast script and stylesheet work without the dev server.
//
//   node scripts/export-toasts.mjs --out public
import fs from 'node:fs';
import path from 'node:path';
import { TOASTS_MOUNT, TOASTS_ROOT, toastPath } from './toasts-project.mjs';

const args = process.argv.slice(2);
let out = '';
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--help' || arg === '-h') {
    console.log('Usage: node scripts/export-toasts.mjs --out <folder>');
    process.exit(0);
  }
  if (arg === '--out') out = args[++i] || '';
  else if (arg.startsWith('--out=')) out = arg.slice('--out='.length);
  else {
    console.error('export-toasts: unknown option: ' + arg);
    process.exit(2);
  }
}
if (!out) {
  console.error('Usage: node scripts/export-toasts.mjs --out <folder>');
  process.exit(2);
}

const toastRoot = fs.realpathSync(TOASTS_ROOT);
let outDir = path.resolve(out);
try { outDir = fs.realpathSync(outDir); } catch {}
const dest = path.join(outDir, TOASTS_MOUNT.replace(/^\//, ''));
if (dest === toastRoot || dest.startsWith(toastRoot + path.sep)
  || toastRoot.startsWith(dest + path.sep)) {
  console.error('export-toasts: refusing to write ' + dest + ': it overlaps the toast source at ' + toastRoot);
  process.exit(2);
}

const files = ['LICENSE', 'auroratoasts.css', 'auroratoasts.js', 'auroratoasts.mjs',
  'aurora-toastr.js', 'aurora-toastr.mjs'];
for (const file of files) {
  if (!fs.existsSync(toastPath(file))) {
    console.error('export-toasts: missing ' + toastPath(file));
    process.exit(1);
  }
}
for (const file of ['auroratoasts.min.js', 'auroratoasts.min.css']) {
  if (!fs.existsSync(toastPath('dist', file))) {
    console.error('export-toasts: missing ' + toastPath('dist', file) + ' (run npm run build in AuroraToasts)');
    process.exit(1);
  }
}

fs.rmSync(dest, { recursive: true, force: true });
fs.mkdirSync(dest, { recursive: true });
for (const file of files) fs.copyFileSync(toastPath(file), path.join(dest, file));
fs.cpSync(toastPath('dist'), path.join(dest, 'dist'), { recursive: true });
console.log('export-toasts: copied ' + TOASTS_ROOT + ' to ' + dest);
