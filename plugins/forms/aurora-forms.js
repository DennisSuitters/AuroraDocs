/* Plugin: forms. Builds a real, accessible HTML form in the document, then lets the writer
 * edit the whole form or one field from the context menu.
 *
 * The saved markup is ordinary form HTML (form, label, input, select, option, textarea, button)
 * inside a div.ad-form-block wrapper, so it can be posted by the page that renders the document.
 * The editor blocks submission while the document is being edited.
 *
 * Options:
 *   defaultAction: ''        action used by a new form (empty posts to the current page)
 *   allowedTypes: null       override the element types offered by the builder
 *
 * Public API (editor.getPlugin('forms')):
 *   openBuilder(form?)       open the builder, optionally prefilled from a form element
 *   insertForm(config)       insert a form and return its <form> element
 *   editForm(form)           open the builder for an existing form
 *   elementAt(node)          the .ad-form-field or .ad-form-actions around a node
 *   readForm(form)           the serialisable config of a form
 *   forms()                  every form this plugin inserted in the document
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      forms: 'Forms',
      formsTitle: 'Build a form',
      formsEditTitle: 'Edit form',
      formsAction: 'Action URL',
      formsActionHint: 'Where the form is sent. Leave empty to post to this page.',
      formsMethod: 'Method',
      formsMethodGet: 'GET',
      formsMethodPost: 'POST',
      formsTarget: 'Open in',
      formsSameWindow: 'Same window',
      formsNewWindow: 'New window',
      formsName: 'Form name (optional)',
      formsSubmitLabel: 'Submit button label',
      formsElements: 'Form elements',
      formsNoElements: 'No elements yet. Add a field below.',
      formsAdd: 'Add element',
      formsAddType: 'Element type',
      formsEdit: 'Edit',
      formsDuplicate: 'Duplicate',
      formsRemove: 'Remove',
      formsMoveUp: 'Move up',
      formsMoveDown: 'Move down',
      formsEditElement: 'Edit element',
      formsInsertElement: 'Add element',
      formsElementTitle: 'Form element',
      formsType: 'Type',
      formsLabel: 'Label',
      formsFieldName: 'Field name',
      formsPlaceholder: 'Placeholder',
      formsRequired: 'Required',
      formsOptions: 'Options',
      formsOptionsHint: 'One option per line.',
      formsDefault: 'Default value',
      formsSave: 'Save',
      formsInsert: 'Insert form',
      formsUpdate: 'Update form',
      formsCancel: 'Cancel',
      formsInvalidAction: 'Enter an http(s), root-relative or relative action URL.',
      formsInvalidLabel: 'Give every element a label.',
      formsInvalidName: 'Use a name with letters, numbers, dots, dashes or underscores.',
      formsInvalidOptions: 'A select or radio group needs at least one option.',
      formsInserted: 'Form inserted',
      formsUpdated: 'Form updated',
      formsNoForms: 'The selection is not inside a form.',
      formsTools: 'Form tools',
      formsElementTools: 'Element tools',
      formsAddAfter: 'Add element after',
      formsEditForm: 'Edit form',
      formsText: 'Text',
      formsEmail: 'Email',
      formsNumber: 'Number',
      formsTel: 'Telephone',
      formsUrl: 'Web address',
      formsDate: 'Date',
      formsTextarea: 'Multiline text',
      formsSelect: 'Select list',
      formsCheckbox: 'Checkbox',
      formsRadio: 'Radio group',
      formsSubmit: 'Submit button'
    },
    de: {
      forms: 'Formulare',
      formsTitle: 'Formular erstellen',
      formsEditTitle: 'Formular bearbeiten',
      formsAction: 'Ziel-URL',
      formsActionHint: 'Wohin das Formular gesendet wird. Leer lassen, um an diese Seite zu senden.',
      formsMethod: 'Methode',
      formsMethodGet: 'GET',
      formsMethodPost: 'POST',
      formsTarget: 'Öffnen in',
      formsSameWindow: 'Demselben Fenster',
      formsNewWindow: 'Neuem Fenster',
      formsName: 'Formularname (optional)',
      formsSubmitLabel: 'Beschriftung der Senden-Schaltfläche',
      formsElements: 'Formularelemente',
      formsNoElements: 'Noch keine Elemente. Fügen Sie unten eines hinzu.',
      formsAdd: 'Element hinzufügen',
      formsAddType: 'Elementtyp',
      formsEdit: 'Bearbeiten',
      formsDuplicate: 'Duplizieren',
      formsRemove: 'Entfernen',
      formsMoveUp: 'Nach oben',
      formsMoveDown: 'Nach unten',
      formsEditElement: 'Element bearbeiten',
      formsInsertElement: 'Element hinzufügen',
      formsElementTitle: 'Formularelement',
      formsType: 'Typ',
      formsLabel: 'Beschriftung',
      formsFieldName: 'Feldname',
      formsPlaceholder: 'Platzhalter',
      formsRequired: 'Pflichtfeld',
      formsOptions: 'Optionen',
      formsOptionsHint: 'Eine Option pro Zeile.',
      formsDefault: 'Standardwert',
      formsSave: 'Speichern',
      formsInsert: 'Formular einfügen',
      formsUpdate: 'Formular aktualisieren',
      formsCancel: 'Abbrechen',
      formsInvalidAction: 'Geben Sie eine http(s)-, absolute oder relative Ziel-URL ein.',
      formsInvalidLabel: 'Geben Sie jedem Element eine Beschriftung.',
      formsInvalidName: 'Verwenden Sie Buchstaben, Zahlen, Punkte, Bindestriche oder Unterstriche.',
      formsInvalidOptions: 'Eine Auswahlliste oder Radiogruppe braucht mindestens eine Option.',
      formsInserted: 'Formular eingefügt',
      formsUpdated: 'Formular aktualisiert',
      formsNoForms: 'Die Auswahl befindet sich nicht in einem Formular.',
      formsTools: 'Formularwerkzeuge',
      formsElementTools: 'Elementwerkzeuge',
      formsAddAfter: 'Element danach hinzufügen',
      formsEditForm: 'Formular bearbeiten',
      formsText: 'Text',
      formsEmail: 'E-Mail',
      formsNumber: 'Zahl',
      formsTel: 'Telefon',
      formsUrl: 'Webadresse',
      formsDate: 'Datum',
      formsTextarea: 'Mehrzeiliger Text',
      formsSelect: 'Auswahlliste',
      formsCheckbox: 'Kontrollkästchen',
      formsRadio: 'Radiogruppe',
      formsSubmit: 'Senden-Schaltfläche'
    }
  };

  var TYPES = [
    { type: 'text', label: 'formsText' },
    { type: 'email', label: 'formsEmail' },
    { type: 'number', label: 'formsNumber' },
    { type: 'tel', label: 'formsTel' },
    { type: 'url', label: 'formsUrl' },
    { type: 'date', label: 'formsDate' },
    { type: 'textarea', label: 'formsTextarea' },
    { type: 'select', label: 'formsSelect' },
    { type: 'checkbox', label: 'formsCheckbox' },
    { type: 'radio', label: 'formsRadio' },
    { type: 'submit', label: 'formsSubmit' }
  ];
  var TYPE_SET = {};
  TYPES.forEach(function (item) { TYPE_SET[item.type] = item; });
  var FIELD_TYPES = { text: 1, email: 1, number: 1, tel: 1, url: 1, date: 1, textarea: 1, select: 1, checkbox: 1, radio: 1 };

  function make(tag, attrs, children) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      var value = attrs[key];
      if (value === null || value === undefined || value === false) return;
      if (key === 'class') el.className = value;
      else if (key === 'text') el.textContent = value;
      else if (key === 'value') el.value = value;
      else if (key === 'checked') el.checked = !!value;
      else if (key === 'disabled') el.disabled = !!value;
      else el.setAttribute(key, value === true ? '' : value);
    });
    (children || []).forEach(function (child) { if (child) el.appendChild(child); });
    return el;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function cleanText(value) { return String(value == null ? '' : value).replace(/\s+/g, ' ').trim(); }

  function validAction(value) {
    var v = String(value == null ? '' : value).trim();
    if (!v) return { ok: true, value: '' };
    if (/[\u0000-\u001F\u007F]/.test(v)) return { ok: false };
    if (/^\/\//.test(v)) return { ok: false };
    var scheme = /^([a-z][a-z0-9+.-]*):/i.exec(v);
    if (scheme && !/^https?$/i.test(scheme[1])) return { ok: false };
    return { ok: true, value: v };
  }

  function validName(value) {
    var v = String(value == null ? '' : value).trim();
    return /^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}$/.test(v) ? v : null;
  }

  function slug(value, fallback) {
    var v = cleanText(value).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
    if (!v) v = fallback || 'field';
    if (!/^[a-z_]/.test(v)) v = 'f_' + v;
    return v;
  }

  function uniqueName(base, used) {
    var name = base, i = 2;
    while (used[name]) name = base + '_' + i++;
    used[name] = true;
    return name;
  }

  function uniqueId(base, usedIds) {
    var id = base, i = 2;
    while (usedIds[id]) id = base + '_' + i++;
    usedIds[id] = true;
    return id;
  }

  function clone(value) {
    try { return JSON.parse(JSON.stringify(value)); }
    catch (e) { return null; }
  }

  function defaultElements() {
    return [
      { type: 'text', label: 'Name', name: 'name', placeholder: '', required: true },
      { type: 'submit', label: 'Send', name: 'submit', placeholder: '', required: false }
    ];
  }

  function defaultConfig(action) {
    return {
      action: action || '',
      method: 'post',
      target: '_self',
      name: '',
      submitLabel: 'Send',
      elements: defaultElements()
    };
  }

  function normaliseConfig(input, fallbackAction) {
    var cfg = Object.assign({}, defaultConfig(fallbackAction), clone(input) || {});
    var action = validAction(cfg.action);
    if (!action.ok) return { ok: false, error: 'formsInvalidAction' };
    cfg.action = action.value;
    cfg.method = /^get$/i.test(cfg.method) ? 'get' : 'post';
    cfg.target = cfg.target === '_blank' ? '_blank' : '_self';
    cfg.name = cleanText(cfg.name).slice(0, 80);
    cfg.submitLabel = cleanText(cfg.submitLabel) || 'Send';
    if (!Array.isArray(cfg.elements)) cfg.elements = [];
    var used = Object.create(null);
    for (var i = 0; i < cfg.elements.length; i++) {
      var item = cfg.elements[i] || {};
      var type = TYPE_SET[item.type] ? item.type : 'text';
      var label = cleanText(item.label);
      if (!label) return { ok: false, error: 'formsInvalidLabel' };
      var name = item.name ? validName(item.name) : null;
      if (type === 'submit') {
        if (!name) name = uniqueName('submit', used); else used[name] = true;
        cfg.elements[i] = { type: type, label: label, name: name, placeholder: '', required: false, options: [] };
        continue;
      }
      if (!name) name = uniqueName(slug(label, 'field'), used); else used[name] = true;
      var options = [];
      if (type === 'select' || type === 'radio') {
        options = (Array.isArray(item.options) ? item.options : String(item.options || '').split(/\r?\n/))
          .map(cleanText).filter(Boolean);
        if (!options.length) return { ok: false, error: 'formsInvalidOptions' };
      }
      cfg.elements[i] = {
        type: type,
        label: label,
        name: name,
        placeholder: cleanText(item.placeholder).slice(0, 160),
        required: !!item.required,
        options: options
      };
    }
    if (!cfg.elements.length) return { ok: false, error: 'formsInvalidLabel' };
    if (cfg.elements.some(function (el) { return el.type === 'submit'; })) {
      cfg.elements.forEach(function (el) {
        if (el.type === 'submit') el.label = cfg.submitLabel;
      });
    }
    return { ok: true, value: cfg };
  }

  function renderElement(item, id, submitLabel) {
    var label = escapeHtml(item.label);
    var name = escapeHtml(item.name);
    var required = item.required ? ' required' : '';
    var placeholder = item.placeholder ? ' placeholder="' + escapeHtml(item.placeholder) + '"' : '';
    if (item.type === 'submit') {
      return '<div class="ad-form-actions"><button type="submit" class="ad-form-submit" name="' + name + '">' +
        escapeHtml(submitLabel || item.label) + '</button></div>';
    }
    if (item.type === 'textarea') {
      return '<div class="ad-form-field"><label for="' + id + '">' + label + '</label>' +
        '<textarea id="' + id + '" name="' + name + '" rows="4"' + placeholder + required + '></textarea></div>';
    }
    if (item.type === 'select') {
      var opts = item.options.map(function (option) {
        return '<option value="' + escapeHtml(option) + '">' + escapeHtml(option) + '</option>';
      }).join('');
      return '<div class="ad-form-field"><label for="' + id + '">' + label + '</label>' +
        '<select id="' + id + '" name="' + name + '"' + required + '>' + opts + '</select></div>';
    }
    if (item.type === 'checkbox') {
      return '<div class="ad-form-field"><label class="ad-form-choice"><input type="checkbox" id="' + id +
        '" name="' + name + '" value="yes"' + required + '> ' + label + '</label></div>';
    }
    if (item.type === 'radio') {
      var choices = item.options.map(function (option, index) {
        var optId = id + '_' + (index + 1);
        return '<label class="ad-form-choice" for="' + optId + '"><input type="radio" id="' + optId +
          '" name="' + name + '" value="' + escapeHtml(option) + '"' + required + '> ' + escapeHtml(option) + '</label>';
      }).join('');
      return '<fieldset class="ad-form-field ad-form-group"><legend>' + label + '</legend>' + choices + '</fieldset>';
    }
    return '<div class="ad-form-field"><label for="' + id + '">' + label + '</label>' +
      '<input type="' + escapeHtml(item.type) + '" id="' + id + '" name="' + name + '"' + placeholder + required + '></div>';
  }

  function renderForm(config) {
    var usedIds = Object.create(null);
    var formId = config.name ? uniqueId(slug(config.name, 'form'), usedIds) : null;
    var attrs = ['class="ad-form"', 'method="' + config.method + '"', 'target="' + config.target + '"'];
    if (config.action) attrs.push('action="' + escapeHtml(config.action) + '"');
    if (formId) attrs.push('id="' + escapeHtml(formId) + '"', 'name="' + escapeHtml(config.name) + '"');
    var prefix = formId || 'ad_form';
    var fields = config.elements.map(function (item, index) {
      return renderElement(item, uniqueId(prefix + '_' + (index + 1), usedIds), config.submitLabel);
    }).join('');
    return '<div class="ad-form-block"><form ' + attrs.join(' ') + '>' + fields + '</form></div>';
  }

  function fieldLabel(field) {
    if (!field) return '';
    var legend = field.querySelector('legend');
    if (legend) return cleanText(legend.textContent);
    var label = field.querySelector('label');
    if (!label) return '';
    var copy = label.cloneNode(true);
    Array.prototype.forEach.call(copy.querySelectorAll('input,select,textarea,button'), function (el) {
      if (el.parentNode) el.parentNode.removeChild(el);
    });
    return cleanText(copy.textContent);
  }

  function readElement(field) {
    if (!field) return null;
    var input = field.querySelector('input,select,textarea,button');
    if (!input) return null;
    if (field.classList.contains('ad-form-actions') && input.type === 'submit') {
      return { type: 'submit', label: cleanText(input.textContent), name: input.getAttribute('name') || 'submit', placeholder: '', required: false, options: [] };
    }
    if (input.nodeName === 'FIELDSET') input = field.querySelector('input');
    if (!input) return null;
    var type = input.getAttribute('type') || 'text';
    if (input.nodeName === 'TEXTAREA') type = 'textarea';
    else if (input.nodeName === 'SELECT') type = 'select';
    else if (type === 'radio') type = 'radio';
    else if (type === 'checkbox') type = 'checkbox';
    var options = [];
    if (type === 'select') {
      options = Array.prototype.map.call(field.querySelectorAll('option'), function (o) { return cleanText(o.textContent); });
    } else if (type === 'radio') {
      options = Array.prototype.map.call(field.querySelectorAll('input[type="radio"]'), function (o) { return o.getAttribute('value') || ''; });
    }
    return {
      type: type,
      label: fieldLabel(field),
      name: input.getAttribute('name') || '',
      placeholder: input.getAttribute('placeholder') || '',
      required: input.hasAttribute('required'),
      options: options
    };
  }

  function readForm(form) {
    if (!form) return null;
    var elements = [];
    Array.prototype.forEach.call(form.querySelectorAll(':scope > .ad-form-field, :scope > .ad-form-actions'), function (field) {
      var item = readElement(field);
      if (item) elements.push(item);
    });
    var submit = form.querySelector('.ad-form-actions button[type="submit"], button[type="submit"]');
    return {
      action: form.getAttribute('action') || '',
      method: (form.getAttribute('method') || 'post').toLowerCase() === 'get' ? 'get' : 'post',
      target: form.getAttribute('target') === '_blank' ? '_blank' : '_self',
      name: form.getAttribute('name') || form.getAttribute('id') || '',
      submitLabel: submit ? cleanText(submit.textContent) : 'Send',
      elements: elements.length ? elements : defaultElements()
    };
  }

  AuroraDocs.registerPlugin({
    name: 'forms',
    displayName: 'Forms',
    profiles: ['html'],
    strings: strings,

    init: function (ed, opts) {
      var cfg = Object.assign({ defaultAction: '', allowedTypes: null }, opts || {});
      var t = function (key, vars) { return ed.t(key, vars); };
      var allowed = TYPES.filter(function (item) {
        return !cfg.allowedTypes || cfg.allowedTypes.indexOf(item.type) >= 0;
      });
      var elementTarget = null;   // field being edited from the builder/context menu
      var elementAfter = null;    // insert the new field after this node
      var elementDone = null;     // callback for the element modal
      var submitHandler = null;

      function typeLabel(type) {
        var item = TYPE_SET[type] || TYPE_SET.text;
        return t(item.label);
      }

      function notifyError(api, key) {
        var box = api.body.querySelector('.ad-form-error');
        if (box) {
          box.textContent = t(key);
          box.hidden = false;
        }
        var first = api.body.querySelector('.ad-form-invalid');
        if (first && first.focus) first.focus();
      }

      function fieldRow(text, control) {
        var row = make('div', { class: 'aurora-field' });
        row.appendChild(make('label', { text: text }));
        row.appendChild(control);
        return row;
      }

      function openElement(item, after, done) {
        elementTarget = item || null;
        elementAfter = after || null;
        elementDone = done || null;
        ed.openModal('forms-element', {
          item: item || null,
          title: item ? 'formsEditElement' : 'formsInsertElement',
          onClose: function (result) {
            var callback = elementDone;
            elementDone = null;
            elementAfter = null;
            if (callback) callback(result === true ? null : result);
          }
        });
      }

      ed.registerModal('forms-element', function (api) {
        var item = clone(api.opts.item) || { type: 'text', label: '', name: '', placeholder: '', required: false, options: [] };
        var body = api.body;
        body.classList.add('ad-form-element-modal');
        var error = make('div', { class: 'aurora-notice aurora-notice-error ad-form-error', role: 'alert', hidden: true });
        body.appendChild(error);

        var type = make('select', { class: 'ad-form-input', 'data-forms-field': 'type', 'aria-label': t('formsType') });
        allowed.forEach(function (choice) {
          type.appendChild(make('option', { value: choice.type, text: t(choice.label), selected: choice.type === item.type }));
        });
        body.appendChild(fieldRow(t('formsType'), type));

        var label = make('input', { class: 'ad-form-input', type: 'text', 'data-forms-field': 'label', value: item.label || '', 'aria-label': t('formsLabel') });
        body.appendChild(fieldRow(t('formsLabel'), label));
        var name = make('input', { class: 'ad-form-input', type: 'text', 'data-forms-field': 'name', value: item.name || '', 'aria-label': t('formsFieldName') });
        body.appendChild(fieldRow(t('formsFieldName'), name));
        var placeholder = make('input', { class: 'ad-form-input', type: 'text', 'data-forms-field': 'placeholder', value: item.placeholder || '', 'aria-label': t('formsPlaceholder') });
        var placeholderRow = fieldRow(t('formsPlaceholder'), placeholder);
        body.appendChild(placeholderRow);
        var required = make('input', { type: 'checkbox', 'data-forms-field': 'required', checked: !!item.required, 'aria-label': t('formsRequired') });
        var requiredRow = make('label', { class: 'aurora-field-check' }, [required, make('span', { text: t('formsRequired') })]);
        body.appendChild(requiredRow);
        var options = make('textarea', { class: 'ad-form-input', rows: '4', 'data-forms-field': 'options', 'aria-label': t('formsOptions') });
        options.value = (item.options || []).join('\n');
        var optionsRow = fieldRow(t('formsOptions'), options);
        optionsRow.appendChild(make('div', { class: 'aurora-hint', text: t('formsOptionsHint') }));
        body.appendChild(optionsRow);

        function sync() {
          var kind = type.value;
          var isField = kind !== 'submit';
          placeholderRow.hidden = !isField;
          requiredRow.hidden = !isField;
          optionsRow.hidden = !(kind === 'select' || kind === 'radio');
        }
        type.addEventListener('change', sync);
        sync();

        var save = make('button', { type: 'button', class: 'aurora-primary', 'data-forms-action': 'save-element', text: t('formsSave') });
        var cancel = make('button', { type: 'button', class: 'aurora-btn', text: t('formsCancel') });
        var foot = make('div', { class: 'ad-form-modal-foot' }, [cancel, save]);
        api.foot.appendChild(foot);
        cancel.addEventListener('click', api.close);
        save.addEventListener('click', function () {
          var value = {
            type: type.value,
            label: cleanText(label.value),
            name: cleanText(name.value),
            placeholder: cleanText(placeholder.value),
            required: !!required.checked,
            options: options.value.split(/\r?\n/).map(cleanText).filter(Boolean)
          };
          if (!value.label) { error.textContent = t('formsInvalidLabel'); error.hidden = false; label.focus(); return; }
          if (value.type !== 'submit' && !value.name) value.name = slug(value.label, 'field');
          if (value.type !== 'submit' && !/^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}$/.test(value.name || '')) {
            error.textContent = t('formsInvalidName'); error.hidden = false; name.focus(); return;
          }
          if ((value.type === 'select' || value.type === 'radio') && !value.options.length) {
            error.textContent = t('formsInvalidOptions'); error.hidden = false; options.focus(); return;
          }
          api.setResult(value);
          api.close();
        });
        setTimeout(function () { label.focus(); }, 0);
      });

      function builderConfig(source) {
        return source ? readForm(source) : defaultConfig(cfg.defaultAction);
      }

      function editForm(form) {
        if (!form || form.nodeName !== 'FORM' || !ed.editable.contains(form)) {
          ed.notify(t('formsNoForms'), 'error');
          return null;
        }
        ed.openModal('forms', { form: form });
        return form;
      }

      ed.registerModal('forms', function (api) {
        var original = api.opts.form || null;
        var state = builderConfig(original);
        var selected = 0;
        var body = api.body;
        body.classList.add('ad-form-builder');
        var error = make('div', { class: 'aurora-notice aurora-notice-error ad-form-error', role: 'alert', hidden: true });
        body.appendChild(error);

        var action = make('input', { class: 'ad-form-input', type: 'text', 'data-forms-field': 'action', value: state.action || '', 'aria-label': t('formsAction') });
        body.appendChild(fieldRow(t('formsAction'), action));
        body.appendChild(make('div', { class: 'aurora-hint', text: t('formsActionHint') }));

        var method = make('select', { class: 'ad-form-input', 'data-forms-field': 'method', 'aria-label': t('formsMethod') }, [
          make('option', { value: 'post', text: t('formsMethodPost'), selected: state.method !== 'get' }),
          make('option', { value: 'get', text: t('formsMethodGet'), selected: state.method === 'get' })
        ]);
        body.appendChild(fieldRow(t('formsMethod'), method));

        var target = make('select', { class: 'ad-form-input', 'data-forms-field': 'target', 'aria-label': t('formsTarget') }, [
          make('option', { value: '_self', text: t('formsSameWindow'), selected: state.target !== '_blank' }),
          make('option', { value: '_blank', text: t('formsNewWindow'), selected: state.target === '_blank' })
        ]);
        body.appendChild(fieldRow(t('formsTarget'), target));

        var formName = make('input', { class: 'ad-form-input', type: 'text', 'data-forms-field': 'form-name', value: state.name || '', 'aria-label': t('formsName') });
        body.appendChild(fieldRow(t('formsName'), formName));
        var submitLabel = make('input', { class: 'ad-form-input', type: 'text', 'data-forms-field': 'submit-label', value: state.submitLabel || 'Send', 'aria-label': t('formsSubmitLabel') });
        body.appendChild(fieldRow(t('formsSubmitLabel'), submitLabel));

        var list = make('div', { class: 'ad-form-elements', role: 'group', 'aria-label': t('formsElements') });
        body.appendChild(make('h4', { class: 'ad-form-elements-title', text: t('formsElements') }));
        body.appendChild(list);

        var addType = make('select', { class: 'ad-form-input', 'data-forms-field': 'add-type', 'aria-label': t('formsAddType') });
        allowed.forEach(function (choice) {
          addType.appendChild(make('option', { value: choice.type, text: t(choice.label) }));
        });
        var add = make('button', { type: 'button', class: 'aurora-btn', 'data-forms-action': 'add-element', text: t('formsAdd') });
        body.appendChild(make('div', { class: 'ad-form-add' }, [addType, add]));

        function draw() {
          list.textContent = '';
          if (!state.elements.length) {
            list.appendChild(make('p', { class: 'aurora-hint', text: t('formsNoElements') }));
          }
          state.elements.forEach(function (item, index) {
            var row = make('div', { class: 'ad-form-element-row' + (index === selected ? ' is-selected' : '') });
            row.setAttribute('data-forms-element', String(index));
            var main = make('button', { type: 'button', class: 'ad-form-element-main' }, [
              make('span', { class: 'ad-form-element-type', text: typeLabel(item.type) }),
              make('span', { class: 'ad-form-element-label', text: item.label || '—' })
            ]);
            main.addEventListener('click', function () { selected = index; draw(); });
            row.appendChild(main);
            var up = make('button', { type: 'button', class: 'aurora-btn ad-form-icon', text: '↑', title: t('formsMoveUp'), 'aria-label': t('formsMoveUp'), disabled: index === 0 });
            var down = make('button', { type: 'button', class: 'aurora-btn ad-form-icon', text: '↓', title: t('formsMoveDown'), 'aria-label': t('formsMoveDown'), disabled: index === state.elements.length - 1 });
            var edit = make('button', { type: 'button', class: 'aurora-btn ad-form-icon', text: '✎', title: t('formsEdit'), 'aria-label': t('formsEdit') });
            var dup = make('button', { type: 'button', class: 'aurora-btn ad-form-icon', text: '⧉', title: t('formsDuplicate'), 'aria-label': t('formsDuplicate') });
            var remove = make('button', { type: 'button', class: 'aurora-btn ad-form-icon', text: '×', title: t('formsRemove'), 'aria-label': t('formsRemove') });
            up.addEventListener('click', function () {
              var itemToMove = state.elements[index];
              state.elements[index] = state.elements[index - 1];
              state.elements[index - 1] = itemToMove;
              selected = index - 1; draw();
            });
            down.addEventListener('click', function () {
              var itemToMove = state.elements[index];
              state.elements[index] = state.elements[index + 1];
              state.elements[index + 1] = itemToMove;
              selected = index + 1; draw();
            });
            edit.addEventListener('click', function () {
              selected = index;
              openElement(item, null, function (value) { if (value) { state.elements[index] = value; draw(); } });
            });
            dup.addEventListener('click', function () {
              var copy = clone(item);
              copy.name = '';
              copy.label = copy.label + ' (copy)';
              state.elements.splice(index + 1, 0, copy);
              selected = index + 1; draw();
            });
            remove.addEventListener('click', function () {
              state.elements.splice(index, 1);
              if (selected >= state.elements.length) selected = Math.max(0, state.elements.length - 1);
              draw();
            });
            row.appendChild(make('span', { class: 'ad-form-row-actions' }, [up, down, edit, dup, remove]));
            list.appendChild(row);
          });
        }
        draw();

        add.addEventListener('click', function () {
          var item = { type: addType.value, label: addType.value === 'submit' ? t('formsSubmit') : typeLabel(addType.value), name: '', placeholder: '', required: false, options: addType.value === 'select' || addType.value === 'radio' ? ['Option 1', 'Option 2'] : [] };
          openElement(item, null, function (value) {
            if (!value) return;
            state.elements.push(value);
            selected = state.elements.length - 1;
            draw();
          });
        });

        function collect() {
          state.action = action.value;
          state.method = method.value;
          state.target = target.value;
          state.name = formName.value;
          state.submitLabel = submitLabel.value;
          var checked = normaliseConfig(state, cfg.defaultAction);
          if (!checked.ok) { error.textContent = t(checked.error); error.hidden = false; return null; }
          return checked.value;
        }

        function commit() {
          var value = collect();
          if (!value) return;
          var html = renderForm(value);
          if (original) {
            var holder = document.createElement('div');
            AuroraDocs.setHTML(holder, html);
            var fresh = holder.firstChild;
            if (!fresh) { error.textContent = t('formsNoForms'); error.hidden = false; return; }
            ed._pushHistory();
            original.parentNode.replaceChild(fresh, original);
            ed.afterEdit();
            ed.notify(t('formsUpdated'), 'ok');
            api.setResult(fresh.querySelector('form'));
          } else {
            ed._restoreRange();
            ed.insertHTML(html);
            var insertedForms = forms();
            var form = insertedForms.length ? insertedForms[insertedForms.length - 1] : null;
            if (!form) { error.textContent = t('formsNoForms'); error.hidden = false; return; }
            ed.notify(t('formsInserted'), 'ok');
            api.setResult(form);
          }
          api.close();
        }

        var insert = make('button', { type: 'button', class: 'aurora-primary', 'data-forms-action': 'insert-form', text: t(original ? 'formsUpdate' : 'formsInsert') });
        var cancel = make('button', { type: 'button', class: 'aurora-btn', text: t('formsCancel') });
        api.foot.appendChild(make('div', { class: 'ad-form-modal-foot' }, [cancel, insert]));
        cancel.addEventListener('click', api.close);
        insert.addEventListener('click', commit);
        setTimeout(function () { action.focus(); }, 0);
      });

      function forms() {
        return Array.prototype.slice.call(ed.editable.querySelectorAll('form.ad-form')).filter(function (form) {
          return form.closest('.ad-form-block');
        });
      }

      function elementAt(node) {
        var el = node && node.nodeType === 1 ? node : node && node.parentNode;
        if (!el || !el.closest) return null;
        var field = el.closest('.ad-form-field, .ad-form-actions');
        return field && ed.editable.contains(field) ? field : null;
      }

      function formAt(node) {
        var el = node && node.nodeType === 1 ? node : node && node.parentNode;
        if (!el || !el.closest) return null;
        var form = el.closest('form.ad-form');
        return form && ed.editable.contains(form) ? form : null;
      }

      function renderField(value, form, except) {
        value = clone(value);
        var used = Object.create(null);
        if (form) {
          Array.prototype.forEach.call(form.querySelectorAll('[name]'), function (el) {
            if (el !== except && el.getAttribute('name')) used[el.getAttribute('name')] = true;
          });
        }
        value.name = validName(value.name) || uniqueName(slug(value.label, 'field'), used);
        var fake = { elements: [value], submitLabel: value.label, name: 'adfield' + Date.now().toString(36) + Math.floor(Math.random() * 1000), action: '', method: 'post', target: '_self' };
        var holder = document.createElement('div');
        AuroraDocs.setHTML(holder, renderForm(fake));
        return holder.querySelector('.ad-form-field, .ad-form-actions');
      }

      function replaceField(field, value) {
        if (!field || !value) return null;
        var form = field.closest('form.ad-form');
        if (!form) return null;
        var replacement = renderField(value, form, field);
        if (!replacement) return null;
        ed._pushHistory();
        field.parentNode.replaceChild(replacement, field);
        ed.afterEdit();
        return replacement;
      }

      ed.addContextMenuHook(function (target) {
        var form = formAt(target);
        if (!form) return [];
        var field = elementAt(target);
        var items = [{ title: 'formsTools' }, { label: t('formsEditForm'), run: function () { editForm(form); } }];
        if (field) {
          items.push({ label: t('formsEditElement'), run: function () {
            var value = readElement(field);
            if (!value) return;
            openElement(value, null, function (next) { if (next) replaceField(field, next); });
          } });
          items.push({ label: t('formsDuplicate'), run: function () {
            var copy = field.cloneNode(true);
            if (copy.classList.contains('ad-form-actions')) {
              field.parentNode.insertBefore(copy, field.nextSibling);
            } else {
              var suffix = '_copy' + (Math.floor(Math.random() * 9000) + 1000);
              Array.prototype.forEach.call(copy.querySelectorAll('[name]'), function (el) { el.setAttribute('name', el.getAttribute('name') + suffix); });
              Array.prototype.forEach.call(copy.querySelectorAll('[id]'), function (el) { el.setAttribute('id', el.getAttribute('id') + suffix); });
              Array.prototype.forEach.call(copy.querySelectorAll('label[for]'), function (el) { el.setAttribute('for', el.getAttribute('for') + suffix); });
              field.parentNode.insertBefore(copy, field.nextSibling);
            }
            ed.afterEdit();
          } });
          items.push({ label: t('formsAddAfter'), run: function () {
            openElement({ type: 'text', label: '', name: '', placeholder: '', required: false, options: [] }, field, function (value) {
              if (!value) return;
              var next = renderField(value, form, null);
              if (!next) return;
              ed._pushHistory();
              field.parentNode.insertBefore(next, field.nextSibling);
              ed.afterEdit();
            });
          } });
          items.push({ label: t('formsRemove'), run: function () {
            ed._pushHistory();
            field.parentNode.removeChild(field);
            ed.afterEdit();
          } });
        }
        return items;
      });

      ed.addCommand({
        name: 'forms',
        group: 'insert',
        label: 'forms',
        icon: 'forms',
        run: function () { ed.openModal('forms'); }
      });

      submitHandler = function (event) {
        var form = event.target && event.target.closest ? event.target.closest('form.ad-form') : null;
        if (form && ed.editable.contains(form)) event.preventDefault();
      };
      ed.root.addEventListener('submit', submitHandler, true);
      function release() {
        if (!submitHandler) return;
        ed.root.removeEventListener('submit', submitHandler, true);
        submitHandler = null;
      }
      ed.on('plugin-inactive', function (event) { if (event && event.name === 'forms') release(); });
      ed.on('destroy', release);

      function insertForm(input) {
        var checked = normaliseConfig(input, cfg.defaultAction);
        if (!checked.ok) { ed.notify(t(checked.error), 'error'); return null; }
        ed.insertHTML(renderForm(checked.value));
        var list = forms();
        return list.length ? list[list.length - 1] : null;
      }

      return {
        openBuilder: function (form) { return form ? editForm(form) : ed.openModal('forms'); },
        insertForm: insertForm,
        editForm: editForm,
        elementAt: elementAt,
        readForm: readForm,
        forms: forms
      };
    },

    destroy: function () { /* instance listeners are removed through ed.on('destroy') */ }
  });
})(window.AuroraDocs);
