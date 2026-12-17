// Run the standalone AuroraToasts project's own checks from the AuroraDocs gate. Its build,
// runtime, style, package and browser tests live beside the toast source, so a toast change
// cannot bypass them. The package script owns which files the tests run.
import { spawnSync } from 'node:child_process';
import { TOASTS_ROOT } from '../scripts/toasts-project.mjs';

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const result = spawnSync(npm, ['run', 'check'], {
  cwd: TOASTS_ROOT, env: process.env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024
});
const output = (result.stdout || '') + (result.stderr || '');
check('the AuroraToasts project checks pass', result.status === 0,
  'exit ' + result.status + ' ' + output.split('\n').slice(-8).join(' | '));
check('the AuroraToasts package check ran', /package checks pass/.test(output), output.split('\n').slice(-4).join(' | '));

console.log(ok + '/' + total + ' toast project checks pass');
process.exit(ok === total ? 0 : 1);
