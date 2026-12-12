/* Plugin: collapsible sections. Wraps the selected blocks, or the block at the caret and the
 * blocks that follow it up to the next heading, in a details element.
 *
 * Saved markup (only standard elements; the sanitiser allows details and summary):
 *   <details class="ad-collapsible"><summary>Details</summary><p>The hidden text.</p></details>
 *
 * The open state is set in the editor only: the saved page starts closed, which is what a
 * reader expects, and the browser opens it without a script.
 *
 * Options:
 *   summary: null    the summary text when the wrapped blocks do not start with a heading
 *
 * Public API (editor.getPlugin('collapsible')):
 *   wrap(summary)   wraps the selection or the section at the caret
 *   unwrap(el)      removes a details element and keeps its content
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      collapsible: 'Collapsible section',
      collapsibleSummary: 'Summary',
      collapsibleDefault: 'Details',
      collapsibleBody: 'Type the hidden text.',
      collapsibleInsert: 'Wrap in collapsible section',
      collapsibleInserted: 'Section wrapped'
    },
    de: {
      collapsible: 'Einklappbarer Abschnitt',
      collapsibleSummary: 'Zusammenfassung',
      collapsibleDefault: 'Details',
      collapsibleBody: 'Den verborgenen Text hier eingeben.',
      collapsibleInsert: 'In einklappbaren Abschnitt setzen',
      collapsibleInserted: 'Abschnitt eingeklappt'
    }
  };

  AuroraDocs.registerPlugin({
    name: 'collapsible',
    displayName: 'Collapsible sections',
    strings: strings,

    init: function (ed, options) {
      var cfg = Object.assign({ summary: null }, options || {});
      var t = function (k) { return ed.t(k); };
      var BLOCK = /^(P|DIV|H[1-6]|LI|BLOCKQUOTE|PRE|TABLE|FIGURE|UL|OL|DETAILS|FORM|HR)$/;
      var HEADING = /^H[1-6]$/;

      /** The block-level element around a node, or null at the editable root. */
      function blockAt(node) {
        var el = node && node.nodeType === 1 ? node : node && node.parentNode;
        while (el && el !== ed.editable) {
          if (BLOCK.test(el.nodeName)) return el;
          el = el.parentNode;
        }
        return null;
      }

      /** The next element sibling of a node, skipping text nodes. */
      function nextElement(node) {
        var n = node.nextSibling;
        while (n && n.nodeType !== 1) n = n.nextSibling;
        return n;
      }

      function summaryFor(first, given) {
        if (given) return String(given);
        if (cfg.summary) return String(cfg.summary);
        if (HEADING.test(first.nodeName) && first.textContent.trim()) return first.textContent.trim();
        return t('collapsibleDefault');
      }

      function startRangeAt(el) {
        var r = document.createRange();
        r.setStart(el, 0);
        r.collapse(true);
        ed._setSelectionRange(r);
      }

      /** An empty details block, placed after the block at the caret or at the end. */
      function insertEmpty(summary) {
        var range = ed._currentRange() || ed._restoreRange();
        var block = range ? blockAt(range.startContainer) : null;
        var details = document.createElement('details');
        details.className = 'ad-collapsible';
        details.open = true;
        var head = document.createElement('summary');
        head.textContent = summary || cfg.summary || t('collapsibleDefault');
        var p = document.createElement('p');
        p.textContent = t('collapsibleBody');
        details.appendChild(head);
        details.appendChild(p);
        if (block && block.parentNode) block.parentNode.insertBefore(details, block.nextSibling);
        else ed.editable.appendChild(details);
        var r = document.createRange();
        r.selectNodeContents(p);
        r.collapse(true);
        ed._setSelectionRange(r);
        ed.afterEdit();
        ed.notify(t('collapsibleInserted'), 'ok', 1500);
        return details;
      }

      function wrap(summary) {
        var range = ed._currentRange() || ed._restoreRange();
        var first = range ? blockAt(range.startContainer) : null;
        if (!first || !ed.editable.contains(first)) return insertEmpty(summary);

        var parent = first.parentNode;
        var blocks = [];
        var last = range && !range.collapsed ? (blockAt(range.endContainer) || first) : null;
        var node = first;
        var guard = 0;
        while (node && guard++ < 500) {
          if (node.parentNode !== parent) break;
          blocks.push(node);
          if (last && node === last) break;
          var next = nextElement(node);
          // With a caret, take the whole section: everything up to the next heading.
          if (!last && (!next || HEADING.test(next.nodeName))) break;
          node = next;
        }
        if (!blocks.length) return insertEmpty(summary);

        var details = document.createElement('details');
        details.className = 'ad-collapsible';
        details.open = true;
        var head = document.createElement('summary');
        head.textContent = summaryFor(first, summary);
        details.appendChild(head);
        parent.insertBefore(details, first);
        for (var i = 0; i < blocks.length; i++) details.appendChild(blocks[i]);

        var r = document.createRange();
        r.setStartAfter(head);
        r.collapse(true);
        ed._setSelectionRange(r);
        ed.afterEdit();
        ed.notify(t('collapsibleInserted'), 'ok', 1500);
        return details;
      }

      function unwrap(details) {
        if (!details || details.nodeName !== 'DETAILS' || !details.parentNode) return false;
        var parent = details.parentNode;
        while (details.firstChild) {
          var child = details.firstChild;
          details.removeChild(child);
          if (child.nodeName === 'SUMMARY') continue;
          parent.insertBefore(child, details);
        }
        parent.removeChild(details);
        ed.afterEdit();
        return true;
      }

      ed.addCommand({
        name: 'collapsible', group: 'insert', type: 'button', label: 'collapsible', icon: 'collapsible',
        run: function () { wrap(null); }
      });

      return { wrap: wrap, unwrap: unwrap };
    }
  });
})(window.AuroraDocs);
