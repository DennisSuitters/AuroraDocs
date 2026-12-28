// One version, one licence, one set of entry points. The release checklist is only as good
// as the files agreeing with each other, so this checks them directly.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const versionFile = path.join(ROOT, 'VERSION');
const plainVersion = fs.existsSync(versionFile) ? fs.readFileSync(versionFile, 'utf8') : '';
const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
const core = fs.readFileSync(path.join(ROOT, 'js', 'auroradocs.js'), 'utf8');
const changelog = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');

check('package.json has a semantic version', /^\d+\.\d+\.\d+$/.test(pkg.version), pkg.version);
check('VERSION is a plain version matching package.json',
  /^\d+\.\d+\.\d+\n?$/.test(plainVersion) && plainVersion.trim() === pkg.version,
  JSON.stringify(plainVersion));
check('README states the same version', new RegExp('Version ' + pkg.version.replace(/\./g, '\\.')).test(readme),
  (readme.match(/Version (\d+\.\d+\.\d+)/) || [])[0] || 'not stated');
check('AuroraDocs.VERSION matches package.json', new RegExp("var VERSION = '" + pkg.version.replace(/\./g, '\\.') + "'").test(core));
check('CHANGELOG has a heading for this version', new RegExp('^## ' + pkg.version.replace(/\./g, '\\.') + '\\b', 'm').test(changelog));
check('the built core carries the same version',
  fs.existsSync(path.join(ROOT, 'dist', 'auroradocs.js'))
  && fs.readFileSync(path.join(ROOT, 'dist', 'auroradocs.js'), 'utf8').includes('AuroraDocs ' + pkg.version));

check('package.json is MIT', pkg.license === 'MIT', pkg.license);
const licence = path.join(ROOT, 'LICENSE');
check('LICENSE exists and is the MIT licence', fs.existsSync(licence) && /^MIT License/.test(fs.readFileSync(licence, 'utf8')));
check('README names the licence', /\bMIT\b/.test(readme));

for (const field of ['main', 'module', 'style', 'types', 'unpkg', 'jsdelivr']) {
  check('package.json "' + field + '" points at a built file', !!pkg[field] && fs.existsSync(path.join(ROOT, pkg[field])), pkg[field]);
}
check('the ES module entry is the ESM build', pkg.module === 'dist/auroradocs.esm.js', pkg.module);
check('the export map has types, import and require', !!(pkg.exports && pkg.exports['.']
  && pkg.exports['.'].types === './index.d.ts' && pkg.exports['.'].import && pkg.exports['.'].require));
check('the export map paths all exist', Object.values(pkg.exports['.']).every(f => fs.existsSync(path.join(ROOT, f))));
// This project publishes no website (README: "Nothing is published online"), so a homepage is
// optional; when one is declared it must be a real https URL rather than a local path.
check('package.json homepage, if declared, is https', pkg.homepage === undefined
  || (typeof pkg.homepage === 'string' && /^https:\/\//.test(pkg.homepage)), pkg.homepage);
check('the published files include the types, demo data and VERSION',
  ['index.d.ts', 'docs/', 'VERSION'].every(f => pkg.files.includes(f)), pkg.files.join(' '));
check('the package is publishable', pkg.private !== true);
check('files lists the runtime folders', Array.isArray(pkg.files)
  && ['dist/', 'css/', 'icons/', 'js/', 'lang/', 'plugins/'].every(f => pkg.files.includes(f)));
check('the package does not ship the tests or demos',
  !pkg.files.some(f => /^(test|examples|index\.html)/.test(f)), pkg.files.join(' '));
const rangedTools = Object.entries(pkg.devDependencies || {})
  .filter(([, version]) => !/^\d+\.\d+\.\d+$/.test(version)).map(([name, version]) => name + ' ' + version);
check('every development tool is pinned to an exact version',
  Object.keys(pkg.devDependencies || {}).length > 0 && rangedTools.length === 0,
  rangedTools.join(', ') || Object.keys(pkg.devDependencies || {}).length + ' tools');

console.log(ok + '/' + total + ' version and packaging checks pass');
process.exit(ok === total ? 0 : 1);
