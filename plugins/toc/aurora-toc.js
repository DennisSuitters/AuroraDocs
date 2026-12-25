/* Plugin: table of contents. Builds a list of the document's headings (h1 to h6)
 * and shows it in a popover. Choosing an entry scrolls to that heading. The insertToc command
 * (or api.insert()) inserts a table-of-contents block, <div class="ad-toc">, that follows the
 * headings as the text changes. When the core print pager prints or previews the document, each
 * entry shows the page number the heading lands on, and the block makes the pager run even when
 * no header, footer or page number is set.
 *
 * Options: {minLevel: 1, maxLevel: 3, numbered: false}
 * Also exposes api.entries() (returns [{level, text, id, number}]), api.refresh(),
 * api.insert() and api.remove().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      toc: 'Table of contents',
      tocEmpty: 'No headings yet.',
      tocNumbered: 'Numbered',
      tocInsert: 'Insert table of contents',
      tocTitle: 'Contents',
      tocInserted: 'Table of contents inserted'
    },
    de: {
      toc: 'Inhaltsverzeichnis',
      tocEmpty: 'Noch keine Überschriften.',
      tocNumbered: 'Nummeriert',
      tocInsert: 'Inhaltsverzeichnis einfügen',
      tocTitle: 'Inhalt',
      tocInserted: 'Inhaltsverzeichnis eingefügt'
    }
  };

  function slug(text, used) {
    var base = String(text || 'heading').toLowerCase().replace(/[^a-z0-9\u00C0-\uFFFF]+/g, '-').replace(/^-+|-+$/g, '') || 'heading';
    var id = base, n = 2;
    while (used[id]) { id = base + '-' + n++; }
    used[id] = true;
    return id;
  }

  AuroraDocs.registerPlugin({
    name: 'toc',
    displayName: 'Table of contents',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ minLevel: 1, maxLevel: 3, numbered: false }, opts || {});
      var t = function (key, vars) { return ed.t(key, vars); };

      /** The heading text without the section-number span another plugin may add. */
      function headingText(h) {
        var copy = h.cloneNode(true);
        Array.prototype.forEach.call(copy.querySelectorAll('.ad-secnum'), function (span) {
          if (span.parentNode) span.parentNode.removeChild(span);
        });
        return String(copy.textContent || '').replace(/\s+/g, ' ').trim();
      }

      // Collect headings, giving each one a stable id so the TOC can jump to it.
      function entries() {
        var used = {};
        var out = [];
        var counters = [0, 0, 0, 0, 0, 0];
        Array.prototype.forEach.call(ed.editable.querySelectorAll('h1,h2,h3,h4,h5,h6'), function (h) {
          // The title of an inserted table of contents is not a section.
          for (var p = h.parentNode; p && p !== ed.editable; p = p.parentNode) {
            if (p.classList && p.classList.contains('ad-toc')) return;
          }
          var level = parseInt(h.nodeName.charAt(1), 10);
          if (level < cfg.minLevel || level > cfg.maxLevel) return;
          var text = headingText(h);
          if (!h.id) h.id = slug(text, used); else used[h.id] = true;
          counters[level - 1]++;
          for (var i = level; i < 6; i++) counters[i] = 0;
          var num = counters.slice(0, level).filter(function (n) { return n > 0; }).join('.');
          out.push({ level: level, text: text, id: h.id, number: num, element: h });
        });
        return out;
      }

      function labelOf(e) {
        return (cfg.numbered && e.number ? e.number + ' ' : '') + e.text;
      }

      function jump(id) {
        var target = ed.editable.querySelector('#' + (window.CSS && CSS.escape ? CSS.escape(id) : id));
        if (!target) return;
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        ed._restoreRange && ed._restoreRange();
      }

      /** One list item: the link to the heading, then the print page number span. */
      function entryItem(e) {
        var li = document.createElement('li');
        var a = document.createElement('a');
        a.setAttribute('href', '#' + e.id);
        a.textContent = labelOf(e);
        var page = document.createElement('span');
        page.className = 'ad-toc-page';
        li.appendChild(a);
        li.appendChild(page);
        return li;
      }

      function renderList(ol, list) {
        ol.textContent = '';
        list.forEach(function (e) { ol.appendChild(entryItem(e)); });
      }

      function sameList(ol, list) {
        var items = ol.children;
        if (items.length !== list.length) return false;
        for (var i = 0; i < items.length; i++) {
          var a = items[i].querySelector('a');
          if (!a || a.getAttribute('href') !== '#' + list[i].id || a.textContent !== labelOf(list[i])) return false;
        }
        return true;
      }

      /** Rebuilds each .ad-toc list from the headings. Returns true when the DOM changed. */
      function syncBlocks() {
        var boxes = ed.editable.querySelectorAll('.ad-toc');
        if (!boxes.length) return false;
        var list = entries();
        var changed = false;
        Array.prototype.forEach.call(boxes, function (box) {
          var ol = box.querySelector('ol');
          if (!ol) {
            ol = document.createElement('ol');
            ol.className = 'ad-toc-list';
            box.appendChild(ol);
            changed = true;
          }
          if (sameList(ol, list)) return;
          renderList(ol, list);
          changed = true;
        });
        return changed;
      }

      function buildBlock(list) {
        var box = document.createElement('div');
        box.className = 'ad-toc';
        var title = document.createElement('h2');
        title.className = 'ad-toc-title';
        title.textContent = t('tocTitle');
        var ol = document.createElement('ol');
        ol.className = 'ad-toc-list';
        list.forEach(function (e) { ol.appendChild(entryItem(e)); });
        box.appendChild(title);
        box.appendChild(ol);
        return box;
      }

      /** Inserts a table-of-contents block at the caret. */
      function insert() {
        var list = entries();
        if (!list.length) {
          ed.notify(t('tocEmpty'), 'error');
          return false;
        }
        ed._restoreRange && ed._restoreRange();
        ed.insertNode(buildBlock(list));
        ed.notify(t('tocInserted'), 'info');
        return true;
      }

      /** Removes every table-of-contents block. Returns how many were removed. */
      function remove() {
        var boxes = ed.editable.querySelectorAll('.ad-toc');
        if (!boxes.length) return 0;
        Array.prototype.forEach.call(boxes, function (box) {
          if (box.parentNode) box.parentNode.removeChild(box);
        });
        ed.afterEdit();
        return boxes.length;
      }

      ed.addCommand({
        name: 'toc', group: 'insert', type: 'popover', label: 'toc', panelRole: 'group',
        popover: function () {
          var list = entries();
          var wrap = AuroraDocs.make('div', { class: 'aurora-palette-title-wrap aurora-toc' });
          if (!list.length) {
            wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-cm-title', text: ed.t('tocEmpty') }));
            return wrap;
          }
          var items = list.map(function (e) {
            return { label: labelOf(e), value: e.id, checked: false, style: { paddingLeft: ((e.level - cfg.minLevel) * 12) + 'px' } };
          });
          var listEl = AuroraDocs.make('div', { class: 'aurora-popover-list' });
          items.forEach(function (it) {
            var b = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: it.label, style: it.style });
            b.addEventListener('mousedown', function (e) { e.preventDefault(); });
            b.addEventListener('click', function () { ed._closePopover(); jump(it.value); });
            listEl.appendChild(b);
          });
          wrap.appendChild(listEl);
          return wrap;
        }
      });

      ed.addCommand({
        name: 'insertToc', group: 'insert', type: 'button', label: 'tocInsert', icon: 'toc',
        run: function () { insert(); }
      });

      // Keep the inserted block in step with the headings. The second pass after afterEdit()
      // finds the list already equal and does no work, so the loop stops.
      var pending = false;
      ed.on('change', function () {
        if (pending || !ed.editable.querySelector('.ad-toc')) return;
        pending = true;
        setTimeout(function () {
          pending = false;
          if (syncBlocks()) ed.afterEdit();
        }, 0);
      });

      // A block saved in the document may have stale entries or no list yet: fix it on load.
      if (ed.editable.querySelector('.ad-toc')) syncBlocks();

      return {
        entries: function () {
          return entries().map(function (e) { return { level: e.level, text: e.text, id: e.id, number: e.number }; });
        },
        refresh: function () { entries(); return this; },
        insert: insert,
        remove: remove
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);
