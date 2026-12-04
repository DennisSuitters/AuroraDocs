// save.submitBy: 'button' is for an editor inside a <form>. save() must fill the form's named
// field with the sanitised HTML and submit the form itself, without a request of its own, and it
// must refuse clearly when no form encloses the editor. autosave must not submit in a loop.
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

const pageFile = path.join(ROOT, '_save-form-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>save form</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<form id="formA" method="post" action="/nowhere-a"><div id="a"><p>Form body</p><input type="hidden" name="csrf" value="tok123"><button type="submit" name="marker">Marker</button></div><textarea name="doc"></textarea></form>
<form id="formB" method="post" action="/nowhere-b"><div id="b"><p>Second body</p></div></form>
<div id="c"><p>No form here</p></div>
<form id="formD" method="post" action="/nowhere-d"><div id="d"><p>Validation body</p></div><input name="req" required><button type="submit" name="action" value="publish">Publish</button></form>
<form id="formE" method="post" action="/nowhere-e"><textarea id="e" name="doc"><p>Textarea body</p></textarea><button type="submit" name="marker">Send</button></form>
<form id="formF" method="post" action="/nowhere-f"><div id="f"><textarea name="doc"><p>Wrapped body</p></textarea></div><button type="submit" name="marker">Send</button></form>
<form id="formG" method="post" action="/nowhere-g"><div id="g"><p>Mount content</p></div><textarea name="doc"><p>Sibling saved</p></textarea><button type="submit" name="marker">Send</button></form>
<form id="formH" method="post" action="/nowhere-h"><div id="h"><p>Other name mount</p></div><textarea name="body"><p>Body field saved</p></textarea><button type="submit" name="marker">Send</button></form>
<form id="formI" method="post" action="/nowhere-i"><label for="bodyI">Document</label><textarea id="bodyI" name="body"><p>Form target saved</p></textarea><input type="hidden" name="csrfI" value="tokI"><button type="submit" name="marker">Send</button></form>
<script src="/js/auroradocs.js"></script><script src="/js/aurora-format.js"></script><script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-tables.js"></script><script src="/js/aurora-col-resize.js"></script><script src="/js/aurora-ui.js"></script>
<script src="/js/aurora-modals.js"></script><script src="/js/aurora-commands.js"></script><script src="/js/aurora-extras.js"></script>
<script>
window.submitted = [];
['formA', 'formB', 'formD', 'formE', 'formF', 'formG', 'formH', 'formI'].forEach(function (id) {
  document.getElementById(id).addEventListener('submit', function (e) {
    e.preventDefault();
    var form = e.target;
    var field = form.querySelector('[name="doc"]');
    var fields = {};
    new FormData(form).forEach(function (v, k) { fields[k] = v; });
    window.submitted.push({ form: id, value: field ? field.value : null, action: e.submitter ? e.submitter.value : null, fields: fields });
  });
});
window.ready = Promise.all([
  AuroraDocs.create('#a', { id: 'saveFormA', save: { submitBy: 'button', field: 'doc' }, autosave: { interval: 60 }, iconPath: '/icons/', langPath: '/lang/' }),
  AuroraDocs.create('#b', { id: 'saveFormB', save: { submitBy: 'button', field: 'doc' }, iconPath: '/icons/', langPath: '/lang/' }),
  AuroraDocs.create('#c', { id: 'saveFormC', save: { submitBy: 'button', field: 'doc' }, iconPath: '/icons/', langPath: '/lang/' }),
  AuroraDocs.create('#d', { id: 'saveFormD', save: { submitBy: 'button', field: 'doc' }, iconPath: '/icons/', langPath: '/lang/' }),
  AuroraDocs.create('#e', { id: 'saveFormE', save: { submitBy: 'button', field: 'doc' }, iconPath: '/icons/', langPath: '/lang/' }),
  AuroraDocs.create('#f', { id: 'saveFormF', save: { field: 'doc' }, iconPath: '/icons/', langPath: '/lang/' }),
  AuroraDocs.create('#g', { id: 'saveFormG', save: { field: 'doc' }, iconPath: '/icons/', langPath: '/lang/' }),
  AuroraDocs.create('#h', { id: 'saveFormH', save: { submitBy: 'button' }, iconPath: '/icons/', langPath: '/lang/' }),
  AuroraDocs.create('#formI', { id: 'saveFormI', save: { submitBy: 'button' }, iconPath: '/icons/', langPath: '/lang/' })
]).then(function (eds) { window.eds = eds; window.readyEd = true; return eds; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1100, height: 800 } });
const p = await ctx.newPage();
const errs = [];
const posts = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('request', (r) => { if (r.method() === 'POST') posts.push(r.url()); });

try {
  await p.goto(BASE + '/_save-form-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.readyEd, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  // The container's own form controls are not document content: in button mode they must survive
  // initialisation, because they are what the form posts.
  const kept = await p.evaluate(() => {
    const form = document.getElementById('formA');
    const csrf = form.querySelector('input[name="csrf"]');
    const marker = form.querySelector('button[name="marker"]');
    return {
      csrf: !!csrf && form.contains(csrf) && csrf.value === 'tok123',
      inElements: !!(csrf && form.elements.namedItem('csrf') === csrf),
      marker: !!marker && form.contains(marker),
      editor: !!document.querySelector('#a .aurora'),
      docHidden: getComputedStyle(form.querySelector('textarea[name="doc"]')).display === 'none',
      text: window.eds[0].getText()
    };
  });
  check('a hidden field in the container survives initialisation', kept.csrf && kept.inElements, JSON.stringify(kept));
  check('a button in the container survives too', kept.marker && kept.editor, JSON.stringify(kept));
  check('an empty form textarea is hidden and does not wipe the mount content', kept.docHidden && /Form body/.test(kept.text), JSON.stringify(kept));

  // The toolbar save button submits the enclosing form with the edited HTML in its field.
  const viaButton = await p.evaluate(async () => {
    const ed = window.eds[0];
    ed.setHTML('<p>Saved through a form</p>');
    const saveBtn = document.querySelector('#a [data-cmd="save"]');
    saveBtn.click();
    await new Promise((r) => setTimeout(r, 30));
    return {
      button: saveBtn.type,
      submitted: window.submitted.slice(),
      dirty: ed.isDirty(),
      field: document.querySelector('#formA textarea[name="doc"]').value
    };
  });
  check('the save button has type=button', viaButton.button === 'button', viaButton.button);
  check('the save button submits the enclosing form', viaButton.submitted.length === 1 && viaButton.submitted[0].form === 'formA', JSON.stringify(viaButton.submitted));
  check('the form field carries the sanitised HTML', /Saved through a form/.test(viaButton.field) && !/<script/i.test(viaButton.field), viaButton.field);
  check('a submitted save is not dirty', viaButton.dirty === false, String(viaButton.dirty));
  check('button mode sends no request of its own', posts.length === 0, posts.join(', '));

  // save() itself does the same, and adds the field when the form has none.
  const viaApi = await p.evaluate(async () => {
    const ed = window.eds[1];
    ed.setHTML('<p>Second save</p>');
    const html = await ed.save();
    const hidden = document.querySelector('#formB input[name="doc"]');
    return { html, last: window.submitted[window.submitted.length - 1], hidden: !!hidden, value: hidden && hidden.value };
  });
  check('save() submits a form without the field', viaApi.last && viaApi.last.form === 'formB' && /Second save/.test(viaApi.value), JSON.stringify(viaApi));
  check('save() adds a hidden field when the form has none', viaApi.hidden === true);
  check('form saves are not posted by the editor', posts.length === 0, posts.join(', '));

  // A submit button that was in the container is not the editor's Save button: the editor still
  // has to put the current document in the field before the browser posts.
  const viaPreserved = await p.evaluate(async () => {
    const ed = window.eds[0];
    ed.setHTML('<p>Typed, not saved by the toolbar</p>');
    document.querySelector('#a button[name="marker"]').click();
    await new Promise((r) => setTimeout(r, 30));
    return { last: window.submitted[window.submitted.length - 1], dirty: ed.isDirty() };
  });
  check('a submit button kept in the container posts the current document', /Typed, not saved/.test(viaPreserved.last.value), JSON.stringify(viaPreserved));
  check('that submit leaves the editor dirty for the page to decide', viaPreserved.dirty === true, String(viaPreserved.dirty));

  // Validation: the browser would block the submit, so save() must reject instead of claiming success.
  const invalid = await p.evaluate(async () => {
    const ed = window.eds[3];
    ed.setHTML('<p>Needs a value</p>');
    const before = window.submitted.length;
    let message = null;
    try { await ed.save(); } catch (e) { message = e.message; }
    const field = document.querySelector('#formD input[name="doc"]');
    return { message, before, after: window.submitted.length, dirty: ed.isDirty(), field: field && field.value };
  });
  check('save() refuses an invalid form and does not submit', !!invalid.message && invalid.after === invalid.before, JSON.stringify(invalid));
  check('an invalid save stays dirty and leaves the field alone', invalid.dirty === true && !invalid.field, JSON.stringify(invalid));

  // Action buttons: the clicked submitter has to reach the server.
  const viaSubmitter = await p.evaluate(async () => {
    const ed = window.eds[3];
    document.querySelector('#formD input[name="req"]').value = 'ok';
    ed.setHTML('<p>Published</p>');
    await ed.save({ submitter: document.querySelector('#formD button[name="action"]') });
    return { last: window.submitted[window.submitted.length - 1], dirty: ed.isDirty() };
  });
  check('save({submitter}) carries the action button to the server', viaSubmitter.last.action === 'publish' && /Published/.test(viaSubmitter.last.value), JSON.stringify(viaSubmitter));
  check('a successful button-mode save is clean', viaSubmitter.dirty === false, String(viaSubmitter.dirty));

  // form.reset() means discard edits: content goes back to what the editor started with.
  const reset = await p.evaluate(() => {
    const ed = window.eds[0];
    document.getElementById('formA').reset();
    return { text: ed.getText(), dirty: ed.isDirty(), csrf: !!document.querySelector('#formA input[name="csrf"]') };
  });
  check('form.reset() restores the starting content', /Form body/.test(reset.text) && !/Typed/.test(reset.text), JSON.stringify(reset));
  check('a reset document is clean and keeps the form fields', reset.dirty === false && reset.csrf === true, JSON.stringify(reset));

  // destroy() returns the document and can put it back; ajax mode keeps container fields too.
  const lifecycle = await p.evaluate(async () => {
    const form = document.createElement('form');
    form.id = 'life';
    form.innerHTML = '<input type="hidden" name="csrfLife" value="x"><div id="life-ed"><p>Life</p></div>';
    document.body.appendChild(form);
    const ed = await AuroraDocs.create('#life-ed', { save: { submitBy: 'button', field: 'doc' }, iconPath: '/icons/', langPath: '/lang/' });
    ed.setHTML('<p>Changed before destroy</p>');
    const returned = ed.destroy({ restore: true });
    const host = document.getElementById('life-ed');
    const out = {
      returned: /Changed before destroy/.test(returned),
      restored: /Changed before destroy/.test(host.innerHTML),
      csrf: !!form.querySelector('input[name="csrfLife"]'),
      hostClass: host.className
    };
    const div = document.createElement('div');
    div.id = 'ajax-host';
    div.innerHTML = '<input type="hidden" name="csrfAjax" value="y"><p>Ajax</p>';
    document.body.appendChild(div);
    const ajax = await AuroraDocs.create('#ajax-host', { save: { url: '/nowhere-ajax' }, iconPath: '/icons/', langPath: '/lang/' });
    out.ajaxCsrf = !!div.querySelector('input[name="csrfAjax"]');
    out.ajaxAlive = !!div.querySelector('.aurora');
    ajax.destroy();
    return out;
  });
  check('destroy({restore}) returns and restores the document', lifecycle.returned && lifecycle.restored, JSON.stringify(lifecycle));
  check('restoring keeps the container form fields and drops the host class', lifecycle.csrf && !/aurora-host/.test(lifecycle.hostClass), JSON.stringify(lifecycle));
  check('ajax mode also keeps form fields in the container', lifecycle.ajaxCsrf && lifecycle.ajaxAlive, JSON.stringify(lifecycle));

  // A save field that is a radio group must not gain a second, hidden field with the same name.
  const clash = await p.evaluate(async () => {
    const form = document.createElement('form');
    form.id = 'clash';
    form.innerHTML = '<div id="clash-ed"><p>Radio</p></div><label><input type="radio" name="doc" value="a" checked> A</label>';
    document.body.appendChild(form);
    const ed = await AuroraDocs.create('#clash-ed', { save: { submitBy: 'button', field: 'doc' }, iconPath: '/icons/', langPath: '/lang/' });
    let message = null;
    try { await ed.save(); } catch (e) { message = e.message; }
    const hidden = form.querySelectorAll('input[type="hidden"][name="doc"]').length;
    ed.destroy();
    form.remove();
    return { message, hidden };
  });
  check('a radio-group field name rejects instead of posting two values', /radio/i.test(clash.message || '') && clash.hidden === 0, JSON.stringify(clash));

  // A textarea mount: the field seeds the editor, stays hidden in the form, and receives the
  // document on the native submit path as well as the toolbar one.
  const textareaMount = await p.evaluate(async () => {
    const ed = window.eds[4];
    const ta = document.getElementById('e');
    const seeded = ed.getText();
    const hidden = ta.hidden && getComputedStyle(ta).display === 'none';
    const inForm = document.getElementById('formE').elements.namedItem('doc') === ta;
    const rendered = !!document.querySelector('#formE .aurora .aurora-editable');
    ed.setHTML('<p>Edited in the editor</p>');
    ta.form.requestSubmit();
    await new Promise((r) => setTimeout(r, 30));
    return { seeded, hidden, inForm, rendered, last: window.submitted[window.submitted.length - 1], value: ta.value };
  });
  check('a textarea target is replaced by a working editor', textareaMount.rendered && /Textarea body/.test(textareaMount.seeded), JSON.stringify(textareaMount));
  check('the textarea stays in the form as a hidden field', textareaMount.hidden && textareaMount.inForm, JSON.stringify(textareaMount));
  check('a native form submit posts the edited document, not the old textarea value', /Edited in the editor/.test(textareaMount.value) && textareaMount.last && /Edited in the editor/.test(textareaMount.last.value), JSON.stringify(textareaMount));

  const textareaLifecycle = await p.evaluate(async () => {
    const ed = window.eds[4];
    const ta = document.getElementById('e');
    document.getElementById('formE').reset();
    const afterReset = { text: ed.getText(), value: ta.value, dirty: ed.isDirty() };
    ed.setHTML('<p>Before destroy</p>');
    const returned = ed.destroy({ restore: true });
    const stillTextarea = document.getElementById('e') === ta && !document.querySelector('#formE .aurora');
    return { afterReset, returned, stillTextarea, visible: !ta.hidden && getComputedStyle(ta).display !== 'none', value: ta.value };
  });
  check('form.reset() restores a textarea mount and its field', /Textarea body/.test(textareaLifecycle.afterReset.text) && /Textarea body/.test(textareaLifecycle.afterReset.value) && textareaLifecycle.afterReset.dirty === false, JSON.stringify(textareaLifecycle));
  check('destroy() gives the textarea back, visible and holding the document', textareaLifecycle.stillTextarea && textareaLifecycle.visible && /Before destroy/.test(textareaLifecycle.returned) && /Before destroy/.test(textareaLifecycle.value), JSON.stringify(textareaLifecycle));

  // A textarea wrapped inside the mount target, with the default save mode: a native form submit
  // still has to receive the edit, not the old textarea value.
  const wrappedTextarea = await p.evaluate(async () => {
    const ed = window.eds[5];
    const ta = document.querySelector('#formF textarea[name="doc"]');
    const seeded = ed.getText();
    const hidden = ta.hidden && getComputedStyle(ta).display === 'none';
    ed.setHTML('<p>Edited from the wrapper</p>');
    ta.form.requestSubmit();
    await new Promise((r) => setTimeout(r, 30));
    const submitted = window.submitted[window.submitted.length - 1];
    const returned = ed.destroy({ restore: true });
    return { seeded, hidden, submitted, returned, value: ta.value, stillHidden: ta.hidden, editorGone: !document.querySelector('#f .aurora') };
  });
  check('a textarea inside the mount target seeds the editor and is hidden', /Wrapped body/.test(wrappedTextarea.seeded) && wrappedTextarea.hidden, JSON.stringify(wrappedTextarea));
  check('a native submit in the default save mode posts the edited document', wrappedTextarea.submitted && /Edited from the wrapper/.test(wrappedTextarea.submitted.value), JSON.stringify(wrappedTextarea));
  check('restoring keeps the wrapped field hidden under the document', wrappedTextarea.editorGone && wrappedTextarea.stillHidden && /Edited from the wrapper/.test(wrappedTextarea.returned), JSON.stringify(wrappedTextarea));

  // A form textarea beside the editor (not inside its target): it seeds the editor on load,
  // stays hidden, and a native submit writes the edit back into it.
  const siblingTextarea = await p.evaluate(async () => {
    const ed = window.eds[6];
    const ta = document.querySelector('#formG textarea[name="doc"]');
    const seeded = ed.getText();
    const hidden = ta.hidden && getComputedStyle(ta).display === 'none';
    ed.setHTML('<p>Sibling edit</p>');
    ta.form.requestSubmit();
    await new Promise((r) => setTimeout(r, 30));
    const submitted = window.submitted[window.submitted.length - 1];
    ed.destroy();
    return { seeded, hidden, submitted, value: ta.value, visibleAgain: !ta.hidden && getComputedStyle(ta).display !== 'none' };
  });
  check('a textarea beside the editor seeds it and is hidden', siblingTextarea.hidden && /Sibling saved/.test(siblingTextarea.seeded), JSON.stringify(siblingTextarea));
  check('a textarea beside the editor receives a native submit', siblingTextarea.submitted && /Sibling edit/.test(siblingTextarea.submitted.value), JSON.stringify(siblingTextarea));
  check('destroy() gives a sibling textarea back, visible with the document', siblingTextarea.visibleAgain && /Sibling edit/.test(siblingTextarea.value), JSON.stringify(siblingTextarea));

  // A form textarea whose name is not save.field: the save path still posts save.field (adding a
  // hidden one), and the visible textarea must also carry the edit and start hidden.
  const otherName = await p.evaluate(async () => {
    const ed = window.eds[7];
    const ta = document.querySelector('#formH textarea[name="body"]');
    const seeded = ed.getText();
    const hidden = ta.hidden && getComputedStyle(ta).display === 'none';
    ed.setHTML('<p>Edit under another name</p>');
    await ed.save();
    await new Promise((r) => setTimeout(r, 30));
    const submitted = window.submitted[window.submitted.length - 1];
    return { seeded, hidden, submitted, value: ta.value };
  });
  check('a form textarea under another name seeds the editor and is hidden', otherName.hidden && /Body field saved/.test(otherName.seeded), JSON.stringify(otherName));
  check('the save field and the visible textarea both carry the edit', otherName.submitted && /Edit under another name/.test(otherName.submitted.fields.content || '') && /Edit under another name/.test(otherName.submitted.fields.body || '') && /Edit under another name/.test(otherName.value), JSON.stringify(otherName));

  // The mount target is the <form> itself: the editor must replace its textarea in place and leave
  // the labels, buttons and hidden fields around it untouched.
  const formTarget = await p.evaluate(async () => {
    const form = document.getElementById('formI');
    const ta = form.querySelector('textarea[name="body"]');
    const ed = window.eds[8];
    const seeded = ed.getText();
    const hidden = ta.hidden && getComputedStyle(ta).display === 'none';
    const label = !!form.querySelector('label[for="bodyI"]');
    const button = !!form.querySelector('button[type="submit"]');
    const csrf = !!form.querySelector('input[name="csrfI"]');
    ed.setHTML('<p>Edited on the form target</p>');
    await ed.save();
    await new Promise((r) => setTimeout(r, 30));
    const submitted = window.submitted[window.submitted.length - 1];
    ed.destroy();
    return {
      seeded, hidden, label, button, csrf, submitted,
      value: ta.value, visibleAgain: !ta.hidden && getComputedStyle(ta).display !== 'none',
      stillInForm: form.contains(ta) && !!form.querySelector('button[type="submit"]') && !!form.querySelector('input[name="csrfI"]'),
      editorGone: !form.querySelector('.aurora')
    };
  });
  check('a form target seeds from its textarea and hides it', formTarget.hidden && /Form target saved/.test(formTarget.seeded), JSON.stringify(formTarget));
  check('a form target keeps its label, button and hidden field', formTarget.label && formTarget.button && formTarget.csrf, JSON.stringify(formTarget));
  check('saving a form target posts the edit in both fields', formTarget.submitted && /Edited on the form target/.test(formTarget.submitted.fields.content || '') && /Edited on the form target/.test(formTarget.submitted.fields.body || ''), JSON.stringify(formTarget));
  check('destroy() restores the form around the visible textarea', formTarget.visibleAgain && formTarget.stillInForm && formTarget.editorGone && /Edited on the form target/.test(formTarget.value), JSON.stringify(formTarget));

  // No enclosing form: a clear rejection, not a silent no-op.
  const noForm = await p.evaluate(async () => {
    try { await window.eds[2].save(); return { resolved: true }; }
    catch (e) { return { resolved: false, message: e.message }; }
  });
  check('save() without a form rejects with a clear message', noForm.resolved === false && /form/i.test(noForm.message), JSON.stringify(noForm));

  // autosave would reload the page on every tick, so it must not run in button mode.
  const autosave = await p.evaluate(async () => {
    const before = window.submitted.length;
    window.eds[0].setHTML('<p>Typed after saving</p>');
    await new Promise((r) => setTimeout(r, 250));
    return { before, after: window.submitted.length };
  });
  check('autosave does not submit in button mode', autosave.after === autosave.before, JSON.stringify(autosave));
  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} form-save checks pass`);
process.exit(ok === total ? 0 : 1);
