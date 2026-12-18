/* Plugin: tabs. Inserts a tabbed block: radio controls, their labels and the panels are plain
 * HTML, so a saved page switches tabs without a script when the shared stylesheet is loaded.
 *
 * Saved markup:
 *   <div class="ad-tabs">
 *     <div class="ad-tab">
 *       <input type="radio" name="ad-tabs-1" id="ad-tabs-1-1" checked>
 *       <label for="ad-tabs-1-1">Tab 1</label>
 *       <div class="ad-tab-panel"><p>First tab content.</p></div>
 *     </div>
 *   </div>
 *
 * Up to six tabs are allowed. Each panel is an ordinary editable block.
 *
 * Options: none.
 *
 * Public API (editor.getPlugin('tabs')):
 *   insert(tabs?)   inserts up to six tabs, each { title, body }; returns the block element
 *   maxTabs         the limit of six tabs per block
 */
(function (AuroraDocs) {
  'use strict';

  var MAX = 6;

  var strings = {
    en: {
      tabs: 'Tabs',
      tabsInserted: 'Tabs inserted',
      tabsEmpty: 'Tab content',
      tabOne: 'Tab 1',
      tabTwo: 'Tab 2',
      tabOneBody: 'First tab content.',
      tabTwoBody: 'Second tab content.',
      tabLabel: 'Tab {count}'
    },
    de: {
      tabs: 'Registerkarten',
      tabsInserted: 'Registerkarten eingefügt',
      tabsEmpty: 'Inhalt der Registerkarte',
      tabOne: 'Registerkarte 1',
      tabTwo: 'Registerkarte 2',
      tabOneBody: 'Inhalt der ersten Registerkarte.',
      tabTwoBody: 'Inhalt der zweiten Registerkarte.',
      tabLabel: 'Registerkarte {count}'
    }
  };

  function linesToParagraphs(panel, body, fallback) {
    var text = String(body == null ? '' : body);
    if (!text.trim()) text = fallback;
    var lines = text.split(/\r?\n/);
    lines.forEach(function (line) {
      var p = document.createElement('p');
      if (line) p.textContent = line;
      else p.appendChild(document.createElement('br'));
      panel.appendChild(p);
    });
  }

  AuroraDocs.registerPlugin({
    name: 'tabs',
    displayName: 'Tabs',
    strings: strings,

    init: function (ed) {
      var t = function (key, vars) { return ed.t(key, vars); };

      function baseFor() {
        var n = 1;
        while (true) {
          var selector = '[id^="ad-tabs-' + n + '-"], input[name="ad-tabs-' + n + '"]';
          if (!document.querySelector(selector) && !ed.editable.querySelector(selector)) return 'ad-tabs-' + n;
          n++;
        }
      }

      function insert(tabs) {
        var list = Array.isArray(tabs) && tabs.length ? tabs.slice(0, MAX) : [
          { title: t('tabOne'), body: t('tabOneBody') },
          { title: t('tabTwo'), body: t('tabTwoBody') }
        ];
        var base = baseFor();
        var box = document.createElement('div');
        box.className = 'ad-tabs';
        list.forEach(function (tab, i) {
          var row = tab && typeof tab === 'object' ? tab : { title: String(tab || '') };
          var item = document.createElement('div');
          item.className = 'ad-tab';
          var id = base + '-' + (i + 1);
          var input = document.createElement('input');
          input.type = 'radio';
          input.name = base;
          input.id = id;
          if (i === 0) input.setAttribute('checked', '');
          var label = document.createElement('label');
          label.htmlFor = id;
          label.textContent = String(row.title || '').trim() || t('tabLabel', { count: i + 1 });
          var panel = document.createElement('div');
          panel.className = 'ad-tab-panel';
          linesToParagraphs(panel, row.body, t('tabsEmpty'));
          item.appendChild(input);
          item.appendChild(label);
          item.appendChild(panel);
          box.appendChild(item);
        });
        if (ed._restoreRange) ed._restoreRange();
        ed.insertHTML(box.outerHTML);
        ed.notify(t('tabsInserted'), 'ok', 1500);
        return box;
      }

      ed.addCommand({
        name: 'tabs', group: 'insert', type: 'button', label: 'tabs', icon: 'blocks',
        run: function () { insert(); }
      });

      return { insert: insert, maxTabs: MAX };
    }
  });
})(window.AuroraDocs);
