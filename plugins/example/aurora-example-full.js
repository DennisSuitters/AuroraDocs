/* Complete example plugin for AuroraDocs.
 * Shows every extension point a plugin can use:
 *   1. plugin metadata + language strings          (name, strings)
 *   2. init(editor, options) with lifecycle         (init / destroy)
 *   3. toolbar buttons                               (addCommand: run, active, enabled, popover)
 *   4. keyboard shortcuts                            (registerShortcut, shortcut on a command)
 *   5. modals (native <dialog>)                      (registerModal + openModal)
 *   6. context menu entries                          (addContextMenuHook, openContextMenu)
 *   7. reading and changing editor data              (getHTML, setHTML, getText, insertHTML,
 *                                                     insertNode, getData/setData, toggleInline,
 *                                                     applyInlineStyle, setBlockType, toggleList,
 *                                                     insertTable, setStatus/notify, save)
 *   8. events                                        (on/off/emit: ready, change, focus, blur, save, data)
 *   9. paste handling                                (addPasteHandler)
 *  10. feature toggles                               (setFeature, hasCommand, setTheme, setMode)
 *
 * Load after auroradocs.js and its modules, then pass 'example' in options.plugins.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      exampleBtn: 'Highlight note', exampleTitle: 'Example plugin', exampleInfo: 'This is the example plugin.',
      exampleNote: 'Note', exampleCount: 'Example: {n} blocks', exampleSaved: 'Example saved',
      exampleAdd: 'Insert a greeting', exampleGreeting: 'Hello from the example plugin!',
      exampleShowData: 'Show stored data', exampleDataShown: 'Stored: {v}',
      exampleMenu: 'Example plugin', exampleModalFields: 'Greeting text', exampleTableBtn: 'Insert 2×2 table',
      exampleDescribe: 'Describe image…'
    },
    de: {
      exampleBtn: 'Hervorhebung',
      exampleTitle: 'Beispiel-Plugin',
      exampleInfo: 'Dies ist das Beispiel-Plugin.',
      exampleNote: 'Hinweis',
      exampleCount: 'Beispiel: {n} Blöcke',
      exampleSaved: 'Beispiel gespeichert',
      exampleAdd: 'Begrüßung einfügen',
      exampleGreeting: 'Hallo vom Beispiel-Plugin!',
      exampleShowData: 'Gespeicherte Daten anzeigen',
      exampleDataShown: 'Gespeichert: {v}',
      exampleMenu: 'Beispiel-Plugin',
      exampleDescribe: 'Bild beschreiben…',
      exampleModalFields: 'Begrüßungstext',
      exampleTableBtn: '2×2-Tabelle einfügen'
    }
  };

  AuroraDocs.registerPlugin({
    name: 'example',
    displayName: 'Example',
    strings: strings,

    init: function (ed, opts) {
      var self = this;
      var cfg = Object.assign({ noteClass: 'aurora-note', greeting: 'Hello', onSaved: null }, opts || {});
      var t = function (k, v) { return ed.t(k, v); };

      /* 3. Toolbar buttons with an icon name (falls back to text), a shortcut and
            live state: active() drives aria-pressed, enabled() disables the button. */
      ed.addCommand({
        name: 'exampleNote', label: 'exampleBtn', group: 'plugin', shortcut: 'Mod+Alt+n', icon: 'footnote',
        active: function (editor) { return !!editor.getBlockClassName && editor.getBlockClassName() === cfg.noteClass; },
        enabled: function (editor) { return !editor.isCodeView || !editor.isCodeView(); },
        run: function (editor) {
          var sel = editor._currentRange();
          var block = sel && sel.startContainer;
          var cur = editor.getBlockClassName ? editor.getBlockClassName() : null;
          editor.setBlockClass(cur === cfg.noteClass ? null : cfg.noteClass);
          editor.notify(t('exampleNote') + ' toggled', 'ok', 1500);
        }
      });

      /* 3b. Popover button: a menu popover built from a list (sizes, colours, etc.). */
      ed.addCommand({
        name: 'exampleStyle', label: 'exampleTitle', text: 'exampleTitle', group: 'plugin', type: 'font', icon: 'font',
        popover: function (editor) {
          return editor._listPopover([
            { label: t('exampleAdd'), value: 'add' },
            { label: t('exampleTableBtn'), value: 'table' },
            { label: t('exampleShowData'), value: 'show' }
          ], function (v) {
            if (v === 'add') editor.insertHTML('<p><strong>' + cfg.greeting + '</strong>, ' + t('exampleGreeting') + '</p>');
            if (v === 'table') editor.insertTable({ rows: 2, cols: 2, header: true });
            if (v === 'show') editor.notify(t('exampleDataShown', { v: JSON.stringify(editor.getData('example') || {}) }), 'info');
          });
        }
      });

      /* 4. Keyboard shortcut that is not a toolbar button. */
      ed.registerShortcut('mod+alt+g', function (e, editor) {
        editor.insertHTML('<p>' + cfg.greeting + ' (shortcut)</p>');
      });

      /* 5. A plugin-defined modal (native dialog) with a form, opened from a context menu entry. */
      ed.registerModal('example', function (api) {
        var ed2 = api.editor;
        var input = document.createElement('input');
        input.type = 'text';
        input.value = cfg.greeting;
        input.setAttribute('aria-label', t('exampleModalFields'));
        var field = document.createElement('div');
        field.className = 'aurora-field';
        var lab = document.createElement('label'); lab.textContent = t('exampleModalFields');
        field.appendChild(lab); field.appendChild(input);
        api.body.appendChild(field);
        var ok = document.createElement('button');
        ok.type = 'button'; ok.className = 'aurora-primary'; ok.textContent = t('insert');
        ok.addEventListener('click', function () {
          ed2._restoreRange();
          ed2.insertHTML('<p>' + escape(input.value) + '</p>');
          api.close();
        });
        api.foot.appendChild(ok);
      });

      /* 6. Context menu entries. A hook returns items for the current target. */
      ed.addContextMenuHook(function (target, editor) {
        var el = target && target.nodeType === 1 ? target : target && target.parentNode;
        var onImage = el && el.nodeName === 'IMG';
        var onLink = el && el.closest && el.closest('a,video,audio');
        // Images get their own entry; links, media and table cells get nothing from this demo.
        // Table cells already have their own table menu, so these entries do not belong there.
        var onTable = el && el.closest && el.closest('td,th,table');
        if (onLink || onTable) return [];
        if (onImage) {
          return [{ title: 'exampleMenu' },
            { label: t('exampleDescribe'), run: function () { editor.notify('Image: ' + target.getAttribute('src'), 'info'); } }];
        }
        // Text: the demo's generic entry.
        return [{ title: 'exampleMenu' }, { label: t('exampleAdd'), run: function () { this.openModal('example'); } }];
      });

      /* 7 + 8. Events: count blocks on change, and remember the last save in plugin data. */
      ed.on('change', function () {
        var n = ed.editable.children.length;
        ed.setStatus('right', null);
        ed.setData('lastBlocks', n);
      });
      ed.on('save', function (data) {
        ed.setData('lastSave', new Date().toISOString());
        ed.notify(t('exampleSaved'), 'ok');
        if (typeof cfg.onSaved === 'function') cfg.onSaved.call(ed, data);
      });
      ed.on('focus', function () { /* focus analytics would go here */ });

      /* 9. Paste: plain text that looks like a URL becomes a link (only when pasting plain text). */
      ed.addPasteHandler(function (ctx) {
        if (ctx.html || !/^https?:\/\/\S+$/i.test(ctx.text)) return false;
        var a = document.createElement('a');
        a.href = ctx.text.trim();
        a.textContent = ctx.text.trim();
        ed.insertNode(a);
        return true;
      });

      /* 10. Expose a small API on the plugin for other code. */
      return {
        greet: function () { ed.insertHTML('<p>' + cfg.greeting + '</p>'); },
        blockCount: function () { return ed.editable.children.length; },
        version: '1.0.0'
      };

      function escape(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    },

    destroy: function () { /* remove timers, global listeners, and highlight objects here */ }
  });
})(window.AuroraDocs);
