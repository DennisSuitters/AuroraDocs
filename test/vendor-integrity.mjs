// Third-party files are outside the build, so their integrity is its own check: the manifest must
// exist, match every file under vendor/, and be regenerated deliberately when a file changes.
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as ts from 'typescript/ast';
import { API as TypeScriptAPI } from 'typescript/sync';
import { TOASTS_ROOT, toastPath } from '../scripts/toasts-project.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let typeScriptApi = null;
const typeScriptServer = () => (typeScriptApi ??= new TypeScriptAPI({ cwd: ROOT }));
const closeTypeScript = () => {
  if (!typeScriptApi) return;
  typeScriptApi.close();
  typeScriptApi = null;
};
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const manifest = path.join(ROOT, 'vendor-integrity.json');
check('the vendor manifest exists', fs.existsSync(manifest), manifest);
if (!fs.existsSync(manifest)) {
  console.log(ok + '/' + total + ' vendor checks pass');
  closeTypeScript();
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

const toastDir = TOASTS_ROOT;
const toastPkg = JSON.parse(fs.readFileSync(path.join(toastDir, 'package.json'), 'utf8'));
const toastSrc = fs.readFileSync(toastPath('auroratoasts.js'), 'utf8');
const toastVersion = (toastSrc.match(/var VERSION = '([^']+)'/) || [])[1];
check('the toast package version matches its source',
  !!toastVersion && toastPkg.version === toastVersion, toastPkg.version + ' vs ' + (toastVersion || 'none'));
const toastFiles = toastPkg.files || [];
check('the toast package ships each listed file',
  toastFiles.every((f) => fs.existsSync(path.join(toastDir, f))),
  toastFiles.filter((f) => !fs.existsSync(path.join(toastDir, f))).join(', '));
check('the toast package has its own build path',
  fs.existsSync(path.join(toastDir, 'build.mjs')) && !!toastPkg.scripts &&
  toastPkg.scripts.build === 'node build.mjs' &&
  String(toastPkg.scripts.check || '').includes('node build.mjs --check') && toastFiles.includes('build.mjs'),
  JSON.stringify({ buildFile: fs.existsSync(path.join(toastDir, 'build.mjs')), scripts: toastPkg.scripts }));
check('the old vendor toast copy is gone',
  !fs.existsSync(path.join(ROOT, 'vendors', 'aurora-toasts')),
  'vendors/aurora-toasts still exists');
let minExit = 0, minOutput = '';
try {
  execFileSync(process.execPath, [path.join(toastDir, 'build.mjs'), '--check'], {
    cwd: toastDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
} catch (err) {
  minExit = err.status || 1;
  minOutput = String(err.stdout || '') + String(err.stderr || '');
}
check('the toast minified files match their source', minExit === 0,
  minOutput.trim().split('\n').slice(0, 3).join(' | '));
check('AuroraDocs consumes the built toast files',
  fs.existsSync(toastPath('dist', 'auroratoasts.min.js')) &&
  fs.existsSync(toastPath('dist', 'auroratoasts.min.css')),
  toastPath('dist', 'auroratoasts.min.js') + ', ' + toastPath('dist', 'auroratoasts.min.css'));

// AuroraDocs uses the toast package from js/aurora-ui.js, and its types and tests use it too. A
// sync that brings back an older package must fail here, before the editor or the browser suite
// breaks. Read each API member used in the code, types and tests, then compare it with the
// package's runtime objects and declaration files.
const require = createRequire(import.meta.url);
const toastApi = require(toastPath('auroratoasts.js'));
const toastManager = toastApi.create({});
const toastrApi = require(toastPath('aurora-toastr.js'));
const toastRuntime = {
  static: new Set(Object.keys(toastApi)),
  manager: new Set(Object.keys(toastManager)),
  toastr: new Set(Object.keys(toastrApi))
};
toastManager.destroy();

const readToastFile = (name) => fs.readFileSync(path.join(toastDir, name), 'utf8');
const toastDts = readToastFile('index.d.ts');
const toastrDts = readToastFile('toastr.d.ts');
function typeKinds(node, aliases, seen = new Set()) {
  if (!node) return null;
  if (ts.isParenthesizedTypeNode(node)) return typeKinds(node.type, aliases, seen);
  if (ts.isUnionTypeNode(node)) {
    const out = new Set();
    for (const item of node.types) {
      const kinds = typeKinds(item, aliases, seen);
      if (!kinds) return null;
      for (const kind of kinds) out.add(kind);
    }
    return out;
  }
  if (ts.isLiteralTypeNode(node)) {
    const lit = node.literal;
    if (ts.isStringLiteral(lit) || ts.isNoSubstitutionTemplateLiteral(lit)) return new Set(['string']);
    if (ts.isNumericLiteral(lit) || (ts.isPrefixUnaryExpression(lit) && ts.isNumericLiteral(lit.operand))) return new Set(['number']);
    if (lit.kind === ts.SyntaxKind.TrueKeyword || lit.kind === ts.SyntaxKind.FalseKeyword) return new Set(['boolean']);
    if (lit.kind === ts.SyntaxKind.NullKeyword) return new Set(['null']);
    return null;
  }
  if (node.kind === ts.SyntaxKind.StringKeyword) return new Set(['string']);
  if (node.kind === ts.SyntaxKind.NumberKeyword) return new Set(['number']);
  if (node.kind === ts.SyntaxKind.BooleanKeyword) return new Set(['boolean']);
  if (node.kind === ts.SyntaxKind.NullKeyword) return new Set(['null']);
  if (node.kind === ts.SyntaxKind.AnyKeyword || node.kind === ts.SyntaxKind.UnknownKeyword) return null;
  if (ts.isFunctionTypeNode(node) || ts.isConstructorTypeNode(node)) return new Set(['function']);
  if (ts.isArrayTypeNode(node)) return new Set(['array']);
  if (ts.isTypeLiteralNode(node)) return new Set(['object']);
  if (ts.isTypeOperatorNode(node)) return typeKinds(node.type, aliases, seen);
  if (ts.isTypeReferenceNode(node)) {
    const name = node.typeName.getText();
    if (name === 'Array' || name === 'ReadonlyArray') return new Set(['array']);
    if (name === 'Record' || name === 'Partial' || name === 'Promise') return new Set(['object']);
    if (aliases && aliases.has(name) && !seen.has(name)) {
      const next = new Set(seen);
      next.add(name);
      return typeKinds(aliases.get(name), aliases, next);
    }
    if (/^(?:Element|DocumentFragment|HTMLElement|Node|MouseEvent|Event|KeyboardEvent|Error)$/.test(name)) return new Set(['object']);
    if (/^AuroraToast/.test(name)) return new Set(['object']);
    return null;
  }
  return null;
}

function parseDeclarations(text, fileName) {
  const retained = typeScriptServer().createSourceFile(fileName, text, { scriptKind: ts.ScriptKind.TS });
  const source = retained.sourceFile;
  const interfaces = new Map();
  const aliases = new Map();
  const unresolved = [];
  source.forEachChild((node) => {
    if (ts.isTypeAliasDeclaration(node)) {
      aliases.set(node.name.text, node.type);
      return;
    }
    if (!ts.isInterfaceDeclaration(node)) return;
    const members = new Map();
    for (const member of node.members) {
      if (!member.name || !(ts.isIdentifier(member.name) || ts.isStringLiteral(member.name))) continue;
      const name = member.name.text;
      const label = node.name.text + '.' + name;
      if (ts.isMethodSignatureDeclaration(member)) {
        const params = member.parameters;
        const min = params.filter((p) => !p.questionToken && !p.initializer && !p.dotDotDotToken).length;
        const max = params.some((p) => p.dotDotDotToken) ? Infinity : params.length;
        if (!member.type || params.some((p) => !p.type)) unresolved.push(label + ' has a missing type');
        members.set(name, { kind: 'method', min, max });
      } else if (ts.isPropertySignatureDeclaration(member)) {
        const kinds = typeKinds(member.type, aliases);
        if (!kinds) unresolved.push(label + ' has an unresolved or any type');
        members.set(name, { kind: 'property', optional: !!member.questionToken, kinds });
      }
    }
    interfaces.set(node.name.text, members);
  });
  retained.dispose();
  return { interfaces, unresolved };
}
const toastDeclsParsed = parseDeclarations(toastDts, 'toast-index.d.ts');
const toastrDeclsParsed = parseDeclarations(toastrDts, 'toastr.d.ts');
const declarationKindGaps = [...toastDeclsParsed.unresolved, ...toastrDeclsParsed.unresolved];
const toastDeclarations = {
  static: toastDeclsParsed.interfaces.get('AuroraToastsStatic') || null,
  manager: toastDeclsParsed.interfaces.get('AuroraToastManager') || null,
  toastr: toastrDeclsParsed.interfaces.get('AuroraToastr') || null,
  toastrOptions: toastrDeclsParsed.interfaces.get('AuroraToastrOptions') || null,
  toastrCallOptions: toastrDeclsParsed.interfaces.get('AuroraToastrCallOptions') || null,
  options: toastDeclsParsed.interfaces.get('AuroraToastOptions') || null,
  cardOptions: toastDeclsParsed.interfaces.get('AuroraToastCardOptions') || null,
  promiseOptions: toastDeclsParsed.interfaces.get('AuroraToastPromiseOptions') || null,
  labels: toastDeclsParsed.interfaces.get('AuroraToastLabels') || null,
  actions: toastDeclsParsed.interfaces.get('AuroraToastAction') || null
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
const emptyToastUses = () => ({ static: [], manager: [], toastr: [], toastrOptions: [], options: [],
  cardOptions: [], promiseOptions: [], labels: [], toastrCallOptions: [], actions: [] });
const toastUses = emptyToastUses();
const addToastUse = (uses, kind, file, name, valueKind = null) =>
  uses[kind].push({ file, name, kind: valueKind });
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
const literalKind = (node) => {
  if (!node) return null;
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isTypeAssertion(node)) {
    return literalKind(node.expression);
  }
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateExpression(node)) return 'string';
  if (ts.isNumericLiteral(node)) return 'number';
  if (ts.isPrefixUnaryExpression(node) &&
      (node.operator === ts.SyntaxKind.MinusToken || node.operator === ts.SyntaxKind.PlusToken) &&
      ts.isNumericLiteral(node.operand)) return 'number';
  if (node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword) return 'boolean';
  if (node.kind === ts.SyntaxKind.NullKeyword) return 'null';
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return 'function';
  if (ts.isObjectLiteralExpression(node)) return 'object';
  if (ts.isArrayLiteralExpression(node)) return 'array';
  if (ts.isIdentifier(node) && node.text === 'undefined') return 'undefined';
  return null;
};
const addObjectKeys = (node, kind, file, uses = toastUses) => {
  if (!node || !ts.isObjectLiteralExpression(node)) return;
  for (const prop of node.properties) {
    if (ts.isSpreadAssignment(prop) || !prop.name) continue;
    if (!ts.isIdentifier(prop.name) && !ts.isStringLiteral(prop.name)) continue;
    const name = prop.name.text;
    const init = ts.isPropertyAssignment(prop) ? prop.initializer : null;
    addToastUse(uses, kind, file, name, init ? literalKind(init) : null);
    if (!init) continue;
    if (name === 'labels') addObjectKeys(init, 'labels', file, uses);
    else if (name === 'card') addObjectKeys(init, 'cardOptions', file, uses);
  }
};
const addToastAction = (node, file, uses = toastUses) => {
  if (!node) return;
  if (ts.isObjectLiteralExpression(node)) addObjectKeys(node, 'actions', file, uses);
  else if (ts.isArrayLiteralExpression(node)) {
    for (const item of node.elements) {
      if (ts.isObjectLiteralExpression(item)) addObjectKeys(item, 'actions', file, uses);
    }
  }
};
const scanToastApis = (file, text, uses = toastUses) => {
  const retained = typeScriptServer().createSourceFile(file, text, {
    scriptKind: file.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS
  });
  const source = retained.sourceFile;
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
        (node.moduleSpecifier.text.includes('aurora-toasts/toastr') ||
          node.moduleSpecifier.text.includes('AuroraToasts/toastr'))) {
      declare(node.importClause.name.text, 'toastr');
    }
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      const type = typeName(node.type);
      if (type === 'AuroraToastManager') declare(node.name.text, 'manager');
      else if (type === 'AuroraToastr') declare(node.name.text, 'toastr');
      if (factoryCall(node.initializer)) declare(node.name.text, 'manager');
      else if (toastrModule(node.initializer, source)) declare(node.name.text, 'toastr');
      else if (node.initializer && ts.isPropertyAccessExpression(node.initializer) &&
          node.initializer.name.text === '_toastManager') declare(node.name.text, 'manager');
    }
    if (ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        ts.isIdentifier(node.left)) {
      if (factoryCall(node.right)) declare(node.left.text, 'manager');
      else if (toastrModule(node.right, source)) declare(node.left.text, 'toastr');
      else if (node.right && ts.isPropertyAccessExpression(node.right) &&
          node.right.name.text === '_toastManager') declare(node.left.text, 'manager');
    }
    if (ts.isCallExpression(node)) {
      if (factoryCall(node)) {
        addObjectKeys(node.arguments[0], 'options', file, uses);
      } else if (ts.isPropertyAccessExpression(node.expression)) {
        const call = node.expression;
        const base = call.expression;
        if (ts.isIdentifier(base) && lookup(base.text) === 'manager') {
          if (call.name.text === 'configure') addObjectKeys(node.arguments[0], 'options', file, uses);
          else if (call.name.text === 'promise') addObjectKeys(node.arguments[1], 'promiseOptions', file, uses);
          else if (call.name.text === 'show') {
            addObjectKeys(node.arguments[5], 'cardOptions', file, uses);
            addToastAction(node.arguments[4], file, uses);
          }
        }
        const rootKind = ts.isIdentifier(base) ? lookup(base.text) : (isWindowToastr(base) ? 'toastr' : null);
        if (rootKind === 'toastr' &&
            ['success', 'info', 'warning', 'error'].includes(call.name.text)) {
          addObjectKeys(node.arguments[2], 'toastrCallOptions', file, uses);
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
        addObjectKeys(node.right, 'labels', file, uses);
      }
    }
    if (ts.isPropertyAccessExpression(node)) {
      const prop = node.name.text;
      const base = node.expression;
      if (ts.isIdentifier(base) && base.text === 'AuroraToasts') {
        addToastUse(uses, 'static', file, prop);
      }
      if (ts.isPropertyAccessExpression(base) && base.name.text === '_toastManager' &&
          base.expression.kind === ts.SyntaxKind.ThisKeyword) {
        addToastUse(uses, 'manager', file, prop);
      }
      if (ts.isIdentifier(base)) {
        const kind = lookup(base.text);
        if (kind === 'manager') addToastUse(uses, 'manager', file, prop);
        else if (kind === 'toastr') addToastUse(uses, 'toastr', file, prop);
      } else if (isWindowToastr(base)) {
        addToastUse(uses, 'toastr', file, prop);
      }
      if (ts.isPropertyAccessExpression(base) && base.name.text === 'options') {
        const root = base.expression;
        const rootKind = ts.isIdentifier(root) ? lookup(root.text) : null;
        if (rootKind === 'toastr' || isWindowToastr(root)) {
          addToastUse(uses, 'toastrOptions', file, prop);
        }
      }
    }
    node.forEachChild(visit);
    if (opensScope) scopes.pop();
  };
  visit(source);
  retained.dispose();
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
const optionKinds = new Set(['toastrOptions', 'toastrCallOptions', 'options', 'cardOptions', 'promiseOptions', 'labels', 'actions']);
const typeUses = (kind) => optionKinds.has(kind)
  ? toastUses[kind] : toastUses[kind].filter((use) => use.file.endsWith('.ts'));
const declarationGaps = [];
for (const [kind, name, label] of [
  ['static', 'AuroraToastsStatic', 'AuroraToasts'],
  ['manager', 'AuroraToastManager', 'manager'],
  ['toastr', 'AuroraToastr', 'toastr'],
  ['toastrOptions', 'AuroraToastrOptions', 'toastr.options'],
  ['toastrCallOptions', 'AuroraToastrCallOptions', 'toastr call'],
  ['options', 'AuroraToastOptions', 'options'],
  ['cardOptions', 'AuroraToastCardOptions', 'cardOptions'],
  ['promiseOptions', 'AuroraToastPromiseOptions', 'promiseOptions'],
  ['labels', 'AuroraToastLabels', 'labels'],
  ['actions', 'AuroraToastAction', 'actions']
]) {
  const members = toastDeclarations[kind];
  if (!members) declarationGaps.push('missing interface ' + name);
  else declarationGaps.push(...missingToastApis(typeUses(kind), members, label));
}
const runtimeObjects = [
  ['AuroraToasts', toastApi, toastDeclarations.static],
  ['manager', toastManager, toastDeclarations.manager],
  ['toastr', toastrApi, toastDeclarations.toastr]
];
const signatureGaps = [];
for (const [label, object, declarations] of runtimeObjects) {
  if (!declarations) continue;
  for (const [name, member] of declarations) {
    const value = object[name];
    if (member.kind === 'method') {
      if (typeof value !== 'function') {
        signatureGaps.push(label + '.' + name + ': declared method is ' + typeof value + ' at runtime');
        continue;
      }
      if (value.length < member.min || value.length > member.max) {
        signatureGaps.push(label + '.' + name + ': runtime ' + value.length + ' params, declared ' + member.min + '-' + member.max);
      }
    } else if (typeof value === 'function') {
      signatureGaps.push(label + '.' + name + ': declared property is a function at runtime');
    }
  }
}
const optionValueGaps = [];
const valueGapSeen = new Set();
const addOptionValueGap = (key, message) => {
  if (valueGapSeen.has(key)) return;
  valueGapSeen.add(key);
  optionValueGaps.push(message);
};
for (const [kind, label] of [
  ['toastrOptions', 'toastr.options'], ['toastrCallOptions', 'toastr call'],
  ['options', 'options'], ['cardOptions', 'cardOptions'],
  ['promiseOptions', 'promiseOptions'], ['labels', 'labels'], ['actions', 'actions']
]) {
  const declarations = toastDeclarations[kind];
  if (!declarations) continue;
  for (const use of toastUses[kind]) {
    if (!use.kind || use.kind === 'undefined') continue;
    const member = declarations.get(use.name);
    if (!member || member.kind !== 'property') continue;
    if (!member.kinds) {
      addOptionValueGap(label + '.' + use.name + ': ' + use.kind,
        use.file + ': ' + label + '.' + use.name + ' is ' + use.kind + ', declared with an unresolved type');
      continue;
    }
    if (use.kind === 'null' && member.optional) continue;
    if (!member.kinds.has(use.kind)) {
      addOptionValueGap(label + '.' + use.name + ': ' + use.kind,
        use.file + ': ' + label + '.' + use.name + ' is ' + use.kind +
        ', declared ' + Array.from(member.kinds).join('|'));
    }
  }
}
const toastInternalMembers = new Set(['config', 'theme', 'direction', 'labels', 'container',
  'focusTarget', 'cardVars', 'onShow', 'onClose', 'held', 'rootEntry', '_lostRoot', '_history', '_destroyed']);
const twoWayGaps = [];
for (const [label, object, declarations] of runtimeObjects) {
  if (!declarations) continue;
  const runtimeKeys = new Set(Object.keys(object).filter((key) =>
    label !== 'manager' || !toastInternalMembers.has(key)));
  const declaredKeys = new Set(declarations.keys());
  for (const key of runtimeKeys) if (!declaredKeys.has(key)) twoWayGaps.push(label + '.' + key + ' is runtime only');
  for (const key of declaredKeys) if (!runtimeKeys.has(key)) twoWayGaps.push(label + '.' + key + ' is declared only');
}
const sampleUses = emptyToastUses();
scanToastApis('test/fake.mjs',
  "const m = AuroraToasts.hub({}); m.replay(0);\n" +
  "const f = require('../../AuroraToasts/aurora-toastr.js'); f.clear();\n", sampleUses);
const sampleRuntime = { static: new Set(['hub']), manager: new Set(['configure']), toastr: new Set(['clear']) };
const sampleDeclaration = { static: new Set(['hub']), manager: new Set(['configure']), toastr: new Set(['clear']) };
const sampleRuntimeGaps = [
  ...missingToastApis(sampleUses.static, sampleRuntime.static, 'AuroraToasts'),
  ...missingToastApis(sampleUses.manager, sampleRuntime.manager, 'manager'),
  ...missingToastApis(sampleUses.toastr, sampleRuntime.toastr, 'toastr')
];
const sampleDeclarationGaps = missingToastApis(sampleUses.manager, sampleDeclaration.manager, 'manager');
check('the toast API scan reads the AuroraDocs bridge, types and tests',
  scanFiles.some((f) => f.file === 'js/aurora-ui.js') &&
  scanFiles.some((f) => f.file === 'test/types-usage.ts') &&
  scanFiles.some((f) => f.file === 'test/toasts.mjs') &&
  toastUses.static.length > 0 && toastUses.manager.length > 0 && toastUses.toastr.length > 0,
  scanFiles.length + ' files, ' + toastUses.static.length + ' static uses, ' +
  toastUses.manager.length + ' manager uses, ' + toastUses.toastr.length + ' Toastr uses');
check('the toast API scan catches a missing runtime and declaration member',
  sampleUses.static.some((u) => u.name === 'hub') &&
  sampleUses.toastr.some((u) => u.name === 'clear') &&
  sampleRuntimeGaps.some((gap) => gap.includes('test/fake.mjs: manager.replay')) &&
  sampleDeclarationGaps.some((gap) => gap.includes('test/fake.mjs: manager.replay')),
  JSON.stringify({ sampleRuntimeGaps, sampleDeclarationGaps }));
check('the toast runtime signatures match the declarations',
  signatureGaps.length === 0, summarize(signatureGaps));
check('the toast declaration signatures and property types are concrete',
  declarationKindGaps.length === 0, summarize(declarationKindGaps));
check('the toast option and callback values match the declarations',
  optionValueGaps.length === 0, summarize(optionValueGaps));
check('the toast runtime and declarations list the same public members',
  twoWayGaps.length === 0, summarize(twoWayGaps));
check('the toast package provides every toast API AuroraDocs uses',
  runtimeGaps.length === 0, summarize(runtimeGaps));
check('the toast package declarations cover every toast API AuroraDocs types use',
  declarationGaps.length === 0, summarize(declarationGaps));

console.log(ok + '/' + total + ' vendor checks pass');
closeTypeScript();
process.exit(ok === total ? 0 : 1);
