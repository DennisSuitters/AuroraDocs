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
      dataTablePasteLabel: 'Paste CSV or JSON',
      dataTablePasteHint: 'Paste rows here, or choose a CSV or JSON file below.',
      dataTableFileLabel: 'Choose a CSV or JSON file',
      dataTableCaption: 'Caption (optional)',
      dataTableHeader: 'First row is a header',
      dataTableInsert: 'Insert table',
      dataTableInserted: 'Data table inserted',
      dataTableEmpty: 'Paste CSV or JSON text, or choose a file.',
      dataTableInvalid: 'That text is not a valid CSV or JSON table.',
      dataTableTooMany: 'The table is limited to %1 rows and %2 columns.',
      dataTableFileFailed: 'That file could not be read.'
    },
    de: {
      dataTable: 'Datentabelle',
      dataTableTitle: 'Datentabelle einfügen',
      dataTablePasteLabel: 'CSV oder JSON einfügen',
      dataTablePasteHint: 'Zeilen hier einfügen oder unten eine CSV- oder JSON-Datei wählen.',
      dataTableFileLabel: 'CSV- oder JSON-Datei wählen',
      dataTableCaption: 'Beschriftung (optional)',
      dataTableHeader: 'Erste Zeile ist eine Kopfzeile',
      dataTableInsert: 'Tabelle einfügen',
      dataTableInserted: 'Datentabelle eingefügt',
      dataTableEmpty: 'CSV- oder JSON-Text einfügen oder eine Datei wählen.',
      dataTableInvalid: 'Dieser Text ist keine gültige CSV- oder JSON-Tabelle.',
      dataTableTooMany: 'Die Tabelle ist auf %1 Zeilen und %2 Spalten begrenzt.',
      dataTableFileFailed: 'Diese Datei konnte nicht gelesen werden.'
    }
  };

  function fill(s, a, b) {
    return s.replace('%1', String(a)).replace('%2', String(b));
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

      function build(data, opts) {
        if (!data || data.error || !Array.isArray(data.columns) || !Array.isArray(data.rows)) return null;
        var cfg = config(opts);
        var header = opts && opts.header !== undefined ? !!opts.header : data.header !== false;
        var width = data.columns.length;
        data.rows.forEach(function (cells) { if (cells.length > width) width = cells.length; });
        if (!width && !data.rows.length) return null;
        var table = document.createElement('table');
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
        if (ed._restoreRange) ed._restoreRange();
        ed.insertNode(table);
        ed.afterEdit();
        ed.notify(t('dataTableInserted'), 'ok', 1500);
        return table;
      }

      function importText(text, opts) {
        return insert(text, opts);
      }

      ed.registerModal('data-table', function (dlg) {
        var kit = AuroraDocs.dialog;
        var prefix = 'ad-data-table-' + (++uid);
        var file = document.createElement('input');
        file.type = 'file';
        file.accept = '.csv,.json,text/csv,application/json';
        file.setAttribute('aria-label', t('dataTableFileLabel'));
        var paste = document.createElement('textarea');
        paste.rows = 7;
        paste.setAttribute('placeholder', t('dataTablePasteHint'));
        var hint = kit.hint(t('dataTablePasteHint'));
        hint.id = prefix + '-hint';
        paste.setAttribute('aria-describedby', hint.id);
        var error = document.createElement('p');
        error.className = 'aurora-field-error';
        error.id = prefix + '-error';
        error.setAttribute('role', 'alert');
        error.hidden = true;
        var caption = kit.input('text', '', { placeholder: t('dataTableCaption') });
        var header = kit.checkbox(t('dataTableHeader'), defaults.header);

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

        file.addEventListener('change', function () {
          var chosen = file.files && file.files[0];
          if (!chosen) return;
          chosen.text().then(function (text) {
            paste.value = String(text || '');
            clearError();
            kit.focus(paste);
          }, function () {
            showError(t('dataTableFileFailed'));
          });
        });
        paste.addEventListener('input', clearError);

        kit.foot(dlg, t('dataTableInsert'), function () {
          if (!paste.value.trim()) {
            showError(t('dataTableEmpty'));
            kit.focus(paste);
            return;
          }
          var parsed = parse(paste.value, { header: header.input.checked, delimiter: defaults.delimiter,
            maxRows: defaults.maxRows, maxColumns: defaults.maxColumns, maxCellLength: defaults.maxCellLength });
          if (parsed.error) {
            showError(messageFor(parsed));
            kit.focus(paste);
            return;
          }
          dlg.close();
          insert(parsed, { caption: caption.value, header: header.input.checked });
        });
        kit.focus(paste);
      });

      ed.addCommand({
        name: 'dataTable',
        group: 'insert',
        type: 'button',
        label: 'dataTable',
        icon: 'table',
        run: function () {
          ed.openModal('data-table', { title: 'dataTableTitle' });
        }
      });

      return {
        parseCSV: parseCSV,
        parseJSON: parseJSON,
        parse: parse,
        build: build,
        insert: insert,
        importText: importText,
        open: function () { ed.openModal('data-table', { title: 'dataTableTitle' }); }
      };
    }
  });
})(window.AuroraDocs);
