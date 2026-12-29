/* Plugin: print layout. A dialog and small API for the editor's page setup: page size, four
 * margins, running header and footer, page numbers and the title in the header. The settings are
 * applied to the core print and print preview commands and stored in the editor data under
 * 'printLayout', so a host can save and restore them with the document.
 *
 * Options (pluginOptions['print-layout'], also pluginOptions.printLayout, or the editor's print
 * option):
 *   pageSize: 'auto'     any CSS page size; the dialog also offers A4, Letter, Legal and A5.
 *                        'auto' stays the browser default when no header, footer or page
 *                        numbers are set. When the paginator creates pages, 'auto' uses A4
 *                        because no browser exposes its default paper size.
 *   margin: '18mm'       CSS length, or { top, right, bottom, left }
 *   header: ''           running header text, or { left, center, right }; {title}, {date},
 *                        {url} and {author} are replaced
 *   footer: ''           running footer text, or { left, center, right }
 *   pageNumbers: true    print page numbers on every page, including in Chrome
 *   pageNumberFormat: 'Page {page} of {pages}'
 *   pageNumberStart: 1   first page number
 *   firstPage            { header, footer, pageNumbers } overrides for page 1
 *   evenPage             { header, footer, pageNumbers } overrides for even pages
 *   author: ''           PDF author metadata and the {author} token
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
      printHeaderLeft: 'Header left',
      printHeaderRight: 'Header right',
      printFooterLeft: 'Footer left',
      printFooterRight: 'Footer right',
      printFirstHeader: 'First page header',
      printFirstFooter: 'First page footer',
      printFirstPageNumbers: 'Page number on first page',
      printEvenHeader: 'Even page header',
      printEvenFooter: 'Even page footer',
      printPageNumberFormat: 'Page number format',
      printPageNumberStart: 'First page number',
      printAuthor: 'Author',
      printHeaderHint: 'Use {title}, {date}, {url} and {author} in the header or footer.',
      printPageAutoHint: 'Auto uses A4 when a header, footer or page number adds page boxes; choose a paper size to print on another size.',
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
      printHeaderLeft: 'Kopfzeile links',
      printHeaderRight: 'Kopfzeile rechts',
      printFooterLeft: 'Fußzeile links',
      printFooterRight: 'Fußzeile rechts',
      printFirstHeader: 'Kopfzeile erste Seite',
      printFirstFooter: 'Fußzeile erste Seite',
      printFirstPageNumbers: 'Seitenzahl auf der ersten Seite',
      printEvenHeader: 'Kopfzeile gerade Seiten',
      printEvenFooter: 'Fußzeile gerade Seiten',
      printPageNumberFormat: 'Seitenzahlenformat',
      printPageNumberStart: 'Erste Seitennummer',
      printAuthor: 'Autor',
      printHeaderHint: 'In der Kopf- oder Fußzeile {title}, {date}, {url} und {author} verwenden.',
      printPageAutoHint: 'Automatisch nutzt A4, wenn Kopfzeile, Fußzeile oder Seitenzahlen Seitenrahmen erzeugen; wählen Sie ein anderes Papierformat zum Drucken.',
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

  function normSlots(value) {
    if (value === undefined) return '';
    if (value && typeof value === 'object') {
      return {
        left: text(value.left, '').slice(0, 200),
        center: text(value.center, '').slice(0, 200),
        right: text(value.right, '').slice(0, 200)
      };
    }
    return value == null ? '' : String(value).trim().slice(0, 200);
  }

  function normOverride(value) {
    if (!value || typeof value !== 'object') return null;
    var out = {};
    if (Object.prototype.hasOwnProperty.call(value, 'header')) out.header = normSlots(value.header);
    if (Object.prototype.hasOwnProperty.call(value, 'footer')) out.footer = normSlots(value.footer);
    if (Object.prototype.hasOwnProperty.call(value, 'pageNumbers')) out.pageNumbers = value.pageNumbers !== false;
    return Object.keys(out).length ? out : null;
  }

  function mergeOverride(has, key, src, prev) {
    var raw = has(key) ? src[key] : prev[key];
    if (!raw || typeof raw !== 'object') return null;
    var base = prev[key];
    return normOverride(Object.assign({}, base && typeof base === 'object' ? base : {}, has(key) ? raw : {}));
  }

  function copySlots(value) {
    return value && typeof value === 'object'
      ? { left: value.left || '', center: value.center || '', right: value.right || '' } : value;
  }

  function normalise(values, base) {
    var src = values && typeof values === 'object' ? values : {};
    var prev = base && typeof base === 'object' ? base : {};
    var has = function (key) { return Object.prototype.hasOwnProperty.call(src, key); };
    var rawSize = has('pageSize') ? src.pageSize : prev.pageSize;
    var size = String(rawSize == null ? '' : rawSize).trim().slice(0, 64) || 'auto';
    var formatRaw = has('pageNumberFormat') ? src.pageNumberFormat : prev.pageNumberFormat;
    var startRaw = has('pageNumberStart') ? src.pageNumberStart : prev.pageNumberStart;
    var start = parseInt(startRaw, 10);
    if (!isFinite(start) || start < 1) start = prev.pageNumberStart > 0 ? prev.pageNumberStart : 1;
    return {
      pageSize: size,
      margin: normMargin(has('margin') ? src.margin : prev.margin, prev.margin),
      header: has('header') ? normSlots(src.header) : normSlots(prev.header),
      footer: has('footer') ? normSlots(src.footer) : normSlots(prev.footer),
      pageNumbers: has('pageNumbers') ? src.pageNumbers !== false : prev.pageNumbers !== false,
      title: has('title') ? src.title !== false : prev.title !== false,
      pageNumberFormat: formatRaw === undefined ? 'Page {page} of {pages}' : String(formatRaw == null ? '' : formatRaw).slice(0, 120),
      pageNumberStart: start,
      firstPage: mergeOverride(has, 'firstPage', src, prev),
      evenPage: mergeOverride(has, 'evenPage', src, prev),
      author: has('author') ? String(src.author == null ? '' : src.author).trim().slice(0, 200) : String(prev.author || '')
    };
  }

  function copy(cfg) {
    return {
      pageSize: cfg.pageSize,
      margin: { top: cfg.margin.top, right: cfg.margin.right, bottom: cfg.margin.bottom, left: cfg.margin.left },
      header: copySlots(cfg.header),
      footer: copySlots(cfg.footer),
      pageNumbers: cfg.pageNumbers,
      title: cfg.title,
      pageNumberFormat: cfg.pageNumberFormat,
      pageNumberStart: cfg.pageNumberStart,
      firstPage: cfg.firstPage ? JSON.parse(JSON.stringify(cfg.firstPage)) : null,
      evenPage: cfg.evenPage ? JSON.parse(JSON.stringify(cfg.evenPage)) : null,
      author: cfg.author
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
        var autoHint = document.createElement('p');
        autoHint.className = 'aurora-field-hint';
        autoHint.textContent = t('printPageAutoHint');
        api.body.appendChild(autoHint);

        function slotPart(value, part) {
          if (value && typeof value === 'object') return String(value[part] == null ? '' : value[part]);
          return part === 'center' ? String(value == null ? '' : value) : '';
        }
        var marginFields = {};
        ['top', 'right', 'bottom', 'left'].forEach(function (side) {
          var labelKey = 'printMargin' + side.charAt(0).toUpperCase() + side.slice(1);
          var input = kit.input('text', current.margin[side], { 'aria-label': t(labelKey) });
          marginFields[side] = input;
          api.body.appendChild(kit.field(t(labelKey), input));
        });
        var header = kit.input('text', slotPart(current.header, 'center'), { 'aria-label': t('printHeader') });
        var footer = kit.input('text', slotPart(current.footer, 'center'), { 'aria-label': t('printFooter') });
        api.body.appendChild(kit.field(t('printHeader'), header));
        api.body.appendChild(kit.field(t('printFooter'), footer));
        var hint = document.createElement('p');
        hint.className = 'aurora-field-hint';
        hint.textContent = t('printHeaderHint');
        api.body.appendChild(hint);

        function extraField(key, value) {
          var input = kit.input('text', value == null ? '' : String(value), { 'aria-label': t(key) });
          api.body.appendChild(kit.field(t(key), input));
          return input;
        }
        var first = current.firstPage || {};
        var even = current.evenPage || {};
        var existingFirst = first;
        var existingEven = even;
        var headerLeft = extraField('printHeaderLeft', slotPart(current.header, 'left'));
        var headerRight = extraField('printHeaderRight', slotPart(current.header, 'right'));
        var footerLeft = extraField('printFooterLeft', slotPart(current.footer, 'left'));
        var footerRight = extraField('printFooterRight', slotPart(current.footer, 'right'));
        var firstHeader = extraField('printFirstHeader', slotPart(first.header, 'center'));
        var firstFooter = extraField('printFirstFooter', slotPart(first.footer, 'center'));
        var evenHeader = extraField('printEvenHeader', slotPart(even.header, 'center'));
        var evenFooter = extraField('printEvenFooter', slotPart(even.footer, 'center'));
        var pageNumberFormat = extraField('printPageNumberFormat', current.pageNumberFormat);
        var pageNumberStart = extraField('printPageNumberStart', current.pageNumberStart);
        var author = extraField('printAuthor', current.author);

        var pageNumbers = kit.checkbox(t('printPageNumbers'), current.pageNumbers);
        var title = kit.checkbox(t('printTitle'), current.title);
        var firstPageNumbers = kit.checkbox(t('printFirstPageNumbers'), !(current.firstPage && current.firstPage.pageNumbers === false));
        api.body.appendChild(pageNumbers.el);
        api.body.appendChild(title.el);
        api.body.appendChild(firstPageNumbers.el);

        function combineSlots(center, left, right) {
          var l = left.value.trim(), c = center.value.trim(), r = right.value.trim();
          return l || r ? { left: l, center: c, right: r } : c;
        }
        // The dialog edits the centre text of the override slots; keep the side slots and any
        // override fields it does not show, so opening and saving never drops them.
        function keepSides(existing, center) {
          center = String(center == null ? '' : center).trim();
          if (existing && typeof existing === 'object') {
            var next = { left: existing.left || '', center: center, right: existing.right || '' };
            return next.left || next.center || next.right ? next : '';
          }
          return center;
        }
        kit.foot(api, t('printSave'), function () {
          api.close();
          var fh = keepSides(existingFirst.header, firstHeader.value);
          var ff = keepSides(existingFirst.footer, firstFooter.value);
          var firstPage = null;
          if (fh || ff || !firstPageNumbers.input.checked) {
            firstPage = {};
            if (fh) firstPage.header = fh;
            if (ff) firstPage.footer = ff;
            if (!firstPageNumbers.input.checked) firstPage.pageNumbers = false;
          }
          var eh = keepSides(existingEven.header, evenHeader.value);
          var ef = keepSides(existingEven.footer, evenFooter.value);
          var evenPage = null;
          if (eh || ef || existingEven.pageNumbers !== undefined) {
            evenPage = {};
            if (eh) evenPage.header = eh;
            if (ef) evenPage.footer = ef;
            if (existingEven.pageNumbers !== undefined) evenPage.pageNumbers = existingEven.pageNumbers;
          }
          set({
            pageSize: pageSelect.value,
            margin: {
              top: marginFields.top.value,
              right: marginFields.right.value,
              bottom: marginFields.bottom.value,
              left: marginFields.left.value
            },
            header: combineSlots(header, headerLeft, headerRight),
            footer: combineSlots(footer, footerLeft, footerRight),
            pageNumbers: pageNumbers.input.checked,
            title: title.input.checked,
            pageNumberFormat: pageNumberFormat.value,
            pageNumberStart: pageNumberStart.value,
            firstPage: firstPage,
            evenPage: evenPage,
            author: author.value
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
