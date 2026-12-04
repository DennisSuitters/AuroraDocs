// A compressed byte is not the same as a byte on the critical path. This counts scripts that block
// parsing (no defer/async, wherever they sit) and render-blocking stylesheets, plus script bytes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8')).renderBlocking || {};
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

for (const [page, rule] of Object.entries(budget)) {
  const file = path.join(ROOT, page);
  check(page + ' exists', fs.existsSync(file), file);
  if (!fs.existsSync(file)) continue;
  const html = fs.readFileSync(file, 'utf8');
  let scripts = 0, bytes = 0;
  for (const m of html.matchAll(/<script[^>]*src="([^"]+)"[^>]*>/g)) {
    if (/defer|async/.test(m[0])) continue;
    scripts++;
    const ref = m[1].replace(/^\.\//, '');
    try { bytes += fs.statSync(path.join(ROOT, path.dirname(page), ref)).size; } catch (e) { /* remote or missing */ }
  }
  const styles = [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*>/g)].length;
  check(page + ' stays under ' + rule.maxScripts + ' parser-blocking scripts', scripts <= rule.maxScripts,
    scripts + ' scripts, ' + (bytes / 1024).toFixed(1) + ' KB');
  check(page + ' stays under ' + rule.maxStyles + ' render-blocking stylesheets', styles <= rule.maxStyles,
    styles + ' stylesheets');
  check(page + ' keeps blocking script bytes under ' + rule.maxKB + ' KB', bytes / 1024 <= rule.maxKB,
    (bytes / 1024).toFixed(1) + ' KB');
}

console.log(ok + '/' + total + ' render-blocking checks pass');
process.exit(ok === total ? 0 : 1);
