// Both reference save endpoints must remove the payloads that used to survive the demo's
// regex step. This starts the PHP endpoint and the Node endpoint, posts each payload with
// the same multipart shape editor.save() sends, and reads what was actually written.
import fs from 'fs';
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
  const closed = spawn('php', ['-S', '127.0.0.1:' + closedPort], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, AURORA_DEMO_ENABLED: '' } });
  try {
    await waitFor(() => fetch('http://127.0.0.1:' + closedPort + '/filemanager/save.php'), 'php (disabled)');
    const res = await fetch('http://127.0.0.1:' + closedPort + '/filemanager/save.php');
    const text = await res.text();
    check('php refuses to run without AURORA_DEMO_ENABLED=1', res.status === 403 && /disabled/i.test(text), String(res.status));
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
try {
  // Several workers so the concurrent-save check exercises the same race a real deployment has;
  // the endpoint serialises the check and write with flock, not with the server's threading.
  php = spawn('php', ['-S', '127.0.0.1:' + phpPort], {
    cwd: ROOT, stdio: 'ignore', env: { ...process.env, AURORA_DEMO_ENABLED: '1', PHP_CLI_SERVER_WORKERS: '4' }
  });
  await waitFor(() => fetch('http://127.0.0.1:' + phpPort + '/filemanager/save.php'), 'php');
    for (const [name, html] of Object.entries(PAYLOADS)) {
    const res = await post(phpPort, phpId, html);
    const json = await res.json();
    check('php ' + name + ' answers ok', res.status === 200 && json.ok === true, String(res.status));
    assertClean('php ' + name + ' is sanitised', fs.readFileSync(phpFile, 'utf8'));
  }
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
    for (const base of [phpId, phpId + 't', phpId + 'l']) {
      try { fs.unlinkSync(path.join(ROOT, 'filemanager', 'saved', base + suffix)); } catch (e) {}
    }
  }
}

// ---------- Node endpoint ----------
let node = null;
const nodePort = await freePort();
const nodeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-save-'));
const nodeId = 'adn' + process.pid;
const nodeFile = path.join(nodeDir, nodeId + '.html');
try {
  node = spawn(process.execPath, [path.join(ROOT, 'examples', 'save-endpoint', 'server.mjs')], {
    cwd: ROOT, stdio: 'ignore', env: { ...process.env, PORT: String(nodePort), AURORA_SAVE_DIR: nodeDir }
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
  const nodeSave = (html, headers) => fetch('http://127.0.0.1:' + nodePort + '/save', { method: 'POST', headers: Object.assign({ 'X-Aurora-Markup': 'html' }, headers || {}),
    body: (() => { const form = new FormData(); form.append('content', html); form.append('id', nodeId); return form; })() });
  const nodeStale = await nodeSave('<p>stale</p>', { 'If-Match': '"sha256:deadbeef"' });
  const nodeStaleJson = await nodeStale.json();
  check('node refuses a stale If-Match', nodeStale.status === 412 && nodeStaleJson.error === 'conflict'
    && nodeStaleJson.current === nodeCurrentJson.checksum, JSON.stringify(nodeStaleJson).slice(0, 160));
  const nodeMatching = await nodeSave('<p>matching</p>', { 'If-Match': nodeCurrentJson.checksum });
  const nodeMatchingJson = await nodeMatching.json();
  check('node accepts a matching If-Match and returns the new ETag', nodeMatching.status === 200
    && nodeMatching.headers.get('etag') === '"' + nodeMatchingJson.checksum + '"', String(nodeMatching.status));
  const nodeRace = await Promise.all([
    nodeSave(racePayload('race one'), { 'If-Match': nodeMatchingJson.checksum }),
    nodeSave(racePayload('race two'), { 'If-Match': nodeMatchingJson.checksum })
  ]);
  const nodeStatuses = nodeRace.map((r) => r.status).sort((a, b) => a - b);
  check('node serialises two saves carrying the same If-Match',
    nodeStatuses[0] === 200 && nodeStatuses[1] === 412, nodeStatuses.join(', '));
  const nodeWinner = nodeRace[0].status === 200 ? 'race one' : 'race two';
  check('node keeps the save that won the race',
    new RegExp(nodeWinner).test(fs.readFileSync(nodeFile, 'utf8')), nodeWinner);
  const get = await fetch('http://127.0.0.1:' + nodePort + '/save');
  check('node refuses GET', get.status === 405, String(get.status));
} catch (err) {
  check('node endpoint runs', false, String(err.message || err));
} finally {
  if (node) killed(node);
  try { fs.rmSync(nodeDir, { recursive: true, force: true }); } catch (e) {}
}

console.log(ok + '/' + total + ' save endpoint checks pass');
process.exit(ok === total ? 0 : 1);
