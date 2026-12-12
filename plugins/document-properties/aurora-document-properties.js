/* Plugin: document properties. Insert a small table with the title, author, date and version of
 * the document, and refresh it when the document changes.
 *
 * The values are stored as JSON in the table's `title` attribute, which the sanitiser keeps, so
 * the table can be refreshed in this editor or in a copy that was saved and reopened.
 *
 * Options:
 *   title: null      page title by default
 *   author: null     empty by default
 *   date: null       today (YYYY-MM-DD) by default
 *   version: '1.0'
 *
 * Public API (editor.getPlugin('document-properties')):
 *   insert(values)   write or update the properties table at the caret
 *   refresh()        reread the stored values, with today's date
 *   values()         the stored values, or null when the document has no table
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      docProperties: 'Document properties',
      docPropsTitle: 'Title',
      docPropsAuthor: 'Author',
      docPropsDate: 'Date',
      docPropsVersion: 'Version',
      docPropsInsert: 'Insert properties',
      docPropsRefresh: 'Refresh properties',
      docPropsRefreshButton: 'Refresh',
      docPropsInserted: 'Properties inserted',
      docPropsUpdated: 'Properties updated',
      docPropsEmpty: 'The document has no properties table yet.',
      docPropsLabel: 'Properties table',
      docPropsTable: 'Document'
    },
    de: {
      docProperties: 'Dokumenteigenschaften',
      docPropsTitle: 'Titel',
      docPropsAuthor: 'Autor',
      docPropsDate: 'Datum',
      docPropsVersion: 'Version',
      docPropsInsert: 'Eigenschaften einfügen',
      docPropsRefresh: 'Eigenschaften aktualisieren',
      docPropsRefreshButton: 'Aktualisieren',
      docPropsInserted: 'Eigenschaften eingefügt',
      docPropsUpdated: 'Eigenschaften aktualisiert',
      docPropsEmpty: 'Das Dokument hat noch keine Eigenschaftstabelle.',
      docPropsLabel: 'Eigenschaftstabelle',
      docPropsTable: 'Dokument'
    }
  };

  function today() {
    var d = new Date();
    var month = d.getMonth() + 1;
    var day = d.getDate();
    return d.getFullYear() + '-' + (month < 10 ? '0' + month : month) + '-' + (day < 10 ? '0' + day : day);
  }

  AuroraDocs.registerPlugin({
    name: 'document-properties',
    displayName: 'Document properties',
    strings: strings,

    init: function (ed, options) {
      var cfg = Object.assign({ title: null, author: null, date: null, version: '1.0' }, options || {});
      var t = function (k) { return ed.t(k); };

      function defaults() {
        return {
          title: cfg.title === null ? (document.title || '') : String(cfg.title || ''),
          author: String(cfg.author || ''),
          date: cfg.date === null ? today() : String(cfg.date || ''),
          version: String(cfg.version || '')
        };
      }

      function clean(values) {
        var base = defaults();
        var out = {};
        for (var key in base) {
          if (!Object.prototype.hasOwnProperty.call(base, key)) continue;
          out[key] = values && values[key] != null ? String(values[key]).replace(/\s+/g, ' ').trim() : base[key];
        }
        return out;
      }

      function tableOf() {
        return ed.editable.querySelector('table.ad-props');
      }

      function readTable(table) {
        if (!table) return null;
        var raw = table.getAttribute('title') || '';
        try {
          var data = JSON.parse(raw);
          if (data && typeof data === 'object') return clean(data);
        } catch (e) { /* a hand-edited title is treated as missing */ }
        return defaults();
      }

      function cell(text, header) {
        var el = document.createElement(header ? 'th' : 'td');
        if (header) el.setAttribute('scope', 'row');
        el.textContent = text;
        el.style.border = '1px solid #999';
        el.style.padding = '3px 8px';
        el.style.textAlign = 'left';
        return el;
      }

      function build(data) {
        var table = document.createElement('table');
        table.className = 'ad-props';
        table.setAttribute('title', JSON.stringify(data));
        table.style.borderCollapse = 'collapse';
        table.style.margin = '10px 0';
        var tbody = document.createElement('tbody');
        table.appendChild(tbody);
        fill(table, tbody, data);
        return table;
      }

      function fill(table, tbody, data) {
        while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
        var rows = [
          ['docPropsTitle', data.title],
          ['docPropsAuthor', data.author],
          ['docPropsDate', data.date],
          ['docPropsVersion', data.version]
        ];
        rows.forEach(function (row) {
          if (!row[1]) return;
          var tr = document.createElement('tr');
          tr.appendChild(cell(t(row[0]), true));
          tr.appendChild(cell(row[1], false));
          tbody.appendChild(tr);
        });
        table.setAttribute('title', JSON.stringify(data));
      }

      function update(table, data) {
        var tbody = table.querySelector('tbody') || table.appendChild(document.createElement('tbody'));
        fill(table, tbody, data);
        return table;
      }

      function insert(values) {
        var data = clean(values);
        var existing = tableOf();
        if (existing) {
          if (ed._pushHistory) ed._pushHistory();
          update(existing, data);
          ed.afterEdit();
          ed.notify(t('docPropsUpdated'), 'ok', 1500);
          return existing;
        }
        ed._restoreRange();
        var table = build(data);
        ed.insertNode(table);
        ed.notify(t('docPropsInserted'), 'ok', 1500);
        return table;
      }

      function values() {
        return readTable(tableOf());
      }

      function refresh() {
        var table = tableOf();
        if (!table) {
          ed.notify(t('docPropsEmpty'), 'info', 2000);
          return false;
        }
        var data = readTable(table);
        data.date = today();
        if (ed._pushHistory) ed._pushHistory();
        update(table, data);
        ed.afterEdit();
        ed.notify(t('docPropsUpdated'), 'ok', 1500);
        return true;
      }

      ed.addCommand({
        name: 'documentProperties',
        group: 'insert',
        type: 'button',
        label: 'docProperties',
        icon: 'document-properties',
        run: function () { ed.openModal('document-properties', { title: 'docProperties' }); }
      });

      ed.addCommand({
        name: 'refreshProperties',
        group: 'insert',
        type: 'button',
        label: 'docPropsRefresh',
        icon: 'document-properties',
        run: function () { refresh(); }
      });

      ed.registerModal('document-properties', function (dlg) {
        var start = values() || defaults();
        var fields = [
          { key: 'title', label: 'docPropsTitle' },
          { key: 'author', label: 'docPropsAuthor' },
          { key: 'date', label: 'docPropsDate' },
          { key: 'version', label: 'docPropsVersion' }
        ];

        var wrap = document.createElement('div');
        wrap.className = 'aurora-field';
        var inputs = {};

        fields.forEach(function (field, index) {
          var label = document.createElement('label');
          label.textContent = t(field.label);
          var input = document.createElement('input');
          input.type = 'text';
          input.id = 'aurora-prop-' + index + '-' + Math.random().toString(36).slice(2, 8);
          label.htmlFor = input.id;
          input.value = start[field.key] || '';
          if (field.key === 'date') input.placeholder = today();
          wrap.appendChild(label);
          wrap.appendChild(input);
          inputs[field.key] = input;
        });
        dlg.body.appendChild(wrap);

        var insertBtn = document.createElement('button');
        insertBtn.type = 'button';
        insertBtn.className = 'aurora-primary';
        insertBtn.textContent = t('docPropsInsert');
        insertBtn.addEventListener('click', function () {
          var data = {};
          for (var key in inputs) {
            if (Object.prototype.hasOwnProperty.call(inputs, key)) data[key] = inputs[key].value;
          }
          dlg.close();
          insert(data);
        });

        var cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'aurora-secondary';
        cancel.textContent = ed.t('cancel');
        cancel.addEventListener('click', dlg.close);

        dlg.foot.appendChild(cancel);
        dlg.foot.appendChild(insertBtn);
        setTimeout(function () { inputs.title.focus(); inputs.title.select(); }, 0);
      });

      return {
        insert: insert,
        refresh: refresh,
        values: values
      };
    }
  });
})(window.AuroraDocs);
