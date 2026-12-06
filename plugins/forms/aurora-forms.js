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
 *   submit: 'block'          'block' cancels a submit in the editor, 'event' cancels it and
 *                            emits formsubmit with the values
 *   privacy: 'standard'      'strict' refuses other origins, sensitive field names and autofill
 *   allowExternal: false     let strict privacy keep a form that posts to another site
 *   drafts: true             keep an unsaved new form on this device and offer it again
 *   templates: true          offer the shipped starting points in the builder
 *
 * Public API (editor.getPlugin('forms')):
 *   openBuilder(form?)       open the builder, optionally prefilled from a form element
 *   insertForm(config)       insert a form and return its <form> element
 *   editForm(form)           open the builder for an existing form
 *   elementAt(node)          the .ad-form-field or .ad-form-actions around a node
 *   readForm(form)           the serialisable config of a form
 *   forms()                  every form this plugin inserted in the document
 *   actionInfo(url)          where an action sends data: empty, internal, external or invalid
 *   validate(form, opts)     accessible validation; returns { valid, errors }
 *   serialize(form)          the values and destination a submit would send
 *   submit(form)             validate, then emit formsubmit and return the payload
 *   applyConditions(form)    show or hide fields whose data-ad-show-if no longer matches
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      forms: 'Forms',
      formsAction: 'Action URL',
      formsActionHint: 'Where the form is sent. Leave empty to post to this page.',
      formsMethod: 'Method',
      formsMethodGet: 'GET',
      formsMethodPost: 'POST',
      formsTarget: 'Open in',
      formsSameWindow: 'Same window',
      formsNewWindow: 'New window',
      formsDirection: 'Text direction',
      formsDirInherit: 'Same as the page',
      formsDirLtr: 'Left to right',
      formsDirRtl: 'Right to left',
      formsName: 'Form name (optional)',
      formsSubmitLabel: 'Submit button label',
      formsPrivacy: 'Privacy',
      formsPrivacyStandard: 'Standard',
      formsPrivacyStrict: 'Strict',
      formsPrivacyHint: 'Strict refuses other sites and sensitive field names, and turns autofill off by default.',
      formsStartFrom: 'Start from',
      formsTemplateBlank: 'Blank form',
      formsTemplateContact: 'Contact form',
      formsTemplateSignup: 'Sign-up form',
      formsTemplateSurvey: 'Survey',
      formsApplyTemplate: 'Apply template',
      formsDraft: 'Unsaved draft',
      formsDraftHint: 'An unsaved form draft was found on this device.',
      formsRestoreDraft: 'Restore draft',
      formsDiscardDraft: 'Discard',
      formsDraftRestored: 'Draft restored',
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
      formsType: 'Type',
      formsLabel: 'Label',
      formsFieldName: 'Field name',
      formsPlaceholder: 'Placeholder',
      formsHelp: 'Help text',
      formsDefaultValue: 'Default value',
      formsRequired: 'Required',
      formsAutocomplete: 'Autofill',
      formsAutoDefault: 'Browser default',
      formsAutoOff: 'Off',
      formsAutoName: 'Full name',
      formsAutoEmail: 'Email address',
      formsAutoTel: 'Telephone',
      formsAutoUrl: 'Web address',
      formsOptions: 'Options',
      formsOptionsHint: 'One option per line.',
      formsMin: 'Minimum',
      formsMax: 'Maximum',
      formsStep: 'Step',
      formsPattern: 'Pattern',
      formsPatternHint: 'A regular expression the value must match.',
      formsRows: 'Rows',
      formsConditional: 'Show this field only when',
      formsConditionalField: 'Field',
      formsConditionalValue: 'Value',
      formsConditionalExpression: 'Advanced condition',
      formsConditionalAlways: 'Always show',
      formsConditionalInvalid: 'Choose a field for the condition.',
      formsConditionalMissing: 'The condition refers to “{field}”, which is not a field in this form.',
      formsConditionalSelf: 'A field cannot depend on itself.',
      formsConditionalCycle: 'Conditional fields cannot depend on each other in a loop.',
      formsDefaultName: 'Name',
      formsDefaultSend: 'Send',
      formsTemplateName: 'Name',
      formsTemplateEmail: 'Email',
      formsTemplateMessage: 'Message',
      formsTemplateSendMessage: 'Send message',
      formsTemplateDisplayName: 'Display name',
      formsTemplateTerms: 'I agree to the terms',
      formsTemplateCreateAccount: 'Create account',
      formsTemplateSource: 'How did you hear about us?',
      formsTemplateSourceOther: 'Where did you hear about us?',
      formsTemplateRating: 'Rating (1–5)',
      formsTemplateComments: 'Comments',
      formsTemplateSendSurvey: 'Send survey',
      formsOptionSearch: 'Search',
      formsOptionSocial: 'Social',
      formsOptionFriend: 'Friend',
      formsOptionOther: 'Other',
      formsSave: 'Save',
      formsInsert: 'Insert form',
      formsUpdate: 'Update form',
      formsCancel: 'Cancel',
      formsInvalidAction: 'Enter an http(s), root-relative or relative action URL.',
      formsInvalidLabel: 'Give every element a label.',
      formsInvalidName: 'Use a name with letters, numbers, dots, dashes or underscores.',
      formsInvalidOptions: 'A select or radio group needs at least one option.',
      formsPrivateField: 'Strict privacy refuses a field named “{name}”. Rename it or use the standard mode.',
      formsExternalBlocked: 'Strict privacy refuses a form that posts to another site.',
      formsTrustTitle: 'Destination',
      formsTrustExternal: 'This form sends its data to {host}, which is not this site.',
      formsTrustInternal: 'This form sends its data to this site ({host}).',
      formsTrustEmpty: 'This form sends its data to this page.',
      formsTrustConfirm: 'I trust this destination with the form data',
      formsTrustRequired: 'Confirm the destination before inserting the form.',
      formsRequiredMessage: '“{label}” is required.',
      formsEmailMessage: '“{label}” needs a valid email address.',
      formsUrlMessage: '“{label}” needs a valid web address.',
      formsPatternMessage: '“{label}” does not match the expected format.',
      formsRangeMessage: '“{label}” is outside the allowed range.',
      formsInvalidMessage: '“{label}” has an invalid value.',
      formsErrorSummary: 'Check these fields before sending:',
      formsSubmitBlocked: 'Submitting is blocked while editing. Save the document and open the published page to send the form.',
      formsSubmitEvent: 'The form values were handed to the page.',
      formsInserted: 'Form inserted',
      formsUpdated: 'Form updated',
      formsNoForms: 'The selection is not inside a form.',
      formsTools: 'Form tools',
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
      formsAction: 'Ziel-URL',
      formsActionHint: 'Wohin das Formular gesendet wird. Leer lassen, um an diese Seite zu senden.',
      formsMethod: 'Methode',
      formsMethodGet: 'GET',
      formsMethodPost: 'POST',
      formsTarget: 'Öffnen in',
      formsSameWindow: 'Demselben Fenster',
      formsNewWindow: 'Neuem Fenster',
      formsDirection: 'Textrichtung',
      formsDirInherit: 'Wie die Seite',
      formsDirLtr: 'Links nach rechts',
      formsDirRtl: 'Rechts nach links',
      formsName: 'Formularname (optional)',
      formsSubmitLabel: 'Beschriftung der Senden-Schaltfläche',
      formsPrivacy: 'Datenschutz',
      formsPrivacyStandard: 'Standard',
      formsPrivacyStrict: 'Streng',
      formsPrivacyHint: '„Streng“ lehnt andere Websites und sensible Feldnamen ab und schaltet die Autovervollständigung standardmäßig aus.',
      formsStartFrom: 'Vorlage',
      formsTemplateBlank: 'Leeres Formular',
      formsTemplateContact: 'Kontaktformular',
      formsTemplateSignup: 'Anmeldeformular',
      formsTemplateSurvey: 'Umfrage',
      formsApplyTemplate: 'Vorlage anwenden',
      formsDraft: 'Ungespeicherter Entwurf',
      formsDraftHint: 'Auf diesem Gerät wurde ein ungespeicherter Formularentwurf gefunden.',
      formsRestoreDraft: 'Entwurf wiederherstellen',
      formsDiscardDraft: 'Verwerfen',
      formsDraftRestored: 'Entwurf wiederhergestellt',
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
      formsType: 'Typ',
      formsLabel: 'Beschriftung',
      formsFieldName: 'Feldname',
      formsPlaceholder: 'Platzhalter',
      formsHelp: 'Hilfetext',
      formsDefaultValue: 'Standardwert',
      formsRequired: 'Pflichtfeld',
      formsAutocomplete: 'Autovervollständigung',
      formsAutoDefault: 'Browserstandard',
      formsAutoOff: 'Aus',
      formsAutoName: 'Vollständiger Name',
      formsAutoEmail: 'E-Mail-Adresse',
      formsAutoTel: 'Telefon',
      formsAutoUrl: 'Webadresse',
      formsOptions: 'Optionen',
      formsOptionsHint: 'Eine Option pro Zeile.',
      formsMin: 'Minimum',
      formsMax: 'Maximum',
      formsStep: 'Schritt',
      formsPattern: 'Muster',
      formsPatternHint: 'Ein regulärer Ausdruck, dem der Wert entsprechen muss.',
      formsRows: 'Zeilen',
      formsConditional: 'Feld nur anzeigen, wenn',
      formsConditionalField: 'Feld',
      formsConditionalValue: 'Wert',
      formsConditionalExpression: 'Erweiterte Bedingung',
      formsConditionalAlways: 'Immer anzeigen',
      formsConditionalInvalid: 'Wählen Sie ein Feld für die Bedingung.',
      formsConditionalMissing: 'Die Bedingung verweist auf „{field}“, das kein Feld in diesem Formular ist.',
      formsConditionalSelf: 'Ein Feld kann nicht von sich selbst abhängen.',
      formsConditionalCycle: 'Bedingte Felder können nicht in einer Schleife voneinander abhängen.',
      formsDefaultName: 'Name',
      formsDefaultSend: 'Senden',
      formsTemplateName: 'Name',
      formsTemplateEmail: 'E-Mail',
      formsTemplateMessage: 'Nachricht',
      formsTemplateSendMessage: 'Nachricht senden',
      formsTemplateDisplayName: 'Anzeigename',
      formsTemplateTerms: 'Ich stimme den Bedingungen zu',
      formsTemplateCreateAccount: 'Konto erstellen',
      formsTemplateSource: 'Wie haben Sie von uns erfahren?',
      formsTemplateSourceOther: 'Wo haben Sie von uns erfahren?',
      formsTemplateRating: 'Bewertung (1–5)',
      formsTemplateComments: 'Kommentare',
      formsTemplateSendSurvey: 'Umfrage senden',
      formsOptionSearch: 'Suche',
      formsOptionSocial: 'Soziale Netzwerke',
      formsOptionFriend: 'Freund',
      formsOptionOther: 'Andere',
      formsSave: 'Speichern',
      formsInsert: 'Formular einfügen',
      formsUpdate: 'Formular aktualisieren',
      formsCancel: 'Abbrechen',
      formsInvalidAction: 'Geben Sie eine http(s)-, absolute oder relative Ziel-URL ein.',
      formsInvalidLabel: 'Geben Sie jedem Element eine Beschriftung.',
      formsInvalidName: 'Verwenden Sie Buchstaben, Zahlen, Punkte, Bindestriche oder Unterstriche.',
      formsInvalidOptions: 'Eine Auswahlliste oder Radiogruppe braucht mindestens eine Option.',
      formsPrivateField: 'Der strenge Datenschutz lehnt ein Feld namens „{name}“ ab. Benennen Sie es um oder verwenden Sie den Standardmodus.',
      formsExternalBlocked: 'Der strenge Datenschutz lehnt ein Formular ab, das an eine andere Website sendet.',
      formsTrustTitle: 'Ziel',
      formsTrustExternal: 'Dieses Formular sendet seine Daten an {host}, nicht an diese Website.',
      formsTrustInternal: 'Dieses Formular sendet seine Daten an diese Website ({host}).',
      formsTrustEmpty: 'Dieses Formular sendet seine Daten an diese Seite.',
      formsTrustConfirm: 'Ich vertraue diesem Ziel mit den Formulardaten',
      formsTrustRequired: 'Bestätigen Sie das Ziel, bevor Sie das Formular einfügen.',
      formsRequiredMessage: '„{label}“ ist ein Pflichtfeld.',
      formsEmailMessage: '„{label}“ braucht eine gültige E-Mail-Adresse.',
      formsUrlMessage: '„{label}“ braucht eine gültige Webadresse.',
      formsPatternMessage: '„{label}“ entspricht nicht dem erwarteten Format.',
      formsRangeMessage: '„{label}“ liegt außerhalb des erlaubten Bereichs.',
      formsInvalidMessage: '„{label}“ hat einen ungültigen Wert.',
      formsErrorSummary: 'Prüfen Sie diese Felder vor dem Senden:',
      formsSubmitBlocked: 'Das Senden ist während der Bearbeitung gesperrt. Speichern Sie das Dokument und öffnen Sie die veröffentlichte Seite, um das Formular zu senden.',
      formsSubmitEvent: 'Die Formularwerte wurden an die Seite übergeben.',
      formsInserted: 'Formular eingefügt',
      formsUpdated: 'Formular aktualisiert',
      formsNoForms: 'Die Auswahl befindet sich nicht in einem Formular.',
      formsTools: 'Formularwerkzeuge',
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
  var TEXTUAL = { text: 1, email: 1, number: 1, tel: 1, url: 1, date: 1 };
  var LENGTH_TYPES = { text: 1, email: 1, tel: 1, url: 1, textarea: 1 };
  var RANGE_TYPES = { number: 1, date: 1 };
  var AUTOCOMPLETE = [
    { value: '', label: 'formsAutoDefault' },
    { value: 'off', label: 'formsAutoOff' },
    { value: 'name', label: 'formsAutoName' },
    { value: 'email', label: 'formsAutoEmail' },
    { value: 'tel', label: 'formsAutoTel' },
    { value: 'url', label: 'formsAutoUrl' }
  ];
  var AUTOCOMPLETE_SET = { off: 1, name: 1, email: 1, tel: 1, url: 1 };
  // A strict form never asks for credentials, payment or identity numbers through a text field.
  var PRIVATE_NAME = /(pass(word|wd)?|pwd|secret|ssn|social|credit|card(number)?|cvv|cvc|iban|account|routing|pin)([_.\[\]-]|$)/i;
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

  function cleanValue(value, max) {
    return String(value == null ? '' : value)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .slice(0, max || 500);
  }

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

  /** Where an action sends data. A relative action is internal; http(s) may leave the site. */
  function actionInfo(value) {
    var v = String(value == null ? '' : value).trim();
    if (!v) return { kind: 'empty', host: '', origin: '', https: true, url: '' };
    try {
      var base = (window.location && window.location.href) || 'http://localhost/';
      var url = new URL(v, base);
      var page = new URL(base);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return { kind: 'invalid', host: '', origin: '', https: false, url: v };
      return {
        kind: url.origin === page.origin ? 'internal' : 'external',
        host: url.host,
        origin: url.origin,
        https: url.protocol === 'https:',
        url: url.href
      };
    } catch (e) {
      return { kind: 'invalid', host: '', origin: '', https: false, url: v };
    }
  }

  // Templates and defaults name their copy by key, so a German editor inserts German labels and
  // options while the English output stays exactly as before.
  function localiseElements(elements, t) {
    return (elements || []).map(function (item) {
      var out = Object.assign({}, item);
      if (out.labelKey) { out.label = t(out.labelKey); delete out.labelKey; }
      if (out.optionKeys) {
        out.options = out.optionKeys.map(function (key) { return t(key); });
        delete out.optionKeys;
      }
      return out;
    });
  }

  function defaultElements(t) {
    return [
      Object.assign(blankElement('text'), {
        label: t ? t('formsDefaultName') : 'Name', name: 'name', required: true
      }),
      Object.assign(blankElement('submit'), {
        label: t ? t('formsDefaultSend') : 'Send', name: 'submit'
      })
    ];
  }

  function defaultConfig(action) {
    return {
      action: action || '',
      method: 'post',
      target: '_self',
      dir: '',
      autocomplete: 'on',
      privacy: 'standard',
      name: '',
      submitLabel: 'Send',
      elements: defaultElements()
    };
  }

  function blankElement(type) {
    return {
      type: type || 'text', label: '', name: '', placeholder: '', help: '', value: '',
      required: false, options: [], autocomplete: '', min: '', max: '', step: '',
      pattern: '', rows: '', showIf: '', showIfValue: '', showIfExpression: ''
    };
  }

  function normaliseElement(item, cfg, used) {
    var source = item || {};
    var type = TYPE_SET[source.type] ? source.type : 'text';
    var label = cleanText(source.label);
    if (!label) return { ok: false, error: 'formsInvalidLabel' };
    var name = source.name ? validName(source.name) : null;
    if (type === 'submit') {
      if (!name) name = uniqueName('submit', used); else used[name] = true;
      return { ok: true, value: Object.assign(blankElement('submit'), { label: label, name: name }) };
    }
    if (!name) name = uniqueName(slug(label, 'field'), used); else used[name] = true;
    if (cfg.privacy === 'strict' && PRIVATE_NAME.test(name)) {
      return { ok: false, error: 'formsPrivateField', vars: { name: name } };
    }
    var options = [];
    if (type === 'select' || type === 'radio') {
      options = (Array.isArray(source.options) ? source.options : String(source.options || '').split(/\r?\n/))
        .map(cleanText).filter(Boolean);
      if (!options.length) return { ok: false, error: 'formsInvalidOptions' };
    }
    var autocomplete = String(source.autocomplete || '').trim();
    if (autocomplete && !AUTOCOMPLETE_SET[autocomplete]) autocomplete = '';
    if (!autocomplete && cfg.privacy === 'strict') autocomplete = 'off';
    var showIf = source.showIf ? validName(source.showIf) : null;
    if (source.showIf && !showIf) return { ok: false, error: 'formsConditionalInvalid' };
    var showIfExpression = cleanText(source.showIfExpression).slice(0, 300);
    if (showIfExpression) {
      var runtime = window.AuroraFormsRuntime;
      if (!runtime || !runtime.parseCondition || !runtime.parseCondition(showIfExpression)) {
        return { ok: false, error: 'formsConditionalInvalid' };
      }
    }
    var value = cleanValue(source.value, 500);
    if (type === 'select') {
      if (value && options.indexOf(value) < 0) value = '';
    } else if (!TEXTUAL[type] && type !== 'textarea') {
      value = '';
    }
    var min = cleanValue(source.min, 40).trim();
    var max = cleanValue(source.max, 40).trim();
    var step = cleanValue(source.step, 40).trim();
    if (!RANGE_TYPES[type]) { min = ''; max = ''; step = ''; }
    var pattern = cleanValue(source.pattern, 200).trim();
    if (!LENGTH_TYPES[type]) pattern = '';
    var rows = String(source.rows == null ? '' : source.rows).trim();
    if (type !== 'textarea') rows = '';
    else if (!/^\d{1,2}$/.test(rows) || Number(rows) < 1 || Number(rows) > 50) rows = '4';
    return {
      ok: true,
      value: {
        type: type,
        label: label,
        name: name,
        placeholder: cleanText(source.placeholder).slice(0, 160),
        help: cleanText(source.help).slice(0, 240),
        value: value,
        required: !!source.required,
        options: options,
        autocomplete: autocomplete,
        min: min,
        max: max,
        step: step,
        pattern: pattern,
        rows: rows,
        showIf: showIf || '',
        showIfValue: showIf ? cleanText(source.showIfValue).slice(0, 160) : '',
        showIfExpression: showIfExpression
      }
    };
  }

  // A condition is only meaningful when it points at another field in this form and the graph has
  // no loop. A typo otherwise hides the field forever, and a cycle leaves both fields undecidable.
  function conditionText(item) {
    if (!item) return '';
    if (item.showIfExpression) return item.showIfExpression;
    return item.showIf ? item.showIf + '=' + item.showIfValue : '';
  }

  function conditionNames(item) {
    var raw = conditionText(item);
    if (!raw) return [];
    var runtime = window.AuroraFormsRuntime;
    var parsed = runtime && runtime.parseCondition ? runtime.parseCondition(raw) : null;
    if (!parsed) return [];
    var names = [];
    parsed.groups.forEach(function (group) {
      group.forEach(function (term) {
        if (names.indexOf(term.field) < 0) names.push(term.field);
      });
    });
    return names;
  }

  // A condition is only meaningful when every name points at another field in this form and the
  // graph has no loop. The runtime's parser is the single source of truth for the expression.
  function validateConditions(elements) {
    var fields = Object.create(null);
    elements.forEach(function (el) { if (el.type !== 'submit') fields[el.name] = el; });
    var names = Object.create(null);
    elements.forEach(function (el) { if (el.type !== 'submit') names[el.name] = conditionNames(el); });
    for (var i = 0; i < elements.length; i++) {
      var el = elements[i];
      var deps = names[el.name] || [];
      for (var d = 0; d < deps.length; d++) {
        if (deps[d] === el.name) return { ok: false, error: 'formsConditionalSelf' };
        if (!fields[deps[d]]) {
          return { ok: false, error: 'formsConditionalMissing', vars: { field: deps[d] } };
        }
      }
    }
    var state = Object.create(null);
    function visit(name) {
      if (state[name] === 2) return true;
      if (state[name] === 1) return false;
      state[name] = 1;
      var deps = names[name] || [];
      for (var d = 0; d < deps.length; d++) {
        if (!visit(deps[d])) return false;
      }
      state[name] = 2;
      return true;
    }
    for (var name in fields) {
      if (!visit(name)) return { ok: false, error: 'formsConditionalCycle' };
    }
    return { ok: true };
  }

  function normaliseConfig(input, fallbackAction, settings) {
    settings = settings || {};
    var cfg = Object.assign({}, defaultConfig(fallbackAction), clone(input) || {});
    var action = validAction(cfg.action);
    if (!action.ok) return { ok: false, error: 'formsInvalidAction' };
    cfg.action = action.value;
    cfg.method = /^get$/i.test(cfg.method) ? 'get' : 'post';
    cfg.target = cfg.target === '_blank' ? '_blank' : '_self';
    cfg.dir = cfg.dir === 'rtl' ? 'rtl' : cfg.dir === 'ltr' ? 'ltr' : '';
    cfg.autocomplete = cfg.autocomplete === 'off' ? 'off' : 'on';
    cfg.privacy = cfg.privacy === 'strict' ? 'strict' : 'standard';
    cfg.name = cleanText(cfg.name).slice(0, 80);
    cfg.submitLabel = cleanText(cfg.submitLabel) || 'Send';
    if (cfg.privacy === 'strict' && actionInfo(cfg.action).kind === 'external' && !settings.allowExternal) {
      return { ok: false, error: 'formsExternalBlocked' };
    }
    if (!Array.isArray(cfg.elements)) cfg.elements = [];
    var used = Object.create(null);
    for (var i = 0; i < cfg.elements.length; i++) {
      var checked = normaliseElement(cfg.elements[i] || {}, cfg, used);
      if (!checked.ok) return checked;
      cfg.elements[i] = checked.value;
    }
    if (!cfg.elements.length) return { ok: false, error: 'formsInvalidLabel' };
    var conditions = validateConditions(cfg.elements);
    if (!conditions.ok) return conditions;
    if (cfg.elements.some(function (el) { return el.type === 'submit'; })) {
      cfg.elements.forEach(function (el) {
        if (el.type === 'submit') el.label = cfg.submitLabel;
      });
    }
    return { ok: true, value: cfg };
  }

  function attr(name, value) {
    if (value === null || value === undefined || value === '') return '';
    return ' ' + name + '="' + escapeHtml(value) + '"';
  }

  function renderElement(item, id, submitLabel) {
    var label = escapeHtml(item.label);
    var name = escapeHtml(item.name);
    var required = item.required ? ' required' : '';
    var placeholder = item.placeholder ? ' placeholder="' + escapeHtml(item.placeholder) + '"' : '';
    var helpId = id + '_help';
    var help = item.help
      ? '<div class="ad-form-help" id="' + helpId + '">' + escapeHtml(item.help) + '</div>'
      : '';
    var described = item.help ? ' aria-describedby="' + helpId + '"' : '';
    var auto = item.autocomplete ? ' autocomplete="' + escapeHtml(item.autocomplete) + '"' : '';
    var condition = conditionText(item);
    var showIf = condition ? ' data-ad-show-if="' + escapeHtml(condition) + '"' : '';
    if (item.type === 'submit') {
      return '<div class="ad-form-actions">' +
        '<button type="submit" class="ad-form-submit" name="' + name + '">' +
        escapeHtml(submitLabel || item.label) + '</button></div>';
    }
    if (item.type === 'textarea') {
      return '<div class="ad-form-field"' + showIf + '><label for="' + id + '">' + label + '</label>' +
        '<textarea id="' + id + '" name="' + name + '" rows="' + escapeHtml(item.rows || '4') + '"' +
        placeholder + auto + required + described + '>' + escapeHtml(item.value || '') + '</textarea>' + help + '</div>';
    }
    if (item.type === 'select') {
      var opts = item.options.map(function (option) {
        var selected = item.value && option === item.value ? ' selected' : '';
        return '<option value="' + escapeHtml(option) + '"' + selected + '>' + escapeHtml(option) + '</option>';
      }).join('');
      return '<div class="ad-form-field"' + showIf + '><label for="' + id + '">' + label + '</label>' +
        '<select id="' + id + '" name="' + name + '"' + auto + required + described + '>' + opts + '</select>' + help + '</div>';
    }
    if (item.type === 'checkbox') {
      return '<div class="ad-form-field"' + showIf + '><label class="ad-form-choice">' +
        '<input type="checkbox" id="' + id + '" name="' + name + '" value="' +
        escapeHtml(item.value || 'yes') + '"' + auto + required + described + '> ' + label + '</label>' + help + '</div>';
    }
    if (item.type === 'radio') {
      var choices = item.options.map(function (option, index) {
        var optId = id + '_' + (index + 1);
        return '<label class="ad-form-choice" for="' + optId + '"><input type="radio" id="' + optId +
          '" name="' + name + '" value="' + escapeHtml(option) + '"' + required + '> ' + escapeHtml(option) + '</label>';
      }).join('');
      return '<fieldset class="ad-form-field ad-form-group"' + showIf +
        (item.help ? ' aria-describedby="' + helpId + '"' : '') + '><legend>' + label + '</legend>' +
        choices + help + '</fieldset>';
    }
    var extra = '';
    if (RANGE_TYPES[item.type]) {
      extra += attr('min', item.min) + attr('max', item.max) + attr('step', item.step);
    }
    if (LENGTH_TYPES[item.type] && item.pattern) extra += ' pattern="' + escapeHtml(item.pattern) + '"';
    return '<div class="ad-form-field"' + showIf + '><label for="' + id + '">' + label + '</label>' +
      '<input type="' + escapeHtml(item.type) + '" id="' + id + '" name="' + name + '"' +
      (item.value ? ' value="' + escapeHtml(item.value) + '"' : '') + placeholder + auto + required +
      described + extra + '>' + help + '</div>';
  }

  function renderForm(config) {
    var usedIds = Object.create(null);
    var formId = config.name ? uniqueId(slug(config.name, 'form'), usedIds) : null;
    var attrs = ['class="ad-form"', 'method="' + config.method + '"', 'target="' + config.target + '"'];
    if (config.action) attrs.push('action="' + escapeHtml(config.action) + '"');
    if (config.dir) attrs.push('dir="' + config.dir + '"');
    if (config.autocomplete === 'off') attrs.push('autocomplete="off"');
    if (config.target === '_blank') attrs.push('rel="noopener noreferrer"');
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
      return Object.assign(blankElement('submit'), {
        label: cleanText(input.textContent), name: input.getAttribute('name') || 'submit'
      });
    }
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
    var value = '';
    if (type === 'select') {
      Array.prototype.some.call(field.querySelectorAll('option'), function (o) {
        if (o.hasAttribute('selected')) { value = o.getAttribute('value') || cleanText(o.textContent); return true; }
        return false;
      });
    } else if (type === 'textarea') {
      value = input.defaultValue || '';
    } else if (TEXTUAL[type]) {
      value = input.getAttribute('value') || '';
    }
    var rawCondition = field.getAttribute('data-ad-show-if') || '';
    var parsed = parseCondition(rawCondition);
    var simple = parsed && parsed.groups.length === 1 && parsed.groups[0].length === 1
      && parsed.groups[0][0].op === '=';
    var show = simple ? { field: parsed.groups[0][0].field, value: parsed.groups[0][0].value } : { field: '', value: '' };
    var help = field.querySelector('.ad-form-help');
    return {
      type: type,
      label: fieldLabel(field),
      name: input.getAttribute('name') || '',
      placeholder: input.getAttribute('placeholder') || '',
      help: help ? cleanText(help.textContent) : '',
      value: value,
      required: input.hasAttribute('required'),
      options: options,
      autocomplete: input.getAttribute('autocomplete') || '',
      min: input.getAttribute('min') || '',
      max: input.getAttribute('max') || '',
      step: input.getAttribute('step') || '',
      pattern: input.getAttribute('pattern') || '',
      rows: input.getAttribute('rows') || '',
      showIf: show.field,
      showIfValue: show.value,
      showIfExpression: rawCondition && !simple ? rawCondition : ''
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
    var dir = form.getAttribute('dir');
    return {
      action: form.getAttribute('action') || '',
      method: (form.getAttribute('method') || 'post').toLowerCase() === 'get' ? 'get' : 'post',
      target: form.getAttribute('target') === '_blank' ? '_blank' : '_self',
      dir: dir === 'rtl' || dir === 'ltr' ? dir : '',
      autocomplete: form.getAttribute('autocomplete') === 'off' ? 'off' : 'on',
      name: form.getAttribute('name') || form.getAttribute('id') || '',
      submitLabel: submit ? cleanText(submit.textContent) : 'Send',
      elements: elements.length ? elements : defaultElements()
    };
  }

  function parseCondition(raw) {
    var runtime = window.AuroraFormsRuntime;
    return runtime && runtime.parseCondition ? runtime.parseCondition(raw) : null;
  }

  // The editor and a published page share one condition engine, including AND/OR, contains and
  // negation, so a saved expression behaves the same in the builder preview and on the site.
  function applyConditions(form) {
    if (!form || form.nodeName !== 'FORM') return;
    var runtime = window.AuroraFormsRuntime;
    if (runtime && runtime.apply) runtime.apply(form);
  }

  function validityMessage(control, label, t) {
    var v = control.validity || {};
    if (v.valueMissing) return t('formsRequiredMessage', { label: label });
    if (v.typeMismatch) {
      return control.type === 'email'
        ? t('formsEmailMessage', { label: label })
        : t('formsUrlMessage', { label: label });
    }
    if (v.patternMismatch) return t('formsPatternMessage', { label: label });
    if (v.rangeUnderflow || v.rangeOverflow || v.stepMismatch || v.badInput) return t('formsRangeMessage', { label: label });
    return t('formsInvalidMessage', { label: label });
  }

  AuroraDocs.registerPlugin({
    name: 'forms',
    displayName: 'Forms',
    profiles: ['html'],
    strings: strings,

    init: function (ed, opts) {
      var settings = Object.assign({
        defaultAction: '', allowedTypes: null, submit: 'block',
        privacy: 'standard', allowExternal: false, drafts: true, templates: true
      }, opts || {});
      if (['block', 'event'].indexOf(settings.submit) < 0) settings.submit = 'block';
      var t = function (key, vars) { return ed.t(key, vars); };
      var allowed = TYPES.filter(function (item) {
        return !settings.allowedTypes || settings.allowedTypes.indexOf(item.type) >= 0;
      });
      var elementDone = null;     // callback for the element modal
      var submitHandler = null;
      var inputHandler = null;

      function typeLabel(type) {
        var item = TYPE_SET[type] || TYPE_SET.text;
        return t(item.label);
      }

      function fieldRow(text, control) {
        var row = make('div', { class: 'aurora-field' });
        row.appendChild(make('label', { text: text }));
        row.appendChild(control);
        return row;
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
              elements: elements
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
          var item = blankElement(addType.value);
          item.label = addType.value === 'submit' ? t('formsSubmit') : typeLabel(addType.value);
          item.options = addType.value === 'select' || addType.value === 'radio' ? ['Option 1', 'Option 2'] : [];
          openElement(item, function (next) {
            if (!next) return;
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

      function forms() {
        return Array.prototype.slice.call(ed.editable.querySelectorAll('.ad-form-block > form.ad-form'));
      }

      // Insert one rendered form and return that form. Document order cannot identify it: a caret
      // above an existing form puts the new one first, so the previous "last form" was the old one.
      function insertRendered(html) {
        var before = forms();
        ed.insertHTML(html);
        var after = forms();
        var added = null;
        for (var i = 0; i < after.length; i++) {
          if (before.indexOf(after[i]) < 0) { added = after[i]; break; }
        }
        if (added) applyConditions(added);
        return added;
      }

      function applyAll(event) {
        var target = event && event.target;
        var form = target && target.closest ? target.closest('form.ad-form') : null;
        if (form && ed.editable.contains(form)) { applyConditions(form); return; }
        forms().forEach(applyConditions);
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
        var parent = form ? readForm(form) : defaultConfig('');
        var fake = {
          elements: [value], submitLabel: value.label, name: 'adfield' + Date.now().toString(36) + Math.floor(Math.random() * 1000),
          action: '', method: parent.method, target: parent.target, dir: parent.dir,
          autocomplete: parent.autocomplete, privacy: parent.privacy
        };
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
        applyConditions(form);
        ed.afterEdit();
        return replacement;
      }

      function serialize(form) {
        // The standalone runtime owns the published-page payload and the editor uses the same
        // serializer, so a form cannot mean one thing in the builder and another after saving.
        var shared = window.AuroraFormsRuntime.serialize(form);
        return { action: shared.action, method: shared.method, target: shared.target, dir: shared.dir, values: shared.values };
      }

      // A host can save this beside the form and enforce the same field names, options, lengths
      // and conditions on the server. Conditions are the raw expression, not only field=value.
      function schema(form) {
        if (!form || form.nodeName !== 'FORM') return null;
        var fields = [];
        Array.prototype.forEach.call(form.querySelectorAll('.ad-form-field'), function (field) {
          var control = field.querySelector('input,select,textarea');
          if (!control) return;
          var name = control.getAttribute('name') || '';
          if (!name || name === '_gotcha' || name === '_idempotency') return;
          var type = (control.getAttribute('type') || 'text').toLowerCase();
          if (control.nodeName === 'TEXTAREA') type = 'textarea';
          else if (control.nodeName === 'SELECT') type = 'select';
          else if (type === 'radio') type = 'radio';
          else if (type === 'checkbox') type = 'checkbox';
          if (type === 'submit' || type === 'button' || type === 'reset' || type === 'file') return;
          var options = [];
          if (type === 'select') {
            Array.prototype.forEach.call(field.querySelectorAll('option'), function (option) {
              options.push(option.getAttribute('value') == null ? cleanText(option.textContent) : option.getAttribute('value'));
            });
          } else if (type === 'radio') {
            Array.prototype.forEach.call(field.querySelectorAll('input[type="radio"]'), function (option) {
              options.push(option.getAttribute('value') || '');
            });
          }
          var minLength = parseInt(control.getAttribute('minlength'), 10);
          var maxLength = parseInt(control.getAttribute('maxlength'), 10);
          fields.push({
            name: name,
            type: type,
            required: control.hasAttribute('required'),
            minLength: isNaN(minLength) ? null : minLength,
            maxLength: isNaN(maxLength) ? null : maxLength,
            pattern: control.getAttribute('pattern') || null,
            options: options,
            condition: field.getAttribute('data-ad-show-if') || null
          });
        });
        return {
          version: 1,
          name: form.getAttribute('name') || form.getAttribute('id') || '',
          action: form.getAttribute('action') || '',
          method: (form.getAttribute('method') || 'post').toLowerCase() === 'get' ? 'get' : 'post',
          fields: fields
        };
      }

      function clearFieldState(control) {
        if (!control || !control.setCustomValidity) return;
        control.setCustomValidity('');
        control.removeAttribute('aria-invalid');
      }

      function validate(form, options) {
        options = options || {};
        var errors = [];
        if (!form || form.nodeName !== 'FORM') return { valid: true, errors: errors };
        Array.prototype.forEach.call(form.elements, function (el) {
          if (el.setCustomValidity) el.setCustomValidity('');
        });
        Array.prototype.forEach.call(form.querySelectorAll('.ad-form-field'), function (field) {
          if (field.hidden) return;
          var control = field.querySelector('input,select,textarea');
          if (!control || control.disabled || control.type === 'hidden' || !control.willValidate) return;
          if (!control.checkValidity()) {
            var label = fieldLabel(field) || control.name || t('formsFieldName');
            var message = validityMessage(control, label, t);
            control.setCustomValidity(message);
            control.setAttribute('aria-invalid', 'true');
            errors.push({ name: control.name, label: label, message: message, control: control, field: field });
          } else {
            control.removeAttribute('aria-invalid');
          }
        });
        if (errors.length) {
          if (options.summary !== false) {
            ed.notify(t('formsErrorSummary') + ' ' + errors[0].message, 'error');
          }
          if (options.focus !== false) {
            try { errors[0].control.focus({ preventScroll: false }); }
            catch (e) { errors[0].control.focus(); }
          }
        }
        return { valid: !errors.length, errors: errors };
      }

      function submitForm(form) {
        if (!form || form.nodeName !== 'FORM') return { ok: false, errors: [] };
        var checked = validate(form);
        if (!checked.valid) return { ok: false, errors: checked.errors };
        var payload = serialize(form);
        ed.emit('formsubmit', payload);
        return { ok: true, payload: payload };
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
            openElement(value, function (next) { if (next) replaceField(field, next); });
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
            applyConditions(form);
            ed.afterEdit();
          } });
          items.push({ label: t('formsAddAfter'), run: function () {
            var item = blankElement('text');
            openElement(item, function (value) {
              if (!value) return;
              var next = renderField(value, form, null);
              if (!next) return;
              ed._pushHistory();
              field.parentNode.insertBefore(next, field.nextSibling);
              applyConditions(form);
              ed.afterEdit();
            });
          } });
          items.push({ label: t('formsRemove'), run: function () {
            ed._pushHistory();
            field.parentNode.removeChild(field);
            applyConditions(form);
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
        if (!form || !ed.editable.contains(form)) return;
        event.preventDefault();
        if (settings.submit === 'event') {
          var result = submitForm(form);
          if (result.ok) ed.notify(t('formsSubmitEvent'), 'ok');
          return;
        }
        if (validate(form).valid) ed.notify(t('formsSubmitBlocked'), 'error');
      };
      inputHandler = function (event) {
        var target = event.target;
        var form = target && target.closest ? target.closest('form.ad-form') : null;
        if (form && ed.editable.contains(form)) {
          applyConditions(form);
          clearFieldState(target);
        }
      };
      ed.root.addEventListener('submit', submitHandler, true);
      ed.root.addEventListener('input', inputHandler, true);
      ed.root.addEventListener('change', inputHandler, true);
      // A saved document arrives with the initial content (before init ends) or later through
      // setHTML()/insertHTML(), both of which emit change. Apply the saved conditions then too, so
      // a reader sees the fields their controlling values select without touching the controls.
      ed.on('ready', applyAll);
      ed.on('change', applyAll);
      applyAll();

      function release() {
        if (submitHandler) ed.root.removeEventListener('submit', submitHandler, true);
        if (inputHandler) {
          ed.root.removeEventListener('input', inputHandler, true);
          ed.root.removeEventListener('change', inputHandler, true);
        }
        ed.off('ready', applyAll);
        ed.off('change', applyAll);
        submitHandler = null;
        inputHandler = null;
      }
      ed.on('plugin-inactive', function (event) { if (event && event.name === 'forms') release(); });
      ed.on('destroy', release);

      function insertForm(input) {
        var config = Object.assign({ privacy: settings.privacy }, input || {});
        if (!Array.isArray(config.elements)) config.elements = defaultElements(t);
        else config.elements = localiseElements(config.elements, t);
        if (!config.submitLabel) config.submitLabel = t('formsDefaultSend');
        var checked = normaliseConfig(config, settings.defaultAction, settings);
        if (!checked.ok) { ed.notify(t(checked.error, checked.vars), 'error'); return null; }
        return insertRendered(renderForm(checked.value));
      }

      return {
        openBuilder: function (form) { return form ? editForm(form) : ed.openModal('forms'); },
        insertForm: insertForm,
        editForm: editForm,
        elementAt: elementAt,
        readForm: readForm,
        forms: forms,
        actionInfo: actionInfo,
        validate: validate,
        serialize: serialize,
        submit: submitForm,
        applyConditions: applyConditions,
        schema: schema
      };
    },

    destroy: function () { /* instance listeners are removed through ed.on('destroy') */ }
  });
})(window.AuroraDocs);
