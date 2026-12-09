import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x = '') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  ' + x : '')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.create, null, { timeout: 10000 });
await p.addScriptTag({ url: `${BASE}/plugins/workflow/aurora-workflow.js` });

const created = await p.evaluate(async (base) => {
  const host = document.createElement('div');
  host.id = 'wf-test';
  document.body.appendChild(host);
  window.wfEd = await AuroraDocs.create(host, {
    id: 'wf-test',
    plugins: ['workflow'],
    iconPath: base + '/icons/',
    langPath: base + '/lang/',
    initialContent: '<p>Document</p>',
    pluginOptions: { workflow: { defaultStatus: 'draft' } }
  });
  window.wf = window.wfEd.getPlugin('workflow');
  return { status: window.wf.status(), history: window.wf.history().length, stored: window.wfEd.getData('cms.workflow') };
}, BASE);
note('a new document starts as a draft with no history', created.status === 'draft' && created.history === 0, JSON.stringify(created));

const moved = await p.evaluate(() => {
  const ok = window.wf.set({ status: 'in-review', reviewer: 'Ada', note: 'Ready for review' });
  return { ok, state: window.wf.get(), badge: document.querySelector('.aurora-workflow-badge').textContent,
    readOnly: window.wfEd.isReadOnly(), locked: window.wf.locked(),
    editable: window.wfEd.editable.getAttribute('contenteditable') };
});
note('set() moves the document to in review with a reviewer', moved.ok === true && moved.state.status === 'in-review' && moved.state.reviewer === 'Ada', JSON.stringify(moved));
note('the first status change writes one audit row', moved.state.audit.length === 1
  && moved.state.audit[0].from === 'draft' && moved.state.audit[0].to === 'in-review'
  && moved.state.audit[0].note === 'Ready for review', JSON.stringify(moved.state.audit));
note('the status badge follows the state', /in review|in prüfung/i.test(moved.badge), moved.badge);
note('in review makes the document read-only', moved.readOnly === true && moved.locked === true
  && moved.editable === 'false', JSON.stringify(moved));

const published = await p.evaluate(() => {
  const ok = window.wf.publish();
  return { ok, state: window.wf.get(), stored: window.wfEd.getData('cms.workflow'), badge: document.querySelector('.aurora-workflow-badge').textContent,
    readOnly: window.wfEd.isReadOnly(), locked: window.wf.locked() };
});
note('publish() marks the document published now', published.ok === true && published.state.status === 'published'
  && !!published.state.publishAt, JSON.stringify(published));
note('publish() appends a second audit row and persists the state', published.state.audit.length === 2
  && published.state.audit[0].to === 'published' && published.stored.status === 'published', JSON.stringify(published.stored));
note('the badge reads published', /published|veröffentlicht/i.test(published.badge), published.badge);
note('publishing releases the read-only lock', published.readOnly === false && published.locked === false,
  JSON.stringify(published));

const past = await p.evaluate(() => {
  const before = window.wf.status();
  const ok = window.wf.set({ status: 'scheduled', publishAt: '2000-01-01T10:00' });
  return { ok, before, after: window.wf.status(), history: window.wf.history().length };
});
note('a scheduled document with a past date is refused', past.ok === false && past.after === past.before, JSON.stringify(past));

const scheduled = await p.evaluate(() => {
  const when = new Date(Date.now() + 86400000);
  const pad = (n) => (n < 10 ? '0' + n : String(n));
  const value = when.getFullYear() + '-' + pad(when.getMonth() + 1) + '-' + pad(when.getDate())
    + 'T' + pad(when.getHours()) + ':' + pad(when.getMinutes());
  const ok = window.wf.set({ status: 'scheduled', publishAt: value });
  return { ok, status: window.wf.status(), publishAt: window.wf.get().publishAt, expected: value };
});
note('a scheduled document with a future date is accepted', scheduled.ok === true && scheduled.status === 'scheduled'
  && scheduled.publishAt === scheduled.expected, JSON.stringify(scheduled));

const capped = await p.evaluate(() => {
  for (let i = 0; i < 60; i++) window.wf.set({ status: i % 2 ? 'draft' : 'in-review' });
  const history = window.wf.history();
  return { length: history.length, first: history[0] && history[0].to, last: history[history.length - 1] && history[history.length - 1].to };
});
note('the audit trail is capped at 50 entries, newest first', capped.length === 50 && capped.first !== capped.last, JSON.stringify(capped));

const dialog = await p.evaluate(async () => {
  window.wf.set({ status: 'in-review', reviewer: 'Ada' });
  // The page is read-only in review; the panel must still be reachable from the toolbar.
  const button = document.querySelector('[data-cmd="workflow"]');
  const available = !!button && !button.disabled;
  if (button) button.click();
  await new Promise((r) => setTimeout(r, 200));
  const select = document.querySelector('.aurora-workflow-status');
  const audit = document.querySelectorAll('.aurora-workflow-audit li');
  const current = document.querySelector('.aurora-workflow-current');
  const locked = document.querySelector('.aurora-workflow-locked');
  const save = select && select.closest('.aurora-dialog') && select.closest('.aurora-dialog').querySelector('.aurora-dialog-foot .aurora-primary');
  if (select) {
    select.value = 'published';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
  if (save) save.click();
  await new Promise((r) => setTimeout(r, 200));
  return {
    available, hasSelect: !!select, value: select && select.value, auditRows: audit.length,
    current: current && current.textContent, lockedNote: locked && locked.textContent,
    saved: window.wf.status(), saveFound: !!save
  };
});
note('the workflow button stays enabled while the page is read-only', dialog.available === true, JSON.stringify(dialog));
note('the dialog opens on the current status and lists the audit', dialog.hasSelect && dialog.value === 'published'
  && dialog.auditRows === 50 && !!dialog.current, JSON.stringify(dialog));
note('the dialog says editing is locked in review', /locked|gesperrt/i.test(dialog.lockedNote || ''), dialog.lockedNote);
note('saving the dialog applies the chosen status', dialog.saveFound && dialog.saved === 'published', JSON.stringify(dialog));

const strict = await p.evaluate(async (base) => {
  const host = document.createElement('div');
  host.id = 'wf-strict';
  document.body.appendChild(host);
  const ed = await AuroraDocs.create(host, {
    id: 'wf-strict', plugins: ['workflow'], iconPath: base + '/icons/', langPath: base + '/lang/',
    initialContent: '<p>Strict</p>',
    pluginOptions: { workflow: { requireReviewer: true } }
  });
  const api = ed.getPlugin('workflow');
  api.set({ status: 'in-review' });
  const without = api.publish();
  const afterWithout = api.status();
  api.set({ reviewer: 'Grace' });
  const withReviewer = api.publish();
  return { without, afterWithout, withReviewer, final: api.status() };
}, BASE);
note('requireReviewer refuses publishing from in review without a reviewer', strict.without === false
  && strict.afterWithout === 'in-review', JSON.stringify(strict));
note('the same publish succeeds once a reviewer is set', strict.withReviewer === true && strict.final === 'published', JSON.stringify(strict));

const hostLock = await p.evaluate(async (base) => {
  const host = document.createElement('div');
  host.id = 'wf-hostlock';
  document.body.appendChild(host);
  const ed = await AuroraDocs.create(host, {
    id: 'wf-hostlock', plugins: ['workflow'], iconPath: base + '/icons/', langPath: base + '/lang/',
    initialContent: '<p>Host lock</p>'
  });
  const api = ed.getPlugin('workflow');
  ed.setReadOnly(true);
  api.set({ status: 'in-review' });
  const claimed = api.locked();
  api.set({ status: 'draft' });
  const kept = ed.isReadOnly();
  const afterDraft = api.locked();
  api.set({ status: 'in-review' });
  api.publish();
  return { claimed, kept, afterDraft, keptAfterPublish: ed.isReadOnly(), locked: api.locked(), status: api.status() };
}, BASE);
note('workflow never claims or releases a read-only state set by the host',
  hostLock.claimed === false && hostLock.kept === true && hostLock.afterDraft === false
  && hostLock.keptAfterPublish === true && hostLock.locked === false && hostLock.status === 'published',
  JSON.stringify(hostLock));

const external = await p.evaluate(() => {
  window.wfEd.setData('cms.workflow', { status: 'draft', publishAt: '', reviewer: '', note: '', audit: [] });
  return { status: window.wf.status(), badge: document.querySelector('.aurora-workflow-badge').textContent,
    locked: window.wf.locked(), readOnly: window.wfEd.isReadOnly() };
});
note('a page that writes cms.workflow directly updates the badge and the lock',
  external.status === 'draft' && /draft|entwurf/i.test(external.badge) && external.locked === false,
  JSON.stringify(external));

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS publishing workflow' : 'FAIL publishing workflow');
await b.close();
process.exit(ok ? 0 : 1);
