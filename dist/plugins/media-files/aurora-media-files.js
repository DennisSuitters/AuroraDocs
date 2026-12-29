/* Plugin: media files. A CMS asset picker for files that are not pictures: PDF documents,
 * video and audio. It reads an index beside the files and inserts a link or a player.
 *
 * The index is a JSON array (or { items: [...] }) beside the files:
 *   [ { "id": "guide", "name": "Product guide", "src": "guide.pdf", "kind": "pdf",
 *       "description": "The printed guide" } ]
 *
 * `src` is relative to the index's folder. An entry with an unsafe path, a missing id or name,
 * an unknown kind, or a duplicate id is dropped rather than inserted.
 *
 * Options (pluginOptions.mediaFiles):
 *   index: 'plugins/media-files/content/index.json'
 *   searchUrl: ''   optional server search for large libraries; {q} is replaced by the query,
 *                   or '?q=' is appended. The reply is { items: [...] } with the same rows.
 *
 * Public API (editor.getPlugin('media-files')):
 *   items()      Promise of the normalised entries
 *   insert(id)   Promise<boolean>; inserts the entry at the caret
 *   refresh()    forgets the loaded index and reads it again
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      mediaFilesBtn: 'Media files',
      mediaFilesTitle: 'Insert a media file',
      mediaFilesSearch: 'Search files',
      mediaFilesSearchPlaceholder: 'Search by name or description',
      mediaFilesLoading: 'Loading files…',
      mediaFilesSearching: 'Searching the files…',
      mediaFilesSearchError: 'Could not search the files.',
      mediaFilesEmpty: 'No files are available.',
      mediaFilesNoResults: 'No file matches your search.',
      mediaFilesLoadError: 'Could not load the media files.',
      mediaFilesInsert: 'Insert',
      mediaFilesCancel: 'Cancel'
    },
    de: {
      mediaFilesBtn: 'Mediendateien',
      mediaFilesTitle: 'Mediendatei einfügen',
      mediaFilesSearch: 'Dateien durchsuchen',
      mediaFilesSearchPlaceholder: 'Nach Name oder Beschreibung suchen',
      mediaFilesLoading: 'Dateien werden geladen…',
      mediaFilesSearching: 'Dateien werden durchsucht…',
      mediaFilesSearchError: 'Die Dateisuche ist fehlgeschlagen.',
      mediaFilesEmpty: 'Es sind keine Dateien verfügbar.',
      mediaFilesNoResults: 'Keine Datei passt zur Suche.',
      mediaFilesLoadError: 'Die Mediendateien konnten nicht geladen werden.',
      mediaFilesInsert: 'Einfügen',
      mediaFilesCancel: 'Abbrechen'
    }
  };

  var DEFAULT_INDEX = 'plugins/media-files/content/index.json';
  var KINDS = ['pdf', 'video', 'audio'];
  var KIND_LABEL = { pdf: 'PDF', video: 'Video', audio: 'Audio' };

  function make(tag, attrs, text) { return AuroraContentIndex.make(tag, attrs, text); }

  AuroraDocs.registerPlugin({
    name: 'media-files',
    displayName: 'Media files',
    version: '1.0.0',
    strings: strings,
    init: function (ed, opts) {
      var all = (ed.options && ed.options.pluginOptions) || {};
      var cfg = Object.assign({ index: DEFAULT_INDEX, searchUrl: '' }, all.mediaFiles || {}, all['media-files'] || {}, opts || {});
      var t = function (key) { return ed.t(key); };
      var index = AuroraContentIndex.source(function () { return AuroraContentIndex.load(cfg.index); },
        function (data) { return normalise(data, AuroraContentIndex.folderOf(cfg.index)); });

      /** Keeps only entries a CMS can safely store, with `src` resolved beside the index. */
      function normalise(data, base) {
        var rows = AuroraContentIndex.rows(data, 'items');
        var seen = Object.create(null);
        return rows.filter(function (row) {
          if (!row || typeof row !== 'object') return false;
          if (!AuroraContentIndex.id(row.id) || seen[String(row.id).toLowerCase()]) return false;
          if (typeof row.name !== 'string' || !row.name.trim()) return false;
          if (KINDS.indexOf(row.kind) < 0) return false;
          if (!AuroraContentIndex.assetSrc(row.src)) return false;
          seen[String(row.id).toLowerCase()] = true;
          return true;
        }).map(function (row) {
          var item = {
            id: String(row.id),
            name: String(row.name).trim().slice(0, 120),
            src: base + String(row.src).trim(),
            kind: row.kind
          };
          if (typeof row.description === 'string' && row.description.trim()) {
            item.description = row.description.trim().slice(0, 200);
          }
          return item;
        });
      }

      /** The markup the editor stores: a link for a document, a player for a media file. */
      function markup(item) {
        var el;
        if (item.kind === 'pdf') {
          el = document.createElement('p');
          el.className = 'ad-file';
          var link = document.createElement('a');
          link.className = 'ad-file-link';
          link.setAttribute('href', item.src);
          link.textContent = item.name;
          el.appendChild(link);
        } else {
          el = document.createElement(item.kind);
          el.setAttribute('controls', '');
          el.setAttribute('preload', 'metadata');
          el.setAttribute('src', item.src);
        }
        return el.outerHTML;
      }

      function itemById(items, id) {
        var wanted = String(id || '').toLowerCase();
        return items.filter(function (item) { return item.id.toLowerCase() === wanted; })[0] || null;
      }

      /** Inserts one entry; a remote search result is checked before it becomes markup. */
      function insertItem(item) {
        if (!item || typeof item !== 'object') return false;
        if (!AuroraContentIndex.id(item.id) || typeof item.name !== 'string' || !item.name.trim()) return false;
        if (KINDS.indexOf(item.kind) < 0) return false;
        if (!AuroraContentIndex.assetSrc(item.src) && !AuroraContentIndex.sitePath(item.src, false)) return false;
        if (typeof ed._restoreRange === 'function') ed._restoreRange();
        ed.insertHTML(markup({ name: AuroraContentIndex.text(item.name, 120), src: item.src, kind: item.kind }));
        ed.emit('media-files:insert', { id: item.id, src: item.src, kind: item.kind });
        return true;
      }

      function insert(id) {
        return index.load().then(function (items) {
          var item = items ? itemById(items, id) : null;
          return item ? insertItem(item) : false;
        });
      }

      function refresh() {
        return index.refresh();
      }

      ed.addCommand({
        name: 'mediaFiles',
        group: 'plugin',
        type: 'button',
        label: 'mediaFilesBtn',
        icon: 'file-manager',
        run: function (editor) { editor.openModal('media-files', { title: 'mediaFilesTitle' }); }
      });

      ed.registerModal('media-files', function (api) {
        AuroraContentIndex.picker(api, {
          t: t,
          searchClass: 'aurora-mf-search',
          msgClass: 'aurora-mf-msg',
          listClass: 'aurora-mf-list',
          searchKey: 'mediaFilesSearch',
          placeholderKey: 'mediaFilesSearchPlaceholder',
          loadingKey: 'mediaFilesLoading',
          searchingKey: 'mediaFilesSearching',
          searchErrorKey: 'mediaFilesSearchError',
          emptyKey: 'mediaFilesEmpty',
          noResultsKey: 'mediaFilesNoResults',
          loadErrorKey: 'mediaFilesLoadError',
          cancelKey: 'mediaFilesCancel',
          primaryKey: 'mediaFilesInsert',
          searchUrl: cfg.searchUrl || '',
          load: index.load,
          textOf: function (item) { return item.name + ' ' + (item.description || ''); },
          row: function (item, select) {
            var button = make('button', {
              type: 'button', class: 'aurora-mf-item',
              'data-id': item.id, 'data-kind': item.kind, 'aria-pressed': 'false',
              'aria-label': item.name
            });
            var head = make('span', { class: 'aurora-mf-head' });
            head.appendChild(make('span', { class: 'aurora-mf-kind', text: KIND_LABEL[item.kind] }));
            head.appendChild(make('span', { class: 'aurora-mf-name', text: item.name }));
            button.appendChild(head);
            if (item.description) {
              button.appendChild(make('span', { class: 'aurora-mf-description', text: item.description }));
            }
            button.addEventListener('click', function () { select(item); });
            return button;
          },
          pick: function (item, dlg) {
            if (insertItem(item)) dlg.close();
          }
        });
      });

      return {
        items: function () { return index.load().then(function (items) { return items ? items.slice() : []; }); },
        insert: insert,
        refresh: refresh
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);
