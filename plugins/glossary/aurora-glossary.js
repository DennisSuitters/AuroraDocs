/* Plugin: glossary. Marks a term with its definition and builds a glossary section from
 * every marked term.
 *
 * Saved markup (only sanitised elements and attributes):
 *   term:      <span class="ad-term" title="A plain JavaScript editor.">AuroraDocs</span>
 *   section:   <div class="ad-glossary"><h2>Glossary</h2><ul><li><strong>…</strong> — …</li></ul></div>
 *
 * The definition lives in the standard title attribute, so it survives saving and shows as a
 * tooltip in a browser. The section is rebuilt from the terms, not edited by hand, so the two
 * cannot disagree.
 *
 * Options: heading: 'Glossary' (the heading of the built section).
 *
 * Public API (editor.getPlugin('glossary')):
 *   mark(term, definition)  marks the selection, or inserts the term at the caret
 *   terms()                 [{ term, definition, count }] sorted by term
 *   build()                 rebuilds the glossary section
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      glossary: 'Glossary',
      glossaryTerm: 'Term',
      glossaryDefinition: 'Definition',
      glossaryMark: 'Mark term',
      glossaryBuild: 'Build glossary',
      glossaryTitle: 'Glossary',
      glossaryEmpty: 'There are no marked terms yet.',
      glossaryInserted: 'Term marked',
      glossaryBuilt: 'Glossary built',
      glossaryAskTerm: 'Type the term first',
      glossaryListLabel: 'Glossary terms',
      glossaryDefinitionShort: 'Definition'
    },
    de: {
      glossary: 'Glossar',
      glossaryTerm: 'Begriff',
      glossaryDefinition: 'Definition',
      glossaryMark: 'Begriff markieren',
      glossaryBuild: 'Glossar erstellen',
      glossaryTitle: 'Glossar',
      glossaryEmpty: 'Es gibt noch keine markierten Begriffe.',
      glossaryInserted: 'Begriff markiert',
      glossaryBuilt: 'Glossar erstellt',
      glossaryAskTerm: 'Bitte zuerst den Begriff eingeben',
      glossaryListLabel: 'Glossarbegriffe',
      glossaryDefinitionShort: 'Definition'
    }
  };

  AuroraDocs.registerPlugin({
    name: 'glossary',
    displayName: 'Glossary',
    strings: strings,

    init: function (ed, options) {
      var cfg = Object.assign({ heading: null }, options || {});
      var t = function (key) { return ed.t(key); };
      var heading = cfg.heading || t('glossaryTitle');

      function markedTerms() {
        return Array.prototype.slice.call(ed.editable.querySelectorAll('span.ad-term'));
      }

      /** Unique terms, sorted by their lower-cased text. */
      function terms() {
        var seen = {};
        var out = [];
        markedTerms().forEach(function (el) {
          var term = String(el.textContent || '').replace(/\s+/g, ' ').trim();
          if (!term) return;
          var key = term.toLowerCase();
          if (seen[key]) {
            seen[key].count += 1;
            return;
          }
          var item = { term: term, definition: String(el.getAttribute('title') || '').trim(), count: 1 };
          seen[key] = item;
          out.push(item);
        });
        out.sort(function (a, b) { return a.term.toLowerCase() < b.term.toLowerCase() ? -1 : a.term.toLowerCase() > b.term.toLowerCase() ? 1 : 0; });
        return out;
      }

      /** The marked term around the caret or the selection, or null. */
      function termAt(range) {
        if (!range) return null;
        var node = range.startContainer;
        while (node && node !== ed.editable) {
          if (node.nodeType === 1 && node.className && /(^|\s)ad-term(\s|$)/.test(node.className)) return node;
          node = node.parentNode;
        }
        return null;
      }

      function selectionText() {
        var sel = window.getSelection && window.getSelection();
        if (!sel || sel.isCollapsed) return '';
        return String(sel.toString() || '').replace(/\s+/g, ' ').trim();
      }

      function mark(term, definition) {
        var text = String(term || '').replace(/\s+/g, ' ').trim();
        var def = String(definition || '').replace(/\s+/g, ' ').trim();
        if (!text) {
          ed.notify(t('glossaryAskTerm'), 'error');
          return false;
        }
        ed._restoreRange();
        var range = ed._currentRange();
        var existing = termAt(range);
        if (existing) {
          if (ed._pushHistory) ed._pushHistory();
          existing.textContent = text;
          if (def) existing.setAttribute('title', def);
          ed.afterEdit();
          return true;
        }
        var termEl = document.createElement('span');
        termEl.className = 'ad-term';
        if (def) termEl.setAttribute('title', def);
        termEl.textContent = text;
        if (ed._pushHistory) ed._pushHistory();
        if (range) {
          range.deleteContents();
          range.insertNode(termEl);
        } else {
          ed.editable.appendChild(termEl);
        }
        if (termEl.parentNode) {
          var after = document.createRange();
          after.setStartAfter(termEl);
          after.collapse(true);
          ed._setSelectionRange(after);
        }
        ed.afterEdit();
        return true;
      }

      function build() {
        var list = terms();
        var old = ed.editable.querySelector('.ad-glossary');
        if (old) old.parentNode.removeChild(old);
        if (!list.length) {
          ed.notify(t('glossaryEmpty'), 'info');
          return false;
        }
        if (ed._pushHistory) ed._pushHistory();
        var section = document.createElement('div');
        section.className = 'ad-glossary';
        var h = document.createElement('h2');
        h.textContent = heading;
        section.appendChild(h);
        var ul = document.createElement('ul');

        list.forEach(function (item) {
          var li = document.createElement('li');
          var strong = document.createElement('strong');
          strong.textContent = item.term;
          li.appendChild(strong);
          li.appendChild(document.createTextNode(' — ' + (item.definition || t('glossaryDefinitionShort'))));
          ul.appendChild(li);
        });
        section.appendChild(ul);
        ed.editable.appendChild(section);
        ed.afterEdit();
        ed.notify(t('glossaryBuilt'), 'ok', 1500);
        return true;
      }

      ed.registerModal('glossary', function (api) {
        var range = ed._currentRange();
        var existing = termAt(range);
        var selected = selectionText();

        var wrap = document.createElement('div');
        var termWrap = document.createElement('div');
        var termLabel = document.createElement('label');
        termLabel.textContent = t('glossaryTerm');
        termLabel.htmlFor = 'ad-glossary-term-' + Math.random().toString(36).slice(2, 8);
        var termInput = document.createElement('input');
        termInput.type = 'text';
        termInput.id = termLabel.htmlFor;
        termInput.value = existing ? existing.textContent : selected;
        termInput.setAttribute('aria-label', t('glossaryTerm'));
        termWrap.appendChild(termLabel);
        termWrap.appendChild(termInput);

        var defWrap = document.createElement('div');
        var defLabel = document.createElement('label');
        defLabel.textContent = t('glossaryDefinition');
        defLabel.htmlFor = 'ad-glossary-def-' + Math.random().toString(36).slice(2, 8);
        var defInput = document.createElement('textarea');
        defInput.id = defLabel.htmlFor;
        defInput.rows = 3;
        defInput.value = existing ? existing.getAttribute('title') || '' : '';
        defInput.setAttribute('aria-label', t('glossaryDefinition'));
        defWrap.appendChild(defLabel);
        defWrap.appendChild(defInput);

        wrap.appendChild(termWrap);
        wrap.appendChild(defWrap);
        api.body.appendChild(wrap);

        var cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'aurora-secondary';
        cancel.textContent = ed.t('cancel');
        cancel.addEventListener('click', api.close);

        var buildButton = document.createElement('button');
        buildButton.type = 'button';
        buildButton.className = 'aurora-secondary';
        buildButton.textContent = t('glossaryBuild');
        buildButton.addEventListener('click', function () {
          api.close();
          build();
        });

        var markButton = document.createElement('button');
        markButton.type = 'button';
        markButton.className = 'aurora-primary';
        markButton.textContent = t('glossaryMark');
        markButton.addEventListener('click', function () {
          if (!termInput.value.trim()) {
            termInput.focus();
            return;
          }
          api.close();
          if (mark(termInput.value, defInput.value)) ed.notify(t('glossaryInserted'), 'ok', 1500);
        });

        api.foot.appendChild(cancel);
        api.foot.appendChild(buildButton);
        api.foot.appendChild(markButton);
        setTimeout(function () { termInput.focus(); termInput.select(); }, 0);
      });

      ed.addCommand({
        name: 'glossary',
        group: 'insert',
        type: 'button',
        label: 'glossary',
        icon: 'glossary',
        run: function () {
          ed.openModal('glossary', { title: 'glossary' });
        }
      });

      ed.addCommand({
        name: 'glossaryList',
        group: 'insert',
        type: 'button',
        label: 'glossaryBuild',
        icon: 'glossary',
        run: function () { build(); }
      });

      return {
        mark: mark,
        terms: terms,
        build: build
      };
    }
  });
})(window.AuroraDocs);
