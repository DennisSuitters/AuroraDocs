/* Plugin: table of contents. Builds a list of the document's headings (h1 to h6)
 * and shows it in a popover. Choosing an entry scrolls to that heading.
 *
 * Options: {minLevel: 1, maxLevel: 3, numbered: false}
 * Also exposes api.entries() (returns [{level, text, id}]) and api.refresh().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { toc: 'Table of contents', tocEmpty: 'No headings yet.', tocNumbered: 'Numbered' },
    de: {
      toc: 'Inhaltsverzeichnis',
      tocEmpty: 'Noch keine Überschriften.',
      tocNumbered: 'Nummeriert'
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

      // Collect headings, giving each one a stable id so the TOC can jump to it.
      function entries() {
        var used = {};
        var out = [];
        var counters = [0, 0, 0, 0, 0, 0];
        Array.prototype.forEach.call(ed.editable.querySelectorAll('h1,h2,h3,h4,h5,h6'), function (h) {
          var level = parseInt(h.nodeName.charAt(1), 10);
          if (level < cfg.minLevel || level > cfg.maxLevel) return;
          if (!h.id) h.id = slug(h.textContent, used); else used[h.id] = true;
          counters[level - 1]++;
          for (var i = level; i < 6; i++) counters[i] = 0;
          var num = counters.slice(0, level).filter(function (n) { return n > 0; }).join('.');
          out.push({ level: level, text: h.textContent.trim(), id: h.id, number: num, element: h });
        });
        return out;
      }

      function jump(id) {
        var target = ed.editable.querySelector('#' + (window.CSS && CSS.escape ? CSS.escape(id) : id));
        if (!target) return;
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        ed._restoreRange && ed._restoreRange();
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
            var prefix = cfg.numbered ? e.number + ' ' : '';
            return { label: prefix + e.text, value: e.id, checked: false, style: { paddingLeft: ((e.level - cfg.minLevel) * 12) + 'px' } };
          });
          var list = AuroraDocs.make('div', { class: 'aurora-popover-list' });
          items.forEach(function (it) {
            var b = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: it.label, style: it.style });
            b.addEventListener('mousedown', function (e) { e.preventDefault(); });
            b.addEventListener('click', function () { ed._closePopover(); jump(it.value); });
            list.appendChild(b);
          });
          wrap.appendChild(list);
          return wrap;
        }
      });

      return {
        entries: function () {
          return entries().map(function (e) { return { level: e.level, text: e.text, id: e.id, number: e.number }; });
        },
        refresh: function () { entries(); return this; }
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);
