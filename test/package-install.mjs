// The package as a consumer receives it.
//
// `npm pack` builds the tarball from `files`, and this check proves what the package claims:
// every subpath in `exports` exists, the runtime assets the plugins read at run time ship
// (templates, blocks, icons, lang, plugins manifest), and a clean project can install the
// tarball offline and resolve those subpaths. It catches the class of bug where a folder is
// used at run time but left out of `files` — the templates and blocks folders were.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + detail : ''));
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ad-pack-'));

try {
  const out = execFileSync('npm', ['pack', '--pack-destination', tmp, '--json'], { cwd: ROOT, encoding: 'utf8' });
  const packed = JSON.parse(out)[0];
  const tarball = path.join(tmp, packed.filename);
  check('npm pack produces a tarball', fs.existsSync(tarball), tarball);

  const unpacked = path.join(tmp, 'unpacked');
  fs.mkdirSync(unpacked);
  execFileSync('tar', ['-xzf', tarball, '-C', unpacked]);
  const pkgDir = path.join(unpacked, 'package');
  const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));

  const listed = new Set(packed.files.map((f) => f.path));

  // Every export target must resolve inside the tarball.
  const missingExports = [];
  const walk = (value, key) => {
    if (typeof value === 'string') {
      const rel = value.replace(/^\.\//, '');
      if (rel.includes('*')) {
        // A subpath pattern such as ./dist/*: the folder it points into must ship some files.
        const prefix = rel.slice(0, rel.indexOf('*'));
        if (![...listed].some((f) => f.startsWith(prefix))) missingExports.push(key + ' → ' + value + ' (no files under ' + prefix + ')');
      } else if (!listed.has(rel)) {
        missingExports.push(key + ' → ' + value);
      }
    } else if (value && typeof value === 'object') {
      for (const k of Object.keys(value)) walk(value[k], key + '.' + k);
    }
  };
  walk(pkg.exports, 'exports');
  check('every path in the exports map is in the tarball', missingExports.length === 0, missingExports.join(', '));

  const required = [
    'dist/auroradocs.js', 'dist/auroradocs.esm.js', 'dist/auroradocs.min.js',
    'dist/auroradocs.lite.min.js', 'dist/auroradocs.full.min.js', 'dist/auroradocs.min.css',
    'css/auroradocs.css', 'css/auroratoasts.min.css', 'icons/bold.svg', 'lang/en.json', 'lang/_template.json',
    'plugins/blocks/content/index.json', 'plugins/templates/content/index.json', 'plugins/manifest.json',
    'vendor/fm.d.ts',
    'index.d.ts', 'docs/API.md', 'README.md', 'CHANGELOG.md', 'LICENSE'
  ];
  const absent = required.filter((f) => !listed.has(f));
  check('the runtime assets the editor loads at run time ship', absent.length === 0, absent.join(', '));

  const plainCss = fs.readFileSync(path.join(pkgDir, 'css/auroradocs.css'), 'utf8');
  check('the shipped unminified stylesheet imports a file in the tarball',
    /@import "\.\/auroratoasts\.min\.css"/.test(plainCss) && listed.has('css/auroratoasts.min.css'));

  const leaked = [...listed].filter((f) => /^(test|\.github|site|node_modules)\//.test(f));
  check('test files, CI config and generated site stay out of the package', leaked.length === 0, leaked.slice(0, 5).join(', '));

  const legacyMin = [...listed].filter((f) => /^plugins\/.+\.min\.js$/.test(f));
  check('the tarball ships no minified plugin copy under plugins/', legacyMin.length === 0, legacyMin.slice(0, 5).join(', '));

  // Both entry points must at least parse as the module system they claim.
  execFileSync(process.execPath, ['--check', path.join(pkgDir, 'dist', 'auroradocs.js')]);
  const esmCopy = path.join(tmp, 'entry.mjs');
  fs.copyFileSync(path.join(pkgDir, 'dist', 'auroradocs.esm.js'), esmCopy);
  execFileSync(process.execPath, ['--check', esmCopy]);
  check('the CJS and ESM entry points parse', true);

  // Install into a clean project, offline, then resolve the subpaths a consumer imports.
  const consumer = path.join(tmp, 'consumer');
  fs.mkdirSync(consumer);
  fs.writeFileSync(path.join(consumer, 'package.json'), JSON.stringify({ name: 'consumer', private: true, version: '1.0.0' }));
  execFileSync('npm', ['install', tarball, '--no-save', '--ignore-scripts', '--no-audit', '--no-fund', '--loglevel=error'],
    { cwd: consumer, stdio: 'pipe' });

  // Every plugin must also resolve by its short subpath, not only by its file path: the folder layout
  // is part of the package's public map, and a rename must fail here instead of in a reader's page.
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/manifest.json'), 'utf8'));
  const pluginSubpaths = [...manifest.modules, ...manifest.plugins].map((e) => 'auroradocs/plugins/' + e.name);
  check('every plugin has a subpath export in package.json',
    pluginSubpaths.every((sub) => pkg.exports[sub.replace('auroradocs', '.')]),
    pluginSubpaths.filter((sub) => !pkg.exports[sub.replace('auroradocs', '.')]).join(', '));

  const probe = `
    const { createRequire } = require('module');
    const path = require('path');
    const req = createRequire(path.join(${JSON.stringify(consumer)}, 'index.js'));
    const targets = ${JSON.stringify(['auroradocs', 'auroradocs/css/auroradocs.css', 'auroradocs/icons/bold.svg',
      'auroradocs/dist/plugins/footnotes/aurora-footnotes.min.js', 'auroradocs/lang/en.json',
      'auroradocs/plugins/blocks/content/index.json', 'auroradocs/plugins/templates/content/index.json',
      'auroradocs/plugins/manifest.schema.json', 'auroradocs/vendor/fm.d.ts', ...pluginSubpaths])};
    const out = {};
    for (const t of targets) { const p = req.resolve(t); out[t] = require('fs').existsSync(p) && p.includes('node_modules'); }
    console.log(JSON.stringify(out));
  `;
  const resolved = JSON.parse(execFileSync(process.execPath, ['-e', probe], { cwd: consumer, encoding: 'utf8' }));
  const bad = Object.keys(resolved).filter((k) => !resolved[k]);
  check('a clean project installs the tarball and resolves every export', bad.length === 0, bad.join(', '));

  const installed = JSON.parse(fs.readFileSync(path.join(consumer, 'node_modules', 'auroradocs', 'package.json'), 'utf8'));
  check('the installed package reports the same version', installed.version === pkg.version, installed.version + ' vs ' + pkg.version);

  console.log(ok + '/' + total + ' package checks pass (' + (fs.statSync(tarball).size / 1024).toFixed(0) + ' KB tarball, ' + listed.size + ' files)');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

process.exit(ok === total ? 0 : 1);
