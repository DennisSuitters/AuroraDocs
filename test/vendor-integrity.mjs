// Third-party files are outside the build, so their integrity is its own check: the manifest must
// exist, match every file under vendor/, and be regenerated deliberately when a file changes.
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const manifest = path.join(ROOT, 'vendor-integrity.json');
check('the vendor manifest exists', fs.existsSync(manifest), manifest);
if (!fs.existsSync(manifest)) {
  console.log(ok + '/' + total + ' vendor checks pass');
  process.exit(1);
}

let exit = 0;
let output = '';
try {
  output = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'vendor-manifest.mjs'), '--check'], {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
} catch (err) {
  exit = err.status || 1;
  output = String(err.stdout || '') + String(err.stderr || '');
}
check('vendor/ matches its manifest', exit === 0, output.trim().split('\n').slice(0, 3).join(' | '));

const saved = JSON.parse(fs.readFileSync(manifest, 'utf8')).files || {};
const names = Object.keys(saved);
check('the manifest records the third-party files', names.length >= 4, names.length + ' files');
check('every recorded file is a real vendor file',
  names.every((n) => fs.existsSync(path.join(ROOT, 'vendor', n))), names.filter((n) => !fs.existsSync(path.join(ROOT, 'vendor', n))).join(', '));
check('every recorded file has a sha256', names.every((n) => /^[a-f0-9]{64}$/.test(saved[n].sha256 || '')));

const toastDir = path.join(ROOT, 'vendors', 'aurora-toasts');
const toastPkg = JSON.parse(fs.readFileSync(path.join(toastDir, 'package.json'), 'utf8'));
const toastSrc = fs.readFileSync(path.join(toastDir, 'aurora-toasts.js'), 'utf8');
const toastVersion = (toastSrc.match(/var VERSION = '([^']+)'/) || [])[1];
check('the toast package version matches its source',
  !!toastVersion && toastPkg.version === toastVersion, toastPkg.version + ' vs ' + (toastVersion || 'none'));
const toastFiles = toastPkg.files || [];
check('the toast package ships each listed file',
  toastFiles.every((f) => fs.existsSync(path.join(toastDir, f))),
  toastFiles.filter((f) => !fs.existsSync(path.join(toastDir, f))).join(', '));
check('the toast package has one build path',
  !fs.existsSync(path.join(toastDir, 'build.mjs')) && !toastPkg.scripts && !toastFiles.includes('build.mjs'),
  JSON.stringify({ buildFile: fs.existsSync(path.join(toastDir, 'build.mjs')), scripts: toastPkg.scripts }));
check('the root package leaves out no toast source file',
  !((JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).files) || []).some((f) => String(f).includes('vendors/aurora-toasts')),
  'unexpected exclusion in package.json files');

console.log(ok + '/' + total + ' vendor checks pass');
process.exit(ok === total ? 0 : 1);
