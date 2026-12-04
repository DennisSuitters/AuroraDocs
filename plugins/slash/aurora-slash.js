/* Plugin: slash commands. Typing "/" at the start of a line, or after a space, opens a
 * menu of block commands. Type to filter, use the arrow keys to move, then Enter or Tab to
 * run the command. Escape closes the menu. The "/" and the filter text are removed before
 * the command runs, so the command does not leave them behind.
 *
 * Options:
 *   trigger: '/'                 character that opens the menu
 *   commands: null               replace the default list: [{id, label, keywords?, run(ed)}]
 *   max: 10                      items shown at once
 *
 * Also exposes api.commands(), api.add(cmd), api.remove(id), api.close().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = { en: { slashLabel: 'Insert block', slashEmpty: 'No commands', slashP: 'Paragraph', slashH1: 'Heading 1', slashH2: 'Heading 2', slashH3: 'Heading 3', slashUl: 'Bulleted list', slashOl: 'Numbered list', slashQuote: 'Quote', slashCode: 'Code block', slashHr: 'Divider', slashTable: 'Table (3 × 3)' },
    de: { slashLabel: 'Block einfügen', slashEmpty: 'Keine Befehle', slashP: 'Absatz', slashH1: 'Überschrift 1', slashH2: 'Überschrift 2', slashH3: 'Überschrift 3', slashUl: 'Aufzählungsliste', slashOl: 'Nummerierte Liste', slashQuote: 'Zitat', slashCode: 'Codeblock', slashHr: 'Trennlinie', slashTable: 'Tabelle (3 × 3)' } };

  // The default commands call the editor's own methods, so they behave like the toolbar.
  var DEFAULTS = [
    { key: 'slashP', id: 'p',       label: 'Paragraph',       keywords: 'text normal absatz',  run: function (ed) { ed.setBlockType('p'); } },
    { key: 'slashH1', id: 'h1',      label: 'Heading 1',       keywords: 'title h1 überschrift 1',     run: function (ed) { ed.setBlockType('h1'); } },
    { key: 'slashH2', id: 'h2',      label: 'Heading 2',       keywords: 'subtitle h2 überschrift 2',  run: function (ed) { ed.setBlockType('h2'); } },
    { key: 'slashH3', id: 'h3',      label: 'Heading 3',       keywords: 'h3 überschrift 3',           run: function (ed) { ed.setBlockType('h3'); } },
    { key: 'slashUl', id: 'ul',      label: 'Bulleted list',   keywords: 'bullet list aufzählungsliste',  run: function (ed) { ed.toggleList('ul'); } },
    { key: 'slashOl', id: 'ol',      label: 'Numbered list',   keywords: 'number list nummerierte liste',  run: function (ed) { ed.toggleList('ol'); } },
    { key: 'slashQuote', id: 'quote',   label: 'Quote',           keywords: 'blockquote zitat',   run: function (ed) { ed.setBlockType('blockquote'); } },
    { key: 'slashCode', id: 'code',    label: 'Code block',      keywords: 'pre code codeblock',     run: function (ed) { ed.toggleCodeBlock(); } },
    { key: 'slashHr', id: 'hr',      label: 'Divider',         keywords: 'rule line hr trennlinie', run: function (ed) { ed.insertHorizontalRule(); } },
    { key: 'slashTable', id: 'table',   label: 'Table (3 × 3)',   keywords: 'grid tabelle (3 × 3)',         run: function (ed) { ed.insertTable({ rows: 3, cols: 3 }); } }
  ];

  AuroraDocs.registerPlugin({
    name: 'slash',
    displayName: 'Slash commands',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ trigger: '/', commands: null, max: 10 }, opts || {});
      var list = (cfg.commands || DEFAULTS).slice();
      var popup = null, items = [], active = 0, anchorRange = null;

      function close() {
        ed._detachInlinePopup(popup);
        popup = null; items = []; anchorRange = null;
      }

      function filter(q) {
        q = q.toLowerCase();
        return list.filter(function (c) {
          return (c.label + ' ' + (c.keywords || '')).toLowerCase().indexOf(q) >= 0;
        }).slice(0, cfg.max);
      }

      // The "/" must start the line or follow a space, so a URL or a fraction such as 1/2 does not open the menu.
      function currentQuery() {
        var sel = ed._currentRange();
        if (!sel || !sel.collapsed) return null;
        var node = sel.startContainer;
        if (node.nodeType !== 3) return null;
        var before = node.data.slice(0, sel.startOffset);
        var idx = before.lastIndexOf(cfg.trigger);
        if (idx < 0) return null;
        if (idx > 0 && !/\s/.test(before.charAt(idx - 1))) return null;
        var q = before.slice(idx + cfg.trigger.length);
        if (/\s/.test(q)) return null;
        return { node: node, start: idx, end: sel.startOffset, query: q };
      }

      function positionPopup() {
        var r = anchorRange && anchorRange.getBoundingClientRect ? anchorRange.getBoundingClientRect() : null;
        if (!r || !popup) return;
        ed._placeAtCaret(popup, r);
      }

      function render() {
        if (!popup) {
          popup = document.createElement('div');
          popup.className = 'aurora-popover aurora-slash-list';
          popup.setAttribute('role', 'listbox');
          popup.setAttribute('aria-label', ed.t('slashLabel'));
          // On the page body, fixed, so the editor's overflow cannot clip it.
          ed._attachInlinePopup(popup);
        }
        popup.textContent = '';
        if (!items.length) {
          popup.appendChild(Object.assign(document.createElement('div'), { className: 'aurora-cm-title', textContent: ed.t('slashEmpty') }));
          return;
        }
        items.forEach(function (c, i) {
          var b = document.createElement('button');
          b.type = 'button'; b.className = 'aurora-popover-item';
          b.setAttribute('role', 'option');
          b.setAttribute('aria-selected', i === active ? 'true' : 'false');
          b.textContent = c.key ? ed.t(c.key) : c.label;
          b.addEventListener('mousedown', function (e) { e.preventDefault(); run(c); });
          popup.appendChild(b);
        });
        positionPopup();
      }

      // Remove "/" and the filter text, then run the command at the caret.
      // Find the block that now holds the caret's position, and put the caret at its start.
      function placeCaretInBlock(anchor) {
        var node = anchor && anchor.isConnected ? anchor : ed.editable;
        var block = node.nodeType === 1 ? node : node.parentNode;
        while (block && block !== ed.editable && !/^(P|DIV|H[1-6]|LI|PRE|BLOCKQUOTE)$/.test(block.nodeName)) block = block.parentNode;
        if (!block || block === ed.editable) block = ed.editable.lastElementChild || ed.editable;
        // An empty block gets a <br> so the browser has a place to put typed text inside it.
        // Without it, the first character lands outside the block.
        var text = (block.textContent || '').replace(/\u200B/g, '');
        if (!text && !block.querySelector('br')) block.appendChild(document.createElement('br'));
        var r = document.createRange();
        var first = block.firstChild;
        if (first && first.nodeType === 3) r.setStart(first, 0);
        else r.setStart(block, 0);
        r.collapse(true);
        ed._setSelectionRange(r);
      }

      function run(c) {
        var q = currentQuery();
        if (!q) { close(); return; }
        var range = document.createRange();
        range.setStart(q.node, q.start);
        range.setEnd(q.node, q.end);
        range.deleteContents();
        var caret = document.createRange();
        caret.setStart(q.node, q.start);
        caret.collapse(true);
        ed._setSelectionRange(caret);
        close();
        try { c.run(ed); } catch (err) { ed.notify(String(err && err.message || err), 'error'); return; }
        // Commands that change the block (heading, list, quote) can leave the caret on the old container.
        // Put it at the start of the block the command produced, so typing continues there.
        placeCaretInBlock(caret.startContainer);
        ed.afterEdit();
        ed.emit('slash', { id: c.id });
      }

      ed.on('change', function () {
        var q = currentQuery();
        if (!q) { close(); return; }
        items = filter(q.query);
        active = Math.min(active, Math.max(0, items.length - 1));
        var rng = document.createRange();
        rng.setStart(q.node, q.start); rng.setEnd(q.node, q.end);
        anchorRange = rng;
        render();
      });

      ed.editable.addEventListener('keydown', function (e) {
        if (!popup) return;
        if (e.key === 'Escape') { e.preventDefault(); close(); return; }
        if (!items.length) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % items.length; render(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + items.length) % items.length; render(); }
        else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); run(items[active]); }
      });
      ed.on('blur', close);

      return {
        commands: function () { return list.map(function (c) { return { id: c.id, label: c.label }; }); },
        add: function (c) { list.push(c); },
        remove: function (id) { list = list.filter(function (c) { return c.id !== id; }); },
        close: close
      };
    },
    destroy: function () {}
  });
})(window.AuroraDocs);
