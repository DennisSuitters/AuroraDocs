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
      var cfg = Object.assign({ url: DEFAULT_INDEX }, all.contentLinks || {}, all['content-links'] || {}, opts || {});
      var t = function (key) { return ed.t(key); };
      var list = null;
      var loading = null;

      /** Reads the index once; a failed read resolves to null and is retried on the next open. */
      function load() {
        if (list) return Promise.resolve(list);
        if (loading) return loading;
        loading = AuroraContentIndex.load(cfg.url).then(function (data) {
          if (data === null) { loading = null; return null; }
          list = normalise(data);
          return list;
        });
        return loading;
      }

      /** Keeps only entries a CMS can link to, with one entry per id. */
      function normalise(data) {
        var rows = Array.isArray(data) ? data : (data && Array.isArray(data.pages) ? data.pages : []);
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

      function insert(id) {
        return load().then(function (items) {
          var wanted = String(id == null ? '' : id).toLowerCase();
          var item = (items || []).filter(function (page) { return page.id.toLowerCase() === wanted; })[0];
          if (!item) return false;
          if (typeof ed._restoreRange === 'function') ed._restoreRange();
          ed.insertHTML('<a href="' + escapeHtml(item.path) + '">' + escapeHtml(item.title) + '</a>');
          ed.emit('content-links:insert', { id: item.id, path: item.path });
          return true;
        });
      }

      function refresh() {
        list = null;
        loading = null;
        return load().then(function (items) { return items ? items.slice() : []; });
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
          listStyle: 'margin:.75rem 0',
          searchKey: 'contentLinksSearch',
          placeholderKey: 'contentLinksSearchPlaceholder',
          loadingKey: 'contentLinksLoading',
          emptyKey: 'contentLinksEmpty',
          noResultsKey: 'contentLinksNoResults',
          loadErrorKey: 'contentLinksLoadError',
          cancelKey: 'contentLinksCancel',
          primaryKey: 'contentLinksInsert',
          load: load,
          textOf: function (item) { return item.title + ' ' + (item.summary || '') + ' ' + item.path; },
          row: function (item, select) {
            var button = make('button', {
              type: 'button', class: 'aurora-cl-item', role: 'listitem',
              'data-id': item.id, 'aria-pressed': 'false', 'aria-label': item.title
            });
            button.style.cssText = 'display:block;width:100%;text-align:left;margin:0 0 .35rem';
            var title = make('span', { class: 'aurora-cl-title', text: item.title });
            title.style.cssText = 'display:block;font-weight:600';
            var meta = make('span', { class: 'aurora-cl-meta', text: item.path + ' · ' + item.status });
            meta.style.cssText = 'display:block;font-size:12px';
            button.appendChild(title);
            button.appendChild(meta);
            button.addEventListener('click', function () { select(item); });
            return button;
          },
          pick: function (item, dlg) {
            insert(item.id).then(function (ok) { if (ok) dlg.close(); });
          }
        });
      });

      return {
        pages: function () {
          return load().then(function (items) { return items ? items.slice() : []; });
        },
        insert: insert,
        refresh: refresh
      };
    },
    destroy: function () { /* the command goes with the editor */ }
  });
})(window.AuroraDocs);
