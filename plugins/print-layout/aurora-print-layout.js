/* Plugin: print layout. A dialog and small API for the editor's page setup: page size, four
 * margins, running header and footer, page numbers and the title in the header. The settings are
 * applied to the core print and print preview commands and stored in the editor data under
 * 'printLayout', so a host can save and restore them with the document.
 *
 * Options (pluginOptions['print-layout'], also pluginOptions.printLayout, or the editor's print
 * option):
 *   pageSize: 'auto'     any CSS page size; the dialog also offers A4, Letter, Legal and A5.
 *                        With page numbers on, 'auto' uses A4 because no browser exposes its
 *                        default paper size.
 *   margin: '18mm'       CSS length, or { top, right, bottom, left }
 *   header: ''           running header; {title}, {date} and {url} are replaced
 *   footer: ''           running footer
 *   pageNumbers: true    print "Page N of M" on every page, including in Chrome
 *   title: true          print the document title in the header when no header is set
 *
 * A host restores saved data with editor.setData('printLayout', saved) or api.set(saved); the next
 * options(), dialog open or print command picks it up.
 *
 * Public API (editor.getPlugin('print-layout')):
 *   options()          a copy of the current print settings
 *   set(values)        validates, stores and applies new settings; marks the document
 *                      changed so the host saves the new data; returns the settings
 *   preview()          opens the print preview with the current settings
 *   print()            prints the document with the current settings
 */
(function (AuroraDocs) {
  'use strict';

  var KEY = 'printLayout';
  var PAGE_SIZES = ['auto', 'A4', 'Letter', 'Legal', 'A5'];

  var strings = {
    en: {
      printLayout: 'Print layout',
      printLayoutTitle: 'Print layout',
      printPageSize: 'Page size',
      printPageAuto: 'Browser default',
      printMarginTop: 'Top margin',
      printMarginRight: 'Right margin',
      printMarginBottom: 'Bottom margin',
      printMarginLeft: 'Left margin',
      printHeader: 'Header',
      printFooter: 'Footer',
      printHeaderHint: 'Use {title}, {date} and {url} in the header or footer.',
      printPageNumbers: 'Page numbers',
      printTitle: 'Title in header',
      printSave: 'Save print layout',
      printSaved: 'Print layout saved'
    },
    de: {
      printLayout: 'Drucklayout',
      printLayoutTitle: 'Drucklayout',
      printPageSize: 'Seitengröße',
      printPageAuto: 'Browser-Standard',
      printMarginTop: 'Oberer Rand',
      printMarginRight: 'Rechter Rand',
      printMarginBottom: 'Unterer Rand',
      printMarginLeft: 'Linker Rand',
      printHeader: 'Kopfzeile',
      printFooter: 'Fußzeile',
      printHeaderHint: 'In der Kopf- oder Fußzeile {title}, {date} und {url} verwenden.',
      printPageNumbers: 'Seitenzahlen',
      printTitle: 'Titel in der Kopfzeile',
      printSave: 'Drucklayout speichern',
      printSaved: 'Drucklayout gespeichert'
    }
  };

  function text(value, fallback) {
    return String(value == null ? '' : value).trim() || fallback;
  }

  function normMargin(value, fallback) {
    var base = fallback && typeof fallback === 'object' ? fallback : {};
    if (typeof value === 'string' && value.trim()) {
      return { top: value.trim(), right: value.trim(), bottom: value.trim(), left: value.trim() };
    }
    var obj = value && typeof value === 'object' ? value : {};
    return {
      top: text(obj.top, text(base.top, '18mm')),
      right: text(obj.right, text(base.right, '18mm')),
      bottom: text(obj.bottom, text(base.bottom, '18mm')),
      left: text(obj.left, text(base.left, '18mm'))
    };
  }

  function normalise(values, base) {
    var src = values && typeof values === 'object' ? values : {};
    var prev = base && typeof base === 'object' ? base : {};
    var has = function (key) { return Object.prototype.hasOwnProperty.call(src, key); };
    var rawSize = has('pageSize') ? src.pageSize : prev.pageSize;
    var size = String(rawSize == null ? '' : rawSize).trim().slice(0, 64) || 'auto';
    return {
      pageSize: size,
      margin: normMargin(has('margin') ? src.margin : prev.margin, prev.margin),
      header: has('header') ? String(src.header == null ? '' : src.header).trim().slice(0, 200) : String(prev.header || ''),
      footer: has('footer') ? String(src.footer == null ? '' : src.footer).trim().slice(0, 200) : String(prev.footer || ''),
      pageNumbers: has('pageNumbers') ? src.pageNumbers !== false : prev.pageNumbers !== false,
      title: has('title') ? src.title !== false : prev.title !== false
    };
  }

  function copy(cfg) {
    return {
      pageSize: cfg.pageSize,
      margin: { top: cfg.margin.top, right: cfg.margin.right, bottom: cfg.margin.bottom, left: cfg.margin.left },
      header: cfg.header,
      footer: cfg.footer,
      pageNumbers: cfg.pageNumbers,
      title: cfg.title
    };
  }

  AuroraDocs.registerPlugin({
    name: 'print-layout',
    displayName: 'Print layout',
    strings: strings,

    init: function (ed, options) {
      var all = (ed.options && ed.options.pluginOptions) || {};
      var configured = Object.assign({},
        all.printLayout && typeof all.printLayout === 'object' ? all.printLayout : {},
        options && typeof options === 'object' ? options : {});
      var t = function (key) { return ed.t(key); };

      function stored() {
        var data = ed.getData(KEY);
        return data && typeof data === 'object' ? data : null;
      }

      function apply() {
        ed.options.print = copy(current);
      }

      function sync() {
        var data = stored();
        if (data) {
          var next = normalise(data);
          if (JSON.stringify(next) !== JSON.stringify(current)) {
            current = next;
            apply();
          }
        }
        return current;
      }

      var initial = stored() || (Object.keys(configured).length ? configured
        : (ed.options.print && typeof ed.options.print === 'object' ? ed.options.print : null));
      var current = normalise(initial || {});
      if (stored() || Object.keys(configured).length) apply();

      function set(values) {
        sync();
        current = normalise(values, current);
        apply();
        ed.setData(KEY, copy(current));
        ed.afterEdit();
        // The settings are document data, so they are unsaved work even when the HTML is the same.
        if (ed._setDirty) ed._setDirty(true);
        ed.notify(t('printSaved'), 'ok', 1500);
        ed.emit('print-layout:change', { config: copy(current) });
        return copy(current);
      }

      function preview() {
        sync();
        apply();
        return ed.printPreview();
      }

      function printDoc() {
        sync();
        apply();
        ed.print();
      }

      ed.registerModal('print-layout', function (api) {
        sync();
        var kit = AuroraDocs.dialog;
        var sizes = PAGE_SIZES.slice();
        if (sizes.indexOf(current.pageSize) < 0) sizes.push(current.pageSize);
        var pageSelect = kit.select(sizes.map(function (size) {
          return [size, size === 'auto' ? t('printPageAuto') : size];
        }), null, current.pageSize);
        api.body.appendChild(kit.field(t('printPageSize'), pageSelect));

        var marginFields = {};
        ['top', 'right', 'bottom', 'left'].forEach(function (side) {
          var labelKey = 'printMargin' + side.charAt(0).toUpperCase() + side.slice(1);
          var input = kit.input('text', current.margin[side], { 'aria-label': t(labelKey) });
          marginFields[side] = input;
          api.body.appendChild(kit.field(t(labelKey), input));
        });
        var header = kit.input('text', current.header, { 'aria-label': t('printHeader') });
        var footer = kit.input('text', current.footer, { 'aria-label': t('printFooter') });
        api.body.appendChild(kit.field(t('printHeader'), header));
        api.body.appendChild(kit.field(t('printFooter'), footer));
        var hint = document.createElement('p');
        hint.className = 'aurora-field-hint';
        hint.textContent = t('printHeaderHint');
        api.body.appendChild(hint);

        var pageNumbers = kit.checkbox(t('printPageNumbers'), current.pageNumbers);
        var title = kit.checkbox(t('printTitle'), current.title);
        api.body.appendChild(pageNumbers.el);
        api.body.appendChild(title.el);

        kit.foot(api, t('printSave'), function () {
          api.close();
          set({
            pageSize: pageSelect.value,
            margin: {
              top: marginFields.top.value,
              right: marginFields.right.value,
              bottom: marginFields.bottom.value,
              left: marginFields.left.value
            },
            header: header.value,
            footer: footer.value,
            pageNumbers: pageNumbers.input.checked,
            title: title.input.checked
          });
        });
        setTimeout(function () { pageSelect.focus(); }, 0);
      });

      ed.addCommand({
        name: 'printLayout', group: 'file', type: 'button', label: 'printLayout', icon: 'print',
        run: function () { ed.openModal('print-layout', { title: 'printLayoutTitle' }); }
      });

      return {
        options: function () { return copy(sync()); },
        set: set,
        preview: preview,
        print: printDoc
      };
    }
  });
})(window.AuroraDocs);
