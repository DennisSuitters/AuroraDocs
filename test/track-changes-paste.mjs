// Tracked changes: pasting text inside a deletion inserts it as one tracked <ins> after the deletion run,
// and leaves the deleted text in place. Paste is simulated with a real paste event carrying text.
import { chromium } from 'playwright-core';
const base = process.env.AD_BASE || process.env.AURORA_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (detail ? '  ' + detail : '')); };
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = []; p.on('pageerror', e => errors.push(e.message));
await p.goto(base + '/examples/track-changes.html', { waitUntil: 'load' });
await p.waitForFunction(() => window.editor && window.editor.getHTML, null, { timeout: 15000 });
await p.waitForSelector('.aurora-editable', { timeout: 15000 });
// The example assigns window.track after the editor starts; wait for that, not a fixed delay.
await p.waitForFunction(() => window.track || window.editor, null, { timeout: 15000 });
await p.waitForFunction(() => window.track, null, { timeout: 15000 });
await p.waitForTimeout(50);
const ed0 = await p.evaluate(() => {
  const e = document.querySelector('.aurora-editable');
  return e ? e.innerHTML : null;
});
const ed = ed0;
check('example loads an editable area', !!ed0, ed0 ? '' : 'no .aurora-editable');
// Turn tracking on through the API, then make a deletion: place the caret after "gone" and press Backspace.
// The example reaches the plugin through getPlugin('track-changes') and exposes it as window.track.
await p.evaluate(() => { window.track.setEnabled(true); });
check('tracking is on before the edits', await p.evaluate(() => window.track.enabled() === true));
// Replace the body with known text, so the test controls the document.
await p.evaluate(() => {
  const editable = document.querySelector('.aurora-editable');
  editable.innerHTML = '<p id="target">keep gone here</p>';
  editable.focus();
});
// Caret after "gone", then Backspace 4 times to delete "gone" as a tracked deletion.
await p.evaluate(() => {
  const t = document.getElementById('target').firstChild;
  const range = document.createRange();
  range.setStart(t, 'keep gone'.length);
  range.collapse(true);
  const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
});
for (let i = 0; i < 4; i++) await p.keyboard.press('Backspace');
await p.waitForTimeout(150);
const afterDelete = await p.evaluate(() => document.querySelector('.aurora-editable').innerHTML);
console.log('  state after deletion: ' + afterDelete);
check('deletion is tracked as <del>', /<del[^>]*>[^<]*gone[^<]*<\/del>/.test(afterDelete), afterDelete.slice(0, 160));
// Put the caret inside the deletion, then paste.
await p.evaluate(() => {
  const del = document.querySelector('.aurora-editable del');
  const text = del.firstChild;
  const range = document.createRange();
  range.setStart(text, 2); range.collapse(true);
  const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
});
await p.evaluate(() => {
  const dt = new DataTransfer();
  dt.setData('text/plain', 'PASTED');
  const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
  document.querySelector('.aurora-editable').dispatchEvent(ev);
});
await p.waitForTimeout(150);
const afterPaste = await p.evaluate(() => document.querySelector('.aurora-editable').innerHTML);
console.log('  state after paste: ' + afterPaste);
check('pasted text is inserted as a tracked <ins>', /<ins[^>]*>[^<]*PASTED[^<]*<\/ins>/.test(afterPaste), afterPaste.slice(0, 220));
check('the deleted text is still present in <del>', /<del[^>]*>[^<]*gone[^<]*<\/del>/.test(afterPaste));
check('the pasted text is not inside the <del>', !/<del[^>]*>[^<]*PASTED/.test(afterPaste));
check('no page errors', errors.length === 0, errors.join(' | '));
await b.close();
const ok = results.every(Boolean);
console.log(ok ? 'TRACKED PASTE CHECK PASSED (' + results.length + ')' : 'TRACKED PASTE CHECK FAILED');
process.exit(ok ? 0 : 1);
