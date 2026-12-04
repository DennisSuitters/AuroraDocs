// ".nvmrc" decides which Node CI installs, and `sizes:check` rejects a baseline measured on another
// version, so re-baselining on a new Node patch has to move both. This catches the half-done move
// with a message that names the two files instead of an environment error much later in the run.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const pinned = fs.readFileSync(path.join(ROOT, '.nvmrc'), 'utf8').trim();
const recorded = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-baseline.json'), 'utf8')).environment?.node;

check('.nvmrc is an exact version, not a range', /^\d+\.\d+\.\d+$/.test(pinned), JSON.stringify(pinned));
check('.nvmrc matches the Node version size-baseline.json recorded', pinned === recorded,
  '.nvmrc ' + pinned + ' vs size-baseline.json ' + recorded);
check('the baseline records its environment', typeof recorded === 'string', String(recorded));

console.log(ok + '/' + total + ' node version checks pass');
process.exit(ok === total ? 0 : 1);
