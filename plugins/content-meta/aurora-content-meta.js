/* Plugin: CMS metadata and taxonomy.
 *
 * A dialog edits the fields a CMS needs beside the body: slug, excerpt, canonical URL, social
 * image and tags/categories. Nothing is written into the document; the values live in the editor's
 * data store under 'cms.meta', so a host saves them with the HTML. `getData('cms.meta')` is the
 * same object `asJSON()` returns.
 *
 * Options (pluginOptions.contentMeta):
 *   suggestions: []   tag suggestions shown in a datalist; no network request is made
 *   prefix: ''        reserved for a host that prefixes slugs; this plugin does not apply it
 *   terms: []         initial shared terms, used only when cms.taxonomy is empty
 *   termsUrl: ''      same-origin JSON {terms:[...]} read once when cms.taxonomy is empty
 *
 * Tags are capped at 50 and shared terms at 500, the limits the example host checks.
 *
 * Public API (editor.getPlugin('content-meta')):
 *   get()             a copy of the stored metadata
 *   set(values)       validates and stores values; returns false when a value is invalid
 *   asJSON()          { slug, excerpt, canonical, socialImage, tags: [] }
 *   terms()           a copy of the shared term list
 *   setTerms(values)  validates and stores the whole term list; false when it is invalid
 *
 * The dialog validates a slug as lower-case words joined by single hyphens, and both URLs as
 * absolute http(s). An empty value is allowed for every field. It also shows a search and share
 * preview and manages the shared term list stored in cms.taxonomy.
 *
 * Events: `contentmeta:change` with the new metadata, `taxonomy:change` with {terms}.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      contentMetaBtn: 'Page metadata',
      contentMetaTitle: 'Page metadata',
      contentMetaSlug: 'Slug',
      contentMetaSlugHint: 'Lower-case words separated by hyphens, for example about-the-team.',
      contentMetaExcerpt: 'Excerpt',
      contentMetaCanonical: 'Canonical URL',
      contentMetaSocialImage: 'Social image URL',
      contentMetaTags: 'Tags and categories',
      contentMetaTagsHint: 'Separate entries with commas. Suggestions come from the page.',
      contentMetaTagsLimit: 'Only the first {max} tags are kept.',
      contentMetaInvalidSlug: 'Use lower-case letters and digits, with single hyphens between words.',
      contentMetaInvalidUrl: 'Enter a full http:// or https:// URL, or leave the field empty.',
      contentMetaSaved: 'Page metadata saved.',
      contentMetaSave: 'Save',
      contentMetaCancel: 'Cancel',
      contentMetaPreview: 'Search and share preview',
      contentMetaPreviewHint: 'This is how the title, address and excerpt can appear.',
      contentMetaTerms: 'Shared terms',
      contentMetaTermsHint: 'These terms are offered on every page that uses this list.',
      contentMetaTermsLimit: 'Only the first {max} terms are kept.',
      contentMetaTermAdd: 'Add term',
      contentMetaTermRemove: 'Remove',
      contentMetaTermPlaceholder: 'New term'
    },
    de: {
      contentMetaBtn: 'Seiten-Metadaten',
      contentMetaTitle: 'Seiten-Metadaten',
      contentMetaSlug: 'Slug',
      contentMetaSlugHint: 'Kleinbuchstaben und Ziffern, durch einzelne Bindestriche getrennt, zum Beispiel about-the-team.',
      contentMetaExcerpt: 'Teaser',
      contentMetaCanonical: 'Kanonische URL',
      contentMetaSocialImage: 'URL des Social-Media-Bildes',
      contentMetaTags: 'Schlagwörter und Kategorien',
      contentMetaTagsHint: 'Einträge durch Kommas trennen. Die Vorschläge stammen aus der Seite.',
      contentMetaTagsLimit: 'Nur die ersten {max} Schlagwörter werden übernommen.',
      contentMetaInvalidSlug: 'Verwenden Sie Kleinbuchstaben und Ziffern, durch einzelne Bindestriche getrennt.',
      contentMetaInvalidUrl: 'Geben Sie eine vollständige http://- oder https://-URL ein, oder lassen Sie das Feld leer.',
      contentMetaSaved: 'Seiten-Metadaten gespeichert.',
      contentMetaSave: 'Speichern',
      contentMetaCancel: 'Abbrechen',
      contentMetaPreview: 'Such- und Teilen-Vorschau',
      contentMetaPreviewHint: 'So können Titel, Adresse und Teaser erscheinen.',
      contentMetaTerms: 'Gemeinsame Begriffe',
      contentMetaTermsHint: 'Diese Begriffe werden auf jeder Seite mit dieser Liste angeboten.',
      contentMetaTermsLimit: 'Nur die ersten {max} Begriffe werden übernommen.',
      contentMetaTermAdd: 'Begriff hinzufügen',
      contentMetaTermRemove: 'Entfernen',
      contentMetaTermPlaceholder: 'Neuer Begriff'
    }
  };

  var SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  var KEY = 'cms.meta';
  var TERM_KEY = 'cms.taxonomy';
  var TAG_MAX = 50;
  var TERM_MAX = 500;

  function isHttpUrl(value) {
    if (!value) return true;
    try {
      var url = new URL(value);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch (e) {
      return false;
    }
  }

  /** A plain string field, trimmed and length-limited so a paste cannot balloon the saved data. */
  function text(value, max) {
    return String(value == null ? '' : value).trim().slice(0, max);
  }

  /** Tags may arrive as an array or as the comma-separated text the dialog edits. */
  function tagsOf(value) {
    var list = Array.isArray(value) ? value : String(value == null ? '' : value).split(',');
    var seen = Object.create(null), out = [];
    for (var i = 0; i < list.length && out.length < TAG_MAX; i++) {
      var tag = text(list[i], 64);
      var key = tag.toLowerCase();
      if (!tag || seen[key]) continue;
      seen[key] = true;
      out.push(tag);
    }
    return out;
  }

  /** How many distinct tags a typed value names, before the cap drops any. */
  function tagCount(value) {
    var list = String(value == null ? '' : value).split(',');
    var seen = Object.create(null), count = 0;
    for (var i = 0; i < list.length; i++) {
      var tag = text(list[i], 64);
      var key = tag.toLowerCase();
      if (!tag || seen[key]) continue;
      seen[key] = true;
      count++;
    }
    return count;
  }

  /** A valid term list, trimmed and de-duplicated, or null when the value is not a list. */
  function termsOf(value) {
    var list = Array.isArray(value) ? value : (value && typeof value === 'object' && Array.isArray(value.terms) ? value.terms : null);
    if (!list) return null;
    var seen = Object.create(null), out = [];
    for (var i = 0; i < list.length && out.length < TERM_MAX; i++) {
      if (typeof list[i] !== 'string') return null;
      var term = text(list[i], 64);
      var key = term.toLowerCase();
      if (!term || seen[key]) continue;
      seen[key] = true;
      out.push(term);
    }
    return out;
  }

  function normalise(values) {
    var v = values || {};
    return {
      slug: text(v.slug, 200).toLowerCase(),
      excerpt: text(v.excerpt, 500),
      canonical: text(v.canonical, 500),
      socialImage: text(v.socialImage, 500),
      tags: tagsOf(v.tags)
    };
  }

  function valid(values) {
    return (!values.slug || SLUG.test(values.slug))
      && isHttpUrl(values.canonical) && isHttpUrl(values.socialImage);
  }

  function copy(values) {
    return {
      slug: values.slug,
      excerpt: values.excerpt,
      canonical: values.canonical,
      socialImage: values.socialImage,
      tags: values.tags.slice()
    };
  }

  AuroraDocs.registerPlugin({
    name: 'content-meta',
    displayName: 'Page metadata',
    strings: strings,
    init: function (ed, opts) {
      // The core passes pluginOptions['content-meta']; the documented camelCase key is accepted
      // too, so a host can keep option names in the style of the plugin's public name.
      var all = (ed.options && ed.options.pluginOptions) || {};
      var cfg = Object.assign({ prefix: '', suggestions: [], terms: [], termsUrl: '' },
        all['content-meta'] || {}, all.contentMeta || {}, opts || {});
      var t = function (key, vars) { return ed.t(key, vars); };
      var suggestions = (Array.isArray(cfg.suggestions) ? cfg.suggestions : [])
        .map(function (s) { return text(s, 64); }).filter(Boolean);
      var seq = 0;

      function stored() {
        return normalise(ed.getData(KEY) || {});
      }

      function save(values) {
        var clean = normalise(values);
        ed.setData(KEY, clean);
        ed.emit('contentmeta:change', copy(clean));
        return true;
      }

      function storedTerms() { return termsOf(ed.getData(TERM_KEY)) || []; }

      function setTerms(values) {
        var list = termsOf(values);
        if (!list) return false;
        ed.setData(TERM_KEY, { terms: list });
        ed.emit('taxonomy:change', { terms: list.slice() });
        return true;
      }

      // A host may pass the shared list as an option or point at a JSON file. Both only fill an
      // empty store, so a list the editor already saved always wins.
      var optionTerms = termsOf(cfg.terms);
      if (!storedTerms().length && optionTerms && optionTerms.length) setTerms(optionTerms);
      if (!storedTerms().length && cfg.termsUrl) {
        fetch(String(cfg.termsUrl), { credentials: 'same-origin', cache: 'no-cache' })
          .then(function (response) { return response.ok ? response.json() : null; })
          .then(function (data) {
            if (!storedTerms().length) setTerms(data && data.terms);
          })
          .catch(function () { /* an unavailable term list leaves the stored list alone */ });
      }

      ed.addCommand({
        name: 'contentMeta',
        group: 'plugin',
        type: 'button',
        label: 'contentMetaBtn',
        icon: 'seo',
        run: function () { ed.openModal('content-meta', { title: 'contentMetaTitle' }); }
      });

      ed.registerModal('content-meta', function (api) {
        var n = ++seq;
        var values = stored();

        function field(labelKey, hintKey, control) {
          var wrap = document.createElement('div');
          wrap.className = 'aurora-field';
          var label = document.createElement('label');
          label.textContent = t(labelKey);
          var id = 'aurora-cm-' + n + '-' + labelKey;
          label.htmlFor = id;
          control.id = id;
          wrap.appendChild(label);
          wrap.appendChild(control);
          if (hintKey) {
            var hint = document.createElement('p');
            hint.className = 'aurora-cm-hint';
            hint.id = id + '-hint';
            hint.textContent = t(hintKey);
            control.setAttribute('aria-describedby', hint.id);
            wrap.appendChild(hint);
          }
          var error = document.createElement('p');
          error.className = 'aurora-cm-error';
          error.id = id + '-error';
          error.setAttribute('role', 'alert');
          error.hidden = true;
          control.setAttribute('aria-describedby',
            (control.getAttribute('aria-describedby') ? control.getAttribute('aria-describedby') + ' ' : '') + error.id);
          wrap.appendChild(error);
          control._error = error;
          return wrap;
        }

        var slug = document.createElement('input');
        slug.type = 'text';
        slug.className = 'aurora-cm-slug';
        slug.value = values.slug;
        slug.autocomplete = 'off';
        slug.spellcheck = false;
        var excerpt = document.createElement('textarea');
        excerpt.className = 'aurora-cm-excerpt';
        excerpt.rows = 3;
        excerpt.value = values.excerpt;
        var canonical = document.createElement('input');
        canonical.type = 'url';
        canonical.className = 'aurora-cm-canonical';
        canonical.value = values.canonical;
        canonical.placeholder = 'https://';
        var social = document.createElement('input');
        social.type = 'url';
        social.className = 'aurora-cm-social';
        social.value = values.socialImage;
        social.placeholder = 'https://';
        var tagInput = document.createElement('input');
        tagInput.type = 'text';
        tagInput.className = 'aurora-cm-tags';
        tagInput.value = values.tags.join(', ');
        tagInput.autocomplete = 'off';

        // The datalist offers the host suggestions plus the shared terms. It grows when a term is
        // added in the same dialog, so the tag field always sees the current list.
        var datalist = null;
        function renderTermList() {
          var names = suggestions.slice();
          var seen = Object.create(null);
          names.forEach(function (name) { seen[name.toLowerCase()] = true; });
          storedTerms().forEach(function (term) {
            if (seen[term.toLowerCase()]) return;
            seen[term.toLowerCase()] = true;
            names.push(term);
          });
          if (!datalist) {
            if (!names.length) return;
            var listId = 'aurora-cm-tags-' + n;
            datalist = document.createElement('datalist');
            datalist.id = listId;
            tagInput.setAttribute('list', listId);
            api.body.appendChild(datalist);
          }
          datalist.textContent = '';
          names.forEach(function (name) {
            var option = document.createElement('option');
            option.value = name;
            datalist.appendChild(option);
          });
        }

        api.body.appendChild(field('contentMetaSlug', 'contentMetaSlugHint', slug));
        api.body.appendChild(field('contentMetaExcerpt', null, excerpt));
        api.body.appendChild(field('contentMetaCanonical', null, canonical));
        api.body.appendChild(field('contentMetaSocialImage', null, social));
        api.body.appendChild(field('contentMetaTags', 'contentMetaTagsHint', tagInput));
        renderTermList();

        // A small preview of the search result or share card, so bad metadata is visible before save.
        var preview = document.createElement('section');
        preview.className = 'aurora-cm-preview';
        var previewLabel = document.createElement('h3');
        previewLabel.textContent = t('contentMetaPreview');
        var previewTitle = document.createElement('div');
        previewTitle.className = 'aurora-cm-preview-title';
        var previewUrl = document.createElement('div');
        previewUrl.className = 'aurora-cm-preview-url';
        var previewExcerpt = document.createElement('div');
        previewExcerpt.className = 'aurora-cm-preview-excerpt';
        var previewHint = document.createElement('p');
        previewHint.className = 'aurora-cm-hint';
        previewHint.textContent = t('contentMetaPreviewHint');
        preview.appendChild(previewLabel);
        preview.appendChild(previewTitle);
        preview.appendChild(previewUrl);
        preview.appendChild(previewExcerpt);
        preview.appendChild(previewHint);

        function previewTitleText() {
          var own = String((ed.options && ed.options.title) || '').trim();
          var heading = ed.editable.querySelector('h1');
          var headingText = heading ? heading.textContent.trim() : '';
          return own || headingText || String(slug.value).trim() || 'Untitled';
        }

        function paintPreview() {
          previewTitle.textContent = previewTitleText();
          previewUrl.textContent = canonical.value.trim() && isHttpUrl(canonical.value.trim())
            ? canonical.value.trim()
            : 'https://example.com/' + text(slug.value, 200);
          var summary = excerpt.value.trim() || ed.getText().replace(/\s+/g, ' ').trim();
          previewExcerpt.textContent = summary.slice(0, 160);
        }

        slug.addEventListener('input', paintPreview);
        excerpt.addEventListener('input', paintPreview);
        canonical.addEventListener('input', paintPreview);
        paintPreview();

        // The shared term list is saved at once, so it is available on other pages without a save.
        var termsBox = document.createElement('section');
        termsBox.className = 'aurora-cm-terms';
        var termsTitle = document.createElement('h3');
        termsTitle.textContent = t('contentMetaTerms');
        var termsHint = document.createElement('p');
        termsHint.className = 'aurora-cm-hint';
        termsHint.textContent = t('contentMetaTermsHint');
        var termsList = document.createElement('ul');
        termsList.className = 'aurora-cm-terms-list';
        var termInput = document.createElement('input');
        termInput.type = 'text';
        termInput.className = 'aurora-cm-term-input';
        termInput.placeholder = t('contentMetaTermPlaceholder');
        termInput.setAttribute('aria-label', t('contentMetaTermPlaceholder'));
        var addTerm = document.createElement('button');
        addTerm.type = 'button';
        addTerm.className = 'aurora-cm-term-add aurora-secondary';
        addTerm.textContent = t('contentMetaTermAdd');
        var termError = document.createElement('p');
        termError.className = 'aurora-cm-error';
        termError.setAttribute('role', 'alert');
        termError.hidden = true;

        function paintTerms() {
          termsList.textContent = '';
          storedTerms().forEach(function (term) {
            var item = document.createElement('li');
            var name = document.createElement('span');
            name.textContent = term;
            var remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'aurora-cm-term-remove aurora-secondary';
            remove.textContent = t('contentMetaTermRemove');
            remove.setAttribute('aria-label', t('contentMetaTermRemove') + ': ' + term);
            remove.addEventListener('click', function () {
              setTerms(storedTerms().filter(function (value) { return value !== term; }));
              paintTerms();
            });
            item.appendChild(name);
            item.appendChild(remove);
            termsList.appendChild(item);
          });
          renderTermList();
        }

        function addTermNow() {
          var value = text(termInput.value, 64);
          if (!value) return;
          var existing = storedTerms();
          var known = existing.some(function (term) { return term.toLowerCase() === value.toLowerCase(); });
          // A full list keeps what it has and says so, instead of dropping the new term unseen.
          if (!known && existing.length >= TERM_MAX) {
            termError.textContent = t('contentMetaTermsLimit', { max: TERM_MAX });
            termError.hidden = false;
            return;
          }
          termError.hidden = true;
          if (setTerms(existing.concat([value]))) {
            termInput.value = '';
            paintTerms();
          }
        }

        addTerm.addEventListener('click', addTermNow);
        termInput.addEventListener('keydown', function (event) {
          if (event.key === 'Enter') { event.preventDefault(); addTermNow(); }
        });
        termInput.addEventListener('input', function () { termError.hidden = true; });
        // The input takes the row, the button keeps its own width.
        var termRow = document.createElement('div');
        termRow.className = 'aurora-cm-term-row';
        termRow.appendChild(termInput);
        termRow.appendChild(addTerm);

        termsBox.appendChild(termsTitle);
        termsBox.appendChild(termsHint);
        termsBox.appendChild(termsList);
        termsBox.appendChild(termRow);
        termsBox.appendChild(termError);
        paintTerms();

        api.body.appendChild(preview);
        api.body.appendChild(termsBox);

        var status = document.createElement('p');
        status.className = 'aurora-tpl-status';
        status.setAttribute('role', 'status');
        api.body.appendChild(status);

        function showError(control, message) {
          control._error.textContent = message;
          control._error.hidden = false;
          control.setAttribute('aria-invalid', 'true');
        }

        function clearErrors() {
          [slug, canonical, social, tagInput].forEach(function (control) {
            control._error.textContent = '';
            control._error.hidden = true;
            control.removeAttribute('aria-invalid');
          });
          status.textContent = '';
        }

        function read() {
          return normalise({
            slug: slug.value,
            excerpt: excerpt.value,
            canonical: canonical.value,
            socialImage: social.value,
            tags: tagInput.value
          });
        }

        function commit() {
          clearErrors();
          var next = read();
          var bad = false;
          if (next.slug && !SLUG.test(next.slug)) {
            showError(slug, t('contentMetaInvalidSlug'));
            bad = true;
          }
          if (!isHttpUrl(next.canonical)) {
            showError(canonical, t('contentMetaInvalidUrl'));
            bad = true;
          }
          if (!isHttpUrl(next.socialImage)) {
            showError(social, t('contentMetaInvalidUrl'));
            bad = true;
          }
          // tagsOf() keeps the first 50 tags; say so when the typed list names more.
          if (tagCount(tagInput.value) > TAG_MAX) {
            showError(tagInput, t('contentMetaTagsLimit', { max: TAG_MAX }));
            bad = true;
          }
          if (bad) {
            var first = api.body.querySelector('[aria-invalid="true"]');
            if (first) first.focus();
            return false;
          }
          save(next);
          api.close();
          ed.notify(t('contentMetaSaved'), 'ok');
          return true;
        }

        var cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'aurora-secondary';
        cancel.textContent = t('contentMetaCancel');
        cancel.addEventListener('click', api.close);
        var saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'aurora-primary';
        saveBtn.textContent = t('contentMetaSave');
        saveBtn.addEventListener('click', commit);
        api.foot.appendChild(cancel);
        api.foot.appendChild(saveBtn);
        slug.addEventListener('input', clearErrors);
        canonical.addEventListener('input', clearErrors);
        social.addEventListener('input', clearErrors);
        tagInput.addEventListener('input', clearErrors);
        setTimeout(function () { slug.focus(); }, 0);
      });

      return {
        get: function () { return copy(stored()); },
        set: function (values) {
          var next = normalise(values);
          if (!valid(next)) return false;
          return save(next);
        },
        asJSON: function () { return copy(stored()); },
        terms: function () { return storedTerms(); },
        setTerms: setTerms
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);
