/* Plugin: paste from spreadsheets. When you copy cells from Microsoft Excel, LibreOffice
 * Calc, Google Sheets or Apple Numbers and paste into the editor, the grid is inserted as a
 * real table: rows, columns, merged cells (colspan/rowspan), column widths and cell
 * alignment are kept. Office styling classes, cell-only attributes and inline sheet
 * formatting are dropped, so the table looks like the rest of the document.
 *
 * It runs before the word-processor paste plugin, so a spreadsheet is never sent to the
 * Word/Docs options dialog. Content that is not a spreadsheet is left to the other plugins.
 *
 * Options:
 *   enabled:   true     set false to leave spreadsheet paste to the default handling
 *   keepWidths: true    keep the column widths the sheet used
 *   headerRow: true     make the first row header cells (th) when it looks like a heading row
 *
 * Public API (editor.getPlugin('spreadsheet-paste')):
 *   enabled(), setEnabled(on)
 *   detect(html)        returns the source app name ('Microsoft Excel', 'LibreOffice Calc',
 *                       'Google Sheets', 'Apple Numbers') or null
 *   convert(html)       returns the cleaned table HTML, or '' if the input is not a grid
 *
 * The clipboard is read as data only: cell text is copied with text nodes, never run as HTML,
 * and the result passes through the editor's sanitiser before it is inserted.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { spreadsheetPaste: 'Spreadsheet paste', spreadsheetOn: 'Spreadsheet paste is on', spreadsheetOff: 'Spreadsheet paste is off' },
    de: { spreadsheetPaste: 'Tabellenkalkulation einfügen', spreadsheetOn: 'Einfügen aus Tabellen ist an', spreadsheetOff: 'Einfügen aus Tabellen ist aus' }
  };

  /** Which spreadsheet produced the clipboard HTML, from the markers each one writes. */
  function detect(html) {
    var h = String(html || '');
    if (/urn:schemas-microsoft-com:office:excel|ProgId content="?Excel\.Sheet|x:str|x:num|x:fmla/i.test(h)) return 'Microsoft Excel';
    if (/<meta[^>]+generator[^>]+LibreOffice[^>]*>/i.test(h) && /<table[\s>]/i.test(h) && /<col\b/i.test(h) && !/<!--\s*StartFragment/i.test(h) && !/sdfootnote|sdfield|mso-/i.test(h)) return 'LibreOffice Calc';
    if (/<google-sheets-html-origin/i.test(h) || /docs-internal-guid/i.test(h) && /<google-sheets/i.test(h)) return 'Google Sheets';
    if (/<meta[^>]+Numbers|apple-numbers|numbers-clipboard/i.test(h)) return 'Apple Numbers';
    return null;
  }

  /** Attributes a cell or table may keep. Everything else from the sheet is dropped. */
  var KEEP_CELL = { colspan: 1, rowspan: 1 };
  var KEEP_STYLE = ['text-align', 'font-weight', 'font-style', 'color', 'background-color', 'width', 'vertical-align', 'border'];

  function cleanStyle(style) {
    var out = [];
    String(style || '').split(';').forEach(function (decl) {
      var i = decl.indexOf(':');
      if (i < 0) return;
      var prop = decl.slice(0, i).trim().toLowerCase();
      var val = decl.slice(i + 1).trim();
      if (KEEP_STYLE.indexOf(prop) < 0) return;
      if (/url\(|expression|javascript:/i.test(val)) return;
      if (prop === 'text-align' && !/^(left|right|center|justify|start|end)$/i.test(val)) return;
      out.push(prop + ': ' + val);
    });
    return out.join('; ');
  }

  /** Reads a spreadsheet's grid into plain data, so nothing from the sheet runs as markup. */
  function readGrid(html) {
    var tpl = document.createElement('template');
    AuroraDocs.setHTML(tpl, String(html || '').replace(/<!--[\s\S]*?-->/g, ''));
    var table = tpl.content.querySelector('table');
    if (!table) return null;
    var colWidths = Array.prototype.map.call(table.querySelectorAll('col'), function (c) {
      var w = c.getAttribute('width') || (c.style && c.style.width) || '';
      return w;
    });
    var rows = [];
    Array.prototype.forEach.call(table.querySelectorAll('tr'), function (tr) {
      var cells = [];
      Array.prototype.forEach.call(tr.children, function (c) {
        var tag = c.tagName.toLowerCase();
        if (tag !== 'td' && tag !== 'th') return;
        var st = cleanStyle(c.getAttribute('style'));
        // Alignment can sit on the cell or on its inner paragraph (LibreOffice writes it there).
        var align = '';
        var holders = [c].concat(Array.prototype.slice.call(c.querySelectorAll('p,div,span')));
        for (var h = 0; h < holders.length && !align; h++) {
          var el = holders[h];
          align = (el.getAttribute('align') || '').toLowerCase();
          if (!align) {
            var m = /text-align:\s*(\w+)/i.exec(el.getAttribute('style') || '');
            if (m) align = m[1].toLowerCase();
          }
        }
        cells.push({
          text: (c.textContent || '').replace(/\u00a0/g, ' ').replace(/\s+$/, ''),
          colspan: parseInt(c.getAttribute('colspan'), 10) || 1,
          rowspan: parseInt(c.getAttribute('rowspan'), 10) || 1,
          align: /^(left|right|center|justify)$/.test(align) ? align : '',
          style: st,
          th: tag === 'th'
        });
      });
      if (cells.length) rows.push(cells);
    });
    return rows.length ? { rows: rows, colWidths: colWidths } : null;
  }

  function convert(html, opts) {
    var grid = readGrid(html);
    if (!grid) return '';
    var keepWidths = !opts || opts.keepWidths !== false;
    var headerRow = !opts || opts.headerRow !== false;

    var out = ['<table>'];
    if (keepWidths && grid.colWidths.length) {
      out.push('<colgroup>');
      grid.colWidths.forEach(function (w) {
        var px = /^\d+(\.\d+)?$/.test(w) ? w + 'px' : (/^\d+(\.\d+)?(px|pt|%|em)$/.test(w) ? w : '');
        out.push(px ? '<col style="width: ' + px + '">' : '<col>');
      });
      out.push('</colgroup>');
    }
    grid.rows.forEach(function (cells, r) {
      out.push('<tr>');
      cells.forEach(function (c) {
        var tag = (headerRow && r === 0) || c.th ? 'th' : 'td';
        var attrs = '';
        if (c.colspan > 1) attrs += ' colspan="' + c.colspan + '"';
        if (c.rowspan > 1) attrs += ' rowspan="' + c.rowspan + '"';
        var style = c.style;
        if (c.align) style = (style ? style + '; ' : '') + 'text-align: ' + c.align;
        if (style) attrs += ' style="' + escAttr(style) + '"';
        out.push('<' + tag + attrs + '>' + escText(c.text) + '</' + tag + '>');
      });
      out.push('</tr>');
    });
    out.push('</table>');
    return out.join('');
  }

  function escText(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function escAttr(s) {
    return escText(s).replace(/"/g, '&quot;');
  }

  AuroraDocs.registerPlugin({
    name: 'spreadsheet-paste',
    displayName: 'Spreadsheet paste',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ enabled: true, keepWidths: true, headerRow: true }, opts || {});
      var on = !!cfg.enabled;

      ed.addPasteHandler(function (ctx) {
        if (!on || ctx.plain) return false;
        var html = ctx.html || '';
        if (!detect(html)) return false;
        var table = convert(html, cfg);
        if (!table) return false;
        ed.insertHTML(ed.sanitize(table));
        ctx.handled = true;
        return true;
      });

      return {
        enabled: function () { return on; },
        setEnabled: function (v) { on = !!v; return this; },
        detect: detect,
        convert: function (html) { return convert(html, cfg); }
      };
    }
  });
})(window.AuroraDocs);
