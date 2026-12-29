/* Form builder and element dialogs for the Forms plugin.
 *
 * The main plugin in aurora-forms.js handles inserts, quick field edits (duplicate, remove),
 * validation, serialization and submit handling without this file. The builder dialogs are
 * bigger and opened less often, so they live here and load on first use; the standalone file
 * is appended to dist/auroradocs.full.js by build-core.js, so a full-bundle page already has
 * it.
 *
 * Loaded by aurora-forms.js, which calls AuroraFormsBuilder.register(editor, helpers) before
 * opening the builder or element modal. Not a plugin: it registers no command and no strings
 * of its own. The editor's own string table lives in aurora-forms.js.
 */
(function (AuroraDocs) {
  'use strict';

  var TEMPLATES = [
    { id: 'blank', label: 'formsTemplateBlank', submitLabelKey: 'formsDefaultSend', elements: null },
    {
      id: 'contact', label: 'formsTemplateContact', submitLabelKey: 'formsTemplateSendMessage',
      elements: [
        { type: 'text', labelKey: 'formsTemplateName', name: 'name', required: true, autocomplete: 'name' },
        { type: 'email', labelKey: 'formsTemplateEmail', name: 'email', required: true, autocomplete: 'email' },
        { type: 'textarea', labelKey: 'formsTemplateMessage', name: 'message', required: true, rows: 5 },
        { type: 'submit', labelKey: 'formsTemplateSendMessage', name: 'submit' }
      ]
    },
    {
      id: 'signup', label: 'formsTemplateSignup', submitLabelKey: 'formsTemplateCreateAccount',
      elements: [
        { type: 'email', labelKey: 'formsTemplateEmail', name: 'email', required: true, autocomplete: 'email' },
        { type: 'text', labelKey: 'formsTemplateDisplayName', name: 'display_name', required: true, autocomplete: 'name' },
        { type: 'checkbox', labelKey: 'formsTemplateTerms', name: 'terms', required: true },
        { type: 'submit', labelKey: 'formsTemplateCreateAccount', name: 'submit' }
      ]
    },
    {
      id: 'survey', label: 'formsTemplateSurvey', submitLabelKey: 'formsTemplateSendSurvey',
      elements: [
        { type: 'select', labelKey: 'formsTemplateSource', name: 'source', required: false,
          optionKeys: ['formsOptionSearch', 'formsOptionSocial', 'formsOptionFriend', 'formsOptionOther'] },
        { type: 'text', labelKey: 'formsTemplateSourceOther', name: 'source_other', required: false,
          showIf: 'source', showIfValue: 'Other' },
        { type: 'number', labelKey: 'formsTemplateRating', name: 'rating', required: true, min: '1', max: '5', step: '1' },
        { type: 'textarea', labelKey: 'formsTemplateComments', name: 'comments', required: false, rows: 4 },
        { type: 'submit', labelKey: 'formsTemplateSendSurvey', name: 'submit' }
      ]
    }
  ];

  function register(ed, deps) {
    var t = function (key, vars) { return ed.t(key, vars); };
    var make = deps.make;
    var cleanText = deps.cleanText, clone = deps.clone, slug = deps.slug;
    var renderForm = deps.renderForm, insertRendered = deps.insertRendered, readForm = deps.readForm;
    var normaliseConfig = deps.normaliseConfig, localiseElements = deps.localiseElements;
    var defaultConfig = deps.defaultConfig, defaultElements = deps.defaultElements;
    var blankElement = deps.blankElement, actionInfo = deps.actionInfo;
    var applyConditions = deps.applyConditions, parseCondition = deps.parseCondition;
    var conditionText = deps.conditionText;
    var settings = deps.settings;
    var TYPES = deps.TYPES, TYPE_SET = deps.TYPE_SET, AUTOCOMPLETE = deps.AUTOCOMPLETE;
    var RANGE_TYPES = deps.RANGE_TYPES, LENGTH_TYPES = deps.LENGTH_TYPES;
    var allowed = TYPES.filter(function (item) {
      return !settings.allowedTypes || settings.allowedTypes.indexOf(item.type) >= 0;
    });
    var elementDone = null;     // callback for the element modal

    function typeLabel(type) {
      var item = TYPE_SET[type] || TYPE_SET.text;
      return t(item.label);
    }

    function fieldRow(text, control) {
      return AuroraDocs.dialog.field(text, control);
    }

    function textInput(name, value, label, extra) {
      return make('input', Object.assign({
        class: 'ad-form-input', type: 'text', 'data-forms-field': name,
        value: value == null ? '' : value, 'aria-label': label, dir: 'auto'
      }, extra || {}));
    }

    function openElement(item, done) {
      elementDone = done || null;
      ed.openModal('forms-element', {
        item: item || null,
        title: item ? 'formsEditElement' : 'formsInsertElement',
        onClose: function (result) {
          var callback = elementDone;
          elementDone = null;
          if (callback) callback(result === true ? null : result);
        }
      });
    }

    ed.registerModal('forms-element', function (api) {
      var item = Object.assign(blankElement('text'), clone(api.opts.item) || {});
      if (!TYPE_SET[item.type]) item.type = 'text';
      var body = api.body;
      body.classList.add('ad-form-element-modal');
      var error = make('div', { class: 'aurora-notice aurora-notice-error ad-form-error', role: 'alert', hidden: true });
      body.appendChild(error);

      var type = make('select', { class: 'ad-form-input', 'data-forms-field': 'type', 'aria-label': t('formsType') });
      allowed.forEach(function (choice) {
        type.appendChild(make('option', { value: choice.type, text: t(choice.label), selected: choice.type === item.type }));
      });
      body.appendChild(fieldRow(t('formsType'), type));

      var label = textInput('label', item.label || '', t('formsLabel'));
      body.appendChild(fieldRow(t('formsLabel'), label));
      var name = textInput('name', item.name || '', t('formsFieldName'));
      body.appendChild(fieldRow(t('formsFieldName'), name));
      var placeholder = textInput('placeholder', item.placeholder || '', t('formsPlaceholder'));
      var placeholderRow = fieldRow(t('formsPlaceholder'), placeholder);
      body.appendChild(placeholderRow);

      var help = textInput('help', item.help || '', t('formsHelp'));
      var helpRow = fieldRow(t('formsHelp'), help);
      body.appendChild(helpRow);

      var value = textInput('value', item.value || '', t('formsDefaultValue'));
      var valueRow = fieldRow(t('formsDefaultValue'), value);
      body.appendChild(valueRow);

      var auto = make('select', { class: 'ad-form-input', 'data-forms-field': 'autocomplete', 'aria-label': t('formsAutocomplete') });
      AUTOCOMPLETE.forEach(function (choice) {
        auto.appendChild(make('option', {
          value: choice.value, text: t(choice.label), selected: choice.value === (item.autocomplete || '')
        }));
      });
      var autoRow = fieldRow(t('formsAutocomplete'), auto);
      body.appendChild(autoRow);

      var required = make('input', { type: 'checkbox', 'data-forms-field': 'required', checked: !!item.required, 'aria-label': t('formsRequired') });
      var requiredRow = make('label', { class: 'aurora-field-check' }, [required, make('span', { text: t('formsRequired') })]);
      body.appendChild(requiredRow);

      var options = make('textarea', { class: 'ad-form-input', rows: '4', 'data-forms-field': 'options', 'aria-label': t('formsOptions') });
      options.value = (item.options || []).join('\n');
      var optionsRow = fieldRow(t('formsOptions'), options);
      optionsRow.appendChild(make('div', { class: 'aurora-hint', text: t('formsOptionsHint') }));
      body.appendChild(optionsRow);

      var rows = textInput('rows', item.rows || '', t('formsRows'), { type: 'number', min: '1', max: '50', step: '1' });
      var rowsRow = fieldRow(t('formsRows'), rows);
      body.appendChild(rowsRow);

      var range = make('div', { class: 'ad-form-grid3' }, [
        textInput('min', item.min || '', t('formsMin'), { type: 'number', inputmode: 'decimal' }),
        textInput('max', item.max || '', t('formsMax'), { type: 'number', inputmode: 'decimal' }),
        textInput('step', item.step || '', t('formsStep'), { type: 'number', inputmode: 'decimal' })
      ]);
      var rangeRow = fieldRow(t('formsMin') + ' / ' + t('formsMax') + ' / ' + t('formsStep'), range);
      body.appendChild(rangeRow);

      var pattern = textInput('pattern', item.pattern || '', t('formsPattern'));
      var patternRow = fieldRow(t('formsPattern'), pattern);
      patternRow.appendChild(make('div', { class: 'aurora-hint', text: t('formsPatternHint') }));
      body.appendChild(patternRow);

      var conditionField = textInput('showIf', item.showIf || '', t('formsConditionalField'));
      var conditionValue = textInput('showIfValue', item.showIfValue || '', t('formsConditionalValue'));
      var condition = make('div', { class: 'ad-form-grid2' }, [conditionField, conditionValue]);
      var conditionRow = fieldRow(t('formsConditional'), condition);
      conditionRow.appendChild(make('div', { class: 'aurora-hint', text: t('formsConditionalAlways') }));
      body.appendChild(conditionRow);

      var expressionLabel = t('formsConditionalExpression');
      if (expressionLabel === 'formsConditionalExpression') expressionLabel = 'Advanced condition';
      var conditionExpression = textInput('showIfExpression', item.showIfExpression || '', expressionLabel);
      var expressionRow = fieldRow(expressionLabel, conditionExpression);
      expressionRow.appendChild(make('div', {
        class: 'aurora-hint',
        text: 'plan=pro & seats!=1 · source=Other | source=Search'
      }));
      body.appendChild(expressionRow);

      function sync() {
        var kind = type.value;
        var isField = kind !== 'submit';
        placeholderRow.hidden = !isField;
        helpRow.hidden = !isField;
        valueRow.hidden = !isField;
        autoRow.hidden = !isField;
        requiredRow.hidden = !isField;
        rowsRow.hidden = kind !== 'textarea';
        optionsRow.hidden = !(kind === 'select' || kind === 'radio');
        rangeRow.hidden = !RANGE_TYPES[kind];
        patternRow.hidden = !LENGTH_TYPES[kind];
        conditionRow.hidden = !isField;
        expressionRow.hidden = !isField;
      }
      type.addEventListener('change', sync);
      sync();

      var save = make('button', { type: 'button', class: 'aurora-primary', 'data-forms-action': 'save-element', text: t('formsSave') });
      var cancel = make('button', { type: 'button', class: 'aurora-btn', text: t('formsCancel') });
      var foot = make('div', { class: 'ad-form-modal-foot' }, [cancel, save]);
      api.foot.appendChild(foot);
      cancel.addEventListener('click', api.close);
      save.addEventListener('click', function () {
        var next = {
          type: type.value,
          label: cleanText(label.value),
          name: cleanText(name.value),
          placeholder: cleanText(placeholder.value),
          help: cleanText(help.value),
          value: value.value,
          required: !!required.checked,
          options: options.value.split(/\r?\n/).map(cleanText).filter(Boolean),
          autocomplete: auto.value,
          min: range.querySelector('[data-forms-field="min"]').value,
          max: range.querySelector('[data-forms-field="max"]').value,
          step: range.querySelector('[data-forms-field="step"]').value,
          pattern: pattern.value,
          rows: rows.value,
          showIf: cleanText(conditionField.value),
          showIfValue: conditionValue.value,
          showIfExpression: cleanText(conditionExpression.value)
        };
        if (!next.label) { error.textContent = t('formsInvalidLabel'); error.hidden = false; label.focus(); return; }
        if (next.type !== 'submit' && !next.name) next.name = slug(next.label, 'field');
        if (next.type !== 'submit' && !/^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}$/.test(next.name || '')) {
          error.textContent = t('formsInvalidName'); error.hidden = false; name.focus(); return;
        }
        if (next.showIf && !/^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}$/.test(next.showIf)) {
          error.textContent = t('formsConditionalInvalid'); error.hidden = false; conditionField.focus(); return;
        }
        if (next.showIfExpression && !parseCondition(next.showIfExpression)) {
          error.textContent = t('formsConditionalInvalid'); error.hidden = false; conditionExpression.focus(); return;
        }
        if ((next.type === 'select' || next.type === 'radio') && !next.options.length) {
          error.textContent = t('formsInvalidOptions'); error.hidden = false; options.focus(); return;
        }
        api.setResult(next);
        api.close();
      });
      setTimeout(function () { label.focus(); }, 0);
    });

    function builderConfig(source) {
      if (source) return readForm(source);
      var cfg = defaultConfig(settings.defaultAction);
      cfg.privacy = settings.privacy === 'strict' ? 'strict' : 'standard';
      cfg.elements = defaultElements(t);
      cfg.submitLabel = t('formsDefaultSend');
      return cfg;
    }

    function draftKey() {
      return 'aurora-forms-draft:' + ((ed.options && ed.options.id) || ed.root.id || 'default');
    }

    function loadDraft() {
      if (!settings.drafts) return null;
      try {
        var raw = window.localStorage.getItem(draftKey());
        if (!raw) return null;
        var parsed = JSON.parse(raw);
        if (!parsed || !parsed.state || !Array.isArray(parsed.state.elements)) return null;
        return parsed;
      } catch (e) { return null; }
    }

    function saveDraft(state) {
      if (!settings.drafts) return;
      try {
        var meaningful = state.elements.length > 1 || state.action || state.name;
        if (!meaningful) { window.localStorage.removeItem(draftKey()); return; }
        window.localStorage.setItem(draftKey(), JSON.stringify({ saved: Date.now(), state: state }));
      } catch (e) { /* storage may be unavailable or full */ }
    }

    function clearDraft() {
      try { window.localStorage.removeItem(draftKey()); } catch (e) { /* nothing to clear */ }
    }

    ed.registerModal('forms', function (api) {
      var original = api.opts.form || null;
      var state = builderConfig(original);
      var selected = 0;
      var body = api.body;
      body.classList.add('ad-form-builder');
      var error = make('div', { class: 'aurora-notice aurora-notice-error ad-form-error', role: 'alert', hidden: true });
      body.appendChild(error);

      var draft = original ? null : loadDraft();
      var draftDiscarded = false;
      if (draft) {
        var draftBox = make('div', { class: 'aurora-notice ad-form-draft', role: 'status' });
        draftBox.appendChild(make('strong', { text: t('formsDraft') }));
        draftBox.appendChild(make('div', { class: 'aurora-hint', text: t('formsDraftHint') }));
        var restore = make('button', { type: 'button', class: 'aurora-btn', 'data-forms-action': 'restore-draft', text: t('formsRestoreDraft') });
        var discard = make('button', { type: 'button', class: 'aurora-btn', 'data-forms-action': 'discard-draft', text: t('formsDiscardDraft') });
        draftBox.appendChild(make('div', { class: 'ad-form-draft-actions' }, [restore, discard]));
        body.appendChild(draftBox);
        discard.addEventListener('click', function () {
          draftDiscarded = true;
          clearDraft();
          body.removeChild(draftBox);
        });
        restore.addEventListener('click', function () {
          var checked = normaliseConfig(draft.state, settings.defaultAction, settings);
          if (!checked.ok) {
            error.textContent = t(checked.error, checked.vars); error.hidden = false; return;
          }
          state = checked.value;
          fillInputs();
          draw();
          body.removeChild(draftBox);
          ed.notify(t('formsDraftRestored'), 'ok');
        });
      }

      if (!original && settings.templates) {
        var templateSelect = make('select', { class: 'ad-form-input', 'data-forms-field': 'template', 'aria-label': t('formsStartFrom') });
        TEMPLATES.forEach(function (template) {
          templateSelect.appendChild(make('option', { value: template.id, text: t(template.label) }));
        });
        var apply = make('button', { type: 'button', class: 'aurora-btn', 'data-forms-action': 'apply-template', text: t('formsApplyTemplate') });
        body.appendChild(make('div', { class: 'ad-form-template' }, [
          make('label', { text: t('formsStartFrom') }), templateSelect, apply
        ]));
        apply.addEventListener('click', function () {
          var chosen = null;
          TEMPLATES.some(function (template) { if (template.id === templateSelect.value) { chosen = template; return true; } return false; });
          if (!chosen) return;
          var elements = chosen.elements ? localiseElements(clone(chosen.elements), t) : defaultElements(t);
          var checked = normaliseConfig(Object.assign({}, captureState(), {
            submitLabel: chosen.submitLabelKey ? t(chosen.submitLabelKey) : chosen.submitLabel,
            steps: [], elements: elements
          }), settings.defaultAction, settings);
          if (!checked.ok) { error.textContent = t(checked.error, checked.vars); error.hidden = false; return; }
          state = checked.value;
          fillInputs();
          draw();
        });
      }

      var action = textInput('action', state.action || '', t('formsAction'), { inputmode: 'url' });
      body.appendChild(fieldRow(t('formsAction'), action));
      body.appendChild(make('div', { class: 'aurora-hint', text: t('formsActionHint') }));

      var trust = make('div', { class: 'ad-form-trust' });
      var trustText = make('div', { class: 'aurora-hint' });
      var trustCheck = make('input', { type: 'checkbox', 'data-forms-field': 'trust' });
      var trustLabel = make('label', { class: 'aurora-field-check' }, [trustCheck, make('span', { text: t('formsTrustConfirm') })]);
      trust.appendChild(make('div', { class: 'ad-form-trust-title', text: t('formsTrustTitle') }));
      trust.appendChild(trustText);
      trust.appendChild(trustLabel);
      body.appendChild(trust);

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

      var direction = make('select', { class: 'ad-form-input', 'data-forms-field': 'direction', 'aria-label': t('formsDirection') }, [
        make('option', { value: '', text: t('formsDirInherit'), selected: !state.dir }),
        make('option', { value: 'ltr', text: t('formsDirLtr'), selected: state.dir === 'ltr' }),
        make('option', { value: 'rtl', text: t('formsDirRtl'), selected: state.dir === 'rtl' })
      ]);
      body.appendChild(fieldRow(t('formsDirection'), direction));

      var privacy = make('select', { class: 'ad-form-input', 'data-forms-field': 'privacy', 'aria-label': t('formsPrivacy') }, [
        make('option', { value: 'standard', text: t('formsPrivacyStandard'), selected: state.privacy !== 'strict' }),
        make('option', { value: 'strict', text: t('formsPrivacyStrict'), selected: state.privacy === 'strict' })
      ]);
      body.appendChild(fieldRow(t('formsPrivacy'), privacy));
      body.appendChild(make('div', { class: 'aurora-hint', text: t('formsPrivacyHint') }));

      var formName = textInput('form-name', state.name || '', t('formsName'));
      body.appendChild(fieldRow(t('formsName'), formName));
      var submitLabel = textInput('submit-label', state.submitLabel || 'Send', t('formsSubmitLabel'));
      body.appendChild(fieldRow(t('formsSubmitLabel'), submitLabel));

      var list = make('div', { class: 'ad-form-elements', role: 'group', 'aria-label': t('formsElements') });
      body.appendChild(make('h4', { class: 'ad-form-elements-title', text: t('formsElements') }));
      body.appendChild(list);

      var stepsTitle = make('h4', { class: 'ad-form-elements-title', text: t('formsSteps') });
      var stepsList = make('div', { class: 'ad-form-steps' });
      var addStep = make('button', { type: 'button', class: 'aurora-btn', 'data-forms-action': 'add-step', text: t('formsAddStep') });
      body.appendChild(stepsTitle);
      body.appendChild(stepsList);
      body.appendChild(addStep);

      function drawSteps() {
        stepsList.textContent = '';
        state.steps.forEach(function (step, index) {
          var row = make('div', { class: 'ad-form-step-row' });
          var title = make('input', { type: 'text', class: 'ad-form-input', maxlength: '80',
            value: step.title || t('formsStepDefault', { n: index + 1 }),
            placeholder: t('formsStepPlaceholder'), 'aria-label': t('formsStepTitle') + ' ' + (index + 1) });
          title.addEventListener('input', function () { step.title = title.value.slice(0, 80); });
          var remove = make('button', { type: 'button', class: 'aurora-btn ad-form-icon', text: '×',
            title: t('formsStepRemove'), 'aria-label': t('formsStepRemove') + ' ' + (index + 1) });
          remove.addEventListener('click', function () {
            state.steps.splice(index, 1);
            state.elements.forEach(function (item) {
              if (item.stepIndex === undefined) return;
              var at = parseInt(item.stepIndex, 10) || 0;
              if (at === index) item.stepIndex = 0;
              else if (at > index) item.stepIndex = at - 1;
              if (item.stepIndex >= state.steps.length) item.stepIndex = Math.max(0, state.steps.length - 1);
              if (!state.steps.length) delete item.stepIndex;
            });
            draw();
          });
          row.appendChild(title);
          row.appendChild(remove);
          stepsList.appendChild(row);
        });
        if (!state.steps.length) {
          stepsList.appendChild(make('p', { class: 'aurora-hint', text: t('formsStepNone') }));
        }
      }
      addStep.addEventListener('click', function () {
        if (state.steps.length >= 12) return;
        state.steps.push({ title: t('formsStepDefault', { n: state.steps.length + 1 }) });
        draw();
      });

      var addType = make('select', { class: 'ad-form-input', 'data-forms-field': 'add-type', 'aria-label': t('formsAddType') });
      allowed.forEach(function (choice) {
        addType.appendChild(make('option', { value: choice.type, text: t(choice.label) }));
      });
      var add = make('button', { type: 'button', class: 'aurora-btn', 'data-forms-action': 'add-element', text: t('formsAdd') });
      body.appendChild(make('div', { class: 'ad-form-add' }, [addType, add]));

      function updateTrust() {
        var info = actionInfo(action.value);
        trust.hidden = !action.value.trim();
        trustText.textContent = info.kind === 'external'
          ? t('formsTrustExternal', { host: info.host })
          : info.kind === 'internal' ? t('formsTrustInternal', { host: info.host }) : t('formsTrustEmpty');
        trustLabel.hidden = info.kind !== 'external';
        if (info.kind !== 'external') trustCheck.checked = false;
        trust.classList.toggle('is-external', info.kind === 'external');
      }
      action.addEventListener('input', updateTrust);
      updateTrust();
      if (original) {
        var originalInfo = actionInfo(state.action);
        trustCheck.checked = originalInfo.kind === 'external';
      }

      function fillInputs() {
        action.value = state.action || '';
        method.value = state.method === 'get' ? 'get' : 'post';
        target.value = state.target === '_blank' ? '_blank' : '_self';
        direction.value = state.dir || '';
        privacy.value = state.privacy === 'strict' ? 'strict' : 'standard';
        formName.value = state.name || '';
        submitLabel.value = state.submitLabel || 'Send';
        updateTrust();
      }

      function draw() {
        drawSteps();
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
          if (conditionText(item)) {
            main.appendChild(make('span', { class: 'ad-form-element-condition', text: t('formsConditional') + ': ' + conditionText(item) }));
          }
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
            openElement(item, function (next) { if (next) { state.elements[index] = next; draw(); } });
          });
          dup.addEventListener('click', function () {
            var copy = clone(item);
            copy.name = '';
            copy.label = copy.label + ' (copy)';
            if (state.steps.length && copy.type !== 'submit') copy.stepIndex = parseInt(item.stepIndex, 10) || 0;
            state.elements.splice(index + 1, 0, copy);
            selected = index + 1; draw();
          });
          remove.addEventListener('click', function () {
            state.elements.splice(index, 1);
            if (selected >= state.elements.length) selected = Math.max(0, state.elements.length - 1);
            draw();
          });
          row.appendChild(make('span', { class: 'ad-form-row-actions' }, [up, down, edit, dup, remove]));
          if (state.steps.length && item.type !== 'submit') {
            var stepPick = make('select', { class: 'ad-form-input ad-form-step-pick',
              'data-forms-field': 'element-step', 'aria-label': t('formsPlaceInStep') });
            state.steps.forEach(function (step, si) {
              stepPick.appendChild(make('option', { value: String(si),
                text: step.title || t('formsStepDefault', { n: si + 1 }),
                selected: (parseInt(item.stepIndex, 10) || 0) === si }));
            });
            stepPick.addEventListener('change', function () {
              item.stepIndex = parseInt(stepPick.value, 10) || 0;
            });
            row.appendChild(stepPick);
          }
          list.appendChild(row);
        });
      }
      draw();

      add.addEventListener('click', function () {
        var item = blankElement(addType.value);
        item.label = addType.value === 'submit' ? t('formsSubmit') : typeLabel(addType.value);
        item.options = addType.value === 'select' || addType.value === 'radio' ? ['Option 1', 'Option 2'] : [];
        openElement(item, function (next) {
          if (!next) return;
          if (state.steps.length && next.type !== 'submit') {
            var base = state.elements[selected];
            next.stepIndex = base ? Math.max(0, Math.min(state.steps.length - 1, parseInt(base.stepIndex, 10) || 0)) : 0;
          }
          state.elements.push(next);
          selected = state.elements.length - 1;
          draw();
        });
      });

      function captureState() {
        state.action = action.value;
        state.method = method.value;
        state.target = target.value;
        state.dir = direction.value;
        state.privacy = privacy.value;
        state.name = formName.value;
        state.submitLabel = submitLabel.value;
        return state;
      }

      function collect() {
        captureState();
        var checked = normaliseConfig(state, settings.defaultAction, settings);
        if (!checked.ok) { error.textContent = t(checked.error, checked.vars); error.hidden = false; return null; }
        return checked.value;
      }

      function commit() {
        var value = collect();
        if (!value) return;
        var info = actionInfo(value.action);
        if (info.kind === 'external' && !trustCheck.checked) {
          error.textContent = t('formsTrustRequired'); error.hidden = false; trustCheck.focus(); return;
        }
        var html = renderForm(value);
        if (original) {
          var holder = document.createElement('div');
          AuroraDocs.setHTML(holder, html);
          var fresh = holder.firstChild;
          if (!fresh) { error.textContent = t('formsNoForms'); error.hidden = false; return; }
          ed._pushHistory();
          original.parentNode.replaceChild(fresh, original);
          var nextForm = fresh.querySelector('form');
          applyConditions(nextForm);
          ed.afterEdit();
          ed.notify(t('formsUpdated'), 'ok');
          api.setResult(nextForm);
        } else {
          ed._restoreRange();
          var form = insertRendered(html);
          if (!form) { error.textContent = t('formsNoForms'); error.hidden = false; return; }
          clearDraft();
          ed.notify(t('formsInserted'), 'ok');
          api.setResult(form);
        }
        api.close();
      }

      if (!original) {
        api.opts.onClose = function (result) {
          if (!result && !draftDiscarded) { captureState(); saveDraft(state); }
        };
      }

      var insert = make('button', { type: 'button', class: 'aurora-primary', 'data-forms-action': 'insert-form', text: t(original ? 'formsUpdate' : 'formsInsert') });
      var cancel = make('button', { type: 'button', class: 'aurora-btn', text: t('formsCancel') });
      api.foot.appendChild(make('div', { class: 'ad-form-modal-foot' }, [cancel, insert]));
      cancel.addEventListener('click', api.close);
      insert.addEventListener('click', commit);
      setTimeout(function () { action.focus(); }, 0);
    });

    return { openElement: openElement };
  }

  window.AuroraFormsBuilder = { register: register };
})(window.AuroraDocs);
