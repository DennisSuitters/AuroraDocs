// The reconciler must be safe to try: --dry-run reports what it would raise without writing a
// ceiling, a changelog line or a generated page.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : '  ' + String(detail).slice(0, 400)));
};

const missing = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'size-reconcile.mjs')], { cwd: ROOT, encoding: 'utf8' });
check('refuses to run without a reason', missing.status === 2 && /usage/.test(missing.stderr), missing.stderr);

const dry = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'size-reconcile.mjs'), '--dry-run', 'a dry run'], { cwd: ROOT, encoding: 'utf8' });
check('a dry run exits successfully and names what it would do', dry.status === 0 && /would reconcile \d+ ceiling/.test(dry.stdout), dry.stdout + dry.stderr);

console.log(`${ok}/${total} size reconcile checks pass`);
if (ok !== total) process.exitCode = 1;
