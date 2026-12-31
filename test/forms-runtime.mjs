// The standalone runtime used on published pages: conditions, visible-field serialization,
// browser validation and the aurora:formsubmit event, with no editor loaded.
import { launchBrowser, freshPage } from './helpers/browser.mjs';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const RUNTIME_URL = BASE + '/plugins/forms-runtime/aurora-forms-runtime.js';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (!pass && detail ? '  ' + String(detail).slice(0, 600) : ''));
};

const b = await launchBrowser();
const { context, page: p } = await freshPage(b, { width: 1000, height: 800 });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.setContent(`<!doctype html><html lang="en"><body>
    <form class="ad-form" action="/send" method="post">
      <div class="ad-form-field"><label for="source">Source</label>
        <select id="source" name="source"><option>Search</option><option>Other</option></select></div>
      <div class="ad-form-field" data-ad-show-if="source=Other"><label for="other">Other source</label>
        <input id="other" name="other" required></div>
      <label><input type="checkbox" name="contact" value="yes"> Contact me</label>
      <div class="ad-form-field" data-ad-show-if="contact=yes"><label for="email">Email</label>
        <input id="email" name="email" type="email"></div>
      <fieldset class="ad-form-field"><legend>Plan</legend>
        <label><input type="radio" name="plan" value="free" checked> Free</label>
        <label><input type="radio" name="plan" value="pro"> Pro</label></fieldset>
      <div class="ad-form-field" data-ad-show-if="plan=pro"><label for="seats">Seats</label>
        <input id="seats" name="seats" type="number"></div>
      <div class="ad-form-field"><label for="name">Name</label>
        <input id="name" name="name" required value="Ada"></div>
      <label><input type="checkbox" name="topics" value="one"> One</label>
      <label><input type="checkbox" name="topics" value="two"> Two</label>
      <input name="disabled" value="x" disabled>
      <label for="notes">Notes</label><textarea id="notes" name="notes"></textarea>
      <button type="submit" name="submit">Send</button>
    </form>
  </body></html>`);
  // Load by URL so the runtime can resolve its stylesheet from document.currentScript.src.
  await p.addScriptTag({ url: RUNTIME_URL });
  await p.waitForFunction(() => window.AuroraFormsRuntime && document.querySelector('[data-ad-show-if]').hidden);
  await p.waitForTimeout(20);

  const loaded = await p.evaluate(() => {
    const form = document.querySelector('form');
    const wrappers = Array.from(form.querySelectorAll('[data-ad-show-if]'));
    return { hidden: wrappers.map((w) => w.hidden), values: window.AuroraFormsRuntime.serialize(form).values };
  });
  check('conditions are applied when the runtime loads', loaded.hidden.every(Boolean), JSON.stringify(loaded));
  check('hidden conditional fields are left out of the payload',
    !('other' in loaded.values) && !('email' in loaded.values) && !('seats' in loaded.values)
      && loaded.values.source === 'Search' && loaded.values.name === 'Ada', JSON.stringify(loaded.values));

  const toggled = await p.evaluate(() => {
    const form = document.querySelector('form');
    const source = form.querySelector('[name="source"]');
    source.value = 'Other';
    source.dispatchEvent(new Event('change', { bubbles: true }));
    const other = form.querySelector('[name="other"]');
    other.value = 'Friend';
    form.querySelector('[name="contact"]').checked = true;
    form.querySelector('[name="contact"]').dispatchEvent(new Event('change', { bubbles: true }));
    form.querySelector('[name="email"]').value = 'ada@example.com';
    form.querySelector('[name="plan"][value="pro"]').checked = true;
    form.querySelector('[name="plan"][value="pro"]').dispatchEvent(new Event('change', { bubbles: true }));
    form.querySelector('[name="topics"][value="one"]').checked = true;
    form.querySelector('[name="topics"][value="two"]').checked = true;
    return {
      hidden: Array.from(form.querySelectorAll('[data-ad-show-if]')).map((w) => w.hidden),
      values: window.AuroraFormsRuntime.serialize(form).values
    };
  });
  check('a change reveals the matching conditional fields', toggled.hidden.every((hidden) => hidden === false),
    JSON.stringify(toggled.hidden));
  check('serialize includes visible fields and repeats checkbox names',
    toggled.values.other === 'Friend' && toggled.values.email === 'ada@example.com'
      && toggled.values.plan === 'pro' && Array.isArray(toggled.values.topics)
      && toggled.values.topics.join(',') === 'one,two', JSON.stringify(toggled.values));
  check('serialize skips disabled controls', !('disabled' in toggled.values), JSON.stringify(toggled.values));

  const hiddenValidation = await p.evaluate(() => {
    const form = document.querySelector('form');
    const source = form.querySelector('[name="source"]');
    source.value = 'Search';
    source.dispatchEvent(new Event('change', { bubbles: true }));
    form.querySelector('[name="other"]').value = '';
    return window.AuroraFormsRuntime.validate(form, { focus: false });
  });
  check('validate ignores required controls inside hidden conditions',
    hiddenValidation.valid === true, JSON.stringify(hiddenValidation.errors.map((e) => e.name)));

  const shownValidation = await p.evaluate(() => {
    const form = document.querySelector('form');
    const source = form.querySelector('[name="source"]');
    source.value = 'Other';
    source.dispatchEvent(new Event('change', { bubbles: true }));
    const other = form.querySelector('[name="other"]');
    other.value = '';
    const result = window.AuroraFormsRuntime.validate(form);
    return {
      valid: result.valid, errors: result.errors.map((e) => e.name),
      aria: other.getAttribute('aria-invalid'), focused: document.activeElement === other
    };
  });
  check('validate reports and focuses a visible required field',
    shownValidation.valid === false && shownValidation.errors[0] === 'other'
      && shownValidation.aria === 'true' && shownValidation.focused === true,
    JSON.stringify(shownValidation));

  const parity = await p.evaluate(() => {
    const form = document.createElement('form');
    form.innerHTML = '<input name="text" value="a"><input type="checkbox" name="box" value="yes" checked>'
      + '<input type="checkbox" name="off" value="no"><select name="pick"><option value="x" selected>X</option></select>'
      + '<textarea name="notes"></textarea>';
    form.querySelector('[name="notes"]').value = 'one\r\ntwo';
    document.body.appendChild(form);
    const native = {};
    new FormData(form).forEach((value, key) => {
      if (Object.prototype.hasOwnProperty.call(native, key)) {
        if (!Array.isArray(native[key])) native[key] = [native[key]];
        native[key].push(value);
      } else native[key] = value;
    });
    const payload = window.AuroraFormsRuntime.serialize(form).values;
    form.remove();
    return { native, payload };
  });
  check('serialize matches FormData for visible controls',
    JSON.stringify(parity.native) === JSON.stringify(parity.payload), JSON.stringify(parity));

  const shapes = await p.evaluate(() => {
    const runtime = window.AuroraFormsRuntime;
    const build = (attrs) => {
      const form = document.createElement('form');
      Object.keys(attrs).forEach((name) => form.setAttribute(name, attrs[name]));
      return form;
    };
    return {
      full: runtime.attributes(build({ action: '/send', method: 'GET', target: '_blank', dir: 'rtl' })),
      auto: runtime.attributes(build({ action: '/send', method: 'put', target: '_top', dir: 'auto' })),
      none: runtime.attributes(build({})),
      missing: runtime.attributes(null),
      autoDir: runtime.serialize(build({ action: '/send', method: 'get', dir: 'auto' })).dir
    };
  });
  check('attributes() normalizes action, method, target and dir',
    shapes.full.action === '/send' && shapes.full.method === 'get' && shapes.full.target === '_blank' && shapes.full.dir === 'rtl'
      && shapes.auto.action === '/send' && shapes.auto.method === 'post' && shapes.auto.target === '_self' && shapes.auto.dir === 'auto'
      && shapes.none.action === '' && shapes.none.method === 'post' && shapes.none.target === '_self' && shapes.none.dir === ''
      && shapes.missing.action === '' && shapes.missing.method === 'post' && shapes.missing.target === '_self' && shapes.missing.dir === ''
      && shapes.autoDir === 'auto', JSON.stringify(shapes));

  const nativeSubmit = await p.evaluate(() => {
    const form = document.querySelector('form');
    form.querySelector('[name="other"]').value = 'Friend';
    const event = new Event('submit', { bubbles: true, cancelable: true });
    form.dispatchEvent(event);
    return event.defaultPrevented;
  });
  check('a valid submit is left native when no listener handles the event', nativeSubmit === false);

  const submitted = await p.evaluate(() => {
    const form = document.querySelector('form');
    form.querySelector('[name="other"]').value = 'Friend';
    window.__submission = null;
    document.addEventListener('aurora:formsubmit', function (event) {
      event.preventDefault();
      window.__submission = { payload: event.detail.payload, form: event.detail.form === form };
    });
    form.querySelector('button[type="submit"]').click();
    return window.__submission;
  });
  check('a valid submit dispatches aurora:formsubmit instead of posting',
    submitted && submitted.form === true && submitted.payload.values.other === 'Friend'
      && p.url().indexOf('/send') < 0, JSON.stringify(submitted));

  const direct = await p.evaluate(() => {
    const form = document.querySelector('form');
    const result = window.AuroraFormsRuntime.validate(form, { focus: false });
    return { valid: result.valid, submit: window.AuroraFormsRuntime.submit(form) };
  });
  check('submit() returns the validated payload', direct.valid === true && direct.submit.valid === true
    && direct.submit.payload.values.name === 'Ada', JSON.stringify(direct.submit));

  const parser = await p.evaluate(() => {
    const runtime = window.AuroraFormsRuntime;
    const parsed = runtime.parseCondition('plan=pro&seats~=2|source!=Search');
    return {
      groups: parsed && parsed.groups,
      malformed: runtime.parseCondition('bad name=value'),
      bare: runtime.parseCondition('contact')
    };
  });
  check('conditions parse AND, OR, contains and not-equals terms',
    parser.groups && parser.groups.length === 2
      && parser.groups[0].length === 2 && parser.groups[0][0].op === '='
      && parser.groups[0][1].op === '~=' && parser.groups[1][0].op === '!='
      && parser.bare && parser.bare.groups[0][0].op === 'truthy', JSON.stringify(parser));
  check('a malformed condition is refused', parser.malformed === null, JSON.stringify(parser.malformed));

  const multi = await p.evaluate(() => {
    const host = document.createElement('div');
    host.innerHTML = '<form class="ad-form"><label>Kind <input name="kind" value="one"></label>'
      + '<label><input type="checkbox" name="pick" value="two"> Two</label>'
      + '<div class="ad-form-field" data-ad-show-if="kind=one&pick=two|kind!=one"><label>Extra <input name="extra"></label></div></form>';
    document.body.appendChild(host);
    const form = host.querySelector('form');
    const wrap = form.querySelector('[data-ad-show-if]');
    window.AuroraFormsRuntime.apply(form);
    const initial = wrap.hidden;
    form.querySelector('[name="pick"]').checked = true;
    window.AuroraFormsRuntime.apply(form);
    const matching = wrap.hidden;
    form.querySelector('[name="kind"]').value = 'two';
    form.querySelector('[name="pick"]').checked = false;
    window.AuroraFormsRuntime.apply(form);
    const other = wrap.hidden;
    const values = window.AuroraFormsRuntime.fieldValues(form, 'pick');
    host.remove();
    return { initial, matching, other, values };
  });
  check('AND and OR conditions read checkbox groups correctly',
    multi.initial === true && multi.matching === false && multi.other === false
      && JSON.stringify(multi.values) === '[]', JSON.stringify(multi));

  const errors = await p.evaluate(() => {
    const form = document.querySelector('form');
    form.querySelector('[name="name"]').value = '';
    const result = window.AuroraFormsRuntime.validate(form);
    const summary = form.parentNode.querySelector('.ad-form-errors');
    const control = form.querySelector('[name="name"]');
    return {
      valid: result.valid,
      summary: !!summary && summary.getAttribute('role') === 'alert',
      link: summary ? summary.querySelector('a').getAttribute('href') : '',
      described: control.getAttribute('aria-describedby') || '',
      errorText: !!document.getElementById(control.getAttribute('data-ad-error-id')),
      focus: document.activeElement === control
    };
  });
  check('validation builds a linked error summary and describes the field',
    errors.valid === false && errors.summary && errors.link === '#name'
      && errors.described.indexOf('_error') >= 0 && errors.errorText && errors.focus,
    JSON.stringify(errors));

  const localised = await p.evaluate(() => {
    const previous = document.documentElement.lang;
    document.documentElement.lang = 'de';
    const form = document.querySelector('form');
    const result = window.AuroraFormsRuntime.validate(form, { focus: false, summary: false });
    document.documentElement.lang = previous;
    return result.errors[0] && result.errors[0].message;
  });
  check('validation messages follow the page language',
    /erforderlich/i.test(localised || ''), JSON.stringify(localised));

  const reset = await p.evaluate(async () => {
    const form = document.querySelector('form');
    form.querySelector('[name="name"]').value = 'Ada';
    form.querySelector('[name="source"]').value = 'Other';
    form.querySelector('[name="source"]').dispatchEvent(new Event('change', { bubbles: true }));
    const before = form.querySelector('[data-ad-show-if]').hidden;
    form.reset();
    await new Promise((resolve) => setTimeout(resolve, 20));
    return { before, after: form.querySelector('[data-ad-show-if]').hidden };
  });
  check('reset reapplies the default field conditions', reset.before === false && reset.after === true,
    JSON.stringify(reset));

  const submitting = await p.evaluate(() => {
    const host = document.createElement('div');
    host.innerHTML = '<form class="ad-form" action="/x"><label>Email <input name="email" type="email" value="a@example.com"></label>'
      + '<button type="submit">Send</button></form>';
    document.body.appendChild(host);
    const form = host.querySelector('form');
    const button = form.querySelector('button');
    document.addEventListener('aurora:formsubmit', function (event) { event.preventDefault(); });
    button.click();
    const pending = {
      busy: form.getAttribute('aria-busy'), disabled: button.disabled,
      status: (form.parentNode.querySelector('.ad-form-status') || {}).textContent,
      key: (form.querySelector('[name="_idempotency"]') || {}).value
    };
    window.AuroraFormsRuntime.settle(form, true, 'Saved');
    const settled = {
      busy: form.hasAttribute('aria-busy'), disabled: button.disabled,
      status: (form.parentNode.querySelector('.ad-form-status') || {}).textContent,
      key: form.querySelector('[name="_idempotency"]').value
    };
    host.remove();
    return { pending, settled };
  });
  check('a submitted form is pending, guarded and idempotent',
    submitting.pending.busy === 'true' && submitting.pending.disabled === true
      && !!submitting.pending.key && /sending/i.test(submitting.pending.status || ''),
    JSON.stringify(submitting.pending));
  check('settle clears pending, restores the button and rotates the key',
    submitting.settled.busy === false && submitting.settled.disabled === false
      && submitting.settled.status === 'Saved' && submitting.settled.key
      && submitting.settled.key !== submitting.pending.key, JSON.stringify(submitting.settled));

  const css = await p.evaluate(() => {
    const link = document.querySelector('link[data-aurora-forms-css]');
    return link ? link.getAttribute('href') : '';
  });
  check('the standalone runtime links its published-form stylesheet', /\.css$/.test(css), css);
} finally {
  await context.close();
  await b.close();
}

if (errs.length) check('the runtime page produced no errors', false, errs.join(' | '));
else check('the runtime page produced no errors', true);
console.log(ok + '/' + total + ' forms runtime checks pass');
process.exit(ok === total ? 0 : 1);
