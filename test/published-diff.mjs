// The published-package comparison must see version and dist differences and say nothing when the
// trees agree. A synthetic package keeps the test offline and deterministic.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};
const run = (...args) => execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'published-diff.mjs'), ...args], {
  cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
});

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-published-'));
fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(dir, 'package.json'));
fs.cpSync(path.join(ROOT, 'dist'), path.join(dir, 'dist'), { recursive: true });

let out = run('--dir', dir, '--json');
let data = JSON.parse(out);
check('an identical package reports no differences', data.differences.length === 0, JSON.stringify(data.differences));

const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
pkg.version = '0.0.0-test';
fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(pkg));
fs.appendFileSync(path.join(dir, 'dist', 'auroradocs.min.js'), ' ');
let failed = false;
try { run('--dir', dir, '--json'); } catch (e) { failed = true; out = String(e.stdout || ''); }
data = JSON.parse(out);
check('a changed version and size are reported', failed && data.differences.some((d) => d.kind === 'version')
  && data.differences.some((d) => d.kind === 'size'), JSON.stringify(data.differences));

fs.rmSync(dir, { recursive: true, force: true });
console.log(ok + '/' + total + ' published-package checks pass');
process.exit(ok === total ? 0 : 1);
