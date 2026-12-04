// Manifest dependency hygiene: declared modules exist, are used by the plugins that declare them,
// and are not shipped for nobody. The browser half is in test/plugin-registry.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

let out;
try {
  out = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'plugin-deps.mjs'), '--json'], {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
} catch (err) {
  out = String(err.stdout || '');
}
const data = JSON.parse(out);
check('the manifest has no broken or unused dependencies', data.problems.length === 0, data.problems.join(' | '));
check('every module is required by at least one plugin', data.modules.every((m) => m.requiredBy > 0));

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins', 'manifest.json'), 'utf8'));
check('the manifest names a global for every module', manifest.modules.every((m) => /^[A-Za-z_$][\w$]*$/.test(m.global || '')));

console.log(ok + '/' + total + ' plugin dependency checks pass');
process.exit(ok === total ? 0 : 1);
