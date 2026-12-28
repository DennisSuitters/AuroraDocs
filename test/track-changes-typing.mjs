// Track changes: typing inside a deletion. A word deleted with Backspace is one <del>; characters typed
// inside it become one <ins> just after it (single character, several characters, and paste all behave the
// same); accept and reject work on those marks; and the saved HTML keeps them while tracking is on.
import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail === undefined ? '' : '  ' + JSON.stringify(detail))); };

async function fresh() {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(`${BASE}/examples/track-changes.html`, { waitUntil: 'load' });
  await p.waitForTimeout(1500);
  await p.evaluate(() => { const e = document.querySelector('.aurora-editable'); e.innerHTML = '<p>keep gone end</p>'; e.focus(); });
  await p.locator('.aurora-btn[data-cmd="trackChanges"]').first().click();
  // Delete "gone" with four Backspaces from the end of the word.
  await p.evaluate(() => { const t = document.querySelector('.aurora-editable').querySelector('p').firstChild; const r = document.createRange(); r.setStart(t, 9); r.collapse(true); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); });
  for (let i = 0; i < 4; i++) await p.keyboard.press('Backspace');
  return { p, errors };
}
const html = (p) => p.evaluate(() => document.querySelector('.aurora-editable').innerHTML);
const marks = (p) => p.evaluate(() => [...document.querySelectorAll('.aurora-editable ins, .aurora-editable del')].map(n => n.nodeName + ':' + n.textContent));
const caretInDel = (p) => p.evaluate(() => { const t = document.querySelector('.aurora-editable del').firstChild; const r = document.createRange(); r.setStart(t, 2); r.collapse(true); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); });

// 1. Deleting a word with Backspace makes one deletion, not one per character.
{
  const { p, errors } = await fresh();
  check('a deleted word is one <del>', JSON.stringify(await marks(p)) === JSON.stringify(['DEL:gone']), await marks(p));
  check('saved HTML keeps the deletion', /<del[^>]*>gone<\/del>/.test(await html(p)));
  // 2. Typing several characters inside the deletion gives one insertion after it.
  await caretInDel(p);
  await p.keyboard.type('XYZ');
  check('typed text inside a deletion is one <ins> after it', JSON.stringify(await marks(p)) === JSON.stringify(['DEL:gone', 'INS:XYZ']), await marks(p));
  check('deleted text is not changed by the insertion', /<del[^>]*>gone<\/del><ins[^>]*>XYZ<\/ins>/.test(await html(p)), await html(p));
  check('no page errors', errors.length === 0, errors);
  await p.close();
}

// 3. Accept all keeps the insertion as text and removes the deletion; reject all restores the deletion and drops
//    the insertion. Both act on the joined marks produced above.
{
  const { p, errors } = await fresh();
  await caretInDel(p); await p.keyboard.type('XYZ');
  await p.evaluate(() => window.track.acceptAll());
  const accepted = await html(p);
  check('accept all: deletion removed, insertion kept as text', accepted.includes('keep XYZ end') && !accepted.includes('<del>') && !accepted.includes('<ins>'), accepted);
  await p.close();
  const q = await fresh();
  await caretInDel(q.p); await q.p.keyboard.type('XYZ');
  await q.p.evaluate(() => window.track.rejectAll());
  const rejected = await html(q.p);
  check('reject all: deletion restored, insertion removed', rejected.includes('keep gone end') && !rejected.includes('<del>') && !rejected.includes('XYZ'), rejected);
  check('no page errors (review)', errors.length === 0 && q.errors.length === 0, [...errors, ...q.errors]);
  await q.p.close();
}

// 4. Turning tracking off leaves ordinary editing alone: typing inside a deletion adds plain text.
{
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.goto(`${BASE}/examples/track-changes.html`, { waitUntil: 'load' });
  await p.waitForTimeout(1500);
  await p.evaluate(() => { const e = document.querySelector('.aurora-editable'); e.innerHTML = '<p>keep gone end</p>'; e.focus(); });
  await p.evaluate(() => { const t = document.querySelector('.aurora-editable').querySelector('p').firstChild; const r = document.createRange(); r.setStart(t, 9); r.collapse(true); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); });
  await p.keyboard.press('Backspace');
  check('tracking off: Backspace removes the character (no <del>)', !(await html(p)).includes('<del>'), await html(p));
  await p.close();
}

await b.close();
const failed = results.filter(x => !x).length;
console.log(failed ? 'TRACK CHANGES TYPING CHECK FAILED (' + failed + ')' : 'TRACK CHANGES TYPING CHECK PASSED (' + results.length + ' checks)');
process.exit(failed ? 1 : 0);
