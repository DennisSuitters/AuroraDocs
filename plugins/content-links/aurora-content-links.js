/* Plugin: internal page picker. A CMS reader picks a page by title and the editor inserts a link
 * to its current path, so authors stop pasting raw URLs.
 *
 * The index is a JSON array (or { pages: [...] }) beside the site:
 *   [ { "id": "pricing", "title": "Pricing", "path": "/pricing/",
 *       "status": "published", "summary": "Plans and prices" } ]
 *
 * `path` is a site path starting `/` or a full http(s) URL. An entry with a missing id, title or
 * path, an unsafe path, or a duplicate id is dropped rather than inserted.
 *
 * Options (pluginOptions.contentLinks):
 *   url: 'plugins/content-links/content/index.json'
 *   searchUrl: ''   optional server search for large sites; {q} is replaced by the query, or
 *                   '?q=' is appended. The reply is { items: [...] } with the same rows.
 *
 * Public API (editor.getPlugin('content-links')):
 *   pages()      Promise of the normalised entries
 *   insert(id)   Promise<boolean>; inserts a link to the entry at the caret
 *   refresh()    forgets the loaded index and reads it again
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      contentLinksBtn: 'Link to page',
      contentLinksTitle: 'Link to a page',
      contentLinksSearch: 'Search pages',
      contentLinksSearchPlaceholder: 'Search by title or description',
      contentLinksLoading: 'Loading pages…',
      contentLinksSearching: 'Searching the pages…',
      contentLinksSearchError: 'Could not search the pages.',
      contentLinksEmpty: 'No pages are available.',
      contentLinksNoResults: 'No page matches your search.',
      contentLinksLoadError: 'Could not load the page list.',
      contentLinksInsert: 'Insert link',
      contentLinksCancel: 'Cancel'
    },
    de: {
      contentLinksBtn: 'Auf Seite verlinken',
      contentLinksTitle: 'Auf eine Seite verlinken',
      contentLinksSearch: 'Seiten durchsuchen',
      contentLinksSearchPlaceholder: 'Nach Titel oder Beschreibung suchen',
      contentLinksLoading: 'Seiten werden geladen…',
      contentLinksSearching: 'Seiten werden durchsucht…',
      contentLinksSearchError: 'Die Seitensuche ist fehlgeschlagen.',
      contentLinksEmpty: 'Es sind keine Seiten verfügbar.',
      contentLinksNoResults: 'Keine Seite passt zur Suche.',
      contentLinksLoadError: 'Die Seitenliste konnte nicht geladen werden.',
      contentLinksInsert: 'Link einfügen',
      contentLinksCancel: 'Abbrechen'
    }
  };

  var DEFAULT_INDEX = 'plugins/content-links/content/index.json';

  function make(tag, attrs, text) { return AuroraContentIndex.make(tag, attrs, text); }
  function text(value, max) { return AuroraContentIndex.text(value, max); }
  function escapeHtml(value) { return AuroraContentIndex.escapeHtml(value); }


  AuroraDocs.registerPlugin({
    name: 'content-links',
    displayName: 'Page links',
    version: '1.0.0',
    strings: strings,
    init: function (ed, opts) {
      var all = (ed.options && ed.options.pluginOptions) || {};
      var cfg = Object.assign({ url: DEFAULT_INDEX, searchUrl: '' }, all.contentLinks || {}, all['content-links'] || {}, opts || {});
      var t = function (key) { return ed.t(key); };
      var index = AuroraContentIndex.source(function () { return AuroraContentIndex.load(cfg.url); }, normalise);

      /** Keeps only entries a CMS can link to, with one entry per id. */
      function normalise(data) {
        var rows = AuroraContentIndex.rows(data, 'pages');
        var seen = Object.create(null);
        return rows.filter(function (row) {
          if (!row || typeof row !== 'object') return false;
          var id = typeof row.id === 'string' ? row.id.trim() : '';
          if (!AuroraContentIndex.id(id) || seen[id.toLowerCase()]) return false;
          if (typeof row.title !== 'string' || !row.title.trim()) return false;
          if (!AuroraContentIndex.sitePath(row.path, false)) return false;
          seen[id.toLowerCase()] = true;
          return true;
        }).map(function (row) {
          var item = {
            id: String(row.id).trim(),
            title: text(row.title, 120),
            path: String(row.path).trim(),
            status: text(row.status, 24) || 'published'
          };
          if (typeof row.summary === 'string' && row.summary.trim()) item.summary = text(row.summary, 200);
          return item;
        });
      }

      /** Inserts one entry; a remote search result is checked as strictly as a loaded one. */
      function insertItem(item) {
        if (!item || typeof item !== 'object') return false;
        if (!AuroraContentIndex.id(item.id) || typeof item.title !== 'string' || !item.title.trim()) return false;
        if (!AuroraContentIndex.sitePath(item.path, false)) return false;
        if (typeof ed._restoreRange === 'function') ed._restoreRange();
        ed.insertHTML('<a href="' + escapeHtml(text(item.path, 500)) + '">' + escapeHtml(text(item.title, 120)) + '</a>');
        ed.emit('content-links:insert', { id: item.id, path: item.path });
        return true;
      }

      function insert(id) {
        return index.load().then(function (items) {
          var wanted = String(id == null ? '' : id).toLowerCase();
          var item = (items || []).filter(function (page) { return page.id.toLowerCase() === wanted; })[0];
          return item ? insertItem(item) : false;
        });
      }

      function refresh() {
        return index.refresh().then(function (items) { return items ? items.slice() : []; });
      }

      ed.addCommand({
        name: 'contentLinks',
        group: 'plugin',
        type: 'button',
        label: 'contentLinksBtn',
        icon: 'link',
        run: function (editor) { editor.openModal('content-links', { title: 'contentLinksTitle' }); }
      });

      ed.registerModal('content-links', function (api) {
        AuroraContentIndex.picker(api, {
          t: t,
          searchClass: 'aurora-cl-search',
          msgClass: 'aurora-cl-msg',
          listClass: 'aurora-cl-list',
          searchKey: 'contentLinksSearch',
          placeholderKey: 'contentLinksSearchPlaceholder',
          loadingKey: 'contentLinksLoading',
          searchingKey: 'contentLinksSearching',
          searchErrorKey: 'contentLinksSearchError',
          emptyKey: 'contentLinksEmpty',
          noResultsKey: 'contentLinksNoResults',
          loadErrorKey: 'contentLinksLoadError',
          cancelKey: 'contentLinksCancel',
          primaryKey: 'contentLinksInsert',
          searchUrl: cfg.searchUrl || '',
          load: index.load,
          textOf: function (item) { return item.title + ' ' + (item.summary || '') + ' ' + item.path; },
          row: function (item, select) {
            var button = make('button', {
              type: 'button', class: 'aurora-cl-item',
              'data-id': item.id, 'aria-pressed': 'false', 'aria-label': item.title
            });
            var title = make('span', { class: 'aurora-cl-title', text: item.title });
            var meta = make('span', { class: 'aurora-cl-meta', text: item.path + ' · ' + item.status });
            button.appendChild(title);
            button.appendChild(meta);
            button.addEventListener('click', function () { select(item); });
            return button;
          },
          pick: function (item, dlg) {
            if (insertItem(item)) dlg.close();
          }
        });
      });

      return {
        pages: function () {
          return index.load().then(function (items) { return items ? items.slice() : []; });
        },
        insert: insert,
        refresh: refresh
      };
    },
    destroy: function () { /* the command goes with the editor */ }
  });
})(window.AuroraDocs);
