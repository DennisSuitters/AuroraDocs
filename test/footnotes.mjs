import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
// The footnote flow must not open a browser dialog.
let nativeDialogs = 0;
p.on('dialog', d => { nativeDialogs++; d.dismiss(); });
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
const ed = () => window.auroraEditors.top;

await p.evaluate(() => { const e = window.auroraEditors.top; e.setHTML('<p>First paragraph.</p><p>Second paragraph.</p>'); e.focus(); });
// Put the caret at the end of the first paragraph and insert footnote A.
await p.evaluate(() => { const e = window.auroraEditors.top; const t = e.editable.querySelector('p').firstChild; const r = document.createRange(); r.setStart(t, t.length); r.collapse(true); e._setSelectionRange(r); });
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').insert('Source A'));
await p.waitForTimeout(150);
// Put the caret at the end of the second paragraph and insert footnote B.
await p.evaluate(() => { const e = window.auroraEditors.top; const ps = e.editable.querySelectorAll('p'); const t = ps[1].firstChild; const r = document.createRange(); r.setStart(t, t.length); r.collapse(true); e._setSelectionRange(r); });
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').insert('Source B'));
await p.waitForTimeout(150);
let notes = await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').notes());
note('two footnotes are numbered in document order', notes.length === 2 && notes[0].n === 1 && notes[1].n === 2, JSON.stringify(notes));
note('each footnote keeps its own text', notes[0].text === 'Source A' && notes[1].text === 'Source B');

// Add a footnote in the FIRST paragraph AFTER footnote B exists: the numbering must shift.
await p.evaluate(() => { const e = window.auroraEditors.top; const t = e.editable.querySelector('p').firstChild; const r = document.createRange(); r.setStart(t, 0); r.collapse(true); e._setSelectionRange(r); });
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').insert('Earlier note'));
await p.waitForTimeout(200);
notes = await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').notes());
note('a note inserted earlier renumbers the later ones', notes.map(n => n.text).join('|') === 'Earlier note|Source A|Source B', notes.map(n => n.text).join('|'));
const nums = await p.evaluate(() => [...window.auroraEditors.top.editable.querySelectorAll('sup.footnote-ref > a')].map(a => a.textContent));
note('reference numbers in the text are 1, 2, 3', nums.join(',') === '1,2,3', nums.join(','));

// The generated notes section lists them in order, each with a back-link.
const section = await p.evaluate(() => { const s = window.auroraEditors.top.editable.querySelector('section.footnotes'); return s ? [...s.querySelectorAll('li')].map(li => li.textContent.replace('↩','').trim()) : null; });
note('the notes section is generated in order', !!section && section.length === 3 && section[0] === 'Earlier note', JSON.stringify(section));

// Save, reload, and confirm the footnotes and their links survive the round trip.
const saved = await p.evaluate(() => window.auroraEditors.top.getHTML());
note('saved HTML keeps the in-page reference links and targets', /href="#fn-1"/.test(saved) && /id="fn-1"/.test(saved) && /id="fnref-1"/.test(saved), saved.slice(0, 160));
note('saved HTML keeps the note text on the reference', /data-note="Earlier note"/.test(saved));
await p.evaluate((h) => window.auroraEditors.top.setHTML(h), saved);
await p.waitForTimeout(200);
const back = await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').notes().map(n => n.text).join('|'));
note('footnotes survive a reload from saved HTML', back === 'Earlier note|Source A|Source B', back);

// Empty note text is refused, not inserted.
const before = await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').notes().length);
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').insert('   '));
const after = await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').notes().length);
note('an empty note is refused', before === after, before + '->' + after);

// The toolbar button opens the editor's own dialog, not window.prompt.
await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML('<p>Modal paragraph.</p>');
  e.focus();
  const t = e.editable.querySelector('p').firstChild;
  const r = document.createRange();
  r.setStart(t, t.length);
  r.collapse(true);
  e._setSelectionRange(r);
});
await p.evaluate(() => window.auroraEditors.top.runCommand('footnote'));
await p.waitForSelector('dialog[open]');
const modal = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  const head = d.querySelector('.aurora-dialog-head h3');
  const label = d.querySelector('.aurora-dialog-body label');
  const area = d.querySelector('.aurora-dialog-body textarea');
  const buttons = [...d.querySelectorAll('.aurora-dialog-foot button')].map((b) => b.textContent.trim());
  return {
    title: head ? head.textContent.trim() : '',
    label: label ? label.textContent.trim() : '',
    labelFor: label && area ? label.getAttribute('for') === area.id : false,
    textarea: !!area,
    buttons
  };
});
note('the Footnote command opens an editor dialog with a labelled text area',
  modal.title === 'Footnote' && modal.label === 'Footnote text' && modal.labelFor
    && modal.textarea && modal.buttons.join('|') === 'Cancel|Insert footnote',
  JSON.stringify(modal));
await p.click('dialog[open] .aurora-dialog-foot .aurora-primary');
await p.waitForTimeout(60);
const emptyModal = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  const area = d ? d.querySelector('.aurora-dialog-body textarea') : null;
  const error = d ? d.querySelector('.aurora-dialog-body [role="alert"]') : null;
  return {
    open: !!d,
    notes: window.auroraEditors.top.getPlugin('footnotes').notes().length,
    error: error && !error.hidden ? error.textContent.trim() : '',
    invalid: area ? area.getAttribute('aria-invalid') : null,
    focused: !!area && document.activeElement === area
  };
});
note('an empty dialog note shows an error and keeps the dialog open',
  emptyModal.open && emptyModal.notes === 0 && emptyModal.error === 'Type the note text first'
    && emptyModal.invalid === 'true' && emptyModal.focused,
  JSON.stringify(emptyModal));
await p.fill('dialog[open] .aurora-dialog-body textarea', 'Modal note');
await p.click('dialog[open] .aurora-dialog-foot .aurora-primary');
await p.waitForTimeout(350);
const modalResult = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  const n = e.getPlugin('footnotes').notes();
  return {
    open: !!document.querySelector('dialog[open]'),
    note: n.length === 1 ? n[0].text : '',
    paragraph: e.editable.querySelector('p').textContent.trim()
  };
});
note('the dialog inserts the note at the caret and closes',
  !modalResult.open && modalResult.note === 'Modal note'
    && /Modal paragraph\.1$/.test(modalResult.paragraph),
  JSON.stringify(modalResult));
note('the footnote flow opens no browser dialog', nativeDialogs === 0, String(nativeDialogs));
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS footnotes' : 'FAIL footnotes');
await b.close(); process.exit(ok ? 0 : 1);
