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
 *
 * Public API (editor.getPlugin('content-meta')):
 *   get()             a copy of the stored metadata
 *   set(values)       validates and stores values; returns false when a value is invalid
 *   asJSON()          { slug, excerpt, canonical, socialImage, tags: [] }
 *
 * The dialog validates a slug as lower-case words joined by single hyphens, and both URLs as
 * absolute http(s). An empty value is allowed for every field.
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
      contentMetaInvalidSlug: 'Use lower-case letters and digits, with single hyphens between words.',
      contentMetaInvalidUrl: 'Enter a full http:// or https:// URL, or leave the field empty.',
      contentMetaSaved: 'Page metadata saved.',
      contentMetaSave: 'Save',
      contentMetaCancel: 'Cancel'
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
      contentMetaInvalidSlug: 'Verwenden Sie Kleinbuchstaben und Ziffern, durch einzelne Bindestriche getrennt.',
      contentMetaInvalidUrl: 'Geben Sie eine vollständige http://- oder https://-URL ein, oder lassen Sie das Feld leer.',
      contentMetaSaved: 'Seiten-Metadaten gespeichert.',
      contentMetaSave: 'Speichern',
      contentMetaCancel: 'Abbrechen'
    }
  };

  var SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  var KEY = 'cms.meta';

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
    list.forEach(function (entry) {
      var tag = text(entry, 64);
      var key = tag.toLowerCase();
      if (!tag || seen[key]) return;
      seen[key] = true;
      out.push(tag);
    });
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
      var cfg = Object.assign({ prefix: '', suggestions: [] }, all['content-meta'] || {}, all.contentMeta || {}, opts || {});
      var t = function (key) { return ed.t(key); };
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
        if (suggestions.length) {
          var listId = 'aurora-cm-tags-' + n;
          var list = document.createElement('datalist');
          list.id = listId;
          suggestions.forEach(function (s) {
            var option = document.createElement('option');
            option.value = s;
            list.appendChild(option);
          });
          tagInput.setAttribute('list', listId);
          api.body.appendChild(list);
        }

        api.body.appendChild(field('contentMetaSlug', 'contentMetaSlugHint', slug));
        api.body.appendChild(field('contentMetaExcerpt', null, excerpt));
        api.body.appendChild(field('contentMetaCanonical', null, canonical));
        api.body.appendChild(field('contentMetaSocialImage', null, social));
        api.body.appendChild(field('contentMetaTags', 'contentMetaTagsHint', tagInput));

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
          [slug, canonical, social].forEach(function (control) {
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
        setTimeout(function () { slug.focus(); }, 0);
      });

      return {
        get: function () { return copy(stored()); },
        set: function (values) {
          var next = normalise(values);
          if (!valid(next)) return false;
          return save(next);
        },
        asJSON: function () { return copy(stored()); }
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);
