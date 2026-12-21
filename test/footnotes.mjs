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
const ns = await p.evaluate(() => window.auroraEditors.top.ns);
const saved = await p.evaluate(() => window.auroraEditors.top.getHTML());
note('saved HTML keeps the namespaced in-page reference links and targets',
  saved.includes('href="#' + ns + '-fn-1"') && saved.includes('id="' + ns + '-fn-1"') && saved.includes('id="' + ns + '-fnref-1"'),
  saved.slice(0, 200));
note('saved HTML keeps the note text on the reference', /data-note="Earlier note"/.test(saved));
await p.evaluate((h) => window.auroraEditors.top.setHTML(h), saved);
await p.waitForTimeout(200);
const back = await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').notes().map(n => n.text).join('|'));
note('footnotes survive a reload from saved HTML', back === 'Earlier note|Source A|Source B', back);
const sanitized = await p.evaluate((h) => window.auroraEditors.top.sanitize(h), saved);
note('the sanitizer keeps the notes section and footnote labels',
  /<section class="footnotes"/.test(sanitized) && /aria-label="Footnote 1"/.test(sanitized)
    && /data-note="Earlier note"/.test(sanitized), sanitized.slice(0, 240));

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
    describedBy: (area.getAttribute('aria-describedby') || '').split(/\s+/),
    hintId: d.querySelector('.aurora-field-hint').id,
    errorId: error.id,
    focused: document.activeElement === area
  };
});
note('an empty dialog note shows an error and keeps the dialog open',
  emptyModal.open && emptyModal.notes === 0 && emptyModal.error === 'Type the note text first'
    && emptyModal.invalid === 'true' && emptyModal.linkedError && emptyModal.focused
    && emptyModal.describedBy.includes(emptyModal.hintId) && emptyModal.describedBy.includes(emptyModal.errorId),
  JSON.stringify(emptyModal));
await p.fill('dialog[open] .aurora-dialog-body textarea', 'Modal note');
const inputState = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  const area = d.querySelector('.aurora-dialog-body textarea');
  const error = d.querySelector('.aurora-dialog-body [role="alert"]');
  const hint = d.querySelector('.aurora-dialog-body .aurora-field-hint');
  return {
    errorHidden: error.hidden,
    invalid: area.hasAttribute('aria-invalid'),
    linkedError: area.hasAttribute('aria-errormessage'),
    describedBy: (area.getAttribute('aria-describedby') || '').split(/\s+/),
    hintId: hint.id,
    errorId: error.id,
    hint: hint.textContent.trim()
  };
});
note('typing clears the error and updates the character count',
  inputState.errorHidden && !inputState.invalid && !inputState.linkedError
    && inputState.describedBy.length === 1 && inputState.describedBy[0] === inputState.hintId
    && !inputState.describedBy.includes(inputState.errorId) && /^490 characters left/.test(inputState.hint),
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
  editModal.title === 'Edit footnote 1' && editModal.value === 'Modal note'
    && editModal.buttons.join('|') === 'Cancel|Previous|Next|Delete footnote|Save footnote',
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
  editReturned === true && apiModal.title === 'Edit footnote 2' && apiModal.value === 'API two', JSON.stringify(apiModal));
await p.fill('dialog[open] .aurora-dialog-body textarea', 'API two edited');
await p.click('dialog[open] .aurora-dialog-foot .aurora-primary');
await p.waitForFunction(() => {
  const e = window.auroraEditors.top;
  return !document.querySelector('dialog[open]') && e.getPlugin('footnotes').notes()[1].text === 'API two edited';
}, null, { timeout: 3000 });

// Previous and Next move between notes in the same dialog, and an unchanged save adds no undo step.
const noopBefore = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.getPlugin('footnotes').edit(1);
  return e._history.length;
});
await p.waitForSelector('dialog[open]');
await p.click('dialog[open] .aurora-dialog-foot .aurora-primary');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });
const noopAfter = await p.evaluate(() => window.auroraEditors.top._history.length);
note('saving a note without changes adds no undo step', noopAfter === noopBefore, noopBefore + '->' + noopAfter);
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').edit(1));
await p.waitForSelector('dialog[open]');
const navStart = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  const btns = [...d.querySelectorAll('.aurora-dialog-foot button')];
  const by = (txt) => btns.find((b) => b.textContent.trim() === txt);
  return {
    title: d.querySelector('.aurora-dialog-head h3').textContent.trim(),
    prevDisabled: by('Previous').disabled, nextDisabled: by('Next').disabled
  };
});
await p.click('dialog[open] .aurora-dialog-foot button:has-text("Next")');
const navNext = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  const btns = [...d.querySelectorAll('.aurora-dialog-foot button')];
  const by = (txt) => btns.find((b) => b.textContent.trim() === txt);
  const live = d.querySelector('.aurora-sr-only');
  return {
    title: d.querySelector('.aurora-dialog-head h3').textContent.trim(),
    value: d.querySelector('.aurora-dialog-body textarea').value,
    prevDisabled: by('Previous').disabled, nextDisabled: by('Next').disabled,
    live: live ? live.textContent.trim() : '',
    liveMode: live ? live.getAttribute('aria-live') : ''
  };
});
await p.click('dialog[open] .aurora-dialog-foot button:has-text("Previous")');
const navBack = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  const live = d.querySelector('.aurora-sr-only');
  return {
    title: d.querySelector('.aurora-dialog-head h3').textContent.trim(),
    value: d.querySelector('.aurora-dialog-body textarea').value,
    live: live ? live.textContent.trim() : ''
  };
});
note('Previous and Next move between notes without closing the dialog',
  navStart.title === 'Edit footnote 1' && navStart.prevDisabled && !navStart.nextDisabled
    && navNext.title === 'Edit footnote 2' && navNext.value === 'API two edited'
    && !navNext.prevDisabled && navNext.nextDisabled
    && navBack.title === 'Edit footnote 1' && navBack.value === 'API one',
  JSON.stringify({ navStart, navNext, navBack }));
note('Previous and Next announce the note number in a polite live region',
  navNext.live === 'Edit footnote 2' && navNext.liveMode === 'polite' && navBack.live === 'Edit footnote 1',
  JSON.stringify({ next: navNext.live, back: navBack.live, mode: navNext.liveMode }));
await p.fill('dialog[open] .aurora-dialog-body textarea', 'Draft one');
await p.click('dialog[open] .aurora-dialog-foot button:has-text("Next")');
const draftNext = await p.evaluate(() => document.querySelector('dialog[open] .aurora-dialog-body textarea').value);
await p.click('dialog[open] .aurora-dialog-foot button:has-text("Previous")');
const draftBack = await p.evaluate(() => document.querySelector('dialog[open] .aurora-dialog-body textarea').value);
note('unsaved text is kept per note across Previous and Next',
  draftNext === 'API two edited' && draftBack === 'Draft one', JSON.stringify({ draftNext, draftBack }));
await p.click('dialog[open] .aurora-dialog-foot .aurora-secondary');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').edit(1));
await p.waitForSelector('dialog[open]');
const cancelDraft = await p.evaluate(() => document.querySelector('dialog[open] .aurora-dialog-body textarea').value);
note('Cancel keeps the unsaved draft', cancelDraft === 'Draft one', cancelDraft);
await p.keyboard.press('Escape');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').edit(1));
await p.waitForSelector('dialog[open]');
const escapeDraft = await p.evaluate(() => document.querySelector('dialog[open] .aurora-dialog-body textarea').value);
note('Escape keeps the unsaved draft', escapeDraft === 'Draft one', escapeDraft);
await p.click('dialog[open] .aurora-dialog-foot .aurora-primary');
await p.waitForFunction(() => {
  const e = window.auroraEditors.top;
  return !document.querySelector('dialog[open]') && e.getPlugin('footnotes').notes()[0].text === 'Draft one';
}, null, { timeout: 3000 });

// A draft survives another note's save followed by an editor Undo that rebuilds the DOM.
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').edit(1));
await p.waitForSelector('dialog[open]');
await p.fill('dialog[open] .aurora-dialog-body textarea', 'Keep one draft');
await p.click('dialog[open] .aurora-dialog-foot .aurora-secondary');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').edit(2));
await p.waitForSelector('dialog[open]');
await p.fill('dialog[open] .aurora-dialog-body textarea', 'Two saved');
await p.click('dialog[open] .aurora-dialog-foot .aurora-primary');
await p.waitForFunction(() => {
  const e = window.auroraEditors.top;
  return !document.querySelector('dialog[open]') && e.getPlugin('footnotes').notes()[1].text === 'Two saved';
}, null, { timeout: 3000 });
await p.evaluate(() => window.auroraEditors.top.undo());
await p.waitForTimeout(100);
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').edit(1));
await p.waitForSelector('dialog[open]');
const restoredDraft = await p.evaluate(() => ({
  notes: window.auroraEditors.top.getPlugin('footnotes').notes().map((n) => n.text),
  value: document.querySelector('dialog[open] .aurora-dialog-body textarea').value
}));
note('a note draft survives saving another note and an editor undo',
  restoredDraft.notes.join('|') === 'Draft one|API two edited' && restoredDraft.value === 'Keep one draft',
  JSON.stringify(restoredDraft));
await p.keyboard.press('Escape');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').edit(2));
await p.waitForSelector('dialog[open]');
const clearedDraft = await p.evaluate(() => document.querySelector('dialog[open] .aurora-dialog-body textarea').value);
note('saving a note clears its draft', clearedDraft === 'API two edited', clearedDraft);
await p.keyboard.press('Escape');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });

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

// Multi-line notes keep their line breaks in the data and in the generated list.
await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML('<p>Lines paragraph.</p>');
  e.focus();
  const t = e.editable.querySelector('p').firstChild;
  const r = document.createRange(); r.setStart(t, t.length); r.collapse(true); e._setSelectionRange(r);
});
const linesAdded = await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').insert('Line one\nLine two'));
const lines = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  const li = e.editable.querySelector('section.footnotes li');
  return {
    note: e.getPlugin('footnotes').notes()[0].text,
    liText: li.firstChild.textContent,
    whiteSpace: getComputedStyle(li).whiteSpace,
    html: e.getHTML()
  };
});
note('a note keeps its line breaks and the list shows them',
  linesAdded && lines.note === 'Line one\nLine two' && lines.liText === 'Line one\nLine two '
    && lines.whiteSpace === 'pre-line', JSON.stringify({ note: lines.note, liText: lines.liText, whiteSpace: lines.whiteSpace }));
await p.evaluate((h) => window.auroraEditors.top.setHTML(h), lines.html);
await p.waitForTimeout(150);
const linesReload = await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').notes()[0].text);
note('line breaks in a note survive save and reload', linesReload === 'Line one\nLine two', JSON.stringify(linesReload));

// A note that is too long is refused by the API, and the dialog shows the error instead of cutting it.
await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML('<p>Long paragraph.</p>');
  e.focus();
  const t = e.editable.querySelector('p').firstChild;
  const r = document.createRange(); r.setStart(t, t.length); r.collapse(true); e._setSelectionRange(r);
});
const tooLong = await p.evaluate(() => {
  const api = window.auroraEditors.top.getPlugin('footnotes');
  const before = api.notes().length;
  const added = api.insert('x'.repeat(501));
  return { added, before, after: api.notes().length };
});
note('the API refuses a note longer than the limit',
  tooLong.added === false && tooLong.after === tooLong.before, JSON.stringify(tooLong));
await p.evaluate(() => window.auroraEditors.top.openModal('footnote', { title: 'footnoteInsert', initialText: 'x'.repeat(501) }));
await p.waitForSelector('dialog[open]');
const overModal = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  const area = d.querySelector('.aurora-dialog-body textarea');
  return {
    hint: d.querySelector('.aurora-field-hint').textContent.trim(),
    maxLength: area.getAttribute('maxlength'),
    valueLength: area.value.length
  };
});
note('the dialog keeps over-long text and shows how many characters are over the limit',
  overModal.hint === '1 characters over the limit · Ctrl/Cmd+Enter' && overModal.maxLength === null
    && overModal.valueLength === 501, JSON.stringify(overModal));
await p.click('dialog[open] .aurora-dialog-foot .aurora-primary');
await p.waitForSelector('dialog[open] .aurora-dialog-body [role="alert"]:not([hidden])');
const overError = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  return {
    error: d.querySelector('[role="alert"]').textContent.trim(),
    valueLength: d.querySelector('textarea').value.length
  };
});
note('submitting an over-long note shows an error and keeps the dialog open',
  overError.error === 'The note is too long (maximum 500 characters)' && overError.valueLength === 501,
  JSON.stringify(overError));
await p.click('dialog[open] .aurora-dialog-foot .aurora-secondary');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });

// Emoji count as one character in the limit and in the dialog hint.
await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML('<p>Emoji paragraph.</p>');
  e.focus();
  const t = e.editable.querySelector('p').firstChild;
  const r = document.createRange(); r.setStart(t, t.length); r.collapse(true); e._setSelectionRange(r);
});
const emojiLimit = await p.evaluate(() => {
  const api = window.auroraEditors.top.getPlugin('footnotes');
  const before = api.notes().length;
  const tooMany = api.insert('😀'.repeat(501));
  const ok = api.insert('😀'.repeat(500));
  const savedNote = api.notes()[0] ? api.notes()[0].text : '';
  window.auroraEditors.top.openModal('footnote', { title: 'footnoteInsert', initialText: '😀' });
  return {
    before, tooMany, ok, codeUnits: savedNote.length, emoji: Array.from(savedNote).length,
    hint: document.querySelector('dialog[open] .aurora-field-hint').textContent.trim()
  };
});
note('an emoji counts as one character in the limit and the hint',
  emojiLimit.tooMany === false && emojiLimit.ok === true && emojiLimit.codeUnits === 1000 && emojiLimit.emoji === 500
    && emojiLimit.hint === '499 characters left · Ctrl/Cmd+Enter', JSON.stringify(emojiLimit));
await p.click('dialog[open] .aurora-dialog-foot .aurora-secondary');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });

// Grapheme sequences count as one character in the limit and in the dialog hint.
await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML('<p>Grapheme paragraph.</p>');
  e.focus();
  const t = e.editable.querySelector('p').firstChild;
  const r = document.createRange(); r.setStart(t, t.length); r.collapse(true); e._setSelectionRange(r);
});
const graphemes = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  const api = e.getPlugin('footnotes');
  const family = '👨‍👩‍👧‍👦';
  const ok = api.insert(family.repeat(500));
  const tooMany = api.insert(family.repeat(501));
  e.openModal('footnote', { title: 'footnoteInsert', initialText: '👍🏽' + family + 'é' });
  return {
    ok, tooMany, notes: api.notes().length,
    saved: api.notes()[0] ? api.notes()[0].text.length : 0,
    hint: document.querySelector('dialog[open] .aurora-field-hint').textContent.trim()
  };
});
note('grapheme sequences count as one character in the limit and the hint',
  graphemes.ok === true && graphemes.tooMany === false && graphemes.notes === 1
    && graphemes.hint === '497 characters left · Ctrl/Cmd+Enter', JSON.stringify(graphemes));
await p.click('dialog[open] .aurora-dialog-foot .aurora-secondary');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });

// The generated list stays where it is when the text changes, and a rebuilt list keeps its place.
await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML('<p>Stable paragraph.</p>');
  e.focus();
  const t = e.editable.querySelector('p').firstChild;
  const r = document.createRange(); r.setStart(t, t.length); r.collapse(true); e._setSelectionRange(r);
  e.getPlugin('footnotes').insert('Stable note');
  const after = document.createElement('p');
  after.id = 'after-notes';
  after.textContent = 'Text after notes.';
  e.editable.appendChild(after);
  window.__section = e.editable.querySelector('section.footnotes');
});
await p.evaluate(() => {
  const e = window.auroraEditors.top;
  const t = e.editable.querySelector('p').firstChild;
  const r = document.createRange(); r.setStart(t, t.length); r.collapse(true); e._setSelectionRange(r);
});
await p.keyboard.type('!');
await p.waitForTimeout(120);
const stable = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  const sec = e.editable.querySelector('section.footnotes');
  const after = document.getElementById('after-notes');
  return {
    same: sec === window.__section,
    before: !!(sec && after && (sec.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING))
  };
});
note('typing does not rebuild or move the notes list', stable.same && stable.before, JSON.stringify(stable));
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').insert('Second note'));
await p.waitForTimeout(80);
const rebuilt = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  const sec = e.editable.querySelector('section.footnotes');
  const after = document.getElementById('after-notes');
  return {
    changed: sec !== window.__section,
    count: sec ? sec.querySelectorAll('li').length : 0,
    before: !!(sec && after && (sec.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING))
  };
});
note('a rebuilt notes list stays before text that follows it',
  rebuilt.changed && rebuilt.count === 2 && rebuilt.before, JSON.stringify(rebuilt));

// Clicking a note opens it; its back arrow returns to the reference; Ctrl/Cmd+click goes the other way.
await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML('<p>Click paragraph.</p>');
  e.focus();
  const t = e.editable.querySelector('p').firstChild;
  const r = document.createRange(); r.setStart(t, t.length); r.collapse(true); e._setSelectionRange(r);
  e.getPlugin('footnotes').insert('Click note');
});
await p.waitForTimeout(80);
const noteBox = await p.locator('section.footnotes li').boundingBox();
await p.mouse.click(noteBox.x + 6, noteBox.y + noteBox.height / 2);
await p.waitForSelector('dialog[open]');
const clickEdit = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  return {
    title: d.querySelector('.aurora-dialog-head h3').textContent.trim(),
    value: d.querySelector('.aurora-dialog-body textarea').value
  };
});
note('clicking a generated note opens it in the edit dialog',
  clickEdit.title === 'Edit footnote 1' && clickEdit.value === 'Click note', JSON.stringify(clickEdit));
await p.click('dialog[open] .aurora-dialog-foot .aurora-secondary');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });
const kbOpen = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  const li = e.editable.querySelector('section.footnotes li');
  li.focus();
  const focused = document.activeElement === li;
  li.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  return { focused, tabIndex: li.tabIndex };
});
await p.waitForSelector('dialog[open]');
const kbDialog = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  return { title: d.querySelector('.aurora-dialog-head h3').textContent.trim(), value: d.querySelector('.aurora-dialog-body textarea').value };
});
note('a generated note can be opened from the keyboard with Enter',
  kbOpen.focused && kbOpen.tabIndex === 0 && kbDialog.title === 'Edit footnote 1' && kbDialog.value === 'Click note',
  JSON.stringify({ kbOpen, kbDialog }));
await p.click('dialog[open] .aurora-dialog-foot .aurora-secondary');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });
const kbSpace = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  const li = e.editable.querySelector('section.footnotes li');
  li.focus();
  li.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
});
await p.waitForSelector('dialog[open]');
const kbSpaceOpen = await p.evaluate(() => !!document.querySelector('dialog[open]'));
note('Space also opens a focused note', kbSpace === undefined && kbSpaceOpen, String(kbSpaceOpen));
await p.click('dialog[open] .aurora-dialog-foot .aurora-secondary');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });
await p.click('section.footnotes li a');
await p.waitForTimeout(80);
const backState = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  const a = e.editable.querySelector('sup.footnote-ref > a');
  const sel = window.getSelection();
  const r = sel.rangeCount ? sel.getRangeAt(0) : null;
  const prev = r && r.startContainer.nodeType === 1 && r.startOffset > 0 ? r.startContainer.childNodes[r.startOffset - 1] : null;
  return {
    focus: document.activeElement === a,
    editable: document.activeElement === e.editable,
    collapsed: !!(r && r.collapsed),
    afterRef: !!(prev && prev.nodeName === 'SUP' && /footnote-ref/.test(prev.className)),
    hash: location.hash
  };
});
note('the back arrow focuses the reference and does not change the URL',
  backState.focus && backState.collapsed && backState.afterRef && backState.hash === '',
  JSON.stringify(backState));
const ctrlJump = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  const a = e.editable.querySelector('sup.footnote-ref > a');
  const li = e.editable.querySelector('section.footnotes li');
  const old = Element.prototype.scrollIntoView;
  window.__scrolledTo = null;
  Element.prototype.scrollIntoView = function () { window.__scrolledTo = this; };
  const ev = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
  a.dispatchEvent(ev);
  Element.prototype.scrollIntoView = old;
  return {
    target: window.__scrolledTo === li,
    id: window.__scrolledTo ? window.__scrolledTo.id : null,
    prevented: ev.defaultPrevented,
    focused: document.activeElement === li
  };
});
note('Ctrl/Cmd+click on a reference scrolls to and focuses its note',
  ctrlJump.target && ctrlJump.id === ns + '-fn-1' && ctrlJump.prevented && ctrlJump.focused, JSON.stringify(ctrlJump));

// Right-clicking a reference offers footnote actions only: link tools stay out of the way.
const refBox2 = await p.locator('.aurora-editable sup.footnote-ref > a').boundingBox();
await p.mouse.click(refBox2.x + refBox2.width / 2, refBox2.y + refBox2.height / 2, { button: 'right' });
await p.waitForSelector('.aurora-contextmenu');
const refMenu = await p.evaluate(() => [...document.querySelectorAll('.aurora-contextmenu button')].map((b) => b.textContent.trim()));
note('the reference menu has footnote actions and no link tools',
  refMenu.includes('Edit footnote') && refMenu.includes('Delete footnote')
    && !refMenu.includes('Edit link') && !refMenu.includes('Open link') && !refMenu.includes('Remove link'),
  JSON.stringify(refMenu));
await p.keyboard.press('Escape');
await p.waitForFunction(() => !document.querySelector('.aurora-contextmenu'), null, { timeout: 3000 });
const linkAtRef = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.focus();
  const a = e.editable.querySelector('sup.footnote-ref > a');
  const r = document.createRange(); r.selectNodeContents(a); r.collapse(true); e._setSelectionRange(r);
  return { linkAtCaret: e._linkAtCaret() };
});
note('the Link command ignores a footnote reference', linkAtRef.linkAtCaret === null, JSON.stringify(linkAtRef));
const linkAtBack = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  const a = e.editable.querySelector('section.footnotes li a');
  const r = document.createRange();
  r.setStart(a.firstChild, 0);
  r.collapse(true);
  e._setSelectionRange(r);
  return e._linkAtCaret();
});
note('the Link command ignores a note back-link', linkAtBack === null, JSON.stringify(linkAtBack));
// A caret inside the generated notes list cannot take a new footnote.
const notesCaret = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  const li = e.editable.querySelector('section.footnotes li');
  const r = document.createRange();
  r.setStart(li.firstChild, 0);
  r.collapse(true);
  e._setSelectionRange(r);
  const api = e.getPlugin('footnotes');
  const before = api.notes().length;
  const added = api.insert('Inside notes');
  return { added, before, after: api.notes().length };
});
note('the API refuses a caret inside the generated notes list',
  notesCaret.added === false && notesCaret.after === notesCaret.before, JSON.stringify(notesCaret));

// Two editors on one page get different footnote ids and matching links.
const twoEditors = await p.evaluate(async () => {
  const host = document.createElement('div');
  host.id = 'second-fn-editor';
  host.style.cssText = 'position:fixed;left:-9999px;top:0;width:200px;';
  document.body.appendChild(host);
  const second = await AuroraDocs.create(host, {
    id: 'second-fn', plugins: ['footnotes'], initialContent: '<p>Other.</p>', iconPath: 'icons/', langPath: 'lang/'
  });
  const e1 = window.auroraEditors.top;
  e1.setHTML('<p>Left.</p>');
  e1.focus();
  const t1 = e1.editable.querySelector('p').firstChild;
  const r1 = document.createRange(); r1.setStart(t1, t1.length); r1.collapse(true); e1._setSelectionRange(r1);
  e1.getPlugin('footnotes').insert('Top note');
  second.focus();
  const t2 = second.editable.querySelector('p').firstChild;
  const r2 = document.createRange(); r2.setStart(t2, t2.length); r2.collapse(true); second._setSelectionRange(r2);
  second.getPlugin('footnotes').insert('Second note');
  const out = {
    ns1: e1.ns, ns2: second.ns,
    ids1: [...e1.editable.querySelectorAll('section.footnotes li')].map((li) => li.id),
    ids2: [...second.editable.querySelectorAll('section.footnotes li')].map((li) => li.id),
    refIds1: [...e1.editable.querySelectorAll('sup.footnote-ref > a')].map((a) => a.id),
    refIds2: [...second.editable.querySelectorAll('sup.footnote-ref > a')].map((a) => a.id),
    hrefs1: [...e1.editable.querySelectorAll('sup.footnote-ref > a')].map((a) => a.getAttribute('href')),
    hrefs2: [...second.editable.querySelectorAll('sup.footnote-ref > a')].map((a) => a.getAttribute('href'))
  };
  second.destroy();
  host.remove();
  return out;
});
note('two editors on one page get different footnote ids and matching links',
  twoEditors.ns1 !== twoEditors.ns2
    && twoEditors.ids1[0] === twoEditors.ns1 + '-fn-1' && twoEditors.ids2[0] === twoEditors.ns2 + '-fn-1'
    && twoEditors.refIds1[0] === twoEditors.ns1 + '-fnref-1' && twoEditors.refIds2[0] === twoEditors.ns2 + '-fnref-1'
    && twoEditors.hrefs1[0] === '#' + twoEditors.ids1[0] && twoEditors.hrefs2[0] === '#' + twoEditors.ids2[0],
  JSON.stringify(twoEditors));

// Restored drafts show a hint and a Discard action; duplicate notes keep separate drafts.
await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML('<p>Draft document.</p>');
  e.focus();
  const t = e.editable.querySelector('p').firstChild;
  const r = document.createRange(); r.setStart(t, t.length); r.collapse(true); e._setSelectionRange(r);
  const api = e.getPlugin('footnotes');
  api.insert('Same note');
  api.insert('Same note');
  api.edit(1);
});
await p.waitForSelector('dialog[open]');
const restoredHint = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  const area = d.querySelector('.aurora-dialog-body textarea');
  return { value: area.value, described: (area.getAttribute('aria-describedby') || '').split(/\s+/) };
});
await p.fill('dialog[open] .aurora-dialog-body textarea', 'First draft');
await p.click('dialog[open] .aurora-dialog-foot .aurora-secondary');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').edit(2));
await p.waitForSelector('dialog[open]');
await p.fill('dialog[open] .aurora-dialog-body textarea', 'Second draft');
await p.click('dialog[open] .aurora-dialog-foot .aurora-secondary');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').edit(2));
await p.waitForSelector('dialog[open]');
const draftUi = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  const area = d.querySelector('.aurora-dialog-body textarea');
  const row = d.querySelector('.aurora-footnote-draft');
  const btn = row ? row.querySelector('button') : null;
  return {
    value: area.value,
    hidden: row ? row.hidden : null,
    text: row ? row.textContent.trim() : '',
    button: btn ? btn.textContent.trim() : '',
    described: (area.getAttribute('aria-describedby') || '').split(/\s+/),
    rowId: row ? row.id : ''
  };
});
note('a restored draft shows its hint and a Discard action',
  restoredHint.value === 'Same note' && restoredHint.described.length === 1
    && draftUi.value === 'Second draft' && draftUi.hidden === false
    && draftUi.text.includes('Draft restored') && draftUi.button === 'Discard'
    && draftUi.described.includes(draftUi.rowId),
  JSON.stringify({ restoredHint, draftUi }));
await p.click('dialog[open] .aurora-footnote-draft button');
const discarded = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  const area = d.querySelector('.aurora-dialog-body textarea');
  const row = d.querySelector('.aurora-footnote-draft');
  return {
    open: !!d,
    value: area.value,
    hidden: row.hidden,
    described: (area.getAttribute('aria-describedby') || '').split(/\s+/).length,
    focused: document.activeElement === area
  };
});
note('Discard removes the draft and restores the saved text',
  discarded.open && discarded.value === 'Same note' && discarded.hidden && discarded.described === 1 && discarded.focused,
  JSON.stringify(discarded));
await p.keyboard.press('Escape');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });
await p.evaluate(() => window.auroraEditors.top.getPlugin('footnotes').edit(1));
await p.waitForSelector('dialog[open]');
const firstDraft = await p.evaluate(() => document.querySelector('dialog[open] .aurora-dialog-body textarea').value);
note('editing one duplicate note leaves the other draft alone',
  firstDraft === 'First draft', firstDraft);
await p.keyboard.press('Escape');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });
await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML('<p>Replacement document.</p>');
  e.focus();
  const t = e.editable.querySelector('p').firstChild;
  const r = document.createRange(); r.setStart(t, t.length); r.collapse(true); e._setSelectionRange(r);
  const api = e.getPlugin('footnotes');
  api.insert('Same note');
  api.edit(1);
});
await p.waitForSelector('dialog[open]');
const replacedDraft = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  const area = d.querySelector('.aurora-dialog-body textarea');
  const row = d.querySelector('.aurora-footnote-draft');
  return { value: area.value, hidden: row.hidden };
});
note('replacing the document clears footnote drafts', replacedDraft.value === 'Same note' && replacedDraft.hidden, JSON.stringify(replacedDraft));
await p.keyboard.press('Escape');
await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 3000 });

// In read-only mode the footnotes plugin cannot edit and its context entries do not appear.
await p.evaluate(() => window.auroraEditors.top.setReadOnly(true));
const roRefBox = await p.locator('.aurora-editable sup.footnote-ref > a').boundingBox();
await p.mouse.click(roRefBox.x + roRefBox.width / 2, roRefBox.y + roRefBox.height / 2, { button: 'right' });
await p.waitForTimeout(150);
const ro = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  const api = e.getPlugin('footnotes');
  const menu = document.querySelector('.aurora-contextmenu');
  const buttons = menu ? [...menu.querySelectorAll('button')].map((b) => b.textContent.trim()) : [];
  const before = api.notes().length;
  const results = { insert: api.insert('Blocked note'), remove: api.remove(1), edit: api.edit(1) };
  return {
    buttons,
    openMenu: !!menu,
    results,
    before,
    after: api.notes().length,
    dialog: !!document.querySelector('dialog[open]')
  };
});
note('read-only mode hides footnote actions and refuses API changes',
  ro.buttons.length === 0 && !ro.openMenu && ro.results.insert === false && ro.results.remove === false
    && ro.results.edit === false && ro.after === ro.before && !ro.dialog,
  JSON.stringify(ro));
await p.evaluate(() => window.auroraEditors.top.setReadOnly(false));
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS footnotes' : 'FAIL footnotes');
await b.close(); process.exit(ok ? 0 : 1);
