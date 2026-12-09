// save() carries a version token and distinguishes a lost precondition from an ordinary failure.
// The first save seeds ETag from save.etag, the response replaces it, and a 412 raises
// saveconflict/onConflict with the server's current ETag instead of a generic "Save failed".
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const pageFile = path.join(ROOT, '_save-conflict-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>save conflict</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="ajax"><p>Hello conflict</p></div>
<div id="custom"><p>Custom header</p></div>
<div id="reject"><p>Reject me</p></div>
<div id="coalesce"><p>One flight</p></div>
<div id="queue"><p>Queued</p></div>
<div id="panel"><p>Panel local</p></div>
<div id="cross"><p>Cross tab</p></div>
<div id="create"><p>Create only</p></div>
<div id="data"><p>Data save</p></div>
<form id="form" method="post" action="/nowhere"><div id="button"><p>Button body</p></div><textarea name="doc"></textarea><button type="submit" name="send">Send</button></form>
<script src="/js/auroradocs.js"></script><script src="/js/aurora-format.js"></script><script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-tables.js"></script><script src="/js/aurora-col-resize.js"></script><script src="/js/aurora-ui.js"></script>
<script src="/js/aurora-modals.js"></script><script src="/js/aurora-commands.js"></script><script src="/js/aurora-extras.js"></script>
<script>
window.conflictEvents = [];
window.conflictCalls = [];
window.headersCalls = [];
window.buttonSubmit = null;
window.remoteEvents = [];
window.saveEvents = [];
window.panelSaveEvents = [];
document.getElementById('form').addEventListener('submit', function (event) {
  event.preventDefault();
  var field = event.target.querySelector('[name="doc"]');
  var cmsField = event.target.querySelector('[name="cmsdata"]');
  window.buttonSubmit = { value: field ? field.value : null, action: event.submitter ? event.submitter.value : null,
    data: cmsField ? cmsField.value : null };
});
window.ready = Promise.all([
  AuroraDocs.create('#ajax', {
    id: 'conflictA', iconPath: '/icons/', langPath: '/lang/',
    save: {
      url: '/save-conflict', etag: '"v1"',
      headers: function (html, editor) {
        window.headersCalls.push({ html: html, same: editor === window.ajax });
        return { 'X-Test': 'yes' };
      },
      onConflict: function (info, editor) { window.conflictCalls.push({ info: info, same: editor === window.ajax }); }
    }
  }),
  AuroraDocs.create('#custom', {
    id: 'conflictCustom', iconPath: '/icons/', langPath: '/lang/',
    save: { url: '/save-custom', etag: '"initial"', headers: { 'If-Match': '"custom"' } }
  }),
  AuroraDocs.create('#button', {
    id: 'conflictButton', iconPath: '/icons/', langPath: '/lang/',
    save: { submitBy: 'button', field: 'doc', etag: '"button"', dataField: 'cmsdata',
      data: function () { return { 'cms.meta': { slug: 'button-page' } }; } }
  }),
  AuroraDocs.create('#reject', {
    id: 'reject', iconPath: '/icons/', langPath: '/lang/',
    save: { url: '/save-reject', etag: '"r1"' }
  }),
  AuroraDocs.create('#coalesce', {
    id: 'coalesce', iconPath: '/icons/', langPath: '/lang/',
    save: { url: '/save-coalesce', etag: '"c1"' }
  }),
  AuroraDocs.create('#queue', {
    id: 'queue', iconPath: '/icons/', langPath: '/lang/',
    save: { url: '/save-queue', etag: '"q1"' }
  }),
  AuroraDocs.create('#panel', {
    id: 'panel', iconPath: '/icons/', langPath: '/lang/',
    save: { url: '/save-panel', conflictUrl: '/save-panel-current', conflict: 'prompt', etag: '"p1"' }
  }),
  AuroraDocs.create('#cross', {
    id: 'cross', iconPath: '/icons/', langPath: '/lang/',
    save: { url: '/save-cross', crossTab: true, etag: '"x1"' }
  }),
  AuroraDocs.create('#create', {
    id: 'create', iconPath: '/icons/', langPath: '/lang/',
    save: { url: '/save-create', ifNoneMatch: '*', etag: '"unused"' }
  }),
  AuroraDocs.create('#data', {
    id: 'dataSave', iconPath: '/icons/', langPath: '/lang/',
    save: {
      url: '/save-data', etag: '"d1"',
      data: function () { return { 'cms.meta': { slug: 'data-page' } }; }
    }
  })
]).then(function (eds) {
  window.ajax = eds[0];
  window.custom = eds[1];
  window.button = eds[2];
  window.reject = eds[3];
  window.coalesce = eds[4];
  window.queue = eds[5];
  window.panel = eds[6];
  window.cross = eds[7];
  window.create = eds[8];
  window.dataEd = eds[9];
  window.ajax.on('saveconflict', function (event) { window.conflictEvents.push(event); });
  window.cross.on('remotesave', function (event) { window.remoteEvents.push(event); });
  window.reject.on('save', function () { window.saveEvents.push('reject'); });
  window.panel.on('save', function () { window.panelSaveEvents.push('panel'); });
  window.readyEd = true;
  return eds;
});
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1100, height: 800 } });
const p = await ctx.newPage();
const errs = [];
const posts = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('request', (r) => { if (r.method() === 'POST') posts.push(r.url()); });

let conflictSaves = 0;
let customSaves = 0;
let rejectSaves = 0;
let coalesceSaves = 0;
let queueSaves = 0;
let panelSaves = 0;
let panelReloads = 0;
let crossSaves = 0;
let createSaves = 0;
let dataBody = '';
const conflictRequests = [];
const customRequests = [];
const queueRequests = [];
const panelRequests = [];
const createRequests = [];
await p.route('**/save-conflict', async (route) => {
  conflictSaves++;
  conflictRequests.push(route.request().headers());
  if (conflictSaves === 1) {
    return route.fulfill({ status: 200, headers: { 'Content-Type': 'application/json', 'ETag': '"v2"' }, body: '{}' });
  }
  if (conflictSaves === 2) {
    return route.fulfill({ status: 412, headers: { 'Content-Type': 'application/json', 'ETag': '"v3"' }, body: '{"error":"conflict"}' });
  }
  return route.fulfill({ status: 200, headers: { 'Content-Type': 'application/json', 'ETag': '"v5"' }, body: '{}' });
});
await p.route('**/save-custom', async (route) => {
  customSaves++;
  customRequests.push(route.request().headers());
  return route.fulfill({ status: 200, headers: { 'Content-Type': 'application/json', 'ETag': '"v4"' }, body: '{}' });
});
await p.route('**/save-reject', async (route) => {
  rejectSaves++;
  return route.fulfill({
    status: 200, headers: { 'Content-Type': 'application/json', 'ETag': '"bad"' },
    body: '{"ok":false,"error":"Rejected by the receiver"}'
  });
});
await p.route('**/save-coalesce', async (route) => {
  coalesceSaves++;
  await new Promise((resolve) => setTimeout(resolve, 120));
  return route.fulfill({ status: 200, headers: { 'Content-Type': 'application/json', 'ETag': '"co1"' }, body: '{}' });
});
await p.route('**/save-queue', async (route) => {
  queueSaves++;
  queueRequests.push(route.request().headers());
  const n = queueSaves;
  await new Promise((resolve) => setTimeout(resolve, 100));
  return route.fulfill({ status: 200, headers: { 'Content-Type': 'application/json', 'ETag': '"qu' + n + '"' }, body: '{}' });
});
await p.route('**/save-panel-current*', async (route) => {
  panelReloads++;
  return route.fulfill({
    status: 200, headers: { 'Content-Type': 'application/json', 'ETag': '"sp2"' },
    body: '{"ok":true,"html":"<p>Server copy</p>","checksum":"sp2"}'
  });
});
await p.route('**/save-panel', async (route) => {
  panelSaves++;
  panelRequests.push(route.request().headers());
  if (panelSaves === 1 || panelSaves === 2 || panelSaves === 4) {
    return route.fulfill({
      status: 412, headers: { 'Content-Type': 'application/json' },
      body: '{"ok":false,"error":"conflict","current":"sp2"}'
    });
  }
  return route.fulfill({ status: 200, headers: { 'Content-Type': 'application/json', 'ETag': '"sp3"' }, body: '{}' });
});
await p.route('**/save-cross', async (route) => {
  crossSaves++;
  return route.fulfill({ status: 200, headers: { 'Content-Type': 'application/json', 'ETag': '"xc2"' }, body: '{}' });
});
await p.route('**/save-create', async (route) => {
  createSaves++;
  createRequests.push(route.request().headers());
  return route.fulfill({ status: 200, headers: { 'Content-Type': 'application/json', 'ETag': '"new1"' }, body: '{}' });
});
await p.route('**/save-data', async (route) => {
  dataBody = route.request().postData() || '';
  return route.fulfill({ status: 200, headers: { 'Content-Type': 'application/json', 'ETag': '"d2"' }, body: '{}' });
});

try {
  await p.goto(BASE + '/_save-conflict-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.readyEd, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const first = await p.evaluate(async () => {
    await window.ajax.save();
    return { firstETag: window.ajax._saveETag };
  });
  const save1 = await p.evaluate(() => window.headersCalls[0]);
  check('the first save sends the configured ETag', first.firstETag === '"v2"', JSON.stringify(first));
  check('the first request carries If-Match and custom headers',
    conflictRequests[0] && conflictRequests[0]['if-match'] === '"v1"'
      && conflictRequests[0]['x-test'] === 'yes', JSON.stringify(conflictRequests[0]));
  check('save.headers receives the HTML and editor', save1 && /Hello conflict/.test(save1.html) && save1.same === true, JSON.stringify(save1));

  const conflict = await p.evaluate(async () => {
    let error = null;
    try { await window.ajax.save(); } catch (e) { error = e; }
    return {
      status: error && error.status, conflict: error && error.conflict, etag: error && error.etag,
      state: window.ajax._saveState,
      events: window.conflictEvents,
      calls: window.conflictCalls
    };
  });
  check('the retry sends the ETag returned by the first save',
    conflictRequests[1] && conflictRequests[1]['if-match'] === '"v2"', JSON.stringify(conflictRequests[1]));
  check('a 412 is a conflict error, not a generic failure',
    conflict.status === 412 && conflict.conflict === true && conflict.etag === '"v3"' && conflict.state === 'error',
    JSON.stringify(conflict));
  check('saveconflict carries the server ETag and saved HTML',
    conflict.events.length === 1 && conflict.events[0].etag === '"v3"'
      && /Hello conflict/.test(conflict.events[0].html), JSON.stringify(conflict.events));
  check('save.onConflict is called with the editor',
    conflict.calls.length === 1 && conflict.calls[0].info.etag === '"v3"'
      && conflict.calls[0].same === true, JSON.stringify(conflict.calls));

  const afterConflict = await p.evaluate(async () => {
    await window.ajax.save();
    return { etag: window.ajax._saveETag };
  });
  check('a later success replaces the stored version token', afterConflict.etag === '"v5"', JSON.stringify(afterConflict));

  const custom = await p.evaluate(async () => {
    await window.custom.save();
    return { etag: window.custom._saveETag };
  });
  check('a host If-Match wins over save.etag', custom.etag === '"v4"'
    && customRequests[0] && customRequests[0]['if-match'] === '"custom"', JSON.stringify(customRequests[0]));

  const dataSaved = await p.evaluate(async () => {
    await window.dataEd.save();
    return { etag: window.dataEd._saveETag };
  });
  check('save.data sends the CMS data as a JSON field',
    /name="data"/.test(dataBody) && /"cms.meta"/.test(dataBody) && /"slug":"data-page"/.test(dataBody)
      && dataSaved.etag === '"d2"', dataBody.slice(0, 240));

  const button = await p.evaluate(async () => {
    await window.button.save();
    return { submit: window.buttonSubmit, state: window.button._saveState };
  });
  check('the button save path still submits the enclosing form',
    button.submit && /Button body/.test(button.submit.value || '') && button.state === 'saved'
      && (button.submit.action === 'send' || button.submit.action === null),
    JSON.stringify(button));
  check('a button save writes the CMS data into its form field',
    button.submit && /"cms.meta"/.test(button.submit.data || '')
      && /"slug":"button-page"/.test(button.submit.data || ''), JSON.stringify(button.submit));
  check('button saves do not call the save endpoint', customSaves === 1 && conflictSaves === 3,
    'custom=' + customSaves + ' conflict=' + conflictSaves);

  const rejected = await p.evaluate(async () => {
    var ed = window.reject;
    ed.setHTML('<p>Unsaved receiver draft</p>');
    var error = null;
    try { await ed.save(); } catch (e) { error = e; }
    return {
      status: error && error.status, message: error && error.message,
      state: ed._saveState, dirty: ed._dirty, etag: ed._saveETag,
      html: ed.getHTML(), events: window.saveEvents.length
    };
  });
  check('a 2xx response with ok:false rejects and keeps the draft',
    rejected.status === 200 && /Rejected/.test(rejected.message || '') && rejected.state === 'error'
      && rejected.dirty === true && /Unsaved receiver draft/.test(rejected.html)
      && rejected.etag === '"r1"' && rejected.events === 0, JSON.stringify(rejected));

  const coalesced = await p.evaluate(async () => {
    var ed = window.coalesce;
    ed.setHTML('<p>Coalesced</p>');
    var first = ed.save();
    var second = ed.save();
    var same = first === second;
    await Promise.all([first, second]);
    return { same: same, etag: ed._saveETag };
  });
  check('identical saves join one in-flight request', coalesced.same === true && coalesceSaves === 1
    && coalesced.etag === '"co1"', JSON.stringify(coalesced) + ' requests=' + coalesceSaves);

  const queued = await p.evaluate(async () => {
    var ed = window.queue;
    ed.setHTML('<p>First queued</p>');
    var first = ed.save();
    ed.setHTML('<p>Second queued</p>');
    var second = ed.save();
    await first;
    var afterFirst = { dirty: ed._dirty, saved: ed._savedHTML };
    await second;
    return { etag: ed._saveETag, html: ed.getHTML(), afterFirst: afterFirst };
  });
  check('a distinct save queues behind the first and keeps its newer ETag',
    queueSaves === 2 && queueRequests[0]['if-match'] === '"q1"'
      && queueRequests[1]['if-match'] === '"qu1"' && queued.etag === '"qu2"',
    JSON.stringify({ queued: queued, headers: queueRequests }));
  check('the first queued save leaves newer content dirty',
    queued.afterFirst.dirty === true && /First queued/.test(queued.afterFirst.saved),
    JSON.stringify(queued.afterFirst));

  const panelOpen = await p.evaluate(async () => {
    var ed = window.panel;
    ed.setHTML('<p>Panel local one</p>');
    var error = null;
    try { await ed.save(); } catch (e) { error = e; }
    var dialog = document.querySelector('.aurora-save-conflict');
    return {
      status: error && error.status,
      dialog: !!dialog,
      role: dialog && dialog.getAttribute('role'),
      modal: dialog && dialog.getAttribute('aria-modal'),
      buttons: dialog ? Array.from(dialog.querySelectorAll('button')).map((b) => b.textContent) : [],
      focused: dialog && dialog.contains(document.activeElement)
    };
  });
  check('the opt-in conflict panel opens with three labelled actions',
    panelOpen.status === 412 && panelOpen.dialog && panelOpen.role === 'dialog'
      && panelOpen.modal === 'true' && panelOpen.buttons.length === 4 && panelOpen.focused,
    JSON.stringify(panelOpen));

  await p.evaluate(() => document.querySelector('.aurora-save-conflict button').click());
  await p.waitForFunction(() => !document.querySelector('.aurora-save-conflict'));
  const reloaded = await p.evaluate(() => ({
    html: window.panel.getHTML(), dirty: window.panel._dirty,
    etag: window.panel._saveETag, state: window.panel._saveState,
    events: window.panelSaveEvents.length
  }));
  check('Reload current replaces the editor and adopts the server ETag without a save event',
    /Server copy/.test(reloaded.html) && reloaded.dirty === false && reloaded.etag === '"sp2"'
      && reloaded.state === 'saved' && reloaded.events === 0 && panelReloads === 1,
    JSON.stringify(reloaded));

  await p.evaluate(async () => {
    window.panel.setHTML('<p>Panel local two</p>');
    try { await window.panel.save(); } catch (e) { /* panel opened */ }
  });
  await p.evaluate(() => document.querySelectorAll('.aurora-save-conflict button')[1].click());
  await p.waitForFunction(() => window.panel._saveState === 'saved' && !document.querySelector('.aurora-save-conflict'));
  check('Overwrite adopts the current token and saves the local HTML',
    panelRequests[2] && panelRequests[2]['if-match'] === '"sp2"',
    JSON.stringify({ matches: panelRequests.map((h) => h['if-match']), etag: await p.evaluate(() => window.panel._saveETag) }));

  await p.evaluate(async () => {
    window.panel.setHTML('<p>Panel local three</p>');
    try { await window.panel.save(); } catch (e) { /* panel opened */ }
  });
  await p.evaluate(() => document.querySelectorAll('.aurora-save-conflict button')[3].click());
  const kept = await p.evaluate(() => ({
    dialog: !!document.querySelector('.aurora-save-conflict'),
    dirty: window.panel._dirty, html: window.panel.getHTML()
  }));
  check('Keep my draft closes the panel without changing the draft',
    kept.dialog === false && kept.dirty === true && /Panel local three/.test(kept.html), JSON.stringify(kept));

  const cross = await p.evaluate(async () => {
    var external = new BroadcastChannel('auroradocs-save:cross');
    var received = [];
    external.onmessage = function (event) { received.push(event.data); };
    external.postMessage({ type: 'saved', source: 'other-tab', etag: '"remote1"', html: '<p>Remote</p>' });
    await new Promise((resolve) => setTimeout(resolve, 60));
    var afterRemote = window.cross._saveETag;
    await window.cross.save();
    await new Promise((resolve) => setTimeout(resolve, 60));
    external.close();
    return {
      events: window.remoteEvents, localETag: window.cross._saveETag, afterRemote: afterRemote,
      announced: received.filter((item) => item.type === 'saved' && item.etag === '"xc2"')
    };
  });
  check('cross-tab saves emit remotesave without adopting the remote ETag',
    cross.events.length === 1 && cross.events[0].etag === '"remote1"'
      && cross.afterRemote === '"x1"' && cross.localETag === '"xc2"', JSON.stringify(cross));
  check('a successful save announces its ETag to other tabs', cross.announced.length === 1,
    JSON.stringify(cross));

  await p.evaluate(async () => { await window.create.save(); });
  check('create-only saves send If-None-Match and no If-Match',
    createSaves === 1 && createRequests[0]['if-none-match'] === '*'
      && !createRequests[0]['if-match'], JSON.stringify(createRequests));

  check('save traffic reached both endpoints', posts.filter((u) => /save-(conflict|custom)/.test(u)).length === 4,
    posts.join(', '));
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already gone */ }
}

console.log(ok + '/' + total + ' save conflict checks pass');
process.exit(ok === total ? 0 : 1);
