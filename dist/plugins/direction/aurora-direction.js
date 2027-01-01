/* Plugin: text direction. Sets right-to-left or left-to-right for the selected blocks, or for
 * the whole document, so Arabic, Hebrew, Persian and Urdu text lays out correctly.
 *
 * It writes a real dir attribute (dir="rtl", dir="ltr" or dir="auto"), which browsers and screen
 * readers use. The sanitiser already keeps dir on every element, so the direction is saved and reloaded.
 *
 * Options:
 *   defaultDir: 'ltr'   direction of the whole document: 'ltr', 'rtl' or 'auto'
 *   blockControls: true  show the block direction buttons in the toolbar
 *
 * Public API (editor.getPlugin('direction')):
 *   setBlockDir(dir)    'ltr' | 'rtl' | 'auto' | null (clears it) for the selected blocks
 *   setDocumentDir(dir) sets the direction of the whole document
 *   blockDir()          the direction of the block at the caret, or null
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      dirLtr: 'Left to right',
      dirRtl: 'Right to left',
      dirAuto: 'Detect from text',
      dirClear: 'Default direction',
      dirLabel: 'Text direction'
    },
    de: {
      dirLtr: 'Von links nach rechts',
      dirRtl: 'Von rechts nach links',
      dirAuto: 'Aus dem Text erkennen',
      dirClear: 'Standardrichtung',
      dirLabel: 'Textrichtung'
    }
  };

  var VALID = { ltr: 1, rtl: 1, auto: 1 };

  AuroraDocs.registerPlugin({
    name: 'direction',
    displayName: 'Text direction',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ defaultDir: null, blockControls: true }, opts || {});
      var t = function (k) { return ed.t(k); };

      function normalise(dir) {
        if (dir === null || dir === undefined || dir === '') return null;
        var v = String(dir).toLowerCase();
        return VALID[v] ? v : null;
      }

      /** Sets dir on the blocks in the selection (or clears it). Records history like the other formatting commands. */
      function setBlockDir(dir) {
        var value = normalise(dir);
        ed._pushHistory();
        ed._selectedBlocks().forEach(function (b) {
          if (value) b.setAttribute('dir', value); else b.removeAttribute('dir');
        });
        ed.afterEdit();
        return true;
      }

      /**
       * The document direction is kept in the editor's data store (key 'dir'), not in the content,
       * so saved HTML is unchanged. Save ed.getData('dir') with your document to keep it.
       */
      function setDocumentDir(dir) {
        var value = normalise(dir) || 'ltr';
        ed.setData('dir', value);
        applyDocumentDir();
        return true;
      }

      function applyDocumentDir() {
        // A stored direction wins; otherwise follow the editor's direction (explicit option or the
        // interface language), and leave the attribute off when it is the plain ltr default so the
        // editable inherits from the root instead of overriding a host rule.
        var stored = normalise(ed.getData('dir'));
        var fallback = normalise(ed._direction);
        if (stored || fallback) ed.editable.setAttribute('dir', stored || fallback);
        else ed.editable.removeAttribute('dir');
      }

      function blockDir() {
        var block = ed._selectedBlocks()[0];
        if (!block) return null;
        var own = block.getAttribute('dir');
        if (own) return own;
        var inherited = block.closest ? block.closest('[dir]') : null;
        return inherited ? inherited.getAttribute('dir') : null;
      }

      // Keep the editable in step with the stored direction, whenever it changes (including on load).
      ed.on('data', function (e) { if (e && e.key === 'dir') applyDocumentDir(); });
      // Document default, applied on load so the editable starts in the right direction.
      if (cfg.defaultDir && !ed.getData('dir')) setDocumentDir(cfg.defaultDir);
      else applyDocumentDir();

      // One toolbar button opens a list of the four block directions. The current direction of the
      // block at the caret is marked, so the reader can see which one applies.
      if (cfg.blockControls) {
        var options = [
          { value: 'ltr', label: 'dirLtr', icon: 'dir-ltr' },
          { value: 'rtl', label: 'dirRtl', icon: 'dir-rtl' },
          { value: 'auto', label: 'dirAuto', icon: 'dir-auto' },
          { value: null, label: 'dirClear', icon: 'dir-clear' }
        ];
        ed.addCommand({
          name: 'direction',
          group: 'format',
          type: 'popover',
          label: 'dirLabel',
          icon: 'dir-ltr',
          handlesCode: false,
          popover: function (editor) {
            var current = blockDir();
            var items = options.map(function (o) {
              return {
                label: t(o.label),
                value: o.value,
                icon: o.icon,
                checked: (o.value === null) ? current === null : current === o.value
              };
            });
            return editor._listPopover(items, function (value) { setBlockDir(value); });
          }
        });
      }

      return {
        setBlockDir: setBlockDir,
        setDocumentDir: setDocumentDir,
        blockDir: blockDir
      };
    }
  });
})(window.AuroraDocs);
