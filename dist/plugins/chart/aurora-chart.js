/* Plugin: chart. Draws a bar, stacked bar, line, pie, doughnut or scatter chart from a table,
 * typed rows or pasted CSV and inserts it as a PNG picture, because the sanitiser drops inline SVG.
 *
 * Saved markup:
 *   <img class="ad-chart-img" src="data:image/png;base64,..." alt="..." width="640" height="360"
 *        title="{&quot;title&quot;:&quot;Sales&quot;,&quot;type&quot;:&quot;bar&quot;,&quot;rows&quot;:[...]}">
 *
 * The title attribute keeps the data and the type. New charts store labels, one or more series,
 * optional axis titles and the data-label choice; old single-series rows stay readable. The dialog
 * can add the numbers as a <table class="ad-chart-data"> beside the picture, so a reader that drops
 * the image still gets the values. The chart button edits the picture at the caret in place.
 *
 * Options:
 *   type: 'bar' | 'stacked' | 'line' | 'pie' | 'doughnut' | 'scatter'  default chart type
 *   format: 'png' | 'svg'    picture format; SVG data URLs stay sharp when zoomed
 *   dataTable: true          add the data table beside each new chart; false omits it
 *   width: 640               width of the inserted picture
 *   height: 360              height of the inserted picture
 *   maxRows: 20              rows the dialog accepts
 *   colors: []               series colours; the default set keeps 4.5:1 against white
 *   alt: ''                  alt text for every new chart; empty names the values
 *
 * Public API (editor.getPlugin('chart')):
 *   fromTable(table)          rows [{ label, value }] from the first two columns of a table
 *   fromTableSeries(table)    { labels, series } from every numeric column of a table
 *   draw(rows, type, title, colorsOrOptions?)
 *                             { dataUrl, alt, rows, type, format } for rows or chart data;
 *                             colorsOrOptions is a colours array or { colors, format }
 *   insert()                  opens the chart dialog
 *   edit(img)                 opens a chart picture for editing; the one at the caret by default
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      chart: 'Chart', chartType: 'Chart type', chartBar: 'Bar chart', chartLine: 'Line chart',
      chartStacked: 'Stacked bar chart', chartPie: 'Pie chart', chartDoughnut: 'Doughnut chart',
      chartScatter: 'Scatter chart',
      chartData: 'Data', chartDataHint: 'One label and one number per line, for example Q1, 120.',
      chartHintMulti: 'Add more number columns for more series; a header row names them.',
      chartTitle: 'Chart title', chartInsert: 'Insert chart', chartFormat: 'Image format', chartPng: 'PNG', chartSvg: 'SVG (scalable)',
      chartBadNumber: 'The value for {label} is not a number.',
      chartNoTable: 'Put the caret in a table, or type the data.', chartReadTable: 'Read the table',
      chartRows: 'Use at most {max} rows.', chartInserted: 'Chart inserted',
      chartTable: 'Add the data as a table', chartShowValues: 'Show values on the chart',
      chartDataLabel: 'Label', chartDataValue: 'Value', chartSeries: 'Series {n}',
      chartAxisX: 'X axis title or unit', chartAxisY: 'Y axis title or unit',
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
      chartLine: 'Liniendiagramm', chartStacked: 'Gestapeltes Balkendiagramm',
      chartPie: 'Kreisdiagramm', chartDoughnut: 'Ringdiagramm', chartScatter: 'Streudiagramm',
      chartData: 'Daten',
      chartDataHint: 'Eine Bezeichnung und eine Zahl pro Zeile, zum Beispiel Q1, 120.',
      chartHintMulti: 'Weitere Zahlspalten ergeben weitere Reihen; eine Kopfzeile benennt sie.',
      chartTitle: 'Diagrammtitel', chartInsert: 'Diagramm einfügen', chartFormat: 'Bildformat', chartPng: 'PNG', chartSvg: 'SVG (skalierbar)',
      chartBadNumber: 'Der Wert für {label} ist keine Zahl.',
      chartNoTable: 'Setzen Sie den Cursor in eine Tabelle oder geben Sie die Daten ein.',
      chartReadTable: 'Tabelle lesen', chartRows: 'Verwenden Sie höchstens {max} Zeilen.',
      chartInserted: 'Diagramm eingefügt', chartTable: 'Daten als Tabelle einfügen',
      chartShowValues: 'Werte im Diagramm zeigen',
      chartDataLabel: 'Bezeichnung', chartDataValue: 'Wert', chartSeries: 'Reihe {n}',
      chartAxisX: 'X-Achsentitel oder Einheit', chartAxisY: 'Y-Achsentitel oder Einheit',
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

  var TYPES = ['bar', 'stacked', 'line', 'pie', 'doughnut', 'scatter'];
  var TYPE_LABEL = {
    bar: 'chartBar', stacked: 'chartStacked', line: 'chartLine',
    pie: 'chartPie', doughnut: 'chartDoughnut', scatter: 'chartScatter'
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

  function normaliseType(value) {
    var type = String(value == null ? '' : value).trim().toLowerCase();
    return TYPES.indexOf(type) >= 0 ? type : 'bar';
  }

  function normaliseFormat(value) {
    return String(value == null ? '' : value).trim().toLowerCase() === 'svg' ? 'svg' : 'png';
  }

  function base64Utf8(text) {
    var bytes;
    if (typeof TextEncoder !== 'undefined') bytes = new TextEncoder().encode(text);
    else {
      var raw = unescape(encodeURIComponent(text));
      bytes = [];
      for (var i = 0; i < raw.length; i++) bytes.push(raw.charCodeAt(i));
    }
    var bin = '';
    for (var j = 0; j < bytes.length; j++) bin += String.fromCharCode(bytes[j]);
    return btoa(bin);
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
      var cfg = Object.assign({ type: 'bar', format: 'png', dataTable: true, width: 640, height: 360,
        maxRows: 20, colors: [], alt: '' }, options || {});
      cfg.format = normaliseFormat(cfg.format);
      cfg.dataTable = cfg.dataTable !== false;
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
        return r ? AuroraDocs.dialog.at(editor.editable, 'table', r.startContainer) : null;
      }

      /** The chart picture at or around `node`, or null. */
      function chartAt(node) {
        return AuroraDocs.dialog.at(ed.editable, 'img.ad-chart-img', node);
      }

      /** The chart picture at the caret or inside the selection, or null. */
      function chartAtCaret() {
        return AuroraDocs.dialog.atCaret(ed, 'img.ad-chart-img');
      }

      function singleRows(labels, series) {
        var values = series.length ? series[0].values : [];
        return labels.map(function (label, i) { return { label: label, value: values[i] }; });
      }

      /** The saved type, title, labels, series and alt text of a chart picture, or null. */
      function dataOf(img) {
        var parsed = null;
        try { parsed = JSON.parse(img.getAttribute('title') || 'null'); } catch (e) { parsed = null; }
        if (!parsed || typeof parsed !== 'object') return null;
        var labels = [], series = [], rows = [];
        if (Array.isArray(parsed.labels) && Array.isArray(parsed.series)) {
          labels = parsed.labels.slice(0, cfg.maxRows).map(function (label) {
            return AuroraDocs.dialog.trim(label);
          });
          if (!labels.length || labels.some(function (label) { return !label; })) return null;
          parsed.series.forEach(function (entry, index) {
            if (!entry || typeof entry !== 'object' || !Array.isArray(entry.values)) return;
            var values = [];
            for (var i = 0; i < labels.length; i++) {
              var value = number(entry.values[i]);
              if (isNaN(value)) return;
              values.push(value);
            }
            if (!values.length) return;
            series.push({ name: AuroraDocs.dialog.trim(entry.name) || t('chartSeries', { n: index + 1 }), values: values });
          });
          if (!series.length) return null;
          rows = singleRows(labels, series);
        } else if (Array.isArray(parsed.rows)) {
          parsed.rows.forEach(function (row) {
            if (!row) return;
            var value = number(row.value);
            var label = AuroraDocs.dialog.trim(row.label);
            if (!label || isNaN(value) || labels.length >= cfg.maxRows) return;
            labels.push(label);
            rows.push({ label: label, value: value });
          });
          if (!rows.length) return null;
          series.push({ name: t('chartDataValue'), values: rows.map(function (row) { return row.value; }) });
        } else {
          return null;
        }
        return {
          type: normaliseType(parsed.type),
          title: String(parsed.title == null ? '' : parsed.title),
          labels: labels,
          series: series,
          rows: rows,
          xTitle: String(parsed.xTitle == null ? '' : parsed.xTitle),
          yTitle: String(parsed.yTitle == null ? '' : parsed.yTitle),
          dataLabels: parsed.dataLabels !== false,
          format: normaliseFormat(parsed.format),
          alt: String(img.getAttribute('alt') || '')
        };
      }

      /** Labels and numbers from the first two cells of each row. A header row is skipped. */
      function fromTable(table) {
        var data = fromTableSeries(table);
        return singleRows(data.labels, data.series);
      }

      /** Labels and every numeric column from a table; the first row names the series when it is a header. */
      function fromTableSeries(table) {
        var labels = [], raw = [], headers = [], width = 0;
        if (!table) return { labels: labels, series: [] };
        var trs = table.querySelectorAll('tr');
        Array.prototype.forEach.call(trs, function (tr, index) {
          var cells = tr.children;
          if (cells.length < 2) return;
          var name = String(cells[0].textContent || '').trim();
          if (!name) return;
          var values = [];
          for (var c = 1; c < cells.length; c++) values.push(number(cells[c].textContent));
          var isHeader = index === 0 && (cells[0].nodeName === 'TH' || cells[1].nodeName === 'TH'
            || /[a-zA-Z]/.test(String(cells[1].textContent || '')) && isNaN(values[0]));
          if (isHeader) {
            for (var h = 1; h < cells.length; h++) headers[h - 1] = String(cells[h].textContent || '').trim();
            return;
          }
          if (!values.length || values.some(function (v) { return isNaN(v); })) return;
          if (raw.length >= cfg.maxRows) return;
          labels.push(name);
          raw.push(values);
          if (values.length > width) width = values.length;
        });
        if (!labels.length || !width) return { labels: [], series: [] };
        var series = [];
        for (var s = 0; s < width; s++) {
          series.push({
            name: headers[s] || t('chartSeries', { n: s + 1 }),
            values: raw.map(function (row) { return row[s] === undefined ? 0 : row[s]; })
          });
        }
        return { labels: labels, series: series };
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

      /** Parses a label plus one or more number columns per line; the first non-numeric row names the series. */
      function fromText(text) {
        var raw = [], headers = null, bad = false, badLabel = '', delim = null;
        var lines = String(text || '').split(/\r?\n/);
        for (var n = 0; n < lines.length; n++) {
          var line = lines[n].trim();
          if (!line) continue;
          if (delim === null) delim = delimiterOf(line);
          var cells = cellsOf(line, delim);
          var label = String(cells[0] || '').trim();
          if (cells.length < 2 || !label) { bad = true; continue; }
          var values = [];
          for (var c = 1; c < cells.length; c++) values.push(number(cells[c]));
          // The first line may be a header such as "Month,Value" or "Month,Sales,Costs".
          if (!raw.length && !bad && values.some(function (v) { return isNaN(v); })) {
            headers = cells.slice(1).map(function (cell) { return String(cell || '').trim(); });
            continue;
          }
          if (values.some(function (v) { return isNaN(v); })) {
            if (!bad) { bad = true; badLabel = label; }
            continue;
          }
          if (raw.length >= cfg.maxRows) break;
          raw.push({ label: label, values: values });
        }
        if (bad) return { labels: [], series: [], rows: [], bad: true, badLabel: badLabel };
        if (!raw.length) return { labels: [], series: [], rows: [], bad: false, badLabel: '' };
        var width = 0;
        raw.forEach(function (row) { if (row.values.length > width) width = row.values.length; });
        var labels = raw.map(function (row) { return row.label; });
        var series = [];
        for (var s = 0; s < width; s++) {
          series.push({
            name: headers && headers[s] ? headers[s] : t('chartSeries', { n: s + 1 }),
            values: raw.map(function (row) { return row.values[s] === undefined ? 0 : row.values[s]; })
          });
        }
        return { labels: labels, series: series, rows: singleRows(labels, series), bad: false, badLabel: '' };
      }

      /** A cell for the editable data box; quotes keep commas and quotes inside a label or name. */
      function textCell(value) {
        var s = String(value == null ? '' : value);
        return /[",\t;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }

      /** Turns chart data back into editable lines; one series stays header-free like the old format. */
      function serialiseData(data) {
        var labels = data.labels || [], series = data.series || [];
        if (series.length === 1) {
          return labels.map(function (label, i) { return textCell(label) + ', ' + series[0].values[i]; }).join('\n');
        }
        var lines = [];
        lines.push([t('chartDataLabel')].concat(series.map(function (entry) { return textCell(entry.name); })).join(', '));
        labels.forEach(function (label, i) {
          lines.push([textCell(label)].concat(series.map(function (entry) { return entry.values[i]; })).join(', '));
        });
        return lines.join('\n');
      }

      function altText(data) {
        var labels = data.labels || [], series = data.series || [];
        var head = (data.title ? data.title + '. ' : '') + t(TYPE_LABEL[normaliseType(data.type)]) + ': ';
        var parts;
        if (series.length <= 1) {
          parts = labels.map(function (label, i) { return label + ' ' + (series[0] ? series[0].values[i] : ''); });
        } else {
          parts = series.map(function (entry) {
            return entry.name + ' ' + labels.map(function (label, i) { return label + ' ' + entry.values[i]; }).join(', ');
          });
        }
        // A very long alt text helps nobody; the first eight values describe the picture.
        if (parts.length > 8) parts = parts.slice(0, 8).concat(['+ ' + (parts.length - 8)]);
        return head + parts.join(', ');
      }

      function cleanData(input, type, title, format) {
        var fmt = normaliseFormat(input && !Array.isArray(input) && input.format !== undefined
          ? input.format : (format !== undefined ? format : cfg.format));
        if (Array.isArray(input)) {
          var rows = input.filter(function (row) {
            return row && String(row.label || '').trim() && !isNaN(row.value);
          }).slice(0, cfg.maxRows);
          if (!rows.length) return null;
          var labels = rows.map(function (row) { return String(row.label).trim(); });
          return {
            type: normaliseType(type), title: String(title || ''), labels: labels,
            series: [{ name: t('chartDataValue'), values: rows.map(function (row) { return Number(row.value); }) }],
            rows: rows, xTitle: '', yTitle: '', dataLabels: true, format: fmt
          };
        }
        if (!input || typeof input !== 'object' || !Array.isArray(input.labels) || !Array.isArray(input.series)) return null;
        var cleanLabels = [], cleanSeries = [];
        cleanLabels = input.labels.slice(0, cfg.maxRows).map(function (label) {
          return String(label == null ? '' : label).trim();
        });
        if (!cleanLabels.length || cleanLabels.some(function (label) { return !label; })) return null;
        input.series.forEach(function (entry, index) {
          if (!entry || !Array.isArray(entry.values) || !cleanLabels.length) return;
          var values = [];
          for (var i = 0; i < cleanLabels.length; i++) {
            var value = number(entry.values[i]);
            if (isNaN(value)) return;
            values.push(value);
          }
          cleanSeries.push({
            name: String(entry.name == null ? '' : entry.name).trim() || t('chartSeries', { n: index + 1 }),
            values: values
          });
        });
        if (!cleanLabels.length || !cleanSeries.length) return null;
        return {
          type: normaliseType(input.type !== undefined ? input.type : type),
          title: String(input.title !== undefined ? input.title : (title || '')),
          labels: cleanLabels, series: cleanSeries, rows: singleRows(cleanLabels, cleanSeries),
          xTitle: String(input.xTitle == null ? '' : input.xTitle).trim(),
          yTitle: String(input.yTitle == null ? '' : input.yTitle).trim(),
          dataLabels: input.dataLabels !== false,
          format: fmt
        };
      }

      /**
       * A small canvas 2D lookalike that records the calls the chart drawing makes as SVG
       * elements. The chart geometry is shared with the canvas path, so both formats match.
       * `measureCtx` is the real canvas context, used only for text widths in the legend.
       */
      function svgContext(measureCtx) {
        var parts = [];
        var path = [];
        function num(value) { return Math.round(value * 100) / 100; }
        function fontAttrs() {
          var m = /^(bold\s+)?(\d+(?:\.\d+)?)px\s+(.*)$/i.exec(String(ctx.font || ''));
          return { weight: m && m[1] ? 'bold' : 'normal', size: m ? m[2] : '22', family: m ? m[3] : 'sans-serif' };
        }
        function textAttrs(x, y) {
          var f = fontAttrs();
          var anchor = ctx.textAlign === 'center' ? 'middle' : ctx.textAlign === 'right' ? 'end' : 'start';
          return 'x="' + num(x) + '" y="' + num(y) + '" text-anchor="' + anchor + '"'
            + ' fill="' + AuroraDocs.escapeText(ctx.fillStyle) + '" font-family="' + AuroraDocs.escapeText(f.family) + '"'
            + ' font-size="' + f.size + '" font-weight="' + f.weight + '"'
            + (ctx.textBaseline === 'middle' ? ' dominant-baseline="central"' : '');
        }
        var ctx = {
          fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1,
          font: '22px sans-serif', textAlign: 'start', textBaseline: 'alphabetic',
          beginPath: function () { path = []; },
          moveTo: function (x, y) { path.push('M ' + num(x) + ' ' + num(y)); },
          lineTo: function (x, y) { path.push('L ' + num(x) + ' ' + num(y)); },
          closePath: function () { path.push('Z'); },
          arc: function (cx, cy, r, start, end) {
            var span = end - start;
            if (span < 0) span = 0;
            var sx = cx + r * Math.cos(start), sy = cy + r * Math.sin(start);
            if (!path.length) path.push('M ' + num(sx) + ' ' + num(sy));
            else path.push('L ' + num(sx) + ' ' + num(sy));
            if (span >= Math.PI * 2 - 1e-6) {
              var mx = cx + r * Math.cos(start + Math.PI), my = cy + r * Math.sin(start + Math.PI);
              path.push('A ' + num(r) + ' ' + num(r) + ' 0 0 1 ' + num(mx) + ' ' + num(my));
              path.push('A ' + num(r) + ' ' + num(r) + ' 0 0 1 ' + num(sx) + ' ' + num(sy));
            } else {
              var ex = cx + r * Math.cos(end), ey = cy + r * Math.sin(end);
              path.push('A ' + num(r) + ' ' + num(r) + ' 0 ' + (span > Math.PI ? 1 : 0) + ' 1 '
                + num(ex) + ' ' + num(ey));
            }
          },
          fillRect: function (x, y, w, h) {
            if (w < 0) { x += w; w = -w; }
            if (h < 0) { y += h; h = -h; }
            parts.push('<rect x="' + num(x) + '" y="' + num(y) + '" width="' + num(w) + '" height="' + num(h)
              + '" fill="' + AuroraDocs.escapeText(ctx.fillStyle) + '"/>');
          },
          fill: function () {
            if (!path.length) return;
            parts.push('<path d="' + path.join(' ') + '" fill="' + AuroraDocs.escapeText(ctx.fillStyle) + '" stroke="none"/>');
          },
          stroke: function () {
            if (!path.length) return;
            parts.push('<path d="' + path.join(' ') + '" fill="none" stroke="' + AuroraDocs.escapeText(ctx.strokeStyle)
              + '" stroke-width="' + num(Number(ctx.lineWidth) || 1)
              + '" stroke-linecap="round" stroke-linejoin="round"/>');
          },
          fillText: function (text, x, y) {
            parts.push('<text ' + textAttrs(x, y) + '>' + AuroraDocs.escapeText(text) + '</text>');
          },
          measureText: function (text) {
            if (measureCtx && measureCtx.measureText) return measureCtx.measureText(text);
            return { width: String(text == null ? '' : text).length * 12 };
          }
        };
        return { ctx: ctx, parts: parts };
      }

      /** Draws a chart at twice the insert size; returns a PNG or SVG data URL. */
      function drawData(input, chosen, type, title, format) {
        var data = cleanData(input, type, title, format);
        if (!data) return null;
        var kind = data.type;
        var fmt = data.format;
        var labels = data.labels, series = data.series;
        var paint = chosen && chosen.length ? chosen : colors;
        var canvas = document.createElement('canvas');
        canvas.width = cfg.width * 2;
        canvas.height = cfg.height * 2;
        var realCtx = canvas.getContext && canvas.getContext('2d');
        var svg = null;
        var ctx = realCtx;
        if (fmt === 'svg') {
          svg = svgContext(realCtx);
          ctx = svg.ctx;
        } else if (!ctx) {
          return null;
        }

        var W = cfg.width * 2, H = cfg.height * 2;
        ctx.textBaseline = 'middle';
        ctx.font = '22px system-ui, -apple-system, Segoe UI, Arial, sans-serif';

        var titleY = 46;
        if (data.title) {
          ctx.fillStyle = '#111827';
          ctx.font = 'bold 32px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(fit(data.title, 56), W / 2, titleY);
          ctx.font = '22px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        }

        function drawLegend(top, list, offset) {
          list = list || series;
          offset = offset || 0;
          if (list.length < 2) return;
          var x = 96;
          list.forEach(function (entry, i) {
            ctx.fillStyle = paint[(offset + i) % paint.length];
            ctx.fillRect(x, top - 10, 22, 20);
            ctx.fillStyle = '#374151';
            ctx.textAlign = 'left';
            ctx.fillText(fit(entry.name, 22), x + 30, top);
            x += 30 + ctx.measureText(fit(entry.name, 22)).width + 28;
          });
        }

        if (kind === 'pie' || kind === 'doughnut') {
          var totals = series.map(function (entry) {
            return entry.values.reduce(function (sum, v) { return sum + Math.max(0, v); }, 0);
          });
          if (!totals.some(function (v) { return v > 0; })) return null;
          var singleSeries = series.length === 1;
          var labelRows = labels.length <= 7 ? labels.length : 0;
          var pieTop = 118;
          var pieBottom = H - (labelRows ? 28 + labelRows * 22 : 28);
          var pieCell = (W - 80) / series.length;
          var pieRadius = singleSeries ? Math.min(W, H) * 0.3
            : Math.min(pieCell * 0.42, (pieBottom - pieTop) * 0.42);
          var pieCy = singleSeries ? H / 2 + 22 : (pieTop + pieBottom) / 2;
          ctx.textAlign = 'center';
          series.forEach(function (entry, s) {
            var values = entry.values.map(function (v) { return Math.max(0, v); });
            var total = totals[s];
            if (!total) return;
            var cx = singleSeries ? W / 2 : 40 + pieCell * (s + 0.5);
            var angle = -Math.PI / 2;
            values.forEach(function (value, i) {
              var slice = (value / total) * Math.PI * 2;
              ctx.beginPath();
              ctx.moveTo(cx, pieCy);
              ctx.arc(cx, pieCy, pieRadius, angle, angle + slice);
              ctx.closePath();
              ctx.fillStyle = paint[i % paint.length];
              ctx.fill();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 3;
              ctx.stroke();
              var mid = angle + slice / 2;
              var lx = cx + Math.cos(mid) * pieRadius * 0.66;
              var ly = pieCy + Math.sin(mid) * pieRadius * 0.66;
              if (data.dataLabels && slice > 0.2) {
                ctx.fillStyle = '#ffffff';
                ctx.fillText(String(Math.round(value * 100) / 100), lx, ly);
              }
              angle += slice;
            });
            if (kind === 'doughnut') {
              ctx.beginPath();
              ctx.arc(cx, pieCy, pieRadius * 0.55, 0, Math.PI * 2);
              ctx.fillStyle = '#ffffff';
              ctx.fill();
            }
            if (!singleSeries) {
              ctx.fillStyle = '#374151';
              ctx.textAlign = 'center';
              ctx.fillText(fit(entry.name, 24), cx, pieCy + pieRadius + 34);
            }
          });
          if (labelRows) {
            ctx.fillStyle = '#374151';
            ctx.font = '20px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            labels.forEach(function (label, i) {
              var y = H - 28 - (labels.length - 1 - i) * 22;
              ctx.textAlign = 'left';
              ctx.fillText(fit(String(i + 1) + '. ' + label, 36), 34, y);
            });
          }
        } else if (kind === 'scatter') {
          // One series plots y against its row index; two series keep the x/y meaning; more
          // series share the first series as x and plot every later series as its own y series.
          var ySeries = series.length > 2 ? series.slice(1) : series.length > 1 ? [series[1]] : [series[0]];
          var legendList = series.length > 2 ? ySeries : series;
          var legendOffset = series.length > 2 ? 1 : 0;
          var yOffset = series.length > 1 ? 1 : 0;
          var xs = series.length > 1 ? series[0].values : labels.map(function (label, i) { return i + 1; });
          var allY = [];
          ySeries.forEach(function (entry) { allY = allY.concat(entry.values); });
          var left = 108, right = 64, top = series.length > 1 ? 142 : 108, bottom = 128;
          var plotW = W - left - right, plotH = H - top - bottom;
          var xMin = Math.min.apply(Math, xs), xMax = Math.max.apply(Math, xs);
          var yMin = Math.min.apply(Math, allY), yMax = Math.max.apply(Math, allY);
          if (xMin === xMax) { xMin -= 1; xMax += 1; }
          if (yMin > 0) yMin = 0;
          if (yMax < 0) yMax = 0;
          if (yMin === yMax) yMax = yMin + 1;
          var xScale = function (v) { return left + ((v - xMin) / (xMax - xMin)) * plotW; };
          var yScale = function (v) { return top + ((yMax - v) / (yMax - yMin)) * plotH; };
          drawLegend(86, legendList, legendOffset);
          for (var g = 0; g <= 4; g++) {
            var yv = yMin + (yMax - yMin) * g / 4;
            var gy = yScale(yv);
            ctx.strokeStyle = '#e5e7eb';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(left, gy);
            ctx.lineTo(left + plotW, gy);
            ctx.stroke();
            ctx.fillStyle = '#6b7280';
            ctx.textAlign = 'right';
            ctx.fillText(String(Math.round(yv * 100) / 100), left - 16, gy);
          }
          ctx.strokeStyle = '#9ca3af';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(left, top);
          ctx.lineTo(left, top + plotH);
          ctx.lineTo(left + plotW, top + plotH);
          ctx.stroke();
          ySeries.forEach(function (entry, s) {
            var colour = paint[(yOffset + s) % paint.length];
            xs.forEach(function (x, i) {
              var yValue = entry.values[i];
              var px = xScale(x), py = yScale(yValue);
              ctx.fillStyle = colour;
              ctx.beginPath();
              ctx.arc(px, py, 10, 0, Math.PI * 2);
              ctx.fill();
              if (data.dataLabels) {
                ctx.fillStyle = '#111827';
                ctx.textAlign = 'center';
                var pointText = (ySeries.length > 1 ? entry.name + ': ' : '')
                  + labels[i] + ' (' + x + ', ' + yValue + ')';
                ctx.fillText(fit(pointText, 24), px, Math.max(top + 14, py - 26));
              }
            });
          });
          if (data.yTitle) {
            ctx.fillStyle = '#374151';
            ctx.textAlign = 'left';
            ctx.fillText(fit(data.yTitle, 32), left, top - 34);
          }
          if (data.xTitle) {
            ctx.fillStyle = '#374151';
            ctx.textAlign = 'center';
            ctx.fillText(fit(data.xTitle, 48), left + plotW / 2, top + plotH + 70);
          }
        } else {
          var all = [];
          series.forEach(function (entry) { all = all.concat(entry.values); });
          if (kind === 'stacked') {
            var sumsPos = [], sumsNeg = [];
            labels.forEach(function (label, i) {
              var p = 0, n = 0;
              series.forEach(function (entry) {
                if (entry.values[i] >= 0) p += entry.values[i]; else n += entry.values[i];
              });
              sumsPos.push(p); sumsNeg.push(n);
            });
            all = sumsPos.concat(sumsNeg);
          }
          var max = Math.max.apply(Math, all), min = Math.min.apply(Math, all);
          if (min > 0) min = 0;
          if (max < 0) max = 0;
          if (max === min) max = min + 1;
          var range = max - min;
          var left2 = 106, right2 = 64, top2 = series.length > 1 ? 142 : 108, bottom2 = 132;
          var plotW2 = W - left2 - right2, plotH2 = H - top2 - bottom2;
          var yScale2 = function (value) { return top2 + plotH2 * (max - value) / range; };
          var baseline = yScale2(0);
          drawLegend(86);
          for (var gg = 0; gg <= 4; gg++) {
            var valueG = min + range * gg / 4;
            var gy2 = yScale2(valueG);
            ctx.strokeStyle = '#e5e7eb';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(left2, gy2);
            ctx.lineTo(left2 + plotW2, gy2);
            ctx.stroke();
            ctx.fillStyle = '#6b7280';
            ctx.textAlign = 'right';
            ctx.fillText(String(Math.round(valueG * 100) / 100), left2 - 16, gy2);
          }
          ctx.strokeStyle = '#9ca3af';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(left2, top2);
          ctx.lineTo(left2, top2 + plotH2);
          ctx.lineTo(left2 + plotW2, top2 + plotH2);
          ctx.stroke();
          if (baseline !== top2 + plotH2) {
            ctx.beginPath();
            ctx.moveTo(left2, baseline);
            ctx.lineTo(left2 + plotW2, baseline);
            ctx.stroke();
          }
          var slot = plotW2 / labels.length;
          if (kind === 'bar' || kind === 'stacked') {
            labels.forEach(function (label, i) {
              var cx = left2 + slot * i + slot / 2;
              if (kind === 'stacked') {
                var pos = 0, neg = 0;
                series.forEach(function (entry, s) {
                  var value = entry.values[i];
                  if (value >= 0) {
                    var topY = yScale2(pos + value), bottomY = yScale2(pos);
                    ctx.fillStyle = paint[s % paint.length];
                    ctx.fillRect(cx - slot * 0.31, Math.min(topY, bottomY), slot * 0.62, Math.max(2, Math.abs(topY - bottomY)));
                    if (data.dataLabels && Math.abs(topY - bottomY) > 22) {
                      ctx.fillStyle = '#ffffff';
                      ctx.textAlign = 'center';
                      ctx.fillText(String(value), cx, (topY + bottomY) / 2);
                    }
                    pos += value;
                  } else {
                    var topN = yScale2(neg), bottomN = yScale2(neg + value);
                    ctx.fillStyle = paint[s % paint.length];
                    ctx.fillRect(cx - slot * 0.31, Math.min(topN, bottomN), slot * 0.62, Math.max(2, Math.abs(topN - bottomN)));
                    neg += value;
                  }
                });
              } else {
                var groupW = slot * 0.72;
                var barW = Math.max(3, groupW / series.length);
                series.forEach(function (entry, s) {
                  var value = entry.values[i];
                  var topY = yScale2(value);
                  var bx = cx - groupW / 2 + s * barW;
                  ctx.fillStyle = paint[s % paint.length];
                  ctx.fillRect(bx, Math.min(topY, baseline), Math.max(2, barW - 2), Math.max(2, Math.abs(topY - baseline)));
                  if (data.dataLabels) {
                    ctx.fillStyle = '#111827';
                    ctx.textAlign = 'center';
                    var labelY = value >= 0 ? topY - 22 : topY + 22;
                    if (labelY < top2 + 12) labelY = top2 + 12;
                    if (labelY > top2 + plotH2 - 12) labelY = top2 + plotH2 - 12;
                    ctx.fillText(String(value), bx + barW / 2, labelY);
                  }
                });
              }
              ctx.fillStyle = '#374151';
              ctx.textAlign = 'center';
              ctx.fillText(fit(label, 18), cx, top2 + plotH2 + 38);
            });
          } else {
            series.forEach(function (entry, s) {
              var points = labels.map(function (label, i) {
                return { x: left2 + slot * i + slot / 2, y: yScale2(entry.values[i]), value: entry.values[i], label: label };
              });
              ctx.strokeStyle = paint[s % paint.length];
              ctx.lineWidth = 5;
              ctx.beginPath();
              points.forEach(function (point, i) {
                if (i === 0) ctx.moveTo(point.x, point.y); else ctx.lineTo(point.x, point.y);
              });
              ctx.stroke();
              points.forEach(function (point) {
                ctx.fillStyle = paint[s % paint.length];
                ctx.beginPath();
                ctx.arc(point.x, point.y, 8, 0, Math.PI * 2);
                ctx.fill();
                if (data.dataLabels) {
                  ctx.fillStyle = '#111827';
                  ctx.textAlign = 'center';
                  var ly = point.y - 26;
                  if (ly < top2 + 14) ly = point.y + 26;
                  ctx.fillText(String(point.value), point.x, ly);
                }
              });
            });
            labels.forEach(function (label, i) {
              ctx.fillStyle = '#374151';
              ctx.textAlign = 'center';
              ctx.fillText(fit(label, 18), left2 + slot * i + slot / 2, top2 + plotH2 + 38);
            });
          }
          if (data.yTitle) {
            ctx.fillStyle = '#374151';
            ctx.textAlign = 'left';
            ctx.fillText(fit(data.yTitle, 32), left2, top2 - 34);
          }
          if (data.xTitle) {
            ctx.fillStyle = '#374151';
            ctx.textAlign = 'center';
            ctx.fillText(fit(data.xTitle, 48), left2 + plotW2 / 2, top2 + plotH2 + 72);
          }
        }

        var dataUrl;
        if (fmt === 'svg') {
          var svgTitle = AuroraDocs.escapeText(String(data.title || altText(data)));
          var markup = '<svg xmlns="http://www.w3.org/2000/svg" width="' + cfg.width + '" height="' + cfg.height
            + '" viewBox="0 0 ' + W + ' ' + H + '" role="img"><title>' + svgTitle + '</title>' + svg.parts.join('') + '</svg>';
          dataUrl = 'data:image/svg+xml;base64,' + base64Utf8(markup);
          if (dataUrl.indexOf('data:image/svg+xml;base64,') !== 0) return null;
        } else {
          dataUrl = canvas.toDataURL('image/png');
          if (!dataUrl || dataUrl.indexOf('data:image/png') !== 0) return null;
        }
        return {
          dataUrl: dataUrl, format: fmt, alt: altText(data), rows: data.rows, labels: data.labels,
          series: data.series, title: data.title, type: kind,
          xTitle: data.xTitle, yTitle: data.yTitle, dataLabels: data.dataLabels
        };
      }

      /** Public draw helper; accepts old rows or chart data. */
      function draw(input, type, title, chosen, format) {
        var paint = null, fmt = format;
        if (chosen && typeof chosen === 'object' && !Array.isArray(chosen)) {
          paint = chosen.colors;
          if (chosen.format !== undefined) fmt = chosen.format;
        } else if (chosen) {
          paint = chosen;
        }
        if (Array.isArray(input)) return drawData(input, paint, type, title, fmt);
        return drawData(input, paint, undefined, undefined, fmt);
      }

      /** The numbers under the picture: old two-column layout for one series, one column per series for many. */
      function dataTable(drawn) {
        var table = document.createElement('table');
        table.className = 'ad-chart-data';
        var head = document.createElement('thead');
        var headRow = document.createElement('tr');
        var single = drawn.series.length === 1;
        var names = single ? [t('chartDataLabel'), t('chartDataValue')]
          : [t('chartDataLabel')].concat(drawn.series.map(function (entry) { return entry.name; }));
        names.forEach(function (name) {
          var th = document.createElement('th');
          th.setAttribute('scope', 'col');
          th.textContent = name;
          headRow.appendChild(th);
        });
        head.appendChild(headRow);
        table.appendChild(head);
        var body = document.createElement('tbody');
        drawn.labels.forEach(function (label, i) {
          var row = document.createElement('tr');
          var labelCell = document.createElement('td');
          labelCell.textContent = label;
          row.appendChild(labelCell);
          if (single) {
            var value = document.createElement('td');
            value.textContent = String(drawn.series[0].values[i]);
            row.appendChild(value);
          } else {
            drawn.series.forEach(function (entry) {
              var cell = document.createElement('td');
              cell.textContent = String(entry.values[i]);
              row.appendChild(cell);
            });
          }
          body.appendChild(row);
        });
        table.appendChild(body);
        return table;
      }

      /** Writes a drawn chart onto an image: the picture, its alt text and its data. */
      function paint(img, drawn, alt) {
        img.setAttribute('src', drawn.dataUrl);
        img.setAttribute('alt', String(alt || '').trim() || drawn.alt);
        img.setAttribute('width', String(cfg.width));
        img.setAttribute('height', String(cfg.height));
        var payload = {
          title: drawn.title, type: drawn.type, labels: drawn.labels, series: drawn.series,
          xTitle: drawn.xTitle, yTitle: drawn.yTitle, dataLabels: drawn.dataLabels,
          format: drawn.format || cfg.format
        };
        if (drawn.series.length === 1) {
          payload.rows = drawn.labels.map(function (label, i) {
            return { label: label, value: drawn.series[0].values[i] };
          });
        }
        img.setAttribute('title', JSON.stringify(payload));
      }

      /**
       * Inserts the drawn picture at the caret, with its data in the title attribute. With
       * `withTable` the picture goes into one block with the data table, so a single undo
       * removes the chart and its numbers together.
       */
      function insertChart(data, withTable, chosen, alt) {
        if (withTable === undefined) withTable = cfg.dataTable;
        var drawn = drawData(data, chosen);
        if (!drawn) { ed.notify(t('chartFailed'), 'error'); return false; }
        var img = document.createElement('img');
        img.className = 'ad-chart-img';
        paint(img, drawn, alt);
        ed._restoreRange();
        if (withTable) {
          var block = document.createElement('div');
          block.className = 'ad-chart-block';
          block.appendChild(img);
          block.appendChild(dataTable(drawn));
          ed.insertNode(block);
        } else {
          ed.insertNode(img);
        }
        ed.notify(t('chartInserted'), 'ok', 1500);
        return true;
      }

      /**
       * Rewrites an existing chart picture from the data, in the place it already has. A data
       * table beside it is rebuilt, or removed when the box is cleared, so the numbers never
       * disagree with the picture. One snapshot before the change keeps one undo for the edit.
       */
      function replaceChart(img, data, withTable, chosen, alt) {
        if (withTable === undefined) withTable = cfg.dataTable;
        var drawn = drawData(data, chosen);
        if (!drawn) { ed.notify(t('chartFailed'), 'error'); return false; }
        if (ed._pushHistory) ed._pushHistory();
        paint(img, drawn, alt);
        var parent = img.parentNode;
        var block = parent && /(^|\s)ad-chart-block(\s|$)/.test(String(parent.className || '')) ? parent : null;
        if (withTable) {
          var table = dataTable(drawn);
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

        var type = kit.select([
          ['bar', t('chartBar')], ['stacked', t('chartStacked')], ['line', t('chartLine')],
          ['pie', t('chartPie')], ['doughnut', t('chartDoughnut')], ['scatter', t('chartScatter')]
        ], { id: id + '-type' }, initial ? initial.type : normaliseType(cfg.type));

        var format = kit.select([
          ['png', t('chartPng')], ['svg', t('chartSvg')]
        ], { id: id + '-format' }, initial ? initial.format : cfg.format);

        var title = kit.input('text', initial ? initial.title : '', { id: id + '-title' });

        var hint = kit.hint(t('chartDataHint') + ' ' + t('chartHintMulti') + ' ' + t('chartRows', { max: cfg.maxRows }));
        hint.id = id + '-hint';

        var data = document.createElement('textarea');
        data.id = id + '-data';
        data.rows = 7;
        data.setAttribute('aria-describedby', hint.id);

        var error = document.createElement('p');
        error.id = id + '-error';
        error.className = 'aurora-field-error';
        error.setAttribute('role', 'alert');
        error.hidden = true;

        /** Reads a table into the data box; `quiet` skips the notice when the dialog opens. */
        function fillFromTable(source, quiet) {
          var parsed = source ? fromTableSeries(source) : { labels: [], series: [] };
          if (!parsed.labels.length) {
            if (!quiet) ed.notify(t('chartNoTable'), 'error');
            return;
          }
          data.value = serialiseData(parsed);
          clearError();
        }

        var read = kit.button('secondary', t('chartReadTable'));
        read.addEventListener('click', function () { fillFromTable(table || tableAtCaret(ed)); });

        var tableBox = kit.checkbox(t('chartTable'), cfg.dataTable);

        // An alt text the author wrote is kept; one the plugin made up is replaced with the new rows.
        var autoAlt = initial ? altText(initial) : '';
        var altStart = initial
          ? (initial.alt && initial.alt !== autoAlt ? initial.alt : '')
          : (cfg.alt || '');
        var alt = kit.input('text', altStart, { id: id + '-alt', placeholder: t('chartAltHint') });
        var xTitle = kit.input('text', initial ? initial.xTitle : '', { id: id + '-x-title' });
        var yTitle = kit.input('text', initial ? initial.yTitle : '', { id: id + '-y-title' });

        // The first entry keeps the whole palette; the others use one colour for every series.
        var choices = [['palette', t('chartPalette')]];
        colors.forEach(function (hex, i) {
          choices.push([hex, COLOR_NAMES[i] ? t(COLOR_NAMES[i]) : hex]);
        });
        var colour = kit.select(choices, { id: id + '-colour' }, 'palette');

        var valuesBox = kit.checkbox(t('chartShowValues'), initial ? initial.dataLabels : true);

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
            clearError();
          };
          reader.onerror = function () { fail(t('chartBadFile')); };
          reader.readAsText(file);
        });
        var readFile = kit.button('secondary', t('chartCsv'));
        readFile.addEventListener('click', function () { fileInput.click(); });

        wrap.appendChild(kit.field(t('chartType'), type));
        wrap.appendChild(kit.field(t('chartFormat'), format));
        wrap.appendChild(kit.field(t('chartTitle'), title));
        var dataField = kit.field(t('chartData'), data);
        dataField.appendChild(hint);
        dataField.appendChild(error);
        wrap.appendChild(dataField);
        wrap.appendChild(read);
        wrap.appendChild(readFile);
        wrap.appendChild(fileInput);
        wrap.appendChild(kit.field(t('chartAlt'), alt));
        wrap.appendChild(kit.field(t('chartAxisX'), xTitle));
        wrap.appendChild(kit.field(t('chartAxisY'), yTitle));
        wrap.appendChild(kit.field(t('chartColor'), colour));
        wrap.appendChild(tableBox.el);
        wrap.appendChild(valuesBox.el);
        dlg.body.appendChild(wrap);

        if (table) fillFromTable(table, true);
        if (initial) {
          data.value = serialiseData(initial);
          tableBox.input.checked = !!(image.parentNode
            && /(^|\s)ad-chart-block(\s|$)/.test(String(image.parentNode.className || ''))
            && image.parentNode.querySelector('table.ad-chart-data'));
        }

        function fail(message) {
          error.textContent = message;
          error.hidden = false;
          data.setAttribute('aria-invalid', 'true');
          data.setAttribute('aria-errormessage', error.id);
          data.setAttribute('aria-describedby', hint.id + ' ' + error.id);
        }

        function clearError() {
          error.hidden = true;
          data.removeAttribute('aria-invalid');
          data.removeAttribute('aria-errormessage');
          data.setAttribute('aria-describedby', hint.id);
        }

        kit.foot(dlg, image ? t('chartUpdate') : t('chartInsert'), function () {
          var parsed = fromText(data.value);
          if (parsed.bad) {
            fail(parsed.badLabel ? t('chartBadNumber', { label: parsed.badLabel }) : t('chartDataHint'));
            data.focus();
            return;
          }
          if (!parsed.labels.length) { fail(t('chartDataHint')); data.focus(); return; }
          dlg.close();
          var paintColors = colour.value === 'palette' ? colors : [colour.value];
          var chartData = {
            type: type.value, title: title.value.trim(), labels: parsed.labels, series: parsed.series,
            xTitle: xTitle.value.trim(), yTitle: yTitle.value.trim(), dataLabels: valuesBox.input.checked,
            format: format.value
          };
          if (image) replaceChart(image, chartData, tableBox.input.checked, paintColors, alt.value);
          else insertChart(chartData, tableBox.input.checked, paintColors, alt.value);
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
        fromTableSeries: fromTableSeries,
        draw: draw,
        insert: function () { ed.openModal('chart', { title: 'chartInsert', table: tableAtCaret(ed) }); },
        edit: function (img) {
          var target = img || chartAtCaret();
          if (!target) return AuroraDocs.dialog.fail(ed, t('chartNoChart'));
          ed.openModal('chart', { title: 'chartEdit', image: target });
          return true;
        }
      };
    }
  });
})(window.AuroraDocs);
