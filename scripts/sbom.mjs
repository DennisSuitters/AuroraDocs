#!/usr/bin/env node
/**
 * Deterministic CycloneDX 1.5 software bill of materials for AuroraDocs.
 *
 * Reads package.json, package-lock.json and the installed node_modules package.json files. The
 * output is stable for a given lockfile: components are sorted by purl, the dependency graph is
 * sorted, and the timestamp comes from --timestamp or SOURCE_DATE_EPOCH (default 1970-01-01T00:00:00Z),
 * so a committed SBOM can be compared with `--check` on every run.
 *
 *   node scripts/sbom.mjs                         write the SBOM to stdout
 *   node scripts/sbom.mjs --out <file>            write it to a file
 *   node scripts/sbom.mjs --check                 check auroradocs-sbom.cdx.json against the lockfile
 *   node scripts/sbom.mjs --timestamp <iso>       set metadata.timestamp (or SOURCE_DATE_EPOCH)
 *
 * No network access and no npm dependencies. Exit 0 on success, 1 on a mismatch, 2 on bad usage.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_FILE = 'auroradocs-sbom.cdx.json';
const DEFAULT_TIMESTAMP = '1970-01-01T00:00:00Z';

const args = process.argv.slice(2);
function usage(message) {
  if (message) console.error('sbom: ' + message);
  console.error('usage: node scripts/sbom.mjs [--out <file> | --check [file]] [--root <dir>] [--timestamp <iso>]');
  process.exit(2);
}
function valueOf(flag, at) {
  const value = args[at + 1];
  if (!value || value.startsWith('--')) usage(flag + ' needs a value');
  return value;
}

let root = DEFAULT_ROOT;
let outFile = null;
let check = false;
let checkFile = null;
let timestamp = process.env.SOURCE_DATE_EPOCH
  ? new Date(Number(process.env.SOURCE_DATE_EPOCH) * 1000).toISOString()
  : DEFAULT_TIMESTAMP;
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--root') { root = path.resolve(valueOf(arg, i)); i++; }
  else if (arg === '--out') { outFile = valueOf(arg, i); i++; }
  else if (arg === '--timestamp') { timestamp = valueOf(arg, i); i++; }
  else if (arg === '--check') {
    check = true;
    if (args[i + 1] && !args[i + 1].startsWith('--')) { checkFile = args[i + 1]; i++; }
  } else if (arg === '--help' || arg === '-h') usage();
  else usage('unknown argument: ' + arg);
}
if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(timestamp)) usage('timestamp must be an ISO 8601 UTC value');
if (check && outFile) usage('use either --out or --check, not both');

const resolveIn = (value) => (path.isAbsolute(value) ? value : path.join(root, value));
const readJson = (file, label) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    console.error('sbom: cannot read ' + label + ' (' + path.relative(root, file) + '): ' + err.message);
    process.exit(1);
  }
};

const pkg = readJson(path.join(root, 'package.json'), 'package.json');
const lock = readJson(path.join(root, 'package-lock.json'), 'package-lock.json');
if (!pkg.name || !pkg.version) {
  console.error('sbom: package.json needs a name and a version');
  process.exit(1);
}

const lockPackages = lock.packages && typeof lock.packages === 'object' ? lock.packages : {};
if (!Object.keys(lockPackages).length) {
  console.error('sbom: package-lock.json has no packages map (lockfileVersion 2 or newer is required)');
  process.exit(1);
}

const encodeName = (name) => {
  if (name.startsWith('@')) {
    const [scope, rest] = name.slice(1).split('/');
    return '%40' + encodeURIComponent(scope || '') + '/' + encodeURIComponent(rest || '');
  }
  return encodeURIComponent(name);
};
const purlOf = (name, version) => 'pkg:npm/' + encodeName(name) + '@' + encodeURIComponent(version);

const spdxSimple = /^[A-Za-z0-9][A-Za-z0-9.+-]*$/;
function licenseChoice(license) {
  const text = typeof license === 'string' ? license.trim() : '';
  if (!text) return [{ license: { name: 'UNKNOWN' } }];
  if (/\s+(?:OR|AND|WITH)\s+/.test(text)) return [{ expression: text }];
  if (spdxSimple.test(text)) return [{ license: { id: text } }];
  return [{ license: { name: text } }];
}

function packageNameFromKey(key) {
  const marker = 'node_modules/';
  const at = key.lastIndexOf(marker);
  return at >= 0 ? key.slice(at + marker.length) : key;
}

/** Resolves a dependency name from the lock entry at `fromKey` to the lock key that holds it. */
function resolveDependency(fromKey, depName) {
  // Nested node_modules first, walking up to the root.
  let base = fromKey;
  for (;;) {
    const candidate = (base ? base + '/' : '') + 'node_modules/' + depName;
    if (lockPackages[candidate]) return candidate;
    if (!base) break;
    const at = base.lastIndexOf('node_modules/');
    if (at < 0) base = '';
    else {
      base = base.slice(0, at);
      if (base.endsWith('/')) base = base.slice(0, -1);
    }
  }
  return null;
}

const entries = Object.entries(lockPackages)
  .filter(([key]) => key && key.includes('node_modules/'))
  .map(([key, meta]) => {
    const installed = path.join(root, key, 'package.json');
    let installedMeta = null;
    try { installedMeta = JSON.parse(fs.readFileSync(installed, 'utf8')); } catch { installedMeta = null; }
    // The lockfile is the source of truth for the resolved version: the installed folder is only
    // a fallback for metadata a lockfile v2 entry omits.
    const name = meta.name || (installedMeta && installedMeta.name) || packageNameFromKey(key);
    const version = meta.version || (installedMeta && installedMeta.version);
    return { key, meta, name, version };
  })
  .filter((entry) => typeof entry.name === 'string' && entry.name && typeof entry.version === 'string' && entry.version);

if (!entries.length) {
  console.error('sbom: package-lock.json lists no installed packages');
  process.exit(1);
}

const refByKey = new Map();
for (const entry of entries) refByKey.set(entry.key, purlOf(entry.name, entry.version));
const refs = new Set(refByKey.values());
if (refs.size !== entries.length) {
  const seen = new Map();
  for (const entry of entries) {
    const ref = refByKey.get(entry.key);
    if (seen.has(ref)) {
      console.error('sbom: ' + entry.key + ' and ' + seen.get(ref) + ' resolve to the same purl ' + ref);
      process.exit(1);
    }
    seen.set(ref, entry.key);
  }
}

const components = entries.map((entry) => {
  const depNames = { ...(entry.meta.dependencies || {}), ...((entry.meta.optionalDependencies) || {}) };
  // Prefer the installed manifest for the component's own description of its dependencies.
  let installed = null;
  try { installed = JSON.parse(fs.readFileSync(path.join(root, entry.key, 'package.json'), 'utf8')); } catch { installed = null; }
  const deps = Object.assign({}, (installed && installed.dependencies) || {}, depNames);
  const dependsOn = [...new Set(Object.keys(deps)
    .map((dep) => resolveDependency(entry.key, dep))
    .filter(Boolean)
    .map((key) => refByKey.get(key)))]
    .sort();
  const component = {
    type: 'library',
    'bom-ref': refByKey.get(entry.key),
    name: entry.name,
    version: entry.version,
    purl: refByKey.get(entry.key),
    licenses: licenseChoice(entry.meta.license || (installed && installed.license)),
  };
  if (entry.meta.dev === true) component.scope = 'optional';
  if (entry.meta.integrity) component.hashes = [{ alg: 'SHA-512', content: sha512Of(entry.meta.integrity) }].filter(Boolean);
  return { component, dependsOn };
}).sort((a, b) => a.component.purl.localeCompare(b.component.purl));

function sha512Of(integrity) {
  const match = /^sha512-([A-Za-z0-9+/=]+)$/.exec(String(integrity).trim());
  if (!match) return null;
  try {
    return Buffer.from(match[1], 'base64').toString('hex');
  } catch {
    return null;
  }
}
for (const item of components) {
  if (item.component.hashes && !item.component.hashes.length) delete item.component.hashes;
}

const rootRef = purlOf(pkg.name, pkg.version);
const directNames = Object.keys({
  ...(pkg.dependencies || {}),
  ...(pkg.optionalDependencies || {}),
  ...(pkg.devDependencies || {}),
});
const directRefs = [...new Set(directNames
  .map((name) => resolveDependency('', name))
  .filter(Boolean)
  .map((key) => refByKey.get(key)))]
  .sort();

const dependencyRows = [
  { ref: rootRef, dependsOn: directRefs },
  ...components.map((item) => ({ ref: item.component['bom-ref'], dependsOn: item.dependsOn })),
].sort((a, b) => a.ref.localeCompare(b.ref));

const sbom = {
  $schema: 'http://cyclonedx.org/schema/bom-1.5.schema.json',
  bomFormat: 'CycloneDX',
  specVersion: '1.5',
  version: 1,
  metadata: {
    timestamp,
    tools: [{ vendor: 'AuroraDocs', name: 'scripts/sbom.mjs', version: '1' }],
    component: {
      type: 'application',
      'bom-ref': rootRef,
      name: pkg.name,
      version: pkg.version,
      purl: rootRef,
      licenses: licenseChoice(pkg.license),
    },
  },
  components: components.map((item) => item.component),
  dependencies: dependencyRows,
};
const text = JSON.stringify(sbom, null, 2) + '\n';

if (outFile) {
  const target = path.resolve(root, outFile);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, text);
  console.log('sbom: wrote ' + path.relative(root, target) + ' (' + sbom.components.length + ' components, CycloneDX ' + sbom.specVersion + ')');
  process.exit(0);
}

if (check) {
  const target = resolveIn(checkFile || DEFAULT_FILE);
  let current = '';
  try {
    current = fs.readFileSync(target, 'utf8');
  } catch {
    console.error('sbom: ' + path.relative(root, target) + ' is missing; run `node scripts/sbom.mjs --out ' + DEFAULT_FILE + '`');
    process.exit(1);
  }
  if (current !== text) {
    console.error('sbom: ' + path.relative(root, target) + ' does not match the current lockfile; run `node scripts/sbom.mjs --out ' + DEFAULT_FILE + '`');
    process.exit(1);
  }
  console.log('sbom: ' + path.relative(root, target) + ' matches the lockfile (' + sbom.components.length + ' components)');
  process.exit(0);
}

process.stdout.write(text);
