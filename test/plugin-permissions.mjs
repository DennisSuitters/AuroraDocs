// Plugin permission model: every manifest entry declares the browser capabilities its source
// uses, the declaration agrees with the scanned code and the entry's effective CSP policy, and
// the generated registry and documentation carry the same metadata.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  PERMISSION_FIELDS, ARRAY_ENUMS, BOOLEAN_FIELDS, auditManifest, derivePermissions, entryFiles,
  markdownTable, policyAllowsSource, scanEntry, scanSource, sourceCovers, stripComments,
  validatePermissions
} from '../scripts/plugin-permissions.mjs';
import { validateManifest } from '../scripts/plugin-csp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'plugin-permissions.mjs');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/manifest.json'), 'utf8'));
const ENTRIES = [...MANIFEST.modules, ...MANIFEST.plugins];
const BY_NAME = new Map(ENTRIES.map((entry) => [entry.name, entry]));

let ok = 0;
let total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || !detail ? '' : '  ' + String(detail).slice(0, 600)));
};

// --- the real manifest -------------------------------------------------------------------
const manifestProblems = validateManifest(MANIFEST);
check('the manifest CSP metadata is valid before the permission audit', manifestProblems.length === 0,
  manifestProblems.slice(0, 5).join('; '));
check('every shipped entry declares a permissions object',
  ENTRIES.every((entry) => entry.permissions && typeof entry.permissions === 'object' && !Array.isArray(entry.permissions)),
  ENTRIES.filter((entry) => !entry.permissions || typeof entry.permissions !== 'object' || Array.isArray(entry.permissions))
    .map((entry) => entry.name).join(', '));
const real = auditManifest(MANIFEST, ROOT);
check('every declaration matches its source use and effective CSP policy', real.problems.length === 0,
  real.problems.slice(0, 6).join('; '));
check('the audit covers every manifest entry', real.reports.length === ENTRIES.length,
  real.reports.length + ' of ' + ENTRIES.length);

const perms = (name) => BY_NAME.get(name).permissions;
check('audio-note declares the microphone', JSON.stringify(perms('audio-note')) === JSON.stringify({ media: ['microphone'] }), JSON.stringify(perms('audio-note')));
check('dictation and text-to-speech declare speech',
  JSON.stringify(perms('dictation')) === JSON.stringify({ media: ['speech'] })
    && JSON.stringify(perms('text-to-speech')) === JSON.stringify({ media: ['speech'] }));
check('offline declares IndexedDB, a service worker and its same-origin endpoint',
  (perms('offline').storage || []).includes('indexeddb') && perms('offline').serviceWorker === true
    && JSON.stringify(perms('offline').network) === JSON.stringify(["'self'"]), JSON.stringify(perms('offline')));
check('templates declares local storage, clipboard write, download and a same-origin network',
  (perms('templates').storage || []).includes('local') && (perms('templates').clipboard || []).includes('write')
    && perms('templates').download === true && JSON.stringify(perms('templates').network) === JSON.stringify(["'self'"]),
  JSON.stringify(perms('templates')));
check('publish-queue declares session storage, clipboard write and its endpoint schemes',
  JSON.stringify(perms('publish-queue').storage) === JSON.stringify(['session'])
    && JSON.stringify(perms('publish-queue').clipboard) === JSON.stringify(['write'])
    && JSON.stringify(perms('publish-queue').network) === JSON.stringify(['https:', 'http:']),
  JSON.stringify(perms('publish-queue')));
check('map declares its search host and link-check its remote schemes',
  JSON.stringify(perms('map').network) === JSON.stringify(['https://nominatim.openstreetmap.org'])
    && JSON.stringify(perms('link-check').network) === JSON.stringify(['https:', 'http:']),
  JSON.stringify({ map: perms('map'), linkCheck: perms('link-check') }));
check('google-fonts declares its style and font hosts',
  JSON.stringify(perms('google-fonts').network) === JSON.stringify(['https://fonts.googleapis.com', 'https://fonts.gstatic.com']),
  JSON.stringify(perms('google-fonts')));
check('docx and ebook-export declare remote image schemes and download',
  ['docx', 'ebook-export'].every((name) => JSON.stringify(perms(name).network)
    === JSON.stringify(['https:', 'http:', 'data:', 'blob:']) && perms(name).download === true),
  JSON.stringify({ docx: perms('docx'), ebook: perms('ebook-export') }));
check('citations declares local storage and clipboard write',
  JSON.stringify(perms('citations')) === JSON.stringify({ storage: ['local'], clipboard: ['write'] }),
  JSON.stringify(perms('citations')));
check('the audit saw the source files of chunks too',
  entryFiles(BY_NAME.get('forms'), ROOT).some((file) => file.endsWith('forms-builder.js'))
    && entryFiles(BY_NAME.get('templates'), ROOT).some((file) => file.endsWith('templates-email.js')));
check('a capability-free plugin declares an empty object',
  Object.keys(perms('lorem-ipsum')).length === 0 && Object.keys(perms('callouts')).length === 0,
  JSON.stringify({ lorem: perms('lorem-ipsum'), callouts: perms('callouts') }));

// --- schema validation -------------------------------------------------------------------
const validFull = {
  network: ["'self'", 'https://example.com', 'wss:', 'blob:'],
  storage: ['local', 'session', 'indexeddb'],
  clipboard: ['read', 'write'],
  download: true,
  media: ['camera', 'microphone', 'speech'],
  serviceWorker: true,
  notifications: true,
  geolocation: true
};
check('schema validation accepts every declared capability field', validatePermissions(validFull, 'test').length === 0,
  validatePermissions(validFull, 'test').join('; '));
check('schema validation accepts an empty permissions object', validatePermissions({}, 'test').length === 0);

const badShapes = [
  ['null', null],
  ['array', []],
  ['string', 'network'],
  ['unknown field', { camera: true }],
  ['network not an array', { network: "'self'" }],
  ['empty network', { network: [] }],
  ['duplicate network source', { network: ['https://example.com', 'https://example.com'] }],
  ['unsafe network keyword', { network: ["'unsafe-inline'"] }],
  ['none network', { network: ["'none'"] }],
  ['strict-dynamic network', { network: ["'strict-dynamic'"] }],
  ['wildcard network host', { network: ['https://*.example.com'] }],
  ['javascript network scheme', { network: ['javascript:alert(1)'] }],
  ['network source with a space', { network: ['https://example.com/ path'] }],
  ['unknown storage type', { storage: ['cookies'] }],
  ['unknown clipboard direction', { clipboard: ['copy'] }],
  ['unknown media device', { media: ['video'] }],
  ['empty storage array', { storage: [] }],
  ['boolean field as a string', { download: 'yes' }],
  ['boolean field as a number', { serviceWorker: 1 }],
  ['notifications not boolean', { notifications: [] }],
  ['duplicate storage value', { storage: ['local', 'local'] }]
];
for (const [label, value] of badShapes) {
  const problems = validatePermissions(value, 'test');
  check('schema validation rejects ' + label, problems.length > 0, JSON.stringify(value));
}
check('permission field lists stay in step', PERMISSION_FIELDS.length === 8
  && Object.keys(ARRAY_ENUMS).length === 3 && BOOLEAN_FIELDS.length === 4);
check('every entry in the manifest schema uses $defs.permissions', (() => {
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/manifest.schema.json'), 'utf8'));
  return Boolean(schema.$defs.permissions) && schema.$defs.module.properties.permissions.$ref === '#/$defs/permissions'
    && schema.$defs.plugin.properties.permissions.$ref === '#/$defs/permissions';
})());

// --- source scanning ---------------------------------------------------------------------
const scan = (text) => scanSource(text);
check('a fetch call is a network capability', scan("fetch('/api/people');").network === true);
check('AuroraDocs network helpers are a network capability',
  ['AuroraDocs.request(u)', 'AuroraDocs.fetchJson(u)', 'AuroraDocs.fetchText(u)', 'AuroraDocs.fetchImage(u)',
    'AuroraDocs.readResponse(r)'].every((call) => scan(call).network === true));
check('XHR, WebSocket, EventSource and sendBeacon are network capabilities',
  ['new XMLHttpRequest()', 'new WebSocket(url)', 'new EventSource(url)', "navigator.sendBeacon(u, d)"]
    .every((call) => scan(call).network === true));
check('creating a stylesheet link is a network capability',
  scan("var link = document.createElement('link'); link.rel = 'stylesheet';").network === true);
check('a URL in a string alone is not a network call', scan("var url = 'https://example.com/a';").network === false);
check('comments are ignored by the scanner', (() => {
  const used = scan("// fetch('/api'); localStorage.setItem('a', 'b')\n/* navigator.clipboard.writeText(x); */\nvar x = 1;");
  return used.network === false && used.storage.length === 0 && used.clipboard.length === 0;
})() && stripComments("/* fetch('/x') */\nvar a = 'http://x'; // fetch('/y')").includes("'http://x'")
  && !stripComments("/* fetch('/x') */\nvar a = 1; // fetch('/y')").includes('fetch(')
  && scan("var re = /https?:\\/\\//; fetch('/api'); localStorage.setItem('a', 'b');").network === true
  && scan("var re = /https?:\\/\\//; fetch('/api'); localStorage.setItem('a', 'b');").storage.includes('local'));
check('local, session and IndexedDB storage are detected in enum order',
  JSON.stringify(scan("sessionStorage.getItem('a'); indexedDB.open('db'); localStorage.setItem('b','c');").storage)
    === JSON.stringify(['local', 'session', 'indexeddb']));
check('clipboard direction is detected',
  JSON.stringify(scan('navigator.clipboard.writeText(text);').clipboard) === JSON.stringify(['write'])
    && JSON.stringify(scan('navigator.clipboard.readText();').clipboard) === JSON.stringify(['read'])
    && JSON.stringify(scan("document.execCommand('copy');").clipboard) === JSON.stringify(['write'])
    && JSON.stringify(scan('document.execCommand("paste");').clipboard) === JSON.stringify(['read']));
check('file downloads are detected',
  scan('link.download = name; URL.createObjectURL(blob);').download === true
    && scan('var download = document.getElementById("x");').download === false);
check('microphone and camera capture are distinguished',
  JSON.stringify(scan('navigator.mediaDevices.getUserMedia({ audio: true })').media) === JSON.stringify(['microphone'])
    && JSON.stringify(scan('navigator.mediaDevices.getUserMedia({ video: true })').media) === JSON.stringify(['camera'])
    && JSON.stringify(scan('navigator.mediaDevices.getUserMedia({ audio: true, video: true })').media)
      === JSON.stringify(['camera', 'microphone'])
    && JSON.stringify(scan('navigator.mediaDevices.getUserMedia(constraints)').media)
      === JSON.stringify(['camera', 'microphone']));
check('MediaRecorder, speech recognition and speech synthesis are detected',
  scan('new MediaRecorder(stream);').media.includes('microphone')
    && scan('new webkitSpeechRecognition();').media.includes('speech')
    && scan('window.speechSynthesis.speak(utterance);').media.includes('speech'));
check('service worker, notifications and geolocation are detected',
  scan("navigator.serviceWorker.register('/sw.js')").serviceWorker === true
    && scan('Notification.requestPermission()').notifications === true
    && scan('navigator.geolocation.getCurrentPosition(done)').geolocation === true
    && scan('var Notification = "text";').notifications === false);

// --- policy coverage ---------------------------------------------------------------------
check('a scheme source covers a host source', sourceCovers('https:', 'https://example.com'));
check('a host source covers its own path', sourceCovers('https://example.com', 'https://example.com/docs'));
check('a host source does not cover another host or scheme',
  !sourceCovers('https://example.com', 'https://other.example')
    && !sourceCovers('https:', 'wss://example.com')
    && !sourceCovers("'self'", 'https:')
    && !sourceCovers('https:', "'self'"));
check('network permission coverage reads the effective policy',
  policyAllowsSource(MANIFEST, BY_NAME.get('map'), 'https://nominatim.openstreetmap.org')
    && !policyAllowsSource(MANIFEST, BY_NAME.get('map'), 'https://other.example')
    && policyAllowsSource(MANIFEST, BY_NAME.get('google-fonts'), 'https://fonts.googleapis.com')
    && policyAllowsSource(MANIFEST, BY_NAME.get('offline'), "'self'"));

// --- fixture manifest in a temporary folder ----------------------------------------------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-permissions-'));
const fixtureRoot = (name, files, entry) => {
  const root = path.join(tmp, name);
  const dir = path.join(root, 'plugins', 'demo');
  fs.mkdirSync(dir, { recursive: true });
  for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, file), text);
  const manifest = {
    modules: [],
    plugins: [Object.assign({ name: 'demo', file: 'demo/aurora-demo.js', requires: [], description: 'Fixture.',
      api: 'fixture', csp: {} }, entry)]
  };
  return { root, manifest };
};
try {
  const declared = fixtureRoot('declared', { 'aurora-demo.js': "fetch('/api/people');" },
    { permissions: { network: ["'self'"] } });
  check('a declared same-origin fetch passes the audit',
    auditManifest(declared.manifest, declared.root).problems.length === 0,
    auditManifest(declared.manifest, declared.root).problems.join('; '));

  const undeclared = fixtureRoot('undeclared', { 'aurora-demo.js': "fetch('/api/people');" },
    { permissions: {} });
  const undeclaredProblems = auditManifest(undeclared.manifest, undeclared.root).problems;
  check('an undeclared network use fails the audit',
    undeclaredProblems.length === 1 && /uses network APIs/.test(undeclaredProblems[0]),
    undeclaredProblems.join('; '));

  const missing = fixtureRoot('missing', { 'aurora-demo.js': 'var x = 1;' }, {});
  check('a missing permissions object fails when declarations are required',
    auditManifest(missing.manifest, missing.root).problems.some((p) => /missing permissions object/.test(p)));
  check('legacy entries may omit permissions when the caller allows it',
    auditManifest(missing.manifest, missing.root, { requireDeclared: false }).problems.length === 0);

  const storage = fixtureRoot('storage', { 'aurora-demo.js': "localStorage.setItem('draft', 'x');" },
    { permissions: { storage: ['local'] } });
  check('a declared localStorage use passes', auditManifest(storage.manifest, storage.root).problems.length === 0);
  const storageUndeclared = fixtureRoot('storage-undeclared', { 'aurora-demo.js': "localStorage.setItem('draft', 'x');" },
    { permissions: {} });
  check('an undeclared localStorage use fails',
    auditManifest(storageUndeclared.manifest, storageUndeclared.root).problems.some((p) => /uses storage local/.test(p)));
  const storageUnused = fixtureRoot('storage-unused', { 'aurora-demo.js': 'var x = 1;' },
    { permissions: { storage: ['local'] } });
  check('a declared but unused storage permission fails',
    auditManifest(storageUnused.manifest, storageUnused.root).problems.some((p) => /declares storage local but no such use/.test(p)));

  const unusedNetwork = fixtureRoot('unused-network', { 'aurora-demo.js': 'var x = 1;' },
    { permissions: { network: ["'self'"] } });
  check('a declared but unused network permission fails',
    auditManifest(unusedNetwork.manifest, unusedNetwork.root).problems.some((p) => /declares network permission/.test(p)));

  const uncovered = fixtureRoot('uncovered', { 'aurora-demo.js': "fetch('https://example.com/data');" },
    { permissions: { network: ['https://example.com'] } });
  check('a network host not allowed by the entry CSP fails',
    auditManifest(uncovered.manifest, uncovered.root).problems.some((p) => /not allowed by its effective CSP/.test(p)),
    auditManifest(uncovered.manifest, uncovered.root).problems.join('; '));
  const covered = fixtureRoot('covered', { 'aurora-demo.js': "fetch('https://example.com/data');" },
    { csp: { 'connect-src': ['https:'] }, permissions: { network: ['https:'] } });
  check('a scheme CSP source covers a matching network permission',
    auditManifest(covered.manifest, covered.root).problems.length === 0,
    auditManifest(covered.manifest, covered.root).problems.join('; '));

  const fontCsp = fixtureRoot('font-csp', {
    'aurora-demo.js': "var link = document.createElement('link'); link.rel = 'stylesheet'; link.href = 'https://fonts.googleapis.com/css2';"
  }, { csp: { 'style-src': ['https://fonts.googleapis.com'] }, permissions: { network: ['https://fonts.googleapis.com'] } });
  check('a stylesheet host declared in style-src covers its network permission',
    auditManifest(fontCsp.manifest, fontCsp.root).problems.length === 0,
    auditManifest(fontCsp.manifest, fontCsp.root).problems.join('; '));

  const chunk = fixtureRoot('chunk', {
    'aurora-demo.js': 'var x = 1;',
    'demo-builder.js': "navigator.clipboard.writeText('x');"
  }, { permissions: { clipboard: ['write'] } });
  check('a lazy chunk beside the main script is scanned',
    auditManifest(chunk.manifest, chunk.root).problems.length === 0
      && scanEntry(chunk.manifest.plugins[0], chunk.root).clipboard.includes('write'),
    auditManifest(chunk.manifest, chunk.root).problems.join('; '));

  const negative = fixtureRoot('negative', { 'aurora-demo.js': 'fetch(x);' }, { permissions: { network: ["'self'"] } });
  check('a call inside a comment does not satisfy or fail the audit', (() => {
    fs.writeFileSync(path.join(negative.root, 'plugins', 'demo', 'aurora-demo.js'), "// fetch(x);\nvar y = 2;");
    return auditManifest(negative.manifest, negative.root).problems.some((p) => /declares network permission but no network use/.test(p));
  })());

  // derivePermissions uses the scanned use and the entry's CSP metadata.
  check('derivePermissions fills a same-origin network default',
    JSON.stringify(derivePermissions({ csp: {} }, scanSource("fetch('/api')"), {})) === JSON.stringify({ network: ["'self'"] }));
  check('derivePermissions copies connect-src schemes',
    JSON.stringify(derivePermissions({ csp: { 'connect-src': ['wss:', 'https:'] } }, scanSource("fetch('https://example.com')"), {}))
      === JSON.stringify({ network: ['wss:', 'https:'] }));
  check('derivePermissions collects stylesheet hosts from style-src and font-src',
    JSON.stringify(derivePermissions({ csp: { 'style-src': ['https://fonts.googleapis.com'], 'font-src': ['https://fonts.gstatic.com'] } },
      scanSource("document.createElement('link');"), {}))
      === JSON.stringify({ network: ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'] }));
  check('derivePermissions keeps an existing declared network list',
    JSON.stringify(derivePermissions({ csp: { 'connect-src': ['https:'] } }, scanSource('fetch(x);'),
      { network: ['https://api.example'] }).network) === JSON.stringify(['https://api.example']));
  check('derivePermissions orders storage, clipboard and media values',
    JSON.stringify(Object.keys(derivePermissions({ csp: {} },
      scanSource("indexedDB.open('a'); localStorage.getItem('b'); sessionStorage.setItem('c','d');"), {})))
      === JSON.stringify(['storage'])
    && JSON.stringify(derivePermissions({ csp: {} },
      scanSource("indexedDB.open('a'); localStorage.getItem('b');"), {}).storage) === JSON.stringify(['local', 'indexeddb']));

  // --- command line on the real tree and on a broken fixture ----------------------------
  const checkRun = spawnSync(process.execPath, [SCRIPT, '--check'], { cwd: ROOT, encoding: 'utf8' });
  check('node scripts/plugin-permissions.mjs --check passes on the repository',
    checkRun.status === 0 && /80 entries checked/.test(checkRun.stdout), (checkRun.stderr || checkRun.stdout).trim());
  const jsonRun = spawnSync(process.execPath, [SCRIPT, '--json'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  let jsonReport = null;
  try { jsonReport = JSON.parse(jsonRun.stdout); } catch (error) { jsonReport = null; }
  check('--json prints the machine-readable audit report',
    jsonRun.status === 0 && jsonReport && Array.isArray(jsonReport.reports)
      && jsonReport.reports.length === ENTRIES.length && Array.isArray(jsonReport.problems)
      && jsonReport.problems.length === 0,
    jsonRun.stderr || (jsonReport ? 'no problems array' : 'not JSON'));
  const tableRun = spawnSync(process.execPath, [SCRIPT, '--table'], { cwd: ROOT, encoding: 'utf8' });
  check('--table prints the Markdown permission table',
    tableRun.status === 0 && /\| Entry \| Kind \| Permissions \|/.test(tableRun.stdout)
      && /\| `audio-note` \| plugin \| media microphone \|/.test(tableRun.stdout)
      && markdownTable(real).split('\n').length === ENTRIES.length + 2);

  const cliRoot = path.join(tmp, 'cli');
  fs.mkdirSync(path.join(cliRoot, 'plugins', 'demo'), { recursive: true });
  fs.writeFileSync(path.join(cliRoot, 'plugins', 'demo', 'aurora-demo.js'), "localStorage.setItem('a', 'b');");
  const cliManifest = path.join(cliRoot, 'plugins', 'manifest.json');
  fs.writeFileSync(cliManifest, JSON.stringify({
    modules: [],
    plugins: [{ name: 'demo', file: 'demo/aurora-demo.js', requires: [], description: 'Fixture.',
      api: 'fixture', csp: {}, permissions: {} }]
  }, null, 2) + '\n');
  const cliEnv = { ...process.env, AURORA_MANIFEST: cliManifest, AURORA_PLUGIN_ROOT: cliRoot };
  const badRun = spawnSync(process.execPath, [SCRIPT, '--check'], { cwd: ROOT, encoding: 'utf8', env: cliEnv });
  check('--check exits 1 and names the undeclared use on a broken fixture',
    badRun.status === 1 && /uses storage local but does not declare it/.test(badRun.stderr),
    (badRun.stderr || badRun.stdout).trim());
  const writeRun = spawnSync(process.execPath, [SCRIPT, '--write'], { cwd: ROOT, encoding: 'utf8', env: cliEnv });
  const written = JSON.parse(fs.readFileSync(cliManifest, 'utf8'));
  check('--write fills the declaration and the audit passes afterwards',
    writeRun.status === 0 && JSON.stringify(written.plugins[0].permissions) === JSON.stringify({ storage: ['local'] }),
    writeRun.stderr || JSON.stringify(written.plugins[0].permissions));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

// --- registry and generated documentation ------------------------------------------------
const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/registry.json'), 'utf8'));
const registryProblems = [];
for (const entry of ENTRIES) {
  const row = registry.entries.find((item) => item.name === entry.name);
  if (!row) { registryProblems.push(entry.name + ': missing from registry'); continue; }
  if (JSON.stringify(row.permissions || {}) !== JSON.stringify(entry.permissions || {})) {
    registryProblems.push(entry.name + ': registry permissions differ from the manifest');
  }
}
check('plugins/registry.json carries the same permissions as the manifest',
  registryProblems.length === 0 && registry.entries.length === ENTRIES.length,
  registryProblems.slice(0, 5).join('; '));

const reference = fs.readFileSync(path.join(ROOT, 'docs/PLUGIN-REFERENCE.md'), 'utf8');
check('the plugin reference table has a generated Permissions column',
  /\| Entry \| Kind \| Additional CSP sources \| Permissions \|/.test(reference)
    && /\| `audio-note` \| plugin \|[^\n]*microphone/.test(reference)
    && /\| `offline` \| plugin \|[^\n]*serviceWorker/.test(reference));
const cspExample = fs.readFileSync(path.join(ROOT, 'examples/csp.html'), 'utf8');
check('examples/csp.html lists permission metadata beside the CSP sources',
  /<th>Permissions<\/th>/.test(cspExample) && /microphone/.test(cspExample) && /serviceWorker/.test(cspExample));

console.log('\n' + ok + '/' + total + ' plugin permission checks pass');
process.exit(ok === total ? 0 : 1);
