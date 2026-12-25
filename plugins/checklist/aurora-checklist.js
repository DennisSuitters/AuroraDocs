/* Plugin: checklist. Adds a Checklist button that inserts a task list, and turns a clicked box
 * into the saved `checked` attribute.
 *
 * Markup: <ul class="ad-checklist"><li class="ad-checklist-item"><label><input type="checkbox"> Task</label></li></ul>
 * The box is a real checkbox, so a published page needs no script. The editor draws it as an empty
 * outline until it is ticked, in every theme: a native checkbox in a dark theme is a solid square.
 * Load plugins/checklist/aurora-checklist.css where the saved HTML is shown.
 *
 * Options (pluginOptions.checklist): `items` (default 3) is how many empty items a new list starts
 * with.
 *
 * API (editor.getPlugin('checklist')): insert() adds a list at the caret, addItem() adds one item
 * after the current one, items() returns every box as [{ checked }].
 * Event: `checklist:change` with { checked, total } when a box is ticked or cleared.
 *
 * Rich HTML only: the email profile strips the boxes and their classes, so the plugin is not
 * initialised there and the button is not offered.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { checklist: 'Checklist', checklistItem: 'Checklist item' },
    de: { checklist: 'Checkliste', checklistItem: 'Aufgabe' }
  };

  var ITEM = 'li.ad-checklist-item';

  function make(tag, attrs) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) { el.setAttribute(key, attrs[key]); });
    return el;
  }

  function blank() {
    var p = make('p', {});
    p.appendChild(make('br', {}));
    return p;
  }

  AuroraDocs.registerPlugin({
    name: 'checklist',
    displayName: 'Checklist',
    profiles: ['html'],
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ items: 3 }, opts || {});
      var start = Math.floor(Number(cfg.items));
      if (!(start > 0)) start = 3;
      start = Math.min(10, start);

      function itemNode() {
        var li = make('li', { class: 'ad-checklist-item' });
        var label = make('label', {});
        label.appendChild(make('input', { type: 'checkbox', 'aria-label': ed.t('checklistItem') }));
        label.appendChild(document.createTextNode(' '));
        li.appendChild(label);
        return li;
      }

      function boxes() {
        return ed.editable.querySelectorAll('.ad-checklist input[type="checkbox"]');
      }

      // An empty item has no visible task text yet, so its box keeps a label until the writer types.
      function syncItemLabels() {
        Array.prototype.forEach.call(boxes(), function (box) {
          var label = box.closest ? box.closest('label') : null;
          var text = label ? String(label.textContent || '').trim() : '';
          if (text) box.removeAttribute('aria-label');
          else box.setAttribute('aria-label', ed.t('checklistItem'));
        });
      }
      if (ed.editable) {
        ed.editable.addEventListener('input', syncItemLabels);
        syncItemLabels();
      }

      function checkedCount() {
        var n = 0;
        Array.prototype.forEach.call(boxes(), function (box) { if (box.checked) n++; });
        return n;
      }

      function itemIn(node) {
        var el = node && node.nodeType === 1 ? node : node && node.parentNode;
        return el && el.closest ? el.closest(ITEM) : null;
      }

      function caretIn(node, atEnd) {
        if (!node) return;
        // The item text sits inside the label, so the caret goes there and the box keeps its name.
        var target = node.querySelector && node.querySelector('label') || node;
        var range = document.createRange();
        range.selectNodeContents(target);
        range.collapse(!atEnd);
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        ed.editable.focus();
      }

      /** Puts the caret in a plain paragraph where the item was, and drops the empty list. */
      function endList(li) {
        var list = li.parentNode;
        var p = blank();
        if (list && list.parentNode) list.parentNode.insertBefore(p, list.nextSibling);
        if (li.parentNode) li.parentNode.removeChild(li);
        if (list && list.parentNode && !list.querySelector(ITEM)) list.parentNode.removeChild(list);
        caretIn(p, false);
        changed();
      }

      function removeItem(li) {
        var prev = li.previousSibling;
        var next = li.nextSibling;
        var list = li.parentNode;
        if (prev) {
          list.removeChild(li);
          caretIn(prev, true);
          changed();
          return;
        }
        if (next) {
          list.removeChild(li);
          caretIn(next, true);
          changed();
          return;
        }
        endList(li);
      }

      /** Records the change before the history entry is taken, then reports the edit once. */
      function changed() {
        if (typeof ed.afterEdit === 'function') ed.afterEdit();
      }

      function insert() {
        var list = make('ul', { class: 'ad-checklist' });
        for (var i = 0; i < start; i++) list.appendChild(itemNode());
        ed.insertHTML(list.outerHTML);
        syncItemLabels();
        var first = ed.editable.querySelector('.ad-checklist ' + ITEM);
        if (first) caretIn(first, true);
      }

      function addItem(after) {
        var li = after || itemIn(window.getSelection() && window.getSelection().anchorNode);
        if (!li) { insert(); return; }
        if (ed._pushHistory) ed._pushHistory();
        var next = itemNode();
        li.parentNode.insertBefore(next, li.nextSibling);
        caretIn(next, true);
        changed();
      }

      function onKeyDown(event) {
        if (event.key !== 'Enter' && event.key !== 'Backspace') return;
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        var li = itemIn(event.target);
        if (!li || ed.mode !== 'wysiwyg') return;
        var text = (li.textContent || '').replace(/\u00a0/g, ' ').trim();
        if (event.key === 'Enter') {
          event.preventDefault();
          if (text) addItem(li); else endList(li);
          return;
        }
        // Backspace with an empty item removes it; a text item is left to the browser.
        if (text) return;
        event.preventDefault();
        removeItem(li);
      }

      /** A click on a box lives in the property, not the HTML: write it back as an attribute. */
      function onChange(event) {
        var box = event.target;
        if (!box || box.nodeName !== 'INPUT' || box.type !== 'checkbox') return;
        if (!box.closest || !box.closest('.ad-checklist')) return;
        if (ed._pushHistory) ed._pushHistory();
        if (box.checked) box.setAttribute('checked', ''); else box.removeAttribute('checked');
        changed();
        ed.emit('checklist:change', { checked: checkedCount(), total: boxes().length });
      }

      ed.addCommand({
        name: 'checklist',
        group: 'lists',
        type: 'button',
        label: 'checklist',
        run: function () {
          var li = itemIn(window.getSelection() && window.getSelection().anchorNode);
          if (li) addItem(li); else insert();
        },
        active: function () {
          return !!itemIn(window.getSelection() && window.getSelection().anchorNode);
        }
      });

      ed.editable.addEventListener('keydown', onKeyDown, true);
      ed.editable.addEventListener('change', onChange);
      ed.on('destroy', function () {
        ed.editable.removeEventListener('keydown', onKeyDown, true);
        ed.editable.removeEventListener('change', onChange);
      });

      return {
        insert: insert,
        addItem: function () { addItem(null); },
        items: function () {
          return Array.prototype.map.call(boxes(), function (box) { return { checked: box.checked }; });
        }
      };
    }
  });
})(window.AuroraDocs);
