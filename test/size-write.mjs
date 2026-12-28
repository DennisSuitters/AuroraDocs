// `sizes:write` must be deterministic and must not change anything when the tree is already in
// sync. Without this, a date or an iteration order could make every run rewrite the docs, hiding a
// real diff in noise — and the baseline's determinism is what lets CI trust `sizes:check`.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['docs/API.md', 'docs/FILES.md', 'README.md', 'CHANGELOG.md', 'size-baseline.json', 'size-history.jsonl', 'size-budget.json', 'build-stamp.json'];
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, file))).digest('hex');
const before = Object.fromEntries(FILES.map((f) => [f, fs.existsSync(path.join(ROOT, f)) ? hash(f) : 'missing']));

let exit = 0;
try {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'size-report.mjs'), '--write'], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024,
  });
} catch (err) {
  exit = err.status || 1;
  console.log(String(err.stdout || err.stderr || err.message).slice(0, 2000));
}
check('sizes:write succeeds on a current tree', exit === 0, exit ? 'exit ' + exit : 'exit 0');

const changed = FILES.filter((f) => before[f] !== 'missing' && hash(f) !== before[f]);
check('sizes:write rewrites nothing when the documentation is current', changed.length === 0,
  changed.length ? 'changed: ' + changed.join(', ') : 'all ' + FILES.length + ' files unchanged');
check('the build stamp is present for the size checks', fs.existsSync(path.join(ROOT, 'build-stamp.json')));

console.log(ok + '/' + total + ' size-write checks pass');
process.exit(ok === total ? 0 : 1);
