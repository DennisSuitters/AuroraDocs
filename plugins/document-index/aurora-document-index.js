/* Plugin: document index. Marks terms in the text and builds a sorted back-of-book index section
 * with links to every marked occurrence.
 *
 * Saved markup:
 *   term:    <span class="ad-index-term" id="ad-idx-1">term</span>
 *   section: <div class="ad-document-index"><h2>Index</h2><ul><li><strong>term</strong> <a href="#ad-idx-1">1</a></li></ul></div>
 *
 * The index is rebuilt from the marked terms, so editing the text and building it again keeps the
 * two in step. Terms are grouped without regard to case and sorted alphabetically.
 *
 * Options:
 *   heading: null    the heading of the built section; the localized "Index" by default
 *
 * Public API (editor.getPlugin('document-index')):
 *   mark(term)        marks the selection, or inserts and marks the term at the caret
 *   markAll(term)     marks every whole-word plain-text use of a term; returns the count
 *   entries()         [{ term, count, ids }] sorted by term
 *   build()           rebuilds the index section at the end of the document
 *   stale()           true when the built index no longer matches the marked terms
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      documentIndex: 'Document index',
      documentIndexTitle: 'Document index',
      documentIndexTerm: 'Term',
      documentIndexHint: 'Type a term, or select text in the document first.',
      documentIndexHeading: 'Index',
      documentIndexMark: 'Mark term',
      documentIndexBuild: 'Build index',
      documentIndexEmpty: 'There are no marked terms yet.',
      documentIndexAsk: 'Type or select a term first.',
      documentIndexMarked: 'Term marked',
      documentIndexBuilt: 'Index built',
      documentIndexAll: 'Mark all uses',
      documentIndexAllDone: '{count} uses marked',
      documentIndexAllNone: 'No plain use of this term was found.',
      documentIndexOccurrence: 'Occurrence',
      documentIndexStale: 'The built index is out of date. Build it again to include the latest terms.'
    },
    de: {
      documentIndex: 'Stichwortverzeichnis',
      documentIndexTitle: 'Stichwortverzeichnis',
      documentIndexTerm: 'Begriff',
      documentIndexHint: 'Begriff eingeben oder zuerst Text im Dokument auswählen.',
      documentIndexHeading: 'Index',
      documentIndexMark: 'Begriff markieren',
      documentIndexBuild: 'Index erstellen',
      documentIndexEmpty: 'Es gibt noch keine markierten Begriffe.',
      documentIndexAsk: 'Bitte zuerst einen Begriff eingeben oder auswählen.',
      documentIndexMarked: 'Begriff markiert',
      documentIndexBuilt: 'Index erstellt',
      documentIndexAll: 'Alle markieren',
      documentIndexAllDone: '{count} Vorkommen markiert',
      documentIndexAllNone: 'Kein einfaches Vorkommen dieses Begriffs gefunden.',
      documentIndexOccurrence: 'Vorkommen',
      documentIndexStale: 'Der erstellte Index ist veraltet. Erstellen Sie ihn neu, damit die neuesten Begriffe enthalten sind.'
    }
  };

  function squash(value) {
    return String(value == null ? '' : value).split(/\s+/).join(' ').trim();
  }

  function selectionText() {
    var sel = window.getSelection && window.getSelection();
    if (!sel || sel.isCollapsed) return '';
    return squash(sel.toString());
  }

  function wordChar(ch) {
    return !!ch && /[0-9A-Za-z_\u00C0-\u02AF\u0370-\uFFFF]/.test(ch);
  }

  function matchesAt(text, pos, term, lower) {
    var end = pos + term.length;
    if (end > text.length) return false;
    if (text.substr(pos, term.length).toLowerCase() !== (lower || term.toLowerCase())) return false;
    var before = pos > 0 ? text.charAt(pos - 1) : '';
    var after = end < text.length ? text.charAt(end) : '';
    return (!wordChar(term.charAt(0)) || !wordChar(before))
      && (!wordChar(term.charAt(term.length - 1)) || !wordChar(after));
  }

  AuroraDocs.registerPlugin({
    name: 'document-index',
    displayName: 'Document index',
    strings: strings,

    init: function (ed, options) {
      var cfg = Object.assign({ heading: null }, options || {});
      var t = function (key, vars) { return ed.t(key, vars); };

      function nextId() {
        var n = 1, id;
        do {
          id = 'ad-idx-' + n++;
        } while (document.getElementById(id) || ed.editable.querySelector('[id="' + id + '"]'));
        return id;
      }

      function spans() {
        return Array.prototype.slice.call(ed.editable.querySelectorAll('span.ad-index-term'));
      }

      function termAt(range) {
        if (!range) return null;
        var node = range.startContainer;
        while (node && node !== ed.editable) {
          if (node.nodeType === 1 && /(^|\s)ad-index-term(\s|$)/.test(String(node.className || ''))) return node;
          node = node.parentNode;
        }
        return null;
      }

      function mark(term) {
        var text = squash(term || selectionText());
        if (!text) {
          ed.notify(t('documentIndexAsk'), 'error');
          return false;
        }
        if (ed._restoreRange) ed._restoreRange();
        var range = ed._currentRange();
        var existing = termAt(range);
        if (ed._pushHistory) ed._pushHistory();
        if (existing) {
          existing.textContent = text;
          ed.afterEdit();
          ed.notify(t('documentIndexMarked'), 'ok', 1500);
          return true;
        }
        var span = document.createElement('span');
        span.className = 'ad-index-term';
        span.id = nextId();
        span.textContent = text;
        if (range && ed.editable.contains(range.startContainer)) {
          range.deleteContents();
          range.insertNode(span);
          var after = document.createRange();
          after.setStartAfter(span);
          after.collapse(true);
          ed._setSelectionRange(after);
        } else {
          ed.editable.appendChild(span);
        }
        ed.afterEdit();
        ed.notify(t('documentIndexMarked'), 'ok', 1500);
        return true;
      }

      function skipNode(node) {
        var el = node.parentNode;
        while (el && el !== ed.editable) {
          if (el.nodeType === 1) {
            if (/^(A|CODE|PRE|SCRIPT|STYLE|TEXTAREA|H1|H2|H3|H4|H5|H6)$/.test(el.nodeName)) return true;
            if (/(^|\s)(ad-index-term|ad-document-index)(\s|$)/.test(String(el.className || ''))) return true;
          }
          el = el.parentNode;
        }
        return el !== ed.editable;
      }

      function markAll(term) {
        var text = squash(term || '');
        if (!text) {
          ed.notify(t('documentIndexAsk'), 'error');
          return 0;
        }
        var lower = text.toLowerCase();
        var walker = document.createTreeWalker(ed.editable, 4, null, false);
        var plans = [];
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
            var node = plan.node;
            plan.at.slice().reverse().forEach(function (offset) {
              if (offset + text.length > node.nodeValue.length) return;
              var matched = node.splitText(offset);
              matched.splitText(text.length);
              var span = document.createElement('span');
              span.className = 'ad-index-term';
              span.id = nextId();
              matched.parentNode.replaceChild(span, matched);
              span.appendChild(matched);
              count++;
            });
          });
          if (count) ed.afterEdit();
        }
        if (count) ed.notify(t('documentIndexAllDone', { count: count }), 'ok', 1500);
        else ed.notify(t('documentIndexAllNone'), 'info');
        return count;
      }

      function collect(assignIds) {
        var seen = Object.create(null);
        var out = [];
        spans().forEach(function (el) {
          var term = squash(el.textContent);
          if (!term) return;
          var key = term.toLowerCase();
          if (!el.id && assignIds !== false) el.id = nextId();
          if (!seen[key]) {
            seen[key] = { term: term, count: 0, ids: [] };
            out.push(seen[key]);
          }
          seen[key].count++;
          seen[key].ids.push(el.id || '');
        });
        out.sort(function (a, b) { return a.term.toLowerCase() < b.term.toLowerCase() ? -1 : a.term.toLowerCase() > b.term.toLowerCase() ? 1 : 0; });
        return out;
      }

      function entries() { return collect(true); }

      function headingText() {
        return cfg.heading || t('documentIndexHeading');
      }

      function builtMatches(list) {
        var old = ed.editable.querySelector('.ad-document-index');
        if (!old) return true;
        var heading = old.querySelector('h2');
        if (!heading || squash(heading.textContent) !== headingText()) return false;
        var items = old.querySelectorAll('li');
        if (items.length !== list.length) return false;
        for (var i = 0; i < list.length; i++) {
          var strong = items[i].querySelector('strong');
          if (!strong || squash(strong.textContent) !== list[i].term) return false;
          var links = items[i].querySelectorAll('a');
          if (links.length !== list[i].ids.length) return false;
          for (var j = 0; j < links.length; j++) {
            if (links[j].getAttribute('href') !== '#' + list[i].ids[j]) return false;
          }
        }
        return true;
      }

      function stale() {
        var old = ed.editable.querySelector('.ad-document-index');
        if (!old) return false;
        return !builtMatches(collect(false));
      }

      function build() {
        var list = entries();
        if (!list.length) {
          ed.notify(t('documentIndexEmpty'), 'info');
          return false;
        }
        if (ed._pushHistory) ed._pushHistory();
        var old = ed.editable.querySelector('.ad-document-index');
        if (old && old.parentNode) old.parentNode.removeChild(old);
        var section = document.createElement('div');
        section.className = 'ad-document-index';
        var heading = document.createElement('h2');
        heading.textContent = headingText();
        section.appendChild(heading);
        var ul = document.createElement('ul');
        list.forEach(function (item) {
          var li = document.createElement('li');
          var strong = document.createElement('strong');
          strong.textContent = item.term;
          li.appendChild(strong);
          li.appendChild(document.createTextNode(' — '));
          item.ids.forEach(function (id, i) {
            if (i) li.appendChild(document.createTextNode(', '));
            var a = document.createElement('a');
            a.href = '#' + id;
            a.textContent = String(i + 1);
            a.title = t('documentIndexOccurrence') + ' ' + (i + 1) + ': ' + item.term;
            li.appendChild(a);
          });
          ul.appendChild(li);
        });
        section.appendChild(ul);
        ed.editable.appendChild(section);
        ed.afterEdit();
        ed.notify(t('documentIndexBuilt'), 'ok', 1500);
        return true;
      }

      ed.registerModal('document-index', function (api) {
        var kit = AuroraDocs.dialog;
        var selected = selectionText();
        var termInput = kit.input('text', selected, { 'aria-label': t('documentIndexTerm') });
        var hint = document.createElement('p');
        hint.textContent = t('documentIndexHint');
        var staleHint = document.createElement('p');
        staleHint.className = 'aurora-field-hint ad-index-stale';
        staleHint.textContent = t('documentIndexStale');
        staleHint.hidden = !stale();
        api.body.appendChild(kit.field(t('documentIndexTerm'), termInput));
        api.body.appendChild(hint);
        api.body.appendChild(staleHint);

        var buildButton = kit.button('secondary', t('documentIndexBuild'));
        buildButton.addEventListener('click', function () {
          api.close();
          build();
        });
        var allButton = kit.button('secondary', t('documentIndexAll'));
        allButton.addEventListener('click', function () {
          if (!termInput.value.trim()) { termInput.focus(); return; }
          api.close();
          markAll(termInput.value);
        });

        kit.foot(api, t('documentIndexMark'), function () {
          if (!termInput.value.trim()) { termInput.focus(); return; }
          api.close();
          mark(termInput.value);
        });
        api.foot.insertBefore(buildButton, api.foot.lastChild);
        api.foot.insertBefore(allButton, api.foot.lastChild);
        setTimeout(function () { termInput.focus(); termInput.select(); }, 0);
      });

      ed.addCommand({
        name: 'documentIndex', group: 'insert', type: 'button', label: 'documentIndex', icon: 'toc',
        run: function () { ed.openModal('document-index', { title: 'documentIndexTitle' }); }
      });

      ed.addCommand({
        name: 'buildDocumentIndex', group: 'insert', type: 'button', label: 'documentIndexBuild', icon: 'toc',
        run: function () { build(); }
      });

      return {
        mark: mark,
        markAll: markAll,
        entries: entries,
        build: build,
        stale: stale
      };
    }
  });
})(window.AuroraDocs);
