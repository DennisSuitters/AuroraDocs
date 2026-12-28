// `npm run release -- <version> --dry-run` must describe every file it would change and
// write nothing. The real run is deliberately not exercised: it rewrites the version.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

const pkgPath = path.join(ROOT, 'package.json');
const before = fs.readFileSync(pkgPath, 'utf8');
const current = JSON.parse(before).version;
const next = current.replace(/(\d+)$/, (n) => String(Number(n) + 1));
const script = path.join(ROOT, 'scripts', 'release.mjs');

let out = '';
try {
  out = execFileSync(process.execPath, [script, next, '--dry-run'], { cwd: ROOT, encoding: 'utf8' });
} catch (err) {
  out = 'EXIT ' + err.status + ' ' + String(err.stdout || '') + String(err.stderr || '');
}
check('the dry run succeeds', /dry run/.test(out) && !/^EXIT/.test(out), out.split('\n')[0]);
const planned = out.split('\n').map((line) => line.trim());
check('the dry run names every version location',
  ['package.json:', 'package-lock.json:', 'VERSION:', 'js/auroradocs.js:', 'README.md:', 'CHANGELOG.md:']
    .every((prefix) => planned.some((line) => line.startsWith(prefix))), out);
check('the dry run plans a rebuild', /rebuild/i.test(out) && out.includes('dist/'));
check('the dry run writes nothing', fs.readFileSync(pkgPath, 'utf8') === before);

let badStatus = 0;
try {
  execFileSync(process.execPath, [script, '1.0', '--dry-run'], { cwd: ROOT, stdio: 'ignore' });
} catch (err) {
  badStatus = err.status;
}
check('a malformed version is refused', badStatus !== 0, 'exit ' + badStatus);

let olderStatus = 0;
try {
  execFileSync(process.execPath, [script, '0.0.1', '--dry-run'], { cwd: ROOT, stdio: 'ignore' });
} catch (err) {
  olderStatus = err.status;
}
check('an older version is refused', olderStatus !== 0, 'exit ' + olderStatus);

const workflow = path.join(ROOT, '.github', 'workflows', 'release.yml');
check('the tag workflow publishes with provenance',
  fs.existsSync(workflow) && /--provenance/.test(fs.readFileSync(workflow, 'utf8')) && /id-token: write/.test(fs.readFileSync(workflow, 'utf8')));

console.log(ok + '/' + total + ' release checks pass');
process.exit(ok === total ? 0 : 1);
