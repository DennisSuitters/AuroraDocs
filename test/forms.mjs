// The forms plugin: a builder that inserts a real form, an element editor used by the context
// menu, and a submit guard while the document is being edited.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { launchBrowser, freshPage } from './helpers/browser.mjs';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (!pass && detail ? '  ' + String(detail).slice(0, 600) : ''));
};

const pageFile = path.join(ROOT, '_forms-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>forms</title>
<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body><div id="host"></div><div id="seed"></div><div id="de"></div>
<script src="/dist/auroradocs.min.js"></script>
<script src="/plugins/forms-runtime/aurora-forms-runtime.js"></script>
<script src="/plugins/forms/aurora-forms.js"></script>
<script>
window.ready = AuroraDocs.create('#host', { id: 'forms-test', iconPath: '/icons/', langPath: '/lang/',
  plugins: ['forms'], initialContent: '<p>Before the form.</p>' }).then(function (ed) {
  window.ed = ed; window.forms = ed.getPlugin('forms'); return true;
});
window.seedReady = AuroraDocs.create('#seed', { id: 'forms-seed', iconPath: '/icons/', langPath: '/lang/',
  plugins: ['forms'], initialContent: '<div class="ad-form-block"><form class="ad-form" method="post" target="_self"><div class="ad-form-field"><label for="seed_source">Source</label><select id="seed_source" name="source"><option value="Search">Search</option><option value="Other">Other</option></select></div><div class="ad-form-field" data-ad-show-if="source=Other"><label for="seed_other">Other source</label><input id="seed_other" name="other" type="text"></div><div class="ad-form-actions"><button type="submit" class="ad-form-submit" name="submit">Send</button></div></form></div>' }).then(function (ed) {
  window.seedEd = ed; window.seedPlugin = ed.getPlugin('forms'); return true;
});
window.deReady = AuroraDocs.create('#de', { id: 'forms-de', lang: 'de', iconPath: '/icons/', langPath: '/lang/',
  plugins: ['forms'], initialContent: '<p>Deutsch.</p>' }).then(function (ed) {
  window.deEd = ed; window.dePlugin = ed.getPlugin('forms'); return true;
});
</script></body></html>`);

const b = await launchBrowser();
const { context, page: p } = await freshPage(b, { width: 1280, height: 900 });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

const dialog = (type) => p.locator(`.aurora-dialog[data-modal="${type}"]`);
const field = (name, type = 'forms') => p.locator(`.aurora-dialog[data-modal="${type}"] .ad-form-input[data-forms-field="${name}"]`);
const rowCount = () => p.locator('.aurora-dialog[data-modal="forms"] [data-forms-element]').count();

try {
  await p.goto(BASE + '/_forms-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.forms && window.ed && window.seedEd && window.seedPlugin
    && window.deEd && window.dePlugin, null, { timeout: 15000 });

  // A saved document's conditional fields must be applied on load, without touching a control.
  const seeded = await p.evaluate(() => {
    const form = window.seedEd.editable.querySelector('form.ad-form');
    const wrapper = form.querySelector('[data-ad-show-if]');
    const control = form.querySelector('[name="other"]');
    const html = window.seedEd.getHTML();
    const before = { hidden: wrapper.hidden, disabled: control.disabled };
    const select = form.querySelector('[name="source"]');
    select.value = 'Other';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return { html, before, after: { hidden: wrapper.hidden, disabled: control.disabled } };
  });
  check('a saved conditional field is hidden when the editor loads',
    seeded.before.hidden === true && seeded.before.disabled === false, JSON.stringify(seeded.before));
  check('a saved conditional field is not stored hidden or disabled',
    !/\shidden[\s=>]/.test(seeded.html) && !/\sdisabled[\s=>]/.test(seeded.html), seeded.html.slice(0, 240));
  check('the loaded condition reacts to its controlling field',
    seeded.after.hidden === false && seeded.after.disabled === false, JSON.stringify(seeded.after));

  // Open the builder from the command, and check the default shape.
  await p.evaluate(() => window.ed.exec('forms'));
  await dialog('forms').waitFor({ state: 'visible', timeout: 5000 });
  check('the forms command opens the builder', await dialog('forms').isVisible());
  check('the builder starts with a text field and a submit button', await rowCount() === 2, await rowCount());
  check('the builder is labelled and focused', await p.evaluate(() =>
    document.activeElement && document.activeElement.getAttribute('data-forms-field') === 'action'));

  // An unsafe action is refused and nothing is inserted.
  await field('action').fill('javascript:alert(1)');
  await p.locator('[data-forms-action="insert-form"]').click();
  const error = p.locator('.aurora-dialog[data-modal="forms"] .ad-form-error');
  check('an unsafe action is refused', await error.isVisible() && /http/.test(await error.textContent()));
  check('the refused form was not inserted', await p.evaluate(() => window.forms.forms().length) === 0);

  await field('action').fill('https://example.com/join');
  await field('method').selectOption('get');
  await field('target').selectOption('_blank');
  await field('form-name').fill('signup');
  await field('submit-label').fill('Join now');
  check('a cross-origin action names its destination',
    await p.locator('.ad-form-trust').isVisible()
      && /example\.com/.test(await p.locator('.ad-form-trust').textContent()));
  await p.locator('[data-forms-action="insert-form"]').click();
  check('an unconfirmed cross-origin form is not inserted',
    await p.evaluate(() => window.forms.forms().length) === 0 && await error.isVisible());
  await p.locator('[data-forms-field="trust"]').check();
  await p.locator('[data-forms-action="insert-form"]').click();
  await dialog('forms').waitFor({ state: 'detached', timeout: 5000 });

  const inserted = await p.evaluate(() => {
    const forms = window.forms.forms();
    const form = forms[0];
    return {
      count: forms.length,
      action: form && form.getAttribute('action'),
      method: form && form.getAttribute('method'),
      target: form && form.getAttribute('target'),
      id: form && form.getAttribute('id'),
      input: form && !!form.querySelector('input[type="text"][name="name"][required]'),
      submit: form && form.querySelector('button[type="submit"]').textContent
    };
  });
  check('the builder inserts one real form', inserted.count === 1, JSON.stringify(inserted));
  check('the form keeps its action, method, target and name',
    inserted.action === 'https://example.com/join' && inserted.method === 'get'
      && inserted.target === '_blank' && inserted.id === 'signup', JSON.stringify(inserted));
  check('the default text field and submit label are inserted', inserted.input === true && inserted.submit === 'Join now',
    JSON.stringify(inserted));

  // A config with a select and radio group goes through insertForm().
  const complex = await p.evaluate(() => {
    const form = window.forms.insertForm({
      action: '/submit', method: 'post', target: '_self', name: 'survey', submitLabel: 'Send',
      elements: [
        { type: 'select', label: 'Choice', name: 'choice', required: true, options: ['One', 'Two'] },
        { type: 'radio', label: 'Pick one', name: 'pick', required: false, options: ['A', 'B'] },
        { type: 'textarea', label: 'Notes', name: 'notes', required: false, placeholder: 'Tell us' },
        { type: 'submit', label: 'Send', name: 'submit' }
      ]
    });
    return {
      exists: !!form,
      select: form && form.querySelectorAll('select[name="choice"] option').length,
      radios: form && form.querySelectorAll('input[type="radio"][name="pick"]').length,
      textarea: form && !!form.querySelector('textarea[name="notes"]')
    };
  });
  check('select and radio options are inserted', complex.exists && complex.select === 2 && complex.radios === 2,
    JSON.stringify(complex));
  check('a textarea is inserted', complex.textarea === true, JSON.stringify(complex));

  const read = await p.evaluate(() => window.forms.readForm(window.forms.forms()[1]));
  check('readForm round-trips the form settings and elements',
    read && read.action === '/submit' && read.name === 'survey' && read.elements.length === 4
      && read.elements[0].options.join(',') === 'One,Two', JSON.stringify(read));

  // The extended field model: help, default value, limits, pattern and a form direction.
  const extended = await p.evaluate(() => {
    const form = window.forms.insertForm({
      action: '/join', method: 'post', target: '_self', name: 'extended', submitLabel: 'Go',
      dir: 'rtl', privacy: 'standard',
      elements: [
        { type: 'text', label: 'Full name', name: 'full_name', help: 'As on your ID', required: true,
          autocomplete: 'name', pattern: '[A-Za-z ]+' },
        { type: 'number', label: 'Age', name: 'age', min: '18', max: '120', step: '1' },
        { type: 'textarea', label: 'Bio', name: 'bio', rows: 6, value: 'Hello' }
      ]
    });
    const input = form && form.querySelector('input[name="full_name"]');
    const help = form && form.querySelector('.ad-form-help');
    return {
      exists: !!form,
      dir: form && form.getAttribute('dir'),
      help: help && help.textContent,
      described: input && input.getAttribute('aria-describedby') === help.id,
      autocomplete: input && input.getAttribute('autocomplete'),
      pattern: input && input.getAttribute('pattern'),
      min: form && form.querySelector('input[name="age"]').getAttribute('min'),
      rows: form && form.querySelector('textarea[name="bio"]').getAttribute('rows'),
      value: form && form.querySelector('textarea[name="bio"]').value,
      read: form && window.forms.readForm(form)
    };
  });
  check('help text, autofill and limits reach the saved markup',
    extended.exists && extended.help === 'As on your ID' && extended.described === true
      && extended.autocomplete === 'name' && extended.pattern === '[A-Za-z ]+'
      && extended.min === '18' && extended.rows === '6' && extended.value === 'Hello', JSON.stringify(extended));
  check('the form direction and field settings round-trip',
    extended.dir === 'rtl' && extended.read.dir === 'rtl' && extended.read.elements[0].help === 'As on your ID'
      && extended.read.elements[1].max === '120' && extended.read.elements[2].rows === '6', JSON.stringify(extended.read));

  // Conditional fields follow another control.
  const conditional = await p.evaluate(() => {
    const form = window.forms.insertForm({
      action: '/survey', elements: [
        { type: 'select', label: 'Source', name: 'source', options: ['Search', 'Other'] },
        { type: 'text', label: 'Other source', name: 'other', showIf: 'source', showIfValue: 'Other' },
        { type: 'submit', label: 'Send', name: 'submit' }
      ]
    });
    const wrapper = form.querySelector('[data-ad-show-if]');
    const control = form.querySelector('[name="other"]');
    const before = { hidden: wrapper.hidden };
    const beforeValues = window.forms.serialize(form).values;
    form.querySelector('[name="source"]').value = 'Other';
    form.querySelector('[name="source"]').dispatchEvent(new Event('change', { bubbles: true }));
    const after = { hidden: wrapper.hidden, disabled: control.disabled };
    return { attr: wrapper.getAttribute('data-ad-show-if'), before, after, beforeValues };
  });
  check('a conditional field is hidden until its value matches',
    conditional.attr === 'source=Other' && conditional.before.hidden === true
      && conditional.after.hidden === false && conditional.after.disabled === false,
    JSON.stringify(conditional));
  check('a hidden conditional field is left out of the payload',
    !('other' in conditional.beforeValues) && conditional.beforeValues.source === 'Search',
    JSON.stringify(conditional.beforeValues));

  // A condition must name another field, not itself, and the graph must not loop.
  const badConditions = await p.evaluate(() => {
    const before = window.forms.forms().length;
    const notices = [];
    const original = window.ed.notify;
    window.ed.notify = function (message, kind) { notices.push(String(message)); return original.call(this, message, kind); };
    const base = { type: 'submit', label: 'Send', name: 'submit' };
    const missing = window.forms.insertForm({ action: '/bad', elements: [
      { type: 'text', label: 'A', name: 'a', showIf: 'nowhere' }, base
    ] });
    const self = window.forms.insertForm({ action: '/bad', elements: [
      { type: 'text', label: 'Loop', name: 'loop', showIf: 'loop' }, base
    ] });
    const cycle = window.forms.insertForm({ action: '/bad', elements: [
      { type: 'text', label: 'A', name: 'a', showIf: 'b' },
      { type: 'text', label: 'B', name: 'b', showIf: 'a' }, base
    ] });
    window.ed.notify = original;
    return { before, after: window.forms.forms().length, missing: !!missing, self: !!self, cycle: !!cycle, notices };
  });
  check('a condition must name another field',
    badConditions.missing === false && badConditions.after === badConditions.before
      && badConditions.notices.some((n) => /not a field/i.test(n)), JSON.stringify(badConditions));
  check('a field cannot depend on itself',
    badConditions.self === false && badConditions.notices.some((n) => /itself/i.test(n)), JSON.stringify(badConditions));
  check('conditional fields cannot loop',
    badConditions.cycle === false && badConditions.notices.some((n) => /loop/i.test(n)), JSON.stringify(badConditions));

  // The event payload matches FormData's line-ending normalisation.
  const lineEndings = await p.evaluate(() => {
    const form = window.forms.insertForm({ action: '/lines', elements: [
      { type: 'textarea', label: 'Lines', name: 'lines' },
      { type: 'submit', label: 'Send', name: 'submit' }
    ] });
    const area = form.querySelector('[name="lines"]');
    Object.defineProperty(area, 'value', { configurable: true, value: 'one\r\ntwo\rthree' });
    return window.forms.serialize(form).values.lines;
  });
  check('serialize normalises CRLF and CR to LF', lineEndings === 'one\ntwo\nthree', JSON.stringify(lineEndings));

  // The advanced expression uses the same runtime engine as a published page: OR, AND and the
  // contains/starts/not operators all apply while the builder is open.
  const advanced = await p.evaluate(() => {
    const form = window.forms.insertForm({ action: '/advanced', elements: [
      { type: 'select', label: 'Source', name: 'source', options: ['One', 'Two'] },
      { type: 'text', label: 'Code', name: 'code' },
      { type: 'text', label: 'Advanced', name: 'advanced', showIfExpression: 'source=Two | code~=vip' },
      { type: 'text', label: 'Strict', name: 'strict', showIfExpression: 'source=Two & code^=vip' },
      { type: 'submit', label: 'Send', name: 'submit' }
    ] });
    const wrap = (name) => form.querySelector('[name="' + name + '"]').closest('[data-ad-show-if]');
    const set = (name, value) => {
      const control = form.querySelector('[name="' + name + '"]');
      control.value = value;
      control.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const read = () => ({ advanced: wrap('advanced') ? wrap('advanced').hidden : null, strict: wrap('strict') ? wrap('strict').hidden : null });
    const initial = read();
    set('code', 'vip-123');
    const withCode = read();
    set('source', 'Two');
    const both = read();
    set('source', 'One');
    const one = read();
    return {
      attr: wrap('advanced') ? wrap('advanced').getAttribute('data-ad-show-if') : null,
      html: form ? form.outerHTML.slice(0, 1200) : 'no form',
      initial, withCode, both, one
    };
  });
  check('an advanced OR/contains expression is stored verbatim',
    advanced.attr === 'source=Two | code~=vip', advanced.attr);
  check('an advanced expression hides until one OR branch matches',
    advanced.initial.advanced === true && advanced.withCode.advanced === false
      && advanced.both.advanced === false, JSON.stringify(advanced));
  check('AND and starts-with apply in one expression',
    advanced.initial.strict === true && advanced.withCode.strict === true
      && advanced.both.strict === false && advanced.one.strict === true, JSON.stringify(advanced));

  const shared = await p.evaluate(() => {
    const form = document.querySelector('form[action="/advanced"]');
    const original = window.AuroraFormsRuntime.apply;
    let calls = 0;
    window.AuroraFormsRuntime.apply = function (root) { calls++; return original.call(this, root); };
    window.forms.applyConditions(form);
    window.AuroraFormsRuntime.apply = original;
    return calls;
  });
  check('the builder applies conditions through the shared runtime', shared === 1, String(shared));

  const badExpression = await p.evaluate(() => {
    const notices = [];
    const original = window.ed.notify;
    window.ed.notify = function (message, kind) { notices.push(String(message)); return original.call(this, message, kind); };
    const before = window.forms.forms().length;
    const missing = window.forms.insertForm({ action: '/bad-expression', elements: [
      { type: 'text', label: 'A', name: 'a', showIfExpression: 'nowhere=1' },
      { type: 'submit', label: 'Send', name: 'submit' }
    ] });
    const cycle = window.forms.insertForm({ action: '/bad-expression', elements: [
      { type: 'text', label: 'A', name: 'a', showIfExpression: 'b=1 & c=2' },
      { type: 'text', label: 'B', name: 'b', showIfExpression: 'a=1 | c=3' },
      { type: 'text', label: 'C', name: 'c' },
      { type: 'submit', label: 'Send', name: 'submit' }
    ] });
    window.ed.notify = original;
    return { before, after: window.forms.forms().length, missing: !!missing, cycle: !!cycle, notices };
  });
  check('an advanced condition must name existing fields',
    badExpression.missing === false && badExpression.after === badExpression.before
      && badExpression.notices.some((n) => /not a field/i.test(n)), JSON.stringify(badExpression));
  check('an advanced condition cannot create a cycle',
    badExpression.cycle === false && badExpression.notices.some((n) => /loop/i.test(n)),
    JSON.stringify(badExpression));

  const schema = await p.evaluate(() => {
    const form = document.querySelector('form[action="/advanced"]');
    const code = form.querySelector('[name="code"]');
    code.setAttribute('required', '');
    code.setAttribute('minlength', '3');
    code.setAttribute('maxlength', '12');
    code.setAttribute('pattern', '[a-z0-9-]+');
    return window.forms.schema(form);
  });
  const byName = Object.fromEntries((schema && schema.fields || []).map((f) => [f.name, f]));
  check('schema() describes the form and every editable field',
    schema && schema.version === 1 && schema.action === '/advanced' && schema.method === 'post'
      && !!byName.source && !!byName.code && !!byName.advanced && !!byName.strict
      && !byName.submit, JSON.stringify(schema));
  check('schema() carries options, required, limits, pattern and the raw condition',
    byName.source.options.join(',') === 'One,Two' && byName.code.required === true
      && byName.code.minLength === 3 && byName.code.maxLength === 12
      && byName.code.pattern === '[a-z0-9-]+'
      && byName.advanced.condition === 'source=Two | code~=vip'
      && byName.strict.condition === 'source=Two & code^=vip', JSON.stringify(schema));

  // The sanitizer's legacy expression allowlist is being widened in parallel; this direct DOM
  // check still proves the shared engine handles not-equals and starts-with in the editor.
  const operators = await p.evaluate(() => {
    const form = document.querySelector('form[action="/advanced"]');
    const wrapper = form.querySelector('[name="strict"]').closest('.ad-form-field');
    const source = form.querySelector('[name="source"]');
    const code = form.querySelector('[name="code"]');
    wrapper.setAttribute('data-ad-show-if', 'source!=One & code^=vip');
    source.value = 'One'; code.value = 'vip-1';
    window.forms.applyConditions(form);
    const one = wrapper.hidden;
    source.value = 'Two';
    window.forms.applyConditions(form);
    return { one, two: wrapper.hidden };
  });
  check('shared conditions evaluate not-equals and starts-with',
    operators.one === true && operators.two === false, JSON.stringify(operators));

  // A change inside one form applies that form's conditions, not every form in the document.
  const scoped = await p.evaluate(() => {
    const make = (source) => window.forms.insertForm({ action: '/scoped-' + source, elements: [
      { type: 'select', label: 'Source', name: 'source', options: ['One', 'Two'] },
      { type: 'text', label: 'Other', name: 'other', showIf: 'source', showIfValue: 'Two' },
      { type: 'submit', label: 'Send', name: 'submit' }
    ] });
    const first = make('a');
    const second = make('b');
    const otherWrapper = second.querySelector('[data-ad-show-if]');
    let reads = 0;
    const original = otherWrapper.getAttribute;
    otherWrapper.getAttribute = function (name) {
      if (name === 'data-ad-show-if') reads++;
      return original.call(this, name);
    };
    const select = first.querySelector('[name="source"]');
    select.value = 'Two';
    window.ed.emit('change', { target: select });
    otherWrapper.getAttribute = original;
    return {
      first: first.querySelector('[data-ad-show-if]').hidden,
      second: second.querySelector('[data-ad-show-if]').hidden,
      reads
    };
  });
  check('a controller change applies only its own form',
    scoped.first === false && scoped.second === true && scoped.reads === 0, JSON.stringify(scoped));

  // Accessible validation, serialisation and the submit event.
  const pipeline = await p.evaluate(() => {
    const form = window.forms.insertForm({
      action: '/send', elements: [
        { type: 'text', label: 'Name', name: 'name', required: true, value: 'Ada' },
        { type: 'email', label: 'Email', name: 'email', required: true, value: 'not-an-email' },
        { type: 'submit', label: 'Send', name: 'submit' }
      ]
    });
    const invalid = window.forms.validate(form, { focus: false, summary: false });
    const email = form.querySelector('[name="email"]');
    const aria = email.getAttribute('aria-invalid');
    email.value = 'ada@example.com';
    const valid = window.forms.validate(form, { focus: false, summary: false });
    let payload = null;
    const listener = function (p) { payload = p; };
    window.ed.on('formsubmit', listener);
    const submitted = window.forms.submit(form);
    window.ed.off('formsubmit', listener);
    return {
      invalid: invalid.valid, message: invalid.errors[0] && invalid.errors[0].message,
      aria: aria, valid: valid.valid, ok: submitted.ok,
      values: payload && payload.values, action: payload && payload.action
    };
  });
  check('validation refuses a bad email and marks the control',
    pipeline.invalid === false && /valid email/i.test(pipeline.message || '') && pipeline.aria === 'true',
    JSON.stringify(pipeline));
  check('validation passes once the value is fixed', pipeline.valid === true && pipeline.ok === true, JSON.stringify(pipeline));
  check('submit() emits the destination and values',
    pipeline.action === '/send' && pipeline.values.name === 'Ada' && pipeline.values.email === 'ada@example.com',
    JSON.stringify(pipeline.values));

  // Strict privacy refuses another origin and sensitive field names.
  const privacy = await p.evaluate(() => {
    const count = window.forms.forms().length;
    const external = window.forms.insertForm({
      action: 'https://elsewhere.example/post', privacy: 'strict',
      elements: [{ type: 'text', label: 'Name', name: 'name' }, { type: 'submit', label: 'Send', name: 'submit' }]
    });
    const sensitive = window.forms.insertForm({
      privacy: 'strict',
      elements: [{ type: 'text', label: 'Card number', name: 'card_number' }, { type: 'submit', label: 'Send', name: 'submit' }]
    });
    const local = window.forms.insertForm({
      action: '/local', privacy: 'strict',
      elements: [{ type: 'email', label: 'Email', name: 'email', autocomplete: 'email' }, { type: 'submit', label: 'Send', name: 'submit' }]
    });
    return {
      count: count, after: window.forms.forms().length, external: !!external, sensitive: !!sensitive,
      local: !!local,
      auto: local && local.querySelector('[name="email"]').getAttribute('autocomplete')
    };
  });
  check('strict privacy refuses another origin and sensitive names',
    privacy.external === false && privacy.sensitive === false && privacy.after === privacy.count + 1,
    JSON.stringify(privacy));
  check('strict privacy keeps a local form and defaults autofill',
    privacy.local === true && privacy.auto === 'email', JSON.stringify(privacy));

  // The shared sanitiser keeps the conditional selector but drops an unsafe one.
  const sanitized = await p.evaluate(() => ({
    html: window.ed.getHTML(),
    bad: AuroraDocs.sanitize('<form data-ad-show-if="a<b"><input name="x"></form>'),
    secret: AuroraDocs.sanitize('<form><input type="password" name="pw"><input type="file" name="upload"></form>')
  }));
  check('saved HTML keeps conditional fields',
    /data-ad-show-if="source=Other"/.test(sanitized.html), sanitized.html.slice(0, 300));
  check('the sanitiser drops a malformed conditional selector',
    !/data-ad-show-if/.test(sanitized.bad), sanitized.bad);
  check('the sanitiser refuses password and file inputs',
    !/type="(password|file)"/.test(sanitized.secret), sanitized.secret);

  // Right-click the first input: the context menu offers form and element editing.
  const formSelector = '.aurora-editable form.ad-form';
  await p.locator(`${formSelector} input[name="name"]`).first().click({ button: 'right' });
  await p.waitForSelector('.aurora-contextmenu', { state: 'visible' });
  const menu = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-contextmenu button'))
    .map((b) => b.textContent.trim()).filter(Boolean));
  check('the form context menu offers edit, duplicate, add and remove',
    menu.some((x) => /edit form/i.test(x)) && menu.some((x) => /edit element/i.test(x))
      && menu.some((x) => /duplicate/i.test(x)) && menu.some((x) => /add element after/i.test(x))
      && menu.some((x) => /^remove$/i.test(x)), menu.join(', '));

  await p.keyboard.press('Escape');
  await p.locator(`${formSelector} .ad-form-field label`).first().click({ button: 'right' });
  await p.waitForSelector('.aurora-contextmenu', { state: 'visible' });
  const labelMenu = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-contextmenu button'))
    .map((b) => b.textContent.trim()).filter(Boolean));
  check('right-clicking a field label offers the element editor', labelMenu.some((x) => /edit element/i.test(x)), labelMenu.join(', '));

  await p.locator('.aurora-contextmenu button', { hasText: /edit element/i }).click();
  await dialog('forms-element').waitFor({ state: 'visible', timeout: 5000 });
  await field('label', 'forms-element').fill('Full name');
  await p.locator('[data-forms-action="save-element"]').click();
  await dialog('forms-element').waitFor({ state: 'detached', timeout: 5000 });
  check('editing an element from the context menu updates its label',
    await p.evaluate(() => /Full name/.test(window.forms.forms()[0].querySelector('label').textContent)));

  // Add element after, then duplicate and remove it, all through the context menu.
  await p.locator(`${formSelector} input[name="name"]`).first().click({ button: 'right' });
  await p.locator('.aurora-contextmenu button', { hasText: /add element after/i }).click();
  await dialog('forms-element').waitFor({ state: 'visible', timeout: 5000 });
  await field('label', 'forms-element').fill('Extra');
  await p.locator('[data-forms-action="save-element"]').click();
  await dialog('forms-element').waitFor({ state: 'detached', timeout: 5000 });
  check('adding an element after a field inserts another field',
    await p.evaluate(() => window.forms.forms()[0].querySelectorAll('.ad-form-field').length === 2));

  await p.locator(`${formSelector} input[name="name"]`).first().click({ button: 'right' });
  await p.locator('.aurora-contextmenu button', { hasText: /duplicate/i }).click();
  check('duplicating a field adds one', await p.evaluate(() => window.forms.forms()[0].querySelectorAll('.ad-form-field').length === 3));

  await p.locator(`${formSelector} input[name="name"]`).first().click({ button: 'right' });
  await p.locator('.aurora-contextmenu button', { hasText: /^remove$/i }).click();
  check('removing a field removes one', await p.evaluate(() => window.forms.forms()[0].querySelectorAll('.ad-form-field').length === 2));

  // Edit the whole form from the context menu, changing the action.
  await p.locator(`${formSelector} input`).first().click({ button: 'right' });
  await p.locator('.aurora-contextmenu button', { hasText: /edit form/i }).click();
  await dialog('forms').waitFor({ state: 'visible', timeout: 5000 });
  await field('action').fill('/updated');
  await p.locator('[data-forms-action="insert-form"]').click();
  await dialog('forms').waitFor({ state: 'detached', timeout: 5000 });
  check('editing the form round-trips its settings',
    await p.evaluate(() => window.forms.forms()[0].getAttribute('action') === '/updated'));

  const prevented = await p.evaluate(() => {
    const form = window.forms.forms()[0];
    const event = new Event('submit', { bubbles: true, cancelable: true });
    form.dispatchEvent(event);
    return event.defaultPrevented;
  });
  check('submitting a form in the editor is prevented', prevented === true);

  // Inserting above an existing form must return the new form, not the old one now in last place.
  const above = await p.evaluate(() => {
    const ed = window.ed;
    const paragraph = ed.editable.querySelector('p');
    const range = document.createRange();
    range.setStart(paragraph.firstChild || paragraph, 0);
    range.collapse(true);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    ed.editable.focus();
    const before = window.forms.forms();
    const oldAction = before[0].getAttribute('action');
    const inserted = window.forms.insertForm({
      action: '/above', method: 'post', name: 'above', submitLabel: 'Send',
      elements: [{ type: 'text', label: 'Top', name: 'top' }, { type: 'submit', label: 'Send', name: 'submit' }]
    });
    const after = window.forms.forms();
    return {
      before: before.length, after: after.length,
      returned: inserted && inserted.getAttribute('action'),
      returnedIsFirst: inserted === after[0],
      first: after[0] && after[0].getAttribute('action'),
      oldStillSecond: after[1] === before[0],
      oldAction: oldAction, oldActionAfter: before[0].getAttribute('action')
    };
  });
  check('a form inserted above an existing one is identified as the new form',
    above.after === above.before + 1 && above.returned === '/above' && above.returnedIsFirst === true
      && above.first === '/above', JSON.stringify(above));
  check('the existing form below keeps its settings',
    above.oldStillSecond === true && above.oldAction === above.oldActionAfter, JSON.stringify(above));

  // Generated copy follows the editor language, not the English template literals.
  await p.evaluate(() => window.dePlugin.openBuilder());
  await dialog('forms').waitFor({ state: 'visible', timeout: 5000 });
  await field('template').selectOption('contact');
  await p.locator('[data-forms-action="apply-template"]').click();
  const deLabels = await p.locator('.aurora-dialog[data-modal="forms"] .ad-form-element-label').allTextContents();
  check('German templates fill the builder with German labels',
    deLabels.includes('Nachricht') && !deLabels.includes('Message'), deLabels.join(', '));
  await p.locator('[data-forms-action="insert-form"]').click();
  await dialog('forms').waitFor({ state: 'detached', timeout: 5000 });
  const deInserted = await p.evaluate(() => {
    const forms = window.dePlugin.forms();
    const form = forms[forms.length - 1];
    return {
      labels: Array.prototype.map.call(form.querySelectorAll('label'), (l) => l.textContent.trim()),
      submit: form.querySelector('button[type="submit"]').textContent.trim()
    };
  });
  check('a German template inserts German labels',
    deInserted.labels.includes('Nachricht') && deInserted.submit === 'Nachricht senden', JSON.stringify(deInserted));
  const deDefault = await p.evaluate(() => {
    const form = window.dePlugin.insertForm({ action: '/de' });
    return {
      labels: Array.prototype.map.call(form.querySelectorAll('.ad-form-field label'), (l) => l.textContent.trim()),
      submit: form.querySelector('button[type="submit"]').textContent.trim()
    };
  });
  check('German default fields and submit use German labels',
    deDefault.labels.includes('Name') && deDefault.submit === 'Senden', JSON.stringify(deDefault));

  // A new form keeps an unsaved draft, and the survey template fills the builder.
  await p.evaluate(() => window.ed.exec('forms'));
  await dialog('forms').waitFor({ state: 'visible', timeout: 5000 });
  await field('template').selectOption('survey');
  await p.locator('[data-forms-action="apply-template"]').click();
  check('the survey template fills the builder', await rowCount() === 5, await rowCount());
  await p.locator('.aurora-dialog[data-modal="forms"] .ad-form-modal-foot .aurora-btn').click();
  await dialog('forms').waitFor({ state: 'detached', timeout: 5000 });

  await p.evaluate(() => window.ed.exec('forms'));
  await dialog('forms').waitFor({ state: 'visible', timeout: 5000 });
  check('an unsaved new form offers its draft back', await p.locator('.ad-form-draft').isVisible());
  await p.locator('[data-forms-action="restore-draft"]').click();
  check('restoring the draft restores its fields', await rowCount() === 5, await rowCount());
  await p.locator('.aurora-dialog[data-modal="forms"] .ad-form-modal-foot .aurora-btn').click();
  await dialog('forms').waitFor({ state: 'detached', timeout: 5000 });

  await p.evaluate(() => window.ed.exec('forms'));
  await dialog('forms').waitFor({ state: 'visible', timeout: 5000 });
  await p.locator('[data-forms-action="discard-draft"]').click();
  check('discarding the draft removes it from storage',
    await p.evaluate(() => !localStorage.getItem('aurora-forms-draft:forms-test')));
  await p.locator('.aurora-dialog[data-modal="forms"] .ad-form-modal-foot .aurora-btn').click();
  await dialog('forms').waitFor({ state: 'detached', timeout: 5000 });

  const saved = await p.evaluate(() => window.ed.getHTML());
  check('saved HTML keeps the form and its controls',
    /<form[^>]*class="ad-form"/.test(saved) && /<input/.test(saved) && /<button[^>]*type="submit"/.test(saved), saved.slice(0, 500));
  check('escaped labels cannot become markup', !/<script>/.test(saved));
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already gone */ }
}

console.log(`${ok}/${total} forms checks pass`);
if (ok !== total) process.exitCode = 1;
