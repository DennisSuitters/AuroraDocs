/* Templates plugin for AuroraDocs.
 *
 * Adds a toolbar button that opens a picker of HTML templates. Each template is shown as
 * a thumbnail. Choosing one switches the same dialog to a form with one field per
 * {{placeholder}} in the template. The filled template is inserted at the caret.
 *
 * Templates are listed in plugins/templates/content/index.json:
 *   [ { "id": "invoice", "name": "Invoice", "thumb": "invoice.svg", "file": "invoice.html" } ]
 *
 * Options:
 *   index:   URL of the template index (default 'plugins/templates/content/index.json')
 *   base:    folder the index's relative paths are resolved against (default: the index's folder)
 *   templates: an inline array in the same shape, used instead of fetching the index
 *
 * Placeholders are written {{name}}. Each unique name gets one field. Values are
 * HTML-escaped when filled, and the result is sanitised by insertHTML.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      templatesBtn: 'Templates', templatesTitle: 'Insert template', templatesFill: 'Fill in template',
      templatesEmpty: 'No templates are available.', templatesLoadError: 'Could not load the template list.',
      templatesFileError: 'Could not load this template.', templatesBack: 'Back',
      templatesNoPlaceholders: 'This template has no fields. It will be inserted as it is.',
      templatesInsert: 'Insert', templatesInserted: 'Template inserted',
      templatesChooseImage: 'Choose image',
      templatesActionLabel: 'When inserting', templatesModeInsert: 'Insert at the cursor', templatesModeReplace: 'Replace the whole document'
    },
    de: {
      templatesBtn: 'Vorlagen',
      templatesTitle: 'Vorlage einfügen',
      templatesFill: 'Vorlage ausfüllen',
      templatesEmpty: 'Keine Vorlagen verfügbar.',
      templatesLoadError: 'Die Vorlagenliste konnte nicht geladen werden.',
      templatesFileError: 'Diese Vorlage konnte nicht geladen werden.',
      templatesBack: 'Zurück',
      templatesNoPlaceholders: 'Diese Vorlage hat keine Felder. Sie wird unverändert eingefügt.',
      templatesInsert: 'Einfügen',
      templatesInserted: 'Vorlage eingefügt',
      templatesChooseImage: 'Bild auswählen',
      templatesActionLabel: 'Beim Einfügen', templatesModeInsert: 'An der Schreibmarke einfügen', templatesModeReplace: 'Gesamtes Dokument ersetzen',
      fieldLabel_invoice_number: 'Rechnungsnummer',
      fieldLabel_customer_name: 'Kundenname',
      fieldLabel_customer_address: 'Kundenadresse',
      fieldLabel_item: 'Position',
      fieldLabel_amount: 'Betrag',
      fieldLabel_due_date: 'Fälligkeitsdatum',
      fieldLabel_date: 'Datum',
      fieldLabel_date_time: 'Datum und Uhrzeit',
      fieldLabel_sender_name: 'Absendername',
      fieldLabel_recipient_name: 'Empfängername',
      fieldLabel_subject: 'Betreff',
      fieldLabel_meeting_title: 'Besprechungstitel',
      fieldLabel_attendees: 'Teilnehmende',
      fieldLabel_decision: 'Entscheidung',
      fieldLabel_action: 'Maßnahme',
      fieldLabel_action_owner: 'Verantwortliche Person',
      fieldLabel_headline: 'Überschrift',
      fieldLabel_intro: 'Einleitungstext',
      fieldLabel_product_image: 'Produktbild (URL)',
      fieldLabel_product_name: 'Produktname',
      fieldLabel_product_text: 'Produktbeschreibung',
      fieldLabel_product_price: 'Produktpreis',
      fieldLabel_cta_label: 'Schaltflächentext',
      fieldLabel_cta_url: 'Schaltflächen-Link',
      fieldLabel_signature: 'Unterschrift',
      fieldLabel_newsletter_name: 'Newsletter-Name',
      fieldLabel_issue_date: 'Ausgabedatum',
      fieldLabel_lead_title: 'Titelgeschichte',
      fieldLabel_lead_text: 'Text der Titelgeschichte',
      fieldLabel_story_one_title: 'Erste Meldung: Titel',
      fieldLabel_story_one_text: 'Erste Meldung: Text',
      fieldLabel_story_two_title: 'Zweite Meldung: Titel',
      fieldLabel_story_two_text: 'Zweite Meldung: Text',
      fieldLabel_product_one_image: 'Erstes Produktbild (URL)',
      fieldLabel_product_one_name: 'Erster Produktname',
      fieldLabel_product_one_price: 'Erster Produktpreis',
      fieldLabel_product_two_image: 'Zweites Produktbild (URL)',
      fieldLabel_product_two_name: 'Zweiter Produktname',
      fieldLabel_product_two_price: 'Zweiter Produktpreis',
      fieldLabel_product_three_image: 'Drittes Produktbild (URL)',
      fieldLabel_product_three_name: 'Dritter Produktname',
      fieldLabel_product_three_price: 'Dritter Produktpreis',
      fieldLabel_announcement_title: 'Ankündigungstitel',
      fieldLabel_announcement_text: 'Ankündigungstext',
      fieldLabel_event_date: 'Veranstaltungsdatum',
      fieldLabel_event_location: 'Veranstaltungsort'
    }
  };

  // A placeholder is {{name}} with a name of letters, digits, underscores, hyphens or dots.
  var PLACEHOLDER = /\{\{\s*([A-Za-z0-9_.\-]+)\s*\}\}/g;

  function escapeHTML(v) {
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /** The unique placeholder names in a template, in the order they first appear. */
  function placeholdersOf(html) {
    var seen = Object.create(null), names = [], m;
    PLACEHOLDER.lastIndex = 0;
    while ((m = PLACEHOLDER.exec(html)) !== null) {
      if (!seen[m[1]]) { seen[m[1]] = true; names.push(m[1]); }
    }
    return names;
  }

  /** Replaces each {{name}} with the escaped value for that name. Unknown names become ''. */
  function fill(html, values) {
    PLACEHOLDER.lastIndex = 0;
    return html.replace(PLACEHOLDER, function (_, name) {
      return Object.prototype.hasOwnProperty.call(values, name) ? escapeHTML(values[name]) : '';
    });
  }

  function resolveUrl(base, path) {
    if (/^(https?:|\/|data:)/i.test(path)) return path;
    return base.replace(/[^\/]*$/, '') + path;
  }

  AuroraDocs.registerPlugin({
    name: 'templates',
    displayName: 'Templates',
    strings: strings,

    init: function (ed, opts) {
      var t = function (k, v) { return ed.t(k, v); };
      var cfg = Object.assign({ index: 'plugins/templates/content/index.json', base: null, templates: null, mode: 'insert' }, opts || {});
      if (cfg.mode !== 'insert' && cfg.mode !== 'replace') {
        throw new Error('templates.mode must be "insert" or "replace"');
      }
      var indexUrl = cfg.index;
      var templates = null;   // loaded list
      var loading = null;     // the in-flight load, so the list is fetched once

      /** Loads the template list once, from an inline array or the index file. */
      function loadTemplates() {
        if (templates) return Promise.resolve(templates);
        if (loading) return loading;
        if (Array.isArray(cfg.templates)) {
          templates = cfg.templates.slice();
          return Promise.resolve(templates);
        }
        loading = fetch(indexUrl, { credentials: 'same-origin' })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (list) {
            if (!Array.isArray(list)) throw new Error('index is not a list');
            var base = cfg.base || indexUrl;
            templates = list.filter(function (x) { return x && x.file && x.name; }).map(function (x) {
              return { id: x.id || x.name, name: x.name, thumb: x.thumb ? resolveUrl(base, x.thumb) : '',
                       file: resolveUrl(base, x.file) };
            });
            return templates;
          })
          .catch(function (e) { loading = null; throw e; });
        return loading;
      }

      /** Fetches one template's HTML. */
      function loadFile(tpl) {
        return fetch(tpl.file, { credentials: 'same-origin' }).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        });
      }

      ed.addCommand({
        name: 'templates', label: 'templatesBtn', group: 'plugin',
        run: function (editor) { editor.openModal('templates', { title: 'templatesTitle' }); }
      });

      // Modal: a thumbnail picker first, then a form for the chosen template's placeholders.
      ed.registerModal('templates', function (api) {
        var body = api.body, foot = api.foot, editor = api.editor;
        var status = make('p', { class: 'aurora-tpl-status', role: 'status' });
        var grid = make('div', { class: 'aurora-tpl-grid' });
        var form = make('div', { class: 'aurora-tpl-form', hidden: 'hidden' });
        body.appendChild(status);
        body.appendChild(grid);
        body.appendChild(form);

        var back = make('button', { type: 'button', class: 'aurora-secondary', text: t('templatesBack') });
        back.hidden = true;
        var cancel = make('button', { type: 'button', class: 'aurora-secondary', text: t('cancel') });
        var primary = make('button', { type: 'button', class: 'aurora-primary', text: t('templatesInsert') });
        primary.hidden = true;
        cancel.addEventListener('click', api.close);
        back.addEventListener('click', showPicker);
        primary.addEventListener('click', insertFilled);
        foot.appendChild(back); foot.appendChild(cancel); foot.appendChild(primary);

        var current = null;     // the chosen template
        var currentHTML = '';   // its source, held while the form is open
        var fields = {};        // placeholder name -> input

        function showPicker() {
          current = null; form.hidden = true; form.textContent = ''; fields = {};
          grid.hidden = false; back.hidden = true; primary.hidden = true;
          status.textContent = '';
          loadTemplates().then(function (list) {
            grid.textContent = '';
            if (!list.length) { status.textContent = t('templatesEmpty'); return; }
            list.forEach(function (tpl) { grid.appendChild(tile(tpl)); });
          }).catch(function () { status.textContent = t('templatesLoadError'); });
        }

        function tile(tpl) {
          var btn = make('button', { type: 'button', class: 'aurora-tpl-tile', 'aria-label': tpl.name, title: tpl.name });
          var img = tpl.thumb ? make('img', { src: tpl.thumb, alt: '', loading: 'lazy' })
                              : make('span', { class: 'aurora-tpl-noimg', 'aria-hidden': 'true', text: '📄' });
          btn.appendChild(img);
          btn.appendChild(make('span', { class: 'aurora-tpl-name', text: tpl.name }));
          btn.addEventListener('click', function () { choose(tpl); });
          return btn;
        }

        /** Loads the chosen template and switches the dialog to its placeholder form. */
        function choose(tpl) {
          status.textContent = '';
          loadFile(tpl).then(function (html) {
            current = tpl; currentHTML = html;
            showForm(placeholdersOf(html));
          }).catch(function () { status.textContent = t('templatesFileError'); });
        }

        function showForm(names) {
          grid.hidden = true; grid.textContent = ''; form.hidden = false; form.textContent = '';
          back.hidden = false; primary.hidden = false;
          fields = {};
          if (!names.length) {
            status.textContent = t('templatesNoPlaceholders');
            return;
          }
          form.appendChild(modeChoice());
          names.forEach(function (name) {
            // Date and date-time names get a native picker; other names get a text box.
            var fieldKey = 'fieldLabel_' + name;
            var labelText = ed.t(fieldKey) !== fieldKey ? ed.t(fieldKey) : humanize(name);
            var built = window.AuroraFields.build(name, labelText);
            // Image placeholders can take a path from the file manager instead of a typed URL.
            // Without AuroraFM the text box stays, so a page without the manager still works.
            if (/(^|_)image$/i.test(name) && window.AuroraFM && typeof window.AuroraFM.open === 'function') {
              var control = built.label.querySelector('.aurora-field-control') || built.label;
              control.classList.add('aurora-tpl-image');
              var pick = make('button', { type: 'button', class: 'aurora-secondary', text: t('templatesChooseImage') });
              pick.addEventListener('click', function () {
                ed.openFileManager({ mode: 'image', onPick: function (url) {
                  if (!url) return;
                  built.input.value = url;
                  built.input.dispatchEvent(new Event('input', { bubbles: true }));
                  built.input.focus();
                } });
              });
              control.appendChild(pick);
            }
            form.appendChild(built.label);
            fields[name] = built.input;
          });
          var first = form.querySelector('input'); if (first) first.focus();
        }

        /** Insert or Replace, as two radio buttons. The plugin's configured mode is the default. */
        var chosenMode = cfg.mode;
        function modeChoice() {
          var group = make('fieldset', { class: 'aurora-tpl-mode' });
          group.appendChild(make('legend', { text: t('templatesActionLabel') }));
          // One number for the whole group, so both radios share a name and only one can be selected.
          var n = ++modeCount;
          [['insert', 'templatesModeInsert'], ['replace', 'templatesModeReplace']].forEach(function (pair) {
            var id = 'aurora-tpl-mode-' + pair[0] + '-' + n;
            var input = make('input', { type: 'radio', name: 'aurora-tpl-mode-' + n, id: id, value: pair[0] });
            if (chosenMode === pair[0]) input.checked = true;
            input.addEventListener('change', function () { if (input.checked) chosenMode = pair[0]; });
            var label = make('label', { 'for': id, text: t(pair[1]) });
            group.appendChild(make('div', { class: 'aurora-tpl-mode-opt' }, [input, label]));
          });
          return group;
        }
        var modeCount = 0;

        /** Fills the template from the form and inserts it at the caret. */
        function insertFilled() {
          if (!current) return;
          var values = {};
          Object.keys(fields).forEach(function (name) { values[name] = window.AuroraFields.valueOf(fields[name]); });
          var html = fill(currentHTML, values);
          if (chosenMode === 'replace') {
            // Replace the whole document. setHTML keeps it undoable and marks it dirty.
            editor.setHTML(editor.sanitize(html));
          } else {
            editor._restoreRange();
            editor.insertHTML(html);
          }
          editor.notify(t('templatesInserted'), 'ok');
          api.close();
        }

        showPicker();
      });

      return {
        /** Public: opens the picker, or inserts a template directly by its id. */
        open: function () { ed.openModal('templates', { title: 'templatesTitle' }); },
        list: function () { return loadTemplates(); },
        /** Fills a template string from values without opening the dialog. */
        fill: fill,
        placeholders: placeholdersOf
      };
    }
  });

  /** "customer_name" -> "Customer name". */
  function humanize(name) {
    var s = name.replace(/[._\-]+/g, ' ').trim();
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : name;
  }

  /** Small element builder, the same shape as the core's. */
  function make(tag, attrs, children) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'class') n.className = attrs[k];
      else if (k === 'hidden') { if (attrs[k]) n.hidden = true; }
      else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
})(window.AuroraDocs);
