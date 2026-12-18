/* Plugin: image gallery. Browses a media index, lets the writer pick several entries and inserts
 * them as a captioned gallery. Each picture links to its full file in a new tab.
 *
 * The index is the same JSON shape as the media library: a JSON array (or { items: [...] }) of
 * { id, name, src, alt, caption, width, height }. `src` is relative to the index folder.
 *
 * Saved markup:
 *   <figure class="ad-gallery"><div class="ad-gallery-grid">
 *     <figure class="ad-gallery-item"><a href="…"><img src="…" alt="…"></a>
 *       <figcaption>Caption</figcaption></figure>
 *   </div><figcaption>Gallery caption</figcaption></figure>
 *
 * Options (pluginOptions.gallery):
 *   index: 'plugins/media-library/content/index.json'
 *   items: null    inline entries instead of fetching the index
 *
 * Public API (editor.getPlugin('gallery')):
 *   items()                Promise of the normalised entries
 *   insert(ids, caption?)  Promise<boolean>; inserts the chosen entries in the order given
 *   refresh()              forgets the cached index and reads it again
 */
(function (AuroraDocs) {
  'use strict';

  var DEFAULT_INDEX = 'plugins/media-library/content/index.json';

  var strings = {
    en: {
      gallery: 'Gallery',
      galleryTitle: 'Insert gallery',
      gallerySearch: 'Search media',
      gallerySearchPlaceholder: 'Search by name or description',
      galleryLoading: 'Loading media…',
      galleryEmpty: 'No media is available.',
      galleryNoResults: 'No media matches your search.',
      galleryLoadError: 'Could not load the gallery.',
      galleryRetry: 'Try again',
      galleryImageError: 'This picture could not be loaded.',
      galleryCaption: 'Gallery caption',
      galleryInsert: 'Insert gallery',
      galleryCancel: 'Cancel',
      galleryInserted: 'Gallery inserted',
      galleryItem: 'Choose {name}'
    },
    de: {
      gallery: 'Galerie',
      galleryTitle: 'Galerie einfügen',
      gallerySearch: 'Medien durchsuchen',
      gallerySearchPlaceholder: 'Name oder Beschreibung suchen',
      galleryLoading: 'Medien werden geladen…',
      galleryEmpty: 'Es sind keine Medien verfügbar.',
      galleryNoResults: 'Keine Medien passen zur Suche.',
      galleryLoadError: 'Die Galerie konnte nicht geladen werden.',
      galleryRetry: 'Erneut versuchen',
      galleryImageError: 'Dieses Bild konnte nicht geladen werden.',
      galleryCaption: 'Bildunterschrift der Galerie',
      galleryInsert: 'Galerie einfügen',
      galleryCancel: 'Abbrechen',
      galleryInserted: 'Galerie eingefügt',
      galleryItem: '{name} auswählen'
    }
  };

  function positiveInt(value) {
    var n = Number(value);
    return isFinite(n) && n > 0 ? Math.round(n) : null;
  }

  function normalise(ci, data, base) {
    var rows = ci.rows(data, 'items');
    var seen = Object.create(null);
    return rows.filter(function (row) {
      if (!row || typeof row !== 'object') return false;
      var key = typeof row.id === 'string' ? row.id.toLowerCase() : '';
      if (!ci.id(row.id) || !key || seen[key]) return false;
      if (typeof row.name !== 'string' || !row.name.trim()) return false;
      if (typeof row.alt !== 'string') return false;
      if (!ci.assetSrc(row.src)) return false;
      seen[key] = true;
      return true;
    }).map(function (row) {
      var item = {
        id: String(row.id),
        name: ci.text(row.name, 120),
        src: base + ci.text(row.src),
        alt: ci.text(row.alt)
      };
      var caption = ci.text(row.caption, 240);
      if (caption) item.caption = caption;
      var width = positiveInt(row.width);
      var height = positiveInt(row.height);
      if (width) item.width = width;
      if (height) item.height = height;
      return item;
    });
  }

  AuroraDocs.registerPlugin({
    name: 'gallery',
    displayName: 'Image gallery',
    strings: strings,

    init: function (ed, opts) {
      var ci = window.AuroraContentIndex;
      if (!ci || typeof ci.load !== 'function') {
        throw new Error('AuroraDocs plugin "gallery" requires "content-index".');
      }
      var cfg = Object.assign({ index: DEFAULT_INDEX, items: null }, opts || {});
      var t = function (key, vars) { return ed.t(key, vars); };
      var list = null;
      var loading = null;

      function load() {
        if (list) return Promise.resolve(list);
        if (loading) return loading;
        if (Array.isArray(cfg.items)) {
          list = normalise(ci, cfg.items, ci.folderOf(cfg.index));
          return Promise.resolve(list);
        }
        loading = ci.load(cfg.index).then(function (data) {
          if (!data) { loading = null; return null; }
          list = normalise(ci, data, ci.folderOf(cfg.index));
          return list;
        });
        return loading;
      }

      function refresh() {
        list = null;
        loading = null;
        return load();
      }

      function itemById(items, id) {
        var wanted = String(id || '').toLowerCase();
        return items.filter(function (item) { return item.id.toLowerCase() === wanted; })[0] || null;
      }

      function markup(items, caption) {
        var figure = document.createElement('figure');
        figure.className = 'ad-gallery';
        var grid = document.createElement('div');
        grid.className = 'ad-gallery-grid';
        items.forEach(function (item) {
          var cell = document.createElement('figure');
          cell.className = 'ad-gallery-item';
          var link = document.createElement('a');
          link.href = item.src;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          var img = document.createElement('img');
          img.src = item.src;
          img.alt = item.alt;
          img.loading = 'lazy';
          if (item.width) img.width = item.width;
          if (item.height) img.height = item.height;
          link.appendChild(img);
          cell.appendChild(link);
          if (item.caption) {
            var cap = document.createElement('figcaption');
            cap.textContent = item.caption;
            cell.appendChild(cap);
          }
          grid.appendChild(cell);
        });
        figure.appendChild(grid);
        if (caption && String(caption).trim()) {
          var overall = document.createElement('figcaption');
          overall.className = 'ad-gallery-caption';
          overall.textContent = String(caption).trim();
          figure.appendChild(overall);
        }
        return figure.outerHTML;
      }

      function insert(ids, caption) {
        return load().then(function (items) {
          if (!items) return false;
          var wanted = Array.isArray(ids) ? ids : [ids];
          var chosen = [];
          wanted.forEach(function (id) {
            var item = itemById(items, id);
            if (item && chosen.indexOf(item) < 0) chosen.push(item);
          });
          if (!chosen.length) return false;
          if (ed._restoreRange) ed._restoreRange();
          ed.insertHTML(markup(chosen, caption));
          ed.notify(t('galleryInserted'), 'ok', 1500);
          ed.emit('gallery:insert', { ids: chosen.map(function (item) { return item.id; }) });
          return true;
        });
      }

      ed.registerModal('gallery', function (api) {
        var kit = AuroraDocs.dialog;
        var search = ci.make('input', {
          type: 'search', class: 'aurora-media-search',
          placeholder: t('gallerySearchPlaceholder'), 'aria-label': t('gallerySearch')
        });
        search.disabled = true;
        var status = ci.make('p', { class: 'aurora-field-hint', role: 'status', text: t('galleryLoading') });
        var retry = kit.button('secondary', t('galleryRetry'));
        retry.className += ' ad-gallery-retry';
        retry.hidden = true;
        var listBox = ci.make('div', { class: 'ad-gallery-pick-list' });
        var caption = kit.input('text', '', { 'aria-label': t('galleryCaption') });
        api.body.appendChild(kit.field(t('gallerySearch'), search));
        api.body.appendChild(status);
        api.body.appendChild(retry);
        api.body.appendChild(listBox);
        api.body.appendChild(kit.field(t('galleryCaption'), caption));

        var cancel = kit.button('secondary', t('galleryCancel'));
        var primary = kit.button('primary', t('galleryInsert'));
        primary.disabled = true;
        cancel.addEventListener('click', api.close);
        api.foot.appendChild(cancel);
        api.foot.appendChild(primary);

        var rows = [];
        function sync() {
          var any = rows.some(function (row) { return row.input.checked && !row.label.hidden; });
          primary.disabled = !any;
        }
        function filter() {
          var q = search.value.trim().toLowerCase();
          var shown = 0;
          rows.forEach(function (row) {
            var item = row.item;
            var match = !q || item.name.toLowerCase().indexOf(q) >= 0
              || item.alt.toLowerCase().indexOf(q) >= 0
              || (item.caption || '').toLowerCase().indexOf(q) >= 0;
            row.label.hidden = !match;
            if (match) shown++;
          });
          status.textContent = rows.length
            ? (shown ? '' : t('galleryNoResults'))
            : t('galleryEmpty');
          sync();
        }
        search.addEventListener('input', filter);
        listBox.addEventListener('change', sync);

        function render(items) {
          listBox.textContent = '';
          rows = [];
          if (!items.length) { filter(); return; }
          items.forEach(function (item) {
            var label = ci.make('label', { class: 'ad-gallery-pick' });
            var input = ci.make('input', { type: 'checkbox', value: item.id });
            input.setAttribute('aria-label', t('galleryItem', { name: item.name }));
            var img = ci.make('img', { src: item.src, alt: '', loading: 'lazy' });
            img.addEventListener('error', function () { label.title = t('galleryImageError'); });
            var name = ci.make('span', { text: item.name });
            label.appendChild(input);
            label.appendChild(img);
            label.appendChild(name);
            listBox.appendChild(label);
            rows.push({ item: item, label: label, input: input });
          });
          filter();
        }

        primary.addEventListener('click', function () {
          var ids = rows.filter(function (row) { return row.input.checked; })
            .map(function (row) { return row.item.id; });
          if (!ids.length) return;
          insert(ids, caption.value).then(function (ok) { if (ok) api.close(); });
        });

        function loadIntoDialog(promise) {
          search.disabled = true;
          retry.hidden = true;
          status.textContent = t('galleryLoading');
          (promise || load()).then(function (items) {
            if (!items) {
              status.textContent = t('galleryLoadError');
              retry.hidden = false;
              return;
            }
            search.disabled = false;
            render(items);
          });
        }
        retry.addEventListener('click', function () { loadIntoDialog(refresh()); });
        loadIntoDialog();
      });

      ed.addCommand({
        name: 'gallery', group: 'insert', type: 'button', label: 'gallery', icon: 'image',
        run: function () { ed.openModal('gallery', { title: 'galleryTitle' }); }
      });

      return {
        items: function () { return load().then(function (items) { return items ? items.slice() : []; }); },
        insert: insert,
        refresh: refresh
      };
    }
  });
})(window.AuroraDocs);
