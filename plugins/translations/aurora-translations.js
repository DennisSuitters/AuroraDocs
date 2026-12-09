/* Plugin: linked language versions.
 *
 * A CMS page often exists in more than one language. This plugin keeps the links to the other
 * language versions beside the body, keyed by locale, so a host saves them with the HTML. Nothing
 * is written into the document.
 *
 * Options (pluginOptions.translations):
 *   source: 'en'                  the language of this document
 *   locales: ['de', 'fr', 'es']   suggestions offered in the dialogs
 *
 * Data: cms.translations = { source, versions: [{ locale, id, title, url }] }
 * The list is newest first and capped at 20 entries; one entry per locale.
 *
 * Public API (editor.getPlugin('translations')):
 *   get()            a deep copy of the stored value
 *   set(value)       validates the whole value; true when saved
 *   link(entry)      adds or replaces one locale; true when saved
 *   unlink(locale)   removes one locale; true when it was there
 *   locales()        the locales that have a version
 *
 * Events: `translations:change` with a copy of the value.
 */
(function (AuroraDocs) {
  'use strict';

  var KEY = 'cms.translations';
  var MAX = 20;
  var LOCALE = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/;

  var strings = {
    en: {
      translationsBtn: 'Language versions',
      translationsTitle: 'Language versions',
      translationsSource: 'This page is written in',
      translationsExisting: 'Linked versions',
      translationsEmpty: 'No other language version is linked yet.',
      translationsLocale: 'Language',
      translationsTitleField: 'Title in that language',
      translationsUrl: 'Address or page id',
      translationsUrlHint: 'A path such as /de/ or a full https:// address. It may stay empty.',
      translationsAdd: 'Link version',
      translationsRemove: 'Remove',
      translationsClose: 'Close',
      translationsNoLocales: 'Every suggested language is linked.',
      translationsInvalidLocale: 'Use a lower-case language tag, for example de or pt-BR.',
      translationsInvalidTitle: 'Enter the title this version has in that language.',
      translationsInvalidUrl: 'Use a path starting with / or a full http:// or https:// address.',
      translationsSaved: 'Language version linked.',
      translationsRemoved: 'Language version removed.',
      translationsCompare: 'Compare',
      translationsComparing: 'Comparing the versions…',
      translationsCompareFail: 'Could not read that language version.',
      translationsCompareSame: 'The two versions have the same text.',
      translationsCompareCounts: 'Added {added}, removed {removed}',
      translationsCompareCapped: 'Only the first 400 changes are shown.'
    },
    de: {
      translationsBtn: 'Sprachversionen',
      translationsTitle: 'Sprachversionen',
      translationsSource: 'Diese Seite ist geschrieben in',
      translationsExisting: 'Verknüpfte Versionen',
      translationsEmpty: 'Es ist noch keine andere Sprachversion verknüpft.',
      translationsLocale: 'Sprache',
      translationsTitleField: 'Titel in dieser Sprache',
      translationsUrl: 'Adresse oder Seiten-ID',
      translationsUrlHint: 'Ein Pfad wie /de/ oder eine vollständige https://-Adresse. Das Feld darf leer bleiben.',
      translationsAdd: 'Version verknüpfen',
      translationsRemove: 'Entfernen',
      translationsClose: 'Schließen',
      translationsNoLocales: 'Alle vorgeschlagenen Sprachen sind verknüpft.',
      translationsInvalidLocale: 'Verwenden Sie einen Sprachcode in Kleinbuchstaben, zum Beispiel de oder pt-BR.',
      translationsInvalidTitle: 'Geben Sie den Titel ein, den diese Version in dieser Sprache hat.',
      translationsInvalidUrl: 'Verwenden Sie einen Pfad mit / am Anfang oder eine vollständige http://- oder https://-Adresse.',
      translationsSaved: 'Sprachversion verknüpft.',
      translationsRemoved: 'Sprachversion entfernt.',
      translationsCompare: 'Vergleichen',
      translationsComparing: 'Versionen werden verglichen…',
      translationsCompareFail: 'Diese Sprachversion konnte nicht gelesen werden.',
      translationsCompareSame: 'Die beiden Versionen haben den gleichen Text.',
      translationsCompareCounts: '{added} hinzugefügt, {removed} entfernt',
      translationsCompareCapped: 'Es werden nur die ersten 400 Änderungen angezeigt.'
    }
  };

  function text(value, max) { return AuroraContentIndex.text(value, max); }

  function validUrl(value) { return AuroraContentIndex.sitePath(value, true); }

  function rowOf(value) {
    var row = value || {};
    var locale = text(row.locale, 32);
    var title = text(row.title, 120);
    if (!LOCALE.test(locale) || !title) return null;
    var url = text(row.url, 500);
    if (!validUrl(url)) return null;
    return { locale: locale, id: text(row.id, 64), title: title, url: url };
  }

  /** The strict form used by set(): one bad row rejects the whole value. */
  function strict(value) {
    if (!value || typeof value !== 'object') return null;
    var source = text(value.source, 32);
    if (!LOCALE.test(source)) return null;
    var rows = Array.isArray(value.versions) ? value.versions : [];
    var seen = Object.create(null), out = [];
    for (var i = 0; i < rows.length && out.length < MAX; i++) {
      var row = rowOf(rows[i]);
      if (!row || seen[row.locale]) return null;
      seen[row.locale] = true;
      out.push(row);
    }
    return { source: source, versions: out };
  }

  AuroraDocs.registerPlugin({
    name: 'translations',
    displayName: 'Language versions',
    strings: strings,
    init: function (ed, opts) {
      var all = (ed.options && ed.options.pluginOptions) || {};
      var cfg = Object.assign({ source: 'en', locales: ['de', 'fr', 'es'] },
        all.translations || {}, opts || {});
      var t = function (key) { return ed.t(key); };
      var suggestions = (Array.isArray(cfg.locales) ? cfg.locales : []).filter(function (code) {
        return LOCALE.test(text(code, 32));
      });
      var lastError = '';
      var state = read();
      // A restored revision writes the key directly; replace the cache without saving again.
      ed.on('data', function (e) { if (e && e.key === KEY) state = read(); });

      /** A tolerant read: a stored row that is now invalid is dropped instead of breaking the UI. */
      function read() {
        var saved = ed.getData(KEY);
        var source = text(cfg.source, 32);
        if (!LOCALE.test(source)) source = 'en';
        var out = { source: source, versions: [] };
        if (!saved || typeof saved !== 'object') return out;
        if (LOCALE.test(text(saved.source, 32))) out.source = text(saved.source, 32);
        var rows = Array.isArray(saved.versions) ? saved.versions : [];
        var seen = Object.create(null);
        for (var i = 0; i < rows.length && out.versions.length < MAX; i++) {
          var row = rowOf(rows[i]);
          if (!row || seen[row.locale]) continue;
          seen[row.locale] = true;
          out.versions.push(row);
        }
        return out;
      }

      /** The stored value is the source of truth: a host may set it after the editor starts. */
      function copy(value) {
        var v = value || read();
        return {
          source: v.source,
          versions: v.versions.map(function (row) { return Object.assign({}, row); })
        };
      }

      function save(next) {
        state = next;
        ed.setData(KEY, copy(state));
        ed.emit('translations:change', copy(state));
      }

      function setSource(value) {
        var source = text(value, 32);
        if (!LOCALE.test(source)) { lastError = 'translationsInvalidLocale'; return false; }
        var next = copy();
        next.source = source;
        save(next);
        return true;
      }

      function link(entry) {
        var row = rowOf(entry);
        if (!row) {
          var raw = entry || {};
          if (!LOCALE.test(text(raw.locale, 32))) lastError = 'translationsInvalidLocale';
          else if (!text(raw.title, 120)) lastError = 'translationsInvalidTitle';
          else lastError = 'translationsInvalidUrl';
          return false;
        }
        var next = copy();
        var at = -1;
        for (var i = 0; i < next.versions.length; i++) {
          if (next.versions[i].locale === row.locale) at = i;
        }
        if (at >= 0) next.versions[at] = row;
        else next.versions.unshift(row);
        if (next.versions.length > MAX) next.versions = next.versions.slice(0, MAX);
        lastError = '';
        save(next);
        return true;
      }

      function unlink(locale) {
        var wanted = text(locale, 32);
        var next = copy();
        var kept = next.versions.filter(function (row) { return row.locale !== wanted; });
        if (kept.length === next.versions.length) return false;
        next.versions = kept;
        save(next);
        return true;
      }

      ed.addCommand({
        name: 'translations',
        group: 'plugin',
        type: 'button',
        label: 'translationsBtn',
        icon: 'dir-ltr',
        run: function (editor) { editor.openModal('translations', { title: 'translationsTitle' }); }
      });

      ed.registerModal('translations', function (api) {
        state = read();

        var make = AuroraContentIndex.make;

        function field(labelText, control) {
          var wrap = make('div', { class: 'aurora-field' });
          var id = 'aurora-tr-' + Math.random().toString(36).slice(2, 9);
          control.id = id;
          var label = make('label', { for: id, text: labelText });
          wrap.appendChild(label);
          wrap.appendChild(control);
          return wrap;
        }

        var used = function () {
          var map = Object.create(null);
          state.versions.forEach(function (row) { map[row.locale] = true; });
          return map;
        };

        var source = make('select', { class: 'aurora-translations-source' });
        function fillSource() {
          source.textContent = '';
          var codes = suggestions.slice();
          if (codes.indexOf(state.source) < 0) codes.push(state.source);
          codes.forEach(function (code) {
            var option = make('option', { value: code, text: code });
            if (code === state.source) option.selected = true;
            source.appendChild(option);
          });
        }
        fillSource();
        source.addEventListener('change', function () {
          if (setSource(source.value)) renderList();
        });

        var list = make('div', { class: 'aurora-translations-list' });
        var empty = make('p', { class: 'aurora-translations-empty', text: t('translationsEmpty') });

        /**
         * Reads the linked page and shows a word diff against the current document. Text nodes
         * only, so a language version can never inject markup into the dialog.
         */
        function compareVersion(row, dialog) {
          var old = dialog.body.querySelector('.aurora-tr-compare-panel');
          if (old) old.parentNode.removeChild(old);
          var panel = make('div', { class: 'aurora-tr-compare-panel', role: 'region',
            'aria-label': t('translationsCompare') });
          var head = make('p', { class: 'aurora-tr-compare-status', role: 'status',
            text: t('translationsComparing') });
          panel.appendChild(head);
          // Under the linked versions, so the reader sees the result near the row they chose.
          if (list.parentNode) list.parentNode.insertBefore(panel, list.nextSibling);
          else dialog.body.appendChild(panel);
          panel.scrollIntoView({ block: 'nearest' });

          function fail() { head.textContent = t('translationsCompareFail'); }

          fetch(row.url, { credentials: 'same-origin', cache: 'no-store' })
            .then(function (response) {
              if (!response.ok) throw new Error('HTTP ' + response.status);
              return response.text();
            })
            .then(function (html) {
              if (typeof AuroraDocs.diffHTML !== 'function') throw new Error('no diff');
              var doc = new DOMParser().parseFromString(html, 'text/html');
              var other = doc.body ? doc.body.innerHTML : '';
              var d = AuroraDocs.diffHTML(ed.getHTML(), other);
              head.textContent = ed.t('translationsCompareCounts', { added: d.added, removed: d.removed });
              var body = make('div', { class: 'aurora-tr-compare-body' });
              if (!d.segments.length) {
                body.textContent = t('translationsCompareSame');
              } else {
                d.segments.slice(0, 400).forEach(function (seg) {
                  var el = document.createElement(seg.type === 'same' ? 'span' : seg.type === 'add' ? 'ins' : 'del');
                  el.textContent = seg.text + ' ';
                  body.appendChild(el);
                });
                if (d.segments.length > 400) {
                  body.appendChild(make('p', { class: 'aurora-tr-compare-capped', text: t('translationsCompareCapped') }));
                }
              }
              var closePanel = make('button', { type: 'button', class: 'aurora-secondary aurora-tr-compare-close',
                text: t('translationsClose') });
              closePanel.addEventListener('click', function () { panel.parentNode.removeChild(panel); });
              panel.appendChild(body);
              panel.appendChild(closePanel);
            })
            .catch(fail);
        }

        function renderList() {
          list.textContent = '';
          empty.hidden = state.versions.length > 0;
          state.versions.forEach(function (row) {
            var line = make('div', { class: 'aurora-translations-row', 'data-locale': row.locale });
            line.appendChild(make('span', { class: 'aurora-translations-code', text: row.locale }));
            line.appendChild(make('span', { class: 'aurora-translations-row-title', text: row.title }));
            if (row.url) line.appendChild(make('span', { class: 'aurora-translations-row-url', text: row.url }));
            var compare = make('button', {
              type: 'button', class: 'aurora-secondary aurora-tr-compare',
              'data-locale': row.locale, text: t('translationsCompare')
            });
            compare.disabled = !row.url || !ed.getText().trim();
            compare.addEventListener('click', function () { compareVersion(row, api); });
            line.appendChild(compare);
            var remove = make('button', {
              type: 'button', class: 'aurora-secondary aurora-translations-remove',
              'data-locale': row.locale, text: t('translationsRemove')
            });
            remove.addEventListener('click', function () {
              if (unlink(row.locale)) {
                renderList();
                fillLocaleOptions();
                ed.notify(t('translationsRemoved'), 'ok', 1500);
              }
            });
            line.appendChild(remove);
            list.appendChild(line);
          });
        }

        var locale = make('select', { class: 'aurora-translations-locale',
          'aria-label': t('translationsLocale') });
        function fillLocaleOptions() {
          locale.textContent = '';
          var map = used();
          var free = suggestions.filter(function (code) { return !map[code]; });
          free.forEach(function (code) {
            locale.appendChild(make('option', { value: code, text: code }));
          });
          if (!free.length) {
            var none = make('option', { value: '', text: t('translationsNoLocales') });
            none.disabled = true;
            locale.appendChild(none);
          }
          add.disabled = !free.length;
        }

        var title = make('input', { type: 'text', class: 'aurora-translations-title',
          autocomplete: 'off' });
        var url = make('input', { type: 'text', class: 'aurora-translations-url',
          autocomplete: 'off', placeholder: '/de/' });
        var error = make('p', { class: 'aurora-translations-error', role: 'alert' });
        error.hidden = true;
        var add = make('button', { type: 'button', class: 'aurora-primary aurora-translations-add',
          text: t('translationsAdd') });

        add.addEventListener('click', function () {
          var ok = link({ locale: locale.value, title: title.value, url: url.value });
          if (!ok) {
            error.textContent = t(lastError || 'translationsInvalidLocale');
            error.hidden = false;
            return;
          }
          error.hidden = true;
          title.value = '';
          url.value = '';
          renderList();
          fillLocaleOptions();
          ed.notify(t('translationsSaved'), 'ok', 1500);
        });

        var hint = make('p', { class: 'aurora-translations-hint', text: t('translationsUrlHint') });

        api.body.appendChild(field(t('translationsSource'), source));
        api.body.appendChild(make('h3', { class: 'aurora-translations-heading', text: t('translationsExisting') }));
        api.body.appendChild(list);
        api.body.appendChild(empty);
        api.body.appendChild(make('h3', { class: 'aurora-translations-heading', text: t('translationsAdd') }));
        api.body.appendChild(field(t('translationsLocale'), locale));
        api.body.appendChild(field(t('translationsTitleField'), title));
        api.body.appendChild(field(t('translationsUrl'), url));
        api.body.appendChild(hint);
        api.body.appendChild(error);
        api.body.appendChild(add);

        var close = make('button', { type: 'button', class: 'aurora-secondary aurora-translations-close',
          text: t('translationsClose') });
        close.addEventListener('click', api.close);
        api.foot.appendChild(close);

        renderList();
        fillLocaleOptions();
        setTimeout(function () { source.focus(); }, 0);
      });

      return {
        get: function () { return copy(read()); },
        set: function (value) {
          var next = strict(value);
          if (!next) return false;
          save(next);
          return true;
        },
        link: link,
        unlink: unlink,
        locales: function () {
          return read().versions.map(function (row) { return row.locale; });
        }
      };
    },
    destroy: function () { /* the command and modal go with the editor */ }
  });
})(window.AuroraDocs);
