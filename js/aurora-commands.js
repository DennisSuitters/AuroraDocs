/* AuroraDocs — built-in commands (toolbar buttons + shortcut keys).
 * Each command: {name, group, label, type, shortcut, run, active, enabled, popover, handlesCode}
 * Feature toggles: options.features = {bold:false, table:false, ...}
 * Shortcuts can be changed: options.shortcuts.keys = {bold: 'Mod+Alt+B'}
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;

  var FONT_SIZE_PX = null;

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
          var wrap = AuroraDocs.make('div', { class: 'aurora-palette-title-wrap' });
          var list = ed._listPopover(sizes.map(function (s) {
            return { label: s + 'px', value: s + 'px', checked: false };
          }), function (v) { ed.applyInlineStyle('font-size', v); });
          var unitSel = AuroraDocs.make('select', { 'aria-label': ed.t('fontUnit') }, units.map(function (u) {
            return AuroraDocs.make('option', { value: u, text: u });
          }));
          var custom = AuroraDocs.make('input', { type: 'number', min: '1', step: '1', value: '16', 'aria-label': ed.t('size'), style: { width: '64px' } });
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
