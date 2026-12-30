// CI used to build before checking, so a stale dist/ could never be noticed: the check compared
// fresh output with fresh output. This makes the committed output deliberately stale and proves the
// freshness check fails, names the files, and leaves the tree healthy for the next run.
// It rebuilds dist/ twice and makes three output files, the build stamp and the hash record stale
// in between, so test/run-all.sh runs it alone: beside the pool, a check that reads those files
// sees the stale or half-written copy.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'build-freshness.mjs');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};
const run = () => spawnSync(process.execPath, [SCRIPT], { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });

const fresh = run();
check('a current tree passes', fresh.status === 0, 'exit ' + fresh.status);

// Append to three committed outputs; the fresh bytes are written back afterwards, whether or not
// the check already rebuilt them.
const stale = [
  { rel: 'dist/auroradocs.min.js', text: '\n// deliberately stale\n' },
  { rel: 'sanitizer/rules.php', text: '<?php // deliberately stale\n' },
  { rel: 'dist/plugins/footnotes/aurora-footnotes.min.js', text: '\n// deliberately stale\n' },
].map(({ rel, text }) => {
  const file = path.join(ROOT, rel);
  const bytes = fs.readFileSync(file);
  fs.appendFileSync(file, text);
  return { file, bytes, text };
});
const stampFile = path.join(ROOT, 'build-stamp.json');
const stampBytes = fs.readFileSync(stampFile);
const staleStamp = JSON.parse(stampBytes.toString('utf8'));
staleStamp.sources = { ...staleStamp.sources, plugins: '0000000000000000' };
const hashesFile = path.join(ROOT, 'dist-hashes.json');
const hashesBytes = fs.readFileSync(hashesFile);
const staleHashes = JSON.parse(hashesBytes.toString('utf8'));
staleHashes.files[Object.keys(staleHashes.files)[0]] = '0'.repeat(64);
let detected, healed = false;
try {
  fs.writeFileSync(stampFile, JSON.stringify(staleStamp, null, 2) + '\n');
  fs.writeFileSync(hashesFile, JSON.stringify(staleHashes, null, 2) + '\n');
  detected = run();
  healed = stale.every(({ file, text }) => !fs.readFileSync(file, 'utf8').includes(text));
} finally {
  for (const { file, bytes } of stale) fs.writeFileSync(file, bytes);
  fs.writeFileSync(stampFile, stampBytes);
  fs.writeFileSync(hashesFile, hashesBytes);
}
check('a stale build output fails', detected.status === 1, 'exit ' + detected.status);
check('the stale dist file is named', /changed: .*dist\/auroradocs\.min\.js/.test(detected.stderr), detected.stderr.split('\n')[0]);
check('the stale sanitizer file is named', /sanitizer\/rules\.php/.test(detected.stderr));
check('a stale minified plugin file is named', /dist\/plugins\/footnotes\/aurora-footnotes\.min\.js/.test(detected.stderr), detected.stderr.split('\n')[1]);
check('a stale build-stamp.json source fingerprint is named', /build-stamp\.json/.test(detected.stderr));
check('a stale dist-hashes.json is named', /dist-hashes\.json/.test(detected.stderr));
check('the rebuild leaves the tree current', healed);

console.log(ok + '/' + total + ' build freshness checks pass');
process.exit(ok === total ? 0 : 1);
