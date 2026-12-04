/* Plugin: table cell styling. A toolbar control that styles the selected table
 * cells: background colour, border colour, border width, and text alignment.
 * The styles are inline (style attributes on the <td>/<th>), so they survive
 * copy and paste and round-trip through getHTML()/setHTML().
 *
 * Select cells (click and drag, or place the caret in a cell), then pick a style.
 * Options: {colors: [...] palette, borders: [...] widths, onChange: fn(styles)}
 * Also exposes api.apply(styles), api.clear().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      'cell-style': 'Cell style', cellBg: 'Cell background', cellBorder: 'Border colour',
      cellBorderWidth: 'Border width', cellAlign: 'Cell alignment', cellClear: 'Clear cell style',
      cellNoTable: 'Place the caret in a table first.', cellAlignTop: 'Top', cellAlignMiddle: 'Middle',
      cellAlignBottom: 'Bottom', cellNone: 'None'
    },
    de: {
      'cell-style': 'Zellenformat',
      cellBg: 'Zellhintergrund',
      cellBorder: 'Rahmenfarbe',
      cellBorderWidth: 'Rahmenbreite',
      cellAlign: 'Zellausrichtung',
      cellClear: 'Zellformat entfernen',
      cellNoTable: 'Setzen Sie den Cursor zuerst in eine Tabelle.',
      cellAlignTop: 'Oben',
      cellAlignMiddle: 'Mitte',
      cellAlignBottom: 'Unten',
      cellNone: 'Keine'
    }
  };

  var DEFAULT_COLORS = ['#ffffff', '#fef3c7', '#dcfce7', '#dbeafe', '#fce7f3', '#e5e7eb', '#1f2937'];
  var DEFAULT_BORDERS = [1, 2, 3];

  function selectedCells(ed) {
    return ed._selectedCells ? ed._selectedCells() : [];
  }

  function styleCells(ed, cells, styles) {
    cells.forEach(function (td) {
      Object.keys(styles).forEach(function (prop) {
        if (styles[prop] === null) td.style.removeProperty(prop);
        else td.style.setProperty(prop, styles[prop]);
      });
    });
  }

  AuroraDocs.registerPlugin({
    name: 'cell-style',
    displayName: 'Table cell style',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ colors: DEFAULT_COLORS, borders: DEFAULT_BORDERS, onChange: null }, opts || {});

      // Apply styles to the selected cells, with undo and change events.
      function apply(styles) {
        var cells = selectedCells(ed);
        if (!cells.length) { ed.notify(ed.t('cellNoTable'), 'error'); return false; }
        ed._pushHistory();
        styleCells(ed, cells, styles);
        ed.afterEdit();
        if (typeof cfg.onChange === 'function') cfg.onChange.call(ed, styles, cells.length);
        return true;
      }

      // A list of plain buttons. Used inside a group panel, where menu items would be invalid.
      function plainList(items, onPick) {
        var list = AuroraDocs.make('div', { class: 'aurora-popover-list' });
        items.forEach(function (it) {
          var b = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: it.label });
          b.addEventListener('mousedown', function (e) { e.preventDefault(); });
          b.addEventListener('click', function () { ed._closePopover(); ed._restoreRange(); onPick(it.value); });
          list.appendChild(b);
        });
        return list;
      }

      function swatch(hex, title, onPick) {
        var b = AuroraDocs.make('button', {
          type: 'button', class: 'aurora-swatch', title: title, 'aria-label': title,
          style: { background: hex }
        });
        b.addEventListener('mousedown', function (e) { e.preventDefault(); });
        b.addEventListener('click', function () { ed._closePopover(); ed._restoreRange(); onPick(hex); });
        return b;
      }

      function section(titleKey, body) {
        return AuroraDocs.make('div', { class: 'aurora-cell-section' }, [
          AuroraDocs.make('div', { class: 'aurora-cm-title', text: ed.t(titleKey) }),
          body
        ]);
      }

      ed.addCommand({
        name: 'cell-style', group: 'insert', type: 'popover', label: 'cell-style', panelRole: 'group',
        active: function (ed2) { return selectedCells(ed2).length > 0; },
        enabled: function (ed2) { return !!ed2._tableAt(); },
        popover: function () {
          var wrap = AuroraDocs.make('div', { class: 'aurora-palette-title-wrap aurora-cell-style' });

          var bg = AuroraDocs.make('div', { class: 'aurora-swatch-row' });
          cfg.colors.forEach(function (c) {
            bg.appendChild(swatch(c, ed.t('cellBg') + ' ' + c, function (hex) { apply({ 'background-color': hex }); }));
          });
          wrap.appendChild(section('cellBg', bg));

          var border = AuroraDocs.make('div', { class: 'aurora-swatch-row' });
          cfg.colors.forEach(function (c) {
            border.appendChild(swatch(c, ed.t('cellBorder') + ' ' + c, function (hex) {
              apply({ 'border-color': hex, 'border-style': 'solid' });
            }));
          });
          wrap.appendChild(section('cellBorder', border));

          var widths = plainList(cfg.borders.map(function (w) {
            return { label: w + 'px', value: w };
          }), function (w) { apply({ 'border-width': w + 'px', 'border-style': 'solid' }); });
          wrap.appendChild(section('cellBorderWidth', widths));

          var align = plainList([
            { label: ed.t('alignLeft'), value: 'left' },
            { label: ed.t('alignCenter'), value: 'center' },
            { label: ed.t('alignRight'), value: 'right' }
          ], function (v) { apply({ 'text-align': v }); });
          wrap.appendChild(section('cellAlign', align));

          var clear = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('cellClear') });
          clear.addEventListener('mousedown', function (e) { e.preventDefault(); });
          clear.addEventListener('click', function () {
            ed._closePopover(); ed._restoreRange();
            apply({ 'background-color': null, 'border-color': null, 'border-style': null, 'border-width': null, 'text-align': null });
          });
          wrap.appendChild(clear);
          return wrap;
        }
      });

      return {
        apply: apply,
        clear: function () {
          return apply({ 'background-color': null, 'border-color': null, 'border-style': null, 'border-width': null, 'text-align': null });
        }
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);
