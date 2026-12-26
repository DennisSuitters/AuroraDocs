// Both reference save endpoints must remove the payloads that used to survive the demo's
// regex step. This starts the PHP endpoint and the Node endpoint, posts each payload with
// the same multipart shape editor.save() sends, and reads what was actually written.
import fs from 'fs';
import crypto from 'crypto';
import os from 'os';
import net from 'net';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

// The four bypasses from SECURITY-NOTES.md, plus markup that must survive.
const PAYLOADS = {
  slashHandler: '<p>ok</p><img/src=x/onerror=alert(1)>',
  quotedJs: '<p>ok</p><a href="javascript:alert(1)">x</a>',
  unquotedJs: '<p>ok</p><a href=javascript:alert(1)>x</a>',
  spaceJs: '<p>ok</p><a href=" javascript:alert(1)">x</a>',
  scriptTag: '<p>ok</p><script>alert(1)</script>',
  keepMarkup: '<p>Hello <strong>world</strong></p>'
};

function post(port, id, html, markup, version, extra) {
  const form = new FormData();
  form.append('content', html);
  form.append('id', id);
  const headers = Object.assign({}, extra || {});
  if (markup) headers['X-Aurora-Markup'] = markup;
  if (version) headers['X-Aurora-Markup-Version'] = version;
  return fetch('http://127.0.0.1:' + port + '/filemanager/save.php', { method: 'POST', body: form, headers });
}

function postExample(port, id, html, headers, csrfField) {
  const form = new FormData();
  form.append('content', html);
  form.append('id', id);
  if (csrfField) form.append('_csrf', csrfField);
  return fetch('http://127.0.0.1:' + port + '/examples/save-php/save.php', {
    method: 'POST', body: form, headers: Object.assign({}, headers || {})
  });
}

async function waitFor(fn, label) {
  for (let i = 0; i < 60; i++) {
    try { await fn(); return true; } catch (e) { await sleep(100); }
  }
  throw new Error('timed out waiting for ' + label);
}

function killed(child) {
  try { child.kill(); } catch (e) {}
}

// A body large enough that the check and the write are visibly separate events: without a
// per-document lock the second request can read the old checksum while the first is still
// sanitising this payload.
const racePayload = (label) => '<p>' + label + '</p><p>filler</p>'.repeat(2000);

function assertClean(name, html) {
  // Look for a real attribute or scheme, not the substring: the browser sanitiser turns
  // <img/src=x/onerror=alert(1)> into src="x/onerror=alert(1)", which only looks alarming.
  const bad = /<script|javascript:|vbscript:|\son[a-z]+\s*=/i.test(html);
  check(name, !bad, bad ? html.slice(0, 120) : 'cleaned');
}

// ---------- PHP endpoint ----------
// The demo endpoints refuse to run unless the operator opts in, so the enabled server below passes
// AURORA_DEMO_ENABLED=1 and the first check proves a server without it answers 403.
if (process.env.AURORA_SKIP_PHP !== '1') {
  const closedPort = await freePort();
  const closed = spawn('php', ['-S', '127.0.0.1:' + closedPort], {
    cwd: ROOT, stdio: 'ignore', env: { ...process.env, AURORA_DEMO_ENABLED: '', AURORA_DEMO_SAVE_PHP: '' }
  });
  try {
    await waitFor(() => fetch('http://127.0.0.1:' + closedPort + '/filemanager/save.php'), 'php (disabled)');
    const res = await fetch('http://127.0.0.1:' + closedPort + '/filemanager/save.php');
    const text = await res.text();
    check('php refuses to run without AURORA_DEMO_ENABLED=1', res.status === 403 && /disabled/i.test(text), String(res.status));
    for (const pathname of ['/examples/save-php/save.php', '/examples/save-php/load.php']) {
      const example = await fetch('http://127.0.0.1:' + closedPort + pathname);
      const exampleText = await example.text();
      check('php ' + pathname + ' refuses to run without AURORA_DEMO_ENABLED=1',
        example.status === 403 && /disabled/i.test(exampleText), String(example.status));
    }
  } catch (err) {
    check('php refuses to run without AURORA_DEMO_ENABLED=1', false, String(err.message || err));
  } finally {
    killed(closed);
  }
}

let php = null;
const phpPort = await freePort();
const phpId = 'adt' + process.pid;
const phpFile = path.join(ROOT, 'filemanager', 'saved', phpId + '.html');
const exampleRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-save-php-'));
const exampleDir = path.join(exampleRoot, 'store');
const exampleId = phpId + 'ex';
const exampleFile = path.join(exampleDir, exampleId + '.html');
try {
  // Several workers so the concurrent-save check exercises the same race a real deployment has;
  // the endpoint serialises the check and write with flock, not with the server's threading.
  php = spawn('php', ['-S', '127.0.0.1:' + phpPort], {
    cwd: ROOT, stdio: 'ignore', env: {
      ...process.env, AURORA_DEMO_ENABLED: '1', AURORA_SAVE_PHP_DIR: exampleDir, PHP_CLI_SERVER_WORKERS: '4'
    }
  });
  await waitFor(() => fetch('http://127.0.0.1:' + phpPort + '/filemanager/save.php'), 'php');
    for (const [name, html] of Object.entries(PAYLOADS)) {
    const res = await post(phpPort, phpId, html);
    const json = await res.json();
    check('php ' + name + ' answers ok', res.status === 200 && json.ok === true, String(res.status));
    assertClean('php ' + name + ' is sanitised', fs.readFileSync(phpFile, 'utf8'));
  }
  const exampleForm = new FormData();
  exampleForm.append('content', '<p>example</p><img src=x onerror=alert(1)>');
  exampleForm.append('id', exampleId);
  const examplePost = await fetch('http://127.0.0.1:' + phpPort + '/examples/save-php/save.php', { method: 'POST', body: exampleForm });
  const examplePostJson = await examplePost.json();
  check('save-php example saves HTML when AURORA_DEMO_ENABLED=1',
    examplePost.status === 200 && examplePostJson.ok === true, String(examplePost.status));
  assertClean('save-php example is sanitised', fs.readFileSync(exampleFile, 'utf8'));
  const exampleLoad = await fetch('http://127.0.0.1:' + phpPort + '/examples/save-php/load.php?id=' + exampleId);
  const exampleLoadJson = await exampleLoad.json();
  check('save-php example loads the saved HTML',
    exampleLoad.status === 200 && exampleLoadJson.ok === true && exampleLoadJson.id === exampleId
      && exampleLoadJson.html === fs.readFileSync(exampleFile, 'utf8'), String(exampleLoad.status));
  const modeOf = (file) => (fs.statSync(file).mode & 0o777).toString(8);
  check('save-php storage folder is owner-only', modeOf(exampleDir) === '700', modeOf(exampleDir));
  check('save-php stored HTML and lock are owner-only',
    modeOf(exampleFile) === '600' && modeOf(path.join(exampleDir, '.lock')) === '600',
    modeOf(exampleFile) + '/' + modeOf(path.join(exampleDir, '.lock')));
  const metaFile = path.join(ROOT, 'filemanager', 'saved', phpId + '.markup.json');
  const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
  check('php writes versioned markup metadata atomically', meta.version === 1 && meta.markup === 'html', JSON.stringify(meta));
  check('php checksums the saved HTML in its sidecar', /^sha256:[0-9a-f]{64}$/.test(meta.checksum || ''), String(meta.checksum));
  const roundTrip = await fetch('http://127.0.0.1:' + phpPort + '/filemanager/save.php?id=' + phpId);
  const roundTripJson = await roundTrip.json();
  check('php returns the saved HTML with its sidecar', roundTrip.status === 200 && roundTripJson.ok === true
    && roundTripJson.html === fs.readFileSync(phpFile, 'utf8') && roundTripJson.markup === 'html'
    && roundTripJson.checksumValid === true, String(roundTrip.status));
  const tamperId = phpId + 't';
  const tamperFile = path.join(ROOT, 'filemanager', 'saved', tamperId + '.html');
  await post(phpPort, tamperId, '<p>tampered</p>');
  fs.writeFileSync(tamperFile, '<p>changed after save</p>');
  const tampered = await fetch('http://127.0.0.1:' + phpPort + '/filemanager/save.php?id=' + tamperId);
  check('php rejects HTML that no longer matches the checksum', tampered.status === 409, String(tampered.status));
  const legacyId = phpId + 'l';
  const legacyHtmlFile = path.join(ROOT, 'filemanager', 'saved', legacyId + '.html');
  const legacyMetaFile = path.join(ROOT, 'filemanager', 'saved', legacyId + '.markup.json');
  fs.writeFileSync(legacyHtmlFile, '<p>legacy</p>');
  fs.writeFileSync(path.join(ROOT, 'filemanager', 'saved', legacyId + '.markup'), 'plain\n');
  const legacy = await fetch('http://127.0.0.1:' + phpPort + '/filemanager/save.php?id=' + legacyId);
  const legacyJson = await legacy.json();
  check('php migrates a legacy sidecar and adds a checksum', legacy.status === 200 && legacyJson.migrated === true
    && legacyJson.markup === 'plain' && /^sha256:/.test(legacyJson.checksum), JSON.stringify(legacyJson).slice(0, 160));
  check('php writes the migrated sidecar back', /^sha256:/.test(JSON.parse(fs.readFileSync(legacyMetaFile, 'utf8')).checksum || ''));
  const badVersion = await post(phpPort, phpId, '<p>x</p>', 'html', '2');
  check('php rejects an unsupported metadata version', badVersion.status === 400, String(badVersion.status));
  const kept = fs.readFileSync(phpFile, 'utf8');
  check('php keeps ordinary markup', /<strong>world<\/strong>/.test(kept), kept.slice(0, 80));
  check('php records the default markup profile', fs.readFileSync(path.join(ROOT, 'filemanager', 'saved', phpId + '.markup'), 'utf8').trim() === 'html');
  const emailRes = await post(phpPort, phpId, '<p><strong>Letter</strong></p>', 'email');
  const emailJson = await emailRes.json();
  check('php records the profile sent in the header', emailJson.markup === 'email'
    && fs.readFileSync(path.join(ROOT, 'filemanager', 'saved', phpId + '.markup'), 'utf8').trim() === 'email', JSON.stringify(emailJson));
  const badRes = await post(phpPort, phpId, '<p>x</p>', 'markdown');
  check('php rejects an unknown markup profile', badRes.status === 400, String(badRes.status));
  const currentRead = await fetch('http://127.0.0.1:' + phpPort + '/filemanager/save.php?id=' + phpId);
  const currentJson = await currentRead.json();
  check('php returns the checksum as an ETag', currentRead.headers.get('etag') === '"' + currentJson.checksum + '"',
    String(currentRead.headers.get('etag')));
  const stale = await post(phpPort, phpId, '<p>stale</p>', 'html', null, { 'If-Match': '"sha256:deadbeef"' });
  const staleJson = await stale.json();
  check('php refuses a stale If-Match', stale.status === 412 && staleJson.error === 'conflict'
    && staleJson.current === currentJson.checksum, JSON.stringify(staleJson).slice(0, 160));
  check('php leaves the document untouched after a conflict',
    fs.readFileSync(phpFile, 'utf8') === currentJson.html);
  const matching = await post(phpPort, phpId, '<p>matching</p>', 'html', null, { 'If-Match': currentJson.checksum });
  const matchingJson = await matching.json();
  check('php accepts a matching If-Match and returns the new ETag', matching.status === 200
    && matching.headers.get('etag') === '"' + matchingJson.checksum + '"', String(matching.status));
  const createId = phpId + 'c';
  const createMissing = await post(phpPort, createId, '<p>created</p>', 'html', null, { 'If-Match': '*' });
  check('php If-Match: * refuses a missing document', createMissing.status === 412, String(createMissing.status));
  const createOnly = await post(phpPort, createId, '<p>created</p>', 'html', null, { 'If-None-Match': '*' });
  check('php If-None-Match: * creates a missing document', createOnly.status === 200, String(createOnly.status));
  const createAgain = await post(phpPort, createId, '<p>again</p>', 'html', null, { 'If-None-Match': '*' });
  check('php If-None-Match: * refuses to replace an existing document', createAgain.status === 412, String(createAgain.status));
  const existingStar = await post(phpPort, createId, '<p>star match</p>', 'html', null, { 'If-Match': '*' });
  check('php If-Match: * accepts an existing document', existingStar.status === 200, String(existingStar.status));
  const phpRace = await Promise.all([
    post(phpPort, phpId, racePayload('race one'), 'html', null, { 'If-Match': matchingJson.checksum }),
    post(phpPort, phpId, racePayload('race two'), 'html', null, { 'If-Match': matchingJson.checksum })
  ]);
  const phpStatuses = phpRace.map((r) => r.status).sort((a, b) => a - b);
  check('php serialises two saves carrying the same If-Match',
    phpStatuses[0] === 200 && phpStatuses[1] === 412, phpStatuses.join(', '));
  const phpWinner = phpRace[0].status === 200 ? 'race one' : 'race two';
  check('php keeps the save that won the race',
    new RegExp(phpWinner).test(fs.readFileSync(phpFile, 'utf8')), phpWinner);
  const get = await fetch('http://127.0.0.1:' + phpPort + '/filemanager/save.php');
  check('php refuses GET', get.status === 405, String(get.status));
} catch (err) {
  check('php endpoint runs', false, String(err.message || err));
} finally {
  if (php) killed(php);
  for (const suffix of ['.html', '.markup', '.markup.json', '.lock']) {
    for (const base of [phpId, phpId + 't', phpId + 'l', phpId + 'c']) {
      try { fs.unlinkSync(path.join(ROOT, 'filemanager', 'saved', base + suffix)); } catch (e) {}
    }
  }
}

// save-php has its own enable flag and its own Origin/CSRF checks.
const flagPort = await freePort();
const flagId = phpId + 'exf';
let flagPhp = null;
try {
  flagPhp = spawn('php', ['-S', '127.0.0.1:' + flagPort], {
    cwd: ROOT, stdio: 'ignore', env: {
      ...process.env, AURORA_DEMO_ENABLED: '', AURORA_DEMO_SAVE_PHP: '1', AURORA_SAVE_PHP_DIR: exampleDir
    }
  });
  await waitFor(() => fetch('http://127.0.0.1:' + flagPort + '/examples/save-php/load.php?id=missing'), 'php save-php flag');
  const other = await fetch('http://127.0.0.1:' + flagPort + '/filemanager/save.php');
  check('AURORA_DEMO_SAVE_PHP=1 leaves filemanager/save.php disabled', other.status === 403, String(other.status));
  const flagSave = await postExample(flagPort, flagId, '<p>flag</p><img src=x onerror=alert(1)>');
  const flagJson = await flagSave.json();
  const flagFile = path.join(exampleDir, flagId + '.html');
  check('AURORA_DEMO_SAVE_PHP=1 enables the save-php save endpoint',
    flagSave.status === 200 && flagJson.ok === true, String(flagSave.status));
  assertClean('save-php flag save is sanitised', fs.readFileSync(flagFile, 'utf8'));
  const flagLoad = await fetch('http://127.0.0.1:' + flagPort + '/examples/save-php/load.php?id=' + flagId);
  const flagLoadJson = await flagLoad.json();
  check('AURORA_DEMO_SAVE_PHP=1 enables the save-php load endpoint',
    flagLoad.status === 200 && flagLoadJson.ok === true && flagLoadJson.html === fs.readFileSync(flagFile, 'utf8'),
    String(flagLoad.status));
  const foreign = await postExample(flagPort, flagId, '<p>foreign</p>', { Origin: 'https://elsewhere.example' });
  check('save-php refuses a foreign Origin', foreign.status === 403, String(foreign.status));
  const crossSite = await postExample(flagPort, flagId, '<p>cross</p>', { 'Sec-Fetch-Site': 'cross-site' });
  check('save-php refuses cross-site Sec-Fetch-Site without Origin', crossSite.status === 403, String(crossSite.status));
  const crossLoad = await fetch('http://127.0.0.1:' + flagPort + '/examples/save-php/load.php?id=' + flagId,
    { headers: { 'Sec-Fetch-Site': 'cross-site' } });
  check('save-php load refuses cross-site Sec-Fetch-Site without Origin', crossLoad.status === 403, String(crossLoad.status));
} catch (err) {
  check('save-php flag endpoint runs', false, String(err.message || err));
} finally {
  if (flagPhp) killed(flagPhp);
}

const exampleCsrfPort = await freePort();
const exampleCsrfId = phpId + 'exc';
let exampleCsrf = null;
try {
  exampleCsrf = spawn('php', ['-S', '127.0.0.1:' + exampleCsrfPort], {
    cwd: ROOT, stdio: 'ignore', env: {
      ...process.env, AURORA_DEMO_ENABLED: '', AURORA_DEMO_SAVE_PHP: '1',
      AURORA_SAVE_PHP_DIR: exampleDir, AURORA_SAVE_CSRF: 'php-php-secret'
    }
  });
  await waitFor(() => fetch('http://127.0.0.1:' + exampleCsrfPort + '/examples/save-php/load.php?id=missing'), 'php save-php csrf');
  const missing = await postExample(exampleCsrfPort, exampleCsrfId, '<p>csrf</p>');
  check('save-php refuses a save without the configured CSRF token', missing.status === 403, String(missing.status));
  const withHeader = await postExample(exampleCsrfPort, exampleCsrfId, '<p>csrf</p>', { 'X-Aurora-CSRF': 'php-php-secret' });
  check('save-php accepts a save with the CSRF header', withHeader.status === 200, String(withHeader.status));
  const withField = await postExample(exampleCsrfPort, exampleCsrfId, '<p>csrf</p>', {}, 'php-php-secret');
  check('save-php accepts a save with the _csrf field', withField.status === 200, String(withField.status));
  const loadWithToken = await fetch('http://127.0.0.1:' + exampleCsrfPort + '/examples/save-php/load.php?id=' + exampleCsrfId);
  check('save-php load needs no CSRF token', loadWithToken.status === 200, String(loadWithToken.status));
} catch (err) {
  check('save-php CSRF endpoint runs', false, String(err.message || err));
} finally {
  if (exampleCsrf) killed(exampleCsrf);
}

const badDirPort = await freePort();
const badDir = path.join(ROOT, 'examples', 'save-php', 'data-should-not-exist');
let badDirPhp = null;
try {
  badDirPhp = spawn('php', ['-S', '127.0.0.1:' + badDirPort], {
    cwd: ROOT, stdio: 'ignore', env: {
      ...process.env, AURORA_DEMO_ENABLED: '', AURORA_DEMO_SAVE_PHP: '1', AURORA_SAVE_PHP_DIR: badDir
    }
  });
  await waitFor(() => fetch('http://127.0.0.1:' + badDirPort + '/examples/save-php/load.php?id=missing'), 'php save-php bad dir');
  const badSave = await postExample(badDirPort, phpId + 'exb', '<p>bad dir</p>');
  const badSaveText = await badSave.text();
  check('save-php refuses a storage directory inside the project root on save',
    badSave.status === 500 && /outside the project root/i.test(badSaveText) && !fs.existsSync(badDir),
    badSave.status + ' ' + badSaveText.slice(0, 180));
  const badLoad = await fetch('http://127.0.0.1:' + badDirPort + '/examples/save-php/load.php?id=missing');
  const badLoadText = await badLoad.text();
  check('save-php refuses a storage directory inside the project root on load',
    badLoad.status === 500 && /outside the project root/i.test(badLoadText), badLoad.status + ' ' + badLoadText.slice(0, 180));
} catch (err) {
  check('save-php bad-directory endpoint runs', false, String(err.message || err));
} finally {
  if (badDirPhp) killed(badDirPhp);
  try { fs.rmSync(badDir, { recursive: true, force: true }); } catch (e) {}
  try { fs.rmSync(exampleRoot, { recursive: true, force: true }); } catch (e) {}
}

// The CSRF guard is opt-in, and a copied demo should not accidentally start without it.
const phpCsrfPort = await freePort();
const phpCsrfId = phpId + 's';
let phpCsrf = null;
try {
  phpCsrf = spawn('php', ['-S', '127.0.0.1:' + phpCsrfPort], {
    cwd: ROOT, stdio: 'ignore', env: {
      ...process.env, AURORA_DEMO_ENABLED: '1', AURORA_SAVE_CSRF: 'php-secret'
    }
  });
  await waitFor(() => fetch('http://127.0.0.1:' + phpCsrfPort + '/filemanager/save.php'), 'php csrf');
  const noToken = await post(phpCsrfPort, phpCsrfId, '<p>csrf</p>');
  check('php refuses a save without the configured CSRF token', noToken.status === 403, String(noToken.status));
  const withToken = await post(phpCsrfPort, phpCsrfId, '<p>csrf</p>', 'html', null, { 'X-Aurora-CSRF': 'php-secret' });
  check('php accepts a save with the configured CSRF token', withToken.status === 200, String(withToken.status));
} catch (err) {
  check('php CSRF endpoint runs', false, String(err.message || err));
} finally {
  if (phpCsrf) killed(phpCsrf);
  for (const suffix of ['.html', '.markup', '.markup.json', '.lock']) {
    try { fs.unlinkSync(path.join(ROOT, 'filemanager', 'saved', phpCsrfId + suffix)); } catch (e) {}
  }
}

// ---------- Node endpoint ----------
let disabledNode = null;
const disabledPort = await freePort();
try {
  disabledNode = spawn(process.execPath, [path.join(ROOT, 'examples', 'save-endpoint', 'server.mjs')], {
    cwd: ROOT, stdio: 'ignore', env: { ...process.env, PORT: String(disabledPort), AURORA_DEMO_ENABLED: '' }
  });
  await waitFor(() => fetch('http://127.0.0.1:' + disabledPort + '/save'), 'node (disabled)');
  const disabled = await fetch('http://127.0.0.1:' + disabledPort + '/save');
  check('node refuses to run without AURORA_DEMO_ENABLED=1', disabled.status === 403, String(disabled.status));
} catch (err) {
  check('node refuses to run without AURORA_DEMO_ENABLED=1', false, String(err.message || err));
} finally {
  if (disabledNode) killed(disabledNode);
}

let node = null;
let node2 = null;
const nodePort = await freePort();
const nodeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-save-'));
const nodeId = 'adn' + process.pid;
const nodeFile = path.join(nodeDir, nodeId + '.html');
try {
  node = spawn(process.execPath, [path.join(ROOT, 'examples', 'save-endpoint', 'server.mjs')], {
    cwd: ROOT, stdio: 'ignore', env: {
      ...process.env, PORT: String(nodePort), AURORA_SAVE_DIR: nodeDir, AURORA_SAVE_DELAY_MS: '0',
      AURORA_DEMO_ENABLED: '1'
    }
  });
  await waitFor(() => fetch('http://127.0.0.1:' + nodePort + '/', { method: 'GET' }), 'node');
  for (const [name, html] of Object.entries(PAYLOADS)) {
    const res = await fetch('http://127.0.0.1:' + nodePort + '/save', { method: 'POST', headers: { 'X-Aurora-Markup': 'email' }, body: (() => {
      const form = new FormData();
      form.append('content', html);
      form.append('id', nodeId);
      return form;
    })() });
    const json = await res.json();
    check('node ' + name + ' answers ok', res.status === 200 && json.ok === true, String(res.status));
    assertClean('node ' + name + ' is sanitised', fs.readFileSync(nodeFile, 'utf8'));
  }
  check('node keeps ordinary markup', /<strong>world<\/strong>/.test(fs.readFileSync(nodeFile, 'utf8')));
  check('node records the markup profile', fs.readFileSync(path.join(nodeDir, nodeId + '.markup'), 'utf8').trim() === 'email');
  const nodeMeta = JSON.parse(fs.readFileSync(path.join(nodeDir, nodeId + '.markup.json'), 'utf8'));
  check('node writes versioned markup metadata', nodeMeta.version === 1 && nodeMeta.markup === 'email', JSON.stringify(nodeMeta));
  check('node checksums the saved HTML in its sidecar', /^sha256:[0-9a-f]{64}$/.test(nodeMeta.checksum || ''), String(nodeMeta.checksum));
  const nodeRound = await fetch('http://127.0.0.1:' + nodePort + '/save?id=' + nodeId);
  const nodeRoundJson = await nodeRound.json();
  check('node returns the saved HTML with its sidecar', nodeRound.status === 200 && nodeRoundJson.ok === true
    && nodeRoundJson.html === fs.readFileSync(nodeFile, 'utf8') && nodeRoundJson.markup === 'email'
    && nodeRoundJson.checksumValid === true, String(nodeRound.status));
  fs.writeFileSync(nodeFile, '<p>tampered</p>');
  const nodeTampered = await fetch('http://127.0.0.1:' + nodePort + '/save?id=' + nodeId);
  check('node rejects HTML that no longer matches the checksum', nodeTampered.status === 409, String(nodeTampered.status));
  fs.writeFileSync(nodeFile, '<p>legacy</p>');
  fs.writeFileSync(path.join(nodeDir, nodeId + '.markup'), 'plain\n');
  fs.unlinkSync(path.join(nodeDir, nodeId + '.markup.json'));
  const nodeLegacy = await fetch('http://127.0.0.1:' + nodePort + '/save?id=' + nodeId);
  const nodeLegacyJson = await nodeLegacy.json();
  check('node migrates a legacy sidecar and adds a checksum', nodeLegacy.status === 200
    && nodeLegacyJson.migrated === true && nodeLegacyJson.markup === 'plain'
    && /^sha256:/.test(nodeLegacyJson.checksum), JSON.stringify(nodeLegacyJson).slice(0, 160));
  check('node writes the migrated sidecar back', /^sha256:/.test(JSON.parse(fs.readFileSync(path.join(nodeDir, nodeId + '.markup.json'), 'utf8')).checksum || ''));
  const badVersion = await fetch('http://127.0.0.1:' + nodePort + '/save', { method: 'POST', headers: { 'X-Aurora-Markup': 'email', 'X-Aurora-Markup-Version': '2' },
    body: (() => { const form = new FormData(); form.append('content', '<p>x</p>'); form.append('id', nodeId); return form; })() });
  check('node rejects an unsupported metadata version', badVersion.status === 400, String(badVersion.status));
  const badNode = await fetch('http://127.0.0.1:' + nodePort + '/save', { method: 'POST', headers: { 'X-Aurora-Markup': 'markdown' },
    body: (() => { const form = new FormData(); form.append('content', '<p>x</p>'); form.append('id', nodeId); return form; })() });
  check('node rejects an unknown markup profile', badNode.status === 400, String(badNode.status));
  const nodeCurrentRead = await fetch('http://127.0.0.1:' + nodePort + '/save?id=' + nodeId);
  const nodeCurrentJson = await nodeCurrentRead.json();
  check('node returns the checksum as an ETag', nodeCurrentRead.headers.get('etag') === '"' + nodeCurrentJson.checksum + '"',
    String(nodeCurrentRead.headers.get('etag')));
  const nodePost = (port, html, headers) => fetch('http://127.0.0.1:' + port + '/save', { method: 'POST', headers: Object.assign({ 'X-Aurora-Markup': 'html' }, headers || {}),
    body: (() => { const form = new FormData(); form.append('content', html); form.append('id', nodeId); return form; })() });
  const nodeSave = (html, headers) => nodePost(nodePort, html, headers);
  const nodeStale = await nodeSave('<p>stale</p>', { 'If-Match': '"sha256:deadbeef"' });
  const nodeStaleJson = await nodeStale.json();
  check('node refuses a stale If-Match', nodeStale.status === 412 && nodeStaleJson.error === 'conflict'
    && nodeStaleJson.current === nodeCurrentJson.checksum, JSON.stringify(nodeStaleJson).slice(0, 160));
  const nodeCreateId = nodeId + 'c';
  const nodePostId = (id, html, headers) => fetch('http://127.0.0.1:' + nodePort + '/save', {
    method: 'POST', headers: Object.assign({ 'X-Aurora-Markup': 'html' }, headers || {}),
    body: (() => { const form = new FormData(); form.append('content', html); form.append('id', id); return form; })()
  });
  const nodeCreateMissing = await nodePostId(nodeCreateId, '<p>created</p>', { 'If-Match': '*' });
  check('node If-Match: * refuses a missing document', nodeCreateMissing.status === 412, String(nodeCreateMissing.status));
  const nodeCreateOnly = await nodePostId(nodeCreateId, '<p>created</p>', { 'If-None-Match': '*' });
  check('node If-None-Match: * creates a missing document', nodeCreateOnly.status === 200, String(nodeCreateOnly.status));
  const nodeCreateAgain = await nodePostId(nodeCreateId, '<p>again</p>', { 'If-None-Match': '*' });
  check('node If-None-Match: * refuses to replace an existing document', nodeCreateAgain.status === 412, String(nodeCreateAgain.status));
  const nodeExistingStar = await nodePostId(nodeCreateId, '<p>star match</p>', { 'If-Match': '*' });
  check('node If-Match: * accepts an existing document', nodeExistingStar.status === 200, String(nodeExistingStar.status));
  // A crashed holder leaves a lock directory behind. Its old mtime is stale, so the next save
  // must recover it rather than waiting forever.
  const staleLock = path.join(nodeDir, '.locks', nodeId + '.lock');
  fs.mkdirSync(staleLock, { recursive: true });
  fs.writeFileSync(path.join(staleLock, 'owner'), 'abandoned', 'utf8');
  const old = new Date(Date.now() - 31_000);
  fs.utimesSync(staleLock, old, old);
  const nodeAfterStale = await nodeSave('<p>after stale lock</p>', { 'If-Match': '*' });
  check('node recovers an abandoned stale lock', nodeAfterStale.status === 200, String(nodeAfterStale.status));
  const nodeAfterStaleJson = await nodeAfterStale.json();
  const nodeMatching = await nodeSave('<p>matching</p>', { 'If-Match': nodeAfterStaleJson.checksum });
  const nodeMatchingJson = await nodeMatching.json();
  check('node accepts a matching If-Match and returns the new ETag', nodeMatching.status === 200
    && nodeMatching.headers.get('etag') === '"' + nodeMatchingJson.checksum + '"', String(nodeMatching.status));
  // A second process on the same save dir, with the delay seam on, so the two saves overlap.
  const nodePort2 = await freePort();
  node2 = spawn(process.execPath, [path.join(ROOT, 'examples', 'save-endpoint', 'server.mjs')], {
    cwd: ROOT, stdio: 'ignore', env: {
      ...process.env, PORT: String(nodePort2), AURORA_SAVE_DIR: nodeDir, AURORA_SAVE_DELAY_MS: '250',
      AURORA_DEMO_ENABLED: '1'
    }
  });
  await waitFor(() => fetch('http://127.0.0.1:' + nodePort2 + '/save'), 'node second process');
  const slow = nodePost(nodePort2, '<p>slow read</p>', { 'If-Match': nodeMatchingJson.checksum });
  await sleep(80);
  const during = await fetch('http://127.0.0.1:' + nodePort + '/save?id=' + nodeId);
  const duringJson = await during.json();
  const duringDigest = 'sha256:' + crypto.createHash('sha256').update(duringJson.html || '', 'utf8').digest('hex');
  check('node GET waits for a save and returns one complete version', during.status === 200
    && duringJson.checksum === duringDigest && during.headers.get('etag') === '"' + duringJson.checksum + '"',
    String(during.status));
  const slowRes = await slow;
  const slowJson = await slowRes.json();
  check('node records the delayed save after the read', slowRes.status === 200 && /^sha256:/.test(slowJson.checksum || ''),
    String(slowRes.status));
  const processRace = await Promise.all([
    nodePost(nodePort, racePayload('process one'), { 'If-Match': slowJson.checksum }),
    nodePost(nodePort2, racePayload('process two'), { 'If-Match': slowJson.checksum })
  ]);
  const processStatuses = processRace.map((r) => r.status).sort((a, b) => a - b);
  check('node serialises the same If-Match across two server processes',
    processStatuses[0] === 200 && processStatuses[1] === 412, processStatuses.join(', '));
  const processWinner = processRace[0].status === 200 ? 'process one' : 'process two';
  check('node keeps the save that won the process race',
    new RegExp(processWinner).test(fs.readFileSync(nodeFile, 'utf8')), processWinner);
  const get = await fetch('http://127.0.0.1:' + nodePort + '/save');
  check('node refuses GET', get.status === 405, String(get.status));
} catch (err) {
  check('node endpoint runs', false, String(err.message || err));
} finally {
  if (node) killed(node);
  if (node2) killed(node2);
  try { fs.rmSync(nodeDir, { recursive: true, force: true }); } catch (e) {}
}

const csrfPort = await freePort();
const csrfDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-save-csrf-'));
let csrfNode = null;
try {
  csrfNode = spawn(process.execPath, [path.join(ROOT, 'examples', 'save-endpoint', 'server.mjs')], {
    cwd: ROOT, stdio: 'ignore', env: {
      ...process.env, PORT: String(csrfPort), AURORA_SAVE_DIR: csrfDir,
      AURORA_DEMO_ENABLED: '1', AURORA_SAVE_CSRF: 'node-secret'
    }
  });
  await waitFor(() => fetch('http://127.0.0.1:' + csrfPort + '/save'), 'node csrf');
  const csrfPost = (headers) => fetch('http://127.0.0.1:' + csrfPort + '/save', {
    method: 'POST', headers: Object.assign({ 'X-Aurora-Markup': 'html' }, headers || {}),
    body: (() => { const form = new FormData(); form.append('content', '<p>csrf</p>'); form.append('id', 'csrf'); return form; })()
  });
  const noToken = await csrfPost();
  check('node refuses a save without the configured CSRF token', noToken.status === 403, String(noToken.status));
  const withToken = await csrfPost({ 'X-Aurora-CSRF': 'node-secret' });
  check('node accepts a save with the configured CSRF token', withToken.status === 200, String(withToken.status));
  const foreign = await csrfPost({ 'X-Aurora-CSRF': 'node-secret', Origin: 'https://elsewhere.example' });
  check('node refuses a foreign Origin', foreign.status === 403, String(foreign.status));
} catch (err) {
  check('node CSRF endpoint runs', false, String(err.message || err));
} finally {
  if (csrfNode) killed(csrfNode);
  try { fs.rmSync(csrfDir, { recursive: true, force: true }); } catch (e) {}
}

console.log(ok + '/' + total + ' save endpoint checks pass');
process.exit(ok === total ? 0 : 1);
