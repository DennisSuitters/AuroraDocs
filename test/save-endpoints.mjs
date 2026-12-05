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

function post(port, id, html, markup, version) {
  const form = new FormData();
  form.append('content', html);
  form.append('id', id);
  const headers = {};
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
  php = spawn('php', ['-S', '127.0.0.1:' + phpPort], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, AURORA_DEMO_ENABLED: '1' } });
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
  const get = await fetch('http://127.0.0.1:' + phpPort + '/filemanager/save.php');
  check('php refuses GET', get.status === 405, String(get.status));
} catch (err) {
  check('php endpoint runs', false, String(err.message || err));
} finally {
  if (php) killed(php);
  try { fs.unlinkSync(phpFile); } catch (e) {}
  try { fs.unlinkSync(path.join(ROOT, 'filemanager', 'saved', phpId + '.markup')); } catch (e) {}
  try { fs.unlinkSync(path.join(ROOT, 'filemanager', 'saved', phpId + '.markup.json')); } catch (e) {}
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
  const badVersion = await fetch('http://127.0.0.1:' + nodePort + '/save', { method: 'POST', headers: { 'X-Aurora-Markup': 'email', 'X-Aurora-Markup-Version': '2' },
    body: (() => { const form = new FormData(); form.append('content', '<p>x</p>'); form.append('id', nodeId); return form; })() });
  check('node rejects an unsupported metadata version', badVersion.status === 400, String(badVersion.status));
  const badNode = await fetch('http://127.0.0.1:' + nodePort + '/save', { method: 'POST', headers: { 'X-Aurora-Markup': 'markdown' },
    body: (() => { const form = new FormData(); form.append('content', '<p>x</p>'); form.append('id', nodeId); return form; })() });
  check('node rejects an unknown markup profile', badNode.status === 400, String(badNode.status));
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
