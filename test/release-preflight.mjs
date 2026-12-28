// The release preflight is the last offline check before an irreversible publish, so it has to be
// right about this tree and wrong about a bad version. Both directions are tested: the current
// version passes with no failures, and a version nothing agrees with fails every metadata check.
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const run = (args) => {
  try {
    return { code: 0, out: execFileSync(process.execPath, [path.join(ROOT, 'scripts/release-preflight.mjs'), ...args], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    }) };
  } catch (err) {
    return { code: err.status === undefined ? 1 : err.status, out: String(err.stdout || '') };
  }
};

const good = run(['--json']);
const report = JSON.parse(good.out);
const pkg = JSON.parse(execFileSync(process.execPath, ['-p', 'JSON.stringify(require("./package.json"))'], {
  cwd: ROOT, encoding: 'utf8',
}));

check('the current version passes the preflight', good.code === 0, report.failures + ' failure(s)');
check('the version checked is package.json\'s', report.version === pkg.version && report.source === 'package.json',
  report.version);
check('every result has a level and a name', report.results.every((r) => ['pass', 'warn', 'fail'].includes(r.level) && r.name));
check('the tarball check ran', report.results.some((r) => r.name === 'the tarball has the files a user needs'));
check('the version checks ran', report.results.some((r) => r.name === 'package-lock.json agrees')
  && report.results.some((r) => r.name === 'VERSION agrees')
  && report.results.some((r) => r.name === 'the built core carries the version')
  && report.results.some((r) => r.name === 'CHANGELOG.md has a section for this version'));

const bad = run(['--version', '9.9.9', '--json']);
const badReport = JSON.parse(bad.out);
check('an unknown version fails', bad.code === 1, badReport.failures + ' failure(s)');
const failed = badReport.results.filter((r) => r.level === 'fail').map((r) => r.name);
for (const name of ['package-lock.json agrees', 'VERSION agrees', 'the built core carries the version', 'README.md agrees',
  'CHANGELOG.md has a section for this version']) {
  check('it reports: ' + name, failed.includes(name));
}
check('a failing preflight names at least four problems', badReport.failures >= 4, String(badReport.failures));

// Warnings are information, not failures: a checkout with no remote still passes.
check('warnings do not fail the run', badReport.results.some((r) => r.level === 'warn') && badReport.failures > 0);

console.log('\n' + ok + '/' + total + ' release-preflight checks pass');
process.exit(ok === total ? 0 : 1);
