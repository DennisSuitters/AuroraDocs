/* Plugin: block outlines. A toolbar toggle that shows each content block in the
 * editor with a dotted outline, a colour for its element type and a small tag in
 * its top-left corner naming the type (Paragraph, Heading 1, List, Table, and so on).
 *
 * The outline and tag are CSS ::before and outline rules that apply only while
 * the editable has the class aurora-blocks-on. The type name comes from a
 * data-aurora-block attribute that the plugin sets while the outlines are shown and
 * removes when they are hidden, so neither the attribute nor the class ever reaches
 * the saved HTML.
 *
 * Options: {enabled: false, onChange: fn(on)}
 * Also exposes api.enabled(), api.setEnabled(on), api.toggle().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { blocksOn: 'Hide block outlines', blocksOff: 'Show block outlines', blocks: 'Block outlines' },
    de: { blocksOn: 'Blockrahmen ausblenden', blocksOff: 'Blockrahmen anzeigen', blocks: 'Blockrahmen' }
  };

  // Block-level elements that get an outline. Anything not listed here is left alone.
  var BLOCK_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, ul, ol, li, blockquote, pre, table, figure, hr, div';

  AuroraDocs.registerPlugin({
    name: 'blocks',
    displayName: 'Block outlines',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ enabled: false, onChange: null }, opts || {});
      var on = !!cfg.enabled;

      // The label each element type shows in its tag. Keys are the element names.
      var TYPE_NAMES = {
        p: 'Paragraph', h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', h4: 'Heading 4',
        h5: 'Heading 5', h6: 'Heading 6', ul: 'Bulleted list', ol: 'Numbered list', li: 'List item',
        blockquote: 'Quote', pre: 'Code block', table: 'Table', figure: 'Figure', hr: 'Divider', div: 'Container'
      };

      // Mark every block with its type. Blocks inside a table cell or a list item
      // are marked too, so nested content shows its own outline.
      function mark() {
        var blocks = ed.editable.querySelectorAll(BLOCK_SELECTOR);
        for (var i = 0; i < blocks.length; i++) {
          var el = blocks[i];
          // Skip the editor's own wrappers and anything that is not part of the content.
          if (el.closest('.aurora-dialog, .aurora-popover, .aurora-menu')) continue;
          var name = el.tagName.toLowerCase();
          el.setAttribute('data-aurora-block', TYPE_NAMES[name] || name);
          el.setAttribute('data-aurora-type', name);
        }
      }

      // Remove every marker, so none of them is left in the content after the outlines are hidden.
      function unmark() {
        var marked = ed.editable.querySelectorAll('[data-aurora-block], [data-aurora-type]');
        for (var i = 0; i < marked.length; i++) {
          marked[i].removeAttribute('data-aurora-block');
          marked[i].removeAttribute('data-aurora-type');
        }
      }

      function paint() {
        ed.editable.classList.toggle('aurora-blocks-on', on);
        if (on) mark(); else unmark();
        ed._updateButtonStates && ed._updateButtonStates();
      }

      function setEnabled(value) {
        on = !!value;
        paint();
        ed.emit('blocks', { enabled: on });
        if (typeof cfg.onChange === 'function') cfg.onChange.call(ed, on);
        return on;
      }

      // Keep the markers on blocks that are added while the outlines are shown.
      ed.on('change', function () { if (on) mark(); });

      ed.addCommand({
        name: 'blocks', group: 'view', label: 'blocks', type: 'button',
        active: function () { return on; },
        run: function () { setEnabled(!on); }
      });

      ed.on('ready', paint);
      paint();

      return {
        enabled: function () { return on; },
        setEnabled: setEnabled,
        toggle: function () { return setEnabled(!on); }
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);
