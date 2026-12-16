// Third-party files are outside the build, so their integrity is its own check: the manifest must
// exist, match every file under vendor/, and be regenerated deliberately when a file changes.
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const manifest = path.join(ROOT, 'vendor-integrity.json');
check('the vendor manifest exists', fs.existsSync(manifest), manifest);
if (!fs.existsSync(manifest)) {
  console.log(ok + '/' + total + ' vendor checks pass');
  process.exit(1);
}

let exit = 0;
let output = '';
try {
  output = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'vendor-manifest.mjs'), '--check'], {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
} catch (err) {
  exit = err.status || 1;
  output = String(err.stdout || '') + String(err.stderr || '');
}
check('vendor/ matches its manifest', exit === 0, output.trim().split('\n').slice(0, 3).join(' | '));

const saved = JSON.parse(fs.readFileSync(manifest, 'utf8')).files || {};
const names = Object.keys(saved);
check('the manifest records the third-party files', names.length >= 4, names.length + ' files');
check('every recorded file is a real vendor file',
  names.every((n) => fs.existsSync(path.join(ROOT, 'vendor', n))), names.filter((n) => !fs.existsSync(path.join(ROOT, 'vendor', n))).join(', '));
check('every recorded file has a sha256', names.every((n) => /^[a-f0-9]{64}$/.test(saved[n].sha256 || '')));

const toastDir = path.join(ROOT, 'vendors', 'aurora-toasts');
const toastPkg = JSON.parse(fs.readFileSync(path.join(toastDir, 'package.json'), 'utf8'));
const toastSrc = fs.readFileSync(path.join(toastDir, 'aurora-toasts.js'), 'utf8');
const toastVersion = (toastSrc.match(/var VERSION = '([^']+)'/) || [])[1];
check('the toast package version matches its source',
  !!toastVersion && toastPkg.version === toastVersion, toastPkg.version + ' vs ' + (toastVersion || 'none'));
const toastFiles = toastPkg.files || [];
check('the toast package ships each listed file',
  toastFiles.every((f) => fs.existsSync(path.join(toastDir, f))),
  toastFiles.filter((f) => !fs.existsSync(path.join(toastDir, f))).join(', '));
check('the toast package has one build path',
  !fs.existsSync(path.join(toastDir, 'build.mjs')) && !toastPkg.scripts && !toastFiles.includes('build.mjs'),
  JSON.stringify({ buildFile: fs.existsSync(path.join(toastDir, 'build.mjs')), scripts: toastPkg.scripts }));
check('the root package leaves out no toast source file',
  !((JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).files) || []).some((f) => String(f).includes('vendors/aurora-toasts')),
  'unexpected exclusion in package.json files');

// AuroraDocs uses the toast package from js/aurora-ui.js, and its types and tests use it too. A
// sync that brings back an older package must fail here, before the editor or the browser suite
// breaks. Read each API member used in the code, types and tests, then compare it with the
// package's runtime objects and declaration files.
const require = createRequire(import.meta.url);
const toastApi = require(path.join(toastDir, 'aurora-toasts.js'));
const toastManager = toastApi.create({});
const toastrApi = require(path.join(toastDir, 'aurora-toastr.js'));
const toastRuntime = {
  static: new Set(Object.keys(toastApi)),
  manager: new Set(Object.keys(toastManager)),
  toastr: new Set(Object.keys(toastrApi))
};

const readToastFile = (name) => fs.readFileSync(path.join(toastDir, name), 'utf8');
const toastDts = readToastFile('index.d.ts');
const toastrDts = readToastFile('toastr.d.ts');
const interfaceMembers = (text, name) => {
  const match = text.match(new RegExp('export interface ' + name + '\\b[^\\{]*\\{([\\s\\S]*?)\\n\\}'));
  if (!match) return null;
  const members = new Set();
  for (const line of match[1].split('\n')) {
    const member = line.match(/^\s*(?:readonly\s+)?([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\s*(?:\??\s*[:(])/);
    if (member) members.add(member[1]);
  }
  return members;
};
const toastDeclarations = {
  static: interfaceMembers(toastDts, 'AuroraToastsStatic'),
  manager: interfaceMembers(toastDts, 'AuroraToastManager'),
  toastr: interfaceMembers(toastrDts, 'AuroraToastr'),
  toastrOptions: interfaceMembers(toastrDts, 'AuroraToastrOptions'),
  options: interfaceMembers(toastDts, 'AuroraToastOptions'),
  cardOptions: interfaceMembers(toastDts, 'AuroraToastCardOptions'),
  promiseOptions: interfaceMembers(toastDts, 'AuroraToastPromiseOptions'),
  labels: interfaceMembers(toastDts, 'AuroraToastLabels')
};

const scanFiles = [];
for (const [dir, pattern] of [['js', /\.js$/], ['test', /\.(?:js|mjs|ts)$/]]) {
  const folder = path.join(ROOT, dir);
  for (const name of fs.readdirSync(folder).sort()) {
    if (pattern.test(name)) scanFiles.push({
      file: dir + '/' + name,
      text: fs.readFileSync(path.join(folder, name), 'utf8')
    });
  }
}
const toastUses = { static: [], manager: [], toastr: [], toastrOptions: [], options: [],
  cardOptions: [], promiseOptions: [], labels: [] };
const addToastUse = (kind, file, name) => toastUses[kind].push({ file, name });
const typeName = (node) => node && ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName)
  ? node.typeName.text : null;
const factoryCall = (node) => !!node && ts.isCallExpression(node) &&
  ts.isPropertyAccessExpression(node.expression) &&
  ts.isIdentifier(node.expression.expression) &&
  node.expression.expression.text === 'AuroraToasts' &&
  (node.expression.name.text === 'create' || node.expression.name.text === 'hub');
const toastrModule = (node, source) => {
  if (!node) return false;
  const text = node.getText(source).replace(/\s+/g, ' ');
  return /require\([^)]*aurora-toastr[^)]*\)/.test(text) ||
    (/import\([^)]*\)/.test(text) && /aurora-toastr/.test(text) && /\.default$/.test(text));
};
const isWindowToastr = (node) => !!node && ts.isPropertyAccessExpression(node) &&
  ts.isIdentifier(node.expression) && node.expression.text === 'window' && node.name.text === 'toastr';
const addObjectKeys = (node, kind, file) => {
  if (!node || !ts.isObjectLiteralExpression(node)) return;
  for (const prop of node.properties) {
    if (ts.isSpreadAssignment(prop) || !prop.name) continue;
    if (!ts.isIdentifier(prop.name) && !ts.isStringLiteral(prop.name)) continue;
    const name = prop.name.text;
    addToastUse(kind, file, name);
    if (!ts.isPropertyAssignment(prop)) continue;
    if (name === 'labels') addObjectKeys(prop.initializer, 'labels', file);
    else if (name === 'card') addObjectKeys(prop.initializer, 'cardOptions', file);
  }
};
const scanToastApis = (file, text) => {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true,
    file.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS);
  const scopes = [new Map()];
  const declare = (name, kind) => scopes[scopes.length - 1].set(name, kind);
  const lookup = (name) => {
    for (let i = scopes.length - 1; i >= 0; i--) {
      if (scopes[i].has(name)) return scopes[i].get(name);
    }
    return null;
  };
  const visit = (node) => {
    const opensScope = ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) ||
      ts.isArrowFunction(node) || ts.isMethodDeclaration(node) ||
      ts.isConstructorDeclaration(node) || ts.isGetAccessorDeclaration(node) ||
      ts.isSetAccessorDeclaration(node);
    if (opensScope) scopes.push(new Map());
    if (ts.isImportDeclaration(node) && node.importClause && node.importClause.name &&
        ts.isStringLiteral(node.moduleSpecifier) &&
        node.moduleSpecifier.text.includes('aurora-toasts/toastr')) {
      declare(node.importClause.name.text, 'toastr');
    }
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      const type = typeName(node.type);
      if (type === 'AuroraToastManager') declare(node.name.text, 'manager');
      else if (type === 'AuroraToastr') declare(node.name.text, 'toastr');
      if (factoryCall(node.initializer)) declare(node.name.text, 'manager');
      else if (toastrModule(node.initializer, source)) declare(node.name.text, 'toastr');
    }
    if (ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        ts.isIdentifier(node.left)) {
      if (factoryCall(node.right)) declare(node.left.text, 'manager');
      else if (toastrModule(node.right, source)) declare(node.left.text, 'toastr');
    }
    if (ts.isCallExpression(node)) {
      if (factoryCall(node)) {
        addObjectKeys(node.arguments[0], 'options', file);
      } else if (ts.isPropertyAccessExpression(node.expression)) {
        const call = node.expression;
        const base = call.expression;
        if (ts.isIdentifier(base) && lookup(base.text) === 'manager') {
          if (call.name.text === 'configure') addObjectKeys(node.arguments[0], 'options', file);
          else if (call.name.text === 'promise') addObjectKeys(node.arguments[1], 'promiseOptions', file);
          else if (call.name.text === 'show') addObjectKeys(node.arguments[5], 'cardOptions', file);
        }
      }
    }
    if (ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        ts.isPropertyAccessExpression(node.left) && node.left.name.text === 'labels' &&
        ts.isPropertyAccessExpression(node.left.expression) &&
        node.left.expression.name.text === 'options') {
      const root = node.left.expression.expression;
      const rootKind = ts.isIdentifier(root) ? lookup(root.text) : null;
      if (rootKind === 'toastr' || isWindowToastr(root)) {
        addObjectKeys(node.right, 'labels', file);
      }
    }
    if (ts.isPropertyAccessExpression(node)) {
      const prop = node.name.text;
      const base = node.expression;
      if (ts.isIdentifier(base) && base.text === 'AuroraToasts') {
        addToastUse('static', file, prop);
      }
      if (ts.isPropertyAccessExpression(base) && base.name.text === '_toastManager' &&
          base.expression.kind === ts.SyntaxKind.ThisKeyword) {
        addToastUse('manager', file, prop);
      }
      if (ts.isIdentifier(base)) {
        const kind = lookup(base.text);
        if (kind === 'manager') addToastUse('manager', file, prop);
        else if (kind === 'toastr') addToastUse('toastr', file, prop);
      } else if (isWindowToastr(base)) {
        addToastUse('toastr', file, prop);
      }
      if (ts.isPropertyAccessExpression(base) && base.name.text === 'options') {
        const root = base.expression;
        const rootKind = ts.isIdentifier(root) ? lookup(root.text) : null;
        if (rootKind === 'toastr' || isWindowToastr(root)) {
          addToastUse('toastrOptions', file, prop);
        }
      }
    }
    ts.forEachChild(node, visit);
    if (opensScope) scopes.pop();
  };
  visit(source);
};
for (const { file, text } of scanFiles) scanToastApis(file, text);

const missingToastApis = (uses, have, label) => {
  const seen = new Set();
  const out = [];
  for (const { file, name } of uses) {
    const key = file + ': ' + label + '.' + name;
    if (!have.has(name) && !seen.has(key)) {
      seen.add(key);
      out.push(key);
    }
  }
  return out;
};
const summarize = (list) => list.slice(0, 8).join('; ') +
  (list.length > 8 ? '; +' + (list.length - 8) + ' more' : '');
const runtimeGaps = [
  ...missingToastApis(toastUses.static, toastRuntime.static, 'AuroraToasts'),
  ...missingToastApis(toastUses.manager, toastRuntime.manager, 'manager'),
  ...missingToastApis(toastUses.toastr, toastRuntime.toastr, 'toastr')
];
const optionKinds = new Set(['options', 'cardOptions', 'promiseOptions', 'labels']);
const typeUses = (kind) => optionKinds.has(kind)
  ? toastUses[kind] : toastUses[kind].filter((use) => use.file.endsWith('.ts'));
const declarationGaps = [];
for (const [kind, name, label] of [
  ['static', 'AuroraToastsStatic', 'AuroraToasts'],
  ['manager', 'AuroraToastManager', 'manager'],
  ['toastr', 'AuroraToastr', 'toastr'],
  ['toastrOptions', 'AuroraToastrOptions', 'toastr.options'],
  ['options', 'AuroraToastOptions', 'options'],
  ['cardOptions', 'AuroraToastCardOptions', 'cardOptions'],
  ['promiseOptions', 'AuroraToastPromiseOptions', 'promiseOptions'],
  ['labels', 'AuroraToastLabels', 'labels']
]) {
  const members = toastDeclarations[kind];
  if (!members) declarationGaps.push('missing interface ' + name);
  else declarationGaps.push(...missingToastApis(typeUses(kind), members, label));
}
check('the toast API scan reads the AuroraDocs bridge, types and tests',
  scanFiles.some((f) => f.file === 'js/aurora-ui.js') &&
  scanFiles.some((f) => f.file === 'test/types-usage.ts') &&
  scanFiles.some((f) => f.file === 'test/toasts.mjs') &&
  toastUses.static.length > 0 && toastUses.manager.length > 0 && toastUses.toastr.length > 0,
  scanFiles.length + ' files, ' + toastUses.static.length + ' static uses, ' +
  toastUses.manager.length + ' manager uses, ' + toastUses.toastr.length + ' Toastr uses');
check('the toast package provides every toast API AuroraDocs uses',
  runtimeGaps.length === 0, summarize(runtimeGaps));
check('the toast package declarations cover every toast API AuroraDocs types use',
  declarationGaps.length === 0, summarize(declarationGaps));

console.log(ok + '/' + total + ' vendor checks pass');
process.exit(ok === total ? 0 : 1);
