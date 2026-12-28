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
 *   layout: 'grid' grid, 'cols-2', 'cols-3', 'cols-4' or 'masonry'
 *
 * Public API (editor.getPlugin('gallery')):
 *   items()                     Promise of the normalised entries
 *   insert(ids, caption?, opts?) Promise<boolean>; inserts the chosen entries in the order given.
 *                               An entry may be an id or { id, alt, caption }; opts: { layout }
 *   refresh()                   forgets the cached index and reads it again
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
      galleryItem: 'Choose {name}',
      galleryLayout: 'Gallery layout',
      galleryLayoutGrid: 'Responsive grid',
      galleryLayoutCols2: 'Two columns',
      galleryLayoutCols3: 'Three columns',
      galleryLayoutCols4: 'Four columns',
      galleryLayoutMasonry: 'Masonry columns',
      galleryAlt: 'Alternative text',
      galleryItemCaption: 'Caption (optional)'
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
      galleryItem: '{name} auswählen',
      galleryLayout: 'Galerie-Layout',
      galleryLayoutGrid: 'Anpassbares Raster',
      galleryLayoutCols2: 'Zwei Spalten',
      galleryLayoutCols3: 'Drei Spalten',
      galleryLayoutCols4: 'Vier Spalten',
      galleryLayoutMasonry: 'Masonry-Spalten',
      galleryAlt: 'Alternativtext',
      galleryItemCaption: 'Bildunterschrift (optional)'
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
      var cfg = Object.assign({ index: DEFAULT_INDEX, items: null, layout: 'grid' }, opts || {});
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

      var LAYOUTS = { 'grid': '', 'cols-2': 'ad-gallery-cols-2', 'cols-3': 'ad-gallery-cols-3',
        'cols-4': 'ad-gallery-cols-4', 'masonry': 'ad-gallery-masonry' };

      function layoutOf(value) {
        var key = String(value == null ? cfg.layout : value).toLowerCase();
        return Object.prototype.hasOwnProperty.call(LAYOUTS, key) ? key : 'grid';
      }

      function markup(items, caption, layout) {
        var figure = document.createElement('figure');
        var layoutClass = LAYOUTS[layoutOf(layout)];
        figure.className = 'ad-gallery' + (layoutClass ? ' ' + layoutClass : '');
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

      function insert(ids, caption, options) {
        return load().then(function (items) {
          if (!items) return false;
          var opts = options && typeof options === 'object' ? options : {};
          var wanted = Array.isArray(ids) ? ids : [ids];
          var chosen = [];
          wanted.forEach(function (entry) {
            var id = entry && typeof entry === 'object' ? entry.id : entry;
            var item = itemById(items, id);
            if (!item) return;
            var copy = Object.assign({}, item);
            if (entry && typeof entry === 'object') {
              if (typeof entry.alt === 'string') copy.alt = entry.alt.trim().slice(0, 500);
              if (typeof entry.caption === 'string') {
                var cap = entry.caption.trim().slice(0, 240);
                if (cap) copy.caption = cap; else delete copy.caption;
              }
            }
            if (!chosen.some(function (item) { return item.id.toLowerCase() === copy.id.toLowerCase(); })) chosen.push(copy);
          });
          if (!chosen.length) return false;
          var layout = layoutOf(opts.layout);
          if (ed._restoreRange) ed._restoreRange();
          ed.insertHTML(markup(chosen, caption, layout));
          ed.notify(t('galleryInserted'), 'ok', 1500);
          ed.emit('gallery:insert', { ids: chosen.map(function (item) { return item.id; }), layout: layout });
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
        var selectedBox = ci.make('div', { class: 'ad-gallery-edit-list' });
        selectedBox.hidden = true;
        var caption = kit.input('text', '', { 'aria-label': t('galleryCaption') });
        var layout = kit.select([
          ['grid', t('galleryLayoutGrid')], ['cols-2', t('galleryLayoutCols2')],
          ['cols-3', t('galleryLayoutCols3')], ['cols-4', t('galleryLayoutCols4')],
          ['masonry', t('galleryLayoutMasonry')]
        ], { 'aria-label': t('galleryLayout') }, layoutOf(cfg.layout));
        api.body.appendChild(kit.field(t('gallerySearch'), search));
        api.body.appendChild(status);
        api.body.appendChild(retry);
        api.body.appendChild(listBox);
        api.body.appendChild(selectedBox);
        api.body.appendChild(kit.field(t('galleryCaption'), caption));
        api.body.appendChild(kit.field(t('galleryLayout'), layout));

        var cancel = kit.button('secondary', t('galleryCancel'));
        var primary = kit.button('primary', t('galleryInsert'));
        primary.disabled = true;
        cancel.addEventListener('click', api.close);
        api.foot.appendChild(cancel);
        api.foot.appendChild(primary);

        var rows = [];
        function sync() {
          var any = false;
          rows.forEach(function (row) {
            var on = row.input.checked && !row.label.hidden;
            row.edit.hidden = !on;
            if (on) any = true;
          });
          selectedBox.hidden = !any;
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
          selectedBox.textContent = '';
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
            var row = { item: item, label: label, input: input, alt: item.alt, caption: item.caption || '' };
            var edit = ci.make('div', { class: 'ad-gallery-edit-row' });
            edit.appendChild(ci.make('strong', { text: item.name }));
            var altInput = kit.input('text', row.alt, { 'aria-label': t('galleryAlt') + ': ' + item.name });
            var capInput = kit.input('text', row.caption, { 'aria-label': t('galleryItemCaption') + ': ' + item.name });
            altInput.addEventListener('input', function () { row.alt = altInput.value; });
            capInput.addEventListener('input', function () { row.caption = capInput.value; });
            edit.appendChild(kit.field(t('galleryAlt'), altInput));
            edit.appendChild(kit.field(t('galleryItemCaption'), capInput));
            edit.hidden = true;
            selectedBox.appendChild(edit);
            row.edit = edit;
            rows.push(row);
          });
          filter();
        }

        primary.addEventListener('click', function () {
          var chosen = rows.filter(function (row) { return row.input.checked; })
            .map(function (row) { return { id: row.item.id, alt: row.alt, caption: row.caption }; });
          if (!chosen.length) return;
          insert(chosen, caption.value, { layout: layout.value }).then(function (ok) { if (ok) api.close(); });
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
