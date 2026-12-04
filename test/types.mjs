// The package ships index.d.ts and points package.json at it; this compiles a fixture that
// uses the documented API, so a missing or wrong declaration fails here rather than in a
// consumer's editor.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
check('package.json declares "types"', pkg.types === 'index.d.ts', pkg.types);
check('the declarations file exists', fs.existsSync(path.join(ROOT, pkg.types || '')));
check('the "." export points at the declarations', pkg.exports && pkg.exports['.'] && pkg.exports['.'].types === './index.d.ts');
check('the declarations are in the published files', Array.isArray(pkg.files) && pkg.files.includes('index.d.ts'));

const dts = fs.readFileSync(path.join(ROOT, 'index.d.ts'), 'utf8');
const documented = ['getHTML', 'setHTML', 'insertHTML', 'toggleInline', 'insertTable', 'openModal',
  'addCommand', 'registerShortcut', 'addPasteHandler', 'getPlugin', 'destroy', 'loadPlugins'];
const missing = documented.filter(name => !new RegExp('\\b' + name + '\\s*[(:]').test(dts));
check('the declarations cover the documented methods', missing.length === 0, missing.join(', '));

const tsc = path.join(ROOT, 'node_modules', '.bin', 'tsc');
const tscJs = path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
const cmd = fs.existsSync(tsc) ? tsc : process.execPath;
const args = fs.existsSync(tsc) ? ['-p', 'test/tsconfig.types.json', '--pretty', 'false'] : [tscJs, '-p', 'test/tsconfig.types.json', '--pretty', 'false'];
let compiled = true, output = '';
try {
  output = execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
} catch (err) {
  compiled = false;
  output = String(err.stdout || '') + String(err.stderr || '');
}
check('tsc accepts the declarations against real usage', compiled, compiled ? '' : output.split('\n').slice(0, 6).join(' | '));

console.log(ok + '/' + total + ' type declaration checks pass');
process.exit(ok === total ? 0 : 1);
