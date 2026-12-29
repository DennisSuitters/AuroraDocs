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
 *   linkAll(quiet)          marks the first plain-text use of every known term; returns the count
 *   markAll(term, def)      marks every whole-word use of one term; returns the count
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
      glossaryDefinitionShort: 'Definition',
      glossaryLink: 'Link terms',
      glossaryLinked: 'Linked {count} terms',
      glossaryLinkedOne: 'Linked 1 term',
      glossaryLinkNone: 'No new term to link.',
      glossaryMarkAll: 'Mark all uses',
      glossaryMarkedAll: '{count} uses marked',
      glossaryMarkedOne: 'One use marked',
      glossaryNoNew: 'No plain use of this term was found.'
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
      glossaryDefinitionShort: 'Definition',
      glossaryLink: 'Begriffe verknüpfen',
      glossaryLinked: '{count} Begriffe verknüpft',
      glossaryLinkedOne: 'Ein Begriff verknüpft',
      glossaryLinkNone: 'Kein neuer Begriff zum Verknüpfen.',
      glossaryMarkAll: 'Alle Vorkommen markieren',
      glossaryMarkedAll: '{count} Vorkommen markiert',
      glossaryMarkedOne: 'Ein Vorkommen markiert',
      glossaryNoNew: 'Kein einfaches Vorkommen dieses Begriffs gefunden.'
    }
  };

  AuroraDocs.registerPlugin({
    name: 'glossary',
    displayName: 'Glossary',
    strings: strings,

    init: function (ed, options) {
      var cfg = Object.assign({ heading: null }, options || {});
      var t = function (key, params) { return ed.t(key, params); };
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

      /** True when the character joins words, so a term must not start or end inside it. */
      function wordChar(ch) {
        return !!ch && /[0-9A-Za-z_\u00C0-\u02AF\u0370-\uFFFF]/.test(ch);
      }

      /** True when `term` starts at `pos` in `text` as a whole word, ignoring case. */
      function matchesAt(text, pos, term, lower) {
        var end = pos + term.length;
        if (end > text.length) return false;
        if (text.substr(pos, term.length).toLowerCase() !== (lower || term.toLowerCase())) return false;
        var before = pos > 0 ? text.charAt(pos - 1) : '';
        var after = end < text.length ? text.charAt(end) : '';
        return (!wordChar(term.charAt(0)) || !wordChar(before)) &&
          (!wordChar(term.charAt(term.length - 1)) || !wordChar(after));
      }

      /** True when a text node already sits inside a marked term. */
      function insideTerm(node) {
        var el = node.parentNode;
        while (el && el !== ed.editable) {
          if (el.nodeType === 1 && /(^|\s)ad-term(\s|$)/.test(String(el.className || ''))) return true;
          el = el.parentNode;
        }
        return false;
      }

      /** True when a text node sits in a place where a term is not marked. */
      function skipNode(node) {
        var el = node.parentNode;
        while (el && el !== ed.editable) {
          if (el.nodeType === 1) {
            if (/^(A|CODE|PRE|SCRIPT|STYLE|TEXTAREA|H1|H2|H3|H4|H5|H6)$/.test(el.nodeName)) return true;
            if (/(^|\s)(ad-term|ad-glossary)(\s|$)/.test(String(el.className || ''))) return true;
          }
          el = el.parentNode;
        }
        return el !== ed.editable;
      }

      /** The first position of `term` in `text` as a whole word, or -1. */
      function firstAt(text, term) {
        var lower = term.toLowerCase();
        for (var pos = 0; pos <= text.length - term.length; pos++) {
          if (matchesAt(text, pos, term, lower)) return pos;
        }
        return -1;
      }

      /**
       * The terms whose first use in the document is already marked. Their next use must stay
       * plain, so a second pass over the same text changes nothing.
       */
      function linkedFirst() {
        var done = {};
        terms().forEach(function (item) {
          var walker = document.createTreeWalker(ed.editable, 4, null, false);
          var node;
          while ((node = walker.nextNode())) {
            if (firstAt(String(node.nodeValue || ''), item.term) < 0) continue;
            if (insideTerm(node)) { done[item.term.toLowerCase()] = true; break; }
            // A link, a heading or the glossary is not a candidate, so look further on.
            if (skipNode(node)) continue;
            break;
          }
        });
        return done;
      }

      /**
       * Wraps the first plain-text use of every known term. The plan is collected before any
       * change, so the offsets stay valid, and each term is marked once. Returns the count.
       */
      function linkAll(quiet) {
        var list = terms();
        var count = 0;
        if (list.length) {
          // A longer term wins when two start at the same place.
          list.sort(function (a, b) { return b.term.length - a.term.length; });
          var keys = list.map(function (item) { return item.term.toLowerCase(); });
          var taken = linkedFirst();
          var plans = [];
          var walker = document.createTreeWalker(ed.editable, 4, null, false);
          var node;
          while ((node = walker.nextNode())) {
            if (skipNode(node)) continue;
            var text = String(node.nodeValue || '');
            var matches = [];
            for (var pos = 0; pos < text.length; pos++) {
              for (var i = 0; i < list.length; i++) {
                var key = keys[i];
                if (taken[key] || !matchesAt(text, pos, list[i].term, key)) continue;
                matches.push({ at: pos, len: list[i].term.length, item: list[i] });
                taken[key] = true;
                pos += list[i].term.length - 1;
                break;
              }
            }
            if (matches.length) plans.push({ node: node, matches: matches });
          }
          if (plans.length) {
            if (ed._pushHistory) ed._pushHistory();
            plans.forEach(function (plan) {
              // Right to left, so an earlier offset in the same text node stays valid.
              for (var k = plan.matches.length - 1; k >= 0; k--) {
                var m = plan.matches[k];
                var range = document.createRange();
                range.setStart(plan.node, m.at);
                range.setEnd(plan.node, m.at + m.len);
                var span = document.createElement('span');
                span.className = 'ad-term';
                if (m.item.definition) span.setAttribute('title', m.item.definition);
                try {
                  range.surroundContents(span);
                  count += 1;
                } catch (e) { /* the node changed under the plan */ }
              }
            });
            if (count) ed.afterEdit();
          }
        }
        if (count) {
          ed.notify(count === 1 ? t('glossaryLinkedOne') : t('glossaryLinked', { count: count }), 'ok', 1500);
        } else if (!quiet) {
          ed.notify(list.length ? t('glossaryLinkNone') : t('glossaryEmpty'), 'info');
        }
        return count;
      }

      /**
       * Wraps every whole-word use of one term in the plain text. The matches are found before
       * any change, so their offsets stay valid, and each use is wrapped from the end of its text
       * node backwards. One snapshot keeps one undo for the whole pass. Returns the count.
       */
      function markAll(term, definition) {
        var text = String(term || '').replace(/\s+/g, ' ').trim();
        if (!text) {
          ed.notify(t('glossaryAskTerm'), 'error');
          return 0;
        }
        var def = String(definition || '').replace(/\s+/g, ' ').trim();
        var lower = text.toLowerCase();
        var plans = [];
        var walker = document.createTreeWalker(ed.editable, 4, null, false);
        var node;
        while ((node = walker.nextNode())) {
          if (skipNode(node)) continue;
          var value = String(node.nodeValue || '');
          var at = [];
          for (var pos = 0; pos <= value.length - text.length; pos++) {
            if (!matchesAt(value, pos, text, lower)) continue;
            at.push(pos);
            pos += text.length - 1;
          }
          if (at.length) plans.push({ node: node, at: at });
        }
        var count = 0;
        if (plans.length) {
          if (ed._pushHistory) ed._pushHistory();
          plans.forEach(function (plan) {
            // Right to left, so an earlier offset in the same text node stays valid.
            for (var k = plan.at.length - 1; k >= 0; k--) {
              var range = document.createRange();
              range.setStart(plan.node, plan.at[k]);
              range.setEnd(plan.node, plan.at[k] + text.length);
              var span = document.createElement('span');
              span.className = 'ad-term';
              if (def) span.setAttribute('title', def);
              try {
                range.surroundContents(span);
                count += 1;
              } catch (e) { /* the node changed under the plan */ }
            }
          });
          if (count) ed.afterEdit();
        }
        if (count) {
          ed.notify(count === 1 ? t('glossaryMarkedOne') : t('glossaryMarkedAll', { count: count }), 'ok', 1500);
        } else {
          ed.notify(t('glossaryNoNew'), 'info');
        }
        return count;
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
        var kit = AuroraDocs.dialog;
        var range = ed._currentRange();
        var existing = termAt(range);
        var selected = selectionText();

        var termInput = kit.input('text', existing ? existing.textContent : selected, { 'aria-label': t('glossaryTerm') });
        var defInput = document.createElement('textarea');
        defInput.rows = 3;
        defInput.value = existing ? existing.getAttribute('title') || '' : '';
        defInput.setAttribute('aria-label', t('glossaryDefinition'));
        api.body.appendChild(kit.field(t('glossaryTerm'), termInput));
        api.body.appendChild(kit.field(t('glossaryDefinition'), defInput));

        var buildButton = kit.button('secondary', t('glossaryBuild'));
        buildButton.addEventListener('click', function () {
          api.close();
          build();
        });

        var linkButton = kit.button('secondary', t('glossaryLink'));
        linkButton.addEventListener('click', function () {
          api.close();
          linkAll();
        });

        var markAllButton = kit.button('secondary', t('glossaryMarkAll'));
        markAllButton.addEventListener('click', function () {
          if (!termInput.value.trim()) {
            termInput.focus();
            return;
          }
          api.close();
          markAll(termInput.value, defInput.value);
        });

        kit.foot(api, t('glossaryMark'), function () {
          if (!termInput.value.trim()) {
            termInput.focus();
            return;
          }
          api.close();
          if (mark(termInput.value, defInput.value)) ed.notify(t('glossaryInserted'), 'ok', 1500);
        });
        // The mark button is the primary one; the three actions sit before it.
        api.foot.insertBefore(buildButton, api.foot.lastChild);
        api.foot.insertBefore(linkButton, api.foot.lastChild);
        api.foot.insertBefore(markAllButton, api.foot.lastChild);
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
        build: build,
        linkAll: linkAll,
        markAll: markAll
      };
    }
  });
})(window.AuroraDocs);
