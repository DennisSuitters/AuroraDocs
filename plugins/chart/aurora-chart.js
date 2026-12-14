/* Plugin: chart. Draws a bar or line chart from a table, from typed rows or from a pasted CSV
 * file and inserts it as a PNG picture. A picture is used because the sanitiser drops inline SVG, so the chart looks
 * the same in the editor, in a saved page and in an export.
 *
 * Saved markup:
 *   <img class="ad-chart-img" src="data:image/png;base64,..." alt="..." width="640" height="360"
 *        title="{&quot;title&quot;:&quot;Sales&quot;,&quot;type&quot;:&quot;bar&quot;,&quot;rows&quot;:[...]}">
 *
 * The title attribute keeps the data and the type, so a host can read the chart back. The alt
 * text names the type, the title and every value. The dialog can add the numbers as a
 * <table class="ad-chart-data"> in the same block as the picture, so a reader that drops the
 * image still gets the values and one undo removes both.
 *
 * The data box takes a label and a number per line, separated by a tab, a comma or a semicolon,
 * with an optional header row, and the dialog can read a CSV file. The colours are a palette
 * with a colour select, and the alt text can be replaced.
 *
 * Options:
 *   type: 'bar' | 'line'     default chart type
 *   width: 640               width of the inserted picture
 *   height: 360              height of the inserted picture
 *   maxRows: 20              rows the dialog accepts
 *   colors: []               bar and line colours; the default set keeps 4.5:1 against white
 *   alt: ''                  alt text for every new chart; empty names the values
 *
 * The chart button edits the picture it finds at the caret: the dialog opens with the saved
 * type, title, rows and alt text, and confirming replaces that picture where it stands (its
 * data table too, when it has one), so a correction does not leave a second chart behind.
 *
 * Public API (editor.getPlugin('chart')):
 *   fromTable(table)          rows [{ label, value }] from a table
 *   draw(rows, type, title)   { dataUrl, alt } for the rows
 *   insert()                  opens the chart dialog
 *   edit(img)                 opens a chart picture for editing; the one at the caret by default
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      chart: 'Chart', chartType: 'Chart type', chartBar: 'Bar chart', chartLine: 'Line chart',
      chartData: 'Data', chartDataHint: 'One label and one number per line, for example Q1, 120',
      chartTitle: 'Chart title', chartInsert: 'Insert chart', chartEmpty: 'There is no data to draw.',
      chartBadNumber: 'The value for {label} is not a number.',
      chartNoTable: 'Put the caret in a table, or type the data.', chartReadTable: 'Read the table',
      chartRows: 'Use at most {max} rows.', chartInserted: 'Chart inserted',
      chartTable: 'Add the data as a table', chartDataLabel: 'Label', chartDataValue: 'Value',
      chartFailed: 'The chart could not be drawn in this browser.',
      chartCsv: 'Read a CSV file', chartBadFile: 'The file is empty or could not be read.',
      chartAlt: 'Alt text', chartAltHint: 'Leave empty to name the values',
      chartColor: 'Colour', chartPalette: 'Palette', chartBlue: 'Blue', chartTeal: 'Teal',
      chartViolet: 'Violet', chartAmber: 'Amber', chartGreen: 'Green',
      chartEdit: 'Edit chart', chartUpdate: 'Update chart', chartUpdated: 'Chart updated',
      chartNoChart: 'Put the caret on a chart picture.'
    },
    de: {
      chart: 'Diagramm', chartType: 'Diagrammtyp', chartBar: 'Balkendiagramm',
      chartLine: 'Liniendiagramm', chartData: 'Daten',
      chartDataHint: 'Eine Bezeichnung und eine Zahl pro Zeile, zum Beispiel Q1, 120',
      chartTitle: 'Diagrammtitel', chartInsert: 'Diagramm einfügen',
      chartEmpty: 'Es gibt keine Daten zum Zeichnen.',
      chartBadNumber: 'Der Wert für {label} ist keine Zahl.',
      chartNoTable: 'Setzen Sie den Cursor in eine Tabelle oder geben Sie die Daten ein.',
      chartReadTable: 'Tabelle lesen', chartRows: 'Verwenden Sie höchstens {max} Zeilen.',
      chartInserted: 'Diagramm eingefügt', chartTable: 'Daten als Tabelle einfügen',
      chartDataLabel: 'Bezeichnung', chartDataValue: 'Wert',
      chartFailed: 'Das Diagramm konnte in diesem Browser nicht gezeichnet werden.',
      chartCsv: 'CSV-Datei lesen', chartBadFile: 'Die Datei ist leer oder nicht lesbar.',
      chartAlt: 'Alternativtext', chartAltHint: 'Leer lassen: die Werte werden genannt',
      chartColor: 'Farbe', chartPalette: 'Palette', chartBlue: 'Blau', chartTeal: 'Petrol',
      chartViolet: 'Violett', chartAmber: 'Bernstein', chartGreen: 'Grün',
      chartEdit: 'Diagramm bearbeiten', chartUpdate: 'Diagramm aktualisieren',
      chartUpdated: 'Diagramm aktualisiert',
      chartNoChart: 'Setzen Sie den Cursor auf ein Diagrammbild.'
    }
  };

  function number(text) {
    var value = String(text == null ? '' : text).replace(/\s/g, '').replace(',', '.');
    if (!/^-?\d+(?:\.\d+)?$/.test(value)) return NaN;
    return parseFloat(value);
  }

  function fit(text, max) {
    var s = String(text == null ? '' : text);
    return s.length > max ? s.slice(0, Math.max(1, max - 1)) + '…' : s;
  }

  // Each colour is at least 4.5:1 against white, so a bar and its value stay readable
  // (blue 5.2:1, teal 5.0:1, violet 5.7:1, amber 5.0:1, green 5.5:1).
  var COLORS = ['#2563eb', '#0e7490', '#7c3aed', '#b45309', '#047857'];
  var COLOR_NAMES = ['chartBlue', 'chartTeal', 'chartViolet', 'chartAmber', 'chartGreen'];

  AuroraDocs.registerPlugin({
    name: 'chart',
    displayName: 'Chart',
    strings: strings,
    init: function (ed, options) {
      var cfg = Object.assign({ type: 'bar', width: 640, height: 360, maxRows: 20, colors: [], alt: '' },
        options || {});
      var t = function (key, params) { return ed.t(key, params); };
      var seq = 0;

      /** The palette the author asked for, or the default set. */
      function paletteFor(list) {
        var out = [];
        (Array.isArray(list) ? list : []).forEach(function (colour) {
          var hex = String(colour || '').trim();
          if (/^#[0-9a-f]{6}$/i.test(hex)) out.push(hex);
        });
        return out.length ? out : COLORS.slice();
      }

      var colors = paletteFor(cfg.colors);

      /** The table around the caret, or null. */
      function tableAtCaret(editor) {
        var r = editor._currentRange();
        if (!r) return null;
        var node = r.startContainer;
        if (node && node.nodeType === 3) node = node.parentNode;
        var table = node && node.closest ? node.closest('table') : null;
        return table && editor.editable.contains(table) ? table : null;
      }

      /** The chart picture at or around `node`, or null. */
      function chartAt(node) {
        if (!node) return null;
        if (node.nodeType === 3) node = node.parentNode;
        var img = node && node.closest ? node.closest('img.ad-chart-img') : null;
        return img && ed.editable.contains(img) ? img : null;
      }

      /** The chart picture at the caret or inside the selection, or null. */
      function chartAtCaret() {
        var r = ed._currentRange();
        if (!r) return null;
        var found = chartAt(r.startContainer) || chartAt(r.endContainer);
        if (found) return found;
        if (r.collapsed) return null;
        var common = r.commonAncestorContainer;
        if (common && common.nodeType === 3) common = common.parentNode;
        var inside = common && common.nodeType === 1 && common.querySelector
          ? common.querySelector('img.ad-chart-img') : null;
        return inside && ed.editable.contains(inside) ? inside : null;
      }

      /** The saved type, title, rows and alt text of a chart picture, or null when it is not ours. */
      function dataOf(img) {
        var parsed = null;
        try { parsed = JSON.parse(img.getAttribute('title') || 'null'); } catch (e) { parsed = null; }
        if (!parsed || typeof parsed !== 'object'
          || Object.prototype.toString.call(parsed.rows) !== '[object Array]') return null;
        var rows = [];
        parsed.rows.forEach(function (row) {
          if (!row) return;
          var value = number(row.value);
          var label = String(row.label == null ? '' : row.label).trim();
          if (!label || isNaN(value)) return;
          rows.push({ label: label, value: value });
        });
        if (!rows.length) return null;
        return {
          type: parsed.type === 'line' ? 'line' : 'bar',
          title: String(parsed.title == null ? '' : parsed.title),
          rows: rows,
          alt: String(img.getAttribute('alt') || '')
        };
      }

      /** Labels and numbers from the first two cells of each row. A header row is skipped. */
      function fromTable(table) {
        var rows = [];
        if (!table) return rows;
        var trs = table.querySelectorAll('tr');
        Array.prototype.forEach.call(trs, function (tr, index) {
          var cells = tr.children;
          if (cells.length < 2) return;
          if (index === 0 && (cells[0].nodeName === 'TH' || cells[1].nodeName === 'TH')) return;
          var label = String(cells[0].textContent || '').trim();
          var value = number(cells[1].textContent);
          if (!label || isNaN(value)) return;
          rows.push({ label: label, value: value });
        });
        return rows.slice(0, cfg.maxRows);
      }

      /** The cells of one line, with a quoted value kept as one cell. */
      function cellsOf(line, delim) {
        var out = [], cur = '', quoted = false, i, ch;
        for (i = 0; i < line.length; i++) {
          ch = line.charAt(i);
          if (quoted) {
            if (ch === '"') {
              if (line.charAt(i + 1) === '"') { cur += '"'; i += 1; } else quoted = false;
            } else {
              cur += ch;
            }
          } else if (ch === '"') {
            quoted = true;
          } else if (ch === delim) {
            out.push(cur);
            cur = '';
          } else {
            cur += ch;
          }
        }
        out.push(cur);
        return out;
      }

      /** The separator the line uses most: a tab, a comma or a semicolon. */
      function delimiterOf(line) {
        var best = ',', most = 0;
        ['\t', ',', ';'].forEach(function (d) {
          var n = cellsOf(line, d).length - 1;
          if (n > most) { most = n; best = d; }
        });
        return best;
      }

      /**
       * Rows from typed or pasted text: a label and a number per line. A header row is skipped,
       * and a quoted label keeps its commas. Returns { rows, bad } with the first line that failed.
       */
      function fromText(text) {
        var rows = [], bad = null, delim = null;
        var lines = String(text || '').split(/\r?\n/);
        for (var n = 0; n < lines.length; n++) {
          var line = lines[n].trim();
          if (!line) continue;
          if (delim === null) delim = delimiterOf(line);
          var cells = cellsOf(line, delim);
          if (cells.length < 2) { if (!bad) bad = line; continue; }
          var label = String(cells[0] || '').trim();
          var value = number(cells[1]);
          // The first line may be a header such as "Month,Value".
          if (!rows.length && !bad && isNaN(value)) continue;
          if (!label || isNaN(value)) { if (!bad) bad = line; continue; }
          if (rows.length >= cfg.maxRows) break;
          rows.push({ label: label, value: value });
        }
        return { rows: rows, bad: bad };
      }

      function altText(rows, type, title) {
        var parts = rows.map(function (row) { return row.label + ' ' + row.value; });
        var head = (title ? title + '. ' : '') + t(type === 'line' ? 'chartLine' : 'chartBar') + ': ';
        // A very long alt text helps nobody; the first eight values describe the picture.
        if (parts.length > 8) parts = parts.slice(0, 8).concat(['+ ' + (rows.length - 8)]);
        return head + parts.join(', ');
      }

      /** Draws the rows on a canvas at twice the insert size, then returns a PNG data URL. */
      function draw(rows, type, title, chosen) {
        rows = (rows || []).filter(function (row) {
          return row && String(row.label || '').trim() && !isNaN(row.value);
        }).slice(0, cfg.maxRows);
        if (!rows.length) return null;
        var kind = type === 'line' ? 'line' : 'bar';
        var paint = chosen && chosen.length ? chosen : colors;
        var canvas = document.createElement('canvas');
        canvas.width = cfg.width * 2;
        canvas.height = cfg.height * 2;
        var ctx = canvas.getContext && canvas.getContext('2d');
        if (!ctx) return null;

        var W = canvas.width, H = canvas.height;
        var left = 96, right = 56, top = 96, bottom = 128;
        var plotW = W - left - right, plotH = H - top - bottom;
        var values = rows.map(function (row) { return row.value; });
        var max = Math.max.apply(Math, values);
        var min = Math.min.apply(Math, values);
        if (min > 0) min = 0;
        if (max < 0) max = 0;
        if (max === min) max = min + 1;
        var range = max - min;

        function y(value) { return top + plotH * (max - value) / range; }
        var baseline = y(0);

        ctx.textBaseline = 'middle';
        ctx.font = '22px system-ui, -apple-system, Segoe UI, Arial, sans-serif';

        // Grid and its value labels.
        for (var g = 0; g <= 4; g++) {
          var value = min + range * g / 4;
          var gy = y(value);
          ctx.strokeStyle = '#e5e7eb';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(left, gy);
          ctx.lineTo(left + plotW, gy);
          ctx.stroke();
          ctx.fillStyle = '#6b7280';
          ctx.textAlign = 'right';
          ctx.fillText(String(Math.round(value * 100) / 100), left - 16, gy);
        }

        // Axes.
        ctx.strokeStyle = '#9ca3af';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(left, top);
        ctx.lineTo(left, top + plotH);
        ctx.lineTo(left + plotW, top + plotH);
        ctx.stroke();
        if (baseline !== top + plotH) {
          ctx.beginPath();
          ctx.moveTo(left, baseline);
          ctx.lineTo(left + plotW, baseline);
          ctx.stroke();
        }

        if (title) {
          ctx.fillStyle = '#111827';
          ctx.font = 'bold 32px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(fit(title, 56), left + plotW / 2, 48);
          ctx.font = '22px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        }

        var slot = plotW / rows.length;

        if (kind === 'bar') {
          var barW = Math.min(slot * 0.62, 180);
          rows.forEach(function (row, i) {
            var cx = left + slot * i + slot / 2;
            var topY = y(row.value);
            ctx.fillStyle = paint[i % paint.length];
            ctx.fillRect(cx - barW / 2, Math.min(topY, baseline), barW, Math.max(2, Math.abs(topY - baseline)));

            ctx.fillStyle = '#111827';
            ctx.textAlign = 'center';
            var labelY = row.value >= 0 ? topY - 24 : topY + 24;
            if (labelY < top + 14) labelY = top + 14;
            if (labelY > top + plotH - 14) labelY = top + plotH - 14;
            ctx.fillText(String(row.value), cx, labelY);

            ctx.fillStyle = '#374151';
            ctx.fillText(fit(row.label, 18), cx, top + plotH + 36);
          });
        } else {
          var points = rows.map(function (row, i) {
            return { x: left + slot * i + slot / 2, y: y(row.value), row: row };
          });
          ctx.strokeStyle = paint[0];
          ctx.lineWidth = 5;
          ctx.beginPath();
          points.forEach(function (p, i) {
            if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
          });
          ctx.stroke();
          points.forEach(function (p) {
            ctx.fillStyle = paint[0];
            ctx.beginPath();
            ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#111827';
            ctx.textAlign = 'center';
            var ly = p.y - 26;
            if (ly < top + 14) ly = p.y + 26;
            ctx.fillText(String(p.row.value), p.x, ly);
            ctx.fillStyle = '#374151';
            ctx.fillText(fit(p.row.label, 18), p.x, top + plotH + 36);
          });
        }

        var dataUrl = canvas.toDataURL('image/png');
        if (!dataUrl || dataUrl.indexOf('data:image/png') !== 0) return null;
        return { dataUrl: dataUrl, alt: altText(rows, kind, title), rows: rows, type: kind };
      }

      /** The numbers under the picture: one header row and one row per value. */
      function dataTable(rows) {
        var table = document.createElement('table');
        table.className = 'ad-chart-data';
        var head = document.createElement('thead');
        var headRow = document.createElement('tr');
        var names = [t('chartDataLabel'), t('chartDataValue')], i;
        for (i = 0; i < names.length; i++) {
          var th = document.createElement('th');
          th.setAttribute('scope', 'col');
          th.textContent = names[i];
          headRow.appendChild(th);
        }
        head.appendChild(headRow);
        table.appendChild(head);
        var body = document.createElement('tbody');
        for (i = 0; i < rows.length; i++) {
          var row = document.createElement('tr');
          var label = document.createElement('td');
          var value = document.createElement('td');
          label.textContent = rows[i].label;
          value.textContent = String(rows[i].value);
          row.appendChild(label);
          row.appendChild(value);
          body.appendChild(row);
        }
        table.appendChild(body);
        return table;
      }

      /** Writes a drawn chart onto an image: the picture, its alt text and its data. */
      function paint(img, drawn, title, alt) {
        img.setAttribute('src', drawn.dataUrl);
        img.setAttribute('alt', String(alt || '').trim() || drawn.alt);
        img.setAttribute('width', String(cfg.width));
        img.setAttribute('height', String(cfg.height));
        img.setAttribute('title', JSON.stringify({ title: String(title || ''), type: drawn.type, rows: drawn.rows }));
      }

      /**
       * Inserts the drawn picture at the caret, with its data in the title attribute. With
       * `withTable` the picture goes into one block with the data table, so a single undo
       * removes the chart and its numbers together.
       */
      function insertRows(rows, type, title, withTable, chosen, alt) {
        var drawn = draw(rows, type, title, chosen);
        if (!drawn) { ed.notify(t('chartFailed'), 'error'); return false; }
        var img = document.createElement('img');
        img.className = 'ad-chart-img';
        paint(img, drawn, title, alt);
        ed._restoreRange();
        if (withTable) {
          var block = document.createElement('div');
          block.className = 'ad-chart-block';
          block.appendChild(img);
          block.appendChild(dataTable(drawn.rows));
          ed.insertNode(block);
        } else {
          ed.insertNode(img);
        }
        ed.notify(t('chartInserted'), 'ok', 1500);
        return true;
      }

      /**
       * Rewrites an existing chart picture from the rows, in the place it already has. A data
       * table beside it is rebuilt, or removed when the box is cleared, so the numbers never
       * disagree with the picture. One snapshot before the change keeps one undo for the edit.
       */
      function replaceRows(img, rows, type, title, withTable, chosen, alt) {
        var drawn = draw(rows, type, title, chosen);
        if (!drawn) { ed.notify(t('chartFailed'), 'error'); return false; }
        if (ed._pushHistory) ed._pushHistory();
        paint(img, drawn, title, alt);
        var parent = img.parentNode;
        var block = parent && /(^|\s)ad-chart-block(\s|$)/.test(String(parent.className || '')) ? parent : null;
        if (withTable) {
          var table = dataTable(drawn.rows);
          if (block) {
            var old = block.querySelector('table.ad-chart-data');
            if (old) block.replaceChild(table, old);
            else block.appendChild(table);
          } else {
            // A div may not sit in a paragraph, so the block follows the paragraph that held the
            // picture, and that paragraph goes when the picture was all it held.
            block = document.createElement('div');
            block.className = 'ad-chart-block';
            var host = img;
            while (host.parentNode && host.parentNode !== ed.editable) host = host.parentNode;
            ed.editable.insertBefore(block, host.nextSibling);
            block.appendChild(img);
            block.appendChild(table);
            if (host !== img && host.parentNode === ed.editable
              && !String(host.textContent || '').replace(/\s+/g, '')) ed.editable.removeChild(host);
          }
        } else if (block && block.parentNode) {
          var oldTable = block.querySelector('table.ad-chart-data');
          if (oldTable) block.removeChild(oldTable);
          // With no numbers beside it the wrapper carries nothing, so the picture goes back alone.
          block.parentNode.insertBefore(img, block);
          block.parentNode.removeChild(block);
        }
        ed.afterEdit();
        ed.notify(t('chartUpdated'), 'ok', 1500);
        return true;
      }

      ed.registerModal('chart', function (dlg, opts) {
        var kit = AuroraDocs.dialog;
        // A chart picture at the caret is edited where it stands, not added a second time.
        var image = opts && opts.image ? opts.image : null;
        var initial = image ? dataOf(image) : null;
        var table = !image && opts ? opts.table : null;
        var id = 'ad-chart-' + (++seq);
        var wrap = document.createElement('div');

        var type = kit.select([['bar', t('chartBar')], ['line', t('chartLine')]],
          { id: id + '-type' }, initial ? initial.type : (cfg.type === 'line' ? 'line' : 'bar'));

        var title = kit.input('text', initial ? initial.title : '', { id: id + '-title' });

        var data = document.createElement('textarea');
        data.id = id + '-data';
        data.rows = 7;
        data.placeholder = t('chartDataHint');
        data.setAttribute('aria-describedby', id + '-hint');

        var hint = document.createElement('p');
        hint.id = id + '-hint';
        hint.textContent = t('chartRows', { max: cfg.maxRows });

        var error = document.createElement('p');
        error.setAttribute('role', 'alert');
        error.hidden = true;

        /** Reads a table into the data box; `quiet` skips the notice when the dialog opens. */
        function fillFromTable(source, quiet) {
          var rows = source ? fromTable(source) : [];
          if (!rows.length) {
            if (!quiet) ed.notify(t('chartNoTable'), 'error');
            return;
          }
          data.value = rows.map(function (row) { return row.label + ', ' + row.value; }).join('\n');
          error.hidden = true;
        }

        var read = kit.button('secondary', t('chartReadTable'));
        read.addEventListener('click', function () { fillFromTable(table || tableAtCaret(ed)); });

        var tableBox = kit.checkbox(t('chartTable'), false);

        // An alt text the author wrote is kept; one the plugin made up is replaced with the new rows.
        var autoAlt = initial ? altText(initial.rows, initial.type, initial.title) : '';
        var altStart = initial
          ? (initial.alt && initial.alt !== autoAlt ? initial.alt : '')
          : (cfg.alt || '');
        var alt = kit.input('text', altStart, { id: id + '-alt', placeholder: t('chartAltHint') });

        // The first entry keeps the whole palette; the others use one colour for every bar.
        var choices = [['palette', t('chartPalette')]];
        colors.forEach(function (hex, i) {
          choices.push([hex, COLOR_NAMES[i] ? t(COLOR_NAMES[i]) : hex]);
        });
        var colour = kit.select(choices, { id: id + '-colour' }, 'palette');

        var fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = '.csv,text/csv,text/plain';
        fileInput.hidden = true;
        fileInput.setAttribute('aria-label', t('chartCsv'));
        fileInput.addEventListener('change', function () {
          var file = fileInput.files && fileInput.files[0];
          if (!file) return;
          var reader = new FileReader();
          reader.onload = function () {
            data.value = String(reader.result || '');
            error.hidden = true;
          };
          reader.onerror = function () { fail(t('chartBadFile')); };
          reader.readAsText(file);
        });
        var readFile = kit.button('secondary', t('chartCsv'));
        readFile.addEventListener('click', function () { fileInput.click(); });

        wrap.appendChild(kit.field(t('chartType'), type));
        wrap.appendChild(kit.field(t('chartTitle'), title));
        wrap.appendChild(kit.field(t('chartData'), data));
        wrap.appendChild(hint);
        wrap.appendChild(read);
        wrap.appendChild(readFile);
        wrap.appendChild(fileInput);
        wrap.appendChild(kit.field(t('chartAlt'), alt));
        wrap.appendChild(kit.field(t('chartColor'), colour));
        wrap.appendChild(tableBox.el);
        wrap.appendChild(error);
        dlg.body.appendChild(wrap);

        if (table) fillFromTable(table, true);
        if (initial) {
          data.value = initial.rows.map(function (row) { return row.label + ', ' + row.value; }).join('\n');
          tableBox.input.checked = !!(image.parentNode
            && /(^|\s)ad-chart-block(\s|$)/.test(String(image.parentNode.className || ''))
            && image.parentNode.querySelector('table.ad-chart-data'));
        }

        function fail(message) {
          error.textContent = message;
          error.hidden = false;
        }

        kit.foot(dlg, image ? t('chartUpdate') : t('chartInsert'), function () {
          var parsed = fromText(data.value);
          if (parsed.bad) { fail(t('chartBadNumber', { label: parsed.bad })); data.focus(); return; }
          if (!parsed.rows.length) { fail(t('chartEmpty')); data.focus(); return; }
          dlg.close();
          var paint = colour.value === 'palette' ? colors : [colour.value];
          if (image) {
            replaceRows(image, parsed.rows, type.value, title.value.trim(), tableBox.input.checked,
              paint, alt.value);
          } else {
            insertRows(parsed.rows, type.value, title.value.trim(), tableBox.input.checked,
              paint, alt.value);
          }
        });
      });

      ed.addCommand({
        name: 'chart', group: 'insert', type: 'button', label: 'chart', icon: 'chart',
        run: function (editor) {
          var img = chartAtCaret();
          if (img) {
            editor.openModal('chart', { title: 'chartEdit', image: img });
            return;
          }
          editor.openModal('chart', { title: 'chartInsert', table: tableAtCaret(editor) });
        }
      });

      return {
        fromTable: fromTable,
        draw: draw,
        insert: function () { ed.openModal('chart', { title: 'chartInsert', table: tableAtCaret(ed) }); },
        edit: function (img) {
          var target = img || chartAtCaret();
          if (!target) { ed.notify(t('chartNoChart'), 'error'); return false; }
          ed.openModal('chart', { title: 'chartEdit', image: target });
          return true;
        }
      };
    }
  });
})(window.AuroraDocs);
