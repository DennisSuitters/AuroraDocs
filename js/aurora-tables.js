/* AuroraDocs — table editing.
 * Works on a grid model built from the DOM so rowspan/colspan are respected.
 * Operations: insert/delete row and column, merge across, merge down, merge a
 * rectangular selection, split a merged cell, toggle thead / tfoot, delete table.
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;

  // The lite build leaves this file out; the table command, the table dialog and the
  // table context menu check this flag and stay out of the UI when it is not set.
  AuroraDocs.hasTables = true;

  /** Builds a grid: grid[r][c] = cell element (merged cells repeat the same element). */
  function buildGrid(table) {
    var rows = Array.prototype.slice.call(table.rows);
    var grid = [];
    rows.forEach(function (tr, r) {
      grid[r] = grid[r] || [];
      var c = 0;
      Array.prototype.slice.call(tr.cells).forEach(function (cell) {
        while (grid[r][c]) c++;
        var rs = Math.max(1, cell.rowSpan | 0), cs = Math.max(1, cell.colSpan | 0);
        for (var i = 0; i < rs; i++) {
          grid[r + i] = grid[r + i] || [];
          for (var j = 0; j < cs; j++) grid[r + i][c + j] = cell;
        }
        c += cs;
      });
    });
    var width = 0;
    grid.forEach(function (row) { width = Math.max(width, row.length); });
    for (var i = 0; i < grid.length; i++) {
      for (var j = 0; j < width; j++) if (!grid[i][j]) grid[i][j] = null;
    }
    return { grid: grid, rows: rows.length, cols: width };
  }

  function cellPos(table, cell) {
    var g = buildGrid(table).grid;
    for (var r = 0; r < g.length; r++) for (var c = 0; c < g[r].length; c++) {
      if (g[r][c] === cell) return { r: r, c: c };
    }
    return null;
  }

  function newCell(sectionTag) {
    var td = document.createElement(sectionTag === 'TH' ? 'th' : 'td');
    td.appendChild(document.createElement('br'));
    return td;
  }

  function tableOf(node, editable) {
    var n = node && node.nodeType === 1 ? node : node && node.parentNode;
    while (n && n !== editable) {
      if (n.nodeName === 'TABLE') return n;
      n = n.parentNode;
    }
    return null;
  }

  function cellOf(node, editable) {
    var n = node && node.nodeType === 1 ? node : node && node.parentNode;
    while (n && n !== editable) {
      if (n.nodeName === 'TD' || n.nodeName === 'TH') return n;
      n = n.parentNode;
    }
    return null;
  }

  function sectionOf(table, name) {
    return Array.prototype.find.call(table.children, function (el) { return el.nodeName === name; }) || null;
  }

  // Returns a rectangle {r1,c1,r2,c2} covering `cells` in the grid.
  function bounding(model, cells) {
    var r1 = Infinity, c1 = Infinity, r2 = -1, c2 = -1;
    var g = model.grid;
    for (var r = 0; r < g.length; r++) for (var c = 0; c < g[r].length; c++) {
      if (cells.indexOf(g[r][c]) >= 0) {
        r1 = Math.min(r1, r); c1 = Math.min(c1, c); r2 = Math.max(r2, r); c2 = Math.max(c2, c);
      }
    }
    return { r1: r1, c1: c1, r2: r2, c2: c2 };
  }

  P._tableAt = function () {
    var r = this._currentRange();
    if (!r) return null;
    return tableOf(r.startContainer, this.editable);
  };

  /** Cells selected by a rectangle, or the current cell when there is no selection. */
  P._selectedCells = function () {
    var table = this._tableAt();
    if (!table) return [];
    var sel = window.getSelection();
    var cells = [];
    if (this._cellSelection && this._cellSelection.table === table) return this._cellSelection.cells.slice();
    if (sel && sel.rangeCount) {
      var cell = cellOf(sel.getRangeAt(0).startContainer, this.editable);
      if (cell) cells.push(cell);
    }
    return cells;
  };

  /* ---------- insert ---------- */

  /** Inserts a new table at the caret. opts: {rows, cols, header, footer, caption} */
  P.insertTable = function (opts) {
    opts = opts || {};
    var rows = Math.max(1, Math.min(50, opts.rows | 0 || 3));
    var cols = Math.max(1, Math.min(30, opts.cols | 0 || 3));
    var table = document.createElement('table');
    if (opts.caption) {
      var cap = document.createElement('caption');
      cap.textContent = opts.caption;
      table.appendChild(cap);
    }
    var thead = null, tfoot = null;
    if (opts.header) { thead = document.createElement('thead'); table.appendChild(thead); }
    var tbody = document.createElement('tbody');
    table.appendChild(tbody);
    for (var r = 0; r < rows; r++) {
      var tr = document.createElement('tr');
      for (var c = 0; c < cols; c++) {
        tr.appendChild(newCell(opts.header && r === 0 ? 'TH' : 'TD'));
      }
      if (opts.header && r === 0) thead.appendChild(tr); else tbody.appendChild(tr);
    }
    if (opts.footer) {
      tfoot = document.createElement('tfoot');
      var ft = document.createElement('tr');
      for (var k = 0; k < cols; k++) ft.appendChild(newCell('TD'));
      tfoot.appendChild(ft);
      table.appendChild(tfoot);
    }
    this._pushHistory();
    this.insertNode(table);
    return table;
  };

  /* ---------- rows and columns ---------- */

  P._withTable = function (fn) {
    var table = this._tableAt();
    if (!table) { this.notify(this.t('tableTitle') + ': place the caret in a table first.', 'error'); return false; }
    this._pushHistory();
    fn(table);
    this.afterEdit();
    return true;
  };

  /** Adds a row before or after the current row. */
  P.tableInsertRow = function (where) {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      var pos = cellPos(table, cell) || { r: 0, c: 0 };
      var model = buildGrid(table);
      var refRow = table.rows[pos.r];
      var tr = document.createElement('tr');
      var sectionName = refRow.parentNode.nodeName === 'THEAD' ? 'TH' : 'TD';
      for (var c = 0; c < model.cols; c++) tr.appendChild(newCell(sectionName === 'TH' ? 'TH' : 'TD'));
      if (where === 'above') refRow.parentNode.insertBefore(tr, refRow);
      else refRow.parentNode.insertBefore(tr, refRow.nextSibling);
    });
  };

  /** Adds a column left or right of the current cell. Merged cells crossing the insertion point widen instead. */
  P.tableInsertColumn = function (where) {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      var pos = cellPos(table, cell) || { r: 0, c: 0 };
      var model = buildGrid(table);
      var g = model.grid;
      var idx = where === 'left' ? pos.c : pos.c + 1; // grid column the new column occupies
      var widened = [];
      for (var r = 0; r < model.rows; r++) {
        var left = idx > 0 ? g[r][idx - 1] : null;
        var right = idx < model.cols ? g[r][idx] : null;
        if (left && left === right) {
          if (widened.indexOf(left) < 0) { left.colSpan = (left.colSpan | 0 || 1) + 1; widened.push(left); }
          continue;
        }
        var tr = table.rows[r];
        if (!tr) continue;
        var fresh = newCell(tr.parentNode.nodeName === 'THEAD' ? 'TH' : 'TD');
        var anchor = null;
        for (var i = 0; i < tr.cells.length && !anchor; i++) {
          if (g[r].indexOf(tr.cells[i]) >= idx) anchor = tr.cells[i];
        }
        tr.insertBefore(fresh, anchor);
      }
    });
  };

  /** Deletes the row containing the caret. Cells that span into the next row are moved down. */
  P.tableDeleteRow = function () {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      var pos = cellPos(table, cell);
      if (!pos) return;
      var model = buildGrid(table);
      var g = model.grid;
      var tr = table.rows[pos.r];
      var nextTr = table.rows[pos.r + 1];
      var cells = Array.prototype.slice.call(tr.cells);
      cells.forEach(function (td) {
        var span = td.rowSpan | 0 || 1;
        if (span > 1 && nextTr) {
          // move the cell into the next row, keeping its column order
          var startCol = g[pos.r].indexOf(td);
          td.rowSpan = span - 1;
          var anchor = null;
          for (var i = 0; i < nextTr.cells.length && !anchor; i++) {
            if (g[pos.r + 1].indexOf(nextTr.cells[i]) > startCol) anchor = nextTr.cells[i];
          }
          nextTr.insertBefore(td, anchor);
        }
      });
      tr.parentNode.removeChild(tr);
      ['THEAD', 'TBODY', 'TFOOT'].forEach(function (n) {
        var sec = sectionOf(table, n);
        if (sec && !sec.rows.length) table.removeChild(sec);
      });
      if (!table.rows.length) table.parentNode.removeChild(table);
    });
  };

  /** Deletes the column containing the caret. */
  P.tableDeleteColumn = function () {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      var model = buildGrid(table);
      var pos = cellPos(table, cell);
      if (!pos) return;
      var seen = [];
      for (var r = 0; r < model.rows; r++) {
        var td = model.grid[r][pos.c];
        if (td && seen.indexOf(td) < 0) seen.push(td);
      }
      seen.forEach(function (td) {
        if (td.colSpan > 1) td.colSpan = td.colSpan - 1;
        else if (td.parentNode) td.parentNode.removeChild(td);
      });
      if (!table.rows[0] || !table.rows[0].cells.length) table.parentNode && table.parentNode.removeChild(table);
    });
  };

  P.tableDelete = function () {
    return this._withTable(function (table) { table.parentNode.removeChild(table); });
  };

  /* ---------- merge and split ---------- */

  /** Merges cells in a rectangle into the top-left cell. Content joins with <br>. */
  function mergeRect(table, rect) {
    var model = buildGrid(table);
    var g = model.grid;
    var keep = g[rect.r1][rect.c1];
    var seen = [];
    var dropped = [];
    for (var r = rect.r1; r <= rect.r2; r++) for (var c = rect.c1; c <= rect.c2; c++) {
      var td = g[r][c];
      if (td && seen.indexOf(td) < 0) seen.push(td);
    }
    seen.forEach(function (td) {
      if (td === keep) return;
      if (td.textContent.trim() || td.querySelector('img,video,audio,figure')) {
        if (keep.childNodes.length && !(keep.childNodes.length === 1 && keep.firstChild.nodeName === 'BR')) keep.appendChild(document.createElement('br'));
        while (td.firstChild) {
          if (td.firstChild.nodeName === 'BR' && !td.firstChild.nextSibling) { td.removeChild(td.firstChild); break; }
          keep.appendChild(td.firstChild);
        }
      }
      dropped.push(td);
    });
    // a leftover <br> placeholder in the kept cell is removed when real content exists
    if (keep.textContent.trim() && keep.firstChild && keep.firstChild.nodeName === 'BR') keep.removeChild(keep.firstChild);
    keep.colSpan = rect.c2 - rect.c1 + 1;
    keep.rowSpan = rect.r2 - rect.r1 + 1;
    if (keep.colSpan === 1) keep.removeAttribute('colspan');
    if (keep.rowSpan === 1) keep.removeAttribute('rowspan');
    dropped.forEach(function (td) { if (td.parentNode) td.parentNode.removeChild(td); });
    return keep;
  }

  /** Merges the rectangle covering the selected cells (or two adjacent cells in one direction). */
  P.tableMerge = function (direction) {
    var self = this;
    return this._withTable(function (table) {
      var cells = self._selectedCells();
      var model = buildGrid(table);
      var rect;
      if (direction === 'selection' || direction === undefined) {
        if (cells.length < 2) { self.notify('Select two or more cells to merge.', 'error'); return; }
        rect = bounding(model, cells);
      } else {
        var cell = cells[0] || cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
        var pos = cellPos(table, cell);
        if (!pos) return;
        var span = model.grid[pos.r][pos.c];
        rect = { r1: pos.r, c1: pos.c, r2: pos.r + (span.rowSpan | 0 || 1) - 1, c2: pos.c + (span.colSpan | 0 || 1) - 1 };
        if (direction === 'right') {
          var right = pos.c + (span.colSpan | 0 || 1);
          if (right >= model.cols) { self.notify('No cell to the right.', 'error'); return; }
          rect.c2 = (model.grid[pos.r][right] && model.grid[pos.r][right].colSpan | 0 || 1) + right - 1;
        } else if (direction === 'down') {
          var below = pos.r + (span.rowSpan | 0 || 1);
          if (below >= model.rows) { self.notify('No cell below.', 'error'); return; }
          rect.r2 = below + (model.grid[below][pos.c] && model.grid[below][pos.c].rowSpan | 0 || 1) - 1;
        }
      }
      // Expand the rectangle so no merged cell is split.
      var changed = true;
      while (changed) {
        changed = false;
        for (var r = rect.r1; r <= rect.r2; r++) for (var c = rect.c1; c <= rect.c2; c++) {
          var td = model.grid[r][c];
          if (!td) continue;
          var tr1 = cellPos(table, td);
          var r2 = tr1.r + (td.rowSpan | 0 || 1) - 1, c2 = tr1.c + (td.colSpan | 0 || 1) - 1;
          if (tr1.r < rect.r1) { rect.r1 = tr1.r; changed = true; }
          if (tr1.c < rect.c1) { rect.c1 = tr1.c; changed = true; }
          if (r2 > rect.r2) { rect.r2 = r2; changed = true; }
          if (c2 > rect.c2) { rect.c2 = c2; changed = true; }
        }
      }
      var keep = mergeRect(table, rect);
      self._cellSelection = null;
      var rr = document.createRange();
      rr.selectNodeContents(keep);
      rr.collapse(true);
      self._setSelectionRange(rr);
    });
  };

  /** Splits a merged cell back to 1x1 (leaves the extra cells empty). */
  P.tableSplit = function () {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      if (!cell || (cell.colSpan <= 1 && cell.rowSpan <= 1)) { self.notify('This cell is not merged.', 'error'); return; }
      var pos = cellPos(table, cell);
      var rs = cell.rowSpan | 0 || 1, cs = cell.colSpan | 0 || 1;
      cell.removeAttribute('rowspan');
      cell.removeAttribute('colspan');
      var model = buildGrid(table);
      for (var r = pos.r; r < pos.r + rs; r++) {
        for (var c = pos.c; c < pos.c + cs; c++) {
          if (r === pos.r && c === pos.c) continue;
          var tr = table.rows[r];
          if (!tr) continue;
          // find the insertion point: the first cell starting after column c in row r
          var anchor = null;
          var fresh = newCell(cell.nodeName);
          Array.prototype.forEach.call(tr.cells, function (td) {
            if (anchor) return;
            var start = -1;
            for (var cc = 0; cc < model.cols; cc++) if (model.grid[r][cc] === td) { start = cc; break; }
            if (start > c) anchor = td;
          });
          tr.insertBefore(fresh, anchor);
        }
      }
    });
  };

  /** Toggles a row (default first row) into thead / tfoot. */
  P.tableToggleSection = function (section) {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      var tr = cell && cell.parentNode;
      if (!tr) return;
      var current = tr.parentNode;
      var name = section === 'thead' ? 'THEAD' : 'TFOOT';
      if (current.nodeName === name) {
        var body = sectionOf(table, 'TBODY') || table.insertBefore(document.createElement('tbody'), sectionOf(table, 'TFOOT'));
        body.insertBefore(tr, body.firstChild);
        if (!current.rows.length) table.removeChild(current);
        return;
      }
      var target = sectionOf(table, name) || document.createElement(name.toLowerCase());
      if (name === 'THEAD') table.insertBefore(target, table.firstChild);
      else table.appendChild(target);
      target.appendChild(tr);
      var cellsInRow = tr.cells;
      for (var i = 0; i < cellsInRow.length; i++) {
        var td = cellsInRow[i];
        if (name === 'THEAD' && td.nodeName === 'TD') td = swapCellTag(td, 'th');
        else if (name === 'TFOOT' && td.nodeName === 'TH') td = swapCellTag(td, 'td');
        cellsInRow[i] = td;
      }
      if (!current.rows.length) table.removeChild(current);
    });
  };

  function swapCellTag(td, tag) {
    var el = document.createElement(tag);
    Array.prototype.slice.call(td.attributes).forEach(function (a) { el.setAttribute(a.name, a.value); });
    while (td.firstChild) el.appendChild(td.firstChild);
    td.parentNode.replaceChild(el, td);
    return el;
  }

  /** Commands shown in the contextual Table ribbon tab. They stay out of Home and the flat bar. */
  P._registerTableCommands = function () {
    var self = this;
    var run = function (fn, arg) {
      return function (ed) { fn.call(ed, arg); };
    };
    var defs = [
      { name: 'tableRowAbove', group: 'tableRows', label: 'insertRowAbove', icon: 'table-row-above', contextual: 'table', ribbonOrder: 10, run: run(this.tableInsertRow, 'above') },
      { name: 'tableRowBelow', group: 'tableRows', label: 'insertRowBelow', icon: 'table-row-below', contextual: 'table', ribbonOrder: 20, run: run(this.tableInsertRow, 'below') },
      { name: 'tableColLeft', group: 'tableRows', label: 'insertColLeft', icon: 'table-col-left', contextual: 'table', ribbonOrder: 30, run: run(this.tableInsertColumn, 'left') },
      { name: 'tableColRight', group: 'tableRows', label: 'insertColRight', icon: 'table-col-right', contextual: 'table', ribbonOrder: 40, run: run(this.tableInsertColumn, 'right') },
      { name: 'tableRowDelete', group: 'tableRows', label: 'deleteRow', icon: 'table-row-delete', contextual: 'table', ribbonOrder: 50, run: run(this.tableDeleteRow) },
      { name: 'tableColDelete', group: 'tableRows', label: 'deleteCol', icon: 'table-col-delete', contextual: 'table', ribbonOrder: 60, run: run(this.tableDeleteColumn) },
      { name: 'tableMergeRight', group: 'tableCells', label: 'mergeRight', icon: 'table-merge-right', contextual: 'table', ribbonOrder: 70, run: run(this.tableMerge, 'right') },
      { name: 'tableMergeDown', group: 'tableCells', label: 'mergeDown', icon: 'table-merge-down', contextual: 'table', ribbonOrder: 80, run: run(this.tableMerge, 'down') },
      { name: 'tableMergeSelection', group: 'tableCells', label: 'mergeSelection', icon: 'table-merge', contextual: 'table', ribbonOrder: 90, run: run(this.tableMerge, 'selection') },
      { name: 'tableSplitCell', group: 'tableCells', label: 'splitCell', icon: 'table-split', contextual: 'table', ribbonOrder: 100, run: run(this.tableSplit) },
      { name: 'tableHeaderRow', group: 'tableData', label: 'toggleHead', icon: 'table-header', contextual: 'table', ribbonOrder: 110, run: run(this.tableToggleSection, 'thead') },
      { name: 'tableCaption', group: 'tableData', label: 'tableCaption', icon: 'table-caption', contextual: 'table', ribbonOrder: 120,
        popover: function (ed) {
          var table = ed._tableAt();
          var input = AuroraDocs.make('input', { type: 'text', value: table && table.caption ? table.caption.textContent : '',
            placeholder: ed.t('tableCaptionPlaceholder'), 'aria-label': ed.t('tableCaption') });
          var apply = AuroraDocs.make('button', { type: 'button', text: ed.t('apply') });
          apply.addEventListener('click', function () {
            ed._closePopover(); ed.tableSetCaption(input.value);
          });
          input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); apply.click(); } });
          return AuroraDocs.make('div', { class: 'aurora-ribbon-form' }, [input, apply]);
        } },
      { name: 'tableScope', group: 'tableData', label: 'tableScope', icon: 'table-scope', contextual: 'table', ribbonOrder: 130,
        popover: function (ed) { return ed._tableScopePopover(); } },
      { name: 'tableSortAsc', group: 'tableData', label: 'sortAscending', icon: 'indent', contextual: 'table', ribbonOrder: 135,
        run: run(this.tableSort, 'asc') },
      { name: 'tableSortDesc', group: 'tableData', label: 'sortDescending', icon: 'outdent', contextual: 'table', ribbonOrder: 136,
        run: run(this.tableSort, 'desc') },
      { name: 'tableDeleteTable', group: 'tableData', label: 'deleteTable', icon: 'table-delete', contextual: 'table', ribbonOrder: 140, run: run(this.tableDelete) }
    ];
    defs.forEach(function (def) {
      if (self.features[def.name] === false) return;
      self.commands.set(def.name, Object.assign({ type: 'button', handlesCode: false }, def));
    });
  };

  /** A table caption, or null, through a small accessible form. */
  P.tableSetCaption = function (text) {
    var value = String(text == null ? '' : text).trim();
    return this._withTable(function (table) {
      var cap = table.querySelector(':scope > caption');
      if (!value) { if (cap) table.removeChild(cap); return; }
      if (!cap) { cap = document.createElement('caption'); table.insertBefore(cap, table.firstChild); }
      cap.textContent = value;
    });
  };

  /** Scope for the current header cell; converting a body cell to a header when a scope is chosen. */
  P.tableSetScope = function (scope) {
    var self = this;
    return this._withTable(function () {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      if (!cell) return;
      if (scope && cell.nodeName !== 'TH') cell = swapCellTag(cell, 'th');
      if (scope) cell.setAttribute('scope', scope); else cell.removeAttribute('scope');
      var r = document.createRange(); r.selectNodeContents(cell); r.collapse(true); self._setSelectionRange(r);
    });
  };

  P._tableScopePopover = function () {
    var ed = this;
    var table = this._tableAt();
    var cell = table && window.getSelection().rangeCount ? cellOf(window.getSelection().getRangeAt(0).startContainer, this.editable) : null;
    var current = cell && cell.getAttribute('scope') || '';
    var items = [
      { label: ed.t('tableScopeAuto'), value: '', checked: !current },
      { label: ed.t('tableScopeCol'), value: 'col', checked: current === 'col' },
      { label: ed.t('tableScopeRow'), value: 'row', checked: current === 'row' },
      { label: ed.t('tableScopeBoth'), value: 'both', checked: current === 'both' }
    ];
    return ed._listPopover(items, function (value) { ed.tableSetScope(value); });
  };

  /** Moves between cells with Alt+Arrow keys and announces the new row and column. */
  P._tableMoveCell = function (key) {
    var table = this._tableAt();
    if (!table) return false;
    var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, this.editable);
    if (!cell) return false;
    var model = buildGrid(table);
    var pos = cellPos(table, cell);
    if (!pos) return false;
    var next = null;
    if (key === 'ArrowLeft' && pos.c > 0) next = model.grid[pos.r][pos.c - 1];
    else if (key === 'ArrowRight' && pos.c < model.cols - 1) next = model.grid[pos.r][pos.c + 1];
    else if (key === 'ArrowUp' && pos.r > 0) next = model.grid[pos.r - 1][pos.c];
    else if (key === 'ArrowDown' && pos.r < model.rows - 1) next = model.grid[pos.r + 1][pos.c];
    if (!next) return false;
    var target = cellPos(table, next);
    var r = document.createRange();
    r.selectNodeContents(next); r.collapse(true);
    this._setSelectionRange(r);
    if (target) this.notify(this.t('cellPosition').replace('{row}', target.r + 1).replace('{col}', target.c + 1));
    return true;
  };

  function sortNumber(text) {
    var s = String(text || '').replace(/\u00A0/g, ' ').trim();
    if (!s) return null;
    var negative = /^\(.*\)$/.test(s);
    if (negative) s = s.slice(1, -1).trim();
    var percent = /%$/.test(s);
    if (percent) s = s.slice(0, -1).trim();
    s = s.replace(/[,\s]/g, '');
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s)) return null;
    var n = Number(s);
    if (!isFinite(n)) return null;
    return negative ? -n : n;
  }

  /**
   * Sorts body rows by the current column (or `columnIndex`). Keeps captions, thead and tfoot.
   * Merged tables are refused instead of being rearranged incorrectly.
   */
  P.tableSort = function (direction, columnIndex) {
    var dir = direction === 'desc' ? 'desc' : direction === 'asc' ? 'asc' : null;
    if (!dir) return false;
    var table = this._tableAt();
    if (!table) return false;
    if (Array.prototype.some.call(table.querySelectorAll('td,th'), function (c) { return c.colSpan > 1 || c.rowSpan > 1; })) {
      this.notify(this.t('tableSortMerged'), 'warning');
      return false;
    }
    var col = columnIndex;
    var activeCell = null;
    var range = this._currentRange();
    if (range) activeCell = cellOf(range.startContainer, this.editable);
    if (col === undefined || col === null) {
      if (!activeCell) return false;
      var pos = cellPos(table, activeCell);
      if (!pos) return false;
      col = pos.c;
    }
    if (!(col >= 0)) return false;
    var plans = [];
    Array.prototype.forEach.call(table.tBodies, function (tbody) {
      var rows = Array.prototype.slice.call(tbody.rows || tbody.querySelectorAll(':scope > tr'));
      if (!rows.length) return;
      if (!table.tHead && rows.length > 1 && Array.prototype.every.call(rows[0].cells, function (c) { return c.nodeName === 'TH'; })) {
        rows = rows.slice(1);
      }
      if (rows.length < 2) return;
      var keyed = rows.map(function (row, index) {
        var c = row.cells[col];
        var text = c ? String(c.textContent || '').replace(/\s+/g, ' ').trim() : '';
        return { row: row, index: index, text: text, num: sortNumber(text) };
      });
      var allNumeric = keyed.every(function (k) { return k.num !== null; });
      keyed.sort(function (a, b) {
        var aEmpty = a.text === '', bEmpty = b.text === '';
        if (aEmpty || bEmpty) return aEmpty && bEmpty ? a.index - b.index : aEmpty ? 1 : -1;
        var cmp = allNumeric ? a.num - b.num : a.text.localeCompare(b.text, undefined, { numeric: true, sensitivity: 'base' });
        if (dir === 'desc') cmp = -cmp;
        return cmp || a.index - b.index;
      });
      var ordered = keyed.map(function (k) { return k.row; });
      var same = ordered.every(function (row, i) { return row === rows[i]; });
      if (!same) plans.push({ tbody: tbody, rows: ordered });
    });
    if (!plans.length) return false;
    this._pushHistory();
    plans.forEach(function (plan) {
      plan.rows.forEach(function (row) { plan.tbody.appendChild(row); });
    });
    // Moving a row can drop the browser selection; keep the caret on the same cell so a second
    // sort (for example ascending then descending) still knows the column.
    if (activeCell && this.editable.contains(activeCell)) {
      var caret = document.createRange();
      caret.selectNodeContents(activeCell);
      caret.collapse(true);
      this._setSelectionRange(caret);
    }
    this.afterEdit();
    return true;
  };

  /** State for the context menu: which section the current row belongs to. */
  P._tableState = function () {
    var table = this._tableAt();
    if (!table) return null;
    var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, this.editable);
    var sec = cell && cell.parentNode && cell.parentNode.parentNode ? cell.parentNode.parentNode.nodeName : null;
    return {
      table: table,
      inThead: sec === 'THEAD',
      inTfoot: sec === 'TFOOT',
      hasThead: !!sectionOf(table, 'THEAD'),
      hasTfoot: !!sectionOf(table, 'TFOOT'),
      hasMerged: Array.prototype.some.call(table.querySelectorAll('td,th'), function (c) { return c.colSpan > 1 || c.rowSpan > 1; })
    };
  };

  /** Used by the editor when the user drags across cells: remember the rectangle. */
  P._onCellMouseDown = function (e) {
    var cell = cellOf(e.target, this.editable);
    if (!cell) { this._cellSelection = null; return; }
    var table = tableOf(cell, this.editable);
    var self = this;
    var start = cell;
    var move = function (ev) {
      var over = cellOf(document.elementFromPoint(ev.clientX, ev.clientY), self.editable);
      if (!over || tableOf(over, self.editable) !== table) return;
      var model = buildGrid(table);
      var a = cellPos(table, start), b = cellPos(table, over);
      if (!a || !b) return;
      var rect = { r1: Math.min(a.r, b.r), c1: Math.min(a.c, b.c), r2: Math.max(a.r, b.r), c2: Math.max(a.c, b.c) };
      var cells = [];
      for (var r = rect.r1; r <= rect.r2; r++) for (var c = rect.c1; c <= rect.c2; c++) {
        if (model.grid[r][c] && cells.indexOf(model.grid[r][c]) < 0) cells.push(model.grid[r][c]);
      }
      self._cellSelection = { table: table, cells: cells };
      cells.forEach(function (td) { td.setAttribute('data-aurora-selected', ''); });
    };
    var up = function () {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
      self.editable.querySelectorAll('[data-aurora-selected]').forEach(function (td) { td.removeAttribute('data-aurora-selected'); });
      if (self._cellSelection && self._cellSelection.cells.length > 1) {
        self.editable.querySelectorAll('td,th').forEach(function () {});
        self._cellSelection.cells.forEach(function (td) { td.setAttribute('data-aurora-selected', ''); });
      }
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  };

  AuroraDocs.tableGrid = buildGrid;
})(window.AuroraDocs);
