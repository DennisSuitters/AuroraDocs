/* Plugin: citations. Insert a numbered citation at the caret and build a reference list
 * from the sources that are cited. The source text is stored on the citation itself, so
 * the numbers and the list survive saving, reloading and sanitising.
 *
 * Saved markup (only standard, sanitised elements and attributes):
 *   in the text:   <sup class="ad-cite"><a href="#ad-ref-1" title="SOURCE">1</a></sup>
 *   at the end:    <div class="ad-refs"><h2>References</h2><ol><li id="ad-ref-1">SOURCE</li></ol></div>
 *
 * A source is the link's title, which the sanitiser keeps. A repeated source keeps the
 * number of its first citation. Numbers follow document order, so moving a citation
 * renumbers the rest.
 *
 * Options:
 *   heading: null           heading above the list (default: the translated "References")
 *   maxLength: 500          longest source accepted
 *
 * Public API (editor.getPlugin('citations')):
 *   sources()               returns [{ n, text }] in the order of first citation
 *   cite(source)            cites a source at the caret
 *   rebuild()               rebuilds numbering and the reference list
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      citations: 'Citation',
      citationSource: 'Source',
      citationSourceLabel: 'Source text',
      citationAdd: 'Insert citation',
      citationList: 'References',
      citationExisting: 'Cite an existing source',
      citationCite: 'Cite',
      citationLabel: 'Citation {n}',
      citationEmpty: 'Type a source first',
      citationAdded: 'Citation added',
      citationNone: 'There are no citations yet.',
      citationHint: 'For example: Ada Lovelace, Notes on the Analytical Engine (1843).',
      citationEdit: 'Edit source',
      citationRemove: 'Remove citation'
    },
    de: {
      citations: 'Quellenangabe',
      citationSource: 'Quelle',
      citationSourceLabel: 'Quellentext',
      citationAdd: 'Quellenangabe einfügen',
      citationList: 'Literatur',
      citationExisting: 'Vorhandene Quelle zitieren',
      citationCite: 'Zitieren',
      citationLabel: 'Quelle {n}',
      citationEmpty: 'Bitte zuerst eine Quelle eingeben',
      citationAdded: 'Quellenangabe eingefügt',
      citationNone: 'Es gibt noch keine Quellenangaben.',
      citationHint: 'Zum Beispiel: Ada Lovelace, Notes on the Analytical Engine (1843).',
      citationEdit: 'Quelle bearbeiten',
      citationRemove: 'Quellenangabe entfernen'
    }
  };

  AuroraDocs.registerPlugin({
    name: 'citations',
    displayName: 'Citations',
    strings: strings,
    init: function (ed, options) {
      var cfg = Object.assign({ heading: null, maxLength: 500 }, options || {});
      var t = function (k, vars) { return ed.t(k, vars); };
      var heading = cfg.heading || t('citationList');

      /** Every citation link in the editable, in document order. */
      function refs() {
        return Array.prototype.slice.call(ed.editable.querySelectorAll('sup.ad-cite > a'));
      }

      function clean(text) {
        return String(text || '').replace(/\s+/g, ' ').trim().slice(0, cfg.maxLength);
      }

      /** The unique sources, numbered by their first citation. */
      function sources() {
        var byText = {};
        var list = [];
        refs().forEach(function (a) {
          var text = a.getAttribute('title') || '';
          if (!text) return;
          if (!Object.prototype.hasOwnProperty.call(byText, text)) {
            byText[text] = list.length + 1;
            list.push({ n: list.length + 1, text: text });
          }
        });
        return list;
      }

      /** Renumbers the citations and rebuilds the reference list from them. */
      function rebuild() {
        var list = refs();
        var byText = {};
        var order = [];
        list.forEach(function (a) {
          var text = clean(a.getAttribute('title'));
          if (!text) text = t('citationSource');
          a.setAttribute('title', text);
          if (!Object.prototype.hasOwnProperty.call(byText, text)) {
            byText[text] = order.length + 1;
            order.push(text);
          }
          var n = byText[text];
          a.textContent = String(n);
          a.setAttribute('href', '#ad-ref-' + n);
          a.setAttribute('aria-label', t('citationLabel', { n: n }));
        });
        var old = ed.editable.querySelector('div.ad-refs');
        if (old) old.parentNode.removeChild(old);
        if (!order.length) return;
        var box = document.createElement('div');
        box.className = 'ad-refs';
        var h = document.createElement('h2');
        h.textContent = heading;
        var ol = document.createElement('ol');
        order.forEach(function (text, i) {
          var li = document.createElement('li');
          li.id = 'ad-ref-' + (i + 1);
          li.textContent = text;
          ol.appendChild(li);
        });
        box.appendChild(h);
        box.appendChild(ol);
        ed.editable.appendChild(box);
      }

      /** Inserts a citation at the caret and puts the caret after it. */
      function cite(source) {
        var text = clean(source);
        if (!text) { ed.notify(t('citationEmpty'), 'error'); return false; }
        ed._restoreRange();
        var r = ed._currentRange();
        if (!r) {
          ed.notify(t('citationEmpty'), 'error');
          return false;
        }
        var sup = document.createElement('sup');
        sup.className = 'ad-cite';
        var a = document.createElement('a');
        a.setAttribute('title', text);
        a.textContent = '0';
        sup.appendChild(a);
        r.collapse(false);
        r.insertNode(sup);
        var after = document.createRange();
        after.setStartAfter(sup);
        after.collapse(true);
        ed._setSelectionRange(after);
        rebuild();
        ed.afterEdit();
        ed.notify(t('citationAdded'), 'info');
        return true;
      }

      ed.registerModal('citations', function (dlg) {
        var wrap = document.createElement('div');
        wrap.className = 'aurora-field';
        var label = document.createElement('label');
        label.textContent = t('citationSourceLabel');
        label.htmlFor = 'ad-citation-' + Math.random().toString(36).slice(2, 8);
        var field = document.createElement('textarea');
        field.id = label.htmlFor;
        field.rows = 3;
        field.setAttribute('placeholder', t('citationHint'));
        wrap.appendChild(label);
        wrap.appendChild(field);
        dlg.body.appendChild(wrap);

        var existing = sources();
        if (existing.length) {
          var title = document.createElement('p');
          title.textContent = t('citationExisting');
          dlg.body.appendChild(title);
          var list = document.createElement('div');
          list.className = 'ad-citation-sources';
          existing.forEach(function (item) {
            var row = document.createElement('p');
            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'aurora-secondary';
            var shortText = item.text.length > 70 ? item.text.slice(0, 67) + '…' : item.text;
            button.textContent = item.n + '. ' + shortText;
            button.setAttribute('aria-label', t('citationCite') + ': ' + item.text);
            button.addEventListener('click', function () {
              dlg.close();
              cite(item.text);
            });
            row.appendChild(button);
            list.appendChild(row);
          });
          dlg.body.appendChild(list);
        }

        var add = document.createElement('button');
        add.type = 'button';
        add.className = 'aurora-primary';
        add.textContent = t('citationAdd');
        add.addEventListener('click', function () {
          var text = field.value.trim();
          if (!text) { field.focus(); return; }
          dlg.close();
          cite(text);
        });
        var cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'aurora-secondary';
        cancel.textContent = ed.t('cancel');
        cancel.addEventListener('click', dlg.close);
        dlg.foot.appendChild(cancel);
        dlg.foot.appendChild(add);
        setTimeout(function () { field.focus(); }, 0);
      });

      ed.addCommand({
        name: 'citations',
        group: 'insert',
        type: 'button',
        label: 'citations',
        icon: 'citation',
        run: function () {
          ed.openModal('citations');
        }
      });

      // Keep the numbering right after any edit, including one made elsewhere in the text.
      var pending = false;
      ed.on('change', function () {
        if (pending) return;
        pending = true;
        setTimeout(function () { pending = false; rebuild(); }, 0);
      });

      return {
        sources: sources,
        cite: cite,
        rebuild: rebuild
      };
    }
  });
})(window.AuroraDocs);
