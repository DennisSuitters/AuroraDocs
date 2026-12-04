// Draft recovery: the local copy is written after an edit, offered on the next load, restores
// through the sanitiser, can be discarded, and is cleared by a successful save.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { launchBrowser, freshPage } from './helpers/browser.mjs';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + detail : ''));
};

const pageFile = path.join(ROOT, '_drafts-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>drafts</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="host"><p>Start</p></div>
<div id="host2"></div>
<script src="/dist/auroradocs.min.js"></script>
<script>
window.ready = (async function () {
  window.ed = await AuroraDocs.create('#host', {
    iconPath: '/icons/', langPath: '/lang/', save: { url: null },
    drafts: { interval: 200, restore: 'prompt' }
  });
  // Seed a draft for a second editor before it starts, to check restore: 'auto'.
  try {
    localStorage.setItem('auto-draft-key', JSON.stringify({ html: '<p>Auto restored</p>', at: Date.now() }));
  } catch (e) {}
  window.ed2 = await AuroraDocs.create('#host2', {
    iconPath: '/icons/', langPath: '/lang/',
    drafts: { key: 'auto-draft-key', restore: 'auto' }
  });
})();
</script></body></html>`);

const b = await launchBrowser();
const { page: p } = await freshPage(b, { width: 1000, height: 700 });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
let key = '';

try {
  await p.goto(BASE + '/_drafts-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed && window.ed2, null, { timeout: 15000 });

  key = await p.evaluate(() => window.ed._draftKey());
  check('the draft key follows the container id, not the instance counter', key === 'auroradocs:draft:host', key);

  // A host with no id names its draft with data-draft-id or its place in the page, so a class of
  // containers keeps its drafts when the editors are created in a different order on reload.
  const path = await p.evaluate(async () => {
    const mk = (cls, draftId) => {
      const d = document.createElement('div');
      d.className = cls;
      d.innerHTML = '<p>x</p>';
      if (draftId) d.setAttribute('data-draft-id', draftId);
      document.body.appendChild(d);
      return d;
    };
    const base = { drafts: true, iconPath: '/icons/', langPath: '/lang/' };
    const plainHost = mk('draft-path');
    const plain = await AuroraDocs.create(plainHost, base);
    const plainKey = plain._draftKey();
    plain.destroy();
    const namedHost = mk('draft-named', 'invoice-42');
    const named = await AuroraDocs.create(namedHost, base);
    const namedKey = named._draftKey();
    named.destroy();
    // options.id is the most specific name, and data-draft-id beats the element id.
    const bothHost = mk('draft-both', 'attr-key');
    const both = await AuroraDocs.create(bothHost, Object.assign({}, base, { id: 'opt-key' }));
    const bothKey = both._draftKey();
    both.destroy();
    // A named host keeps its key when a same-tag sibling is inserted above it, which is the case
    // a positional key cannot survive and the reason a list of editors names its hosts.
    const sibling = document.createElement('div');
    sibling.className = 'draft-sibling';
    namedHost.parentNode.insertBefore(sibling, namedHost);
    const namedAgain = await AuroraDocs.create(namedHost, base);
    const namedAgainKey = namedAgain._draftKey();
    namedAgain.destroy();
    plainHost.remove();
    namedHost.remove();
    sibling.remove();
    bothHost.remove();
    return { plainKey, namedKey, bothKey, namedAgainKey };
  });
  check('a host with no id keys its draft by its place in the page',
    /^auroradocs:draft:body(:nth-of-type\(\d+\))?>div:nth-of-type\(\d+\)$/.test(path.plainKey || ''), path.plainKey);
  check('data-draft-id names the draft of a host with no id',
    path.namedKey === 'auroradocs:draft:invoice-42', path.namedKey);
  check('options.id names the draft ahead of data-draft-id',
    path.bothKey === 'auroradocs:draft:opt-key', path.bothKey);
  check('data-draft-id keeps its key when a sibling is inserted above the host',
    path.namedAgainKey === 'auroradocs:draft:invoice-42', path.namedAgainKey);

  check('a seeded draft is restored with restore: "auto"',
    /Auto restored/.test(await p.evaluate(() => window.ed2.getHTML())));
  // create() reuses an editor already mounted on a host, so #host2 is freed before the next
  // scenario builds an editor there with different drafts options.
  await p.evaluate(() => window.ed2.destroy());

  // No draft exists yet for the first editor.
  check('no banner appears without a draft', (await p.locator('.aurora-draft').count()) === 0);

  await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<p>Draft text survives</p>');
    ed.afterEdit();
  });
  await p.waitForTimeout(500);   // longer than the 200ms debounce
  const stored = await p.evaluate((k) => localStorage.getItem(k), key);
  check('an edit writes the draft to storage', !!stored && /Draft text survives/.test(stored), String(stored));

  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 15000 });
  await p.waitForSelector('.aurora-draft', { timeout: 3000 });
  check('the next load offers the draft', (await p.locator('.aurora-draft').count()) === 1);
  check('the banner is announced politely',
    (await p.getAttribute('.aurora-draft', 'role')) === 'status');
  check('the banner names the draft and both actions',
    /Unsaved draft/.test(await p.textContent('.aurora-draft')) &&
    (await p.locator('.aurora-draft-restore').count()) === 1 &&
    (await p.locator('.aurora-draft-discard').count()) === 1);

  await p.click('.aurora-draft-restore');
  await p.waitForTimeout(300);
  const restored = await p.evaluate(() => window.ed.getHTML());
  check('Restore puts the draft back', /Draft text survives/.test(restored), restored);
  check('Restore removes the banner', (await p.locator('.aurora-draft').count()) === 0);
  check('a restored draft counts as unsaved work', await p.evaluate(() => window.ed.isDirty()));
  const otherTab = await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<p>Changed in this tab</p>');
    window.dispatchEvent(new StorageEvent('storage', { key: ed._draftKey(), newValue: '{"html":"<p>other</p>","at":1}' }));
    const status = document.querySelector('.aurora-left');
    return status ? status.textContent : '';
  });
  check('a draft written in another tab is reported', /Another tab/.test(otherTab), JSON.stringify(otherTab));

  // Discard clears storage.
  await p.evaluate(() => { const ed = window.ed; ed.setHTML('<p>Second draft</p>'); ed.afterEdit(); });
  await p.waitForTimeout(500);
  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 15000 });
  await p.waitForSelector('.aurora-draft', { timeout: 3000 });
  await p.click('.aurora-draft-discard');
  await p.waitForTimeout(300);
  check('Discard removes the stored draft', (await p.evaluate((k) => localStorage.getItem(k), key)) === null);
  check('Discard removes the banner', (await p.locator('.aurora-draft').count()) === 0);

  // A successful save clears it.
  await p.evaluate(async () => {
    const ed = window.ed;
    ed.setHTML('<p>Saved content</p>');
    ed.afterEdit();
    ed.saveDraft();
    await ed.save();
  });
  check('a successful save clears the draft', await p.evaluate(() => window.ed.draft() === null));

  // The sanitiser runs again on restore, so a tampered draft cannot inject markup.
  await p.evaluate(() => {
    localStorage.setItem('tampered-key', JSON.stringify({ html: '<p onclick="alert(1)">x</p><script>bad()</script>', at: Date.now() }));
  });
  const tampered = await p.evaluate(async () => {
    const ed = await AuroraDocs.create('#host2', { iconPath: '/icons/', langPath: '/lang/', drafts: { key: 'tampered-key', restore: 'auto' } });
    const html = ed.getHTML();
    ed.destroy();
    return html;
  });
  check('a restored draft is sanitised again', !/onclick|<script/i.test(tampered), tampered);

  // The size guard: a copy over maxBytes is refused before it can exhaust the origin's storage.
  const guard = await p.evaluate(async () => {
    const ed = await AuroraDocs.create('#host2', { iconPath: '/icons/', langPath: '/lang/',
      drafts: { key: 'too-big', restore: false, maxBytes: 50 } });
    ed.setHTML('<p>' + 'x'.repeat(300) + '</p>');
    const ok = ed.saveDraft();
    const reason = ed.draftError();
    const stored = localStorage.getItem('too-big');
    const notice = document.body.innerText;
    ed.destroy();   // frees #host2 for the second editor, whose options differ
    const fits = await AuroraDocs.create('#host2', { iconPath: '/icons/', langPath: '/lang/',
      drafts: { key: 'small-enough', restore: false, maxBytes: 10000 } });
    const okSmall = fits.saveDraft();
    const reasonSmall = fits.draftError();
    fits.destroy();
    return { ok, reason, stored, notice, okSmall, reasonSmall };
  });
  check('a draft over maxBytes is refused', guard.ok === false && guard.reason === 'too-large', JSON.stringify(guard).slice(0, 140));
  check('the oversized draft is not written', !guard.stored);
  check('the writer is told the draft was not saved', /larger than the draft limit/.test(guard.notice), guard.notice.slice(0, 160));
  check('a copy under maxBytes still saves and clears the error', guard.okSmall === true && guard.reasonSmall === null);

  // With drafts off, a refused write is not a failure with a reason to report.
  const off = await p.evaluate(async () => {
    const ed = await AuroraDocs.create('#host2', { iconPath: '/icons/', langPath: '/lang/' });
    const ok = ed.saveDraft();
    const reason = ed.draftError();
    ed.destroy();
    return { ok, reason };
  });
  check('saveDraft with drafts off returns false and no failure reason', off.ok === false && off.reason === null, JSON.stringify(off));

  // A full quota is reported distinctly from an oversized document.
  const quota = await p.evaluate(async () => {
    const ed = await AuroraDocs.create('#host2', { iconPath: '/icons/', langPath: '/lang/',
      drafts: { key: 'quota-key', restore: false } });
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); };
    ed.setHTML('<p>quota</p>');
    const ok = ed.saveDraft();
    const reason = ed.draftError();
    const notice = document.body.innerText;
    Storage.prototype.setItem = original;
    ed.destroy();
    return { ok, reason, notice };
  });
  check('a full quota is reported as such', quota.ok === false && quota.reason === 'quota', JSON.stringify(quota).slice(0, 140));
  check('the writer is told storage is full', /browser storage is full/.test(quota.notice), quota.notice.slice(0, 160));

  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} finally {
  try { fs.unlinkSync(pageFile); } catch (e) {}
}

console.log(ok + '/' + total + ' draft checks pass');
await b.close();
process.exit(ok === total ? 0 : 1);
