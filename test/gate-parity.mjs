// Two gates run this project's checks: `npm run check` (no browser, fast, on every push) and
// `bash test/run-all.sh` (the full browser suite). They drifted apart in both directions — three
// packaging and type checks ran only in the suite, so a developer who ran the fast gate saw a
// green build with a stale version or an oversized index.d.ts; eight suite checks were missing
// from it; and four debug scripts sat in test/ run by neither gate, which is how a file that no
// longer works looks exactly like a file that does.
//
// Three rules, checked here so the drift cannot come back quietly:
//
//   1. No orphans. Every test/*.mjs and test/*.js is run by one of the two gates.
//   2. No dangling reference. Every file either gate names exists.
//   3. The fast gate is a subset of the suite. A check that runs in `npm run check` also runs in
//      run-all.sh, so passing one and failing the other is a difference in what ran, not in what
//      was checked.
//
//   node test/gate-parity.mjs
//
// Reads package.json and test/run-all.sh; runs nothing.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const suite = fs.readFileSync(path.join(ROOT, 'test', 'run-all.sh'), 'utf8');

/** Every `node <file>` a command string runs. */
const nodeFiles = (command) => [...command.matchAll(/(?:^|[\s&|;])node\s+([^\s&|;]+)/g)]
  .map((m) => m[1].replace(/^['"]|['"]$/g, ''))
  .filter((file) => /\.(?:mjs|js)$/.test(file));

const fastScript = pkg.scripts?.check || '';
const fast = nodeFiles(fastScript.split(' && ').join(' ; '));
// Only the checks themselves: the two build scripts at the root are not test files, and a check
// lives under test/ or scripts/.
const fastChecks = fast.filter((file) => /^(?:test|scripts)\//.test(file));

// A check whose limit was raised spells it out as `launch <limit> <name> <command>`; it is the same
// call the wrappers make, so the parity scan has to read it like one of them.
const suiteLines = suite.split('\n')
  .filter((line) => /^\s*(?:run(?:_slow|_alone)?|launch)\b/.test(line));
const suiteChecks = suiteLines.flatMap((line) => nodeFiles(line));

const base = (file) => file.split('/').pop();
const fastBases = new Set(fastChecks.map(base));
const suiteBases = new Set(suiteChecks.map(base));

/* ---------- 1. no orphan test files ---------- */

const testDir = path.join(ROOT, 'test');
const testFiles = fs.readdirSync(testDir).filter((file) => /\.(?:mjs|js)$/.test(file));
const orphans = testFiles.filter((file) => !fastBases.has(file) && !suiteBases.has(file));
check('every check in test/ is run by `npm run check` or run-all.sh', orphans.length === 0,
  orphans.join(', '));

/* ---------- 2. every named file exists ---------- */

const resolve = (file, from) => path.resolve(from, file);
const missingFast = fastChecks.filter((file) => !fs.existsSync(resolve(file, ROOT)));
const missingSuite = suiteChecks.filter((file) => !fs.existsSync(resolve(file, path.join(ROOT, 'test'))));
check('every file `npm run check` names exists', missingFast.length === 0, missingFast.join(', '));
check('every file run-all.sh names exists', missingSuite.length === 0, missingSuite.join(', '));

/* ---------- 3. the fast gate is a subset of the suite ---------- */

const notInSuite = fastChecks.filter((file) => !suiteBases.has(base(file)));
check('every check in `npm run check` also runs in run-all.sh', notInSuite.length === 0,
  notInSuite.join(', '));

console.log(ok + '/' + total + ' gate parity checks pass (' + fastChecks.length + ' fast, '
  + suiteChecks.length + ' suite, ' + testFiles.length + ' files in test/)');
process.exit(ok === total ? 0 : 1);
