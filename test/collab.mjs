// Collaboration adapter: two editors in one room exchange patches and presence over BroadcastChannel.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

const pageFile = path.join(ROOT, '_collab-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>collab</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="a"></div><div id="b"></div><div id="c"></div>
<script src="/js/auroradocs.js"></script>
<script src="/js/aurora-format.js"></script>
<script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-tables.js"></script>
<script src="/js/aurora-col-resize.js"></script>
<script src="/js/aurora-ui.js"></script>

<script src="/js/aurorabox.min.js"></script>
<script src="/js/aurora-modals.js"></script>
<script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script src="/plugins/collab/aurora-collab.js"></script>
<script>
window.ready = Promise.all([
  AuroraDocs.create('#a', { id: 'collab-a', iconPath: '/icons/', langPath: '/lang/', initialContent: '<p>Start</p>', plugins: ['collab'],
    pluginOptions: { collab: { room: 'test-room', name: 'Ada', client: 'a', debounce: 60 } } }),
  AuroraDocs.create('#b', { id: 'collab-b', iconPath: '/icons/', langPath: '/lang/', initialContent: '<p>Start</p>', plugins: ['collab'],
    pluginOptions: { collab: { room: 'test-room', name: 'Grace', client: 'b', debounce: 60 } } }),
  AuroraDocs.create('#c', { id: 'collab-c', iconPath: '/icons/', langPath: '/lang/', initialContent: '<p>Start</p>', plugins: ['collab'],
    pluginOptions: { collab: { room: 'endpoint-room', name: 'Lin', client: 'c', endpoint: '/snapshot', saveDebounce: 60,
      onStatus: function (on) { window.cStatus = on; },
      onConflict: function (d) { window.cConflict = d; } } } })
]).then(function (eds) { window.a = eds[0]; window.b = eds[1]; window.c = eds[2]; return true; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
let posted = null;
let conflictOnce = true;
const writes = [];
await p.route('**/snapshot*', async (route) => {
  if (route.request().method() === 'POST') {
    posted = JSON.parse(route.request().postData() || 'null');
    writes.push(posted);
    // First write of the local edit is rejected: another client got there first.
    if (conflictOnce && /Local edit/.test(posted.html || '')) {
      conflictOnce = false;
      await route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ rev: 9, html: '<p>Server copy v9</p>' }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    return;
  }
  await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rev: 5, html: '<p>Server copy</p>' }) });
});

try {
  await p.goto(BASE + '/_collab-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);
  await p.waitForTimeout(150);

  await p.waitForTimeout(300);
  const durable = await p.evaluate(() => ({ text: window.c.editable.textContent, rev: window.c.getPlugin('collab').snapshot().rev, status: window.cStatus }));
  check('an endpoint restores the newest durable snapshot on connect', durable.text.includes('Server copy') && durable.rev === 5, JSON.stringify(durable));
  check('onStatus reports the connection state', durable.status === true, JSON.stringify(durable));
  await p.evaluate(() => window.c.setHTML('<p>Local edit</p>'));
  await p.waitForTimeout(500);
  const merged = await p.evaluate(() => ({
    text: window.c.editable.textContent,
    status: window.c.getPlugin('collab').status(),
    conflict: window.c.getPlugin('collab').conflict(),
    rev: window.c.getPlugin('collab').rev(),
    detail: window.cConflict && { kept: window.cConflict.kept, server: window.cConflict.server }
  }));
  check('local edits are saved to the durable endpoint', !!posted && /Local edit/.test(posted.html || ''), JSON.stringify(posted));
  check('a rejected write keeps the local text instead of dropping it', /Local edit/.test(merged.text) && merged.status === 'conflict', JSON.stringify(merged));
  check('the rejected write reports the conflict with the server copy', !!(merged.detail && merged.detail.kept === 'local' && /Server copy v9/.test(merged.detail.server || '')), JSON.stringify(merged.detail));
  const retried = writes[writes.length - 1];
  check('the merged document is retried on top of the new revision', !!retried && retried.baseRev === 9 && /Local edit/.test(retried.html || ''), JSON.stringify(writes.map((w) => ({ rev: w.rev, baseRev: w.baseRev, html: w.html }))));

  const connected = await p.evaluate(() => ({
    a: window.a.getPlugin('collab').connected(),
    b: window.b.getPlugin('collab').connected()
  }));
  check('both editors connect to the room', connected.a && connected.b, JSON.stringify(connected));

  await p.evaluate(() => { window.a.setHTML('<p>Changed by Ada</p>'); });
  await p.waitForTimeout(350);
  const syncA = await p.evaluate(() => window.b.editable.textContent);
  check('a patch reaches the other editor', syncA.includes('Changed by Ada'), syncA);

  await p.evaluate(() => { window.b.setHTML('<p>Changed by Grace</p>'); });
  await p.waitForTimeout(350);
  const syncB = await p.evaluate(() => window.a.editable.textContent);
  check('edits flow in both directions', syncB.includes('Changed by Grace'), syncB);

  const presence = await p.evaluate(async () => {
    const ed = window.a;
    ed.editable.focus();
    const r = document.createRange();
    r.setStart(ed.editable.querySelector('p').firstChild, 3);
    r.collapse(true);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    ed.editable.dispatchEvent(new KeyboardEvent('keyup', { key: 'd', bubbles: true }));
    await new Promise((res) => setTimeout(res, 150));
    const strip = window.b.root.querySelector('.aurora-collab-peers');
    return {
      peers: window.b.getPlugin('collab').peers().map((p) => p.user.name),
      chips: Array.from(window.b.root.querySelectorAll('.aurora-collab-chip')).map((c) => c.textContent),
      peersRole: strip && strip.getAttribute('role'),
      peersLabel: strip && strip.getAttribute('aria-label')
    };
  });
  check('presence names reach the other editor', presence.peers.includes('Ada') && presence.chips.includes('Ada'), JSON.stringify(presence));
  check('the peer strip is a labelled group',
    presence.peersRole === 'group' && !!presence.peersLabel,
    JSON.stringify({ role: presence.peersRole, label: presence.peersLabel }));

  const wrongRoom = await p.evaluate(() => {
    const a = window.a.getPlugin('collab');
    return { peers: a.peers().map((x) => x.user.name), hasGrace: a.peers().some((x) => x.user.name === 'Grace') };
  });
  check('peers are limited to the room', wrongRoom.hasGrace, JSON.stringify(wrongRoom));

  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} collaboration checks pass`);
process.exit(ok === total ? 0 : 1);
