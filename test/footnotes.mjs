import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
const ed = () => window.auroraEditors.top;
const setCaret = (index, atStart) => p.evaluate(({ index, atStart }) => {
  const e = window.auroraEditors.top;
  e.focus();
  const t = e.editable.querySelectorAll('p')[index].firstChild;
  const r = document.createRange();
  r.setStart(t, atStart ? 0 : t.length);
  r.collapse(true);
  e._setSelectionRange(r);
}, { index: index, atStart: !!atStart });
const selectRef = () => p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.focus();
  const a = e.editable.querySelector('sup.footnote-ref > a');
  const r = document.createRange();
  r.selectNodeContents(a);
  r.collapse(true);
  e._setSelectionRange(r);
});

await p.evaluate(() => { const e = window.auroraEditors.top; e.setHTML('<p>First paragraph.</p><p>Second paragraph.</p>'); });
// Insert footnote A at the end of the first paragraph and footnote B at the end of the second.
await setCaret(0);
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').insert('Source A'));
await p.waitForTimeout(150);
await setCaret(1);
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').insert('Source B'));
await p.waitForTimeout(150);
let notes = await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').notes());
note('two footnotes are numbered in document order', notes.length === 2 && notes[0].n === 1 && notes[1].n === 2, JSON.stringify(notes));
note('each footnote keeps its own text', notes[0].text === 'Source A' && notes[1].text === 'Source B');

// Add a footnote in the FIRST paragraph AFTER footnote B exists: the numbering must shift.
await setCaret(0, true);
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').insert('Earlier note'));
await p.waitForTimeout(200);
notes = await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').notes());
note('a note inserted earlier renumbers the later ones', notes.map(n => n.text).join('|') === 'Earlier note|Source A|Source B', notes.map(n => n.text).join('|'));
const refs = await p.evaluate(() => [...window.auroraEditors.top.editable.querySelectorAll('sup.footnote-ref > a')].map(a => ({ n: a.textContent, label: a.getAttribute('aria-label') })));
note('reference numbers are 1, 2, 3 with localized labels', refs.map(r => r.n).join(',') === '1,2,3' && refs[0].label === 'Footnote 1', JSON.stringify(refs));

// The generated notes section lists them in order, each with a back-link, and is not editable.
const section = await p.evaluate(() => {
  const s = window.auroraEditors.top.editable.querySelector('section.footnotes');
  return s ? { editable: s.getAttribute('contenteditable'), items: [...s.querySelectorAll('li')].map(li => li.textContent.replace('↩','').trim()) } : null;
});
note('the notes section is generated in order and protected from editing',
  !!section && section.items.length === 3 && section.items[0] === 'Earlier note' && section.editable === 'false',
  JSON.stringify(section));

const liveHeading = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  const old = e._strings.footnoteHeading;
  e._strings.footnoteHeading = 'Endnotes';
  e.getPlugin('footnotes').renumber();
  const text = e.editable.querySelector('section.footnotes h2').textContent;
  e._strings.footnoteHeading = old;
  e.getPlugin('footnotes').renumber();
  return text;
});
note('the notes heading reads the current string table on renumber', liveHeading === 'Endnotes', liveHeading);

const guard = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  const stale = document.createElement('section');
  stale.className = 'footnotes';
  stale.innerHTML = '<ol><li>Stale list</li></ol>';
  e.editable.appendChild(stale);
  e.getPlugin('footnotes').renumber();
  return {
    sections: e.editable.querySelectorAll('section.footnotes').length,
    stale: /Stale list/.test(e.editable.innerHTML)
  };
});
note('renumber removes every old notes section', guard.sections === 1 && !guard.stale, JSON.stringify(guard));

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

// A footnote insertion is a single undo step.
await p.evaluate(() => window.auroraEditors.top.setHTML('<p>Undo paragraph.</p>'));
await setCaret(0);
const added = await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').insert('Undo note'));
await p.waitForTimeout(50);
await p.evaluate(() => window.auroraEditors.top.undo());
await p.waitForTimeout(80);
const undone = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  return { refs: e.editable.querySelectorAll('sup.footnote-ref').length, section: !!e.editable.querySelector('section.footnotes') };
});
note('footnote insertion undoes in one step', added && undone.refs === 0 && !undone.section, JSON.stringify(undone));

// The toolbar command opens the editor's own dialog.
await p.evaluate(() => window.auroraEditors.top.setHTML('<p>Modal paragraph.</p>'));
await setCaret(0);
await p.evaluate(() => window.auroraEditors.top.runCommand('footnote'));
await p.waitForSelector('dialog[open]');
const modal = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  const head = d.querySelector('.aurora-dialog-head h3');
  const label = d.querySelector('.aurora-dialog-body label');
  const area = d.querySelector('.aurora-dialog-body textarea');
  const hint = d.querySelector('.aurora-dialog-body .aurora-field-hint');
  const buttons = [...d.querySelectorAll('.aurora-dialog-foot button')].map((b) => b.textContent.trim());
  return {
    title: head ? head.textContent.trim() : '',
    label: label ? label.textContent.trim() : '',
    labelFor: label && area ? label.getAttribute('for') === area.id : false,
    textarea: !!area,
    hint: hint ? hint.textContent.trim() : '',
    hintLeft: hint && area ? Math.round(hint.getBoundingClientRect().left - area.getBoundingClientRect().left) : null,
    describedBy: area && hint ? area.getAttribute('aria-describedby') === hint.id : false,
    buttons
  };
});
note('the Footnote command opens an editor dialog with a labelled text area and hint',
  modal.title === 'Footnote' && modal.label === 'Footnote text' && modal.labelFor
    && modal.textarea && modal.buttons.join('|') === 'Cancel|Insert footnote'
    && modal.hint === '500 characters left · Ctrl/Cmd+Enter' && modal.hintLeft === 0 && modal.describedBy,
  JSON.stringify(modal));
await p.click('dialog[open] .aurora-dialog-foot .aurora-primary');
await p.waitForSelector('dialog[open] .aurora-dialog-body [role="alert"]:not([hidden])');
const emptyModal = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  const area = d.querySelector('.aurora-dialog-body textarea');
  const error = d.querySelector('.aurora-dialog-body [role="alert"]');
  return {
    open: !!d,
    notes: window.auroraEditors.top.getPlugin('footnotes').notes().length,
    error: error.textContent.trim(),
    invalid: area.getAttribute('aria-invalid'),
    linkedError: area.getAttribute('aria-errormessage') === error.id,
    focused: document.activeElement === area
  };
});
note('an empty dialog note shows an error and keeps the dialog open',
  emptyModal.open && emptyModal.notes === 0 && emptyModal.error === 'Type the note text first'
    && emptyModal.invalid === 'true' && emptyModal.linkedError && emptyModal.focused,
  JSON.stringify(emptyModal));
await p.fill('dialog[open] .aurora-dialog-body textarea', 'Modal note');
const inputState = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  const area = d.querySelector('.aurora-dialog-body textarea');
  const error = d.querySelector('.aurora-dialog-body [role="alert"]');
  return {
    errorHidden: error.hidden,
    invalid: area.hasAttribute('aria-invalid'),
    linkedError: area.hasAttribute('aria-errormessage'),
    hint: d.querySelector('.aurora-dialog-body .aurora-field-hint').textContent.trim()
  };
});
note('typing clears the error and updates the character count',
  inputState.errorHidden && !inputState.invalid && !inputState.linkedError && /^490 characters left/.test(inputState.hint),
  JSON.stringify(inputState));
await p.keyboard.press('Control+Enter');
await p.waitForFunction(() => {
  const e = window.auroraEditors.top;
  return !document.querySelector('dialog[open]')
    && e.getPlugin('footnotes').notes().length === 1;
}, null, { timeout: 3000 });
const modalResult = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  const n = e.getPlugin('footnotes').notes();
  return {
    note: n[0].text,
    paragraph: e.editable.querySelector('p').textContent.trim()
  };
});
note('the dialog inserts the note at the caret and closes',
  modalResult.note === 'Modal note' && /Modal paragraph\.1$/.test(modalResult.paragraph),
  JSON.stringify(modalResult));

// Caret inside a reference opens that note for editing.
await selectRef();
await p.evaluate(() => window.auroraEditors.top.runCommand('footnote'));
await p.waitForSelector('dialog[open]');
const editModal = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  return {
    title: d.querySelector('.aurora-dialog-head h3').textContent.trim(),
    value: d.querySelector('.aurora-dialog-body textarea').value,
    buttons: [...d.querySelectorAll('.aurora-dialog-foot button')].map((b) => b.textContent.trim())
  };
});
note('the Footnote command edits an existing note in the same dialog',
  editModal.title === 'Edit footnote' && editModal.value === 'Modal note'
    && editModal.buttons.join('|') === 'Cancel|Delete footnote|Save footnote',
  JSON.stringify(editModal));
await p.fill('dialog[open] .aurora-dialog-body textarea', 'Edited note');
await p.click('dialog[open] .aurora-dialog-foot .aurora-primary');
await p.waitForFunction(() => {
  const e = window.auroraEditors.top;
  return !document.querySelector('dialog[open]') && e.getPlugin('footnotes').notes()[0].text === 'Edited note';
}, null, { timeout: 3000 });
const edited = await p.evaluate(() => ({
  notes: window.auroraEditors.top.getPlugin('footnotes').notes(),
  list: window.auroraEditors.top.editable.querySelector('section.footnotes li').textContent.replace('↩','').trim()
}));
note('saving an edit updates both the store and the notes list',
  edited.notes.length === 1 && edited.notes[0].text === 'Edited note' && edited.list === 'Edited note',
  JSON.stringify(edited));

// Right-clicking a reference offers the same edit and remove actions.
const refBox = await p.locator('.aurora-editable sup.footnote-ref > a').boundingBox();
await p.mouse.click(refBox.x + refBox.width / 2, refBox.y + refBox.height / 2, { button: 'right' });
await p.waitForSelector('.aurora-contextmenu');
const menuLabels = await p.evaluate(() => [...document.querySelectorAll('.aurora-contextmenu button')].map((b) => b.textContent.trim()));
note('the reference context menu offers edit and delete', menuLabels.includes('Edit footnote') && menuLabels.includes('Delete footnote'), JSON.stringify(menuLabels));
await p.keyboard.press('Escape');
await p.waitForFunction(() => !document.querySelector('.aurora-contextmenu'), null, { timeout: 3000 });

// Delete from the edit dialog.
await selectRef();
await p.evaluate(() => window.auroraEditors.top.runCommand('footnote'));
await p.waitForSelector('dialog[open]');
await p.click('dialog[open] .aurora-dialog-foot button:has-text("Delete footnote")');
await p.waitForFunction(() => {
  const e = window.auroraEditors.top;
  return !document.querySelector('dialog[open]')
    && e.getPlugin('footnotes').notes().length === 0
    && !e.editable.querySelector('section.footnotes');
}, null, { timeout: 3000 });
const deleted = await p.evaluate(() => ({
  refs: window.auroraEditors.top.editable.querySelectorAll('sup.footnote-ref').length,
  paragraph: window.auroraEditors.top.editable.querySelector('p').textContent.trim()
}));
note('deleting a note removes the reference and the notes list', deleted.refs === 0 && deleted.paragraph === 'Modal paragraph.', JSON.stringify(deleted));

// If no caret is available, keep the dialog open and keep the typed text.
await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML('<p>No caret target.</p>');
  window.getSelection().removeAllRanges();
  e._savedRange = null;
  e.openModal('footnote', { title: 'footnoteInsert' });
});
await p.waitForSelector('dialog[open]');
await p.fill('dialog[open] .aurora-dialog-body textarea', 'Stranded note');
await p.click('dialog[open] .aurora-dialog-foot .aurora-primary');
await p.waitForSelector('dialog[open] .aurora-dialog-body [role="alert"]:not([hidden])');
const stranded = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  return {
    open: !!d,
    error: d.querySelector('.aurora-dialog-body [role="alert"]').textContent.trim(),
    value: d.querySelector('.aurora-dialog-body textarea').value
  };
});
note('a missing caret keeps the dialog open with the note text',
  stranded.open && stranded.value === 'Stranded note' && stranded.error === 'Place the caret in the document first',
  JSON.stringify(stranded));
await p.click('dialog[open] .aurora-dialog-foot .aurora-secondary');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });

// Public API: edit(n) and remove(n) use 1-based indexes and refuse bad ones.
await p.evaluate(() => window.auroraEditors.top.setHTML('<p>API paragraph.</p>'));
await setCaret(0);
await p.evaluate(() => {
  const api = window.auroraEditors.top.getPlugin('footnotes');
  api.insert('API one');
  api.insert('API two');
});
const invalid = await p.evaluate(() => {
  const p = window.auroraEditors.top.getPlugin('footnotes');
  const before = p.notes().map((n) => n.text).join('|');
  const results = {
    edit0: p.edit(0), edit3: p.edit(3), editNeg: p.edit(-1),
    remove0: p.remove(0), remove3: p.remove(3), removeNeg: p.remove(-1)
  };
  return { results, before, after: p.notes().map((n) => n.text).join('|'), open: !!document.querySelector('dialog[open]') };
});
note('invalid footnote indexes are refused without opening a dialog or changing notes',
  Object.values(invalid.results).every((v) => v === false)
    && !invalid.open && invalid.before === 'API one|API two' && invalid.after === invalid.before,
  JSON.stringify(invalid));

const editReturned = await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').edit(2));
await p.waitForSelector('dialog[open]');
const apiModal = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  return { title: d.querySelector('.aurora-dialog-head h3').textContent.trim(), value: d.querySelector('.aurora-dialog-body textarea').value };
});
note('edit(2) opens the dialog for the second note and returns true',
  editReturned === true && apiModal.title === 'Edit footnote' && apiModal.value === 'API two', JSON.stringify(apiModal));
await p.fill('dialog[open] .aurora-dialog-body textarea', 'API two edited');
await p.click('dialog[open] .aurora-dialog-foot .aurora-primary');
await p.waitForFunction(() => {
  const e = window.auroraEditors.top;
  return !document.querySelector('dialog[open]') && e.getPlugin('footnotes').notes()[1].text === 'API two edited';
}, null, { timeout: 3000 });

const removeReturned = await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').remove(1));
const apiAfter = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  return {
    notes: e.getPlugin('footnotes').notes(),
    refs: [...e.editable.querySelectorAll('sup.footnote-ref > a')].map((a) => ({ n: a.textContent, label: a.getAttribute('aria-label') })),
    list: [...e.editable.querySelectorAll('section.footnotes li')].map((li) => li.textContent.replace('↩', '').trim())
  };
});
note('remove(1) removes the first note, returns true and renumbers the rest',
  removeReturned === true && apiAfter.notes.length === 1 && apiAfter.notes[0].n === 1 && apiAfter.notes[0].text === 'API two edited'
    && apiAfter.refs.length === 1 && apiAfter.refs[0].n === '1' && apiAfter.refs[0].label === 'Footnote 1'
    && apiAfter.list.join('|') === 'API two edited',
  JSON.stringify(apiAfter));
// Selected text becomes the note, and the reference replaces the selection.
await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML('<p>Keep selected words here.</p>');
  e.focus();
  const t = e.editable.querySelector('p').firstChild;
  const r = document.createRange();
  r.setStart(t, 5);
  r.setEnd(t, 13);
  e._setSelectionRange(r);
});
await p.evaluate(() => window.auroraEditors.top.runCommand('footnote'));
await p.waitForSelector('dialog[open]');
const selectedModal = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  return {
    value: d.querySelector('.aurora-dialog-body textarea').value,
    hint: d.querySelector('.aurora-dialog-body .aurora-field-hint').textContent.trim()
  };
});
note('selected text prefills the Footnote dialog',
  selectedModal.value === 'selected' && selectedModal.hint === '492 characters left · Ctrl/Cmd+Enter',
  JSON.stringify(selectedModal));
await p.click('dialog[open] .aurora-dialog-foot .aurora-primary');
await p.waitForFunction(() => {
  const e = window.auroraEditors.top;
  return !document.querySelector('dialog[open]') && e.getPlugin('footnotes').notes().length === 1;
}, null, { timeout: 3000 });
const selectedResult = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  return {
    note: e.getPlugin('footnotes').notes()[0].text,
    paragraph: e.editable.querySelector('p').textContent.trim(),
    refs: e.editable.querySelectorAll('sup.footnote-ref').length
  };
});
note('submitting replaces the selected text with the footnote reference',
  selectedResult.note === 'selected' && selectedResult.paragraph === 'Keep 1 words here.' && selectedResult.refs === 1,
  JSON.stringify(selectedResult));
await p.evaluate(() => window.auroraEditors.top.undo());
await p.waitForTimeout(80);
const selectedUndone = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  return {
    paragraph: e.editable.querySelector('p').textContent.trim(),
    refs: e.editable.querySelectorAll('sup.footnote-ref').length,
    section: !!e.editable.querySelector('section.footnotes')
  };
});
note('undo restores the selected text and removes the reference',
  selectedUndone.paragraph === 'Keep selected words here.' && selectedUndone.refs === 0 && !selectedUndone.section,
  JSON.stringify(selectedUndone));
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS footnotes' : 'FAIL footnotes');
await b.close(); process.exit(ok ? 0 : 1);
