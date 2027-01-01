/* AuroraDocs — table column widths.
 * Drag the right edge of a column in the header row to resize it, or focus the handle and use
 * Left/Right (Shift for 1 px) as the keyboard alternative to dragging. The width is stored
 * on a <col style="width:…"> inside a <colgroup>, so it is saved with the content and
 * survives sanitising. The handles are not part of the content: they are removed before
 * getHTML() and are never saved.
 *
 * The handles are 24 px targets with role="separator", an accessible name and aria-valuenow, so
 * pointer, keyboard and screen-reader users can all resize a column.
 *
 * Public: tableSetColumnWidth(index, px) on the editor, applying to the table at the caret.
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var MIN_WIDTH = 40;      // px: a column never shrinks below this
  var HANDLE_CLASS = 'aurora-col-handle';

  /** Number of grid columns in a table, counting colspan and rowspan (the model's width). */
  function gridColumns(table) {
    var model = tableModel(table);
    if (model && model.cols) return model.cols;
    var n = 0;
    Array.prototype.forEach.call(table.rows[0] ? table.rows[0].cells : [], function (c) { n += Math.max(1, c.colSpan | 0); });
    return n;
  }

  /** The table model, when the table module is loaded; null in the lite build. */
  function tableModel(table) {
    return AuroraDocs.tableGrid ? AuroraDocs.tableGrid(table) : null;
  }

  /** One <col> per grid column, no more and no fewer. */
  function syncCols(group, cols) {
    while (group.children.length < cols) group.appendChild(document.createElement('col'));
    while (group.children.length > cols) group.removeChild(group.lastChild);
  }

  /** Returns the colgroup of a table, creating one as the first child if it has none. */
  function colgroupOf(table, cols) {
    var group = table.querySelector(':scope > colgroup');
    if (!group) {
      group = document.createElement('colgroup');
      table.insertBefore(group, table.firstChild);
    }
    syncCols(group, cols);
    return group;
  }

  /** Sets the width of one column. Width 0 or less clears the explicit width. */
  function setWidth(table, index, px) {
    var cols = Math.max(1, gridColumns(table));
    var group = colgroupOf(table, cols);
    var col = group.children[index];
    if (!col) return;
    if (px <= 0) { col.style.removeProperty('width'); return; }
    // Measure every column once, before anything changes, and pin each one to that width.
    // Then only the dragged column moves: the others keep the size they had.
    var widths = [];
    for (var i = 0; i < cols; i++) widths.push(columnWidth(table, i));
    for (var k = 0; k < cols; k++) {
      if (group.children[k].style.width) continue;
      if (widths[k] > 0) group.children[k].style.width = Math.round(widths[k]) + 'px';
    }
    col.style.width = Math.max(MIN_WIDTH, Math.round(px)) + 'px';
    // A fixed layout with the table as wide as its columns keeps each column at its width.
    table.style.tableLayout = 'fixed';
    var total = 0;
    for (var j = 0; j < cols; j++) total += parseFloat(group.children[j].style.width) || 0;
    if (total > 0) table.style.width = Math.round(total) + 'px';
  }

  /**
   * Width of one grid column, measured from a cell that spans only that column. With `merged`,
   * a merged cell's full width is used when no single-column cell exists (the drag start case).
   */
  function columnWidth(table, index, merged) {
    var model = tableModel(table);
    if (model && model.grid) {
      for (var r = 0; r < model.grid.length; r++) {
        var cell = model.grid[r][index];
        if (cell && (cell.colSpan | 0 || 1) === 1) return cell.getBoundingClientRect().width;
      }
      var first = merged && model.grid[0] && model.grid[0][index];
      return first ? first.getBoundingClientRect().width : 0;
    }
    var row = table.rows[table.rows.length > 1 ? 1 : 0];
    return row && row.cells[index] ? row.cells[index].getBoundingClientRect().width : 0;
  }

  /** Index of the column whose right edge the handle sits on: the last column a cell covers. */
  function columnIndex(cell) {
    var idx = 0;
    var sib = cell.previousElementSibling;
    while (sib) { idx += Math.max(1, sib.colSpan | 0); sib = sib.previousElementSibling; }
    return idx + Math.max(1, cell.colSpan | 0) - 1;
  }

  /** Largest width the column at index can take without squeezing the other columns. */
  function columnRoom(editor, table, index) {
    var cells = table.rows[0] ? table.rows[0].cells : [];
    var total = 0;
    for (var i = 0; i < cells.length; i++) total += Math.max(1, cells[i].colSpan | 0);
    var others = Math.max(0, total - 1);
    return Math.max(MIN_WIDTH, editor.editable.clientWidth - 24 - others * MIN_WIDTH);
  }

  /** Adds a handle on the right edge of each header cell in the first row. */
  function addHandles(editor) {
    removeHandles(editor);
    editor.editable.querySelectorAll('table').forEach(function (table) {
      var firstRow = table.rows[0];
      if (!firstRow) return;
      Array.prototype.forEach.call(firstRow.cells, function (cell) {
        // A handle needs the table's position, so tables are positioned relative to the editor.
        var handle = document.createElement('div');
        handle.className = HANDLE_CLASS;
        handle.setAttribute('contenteditable', 'false');
        // A focusable separator: arrow keys resize, and a screen reader gets the column width.
        handle.setAttribute('role', 'separator');
        handle.setAttribute('aria-orientation', 'vertical');
        handle.setAttribute('tabindex', '0');
        handle.setAttribute('aria-label', editor.t('resizeColumn'));
        handle.setAttribute('aria-valuemin', String(MIN_WIDTH));
        handle._cell = cell;
        handle._table = table;
        handle._editor = editor;
        placeHandle(handle, cell, table);
        handle.addEventListener('keydown', function (e) { onHandleKey(e, handle); });
        table.appendChild(handle);
      });
    });
  }

  /** Positions a handle on the right edge of its cell, relative to the table's box. */
  function placeHandle(handle, cell, table) {
    var tr = table.getBoundingClientRect();
    var cr = cell.getBoundingClientRect();
    // The handle is 24 px wide with its visible line centred on the cell edge.
    handle.style.left = (cr.right - tr.left - 12) + 'px';
    handle.style.top = '0px';
    handle.style.height = tr.height + 'px';
    var index = columnIndex(cell);
    var width = Math.round(columnWidth(table, index));
    if (width > 0) handle.setAttribute('aria-valuenow', String(width));
    if (handle._editor) {
      handle.setAttribute('aria-valuemax', String(Math.round(columnRoom(handle._editor, table, index))));
    }
  }

  /** Arrow keys resize the focused column: 10 px, or 1 px with Shift. */
  function onHandleKey(e, handle) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    var table = handle._table, cell = handle._cell, editor = handle._editor;
    if (!table || !cell || !editor || !editor.editable.contains(table)) return;
    e.preventDefault();
    e.stopPropagation();
    var index = columnIndex(cell);
    var before = columnWidth(table, index, true);
    if (!(before > 0)) return;
    var step = (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 1 : 10);
    var room = columnRoom(editor, table, index);
    var want = Math.max(MIN_WIDTH, Math.min(room, Math.round(before) + step));
    if (want === Math.round(before)) return;
    setWidth(table, index, want);
    editor.afterEdit();
    // afterEdit emits 'change', which rebuilds the handles; focus the rebuilt handle for the
    // same cell so keyboard resizing continues. Match the cell first, then the table and column.
    var next = null;
    editor.editable.querySelectorAll('.' + HANDLE_CLASS).forEach(function (h) {
      if (h._cell === cell) next = h;
    });
    if (!next) {
      editor.editable.querySelectorAll('.' + HANDLE_CLASS).forEach(function (h) {
        if (!next && h._table === table && columnIndex(h._cell) === index) next = h;
      });
    }
    if (next) next.focus();
  }

  function removeHandles(editor) {
    editor.editable.querySelectorAll('.' + HANDLE_CLASS).forEach(function (h) { h.remove(); });
  }

  P._initColumnResize = function () {
    var self = this;
    var drag = null;

    // A mousedown on a handle starts a resize and stops the table's cell selection from starting.
    this.editable.addEventListener('mousedown', function (e) {
      var handle = e.target.closest && e.target.closest('.' + HANDLE_CLASS);
      if (!handle) return;
      e.preventDefault();
      e.stopPropagation();
      var cell = handle._cell;
      var index = columnIndex(cell);
      drag = { handle: handle, table: handle._table, index: index, startX: e.clientX, startW: columnWidth(handle._table, index, true) };
      document.body.style.cursor = 'col-resize';
    }, true);

    document.addEventListener('mousemove', function (e) {
      if (!drag) return;
      var want = drag.startW + (e.clientX - drag.startX);
      // Leave room for the other columns: the table cannot grow past the editor's width,
      // so a column never squeezes the rest below the minimum.
      var others = drag.table.rows[0] ? drag.table.rows[0].cells.length - 1 : 0;
      var room = Math.max(MIN_WIDTH, self.editable.clientWidth - 24 - others * MIN_WIDTH);
      setWidth(drag.table, drag.index, Math.min(want, room));
      // Widening a column moves every edge to its right, so move all of this table's handles
      // with the drag. They are rebuilt on mouseup as well, which keeps them correct after a drop.
      drag.table.querySelectorAll('.' + HANDLE_CLASS).forEach(function (h) {
        if (h._cell) placeHandle(h, h._cell, drag.table);
      });
    });

    document.addEventListener('mouseup', function () {
      if (!drag) return;
      var table = drag.table;
      drag = null;
      document.body.style.cursor = '';
      self.afterEdit();
    });

    // Keep the handles in place when the content or the window changes, and keep each
    // table's <col> count in step with its columns after an insert or delete.
    var refresh = function () {
      self.editable.querySelectorAll('table').forEach(function (table) {
        var cols = gridColumns(table);
        var group = table.querySelector(':scope > colgroup');
        if (group && cols > 0) syncCols(group, cols);
      });
      addHandles(self);
    };
    this.on('change', refresh);
    window.addEventListener('resize', refresh);
    // The window listener outlives the editor, so it is removed when the editor is destroyed.
    this.on('destroy', function () { window.removeEventListener('resize', refresh); });
    addHandles(this);
  };

  /** Sets a column's width on the table at the caret. index is 0-based; px 0 clears it. */
  P.tableSetColumnWidth = function (index, px) {
    var self = this;
    return this._withTable(function (table) {
      setWidth(table, index, px);
      addHandles(self);
    });
  };

  /** Rebuilds the handles for every table in the editable. Call after the content is replaced. */
  P._refreshColumnHandles = function () { addHandles(this); };

  AuroraDocs.colResizeHandleClass = HANDLE_CLASS;
})(window.AuroraDocs);
