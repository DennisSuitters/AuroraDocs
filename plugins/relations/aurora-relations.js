/* Plugin: related pages.
 *
 * A CMS page often points at related pages: guides, products, a parent section. This plugin reads a
 * page index, lets the author pick entries, and keeps the choice in the editor's data store under
 * `cms.relations`. Nothing is written into the document.
 *
 * Options (pluginOptions.relations):
 *   url: 'plugins/relations/content/index.json'
 *
 * Index: [ { "id": "pricing", "title": "Pricing", "path": "/pricing/",
 *            "summary": "Plans and prices" } ]
 * An entry with an unsafe path, a missing id or title, or a duplicate id is dropped.
 *
 * Data: cms.relations = [{ id, title, path }], order kept, capped at 20.
 *
 * Public API (editor.getPlugin('relations')):
 *   get()          a deep copy of the stored list
 *   set(list)      normalises a list and saves it; true when it was an array
 *   add(id)        Promise<boolean>; adds the indexed page
 *   remove(id)     true when the entry was there
 *   items()        Promise of the normalised index
 *
 * Events: `relations:change` with a copy of the list.
 */
(function (AuroraDocs) {
  'use strict';

  var KEY = 'cms.relations';
  var MAX = 20;
  var DEFAULT_INDEX = 'plugins/relations/content/index.json';

  var strings = {
    en: {
      relationsBtn: 'Related pages',
      relationsTitle: 'Related pages',
      relationsSearch: 'Search pages',
      relationsSearchPlaceholder: 'Search by title or summary',
      relationsLoading: 'Loading pages…',
      relationsEmpty: 'No pages are available.',
      relationsNoResults: 'No page matches your search.',
      relationsLoadError: 'Could not load the page list.',
      relationsSelected: '{count} selected',
      relationsSave: 'Save',
      relationsCancel: 'Cancel',
      relationsSaved: 'Related pages saved.'
    },
    de: {
      relationsBtn: 'Verwandte Seiten',
      relationsTitle: 'Verwandte Seiten',
      relationsSearch: 'Seiten durchsuchen',
      relationsSearchPlaceholder: 'Nach Titel oder Zusammenfassung suchen',
      relationsLoading: 'Seiten werden geladen…',
      relationsEmpty: 'Es sind keine Seiten verfügbar.',
      relationsNoResults: 'Keine Seite passt zur Suche.',
      relationsLoadError: 'Die Seitenliste konnte nicht geladen werden.',
      relationsSelected: '{count} ausgewählt',
      relationsSave: 'Speichern',
      relationsCancel: 'Abbrechen',
      relationsSaved: 'Verwandte Seiten gespeichert.'
    }
  };

  function make(tag, attrs) { return AuroraContentIndex.make(tag, attrs); }
  function text(value, max) { return AuroraContentIndex.text(value, max); }

  function validId(value) { return typeof value === 'string' && AuroraContentIndex.id(value.trim()); }
  function validPath(value) { return AuroraContentIndex.sitePath(value, true); }

  function normaliseEntry(row) {
    if (!row || typeof row !== 'object') return null;
    var id = typeof row.id === 'string' ? row.id.trim() : '';
    var title = text(row.title, 120);
    var path = text(row.path, 500);
    if (!validId(id) || !title || !validPath(path)) return null;
    var out = { id: id, title: title, path: path };
    if (typeof row.summary === 'string' && row.summary.trim()) out.summary = text(row.summary, 200);
    return out;
  }

  function normaliseIndex(data) {
    var rows = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : []);
    var seen = Object.create(null), out = [];
    rows.forEach(function (row) {
      var entry = normaliseEntry(row);
      if (!entry || seen[entry.id.toLowerCase()]) return;
      seen[entry.id.toLowerCase()] = true;
      out.push(entry);
    });
    return out;
  }

  function normaliseStored(list) {
    if (!Array.isArray(list)) return [];
    var seen = Object.create(null), out = [];
    for (var i = 0; i < list.length && out.length < MAX; i++) {
      var row = list[i];
      if (!row || typeof row !== 'object') continue;
      var id = typeof row.id === 'string' ? row.id.trim() : '';
      if (!validId(id) || seen[id.toLowerCase()]) continue;
      var path = text(row.path, 500);
      if (!validPath(path)) continue;
      seen[id.toLowerCase()] = true;
      out.push({ id: id, title: text(row.title, 120) || id, path: path });
    }
    return out;
  }

  AuroraDocs.registerPlugin({
    name: 'relations',
    displayName: 'Related pages',
    strings: strings,
    init: function (ed, opts) {
      var all = (ed.options && ed.options.pluginOptions) || {};
      var cfg = Object.assign({ url: DEFAULT_INDEX }, all.relations || {}, opts || {});
      var t = function (key, vars) { return ed.t(key, vars); };
      var list = null;
      var loading = null;
      var state = normaliseStored(ed.getData(KEY));

      function copy(value) {
        var v = value || state;
        return v.map(function (row) { return Object.assign({}, row); });
      }

      function save(next) {
        state = next;
        ed.setData(KEY, copy(state));
        ed.emit('relations:change', copy(state));
      }

      function load() {
        if (list) return Promise.resolve(list);
        if (loading) return loading;
        loading = AuroraContentIndex.load(cfg.url).then(function (data) {
          if (data === null) { loading = null; return null; }
          list = normaliseIndex(data);
          return list;
        });
        return loading;
      }

      function refresh() {
        list = null;
        loading = null;
        return load();
      }

      function set(value) {
        if (!Array.isArray(value)) return false;
        save(normaliseStored(value));
        return true;
      }

      function add(id) {
        return load().then(function (items) {
          if (!items) return false;
          var wanted = String(id == null ? '' : id).toLowerCase();
          var found = items.filter(function (item) { return item.id.toLowerCase() === wanted; })[0];
          if (!found) return false;
          var next = copy();
          for (var i = 0; i < next.length; i++) {
            if (next[i].id.toLowerCase() === wanted) return true;
          }
          next.unshift({ id: found.id, title: found.title, path: found.path });
          save(next.slice(0, MAX));
          return true;
        });
      }

      function remove(id) {
        var wanted = String(id == null ? '' : id).toLowerCase();
        var next = copy().filter(function (row) { return row.id.toLowerCase() !== wanted; });
        if (next.length === state.length) return false;
        save(next);
        return true;
      }

      ed.addCommand({
        name: 'relations',
        group: 'plugin',
        type: 'button',
        label: 'relationsBtn',
        icon: 'snippets',
        run: function (editor) { editor.openModal('relations', { title: 'relationsTitle' }); }
      });

      ed.registerModal('relations', function (api) {
        var items = [];
        var chosen = Object.create(null);
        var search = make('input', { type: 'search', class: 'aurora-relations-search',
          placeholder: t('relationsSearchPlaceholder'), 'aria-label': t('relationsSearch') });
        var msg = make('p', { class: 'aurora-relations-msg', role: 'status' });
        var count = make('p', { class: 'aurora-relations-count', role: 'status' });
        var grid = make('div', { class: 'aurora-relations-list', role: 'list' });
        var saveBtn = make('button', { type: 'button', class: 'aurora-primary aurora-relations-save',
          text: t('relationsSave') });
        var cancel = make('button', { type: 'button', class: 'aurora-secondary aurora-relations-cancel',
          text: t('relationsCancel') });
        saveBtn.disabled = true;
        cancel.addEventListener('click', api.close);

        function paintCount() {
          var n = 0;
          items.forEach(function (item) { if (chosen[item.id]) n++; });
          count.textContent = t('relationsSelected', { count: n });
        }

        function paintRows() {
          Array.prototype.forEach.call(grid.children, function (button) {
            button.setAttribute('aria-pressed', chosen[button.getAttribute('data-id')] ? 'true' : 'false');
          });
          paintCount();
        }

        function render(rows) {
          grid.textContent = '';
          if (!rows.length) {
            msg.textContent = t(items.length ? 'relationsNoResults' : 'relationsEmpty');
            return;
          }
          msg.textContent = '';
          rows.forEach(function (item) {
            var button = make('button', { type: 'button', class: 'aurora-relations-item',
              role: 'listitem', 'data-id': item.id, 'aria-pressed': chosen[item.id] ? 'true' : 'false' });
            button.appendChild(make('span', { class: 'aurora-relations-item-title', text: item.title }));
            if (item.path) button.appendChild(make('span', { class: 'aurora-relations-item-path', text: item.path }));
            if (item.summary) button.appendChild(make('span', { class: 'aurora-relations-item-summary', text: item.summary }));
            button.addEventListener('click', function () {
              if (chosen[item.id]) delete chosen[item.id];
              else chosen[item.id] = true;
              paintRows();
            });
            grid.appendChild(button);
          });
        }

        function filter() {
          var query = search.value.trim().toLowerCase();
          var shown = 0;
          Array.prototype.forEach.call(grid.children, function (button) {
            var item = null;
            for (var i = 0; i < items.length; i++) if (items[i].id === button.getAttribute('data-id')) item = items[i];
            var match = !query || (item && (item.title.toLowerCase().indexOf(query) >= 0
              || (item.summary || '').toLowerCase().indexOf(query) >= 0
              || item.path.toLowerCase().indexOf(query) >= 0));
            button.hidden = !match;
            if (match) shown++;
          });
          if (grid.children.length && !shown) msg.textContent = t('relationsNoResults');
          else if (grid.children.length) msg.textContent = '';
        }

        function start() {
          search.disabled = true;
          saveBtn.disabled = true;
          msg.textContent = t('relationsLoading');
          load().then(function (rows) {
            search.disabled = false;
            if (!rows) {
              msg.textContent = t('relationsLoadError');
              return;
            }
            items = rows;
            var saved = Object.create(null);
            state.forEach(function (row) { saved[row.id.toLowerCase()] = true; });
            items.forEach(function (item) {
              if (saved[item.id.toLowerCase()]) chosen[item.id] = true;
            });
            saveBtn.disabled = false;
            render(items);
            paintCount();
            search.focus();
          });
        }

        search.addEventListener('input', filter);
        saveBtn.addEventListener('click', function () {
          var picked = [];
          items.forEach(function (item) {
            if (chosen[item.id]) picked.push({ id: item.id, title: item.title, path: item.path });
          });
          set(picked.slice(0, MAX));
          ed.notify(t('relationsSaved'), 'ok', 1500);
          api.close();
        });

        api.body.appendChild(search);
        api.body.appendChild(msg);
        api.body.appendChild(grid);
        api.body.appendChild(count);
        api.foot.appendChild(cancel);
        api.foot.appendChild(saveBtn);
        start();
      });

      return {
        get: function () { return copy(state); },
        set: set,
        add: add,
        remove: remove,
        items: function () {
          return load().then(function (items) { return items ? items.slice() : []; });
        }
      };
    },
    destroy: function () { /* the command and modal go with the editor */ }
  });
})(window.AuroraDocs);
