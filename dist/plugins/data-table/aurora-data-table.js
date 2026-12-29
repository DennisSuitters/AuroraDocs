/* Plugin: data table. Imports CSV or JSON text or a file and inserts an accessible HTML table
 * with an optional caption and a header row. Values are written with textContent, so cell text
 * can never become markup, and the table goes through the editor's normal insert and save path.
 *
 * Options (pluginOptions['data-table']):
 *   header: true            treat the first CSV/JSON array row as the header row
 *   delimiter: 'auto'       'auto', ',', ';' or '\t' for CSV input
 *   maxRows: 200            data rows accepted (0 turns the check off)
 *   maxColumns: 20          columns accepted (0 turns the check off)
 *   maxCellLength: 1000     characters kept in one cell
 *
 * Public API (editor.getPlugin('data-table')):
 *   parseCSV(text, opts)    { columns, rows, header } or { error: true, code }
 *   parseJSON(text, opts)   { columns, rows, header } or { error: true, code }
 *   parse(text, opts)       CSV or JSON text as the shapes above
 *   build(data, opts)       HTMLTableElement for parsed data, or null
 *   insert(data, opts)      inserts at the caret in one undo step; returns the table or null
 *   importText(text, opts)  parse and insert; returns the table or null
 *   toCSV(target?)          CSV text for any existing table in the editor, or ''
 *   filterRows(data, query) returns parsed data with rows that match the query
 *   sortRows(data, column, direction) returns parsed data sorted by a column index
 *   flatten(target?)        explicitly replaces a table with a plain .ad-data-table built from
 *                           its text, caption and header; one undo step; returns it or null
 *   edit(target?)           opens an existing .ad-data-table for editing, or opens the safe
 *                           fallback dialog for a rich, merged or styled table (returns true
 *                           when a dialog opens, false when no table is found)
 *   open()                  opens the import dialog
 */
(function (AuroraDocs) {
  'use strict';

  var DEFAULTS = { header: true, delimiter: 'auto', maxRows: 200, maxColumns: 20, maxCellLength: 1000 };
  var uid = 0;

  var strings = {
    en: {
      dataTable: 'Data table',
      dataTableTitle: 'Insert data table',
      dataTableEditTitle: 'Edit data table',
      dataTablePasteLabel: 'Paste CSV or JSON',
      dataTablePasteHint: 'Paste rows here, or choose a CSV or JSON file below.',
      dataTableFileLabel: 'Choose a CSV or JSON file',
      dataTableCaption: 'Caption (optional)',
      dataTableHeader: 'First row is a header',
      dataTableFilter: 'Filter rows',
      dataTableFilterPlaceholder: 'Show rows containing…',
      dataTableSort: 'Sort rows by',
      dataTableSortNone: 'Original order',
      dataTableSortAsc: 'Ascending',
      dataTableSortDesc: 'Descending',
      dataTableColumn: 'Column {n}',
      dataTableReplace: 'Replace the table at the caret',
      dataTableInsert: 'Insert table',
      dataTableUpdate: 'Save table',
      dataTableInserted: 'Data table inserted',
      dataTableUpdated: 'Data table updated',
      dataTableNotFound: 'There is no data table here to edit.',
      dataTableComplex: 'This table has merged cells, rich content, or extra formatting or attributes. The plain table editor cannot keep those, but you can make a plain copy or copy its CSV.',
      dataTableFallbackTitle: 'Complex table cannot be edited safely',
      dataTableCopyCsv: 'Copy CSV',
      dataTableReplacePlain: 'Replace with plain table',
      dataTableCsvCopied: 'CSV copied.',
      dataTableCsvCopyFailed: 'Could not copy the CSV.',
      dataTableEmpty: 'Paste CSV or JSON text, or choose a file.',
      dataTableInvalid: 'That text is not a valid CSV or JSON table.',
      dataTableTooMany: 'The table is limited to %1 rows and %2 columns.',
      dataTableFileFailed: 'That file could not be read.'
    },
    de: {
      dataTable: 'Datentabelle',
      dataTableTitle: 'Datentabelle einfügen',
      dataTableEditTitle: 'Datentabelle bearbeiten',
      dataTablePasteLabel: 'CSV oder JSON einfügen',
      dataTablePasteHint: 'Zeilen hier einfügen oder unten eine CSV- oder JSON-Datei wählen.',
      dataTableFileLabel: 'CSV- oder JSON-Datei wählen',
      dataTableCaption: 'Beschriftung (optional)',
      dataTableHeader: 'Erste Zeile ist eine Kopfzeile',
      dataTableFilter: 'Zeilen filtern',
      dataTableFilterPlaceholder: 'Zeilen mit … anzeigen',
      dataTableSort: 'Zeilen sortieren nach',
      dataTableSortNone: 'Ursprüngliche Reihenfolge',
      dataTableSortAsc: 'Aufsteigend',
      dataTableSortDesc: 'Absteigend',
      dataTableColumn: 'Spalte {n}',
      dataTableReplace: 'Tabelle am Cursor ersetzen',
      dataTableInsert: 'Tabelle einfügen',
      dataTableUpdate: 'Tabelle speichern',
      dataTableInserted: 'Datentabelle eingefügt',
      dataTableUpdated: 'Datentabelle aktualisiert',
      dataTableNotFound: 'Hier gibt es keine Datentabelle zum Bearbeiten.',
      dataTableComplex: 'Diese Tabelle enthält verbundene Zellen, formatierte Inhalte oder zusätzliche Formatierungen oder Attribute. Der einfache Tabelleneditor kann diese nicht behalten, aber Sie können eine einfache Kopie erstellen oder die CSV kopieren.',
      dataTableFallbackTitle: 'Komplexe Tabelle kann nicht sicher bearbeitet werden',
      dataTableCopyCsv: 'CSV kopieren',
      dataTableReplacePlain: 'Durch einfache Tabelle ersetzen',
      dataTableCsvCopied: 'CSV kopiert.',
      dataTableCsvCopyFailed: 'Die CSV konnte nicht kopiert werden.',
      dataTableEmpty: 'CSV- oder JSON-Text einfügen oder eine Datei wählen.',
      dataTableInvalid: 'Dieser Text ist keine gültige CSV- oder JSON-Tabelle.',
      dataTableTooMany: 'Die Tabelle ist auf %1 Zeilen und %2 Spalten begrenzt.',
      dataTableFileFailed: 'Diese Datei konnte nicht gelesen werden.'
    }
  };

  function fill(s, a, b) {
    return s.replace('%1', String(a)).replace('%2', String(b));
  }

  function csvCell(value) {
    var text = String(value == null ? '' : value);
    return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  function config(opts) {
    var src = opts && typeof opts === 'object' ? opts : {};
    var out = {
      header: src.header !== undefined ? src.header !== false : DEFAULTS.header,
      delimiter: src.delimiter !== undefined ? src.delimiter : DEFAULTS.delimiter,
      maxRows: src.maxRows !== undefined ? src.maxRows : DEFAULTS.maxRows,
      maxColumns: src.maxColumns !== undefined ? src.maxColumns : DEFAULTS.maxColumns,
      maxCellLength: src.maxCellLength !== undefined ? src.maxCellLength : DEFAULTS.maxCellLength
    };
    if (out.delimiter !== ',' && out.delimiter !== ';' && out.delimiter !== '\t') out.delimiter = 'auto';
    if (!(out.maxRows >= 0)) out.maxRows = DEFAULTS.maxRows;
    if (!(out.maxColumns >= 0)) out.maxColumns = DEFAULTS.maxColumns;
    if (!(out.maxCellLength > 0)) out.maxCellLength = DEFAULTS.maxCellLength;
    return out;
  }

  function cleanCell(value, cfg) {
    var text = value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value);
    text = text.replace(/\r\n?/g, '\n').replace(/\s+/g, ' ').trim();
    return cfg.maxCellLength ? text.slice(0, cfg.maxCellLength) : text;
  }

  function plainObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  /** Picks the delimiter with the most unquoted occurrences on the first line. */
  function detectDelimiter(text) {
    var counts = { ',': 0, ';': 0, '\t': 0 };
    var quoted = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (ch === '"') {
        if (quoted && text.charAt(i + 1) === '"') { i++; continue; }
        quoted = !quoted;
        continue;
      }
      if (quoted) continue;
      if (ch === '\n') break;
      if (Object.prototype.hasOwnProperty.call(counts, ch)) counts[ch]++;
    }
    var best = ',';
    Object.keys(counts).forEach(function (key) {
      if (counts[key] > counts[best]) best = key;
    });
    return best;
  }

  function parseCSV(text, opts) {
    var cfg = config(opts);
    var src = String(text == null ? '' : text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    if (!src.trim()) return { error: true, code: 'empty' };
    var delim = cfg.delimiter === 'auto' ? detectDelimiter(src) : cfg.delimiter;
    var rows = [];
    var row = [];
    var field = '';
    var quoted = false;
    var i = 0;
    while (i < src.length) {
      var ch = src.charAt(i);
      if (quoted) {
        if (ch === '"') {
          if (src.charAt(i + 1) === '"') { field += '"'; i += 2; continue; }
          quoted = false;
          i++;
          continue;
        }
        field += ch;
        i++;
        continue;
      }
      if (ch === '"' && field === '') { quoted = true; i++; continue; }
      if (ch === delim) { row.push(field); field = ''; i++; continue; }
      if (ch === '\n') { row.push(field); field = ''; rows.push(row); row = []; i++; continue; }
      field += ch;
      i++;
    }
    if (quoted) return { error: true, code: 'invalid' };
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    rows = rows.filter(function (cells) {
      return cells.some(function (cell) { return String(cell).trim() !== ''; });
    });
    if (!rows.length) return { error: true, code: 'empty' };
    var width = 0;
    rows.forEach(function (cells) { if (cells.length > width) width = cells.length; });
    if (!width) return { error: true, code: 'invalid' };
    if (cfg.maxColumns && width > cfg.maxColumns) return { error: true, code: 'tooMany' };
    var header = cfg.header;
    var columns = [];
    var dataRows = [];
    var start = 0;
    if (header) {
      for (var c = 0; c < width; c++) columns.push(cleanCell(rows[0][c], cfg));
      start = 1;
    } else {
      for (var c2 = 0; c2 < width; c2++) columns.push('');
    }
    for (var r = start; r < rows.length; r++) {
      var cells = [];
      for (var c3 = 0; c3 < width; c3++) cells.push(cleanCell(rows[r][c3], cfg));
      dataRows.push(cells);
    }
    if (cfg.maxRows && dataRows.length > cfg.maxRows) return { error: true, code: 'tooMany' };
    return { columns: columns, rows: dataRows, header: header };
  }

  function parseJSON(text, opts) {
    var cfg = config(opts);
    var raw = String(text == null ? '' : text).trim();
    if (!raw) return { error: true, code: 'empty' };
    var value;
    try { value = JSON.parse(raw); } catch (e) { return { error: true, code: 'invalid' }; }
    if (!Array.isArray(value) || !value.length) return { error: true, code: 'invalid' };
    var header = cfg.header;
    var columns = [];
    var dataRows = [];
    if (value.every(plainObject)) {
      var seen = {};
      var keys = [];
      value.forEach(function (item) {
        Object.keys(item).forEach(function (key) {
          if (!seen[key]) { seen[key] = true; keys.push(key); }
        });
      });
      if (!keys.length) return { error: true, code: 'invalid' };
      if (cfg.maxColumns && keys.length > cfg.maxColumns) return { error: true, code: 'tooMany' };
      if (cfg.maxRows && value.length > cfg.maxRows) return { error: true, code: 'tooMany' };
      columns = keys.map(function (key) { return cleanCell(key, cfg); });
      dataRows = value.map(function (item) {
        return keys.map(function (key) { return cleanCell(item[key], cfg); });
      });
      return { columns: columns, rows: dataRows, header: header };
    }
    if (value.every(Array.isArray)) {
      var width = 0;
      value.forEach(function (cells) { if (cells.length > width) width = cells.length; });
      if (!width) return { error: true, code: 'invalid' };
      if (cfg.maxColumns && width > cfg.maxColumns) return { error: true, code: 'tooMany' };
      var start = 0;
      if (header) {
        for (var c = 0; c < width; c++) columns.push(cleanCell(value[0][c], cfg));
        start = 1;
      } else {
        for (var c2 = 0; c2 < width; c2++) columns.push('');
      }
      for (var r = start; r < value.length; r++) {
        var cells = [];
        for (var c3 = 0; c3 < width; c3++) cells.push(cleanCell(value[r][c3], cfg));
        dataRows.push(cells);
      }
      if (cfg.maxRows && dataRows.length > cfg.maxRows) return { error: true, code: 'tooMany' };
      return { columns: columns, rows: dataRows, header: header };
    }
    return { error: true, code: 'invalid' };
  }

  function parse(text, opts) {
    var raw = String(text == null ? '' : text).replace(/^\uFEFF/, '').trim();
    if (!raw) return { error: true, code: 'empty' };
    if (raw.charAt(0) === '[' || raw.charAt(0) === '{') return parseJSON(raw, opts);
    return parseCSV(raw, opts);
  }

  AuroraDocs.registerPlugin({
    name: 'data-table',
    displayName: 'Data table',
    strings: strings,

    init: function (ed, options) {
      var defaults = config(options);
      var t = function (key, vars) {
        var value = ed.t(key, vars);
        return value == null ? key : value;
      };

      function messageFor(result) {
        if (result && result.code === 'empty') return t('dataTableEmpty');
        if (result && result.code === 'tooMany') return fill(t('dataTableTooMany'), defaults.maxRows, defaults.maxColumns);
        return t('dataTableInvalid');
      }

      function cloneData(data) {
        if (!data || data.error) return data;
        return {
          columns: data.columns.slice(),
          rows: data.rows.map(function (row) { return row.slice(); }),
          header: data.header
        };
      }

      /** Keeps rows that contain the query in any cell, ignoring case. */
      function filterRows(data, query) {
        var out = cloneData(data);
        if (!out || out.error) return out;
        var needle = String(query == null ? '' : query).trim().toLowerCase();
        if (!needle) return out;
        out.rows = out.rows.filter(function (row) {
          return row.some(function (cell) { return String(cell).toLowerCase().indexOf(needle) >= 0; });
        });
        return out;
      }

      /** Sorts rows by one column index, numerically when both cells are numbers. */
      function sortRows(data, column, direction) {
        var out = cloneData(data);
        if (!out || out.error) return out;
        var col = Math.floor(Number(column));
        if (!isFinite(col) || col < 0 || col >= out.columns.length) return out;
        var sign = String(direction).toLowerCase() === 'desc' ? -1 : 1;
        out.rows = out.rows.map(function (row, index) { return { row: row, index: index }; })
          .sort(function (a, b) {
            var av = a.row[col] == null ? '' : String(a.row[col]);
            var bv = b.row[col] == null ? '' : String(b.row[col]);
            var an = av.trim() === '' ? NaN : Number(av.replace(/\s/g, '').replace(',', '.'));
            var bn = bv.trim() === '' ? NaN : Number(bv.replace(/\s/g, '').replace(',', '.'));
            var order = !isNaN(an) && !isNaN(bn)
              ? an - bn : av.localeCompare(bv, undefined, { numeric: true, sensitivity: 'base' });
            return (order * sign) || (a.index - b.index);
          }).map(function (entry) { return entry.row; });
        return out;
      }

      function build(data, opts) {
        if (!data || data.error || !Array.isArray(data.columns) || !Array.isArray(data.rows)) return null;
        var cfg = config(opts);
        var header = opts && opts.header !== undefined ? !!opts.header : data.header !== false;
        var width = data.columns.length;
        data.rows.forEach(function (cells) { if (cells.length > width) width = cells.length; });
        if (!width && !data.rows.length) return null;
        var table = document.createElement('table');
        table.className = 'ad-data-table';
        var caption = opts && opts.caption != null ? cleanCell(opts.caption, cfg) : '';
        if (caption) {
          var cap = document.createElement('caption');
          cap.textContent = caption;
          table.appendChild(cap);
        }
        if (header) {
          var thead = document.createElement('thead');
          var headRow = document.createElement('tr');
          for (var c = 0; c < width; c++) {
            var th = document.createElement('th');
            th.setAttribute('scope', 'col');
            th.textContent = cleanCell(data.columns[c], cfg);
            headRow.appendChild(th);
          }
          thead.appendChild(headRow);
          table.appendChild(thead);
        }
        var tbody = document.createElement('tbody');
        data.rows.forEach(function (cells) {
          var tr = document.createElement('tr');
          for (var i = 0; i < width; i++) {
            var td = document.createElement('td');
            td.textContent = cleanCell(cells[i], cfg);
            tr.appendChild(td);
          }
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        return table;
      }

      function findTable(node) {
        return AuroraDocs.dialog.at(ed.editable, '.ad-data-table', node);
      }

      function tableAtCaret() {
        return AuroraDocs.dialog.atCaret(ed, '.ad-data-table');
      }

      /** True when an element carries an attribute the plugin's own markup never writes. */
      function hasExtraAttr(el, allowed) {
        var attrs = el.attributes;
        for (var i = 0; i < attrs.length; i++) {
          var name = attrs[i].name;
          if (!Object.prototype.hasOwnProperty.call(allowed, name)) return true;
          if (allowed[name] !== null && attrs[i].value !== allowed[name]) return true;
        }
        return false;
      }

      /** True when flattening the table to CSV would lose structure, formatting or attributes. */
      function isComplexTable(table) {
        if (!table || !table.querySelector) return false;
        if (table.querySelector('tfoot, colgroup, col')) return true;
        if (table.querySelectorAll('thead tr').length > 1) return true;
        if (table.querySelectorAll('tbody').length > 1) return true;
        if (table.querySelectorAll('caption').length > 1) return true;
        if (table.querySelector('caption *')) return true;
        if (hasExtraAttr(table, { class: 'ad-data-table' })) return true;
        var captions = table.querySelectorAll('caption');
        for (var c = 0; c < captions.length; c++) {
          if (hasExtraAttr(captions[c], {})) return true;
        }
        var groups = table.querySelectorAll('thead, tbody, tr');
        for (var g = 0; g < groups.length; g++) {
          if (hasExtraAttr(groups[g], {})) return true;
        }
        var headerCells = table.querySelectorAll('thead th');
        for (var h = 0; h < headerCells.length; h++) {
          if (hasExtraAttr(headerCells[h], { scope: 'col' })) return true;
        }
        var cells = table.querySelectorAll('td, th');
        for (var i = 0; i < cells.length; i++) {
          var cell = cells[i];
          if (cell.children && cell.children.length) return true;
          if (cell.tagName === 'TH' && !cell.closest('thead')) return true;
          if (cell.tagName === 'TD' && cell.closest('thead')) return true;
          if (cell.tagName !== 'TH' && hasExtraAttr(cell, {})) return true;
          var cs = cell.getAttribute('colspan');
          var rs = cell.getAttribute('rowspan');
          if (cs !== null && parseInt(cs, 10) !== 1) return true;
          if (rs !== null && parseInt(rs, 10) !== 1) return true;
        }
        return false;
      }

      /** Reads the rows, columns, caption and header flag of an existing table. */
      function tableData(table) {
        var captionEl = table.querySelector('caption');
        var caption = captionEl ? captionEl.textContent : '';
        var headRow = table.querySelector('thead tr');
        var header = !!headRow;
        var columns = header ? Array.prototype.map.call(headRow.querySelectorAll('th,td'), function (c) {
          return c.textContent || '';
        }) : [];
        var trs = header ? table.querySelectorAll('tbody tr') : table.querySelectorAll('tr');
        var rows = Array.prototype.map.call(trs, function (tr) {
          return Array.prototype.map.call(tr.querySelectorAll('td,th'), function (c) {
            return c.textContent || '';
          });
        });
        var lines = [];
        if (header) lines.push(columns.map(csvCell).join(','));
        rows.forEach(function (row) { lines.push(row.map(csvCell).join(',')); });
        return { text: lines.join('\n'), caption: caption, header: header };
      }

      /** Any table inside this editor that contains node, or null. */
      function findAnyTable(node) {
        var el = node && node.nodeType === 3 ? node.parentNode : node;
        if (!el || !el.closest) return null;
        var table = el.tagName === 'TABLE' ? el : el.closest('table');
        return table && ed.editable.contains(table) ? table : null;
      }

      /** The table under an explicit target, or the table at the caret. */
      function resolveTable(target) {
        if (target) return findAnyTable(target);
        return AuroraDocs.dialog.atCaret(ed, 'table') || tableAtCaret();
      }

      /** Plain text of a cell, keeping its words and internal line breaks. */
      function cellText(cell) {
        return String(cell && cell.textContent != null ? cell.textContent : '')
          .replace(/\r\n?/g, '\n').trim();
      }

      /** Every row of a table in DOM order, including thead, tbody and tfoot rows. */
      function extractRows(table) {
        var out = [];
        var trs = table.querySelectorAll('tr');
        for (var i = 0; i < trs.length; i++) {
          var tr = trs[i];
          if (tr.closest('table') !== table) continue;
          var cells = [];
          for (var j = 0; j < tr.children.length; j++) {
            var cell = tr.children[j];
            if (cell.tagName === 'TH' || cell.tagName === 'TD') cells.push(cellText(cell));
          }
          if (cells.length) out.push(cells);
        }
        return out;
      }

      /** CSV text for a table, or '' when there is no table at the target or caret. */
      function toCSV(target) {
        var table = resolveTable(target);
        if (!table) return '';
        return extractRows(table).map(function (row) {
          return row.map(csvCell).join(',');
        }).join('\n');
      }

      /** Copies text with the Clipboard API, then a temporary textarea fallback. */
      function copyText(text) {
        function fallback() {
          var area = document.createElement('textarea');
          area.value = text;
          area.setAttribute('readonly', '');
          area.setAttribute('aria-hidden', 'true');
          area.style.position = 'fixed';
          area.style.left = '-9999px';
          document.body.appendChild(area);
          var ok = false;
          try {
            area.select();
            ok = typeof document.execCommand === 'function' && document.execCommand('copy');
          } catch (e) { ok = false; }
          if (area.parentNode) area.parentNode.removeChild(area);
          return !!ok;
        }
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          try {
            return Promise.resolve(navigator.clipboard.writeText(String(text)))
              .then(function () { return true; }, fallback);
          } catch (e) {
            return Promise.resolve(fallback());
          }
        }
        return Promise.resolve(fallback());
      }

      function place(table, oldTable) {
        if (oldTable && oldTable.nodeName === 'TABLE' && ed.editable.contains(oldTable)) {
          if (ed._pushHistory) ed._pushHistory();
          oldTable.parentNode.replaceChild(table, oldTable);
          ed.afterEdit();
          ed.notify(t('dataTableUpdated'), 'ok', 1500);
          return table;
        }
        if (ed._restoreRange) ed._restoreRange();
        ed.insertNode(table);
        ed.afterEdit();
        ed.notify(t('dataTableInserted'), 'ok', 1500);
        return table;
      }

      /** Explicitly replaces a table with a plain .ad-data-table built from its text. */
      function flatten(target) {
        var table = resolveTable(target);
        if (!table) {
          ed.notify(t('dataTableNotFound'), 'error');
          return null;
        }
        var rows = extractRows(table);
        if (!rows.length) {
          ed.notify(t('dataTableInvalid'), 'error');
          return null;
        }
        var header = !!table.querySelector('thead');
        var width = 0;
        rows.forEach(function (row) { if (row.length > width) width = row.length; });
        var columns = [];
        var dataRows = [];
        if (header) {
          columns = rows[0].slice();
          for (var c = 0; c < width; c++) if (columns[c] == null) columns[c] = '';
          dataRows = rows.slice(1);
        } else {
          for (var c2 = 0; c2 < width; c2++) columns.push('');
          dataRows = rows.slice();
        }
        var captionEl = table.querySelector('caption');
        var caption = captionEl ? cleanCell(captionEl.textContent, defaults) : '';
        var flat = build({ columns: columns, rows: dataRows, header: header },
          { caption: caption, header: header });
        if (!flat) {
          ed.notify(t('dataTableInvalid'), 'error');
          return null;
        }
        return place(flat, table);
      }

      function insert(data, opts) {
        var parsed = typeof data === 'string' ? parse(data, opts || defaults) : data;
        if (!parsed || parsed.error) {
          ed.notify(messageFor(parsed), 'error');
          return null;
        }
        var table = build(parsed, opts || {});
        if (!table) {
          ed.notify(t('dataTableInvalid'), 'error');
          return null;
        }
        return place(table, null);
      }

      function importText(text, opts) {
        return insert(text, opts);
      }

      function edit(target) {
        var table = target ? findTable(target) : tableAtCaret();
        if (!table) {
          ed.notify(t('dataTableNotFound'), 'error');
          return false;
        }
        if (isComplexTable(table)) {
          ed.openModal('data-table-fallback', { title: 'dataTableFallbackTitle', table: table });
          return true;
        }
        ed.openModal('data-table', { title: 'dataTableEditTitle', table: table });
        return true;
      }

      // Rich, merged or extra-styled tables are never flattened automatically. This dialog
      // explains the limit and offers explicit choices, so the original table stays untouched
      // unless the user chooses to replace it.
      ed.registerModal('data-table-fallback', function (dlg, opts) {
        var kit = AuroraDocs.dialog;
        var table = opts && opts.table ? findAnyTable(opts.table) : null;
        if (!table) {
          dlg.close();
          return;
        }
        var hint = kit.hint(t('dataTableComplex'));
        var status = document.createElement('p');
        status.className = 'aurora-field-hint ad-data-table-status';
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        dlg.body.appendChild(hint);
        dlg.body.appendChild(status);

        var cancel = kit.button('secondary', t('cancel'));
        cancel.addEventListener('click', function () { dlg.close(); });
        var copy = kit.button('secondary', t('dataTableCopyCsv'));
        copy.classList.add('ad-data-table-copy');
        copy.addEventListener('click', function () {
          var csv = toCSV(table);
          copy.disabled = true;
          copyText(csv).then(function (ok) {
            copy.disabled = false;
            status.textContent = ok ? t('dataTableCsvCopied') : t('dataTableCsvCopyFailed');
            if (!ok) ed.notify(t('dataTableCsvCopyFailed'), 'error');
          });
        });
        var replace = kit.button('primary', t('dataTableReplacePlain'));
        replace.classList.add('ad-data-table-replace');
        replace.addEventListener('click', function () {
          dlg.close();
          flatten(table);
        });
        dlg.foot.appendChild(cancel);
        dlg.foot.appendChild(copy);
        dlg.foot.appendChild(replace);
        kit.focus(copy);
      });

      ed.registerModal('data-table', function (dlg, opts) {
        var kit = AuroraDocs.dialog;
        var editing = opts && opts.table ? findTable(opts.table) : null;
        var initial = editing ? tableData(editing) : null;
        var prefix = 'ad-data-table-' + (++uid);
        var file = document.createElement('input');
        file.type = 'file';
        file.accept = '.csv,.json,text/csv,application/json';
        file.setAttribute('aria-label', t('dataTableFileLabel'));
        var paste = document.createElement('textarea');
        paste.rows = 7;
        paste.setAttribute('placeholder', t('dataTablePasteHint'));
        paste.value = initial ? initial.text : '';
        var hint = kit.hint(t('dataTablePasteHint'));
        hint.id = prefix + '-hint';
        paste.setAttribute('aria-describedby', hint.id);
        var error = document.createElement('p');
        error.className = 'aurora-field-error';
        error.id = prefix + '-error';
        error.setAttribute('role', 'alert');
        error.hidden = true;
        var caption = kit.input('text', initial ? initial.caption : '', { placeholder: t('dataTableCaption') });
        var header = kit.checkbox(t('dataTableHeader'), initial ? initial.header : defaults.header);
        var filter = kit.input('search', '', { placeholder: t('dataTableFilterPlaceholder'), 'aria-label': t('dataTableFilter') });
        var sortColumn = kit.select([['', t('dataTableSortNone')]], { 'aria-label': t('dataTableSort') }, '');
        var sortDir = kit.select([['asc', t('dataTableSortAsc')], ['desc', t('dataTableSortDesc')]],
          { 'aria-label': t('dataTableSort') }, 'asc');
        var replaceTarget = !editing ? AuroraDocs.dialog.atCaret(ed, 'table') : null;
        var replaceBox = replaceTarget ? kit.checkbox(t('dataTableReplace'), false) : null;

        function parseCurrent() {
          return parse(paste.value, { header: header.input.checked, delimiter: defaults.delimiter,
            maxRows: defaults.maxRows, maxColumns: defaults.maxColumns, maxCellLength: defaults.maxCellLength });
        }

        function applyControls(parsed) {
          var out = filterRows(parsed, filter.value);
          if (sortColumn.value !== '') out = sortRows(out, Number(sortColumn.value), sortDir.value);
          return out;
        }

        function refreshSortOptions() {
          var parsed = parseCurrent();
          var previous = sortColumn.value;
          while (sortColumn.firstChild) sortColumn.removeChild(sortColumn.firstChild);
          var none = document.createElement('option');
          none.value = '';
          none.textContent = t('dataTableSortNone');
          sortColumn.appendChild(none);
          if (!parsed.error) {
            for (var c = 0; c < parsed.columns.length; c++) {
              var opt = document.createElement('option');
              opt.value = String(c);
              opt.textContent = parsed.columns[c] || t('dataTableColumn', { n: c + 1 });
              sortColumn.appendChild(opt);
            }
          }
          var count = Array.isArray(parsed.columns) ? parsed.columns.length : 0;
          sortColumn.value = previous && Number(previous) < count ? previous : '';
        }

        function clearError() {
          error.hidden = true;
          error.textContent = '';
          paste.removeAttribute('aria-invalid');
          paste.setAttribute('aria-describedby', hint.id);
        }

        function showError(message) {
          error.textContent = message || t('dataTableInvalid');
          error.hidden = false;
          paste.setAttribute('aria-invalid', 'true');
          paste.setAttribute('aria-describedby', hint.id + ' ' + error.id);
        }

        dlg.body.appendChild(kit.field(t('dataTableFileLabel'), file));
        dlg.body.appendChild(kit.field(t('dataTablePasteLabel'), paste));
        dlg.body.appendChild(hint);
        dlg.body.appendChild(error);
        dlg.body.appendChild(kit.field(t('dataTableCaption'), caption));
        dlg.body.appendChild(header.el);
        dlg.body.appendChild(kit.field(t('dataTableFilter'), filter));
        dlg.body.appendChild(kit.field(t('dataTableSort'), sortColumn));
        dlg.body.appendChild(kit.field(t('dataTableSort'), sortDir));
        if (replaceBox) dlg.body.appendChild(replaceBox.el);

        file.addEventListener('change', function () {
          var chosen = file.files && file.files[0];
          if (!chosen) return;
          kit.readTextFile(chosen).then(function (text) {
            paste.value = String(text || '');
            clearError();
            refreshSortOptions();
            kit.focus(paste);
          }, function () {
            showError(t('dataTableFileFailed'));
          });
        });
        paste.addEventListener('input', function () { clearError(); refreshSortOptions(); });
        header.input.addEventListener('change', refreshSortOptions);

        kit.foot(dlg, editing ? t('dataTableUpdate') : t('dataTableInsert'), function () {
          if (!paste.value.trim()) {
            showError(t('dataTableEmpty'));
            kit.focus(paste);
            return;
          }
          var parsed = parseCurrent();
          if (parsed.error) {
            showError(messageFor(parsed));
            kit.focus(paste);
            return;
          }
          parsed = applyControls(parsed);
          var options = { caption: caption.value, header: header.input.checked };
          var table = build(parsed, options);
          if (!table) {
            showError(t('dataTableInvalid'));
            kit.focus(paste);
            return;
          }
          dlg.close();
          place(table, editing || (replaceBox && replaceBox.input.checked ? replaceTarget : null));
        });
        refreshSortOptions();
        kit.focus(paste);
      });

      ed.addCommand({
        name: 'dataTable',
        group: 'insert',
        type: 'button',
        label: 'dataTable',
        icon: 'data-table',
        run: function () {
          var table = tableAtCaret();
          if (table) edit(table);
          else ed.openModal('data-table', { title: 'dataTableTitle' });
        }
      });

      AuroraDocs.dialog.dblclick(ed, '.ad-data-table', edit);

      return {
        parseCSV: parseCSV,
        parseJSON: parseJSON,
        parse: parse,
        build: build,
        insert: insert,
        importText: importText,
        toCSV: toCSV,
        filterRows: filterRows,
        sortRows: sortRows,
        flatten: flatten,
        edit: edit,
        open: function () { ed.openModal('data-table', { title: 'dataTableTitle' }); }
      };
    }
  });
})(window.AuroraDocs);
