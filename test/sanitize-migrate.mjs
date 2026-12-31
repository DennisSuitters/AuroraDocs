// The migration command re-sanitises saved documents, reports each change, and updates the
// markup sidecar policy version and checksum. The reference save endpoints write the same policy
// fields into their sidecars.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { POLICY_VERSION, POLICY_HASH } from '../server/render.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'scripts/sanitize-migrate.mjs');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || detail === undefined ? '' : '  ' + String(detail).slice(0, 400)));
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const sha = (text) => 'sha256:' + crypto.createHash('sha256').update(text, 'utf8').digest('hex');

function run(args) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd: ROOT, encoding: 'utf8' });
}
function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}
async function waitFor(url, label) {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(url); await r.arrayBuffer(); return; } catch (err) { await sleep(80); }
  }
  throw new Error('timed out waiting for ' + label);
}
function kill(child) {
  if (!child) return;
  try { child.kill('SIGTERM'); } catch (err) { /* already gone */ }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-sanitize-migrate-'));
try {
  const docHtml = '<p onclick="x" style="color: red; background-image: url(x)">ok</p><script>bad</script>';
  const docFile = path.join(tmp, 'doc.html');
  const docMetaFile = path.join(tmp, 'doc.markup.json');
  fs.writeFileSync(docFile, docHtml);
  fs.writeFileSync(docMetaFile, JSON.stringify({
    version: 1, markup: 'html', saved: '2026-01-01T00:00:00.000Z', checksum: sha(docHtml),
    checksumAlgorithm: 'sha256', policyVersion: 0, policyHash: 'sha256:old'
  }, null, 2) + '\n');

  const letterHtml = '<p>Hello <strong>Ada</strong></p><form action="/send"><input name="n"></form>';
  const letterFile = path.join(tmp, 'letter.html');
  const letterMetaFile = path.join(tmp, 'letter.markup.json');
  fs.writeFileSync(letterFile, letterHtml);
  fs.writeFileSync(letterMetaFile, JSON.stringify({
    version: 1, markup: 'email', saved: '2026-01-02T00:00:00.000Z', checksum: sha(letterHtml),
    checksumAlgorithm: 'sha256', policyVersion: 0, policyHash: 'sha256:old'
  }, null, 2) + '\n');

  const legacyHtml = '<p>ok <mark>hi</mark></p>';
  const legacyFile = path.join(tmp, 'legacy.html');
  const legacyMetaFile = path.join(tmp, 'legacy.markup.json');
  fs.writeFileSync(legacyFile, legacyHtml);
  fs.writeFileSync(path.join(tmp, 'legacy.markup'), 'plain\n');

  // Check mode writes nothing and exits 1 when work is needed.
  const checkRun = run(['--check', '--json', '--dir', tmp]);
  check('check mode exits 1 when updates are needed', checkRun.status === 1, 'status=' + checkRun.status + ' ' + checkRun.stderr);
  let checkJson = null;
  try { checkJson = JSON.parse(checkRun.stdout); } catch (err) { checkJson = null; }
  check('check mode reports every saved document', !!checkJson && checkJson.files.length === 3 && checkJson.changed === 3,
    String(checkRun.stdout).slice(0, 200));
  const docCheck = checkJson && checkJson.files.find((f) => f.id === 'doc');
  check('check mode explains the sanitiser losses', !!docCheck && docCheck.report.changed === true
    && docCheck.report.counts.attributes === 1 && docCheck.report.counts.styles === 1
    && docCheck.report.counts.tags === 1, JSON.stringify(docCheck && docCheck.report));
  check('check mode leaves HTML and sidecars untouched',
    fs.readFileSync(docFile, 'utf8') === docHtml
      && JSON.parse(fs.readFileSync(docMetaFile, 'utf8')).policyVersion === 0
      && !fs.existsSync(legacyMetaFile));

  // Write mode cleans the documents and stamps the current policy and checksum.
  const writeRun = run(['--write', '--json', tmp]);
  check('write mode exits 0', writeRun.status === 0, 'status=' + writeRun.status + ' ' + writeRun.stderr);
  let writeJson = null;
  try { writeJson = JSON.parse(writeRun.stdout); } catch (err) { writeJson = null; }
  check('write mode reports updates', !!writeJson && writeJson.files.every((f) => f.updated === true));
  const cleanDoc = fs.readFileSync(docFile, 'utf8');
  const docMeta = JSON.parse(fs.readFileSync(docMetaFile, 'utf8'));
  check('write mode sanitises HTML', cleanDoc === '<p style="color: red">ok</p>' && !/script|onclick|background-image/.test(cleanDoc), cleanDoc);
  check('write mode stamps policy version, hash and checksum',
    docMeta.policyVersion === POLICY_VERSION && docMeta.policyHash === POLICY_HASH
      && docMeta.checksum === sha(cleanDoc) && docMeta.markup === 'html'
      && docMeta.saved === '2026-01-01T00:00:00.000Z', JSON.stringify(docMeta));
  const cleanLetter = fs.readFileSync(letterFile, 'utf8');
  const letterMeta = JSON.parse(fs.readFileSync(letterMetaFile, 'utf8'));
  check('write mode keeps the saved markup profile and formats it',
    letterMeta.markup === 'email' && /Hello <strong>Ada<\/strong>/.test(cleanLetter)
      && !/<form|<input/.test(cleanLetter) && letterMeta.checksum === sha(cleanLetter), cleanLetter);
  check('write mode creates a sidecar from a legacy profile',
    fs.existsSync(legacyMetaFile) && JSON.parse(fs.readFileSync(legacyMetaFile, 'utf8')).markup === 'plain'
      && fs.readFileSync(legacyFile, 'utf8') === '<p>ok hi</p>', fs.readFileSync(legacyFile, 'utf8'));
  const cleanAgain = run(['--check', '--json', '--dir', tmp]);
  check('a second check exits 0 with nothing to change', cleanAgain.status === 0
    && JSON.parse(cleanAgain.stdout).changed === 0, 'status=' + cleanAgain.status + ' ' + cleanAgain.stdout.slice(0, 160));

  // A tampered checksum is an error unless --force is given.
  const badFile = path.join(tmp, 'bad.html');
  const badMetaFile = path.join(tmp, 'bad.markup.json');
  fs.writeFileSync(badFile, '<p>changed</p>');
  fs.writeFileSync(badMetaFile, JSON.stringify({
    version: 1, markup: 'html', saved: null, checksum: 'sha256:' + '0'.repeat(64),
    checksumAlgorithm: 'sha256', policyVersion: POLICY_VERSION, policyHash: POLICY_HASH
  }, null, 2) + '\n');
  const mismatch = run(['--check', '--json', '--dir', tmp]);
  check('a mismatched checksum exits 2 and reports the file', mismatch.status === 2
    && /checksum/.test(mismatch.stdout), 'status=' + mismatch.status + ' ' + mismatch.stdout.slice(0, 200));
  check('a mismatch leaves the file untouched', fs.readFileSync(badFile, 'utf8') === '<p>changed</p>');
  const forced = run(['--write', '--force', '--json', badFile]);
  check('--force migrates a mismatched checksum', forced.status === 0
    && JSON.parse(fs.readFileSync(badMetaFile, 'utf8')).checksum === sha(fs.readFileSync(badFile, 'utf8')),
    'status=' + forced.status + ' ' + forced.stderr);

  check('conflicting modes exit 2', run(['--check', '--write', tmp]).status === 2);
  check('missing paths exit 2', run([]).status === 2);

  // Reference endpoints write policy fields into their sidecars.
  const nodeDir = path.join(tmp, 'node-save');
  const phpDir = path.join(tmp, 'php-save');
  fs.mkdirSync(nodeDir);
  fs.mkdirSync(phpDir);
  const nodePort = await freePort();
  const phpPort = await freePort();
  const node = spawn(process.execPath, [path.join(ROOT, 'examples/save-endpoint/server.mjs')], {
    cwd: ROOT, stdio: 'ignore', env: { ...process.env, PORT: String(nodePort), AURORA_SAVE_DIR: nodeDir, AURORA_DEMO_ENABLED: '1' }
  });
  const php = spawn('php', ['-S', '127.0.0.1:' + phpPort], {
    cwd: ROOT, stdio: 'ignore', env: { ...process.env, AURORA_DEMO_ENABLED: '1', AURORA_SAVE_PHP_DIR: phpDir }
  });
  try {
    await waitFor('http://127.0.0.1:' + nodePort + '/save', 'node save endpoint');
    await waitFor('http://127.0.0.1:' + phpPort + '/examples/save-php/load.php?id=missing', 'php save endpoint');
    const nodeForm = new FormData();
    nodeForm.append('content', '<p>node</p>');
    nodeForm.append('id', 'node-doc');
    const nodeRes = await fetch('http://127.0.0.1:' + nodePort + '/save', {
      method: 'POST', headers: { 'X-Aurora-Markup': 'html' }, body: nodeForm
    });
    check('Node save endpoint accepts the save', nodeRes.status === 200, String(nodeRes.status));
    const nodeMeta = JSON.parse(fs.readFileSync(path.join(nodeDir, 'node-doc.markup.json'), 'utf8'));
    check('Node save sidecar stores the policy version and hash',
      nodeMeta.policyVersion === POLICY_VERSION && nodeMeta.policyHash === POLICY_HASH, JSON.stringify(nodeMeta));

    const phpForm = new FormData();
    phpForm.append('content', '<p>php</p>');
    phpForm.append('id', 'php-doc');
    const phpRes = await fetch('http://127.0.0.1:' + phpPort + '/examples/save-php/save.php', { method: 'POST', body: phpForm });
    check('save-php endpoint accepts the save', phpRes.status === 200, String(phpRes.status));
    const phpMeta = JSON.parse(fs.readFileSync(path.join(phpDir, 'php-doc.markup.json'), 'utf8'));
    check('save-php sidecar stores the policy version and hash',
      phpMeta.policyVersion === POLICY_VERSION && phpMeta.policyHash === POLICY_HASH, JSON.stringify(phpMeta));

    const fmId = 'admig' + process.pid;
    const fmBase = path.join(ROOT, 'filemanager', 'saved', fmId);
    const fmForm = new FormData();
    fmForm.append('content', '<p>filemanager</p>');
    fmForm.append('id', fmId);
    try {
      const fmRes = await fetch('http://127.0.0.1:' + phpPort + '/filemanager/save.php', { method: 'POST', body: fmForm });
      check('filemanager save endpoint accepts the save', fmRes.status === 200, String(fmRes.status));
      const fmMeta = JSON.parse(fs.readFileSync(fmBase + '.markup.json', 'utf8'));
      check('filemanager save sidecar stores the policy version and hash',
        fmMeta.policyVersion === POLICY_VERSION && fmMeta.policyHash === POLICY_HASH, JSON.stringify(fmMeta));
    } finally {
      for (const suffix of ['.html', '.markup', '.markup.json', '.lock']) {
        try { fs.rmSync(fmBase + suffix, { force: true }); } catch (err) { /* ignore */ }
      }
    }
  } catch (err) {
    check('reference save endpoints write policy sidecars', false, String(err.message || err));
  } finally {
    kill(node);
    kill(php);
  }
} finally {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (err) { /* ignore */ }
}

console.log(ok + '/' + total + ' sanitise migration checks pass');
process.exit(ok === total ? 0 : 1);
