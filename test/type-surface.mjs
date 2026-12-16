// The declarations are shipped and downloaded too. Cap them, and prove the typed surface and the
// runtime surface still name the same members.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8')).types || {};
const surface = JSON.parse(fs.readFileSync(path.join(ROOT, 'api-surface.json'), 'utf8'));
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const file = path.join(ROOT, 'index.d.ts');
const text = fs.readFileSync(file, 'utf8');
check('index.d.ts stays under ' + budget.maxKB + ' KB', fs.statSync(file).size / 1024 <= budget.maxKB,
  (fs.statSync(file).size / 1024).toFixed(1) + ' KB');

const block = (marker) => {
  const start = text.indexOf(marker);
  if (start < 0) return '';
  const end = text.indexOf('\n}', start);
  return text.slice(start + marker.length, end);
};
const staticBlock = block('export interface AuroraDocsStatic {');
const editorBlock = block('export interface AuroraEditor {');
const statics = [...staticBlock.matchAll(/^\s{2}(\w+)/gm)].map((m) => m[1]).filter((n) => n !== 'new');
const methods = [...editorBlock.matchAll(/^\s{2}(\w+)(?:<[^>]*>)?\(/gm)].map((m) => m[1]);

// `defineElement` is an optional typing for the element adapter; it is undefined unless that
// adapter is loaded, so it is deliberately absent from the always-present runtime surface.
const missingStatics = surface.statics.filter((s) => !statics.includes(s));
const missingMethods = surface.prototype.filter((s) => !methods.includes(s));
check('every runtime static is declared', missingStatics.length === 0, missingStatics.join(', '));
check('every runtime method is declared', missingMethods.length === 0, missingMethods.join(', '));
check('the declarations name statics the runtime does not export',
  statics.every((s) => surface.statics.includes(s) || s === 'defineElement'),
  statics.filter((s) => !surface.statics.includes(s) && s !== 'defineElement').join(', '));
check('the declarations name methods the runtime does not expose',
  methods.every((s) => surface.prototype.includes(s)), methods.filter((s) => !surface.prototype.includes(s)).join(', '));

console.log(ok + '/' + total + ' type-surface checks pass');
process.exit(ok === total ? 0 : 1);
