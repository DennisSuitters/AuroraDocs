// The syntax floor. docs/COMPATIBILITY.md tells users the shipped files are ES2017 JavaScript; this
// is the check that keeps that sentence true. Every browser-bound file (the dist/ builds and the
// plugin sources and twins) is transformed twice: once at the declared floor and once at esnext.
// esbuild lowers newer syntax for the lower target, so two different outputs mean the file uses
// something the floor does not have. Comparing the compiler's own output avoids a list of banned
// tokens that would age badly and miss the next feature.
//
// Changing the floor is a support decision: update FLOOR here and the sentence in the document.
import fs from 'node:fs';
import path from 'node:path';
import { transform } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { pluginFiles, pluginChunkFiles } from '../scripts/plugin-files.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FLOOR = 'es2017';

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const dist = fs.readdirSync(path.join(ROOT, 'dist'))
  .filter((f) => f.endsWith('.js'))
  .sort()
  .map((f) => 'dist/' + f);
const plugins = pluginFiles(ROOT).concat(pluginChunkFiles(ROOT)).map((f) => 'plugins/' + f)
  .concat(pluginFiles(ROOT, { minified: true }).concat(pluginChunkFiles(ROOT, { minified: true }))
    .map((f) => 'dist/plugins/' + f));
const files = [...dist, ...plugins.sort()];

check('every shipped browser file is checked', files.length > 40, files.length + ' files');

const newer = [];
for (const file of files) {
  const code = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const options = { loader: 'js', legalComments: 'none', logLevel: 'silent' };
  const [atFloor, atEdge] = await Promise.all([
    transform(code, { ...options, target: [FLOOR] }),
    transform(code, { ...options, target: ['esnext'] }),
  ]);
  if (atFloor.code !== atEdge.code) newer.push(file);
}

check('no browser file uses syntax newer than ' + FLOOR, newer.length === 0,
  newer.length ? newer.slice(0, 8).join(', ') + (newer.length > 8 ? ' +' + (newer.length - 8) : '') : files.length + ' files');

// A file that fails to parse would make the comparison above meaningless, so prove one parses and
// that the floor transform of a deliberately newer file does differ (the check can fail).
const probe = 'const f = (a) => a?.b ?? 1;';
const probeFloor = await transform(probe, { loader: 'js', target: [FLOOR] });
const probeEdge = await transform(probe, { loader: 'js', target: ['esnext'] });
check('the comparison detects newer syntax', probeFloor.code !== probeEdge.code,
  probeFloor.code.trim() + ' vs ' + probeEdge.code.trim());

console.log('\n' + ok + '/' + total + ' syntax-floor checks pass (floor ' + FLOOR + ')');
process.exit(ok === total ? 0 : 1);
