// Public API surface guard.
//
// Size work creates pressure to delete code. `index.d.ts` is the published contract: every
// non-optional member it declares must exist at runtime, and the public runtime surface is
// snapshotted in api-surface.json so a rename or removal is a deliberate, reviewed change rather
// than a silent side effect of saving bytes. The snapshot deliberately leaves out private
// underscore members: their names are free to change, and recording them would make every internal
// rename a snapshot diff nobody can review. They are still created by the same code, so the
// index.d.ts parity checks below cover the documented members on both sides.
//
//   node test/api-surface.mjs            check
//   node test/api-surface.mjs --update   accept the current surface and review the diff
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SNAPSHOT = path.join(ROOT, 'api-surface.json');
const update = process.argv.includes('--update');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};
const diff = (a, b) => a.filter((x) => !b.includes(x));

const dts = fs.readFileSync(path.join(ROOT, 'index.d.ts'), 'utf8');

/** The text of an `export interface Name { ... }` block, matched by braces. */
function block(name) {
  const start = dts.indexOf('export interface ' + name + ' {');
  if (start < 0) return null;
  let depth = 0;
  for (let i = dts.indexOf('{', start); i < dts.length; i++) {
    if (dts[i] === '{') depth++;
    else if (dts[i] === '}' && --depth === 0) return dts.slice(start, i + 1);
  }
  return null;
}

const staticsBlock = block('AuroraDocsStatic');
const editorBlock = block('AuroraEditor');
check('index.d.ts declares the static and instance surfaces', !!staticsBlock && !!editorBlock);

const declaredStatics = staticsBlock
  ? [...staticsBlock.matchAll(/^ {2}([A-Za-z_$][\w$]*)(\?)?\s*[:(]/gm)]
    .filter((m) => m[1] !== 'new')
    .map((m) => ({ name: m[1], optional: !!m[2] }))
  : [];
const declaredMethods = editorBlock
  ? [...new Set([...editorBlock.matchAll(/^ {2}([A-Za-z_$][\w$]*)(\?)?\s*\(/gm)].map((m) => m[1]))]
  : [];

// Load the unminified core in jsdom. It is the published main entry, and it needs no network.
const { window } = new JSDOM('<!doctype html><html><body></body></html>', {
  runScripts: 'outside-only', pretendToBeVisual: true,
});
window.eval(fs.readFileSync(path.join(ROOT, 'dist/auroradocs.js'), 'utf8'));
const AD = window.AuroraDocs;
check('the core defines AuroraDocs', !!AD);
if (!AD) process.exit(1);

const statics = Object.getOwnPropertyNames(AD).sort();
const prototype = Object.getOwnPropertyNames(AD.prototype).sort();

// The reviewed surface is the documented statics plus the public methods. Private underscore
// methods are intentionally not snapshotted: renaming one is not an API change, and listing them
// would bury a real removal in hundreds of lines of internal churn.
const documentedStatics = declaredStatics.map((m) => m.name);
const publicStatics = documentedStatics.filter((name) => statics.includes(name)).sort();
const publicPrototype = prototype.filter((name) => name !== 'constructor' && !name.startsWith('_'));

const missingStatics = declaredStatics.filter((m) => !m.optional && !statics.includes(m.name)).map((m) => m.name);
const missingMethods = declaredMethods.filter((m) => typeof AD.prototype[m] !== 'function');
check('every member index.d.ts declares on AuroraDocs exists at runtime', missingStatics.length === 0, missingStatics.join(', '));
check('every method index.d.ts declares on an editor exists at runtime', missingMethods.length === 0, missingMethods.join(', '));

const current = { statics: publicStatics, prototype: publicPrototype };
if (update) {
  fs.writeFileSync(SNAPSHOT, JSON.stringify({
    $comment: 'Public runtime surface: statics that index.d.ts declares and methods without a leading underscore. Regenerate with `node test/api-surface.mjs --update` and review the diff: removing a name here changes what plugins can call.',
    generated: new Date().toISOString().slice(0, 10),
    ...current,
  }, null, 2) + '\n');
  console.log('api-surface: wrote ' + path.relative(ROOT, SNAPSHOT) + ' (' + publicStatics.length + ' statics, ' + publicPrototype.length + ' public prototype members; ' + (prototype.length - publicPrototype.length - 1) + ' private methods not snapshotted)');
  process.exit(0);
}

if (!fs.existsSync(SNAPSHOT)) {
  console.error('FAIL  api-surface.json is missing; run `node test/api-surface.mjs --update`');
  process.exit(1);
}
const saved = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8'));
check('the snapshot holds only documented statics and public methods',
  saved.statics.every((n) => documentedStatics.includes(n))
  && saved.prototype.every((n) => !n.startsWith('_') && n !== 'constructor'),
  saved.statics.filter((n) => !documentedStatics.includes(n)).concat(saved.prototype.filter((n) => n.startsWith('_'))).join(', '));
const added = diff(publicStatics, saved.statics).map((n) => 'AuroraDocs.' + n)
  .concat(diff(publicPrototype, saved.prototype).map((n) => 'editor.' + n));
const removed = diff(saved.statics, publicStatics).map((n) => 'AuroraDocs.' + n)
  .concat(diff(saved.prototype, publicPrototype).map((n) => 'editor.' + n));
check('the runtime surface is the reviewed one', added.length === 0 && removed.length === 0,
  (removed.length ? 'removed: ' + removed.join(', ') + '. ' : '')
  + (added.length ? 'added: ' + added.join(', ') + '. ' : '')
  + (added.length || removed.length ? 'Run `node test/api-surface.mjs --update` and review the diff.' : ''));

console.log(ok + '/' + total + ' API surface checks pass');
process.exit(ok === total ? 0 : 1);
