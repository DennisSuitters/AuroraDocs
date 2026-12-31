/* Plugin: media library. A CMS media picker: browse a media index, search it, and insert a
 * picture as a figure with its alt text and optional caption.
 *
 * The index is a JSON array (or { items: [...] }) beside the media files:
 *   [ { "id": "teal-box", "name": "Teal shapes", "src": "shape-1.svg",
 *       "alt": "Teal and slate abstract shapes", "caption": "An abstract placeholder",
 *       "width": 320, "height": 200 } ]
 *
 * `src` is relative to the index's folder. An entry with an unsafe path, a missing id, name or
 * alt, or a duplicate id is dropped rather than inserted.
 *
 * Options (pluginOptions.mediaLibrary):
 *   index: 'plugins/media-library/content/index.json'
 *
 * Public API (editor.getPlugin('media-library')):
 *   items()      Promise of the normalised entries
 *   insert(id, options?)  Promise<boolean>; inserts the entry at the caret; options: { alt, caption }
 *   refresh()    forgets the loaded index and reads it again
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      mediaLibraryBtn: 'Media library',
      mediaLibraryTitle: 'Insert media',
      mediaLibrarySearch: 'Search media',
      mediaLibrarySearchPlaceholder: 'Search by name or description',
      mediaLibraryLoading: 'Loading media…',
      mediaLibraryEmpty: 'No media is available.',
      mediaLibraryNoResults: 'No media matches your search.',
      mediaLibraryLoadError: 'Could not load the media library.',
      mediaLibraryImageError: 'This picture could not be loaded.',
      mediaLibraryAlt: 'Alternative text',
      mediaLibraryCaption: 'Caption (optional)',
      mediaLibraryNeedAlt: 'Enter alternative text for the picture.',
      mediaLibraryInsert: 'Insert',
      mediaLibraryCancel: 'Cancel'
    },
    de: {
      mediaLibraryBtn: 'Mediathek',
      mediaLibraryTitle: 'Medium einfügen',
      mediaLibrarySearch: 'Medien durchsuchen',
      mediaLibrarySearchPlaceholder: 'Nach Name oder Beschreibung suchen',
      mediaLibraryLoading: 'Medien werden geladen…',
      mediaLibraryEmpty: 'Es sind keine Medien verfügbar.',
      mediaLibraryNoResults: 'Keine Medien passen zur Suche.',
      mediaLibraryLoadError: 'Die Mediathek konnte nicht geladen werden.',
      mediaLibraryImageError: 'Dieses Bild konnte nicht geladen werden.',
      mediaLibraryAlt: 'Alternativtext',
      mediaLibraryCaption: 'Bildunterschrift (optional)',
      mediaLibraryNeedAlt: 'Bitte Alternativtext für das Bild eingeben.',
      mediaLibraryInsert: 'Einfügen',
      mediaLibraryCancel: 'Abbrechen'
    }
  };

  var DEFAULT_INDEX = 'plugins/media-library/content/index.json';

  /** The core's element builder, with the third text argument the picker passes. */
  function make(tag, attrs, text) {
    var el = AuroraDocs.make(tag, attrs);
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function safeId(id) {
    return typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(id);
  }

  /** A relative path under the index folder: no scheme, protocol-relative path, parent or root. */
  function safeSrc(src) {
    if (typeof src !== 'string') return false;
    var value = src.trim();
    if (!value || /^[a-z][a-z0-9+.-]*:/i.test(value) || /^\/\//.test(value) || /^\//.test(value)) return false;
    if (/(^|[\\/])\.\.([\\/]|$)/.test(value)) return false;
    return /^[^\s"'<>]+$/.test(value);
  }

  function folderOf(url) {
    var clean = String(url || '').split('#')[0].split('?')[0];
    var at = clean.lastIndexOf('/');
    return at < 0 ? '' : clean.slice(0, at + 1);
  }

  function positiveInt(value) {
    var n = Number(value);
    return isFinite(n) && n > 0 ? Math.round(n) : null;
  }

  AuroraDocs.registerPlugin({
    name: 'media-library',
    displayName: 'Media library',
    version: '1.0.0',
    strings: strings,
    init: function (ed, opts) {
      var configured = (ed.options.pluginOptions && ed.options.pluginOptions.mediaLibrary) || {};
      var cfg = Object.assign({ index: DEFAULT_INDEX }, configured, opts || {});
      var t = function (key) { return ed.t(key); };
      var list = null;
      var loading = null;

      /** Reads the index once; a failed read resolves to null and is retried on the next open. */
      function load() {
        if (list) return Promise.resolve(list);
        if (loading) return loading;
        loading = AuroraDocs.fetchJson(cfg.index, {
          credentials: 'same-origin', cache: 'no-cache',
          types: AuroraDocs.JSON_TYPES, maxBytes: 4 * 1024 * 1024
        })
          .then(function (data) {
            list = normalise(data, folderOf(cfg.index));
            return list;
          })
          .catch(function () {
            loading = null;
            return null;
          });
        return loading;
      }

      /** Keeps only entries a CMS can safely store, with `src` resolved beside the index. */
      function normalise(data, base) {
        var rows = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : []);
        var seen = Object.create(null);
        return rows.filter(function (row, index) {
          if (!row || typeof row !== 'object') return false;
          if (!safeId(row.id) || seen[String(row.id).toLowerCase()]) return false;
          if (typeof row.name !== 'string' || !row.name.trim()) return false;
          if (typeof row.alt !== 'string') return false;
          if (!safeSrc(row.src)) return false;
          seen[String(row.id).toLowerCase()] = true;
          return true;
        }).map(function (row) {
          var item = {
            id: String(row.id),
            name: String(row.name).trim().slice(0, 120),
            src: base + String(row.src).trim(),
            alt: String(row.alt).trim()
          };
          if (typeof row.caption === 'string' && row.caption.trim()) item.caption = row.caption.trim().slice(0, 240);
          var width = positiveInt(row.width);
          var height = positiveInt(row.height);
          if (width) item.width = width;
          if (height) item.height = height;
          return item;
        });
      }

      /** The figure the editor stores: alt text always, a caption only when the entry has one. */
      function markup(item) {
        var figure = document.createElement('figure');
        figure.className = 'ad-media';
        var img = document.createElement('img');
        img.setAttribute('src', item.src);
        img.setAttribute('alt', item.alt);
        if (item.width) img.setAttribute('width', String(item.width));
        if (item.height) img.setAttribute('height', String(item.height));
        figure.appendChild(img);
        if (item.caption) {
          var caption = document.createElement('figcaption');
          caption.textContent = item.caption;
          figure.appendChild(caption);
        }
        return figure.outerHTML;
      }

      function itemById(items, id) {
        var wanted = String(id || '').toLowerCase();
        return items.filter(function (item) { return item.id.toLowerCase() === wanted; })[0] || null;
      }

      function insert(id, options) {
        return load().then(function (items) {
          var item = items ? itemById(items, id) : null;
          if (!item) return false;
          if (options && typeof options === 'object') {
            item = Object.assign({}, item);
            if (typeof options.alt === 'string') item.alt = options.alt.trim().slice(0, 500);
            if (typeof options.caption === 'string') {
              var caption = options.caption.trim().slice(0, 240);
              if (caption) item.caption = caption; else delete item.caption;
            }
          }
          if (typeof ed._restoreRange === 'function') ed._restoreRange();
          ed.insertHTML(markup(item));
          ed.emit('media-library:insert', { id: item.id, src: item.src, alt: item.alt, caption: item.caption || '' });
          return true;
        });
      }

      function refresh() {
        list = null;
        loading = null;
        return load();
      }

      ed.addCommand({
        name: 'mediaLibrary',
        group: 'plugin',
        type: 'button',
        label: 'mediaLibraryBtn',
        icon: 'image',
        run: function (editor) {
          editor.openModal('media-library', { title: 'mediaLibraryTitle' });
        }
      });

      ed.registerModal('media-library', function (api) {
        var selected = null;
        var search = make('input', {
          type: 'search', class: 'aurora-media-search',
          placeholder: t('mediaLibrarySearchPlaceholder'),
          'aria-label': t('mediaLibrarySearch')
        });
        var msg = make('p', { class: 'aurora-media-msg', role: 'status' });
        var grid = make('div', { class: 'aurora-media-grid', role: 'list' });
        grid.style.display = 'grid';
        grid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(140px, 1fr))';
        grid.style.gap = '.5rem';
        grid.style.margin = '.75rem 0';
        var kit = AuroraDocs.dialog;
        var altInput = kit.input('text', '', { 'aria-label': t('mediaLibraryAlt') });
        var captionInput = kit.input('text', '', { 'aria-label': t('mediaLibraryCaption') });
        altInput.disabled = true;
        captionInput.disabled = true;
        var cancel = kit.button('secondary', t('mediaLibraryCancel'));
        var primary = kit.button('primary', t('mediaLibraryInsert'));
        primary.disabled = true;
        api.body.appendChild(search);
        api.body.appendChild(msg);
        api.body.appendChild(grid);
        api.body.appendChild(kit.field(t('mediaLibraryAlt'), altInput));
        api.body.appendChild(kit.field(t('mediaLibraryCaption'), captionInput));
        api.foot.appendChild(cancel);
        api.foot.appendChild(primary);
        cancel.addEventListener('click', api.close);

        function state(key) {
          msg.textContent = key ? t(key) : '';
        }

        function select(item) {
          if (selected === item) return;
          selected = item;
          Array.prototype.forEach.call(grid.children, function (button) {
            button.setAttribute('aria-pressed', button.getAttribute('data-id') === item.id ? 'true' : 'false');
          });
          altInput.disabled = false;
          captionInput.disabled = false;
          altInput.value = item.alt || '';
          captionInput.value = item.caption || '';
          primary.disabled = false;
        }

        function filter() {
          var query = search.value.trim().toLowerCase();
          var shown = 0;
          Array.prototype.forEach.call(grid.children, function (button) {
            var item = button._mediaItem;
            var match = !query || item.name.toLowerCase().indexOf(query) >= 0
              || item.alt.toLowerCase().indexOf(query) >= 0;
            button.hidden = !match;
            if (match) shown++;
          });
          if (grid.children.length && !shown) state('mediaLibraryNoResults');
          else if (grid.children.length) state('');
        }

        function render(items) {
          grid.textContent = '';
          if (!items.length) {
            state('mediaLibraryEmpty');
            return;
          }
          state('');
          items.forEach(function (item) {
            var button = make('button', {
              type: 'button', class: 'aurora-media-item', role: 'listitem',
              'data-id': item.id, 'aria-pressed': 'false', 'aria-label': item.name
            });
            var img = make('img', { src: item.src, alt: '', loading: 'lazy' });
            img.style.display = 'block';
            img.style.maxWidth = '100%';
            img.style.height = 'auto';
            img.addEventListener('error', function () {
              // A broken preview is still insertable, but say so instead of showing an empty box.
              button.title = t('mediaLibraryImageError');
            });
            var name = make('span', { class: 'aurora-media-name', text: item.name });
            button._mediaItem = item;
            button.appendChild(img);
            button.appendChild(name);
            button.addEventListener('click', function () { select(item); });
            grid.appendChild(button);
          });
          var first = grid.querySelector('button');
          if (first) first.focus();
        }

        function loadInto() {
          search.disabled = true;
          primary.disabled = true;
          state('mediaLibraryLoading');
          load().then(function (items) {
            search.disabled = false;
            if (!items) {
              state('mediaLibraryLoadError');
              return;
            }
            render(items);
          });
        }

        search.addEventListener('input', filter);
        grid.addEventListener('keydown', function (event) {
          var buttons = Array.prototype.filter.call(grid.children, function (button) { return !button.hidden; });
          var at = buttons.indexOf(document.activeElement);
          var next = null;
          if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = buttons[Math.min(at + 1, buttons.length - 1)];
          if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = buttons[Math.max(at - 1, 0)];
          if (next) {
            event.preventDefault();
            next.focus();
          }
        });

        primary.addEventListener('click', function () {
          if (!selected) return;
          var alt = altInput.value.trim();
          if (!alt) {
            ed.notify(t('mediaLibraryNeedAlt'), 'error');
            kit.focus(altInput);
            return;
          }
          insert(selected.id, { alt: alt, caption: captionInput.value }).then(function (ok) { if (ok) api.close(); });
        });

        loadInto();
      });

      return {
        items: function () { return load().then(function (items) { return items ? items.slice() : []; }); },
        insert: insert,
        refresh: refresh
      };
    }
  });
})(window.AuroraDocs);
