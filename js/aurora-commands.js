/* AuroraDocs — built-in commands (toolbar buttons + shortcut keys).
 * Each command: {name, group, label, type, shortcut, run, active, enabled, popover, handlesCode}
 * Feature toggles: options.features = {bold:false, table:false, ...}
 * Shortcuts can be changed: options.shortcuts.keys = {bold: 'Mod+Alt+B'}
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;

  var FONT_SIZE_PX = null;

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function localDateValue(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function localTimeValue(d) { return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function formRow(ed, labelKey, control) {
    var row = AuroraDocs.make('label', { class: 'aurora-command-row' });
    row.appendChild(AuroraDocs.make('span', { text: ed.t(labelKey) }));
    row.appendChild(control);
    return row;
  }
  function popoverButton(ed, labelKey, onClick) {
    var b = AuroraDocs.make('button', { type: 'button', text: ed.t(labelKey) });
    b.addEventListener('click', onClick);
    return b;
  }

  P._registerCoreCommands = function () {
    var self = this;
    var cmds = [
      { name: 'undo', group: 'history', shortcut: 'Mod+z', run: function (ed) { ed.undo(); }, codeFallback: null },
      { name: 'redo', group: 'history', shortcut: 'Mod+Shift+z', run: function (ed) { ed.redo(); } },

      { name: 'blockType', group: 'text', type: 'block', label: 'blockType', text: 'paragraph',
        popover: function (ed) {
          var names = { p: 'paragraph', h1: 'heading1', h2: 'heading2', h3: 'heading3', blockquote: 'quote', pre: 'preformatted' };
          return ed._listPopover((ed.options.blockTypes || ['p']).map(function (b) {
            return { label: ed.t(names[b] || b), value: b, checked: ed.getBlockType() === b, style: b === 'p' ? null : null };
          }), function (v) { ed.setBlockType(v); });
        },
        active: function (ed) { return ed.getBlockType() !== 'p'; } },

      { name: 'font', group: 'font', type: 'font', label: 'font', text: 'noFont',
        popover: function (ed) {
          var cur = ed.getFontAtCaret();
          return ed._listPopover((ed.options.fonts || []).map(function (f) {
            return { label: f.name, value: f.family, checked: ed._fontNameFor(cur.family) === f.name, style: { fontFamily: f.family } };
          }), function (v) { ed.applyInlineStyle('font-family', v); });
        } },

      { name: 'fontSize', group: 'font', type: 'font', label: 'fontSize', text: '16px', panelRole: 'group',
        popover: function (ed) {
          var sizes = ed.options.fontSizes || [];
          var units = ed.options.fontUnits || ['px'];
          var curSize = ed.getFontAtCaret().size || '';
          var values = sizes.map(function (s) { return s + 'px'; });
          // The current size is marked even when it comes from CSS or a custom value, so the menu
          // shows which size is active instead of an unchecked list.
          if (curSize && values.indexOf(curSize) < 0) {
            values.push(curSize);
            values.sort(function (a, b) { return parseFloat(a) - parseFloat(b); });
          }
          var wrap = AuroraDocs.make('div', { class: 'aurora-palette-title-wrap' });
          var list = ed._listPopover(values.map(function (v) {
            return { label: v, value: v, checked: v === curSize };
          }), function (v) { ed.applyInlineStyle('font-size', v); });
          var unitSel = AuroraDocs.make('select', { 'aria-label': ed.t('fontUnit') }, units.map(function (u) {
            return AuroraDocs.make('option', { value: u, text: u });
          }));
          var custom = AuroraDocs.make('input', { type: 'number', min: '1', step: '1', value: String(parseFloat(curSize) || 16), 'aria-label': ed.t('size'), style: { width: '64px' } });
          var apply = AuroraDocs.make('button', { type: 'button', text: ed.t('applyFont') });
          apply.addEventListener('click', function () {
            ed._closePopover(); ed._restoreRange();
            if (custom.value) ed.applyInlineStyle('font-size', custom.value + unitSel.value);
          });
          wrap.appendChild(list);
          var row = AuroraDocs.make('div', { class: 'aurora-cm-row', style: { padding: '6px 4px', display: 'flex', gap: '4px', alignItems: 'center' } }, [custom, unitSel, apply]);
          wrap.appendChild(row);
          return wrap;
        } },

      { name: 'bold', group: 'inline', shortcut: 'Mod+b', run: function (ed) { ed.toggleInline('bold'); },
        active: function (ed) { return ed.isInlineActive('bold'); } },
      { name: 'italic', group: 'inline', shortcut: 'Mod+i', run: function (ed) { ed.toggleInline('italic'); },
        active: function (ed) { return ed.isInlineActive('italic'); } },
      { name: 'underline', group: 'inline', shortcut: 'Mod+u', run: function (ed) { ed.toggleInline('underline'); },
        active: function (ed) { return ed.isInlineActive('underline'); } },
      { name: 'strike', group: 'inline', shortcut: 'Mod+Shift+x', run: function (ed) { ed.toggleInline('strike'); },
        active: function (ed) { return ed.isInlineActive('strike'); } },
      { name: 'clear', group: 'inline', shortcut: 'Mod+\\', run: function (ed) { ed.clearFormatting(); } },

      { name: 'textCase', group: 'inline', type: 'popover', label: 'textCase', icon: 'font', defaultToolbar: false, noRibbon: true, plainSafe: true,
        popover: function (ed) {
          return ed._listPopover([
            { label: ed.t('textCaseUpper'), value: 'upper' },
            { label: ed.t('textCaseLower'), value: 'lower' },
            { label: ed.t('textCaseTitle'), value: 'title' },
            { label: ed.t('textCaseSentence'), value: 'sentence' }
          ], function (value) { ed.setTextCase(value); });
        } },
      { name: 'textCaseUpper', group: 'inline', label: 'textCaseUpper', icon: 'font', defaultToolbar: false, noRibbon: true, plainSafe: true,
        run: function (ed) { ed.setTextCase('upper'); } },
      { name: 'textCaseLower', group: 'inline', label: 'textCaseLower', icon: 'font', defaultToolbar: false, noRibbon: true, plainSafe: true,
        run: function (ed) { ed.setTextCase('lower'); } },
      { name: 'textCaseTitle', group: 'inline', label: 'textCaseTitle', icon: 'font', defaultToolbar: false, noRibbon: true, plainSafe: true,
        run: function (ed) { ed.setTextCase('title'); } },
      { name: 'textCaseSentence', group: 'inline', label: 'textCaseSentence', icon: 'font', defaultToolbar: false, noRibbon: true, plainSafe: true,
        run: function (ed) { ed.setTextCase('sentence'); } },

      { name: 'spacing', group: 'text', type: 'popover', label: 'spacing', icon: 'align-left', defaultToolbar: false, noRibbon: true, handlesCode: false,
        popover: function (ed) {
          var cur = ed.getSpacing();
          var fields = [
            ['lineHeight', '1.5'], ['letterSpacing', '0.05em'], ['wordSpacing', '0.1em'],
            ['marginBefore', '0'], ['marginAfter', '12px'], ['firstLineIndent', '0']
          ];
          var wrap = AuroraDocs.make('div', { class: 'aurora-command-form' });
          var inputs = {};
          fields.forEach(function (f) {
            var input = AuroraDocs.make('input', { type: 'text', value: cur[f[0]] || '', placeholder: f[1], 'aria-label': ed.t(f[0]) });
            inputs[f[0]] = input;
            var key = f[0] === 'marginBefore' ? 'spaceBefore' : f[0] === 'marginAfter' ? 'spaceAfter' : f[0];
            wrap.appendChild(formRow(ed, key, input));
          });
          var apply = popoverButton(ed, 'apply', function () {
            var values = {};
            fields.forEach(function (f) { values[f[0]] = inputs[f[0]].value; });
            ed._closePopover(); ed._restoreRange();
            if (!ed.setSpacing(values)) ed.notify(ed.t('spacingInvalid'), 'error');
          });
          var clear = popoverButton(ed, 'clear', function () {
            var values = {};
            fields.forEach(function (f) { values[f[0]] = ''; });
            ed._closePopover(); ed._restoreRange();
            ed.setSpacing(values);
          });
          wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-command-actions' }, [clear, apply]));
          return wrap;
        } },

      { name: 'listStyle', group: 'lists', type: 'popover', label: 'listStyle', icon: 'ol', defaultToolbar: false, noRibbon: true, handlesCode: false,
        popover: function (ed) {
          var cur = ed.getListStyle();
          if (!cur) return AuroraDocs.make('div', { class: 'aurora-command-note', text: ed.t('listStyleNone') });
          var wrap = AuroraDocs.make('div', { class: 'aurora-command-form' });
          if (cur.tag === 'ol') {
            var start = AuroraDocs.make('input', { type: 'number', min: '-9999', max: '9999', step: '1', value: String(cur.start),
              'aria-label': ed.t('listStart') });
            var num = AuroraDocs.make('select', { 'aria-label': ed.t('listNumbering') }, [
              ['decimal', 'listDecimal'], ['lower-alpha', 'listLowerAlpha'], ['upper-alpha', 'listUpperAlpha'],
              ['lower-roman', 'listLowerRoman'], ['upper-roman', 'listUpperRoman']
            ].map(function (o) { return AuroraDocs.make('option', { value: o[0], text: ed.t(o[1]) }); }));
            num.value = cur.numbering;
            wrap.appendChild(formRow(ed, 'listStart', start));
            wrap.appendChild(formRow(ed, 'listNumbering', num));
            var cont = popoverButton(ed, 'continueNumbering', function () {
              ed._closePopover(); ed._restoreRange();
              ed.setListStyle({ continue: true, numbering: num.value });
            });
            var apply = popoverButton(ed, 'apply', function () {
              ed._closePopover(); ed._restoreRange();
              ed.setListStyle({ start: start.value, numbering: num.value });
            });
            wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-command-actions' }, [cont, apply]));
          } else {
            var bullet = AuroraDocs.make('select', { 'aria-label': ed.t('listBullet') }, [
              ['disc', 'listDisc'], ['circle', 'listCircle'], ['square', 'listSquare'], ['none', 'listNone']
            ].map(function (o) { return AuroraDocs.make('option', { value: o[0], text: ed.t(o[1]) }); }));
            bullet.value = cur.bullet;
            wrap.appendChild(formRow(ed, 'listBullet', bullet));
            wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-command-actions' }, [
              popoverButton(ed, 'apply', function () {
                ed._closePopover(); ed._restoreRange();
                ed.setListStyle({ bullet: bullet.value });
              })
            ]));
          }
          return wrap;
        } },

      { name: 'dateTime', group: 'insert', type: 'popover', label: 'dateTime', icon: 'word-count', defaultToolbar: false, noRibbon: true, plainSafe: true,
        popover: function (ed) {
          var now = new Date();
          var mode = AuroraDocs.make('select', { 'aria-label': ed.t('dateTime') }, [
            ['date', 'dateOnly'], ['time', 'timeOnly'], ['datetime', 'dateTimeBoth']
          ].map(function (o) { return AuroraDocs.make('option', { value: o[0], text: ed.t(o[1]) }); }));
          var date = AuroraDocs.make('input', { type: 'date', value: localDateValue(now), 'aria-label': ed.t('dateOnly') });
          var time = AuroraDocs.make('input', { type: 'time', value: localTimeValue(now), 'aria-label': ed.t('timeOnly') });
          var dateRow = formRow(ed, 'dateOnly', date);
          var timeRow = formRow(ed, 'timeOnly', time);
          timeRow.hidden = true;
          mode.addEventListener('change', function () {
            dateRow.hidden = mode.value === 'time';
            timeRow.hidden = mode.value === 'date';
          });
          var wrap = AuroraDocs.make('div', { class: 'aurora-command-form' });
          wrap.appendChild(formRow(ed, 'dateTime', mode));
          wrap.appendChild(dateRow);
          wrap.appendChild(timeRow);
          wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-command-actions' }, [
            popoverButton(ed, 'insert', function () {
              var opts = { mode: mode.value, date: date.value, time: time.value };
              ed._closePopover(); ed._restoreRange();
              if (!ed.insertDateTime(opts)) ed.notify(ed.t('dateTimeInvalid'), 'error');
            })
          ]));
          return wrap;
        } },

      { name: 'foreColor', group: 'colour', type: 'color', label: 'foreColor', panelRole: 'group', swatch: '#e11d48',
        popover: function (ed) { return ed._paletteContent(function (c) { ed.applyInlineStyle('color', c); }, 'foreColor'); } },
      { name: 'backColor', group: 'colour', type: 'color', label: 'backColor', panelRole: 'group', swatch: '#fef08a',
        popover: function (ed) { return ed._paletteContent(function (c) { ed.applyInlineStyle('background-color', c); }, 'backColor'); } },

      { name: 'alignLeft', group: 'align', label: 'alignLeft', shortcut: 'Mod+Shift+l', run: function (ed) { ed.setAlign('left'); } },
      { name: 'alignCenter', group: 'align', label: 'alignCenter', shortcut: 'Mod+Shift+e', run: function (ed) { ed.setAlign('center'); } },
      { name: 'alignRight', group: 'align', label: 'alignRight', shortcut: 'Mod+Shift+r', run: function (ed) { ed.setAlign('right'); } },

      { name: 'ul', group: 'lists', shortcut: 'Mod+Shift+8', run: function (ed) { ed.toggleList('ul'); },
        active: function (ed) { return ed._inList('UL'); } },
      { name: 'ol', group: 'lists', shortcut: 'Mod+Shift+7', run: function (ed) { ed.toggleList('ol'); },
        active: function (ed) { return ed._inList('OL'); } },
      { name: 'indent', group: 'lists', shortcut: 'Mod+]', run: function (ed) { ed.indent(); } },
      { name: 'outdent', group: 'lists', shortcut: 'Mod+[', run: function (ed) { ed.outdent(); } },

      { name: 'table', group: 'insert', shortcut: 'Mod+Alt+t', run: function (ed) { ed.openModal('table'); } },
      { name: 'image', group: 'insert', shortcut: 'Mod+Alt+i', run: function (ed) { ed.openModal('image', { target: ed._ctxTarget && ed._ctxTarget.nodeName === 'IMG' ? ed._ctxTarget : null }); } },
      { name: 'link', group: 'insert', shortcut: 'Mod+k', run: function (ed) { ed.openModal('link', { target: ed._linkAtCaret() }); },
        active: function (ed) { return !!ed._linkAtCaret(); } },
      { name: 'video', group: 'insert', shortcut: 'Mod+Alt+v', run: function (ed) { ed.openModal('video'); } },
      { name: 'audio', group: 'insert', shortcut: 'Mod+Alt+a', run: function (ed) { ed.openModal('audio'); } },

      { name: 'code', group: 'view', type: 'button', shortcut: 'Mod+Alt+c', handlesCode: true,
        run: function (ed) { ed.setMode(ed.mode === 'code' ? 'wysiwyg' : 'code'); },
        active: function (ed) { return ed.mode === 'code'; } },

      { name: 'save', group: 'file', shortcut: 'Mod+s', handlesCode: true,
        run: function (ed) { ed.save().catch(function () {}); } },

      { name: 'help', group: 'about', shortcut: 'F1', handlesCode: true, run: function (ed) { ed.openModal('help'); } },
      { name: 'about', group: 'about', handlesCode: true, run: function (ed) { ed.openModal('about'); } }
    ];

    cmds.forEach(function (c) {
      if (c.name === 'table' && !AuroraDocs.hasTables) { return; }   // lite build
      if (c.name === 'undo' || c.name === 'redo') { c.handlesCode = false; }
      if (self.features[c.name] === false) { return; }
      self.commands.set(c.name, Object.assign({ type: 'button', label: c.name }, c));
    });
    // Commands that should not be shown in the toolbar (their shortcuts still work).
    // Handled by the 'hidden' flag set through features / addCommand.
    this.commands.forEach(function (cmd) {
      if (cmd.name === 'clear' && !cmd.label) cmd.label = 'clear';
    });
  };

  /** Inserts a localized <time datetime> for a date, a time or both. */
  P.insertDateTime = function (options) {
    var opts = options instanceof Date ? { mode: 'datetime', value: options } : Object.assign({}, options || {});
    var now = opts.value instanceof Date ? opts.value : new Date();
    var mode = opts.mode || 'date';
    if (mode !== 'date' && mode !== 'time' && mode !== 'datetime') return false;
    var dateStr = opts.date ? String(opts.date) : localDateValue(now);
    var timeStr = opts.time ? String(opts.time) : localTimeValue(now);
    var dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    var tm = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(timeStr);
    if (mode !== 'time' && !dm) return false;
    if (mode !== 'date' && !tm) return false;
    var y = dm ? Number(dm[1]) : now.getFullYear();
    var mo = dm ? Number(dm[2]) : now.getMonth() + 1;
    var d = dm ? Number(dm[3]) : now.getDate();
    var hh = tm ? Number(tm[1]) : now.getHours();
    var mm = tm ? Number(tm[2]) : now.getMinutes();
    var ss = tm && tm[3] ? Number(tm[3]) : 0;
    var date = new Date(y, mo - 1, d, hh, mm, ss);
    if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d
      || hh > 23 || mm > 59 || ss > 59) return false;
    var datetime;
    if (mode === 'date') datetime = dateStr;
    else if (mode === 'time') datetime = pad2(hh) + ':' + pad2(mm) + (tm && tm[3] ? ':' + pad2(ss) : '');
    else {
      var off = -date.getTimezoneOffset();
      var sign = off >= 0 ? '+' : '-';
      var abs = Math.abs(off);
      datetime = dateStr + 'T' + pad2(hh) + ':' + pad2(mm) + ':' + pad2(ss)
        + sign + pad2(Math.floor(abs / 60)) + ':' + pad2(abs % 60);
    }
    var locale = opts.locale || this.options.lang || (document.documentElement && document.documentElement.lang) || undefined;
    var display;
    try {
      if (mode === 'date') display = new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(date);
      else if (mode === 'time') display = new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(date);
      else display = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
    } catch (e) {
      if (mode === 'date') display = dateStr;
      else if (mode === 'time') display = pad2(hh) + ':' + pad2(mm);
      else display = dateStr + ' ' + pad2(hh) + ':' + pad2(mm);
    }
    var esc = AuroraDocs.escapeText;
    this.insertHTML('<time datetime="' + esc(datetime) + '">' + esc(display) + '</time>');
    return true;
  };

  /** True when the caret is inside a list of the given tag (UL or OL). */
  P._inList = function (tag) {
    var r = this._currentRange();
    if (!r) return false;
    var n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    while (n && n !== this.editable) {
      if (n.nodeName === tag) return true;
      n = n.parentNode;
    }
    return false;
  };

  /** The <img> around the caret, if any. */
  P._imageAtCaret = function () {
    var r = this._currentRange();
    if (!r) return null;
    if (r.startContainer.nodeName === 'IMG') return r.startContainer;
    if (r.startContainer.nodeType === 1) {
      var at = r.startContainer.childNodes[r.startOffset];
      if (at && at.nodeName === 'IMG') return at;
    }
    var n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    while (n && n !== this.editable) {
      if (n.nodeName === 'IMG') return n;
      n = n.parentNode;
    }
    return null;
  };

  /** The <a> around the caret, if any. */
  P._linkAtCaret = function () {
    var r = this._currentRange();
    if (!r) return null;
    var n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    while (n && n !== this.editable) {
      // Footnote references and their back-links are not links to edit: the footnotes plugin owns them.
      if (n.nodeName === 'A' && !(n.closest && n.closest('sup.footnote-ref, section.footnotes'))) return n;
      n = n.parentNode;
    }
    return null;
  };

  /** Run a registered command by name (for plugins and external callers). */
  P.exec = function (name, arg) {
    var cmd = this.commands.get(name);
    if (!cmd) throw new Error('AuroraDocs: no command "' + name + '"');
    if (typeof cmd.run === 'function') return cmd.run.call(cmd, this, null, arg);
  };

  /** Rebuilds the core command list when a feature flag changes after init. */
  P._refreshCoreCommands = function () {
    this._registerCoreCommands();
    this._renderToolbar();
  };
})(window.AuroraDocs);
