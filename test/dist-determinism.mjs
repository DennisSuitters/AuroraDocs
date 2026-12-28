// Two builds from unchanged sources must ship identical bytes, and the artifacts must be clean:
// no sourceMappingURL in a minified file, valid maps, no machine paths inside them.
// The second build writes dist/ itself, so test/run-all.sh runs this check alone: beside another
// writer of dist/, it compares a half-written file with the one it read.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const filesUnder = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  return entry.isDirectory()
    ? filesUnder(full)
    : [path.relative(DIST, full).split(path.sep).join('/')];
});
const files = filesUnder(DIST);
const digest = () => files.slice().sort().map((f) => crypto.createHash('sha256')
  .update(fs.readFileSync(path.join(DIST, f))).digest('hex')).join('');

const problems = [];
for (const f of files.filter((n) => /\.(?:js|css)$/.test(n))) {
  if (/sourceMappingURL=/.test(fs.readFileSync(path.join(DIST, f), 'utf8'))) problems.push(f + ' points at a source map');
}
const machinePath = /(?:\/var\/|\/home\/|\/Users\/|[A-Za-z]:\\\\(?:Users|Documents|Projects|src|work)\\|file:\/\/\/)/;
for (const f of files.filter((n) => n.endsWith('.map'))) {
  const text = fs.readFileSync(path.join(DIST, f), 'utf8');
  try { JSON.parse(text); } catch (e) { problems.push(f + ' is not valid JSON'); continue; }
  if (machinePath.test(text)) problems.push(f + ' embeds a machine path');
}
check('the shipped artifacts are clean (no map reference, valid maps, no machine path)',
  problems.length === 0, problems.join('; '));

const before = digest();
execFileSync(process.execPath, ['build-min.mjs'], { cwd: ROOT, stdio: 'pipe' });
check('a second build changes no shipped byte', digest() === before);

console.log(ok + '/' + total + ' determinism checks pass');
process.exit(ok === total ? 0 : 1);
