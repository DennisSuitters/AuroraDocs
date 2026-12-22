/* Plugin: table of authorities. Collects legal and formal authorities from the document and
 * builds a sorted, linked list at the end. It reads two sources:
 *   - marked terms: span.ad-authority, made by markAll(term) or the dialog
 *   - citations: the source stored on sup.ad-cite > a[title] from the citations plugin
 *
 * Saved markup:
 *   <span class="ad-authority" id="ad-auth-1">Miranda v. Arizona</span>
 *   at the end:
 *   <div class="ad-authorities" style="…">
 *     <h2>Table of Authorities</h2>
 *     <ul><li><a href="#ad-auth-1">Miranda v. Arizona</a> <span class="ad-authority-count">(2)</span></li></ul>
 *   </div>
 *
 * The list is rebuilt in place, so building it twice does not add a second copy.
 *
 * Options:
 *   heading: null        heading above the list (default: the translated "Table of Authorities")
 *
 * Public API (editor.getPlugin('table-of-authorities')):
 *   entries()            [{ authority, count, ids }] sorted the way the table is built
 *   markAll(term)        marks every whole-word occurrence in body text; returns the count
 *   build()              rebuilds the list at the end; returns true when it built a list
 *   stale()              true when a built list no longer matches the document
 */
(function (AuroraDocs) {
  'use strict';

  var LIST = '.ad-authorities';
  var SOURCE = '.ad-authority, sup.ad-cite > a';

  var strings = {
    en: {
      tableOfAuthorities: 'Table of authorities',
      toaTitle: 'Table of authorities',
      toaTerm: 'Authority',
      toaTermHint: 'Mark every whole-word use of an authority here, or add a citation in the text first.',
      toaMark: 'Mark all uses',
      toaBuild: 'Build table',
      toaHeading: 'Table of Authorities',
      toaList: 'Authorities in this document',
      toaEmpty: 'There are no authorities in the document yet.',
      toaAsk: 'Enter an authority first.',
      toaMarked: 'Marked {count} uses',
      toaNone: 'There are no authorities to list.',
      toaBuilt: 'Table of authorities built',
      toaCount: '({count})',
      toaStale: 'The document changed since this table was built. Rebuild it to update the list.',
      toaRebuild: 'Rebuild table'
    },
    de: {
      tableOfAuthorities: 'Fundstellenverzeichnis',
      toaTitle: 'Fundstellenverzeichnis',
      toaTerm: 'Fundstelle',
      toaTermHint: 'Jede Fundstelle als ganzes Wort hier markieren oder zuerst eine Quellenangabe im Text einfügen.',
      toaMark: 'Alle Fundstellen markieren',
      toaBuild: 'Verzeichnis erstellen',
      toaHeading: 'Fundstellenverzeichnis',
      toaList: 'Fundstellen in diesem Dokument',
      toaEmpty: 'Es gibt noch keine Fundstellen im Dokument.',
      toaAsk: 'Bitte zuerst eine Fundstelle eingeben.',
      toaMarked: '{count} Fundstellen markiert',
      toaNone: 'Es gibt keine Fundstellen zum Auflisten.',
      toaBuilt: 'Fundstellenverzeichnis erstellt',
      toaCount: '({count})',
      toaStale: 'Das Dokument wurde geändert, seit dieses Verzeichnis erstellt wurde. Erstellen Sie es neu, um die Liste zu aktualisieren.',
      toaRebuild: 'Verzeichnis neu erstellen'
    }
  };

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function isLetter(ch) {
    if (!ch) return false;
    if (/[0-9]/.test(ch)) return true;
    try { return /[\p{L}\p{N}]/u.test(ch); } catch (e) { return /[A-Za-z\u00C0-\u024F]/.test(ch); }
  }

  AuroraDocs.registerPlugin({
    name: 'table-of-authorities',
    displayName: 'Table of authorities',
    strings: strings,

    init: function (ed, options) {
      var cfg = Object.assign({ heading: null }, options || {});
      var t = ed.t.bind(ed);
      var clean = AuroraDocs.dialog.clean;
      var headingText = cfg.heading || t('toaHeading');

      function usedIds() {
        var set = Object.create(null);
        var list = ed.editable.querySelectorAll('[id]');
        for (var i = 0; i < list.length; i++) if (list[i].id) set[list[i].id] = true;
        return set;
      }

      function nextId(used) {
        var n = 1;
        while (used['ad-auth-' + n] || document.getElementById('ad-auth-' + n)) n++;
        used['ad-auth-' + n] = true;
        return 'ad-auth-' + n;
      }

      function sourceElements() {
        var out = [];
        Array.prototype.forEach.call(ed.editable.querySelectorAll(SOURCE), function (el) {
          if (el.closest && el.closest(LIST + ', .ad-refs')) return;
          out.push(el);
        });
        return out;
      }

      function nameOf(el) {
        if (el.nodeName === 'A') return clean(el.getAttribute('title') || el.textContent);
        return clean(el.textContent);
      }

      function collect(assign) {
        var used = assign ? usedIds() : null;
        var byKey = Object.create(null);
        var ordered = [];
        sourceElements().forEach(function (el) {
          var name = nameOf(el);
          if (!name) return;
          var key = name.toLowerCase();
          var entry = byKey[key];
          if (!entry) {
            entry = byKey[key] = { authority: name, count: 0, ids: [] };
            ordered.push(entry);
          }
          entry.count++;
          var id = el.id || '';
          if (assign && !id) {
            id = nextId(used);
            el.id = id;
          }
          if (id && entry.ids.indexOf(id) < 0) entry.ids.push(id);
        });
        ordered.sort(function (a, b) {
          return a.authority.toLowerCase() < b.authority.toLowerCase() ? -1
            : a.authority.toLowerCase() > b.authority.toLowerCase() ? 1 : 0;
        });
        return ordered.map(function (item) {
          return { authority: item.authority, count: item.count, ids: item.ids.slice() };
        });
      }

      function entries() {
        return collect(false);
      }

      function skipNode(textNode) {
        var el = textNode.parentNode;
        if (!el || el.nodeType !== 1) return true;
        return !!(el.closest && el.closest('h1,h2,h3,h4,h5,h6,.ad-authorities,.ad-refs,.ad-authority,sup.ad-cite,code,pre,script,style,textarea,button'));
      }

      function markAll(term) {
        var value = clean(term);
        if (!value) {
          ed.notify(t('toaAsk'), 'error');
          return 0;
        }
        var root = ed.editable;
        var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
          acceptNode: function (node) {
            return skipNode(node) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
          }
        });
        var nodes = [];
        var n;
        while ((n = walker.nextNode())) nodes.push(n);
        var matcher = new RegExp(escapeRegExp(value), 'giu');
        var plans = [];
        nodes.forEach(function (node) {
          var text = node.nodeValue || '';
          var matches = [];
          var match;
          matcher.lastIndex = 0;
          while ((match = matcher.exec(text))) {
            var start = match.index;
            var end = start + match[0].length;
            var before = start > 0 ? text.charAt(start - 1) : '';
            var after = end < text.length ? text.charAt(end) : '';
            if (isLetter(before) || isLetter(after)) continue;
            matches.push({ start: start, end: end, text: match[0] });
          }
          if (matches.length) plans.push({ node: node, text: text, matches: matches });
        });
        if (!plans.length) return 0;
        if (ed._pushHistory) ed._pushHistory();
        var used = usedIds();
        var count = 0;
        plans.forEach(function (plan) {
          var frag = document.createDocumentFragment();
          var last = 0;
          plan.matches.forEach(function (match) {
            if (match.start > last) frag.appendChild(document.createTextNode(plan.text.slice(last, match.start)));
            var span = document.createElement('span');
            span.className = 'ad-authority';
            span.id = nextId(used);
            span.textContent = match.text;
            frag.appendChild(span);
            count++;
            last = match.end;
          });
          if (last < plan.text.length) frag.appendChild(document.createTextNode(plan.text.slice(last)));
          if (plan.node.parentNode) plan.node.parentNode.replaceChild(frag, plan.node);
        });
        ed.afterEdit();
        ed.notify(t('toaMarked', { count: count }), 'ok', 1500);
        return count;
      }

      function listEl() {
        var all = ed.editable.querySelectorAll(LIST);
        return all.length ? all[all.length - 1] : null;
      }

      function removeLists() {
        var all = ed.editable.querySelectorAll(LIST);
        var found = all.length > 0;
        for (var i = 0; i < all.length; i++) all[i].remove();
        return found;
      }

      function build() {
        var preview = collect(false);
        if (!preview.length) {
          if (ed.editable.querySelector(LIST)) {
            if (ed._pushHistory) ed._pushHistory();
            removeLists();
            ed.afterEdit();
          }
          ed.notify(t('toaNone'), 'error');
          return false;
        }
        if (ed._pushHistory) ed._pushHistory();
        var list = collect(true);
        removeLists();
        var box = document.createElement('div');
        box.classList.add('ad-authorities');
        box.setAttribute('style', 'margin:16px 0;padding:10px 14px;background-color:#fff;border:1px solid #d0d5dd;');
        var h = document.createElement('h2');
        h.setAttribute('style', 'margin:0 0 8px;');
        h.textContent = headingText;
        box.appendChild(h);
        var ul = document.createElement('ul');
        ul.setAttribute('style', 'margin:0;padding-left:20px;');
        list.forEach(function (entry) {
          var li = document.createElement('li');
          li.setAttribute('style', 'margin:0 0 4px;');
          if (entry.ids.length) {
            var a = document.createElement('a');
            a.href = '#' + entry.ids[0];
            a.textContent = entry.authority;
            li.appendChild(a);
          } else {
            li.appendChild(document.createTextNode(entry.authority));
          }
          var count = document.createElement('span');
          count.className = 'ad-authority-count';
          count.setAttribute('style', 'margin-left:6px;color:#555555;');
          count.textContent = t('toaCount', { count: entry.count });
          li.appendChild(count);
          ul.appendChild(li);
        });
        ed.editable.appendChild(box);
        box.appendChild(ul);
        ed.afterEdit();
        ed.notify(t('toaBuilt'), 'ok', 1500);
        return true;
      }

      function builtMatches(box, list) {
        var heading = box.querySelector('h2');
        if (!heading || clean(heading.textContent) !== clean(headingText)) return false;
        var items = box.querySelectorAll('li');
        if (items.length !== list.length) return false;
        for (var i = 0; i < list.length; i++) {
          var item = items[i];
          var countEl = item.querySelector('.ad-authority-count');
          if (!countEl || clean(countEl.textContent) !== clean(t('toaCount', { count: list[i].count }))) return false;
          var name = '';
          for (var child = item.firstChild; child; child = child.nextSibling) {
            if (child !== countEl) name += child.textContent || '';
          }
          if (clean(name) !== list[i].authority) return false;
          var link = item.querySelector('a');
          if (list[i].ids.length) {
            if (!link || link.getAttribute('href') !== '#' + list[i].ids[0]) return false;
          } else if (link) return false;
        }
        return true;
      }

      function stale() {
        var box = listEl();
        if (!box) return false;
        return !builtMatches(box, collect(false));
      }

      ed.registerModal('table-of-authorities', function (api) {
        var kit = AuroraDocs.dialog;
        var selected = window.getSelection && window.getSelection();
        var picked = selected && !selected.isCollapsed && ed.editable.contains(selected.anchorNode)
          ? clean(selected.toString()) : '';
        var term = kit.input('text', picked, { 'aria-label': t('toaTerm') });
        var hint = kit.hint(t('toaTermHint'));
        api.body.appendChild(kit.field(t('toaTerm'), term));
        api.body.appendChild(hint);

        var listHeading = document.createElement('h4');
        listHeading.textContent = t('toaList');
        api.body.appendChild(listHeading);
        var listBox = document.createElement('div');
        listBox.setAttribute('role', 'status');
        api.body.appendChild(listBox);

        var staleBox = kit.hint(t('toaStale'));
        staleBox.className += ' ad-toa-stale';
        staleBox.setAttribute('role', 'status');
        staleBox.style.display = 'none';
        api.body.appendChild(staleBox);

        var rebuildBtn = kit.button('secondary', t('toaRebuild'));
        rebuildBtn.style.display = 'none';
        api.body.appendChild(rebuildBtn);

        function refreshStale() {
          var show = !!listEl() && stale();
          staleBox.style.display = show ? '' : 'none';
          rebuildBtn.style.display = show ? '' : 'none';
          rebuildBtn.disabled = !show;
        }

        function paint() {
          while (listBox.firstChild) listBox.removeChild(listBox.firstChild);
          var list = entries();
          if (!list.length) {
            var empty = document.createElement('p');
            empty.textContent = t('toaEmpty');
            listBox.appendChild(empty);
          } else {
            var ul = document.createElement('ul');
            ul.setAttribute('style', 'margin:6px 0;padding-left:20px;');
            list.forEach(function (entry) {
              var li = document.createElement('li');
              li.textContent = entry.authority + ' (' + entry.count + ')';
              ul.appendChild(li);
            });
            listBox.appendChild(ul);
          }
          refreshStale();
        }
        paint();

        var markBtn = kit.button('secondary', t('toaMark'));
        markBtn.addEventListener('click', function () {
          if (!term.value.trim()) { ed.notify(t('toaAsk'), 'error'); term.focus(); return; }
          markAll(term.value);
          paint();
        });
        api.body.appendChild(markBtn);

        rebuildBtn.addEventListener('click', function () {
          build();
          paint();
        });

        kit.foot(api, t('toaBuild'), function () {
          api.close();
          build();
        });
        kit.focus(term, true);
      });

      ed.addCommand({
        name: 'tableOfAuthorities', group: 'insert', type: 'button', label: 'tableOfAuthorities', icon: 'xref',
        run: function () { ed.openModal('table-of-authorities', { title: 'toaTitle' }); }
      });

      return { entries: entries, markAll: markAll, build: build, stale: stale };
    }
  });
})(window.AuroraDocs);
