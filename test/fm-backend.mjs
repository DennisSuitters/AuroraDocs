// The real backend stack: starts PHP's built-in server and drives
// examples/fm-dialog.html against the actual AuroraFM (vendor/fm.min.js) and its
// fm.php backend (vendor/), including the uploads folder with the sample files.
// run-all.sh runs this only when the php CLI is available; it is skipped otherwise.
// Run from test/run-all.sh (or: node test/fm-backend.mjs).
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const URLBASE = 'http://127.0.0.1:8771';
const API = URLBASE + '/vendor/fm.php';

let ok = true; const note = (n, pass, x = '') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  ' + x : '')); };

// PHP's built-in server on the project root (it serves the pages and runs fm.php).
const server = spawn('php', ['-S', '127.0.0.1:8771', '-t', ROOT], { cwd: ROOT, stdio: 'ignore' });
process.on('exit', () => server.kill());

// Wait for the server to come up.
let up = false;
for (let i = 0; i < 50 && !up; i++) {
  await new Promise(r => setTimeout(r, 200));
  up = await fetch(API + '?action=config').then(r => r.ok).catch(() => false);
}
if (!up) { console.log('FAIL  the PHP server did not come up'); process.exit(1); }
note('php -S answers', up);

// 1. The backend contract: config and list answer with AuroraFM's shapes.
const cfg = await fetch(API + '?action=config').then(r => r.json()).catch(() => null);
note('action=config answers ok:true with a csrf token', !!(cfg && cfg.ok && cfg.csrf), JSON.stringify(cfg && { csrf: !!cfg.csrf }));

const list = await fetch(API + '?action=list').then(r => r.json()).catch(() => null);
const sunrise = list && list.results && list.results.find(f => f.filename === 'sunrise.svg');
note('action=list shows the sample file with its src', !!(sunrise && sunrise.src === '/vendor/uploads/sunrise.svg'), JSON.stringify(list && list.results && list.results.map(f => f.src)));

// 2. End to end: the demo picker lists the real file and hands the asset to the page.
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(URLBASE + '/examples/fm-dialog.html', { waitUntil: 'load' });
await p.click('#open');
await p.waitForSelector('dialog.aurorabox[open] .fm-item', { timeout: 8000 }).catch(() => {});
const shown = await p.evaluate(() => {
  const items = [...document.querySelectorAll('dialog.aurorabox .fm-item')].map(e => e.textContent);
  return { open: !!document.querySelector('dialog.aurorabox[open]'), items, hasSunrise: items.some(t => /sunrise\.svg/.test(t)) };
});
note('the picker opens in the AuroraBox panel', shown.open);
note('the real file list shows sunrise.svg', shown.hasSunrise, JSON.stringify(shown.items));

// Select it and insert: AuroraFM.open() resolves with the asset and the page shows the src.
await p.locator('dialog.aurorabox .fm-item', { hasText: 'sunrise.svg' }).first().click();
await p.click('dialog.aurorabox .fm-insert');
await p.waitForFunction(() => /vendor\/uploads\/sunrise\.svg/.test((document.getElementById('out') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
const out = await p.evaluate(() => (document.getElementById('out') || {}).textContent);
note('the pick resolves with the asset src', /\/vendor\/uploads\/sunrise\.svg/.test(out), out);
await p.waitForFunction(() => !document.querySelector('dialog.aurorabox[open]'), null, { timeout: 5000 }).catch(() => {});
note('the picker closes after insert', await p.evaluate(() => !document.querySelector('dialog.aurorabox[open]')));

// 3. Fullscreen in the stacked manager (Files inside an editor dialog): the picker's own
//    fullscreen control must fill the browser window, not the dialog. On the demo page the
//    dialog shell's transform animation would otherwise become the containing block.
await p.goto(URLBASE + '/index.html', { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });
const fs = await p.evaluate(async () => {
  const ed = window.auroraEditors.top;
  ed.openModal('image', {});
  await new Promise(r => setTimeout(r, 500));
  ed.openFileManager({ mode: 'image', onPick() {} });
  await new Promise(r => setTimeout(r, 1500));
  const btn = document.querySelector('dialog.aurora-dialog[data-modal="filemanager"] .fm-fullbtn');
  if (!btn) return { found: false };
  btn.click();
  await new Promise(r => setTimeout(r, 500));
  const r = document.querySelector('.fm').getBoundingClientRect();
  // Exit fullscreen and close everything this section opened, so the next section
  // starts from a clean editor (closeModals also closes the image dialog).
  document.querySelector('.fm-fullbtn').click();
  await new Promise(r2 => setTimeout(r2, 300));
  ed.closeModals();
  await new Promise(r2 => setTimeout(r2, 400));
  return { found: true, w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y), inner: [innerWidth, innerHeight] };
});
note('stacked fullscreen fills the browser window', fs.found && fs.x === 0 && fs.y === 0 && fs.w === fs.inner[0] && fs.h === fs.inner[1], JSON.stringify(fs));

// 3b. Stacked AuroraBox levels must not tear each other down. The image dialog runs in
//     AuroraBox's first level; the FM's help modal opens a SECOND AuroraBox level on top;
//     closing it fires aurorabox:closed for that level only, and the image dialog's fields
//     must still be there when the file manager itself is closed.
const stack = await p.evaluate(async () => {
  const ed = window.auroraEditors.top;
  ed.openModal('image', {});
  await new Promise(r => setTimeout(r, 500));
  const count = () => {
    const dlg = document.querySelector('dialog.aurorabox[open] .aurora-dialog[data-modal="image"]');
    return dlg ? { fields: dlg.querySelectorAll('input,select,textarea').length, buttons: dlg.querySelectorAll('button').length } : null;
  };
  const before = count();
  ed.openFileManager({ mode: 'image', onPick() {} });
  await new Promise(r => setTimeout(r, 1500));
  // AuroraFM's help modal opens through AuroraBox (a second level above the image dialog).
  const help = [...document.querySelectorAll('dialog.aurora-dialog[data-modal="filemanager"] button')].find(b => /keyboard shortcuts/i.test(b.getAttribute('aria-label') || b.textContent || ''));
  if (help) help.click();
  await new Promise(r => setTimeout(r, 700));
  const helpBox = document.querySelector('dialog.aurorabox .fm-helpbox');
  if (helpBox) (helpBox.querySelector('.fm-helpclose') || helpBox.querySelector('.fm-helpx')).click();
  await new Promise(r => setTimeout(r, 700));
  const afterHelp = count();
  // Close the file manager (its own close button).
  const fmDlg = document.querySelector('dialog.aurora-dialog[data-modal="filemanager"]');
  if (fmDlg) {
    const x = fmDlg.querySelector('.fm-closebtn') || [...fmDlg.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') || '') === 'Close');
    if (x) x.click();
  }
  await new Promise(r => setTimeout(r, 800));
  return {
    before, afterHelp,
    final: count(),
    fmGone: !document.querySelector('dialog.aurora-dialog[data-modal="filemanager"]'),
    helpShown: !!helpBox
  };
});
note('the FM help modal stacks a second AuroraBox level', stack.helpShown);
note('the image dialog survives the stacked help modal', stack.before && stack.afterHelp && stack.before.fields === stack.afterHelp.fields && stack.before.buttons === stack.afterHelp.buttons, JSON.stringify({ before: stack.before, afterHelp: stack.afterHelp }));
note('the image dialog is still intact after the file manager closes', stack.fmGone && stack.final && stack.final.fields === stack.before.fields && stack.final.buttons === stack.before.buttons, JSON.stringify(stack.final));

// 4. fileUploadButton posts to the backend: with a configured token and with the
//    token fetched from the config action (when the page configures none).
const UPFILE = fileURLToPath(new URL('up-e2e.txt', import.meta.url));
writeFileSync(UPFILE, 'uploaded by the fileUploadButton check');
// The CSRF token is session-bound, so read it in the page and build both upload
// buttons there; the files are then set from Node (Playwright's file chooser).
await p.evaluate(() => (async () => {
  const cfg = await fetch('vendor/fm.php?action=config', { credentials: 'same-origin' }).then(r => r.json());
  window.__upResults = {};
  for (const [key, fm] of [['token', { url: 'vendor/fm.php', token: cfg.csrf }], ['auto', { url: 'vendor/fm.php' }]]) {
    const host = document.createElement('div'); host.id = 'probe-up-' + key; document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], fileManager: fm });
    const btn = ed.fileUploadButton('any', function (url, asset) { window.__upResults[key] = { url: url, filename: asset.filename }; });
    host.appendChild(btn);
  }
})());
await p.locator('#probe-up-token input[type=file]').first().setInputFiles(UPFILE);
await p.waitForFunction(k => window.__upResults[k], 'token', { timeout: 15000 });
await p.locator('#probe-up-auto input[type=file]').first().setInputFiles(UPFILE);
await p.waitForFunction(k => window.__upResults[k], 'auto', { timeout: 15000 });
const uploads = await p.evaluate(() => (async () => {
  const out = window.__upResults;
  for (const key of ['token', 'auto']) {
    const host = document.getElementById('probe-up-' + key);
    if (host) { for (const ed of [...host.querySelectorAll('.aurora')]) { try { AuroraDocs.prototype.destroy.call(ed); } catch (e) {} } host.remove(); }
  }
  return out;
})());
note('fileUploadButton uploads with a configured CSRF token', !!(uploads.token && /^\/vendor\/uploads\//.test(uploads.token.url) && uploads.token.filename === 'up-e2e.txt'), JSON.stringify(uploads.token));
note('fileUploadButton fetches the token from config when none is set', !!(uploads.auto && /^\/vendor\/uploads\//.test(uploads.auto.url)), JSON.stringify(uploads.auto));
const uploaded = await fetch(API + '?action=list').then(r => r.json());
note('the uploaded files are in the backend list', !!(uploaded.results && uploaded.results.filter(f => /^up-e2e/.test(f.filename)).length >= 2), JSON.stringify(uploaded.results && uploaded.results.map(f => f.filename)));
note('no page errors', errs.length === 0, errs.join(' | '));
await b.close();

// Leave no runtime artifacts of the check in vendor/ (uploads/ keeps its sample files).
for (const f of ['vendor/uploads/.fm-activity.jsonl', 'vendor/uploads/thumbs', 'vendor/uploads/.staging', 'vendor/uploads/.trash'])
  rmSync(ROOT + '/' + f, { recursive: true, force: true });
if (uploaded.results) for (const f of uploaded.results)
  if (/^up-e2e/.test(f.filename)) rmSync(ROOT + '/vendor/uploads/' + f.filename, { force: true });

console.log(ok ? 'PASS fm.php backend end to end' : 'FAIL fm.php backend');
process.exit(ok ? 0 : 1);
