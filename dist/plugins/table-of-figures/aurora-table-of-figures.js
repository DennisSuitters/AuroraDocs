/* Plugin: table of figures and tables. Builds a linked list of the document's captioned figures
 * and tables, with numbers in document order.
 *
 * Saved markup:
 *   <div class="ad-figures-list"><h2>Figures</h2><ul>
 *     <li><a href="#ad-fig-1">Figure 1 — Caption</a></li></ul></div>
 *
 * Existing figure and table ids are kept, so links stay valid when a list is rebuilt. Figures
 * inside a gallery or the list itself are skipped.
 *
 * Options:
 *   includeFigures: true     list figures
 *   includeTables: true      list tables with captions
 *   figuresHeading: null     heading for the figure list; the localized "Figures" by default
 *   tablesHeading: null      heading for the table list; the localized "Tables" by default
 *
 * Public API (editor.getPlugin('table-of-figures')):
 *   entries()   [{ kind, n, id, caption, label }] in document order
 *   build()     rebuilds the list at the end of the document
 *   stale()     true when the built lists no longer match the figures and tables
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      tableOfFigures: 'Table of figures',
      tofFigures: 'Figures',
      tofTables: 'Tables',
      tofFigure: 'Figure',
      tofTable: 'Table',
      tofEmpty: 'There are no figures or tables with captions yet.',
      tofBuilt: 'List built'
    },
    de: {
      tableOfFigures: 'Abbildungs- und Tabellenverzeichnis',
      tofFigures: 'Abbildungen',
      tofTables: 'Tabellen',
      tofFigure: 'Abbildung',
      tofTable: 'Tabelle',
      tofEmpty: 'Es gibt noch keine Abbildungen oder Tabellen mit Beschriftung.',
      tofBuilt: 'Verzeichnis erstellt'
    }
  };

  var LIST = '.ad-figures-list';
  var PREFIX = { figure: 'ad-fig', table: 'ad-tab' };

  AuroraDocs.registerPlugin({
    name: 'table-of-figures',
    displayName: 'Table of figures',
    strings: strings,

    init: function (ed, options) {
      var cfg = Object.assign({
        includeFigures: true, includeTables: true, figuresHeading: null, tablesHeading: null
      }, options || {});
      var t = function (key) { return ed.t(key); };

      function figureList() {
        var out = [];
        var all = ed.editable.querySelectorAll('figure');
        for (var i = 0; i < all.length; i++) {
          var fig = all[i];
          if (fig.closest && fig.closest('.ad-gallery, ' + LIST)) continue;
          if (fig.querySelector('img, figcaption')) out.push(fig);
        }
        return out;
      }

      function tableList() {
        var out = [];
        var all = ed.editable.querySelectorAll('table');
        for (var i = 0; i < all.length; i++) {
          if (all[i].closest && all[i].closest(LIST)) continue;
          if (all[i].querySelector('caption')) out.push(all[i]);
        }
        return out;
      }

      function captionOf(el) {
        var cap = el.querySelector('figcaption') || el.querySelector('caption');
        var text = cap && cap.textContent;
        if (!text) {
          var img = el.querySelector('img');
          text = img && img.getAttribute('alt');
        }
        return String(text || '').trim().split(/\s+/).join(' ');
      }

      function ensureId(el, prefix, n) {
        if (el.id) return el.id;
        var id = prefix + '-' + n;
        while (document.getElementById(id) || ed.editable.querySelector('[id="' + id + '"]')) {
          n++;
          id = prefix + '-' + n;
        }
        el.id = id;
        return id;
      }

      function collectEntries(assignIds) {
        var out = [];
        if (cfg.includeFigures) {
          figureList().forEach(function (fig, i) {
            var n = i + 1;
            var caption = captionOf(fig);
            var id = fig.id || (assignIds === false ? '' : ensureId(fig, PREFIX.figure, n));
            out.push({
              kind: 'figure', n: n, id: id, caption: caption,
              label: t('tofFigure') + ' ' + n + (caption ? ' — ' + caption : '')
            });
          });
        }
        if (cfg.includeTables) {
          tableList().forEach(function (table, i) {
            var n = i + 1;
            var caption = captionOf(table);
            var id = table.id || (assignIds === false ? '' : ensureId(table, PREFIX.table, n));
            out.push({
              kind: 'table', n: n, id: id, caption: caption,
              label: t('tofTable') + ' ' + n + (caption ? ' — ' + caption : '')
            });
          });
        }
        return out;
      }

      function entries() { return collectEntries(true); }

      function sectionSpecs(list) {
        var figures = list.filter(function (item) { return item.kind === 'figure'; });
        var tables = list.filter(function (item) { return item.kind === 'table'; });
        var specs = [];
        if (figures.length) {
          specs.push({
            className: 'ad-figures',
            title: cfg.figuresHeading || t('tofFigures'),
            items: figures,
            links: figures.map(function (item) { return { href: '#' + item.id, text: item.label }; })
          });
        }
        if (tables.length) {
          specs.push({
            className: 'ad-tables',
            title: cfg.tablesHeading || t('tofTables'),
            items: tables,
            links: tables.map(function (item) { return { href: '#' + item.id, text: item.label }; })
          });
        }
        return specs;
      }

      function stale() {
        var box = ed.editable.querySelector(LIST);
        if (!box) return false;
        var actual = Array.prototype.map.call(box.children, function (child) {
          var heading = child.querySelector('h2');
          return {
            className: String(child.className || ''),
            title: heading ? heading.textContent : '',
            links: Array.prototype.map.call(child.querySelectorAll('a'), function (a) {
              return { href: a.getAttribute('href'), text: a.textContent };
            })
          };
        });
        var expected = sectionSpecs(collectEntries(false)).map(function (spec) {
          return { className: spec.className, title: spec.title, links: spec.links };
        });
        return JSON.stringify(actual) !== JSON.stringify(expected);
      }

      function sectionFor(title, list, className) {
        if (!list.length) return null;
        var section = document.createElement('div');
        section.className = className;
        var heading = document.createElement('h2');
        heading.textContent = title;
        section.appendChild(heading);
        var ul = document.createElement('ul');
        for (var i = 0; i < list.length; i++) {
          var item = list[i];
          var a = document.createElement('a');
          a.href = '#' + item.id;
          a.textContent = item.label;
          var li = document.createElement('li');
          li.appendChild(a);
          ul.appendChild(li);
        }
        section.appendChild(ul);
        return section;
      }

      function build() {
        var all = entries();
        if (!all.length) {
          ed.notify(t('tofEmpty'), 'info');
          return false;
        }
        var specs = sectionSpecs(all);
        if (ed._pushHistory) ed._pushHistory();
        var old = ed.editable.querySelector(LIST);
        if (old && old.parentNode) old.parentNode.removeChild(old);
        var box = document.createElement('div');
        box.className = LIST.slice(1);
        specs.forEach(function (spec) {
          var section = sectionFor(spec.title, spec.items, spec.className);
          if (section) box.appendChild(section);
        });
        ed.editable.appendChild(box);
        ed.afterEdit();
        ed.notify(t('tofBuilt'), 'ok', 1500);
        return true;
      }

      ed.addCommand({
        name: 'tableOfFigures', group: 'insert', type: 'button', label: 'tableOfFigures', icon: 'xref',
        run: function () { build(); }
      });

      return { entries: entries, build: build, stale: stale };
    }
  });
})(window.AuroraDocs);
