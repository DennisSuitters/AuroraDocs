/* Aurora forms runtime: applies saved forms' conditional fields and submit events on a published
 * page, without the editor. Load it after the markup and listen for aurora:formsubmit. */
(function (global) {
  'use strict';

  var ATTRIBUTE = 'data-ad-show-if';
  var EVENT = 'aurora:formsubmit';
  var NAME = /^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}$/;
  var TERM = /^([A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63})(?:(!=|~=|\^=|\$=|=)([\s\S]*))?$/;
  var roots = [];
  var pending = [];
  var scriptUrl = '';
  var customStrings = null;
  var fieldSeq = 0;
  var scriptNoCss = false;
  try {
    var currentScript = global.document.currentScript;
    scriptUrl = (currentScript && currentScript.src) || '';
    scriptNoCss = !!(currentScript && currentScript.hasAttribute && currentScript.hasAttribute('data-aurora-no-css'));
  } catch (e) {}

  var STRINGS = {
    en: {
      summary: 'Please check the fields below.',
      required: '{label} is required.',
      email: '{label} must be an email address.',
      url: '{label} must be a web address.',
      pattern: '{label} does not match the requested format.',
      range: '{label} is outside the allowed range.',
      invalid: '{label} is not valid.',
      sending: 'Sending…',
      sent: 'Sent.',
      failed: 'Could not send. Please try again.',
      next: 'Next',
      back: 'Back'
    },
    de: {
      summary: 'Bitte prüfen Sie die Felder unten.',
      required: '{label} ist erforderlich.',
      email: '{label} muss eine E-Mail-Adresse sein.',
      url: '{label} muss eine Webadresse sein.',
      pattern: '{label} entspricht nicht dem gewünschten Format.',
      range: '{label} liegt außerhalb des erlaubten Bereichs.',
      invalid: '{label} ist ungültig.',
      sending: 'Wird gesendet…',
      sent: 'Gesendet.',
      failed: 'Konnte nicht gesendet werden. Bitte erneut versuchen.',
      next: 'Weiter',
      back: 'Zurück'
    }
  };

  function language() {
    var lang = '';
    try { lang = String(global.document.documentElement.lang || '').toLowerCase(); } catch (e) {}
    return lang.indexOf('de') === 0 ? 'de' : 'en';
  }

  function t(key, vars) {
    var table = customStrings && customStrings[key] !== undefined
      ? customStrings
      : STRINGS[language()] || STRINGS.en;
    var text = table[key] !== undefined ? table[key] : (STRINGS.en[key] || '');
    return String(text).replace(/\{(\w+)\}/g, function (all, name) {
      return vars && vars[name] !== undefined ? vars[name] : all;
    });
  }

  function setStrings(next) {
    customStrings = next && typeof next === 'object' ? next : null;
  }

  function parseTerm(raw) {
    var text = String(raw == null ? '' : raw).trim();
    var match = TERM.exec(text);
    if (!match) return null;
    return {
      field: match[1],
      op: match[2] || 'truthy',
      value: match[3] === undefined ? '' : match[3]
    };
  }

  /** A parsed condition, or null when it is malformed. Legacy `field=value` is one term. */
  function parseCondition(raw) {
    if (raw && typeof raw === 'object' && Array.isArray(raw.groups)) return raw;
    var text = String(raw == null ? '' : raw).trim();
    if (!text) return null;
    var groups = [];
    var orParts = text.split('|');
    for (var i = 0; i < orParts.length; i++) {
      var andParts = orParts[i].split('&');
      var group = [];
      for (var j = 0; j < andParts.length; j++) {
        var term = parseTerm(andParts[j]);
        if (!term) return null;
        group.push(term);
      }
      if (!group.length) return null;
      groups.push(group);
    }
    return groups.length ? { groups: groups } : null;
  }

  /** Every submitted value a native form would give this name, in document order. */
  function fieldValues(form, name) {
    if (!form || !form.elements) return null;
    var values = [];
    var found = false;
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.name !== name || el.disabled) return;
      found = true;
      if (el.type === 'checkbox' || el.type === 'radio') {
        if (el.checked) values.push(el.value || 'on');
        return;
      }
      if (el.nodeName === 'SELECT' && el.multiple) {
        Array.prototype.forEach.call(el.options, function (option) {
          if (option.selected && !option.disabled) values.push(String(option.value));
        });
        return;
      }
      values.push(String(el.value == null ? '' : el.value));
    });
    return found ? values : null;
  }

  function termHolds(form, term) {
    var values = fieldValues(form, term.field);
    if (!values) return false;
    if (term.op === 'truthy') return values.some(function (value) { return value !== ''; });
    if (term.op === '!=') return !values.some(function (value) { return value === term.value; });
    if (term.op === '~=') return values.some(function (value) { return value.indexOf(term.value) >= 0; });
    if (term.op === '^=') return values.some(function (value) { return value.indexOf(term.value) === 0; });
    if (term.op === '$=') {
      return values.some(function (value) {
        return value.length >= term.value.length && value.slice(value.length - term.value.length) === term.value;
      });
    }
    return values.some(function (value) { return value === term.value; });
  }

  function conditionHolds(form, rawOrSpec) {
    var spec = rawOrSpec && rawOrSpec.groups ? rawOrSpec : parseCondition(rawOrSpec);
    if (!spec || !form) return true;
    return spec.groups.some(function (group) {
      return group.every(function (term) { return termHolds(form, term); });
    });
  }

  function stepsOf(form) {
    return Array.prototype.slice.call(form.querySelectorAll('fieldset.ad-form-step'));
  }

  /** Shows one step of a multi-step form and gives keyboard users the first field in it. */
  function showStep(form, index) {
    var state = form && form._adSteps;
    if (!state) return;
    index = Math.max(0, Math.min(state.steps.length - 1, index));
    if (state.index === index) return;
    var previous = state.index;
    state.index = index;
    state.steps.forEach(function (step, i) {
      if (i === index) step.removeAttribute('hidden');
      else step.setAttribute('hidden', '');
    });
    state.back.hidden = index === 0;
    state.next.hidden = index === state.steps.length - 1;
    Array.prototype.forEach.call(form.querySelectorAll(':scope > .ad-form-actions'), function (actions) {
      if (index === state.steps.length - 1) actions.removeAttribute('hidden');
      else actions.setAttribute('hidden', '');
    });
    if (previous >= 0) {
      var focusable = state.steps[index].querySelector('input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled])');
      if (focusable) {
        try { focusable.focus({ preventScroll: false }); } catch (e) { focusable.focus(); }
      }
    }
  }

  /** Adds Next/Back controls once to a form with two or more step fieldsets. */
  function initSteps(form) {
    if (form._adSteps) return form._adSteps;
    var steps = stepsOf(form);
    if (steps.length < 2) return null;
    var doc = form.ownerDocument || global.document;
    var nav = doc.createElement('div');
    nav.className = 'ad-form-step-nav';
    var back = doc.createElement('button');
    back.type = 'button';
    back.className = 'ad-form-step-back';
    back.textContent = t('back');
    var next = doc.createElement('button');
    next.type = 'button';
    next.className = 'ad-form-step-next';
    next.textContent = t('next');
    nav.appendChild(back);
    nav.appendChild(next);
    steps[steps.length - 1].parentNode.insertBefore(nav, steps[steps.length - 1].nextSibling);
    form._adSteps = { steps: steps, back: back, next: next, index: -1 };
    back.addEventListener('click', function () {
      if (form._adSteps.index > 0) showStep(form, form._adSteps.index - 1);
    });
    next.addEventListener('click', function () {
      var active = form._adSteps.index;
      var checked = validate(form, { container: form._adSteps.steps[active], summary: false });
      if (checked.valid) showStep(form, active + 1);
    });
    showStep(form, 0);
    return form._adSteps;
  }

  function apply(root) {
    root = root || global.document;
    if (!root || !root.querySelectorAll) return 0;
    var wrappers = root.querySelectorAll('[' + ATTRIBUTE + ']');
    var changed = 0;
    Array.prototype.forEach.call(wrappers, function (wrapper) {
      var form = wrapper.closest ? wrapper.closest('form') : null;
      var spec = parseCondition(wrapper.getAttribute(ATTRIBUTE));
      // An unreadable condition is shown rather than hiding a required field forever.
      var show = !spec || !form || conditionHolds(form, spec);
      if (show) {
        if (wrapper.hasAttribute('hidden')) { wrapper.removeAttribute('hidden'); changed++; }
      } else if (!wrapper.hasAttribute('hidden')) {
        wrapper.setAttribute('hidden', '');
        changed++;
      }
    });
    Array.prototype.forEach.call(root.querySelectorAll('form.ad-form'), initSteps);
    return changed;
  }

  function hiddenByCondition(el) {
    return !!(el.closest && el.closest('[' + ATTRIBUTE + '][hidden]'));
  }

  function addValue(values, name, value) {
    if (!Object.prototype.hasOwnProperty.call(values, name)) values[name] = value;
    else if (Array.isArray(values[name])) values[name].push(value);
    else values[name] = [values[name], value];
  }

  /** The form's normalized action, method, target and direction. */
  function attributes(form) {
    var get = form && form.getAttribute ? function (name) { return form.getAttribute(name); } : function () { return null; };
    var method = (get('method') || 'post').toLowerCase() === 'get' ? 'get' : 'post';
    var dir = get('dir');
    return {
      action: get('action') || '',
      method: method,
      target: get('target') === '_blank' ? '_blank' : '_self',
      dir: dir === 'rtl' || dir === 'ltr' || dir === 'auto' ? dir : ''
    };
  }

  function serialize(form) {
    var values = {};
    if (!form || form.nodeName !== 'FORM') {
      return { action: '', method: 'post', target: '_self', dir: '', values: values };
    }
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.disabled || hiddenByCondition(el)) return;
      if (/^(submit|button|reset|file|image)$/.test(el.type)) return;
      if ((el.type === 'checkbox' || el.type === 'radio') && !el.checked) return;
      if (el.nodeName === 'SELECT' && el.multiple) {
        Array.prototype.forEach.call(el.options, function (option) {
          if (option.selected && !option.disabled) {
            addValue(values, el.name, String(option.value).replace(/\r\n?/g, '\n'));
          }
        });
        return;
      }
      addValue(values, el.name, String(el.value).replace(/\r\n?/g, '\n'));
    });
    var attrs = attributes(form);
    return {
      action: attrs.action,
      method: attrs.method,
      target: attrs.target,
      dir: attrs.dir,
      values: values
    };
  }

  function labelFor(control) {
    var field = control.closest ? control.closest('.ad-form-field') : null;
    var text = field ? String(field.textContent || '').replace(/\s+/g, ' ').trim() : '';
    return text || control.name || '';
  }

  function controlId(control) {
    if (!control.id) control.id = 'ad-form-field-' + (++fieldSeq);
    return control.id;
  }

  function messageFor(control, label) {
    var v = control.validity || {};
    if (v.valueMissing) return t('required', { label: label });
    if (v.typeMismatch) {
      return control.type === 'email'
        ? t('email', { label: label })
        : t('url', { label: label });
    }
    if (v.patternMismatch) return t('pattern', { label: label });
    if (v.rangeUnderflow || v.rangeOverflow || v.stepMismatch || v.badInput) {
      return t('range', { label: label });
    }
    return t('invalid', { label: label });
  }

  function removeSummary(form) {
    var old = form._adSummary;
    if (old && old.parentNode) old.parentNode.removeChild(old);
    form._adSummary = null;
  }

  function clearValidation(form) {
    removeSummary(form);
    Array.prototype.forEach.call(form.querySelectorAll('[aria-invalid]'), function (control) {
      control.removeAttribute('aria-invalid');
      var errorId = control.getAttribute('data-ad-error-id');
      if (errorId) {
        var described = String(control.getAttribute('aria-describedby') || '').split(/\s+/)
          .filter(function (id) { return id && id !== errorId; });
        if (described.length) control.setAttribute('aria-describedby', described.join(' '));
        else control.removeAttribute('aria-describedby');
        control.removeAttribute('data-ad-error-id');
      }
    });
    Array.prototype.forEach.call(form.querySelectorAll('.ad-form-error-text'), function (node) {
      if (node.parentNode) node.parentNode.removeChild(node);
    });
  }

  function summaryFor(form, errors) {
    if (!errors.length) return null;
    var box = global.document.createElement('div');
    box.className = 'ad-form-errors';
    box.id = 'ad-form-errors-' + (++fieldSeq);
    box.setAttribute('role', 'alert');
    box.tabIndex = -1;
    var title = global.document.createElement('p');
    title.className = 'ad-form-errors-title';
    title.textContent = t('summary');
    box.appendChild(title);
    var list = global.document.createElement('ul');
    errors.forEach(function (error) {
      var item = global.document.createElement('li');
      var link = global.document.createElement('a');
      link.href = '#' + error.id;
      link.textContent = error.message;
      link.addEventListener('click', function (event) {
        event.preventDefault();
        try { error.control.focus({ preventScroll: false }); } catch (e) { error.control.focus(); }
      });
      item.appendChild(link);
      list.appendChild(item);
    });
    box.appendChild(list);
    form.parentNode.insertBefore(box, form);
    form._adSummary = box;
    return box;
  }

  function validate(form, options) {
    options = options || {};
    var errors = [];
    if (!form || form.nodeName !== 'FORM') return { valid: true, errors: errors };
    clearValidation(form);
    apply(form);
    var container = options.container || form;
    Array.prototype.forEach.call(container.querySelectorAll('input,select,textarea'), function (control) {
      if (control.disabled || control.type === 'hidden' || !control.willValidate) return;
      if (hiddenByCondition(control)) return;
      if (control.checkValidity()) return;
      var label = labelFor(control);
      var message = messageFor(control, label);
      var id = controlId(control);
      control.setAttribute('aria-invalid', 'true');
      var errorId = id + '_error';
      control.setAttribute('data-ad-error-id', errorId);
      var described = String(control.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
      if (described.indexOf(errorId) < 0) described.push(errorId);
      control.setAttribute('aria-describedby', described.join(' '));
      var text = global.document.createElement('div');
      text.className = 'ad-form-error-text';
      text.id = errorId;
      text.textContent = message;
      var holder = control.closest ? control.closest('.ad-form-field') : null;
      (holder || control.parentNode).appendChild(text);
      errors.push({
        name: control.name,
        label: label,
        message: message,
        control: control,
        field: holder || control.parentNode,
        id: id
      });
    });
    var summary = options.summary === false ? null : summaryFor(form, errors);
    if (errors.length && options.focus !== false) {
      var badStep = errors[0].control && errors[0].control.closest ? errors[0].control.closest('fieldset.ad-form-step') : null;
      if (badStep && form._adSteps) showStep(form, form._adSteps.steps.indexOf(badStep));
      var first = options.focus === 'summary' && summary ? summary : errors[0].control;
      try { first.focus({ preventScroll: false }); } catch (e) { first.focus(); }
    }
    return { valid: !errors.length, errors: errors, summary: summary };
  }

  function isPending(form) {
    return pending.indexOf(form) >= 0;
  }

  function statusFor(form) {
    if (!form._adStatus && form.parentNode) {
      form._adStatus = global.document.createElement('div');
      form._adStatus.className = 'ad-form-status';
      form._adStatus.setAttribute('role', 'status');
      form._adStatus.setAttribute('aria-live', 'polite');
      form.parentNode.insertBefore(form._adStatus, form.nextSibling);
    }
    return form._adStatus || null;
  }

  function ensureIdempotency(form) {
    if (!form) return '';
    var input = form.querySelector('input[name="_idempotency"]');
    if (input && input.value) return input.value;
    if (!input) {
      input = global.document.createElement('input');
      input.type = 'hidden';
      input.name = '_idempotency';
      form.appendChild(input);
    }
    var value = '';
    try {
      if (global.crypto && typeof global.crypto.randomUUID === 'function') value = global.crypto.randomUUID();
    } catch (e) {}
    if (!value) {
      value = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + '-' + Math.random().toString(36).slice(2);
    }
    input.value = value;
    return value;
  }

  function pendingForm(form, on, message) {
    if (!form) return;
    var at = pending.indexOf(form);
    if (on && at < 0) {
      pending.push(form);
      form.setAttribute('aria-busy', 'true');
      form._adDisabled = [];
      Array.prototype.forEach.call(form.querySelectorAll('button[type="submit"],input[type="submit"]'), function (button) {
        if (!button.disabled) {
          button.disabled = true;
          form._adDisabled.push(button);
        }
      });
      var status = statusFor(form);
      if (status && message !== false) status.textContent = message || t('sending');
    } else if (!on && at >= 0) {
      pending.splice(at, 1);
      form.removeAttribute('aria-busy');
      (form._adDisabled || []).forEach(function (button) { button.disabled = false; });
      form._adDisabled = [];
      if (message !== false) {
        var box = statusFor(form);
        if (box) box.textContent = message || '';
      }
    }
  }

  function settle(form, ok, message) {
    if (!form) return null;
    pendingForm(form, false, message !== undefined ? message : (ok ? t('sent') : t('failed')));
    var box = statusFor(form);
    if (box) {
      box.classList.toggle('is-error', !ok);
      box.classList.toggle('is-ok', !!ok);
    }
    if (ok) {
      var input = form.querySelector('input[name="_idempotency"]');
      if (input) input.value = '';
      ensureIdempotency(form);
    }
    return form;
  }

  function submit(form, options) {
    var checked = validate(form, options);
    if (!checked.valid) return { valid: false, errors: checked.errors, payload: null };
    var payload = serialize(form);
    var idempotency = ensureIdempotency(form);
    var event = new CustomEvent(EVENT, {
      bubbles: true,
      cancelable: true,
      detail: {
        form: form,
        payload: payload,
        idempotency: idempotency,
        settle: function (ok, message) { return settle(form, ok, message); }
      }
    });
    pendingForm(form, true);
    form.dispatchEvent(event);
    return { valid: true, errors: [], payload: payload, idempotency: idempotency, event: event };
  }

  function runtimeForm(target) {
    var form = target && target.closest ? target.closest('form') : null;
    if (!form || !form.classList.contains('ad-form')) return null;
    return form;
  }

  function onInput(event) {
    var form = runtimeForm(event.target);
    if (form) apply(form);
  }

  function onReset(event) {
    var form = runtimeForm(event.target);
    if (!form) return;
    setTimeout(function () { apply(form); clearValidation(form); if (form._adSteps) showStep(form, 0); }, 0);
  }

  function onPageShow() {
    roots.forEach(function (root) { apply(root); });
  }

  function onSubmit(event) {
    var form = runtimeForm(event.target);
    if (!form) return;
    if (isPending(form)) {
      event.preventDefault();
      return;
    }
    apply(form);
    if (form._adSteps && form._adSteps.index < form._adSteps.steps.length - 1) {
      event.preventDefault();
      var current = form._adSteps.index;
      var checked = validate(form, { container: form._adSteps.steps[current], summary: false });
      if (checked.valid) showStep(form, current + 1);
      return;
    }
    var result = submit(form);
    if (!result.valid) {
      event.preventDefault();
      return;
    }
    // A host that handles the event cancels it and posts itself. Otherwise the browser's native
    // submit remains available, so adding the runtime never silently disables a plain form.
    if (result.event.defaultPrevented) event.preventDefault();
    else pendingForm(form, false, false);
  }

  function attach(root) {
    root = root || global.document;
    if (!root || roots.indexOf(root) >= 0) return root;
    roots.push(root);
    apply(root);
    root.addEventListener('input', onInput, true);
    root.addEventListener('change', onInput, true);
    root.addEventListener('reset', onReset, true);
    root.addEventListener('submit', onSubmit, true);
    if (global.addEventListener) global.addEventListener('pageshow', onPageShow);
    return root;
  }

  function detach(root) {
    root = root || global.document;
    var at = roots.indexOf(root);
    if (at < 0) return root;
    roots.splice(at, 1);
    root.removeEventListener('input', onInput, true);
    root.removeEventListener('change', onInput, true);
    root.removeEventListener('reset', onReset, true);
    root.removeEventListener('submit', onSubmit, true);
    if (!roots.length && global.removeEventListener) global.removeEventListener('pageshow', onPageShow);
    return root;
  }

  function injectCss() {
    var doc = global.document;
    if (!doc || !scriptUrl || doc.querySelector('link[data-aurora-forms-css]')) return;
    if (scriptNoCss) return;
    var link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = scriptUrl.replace(/\.min\.js(\?.*)?$/, '.css').replace(/\.js(\?.*)?$/, '.css');
    link.setAttribute('data-aurora-forms-css', '');
    (doc.head || doc.documentElement).appendChild(link);
  }

  function ready() {
    // The editor bundle applies conditions and handles submits itself; this runtime is for a
    // published page that has no editor. Call attach() explicitly to use both.
    if (global.AuroraDocs) return;
    injectCss();
    attach(global.document);
  }

  global.AuroraFormsRuntime = {
    apply: apply,
    attach: attach,
    detach: detach,
    attributes: attributes,
    serialize: serialize,
    validate: validate,
    submit: submit,
    pending: pendingForm,
    settle: settle,
    parseCondition: parseCondition,
    conditionHolds: conditionHolds,
    fieldValues: fieldValues,
    ensureIdempotency: ensureIdempotency,
    setStrings: setStrings,
    clearValidation: clearValidation
  };

  if (global.document) {
    if (global.document.readyState === 'loading') {
      global.document.addEventListener('DOMContentLoaded', ready, { once: true });
    } else {
      setTimeout(ready, 0);
    }
  }
})(window);
