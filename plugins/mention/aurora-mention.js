/* Plugin: @mention. Typing "@" opens a list of names from an option list.
 * Picking one inserts <span class="aurora-mention" data-mention="id">@Name</span>.
 * Options: {users: [{id, name, url?}], trigger: '@', max: 8, onMention(item),
 *   endpoint: null, minChars: 1}
 *
 * With endpoint set (for example 'api/people.php'), each query is sent as GET ?q=<text>, and the
 * response must be a JSON array of {id, name}. Results are validated (a name and an id are
 * required, lengths are limited) and shown as plain text, so a bad entry cannot insert markup.
 * Requests wait 200 ms after typing stops, and an older reply never overwrites a newer one.
 */
(function (AuroraDocs) {
  'use strict';
  var strings = { en: { mentionHint: 'Mention someone', noMention: 'No matches', mentionLabel: 'Mention suggestions' },
    de: {
      mentionHint: 'Person erwähnen',
      noMention: 'Keine Treffer',
      mentionLabel: 'Erwähnungsvorschläge'
    } };

  AuroraDocs.registerPlugin({
    name: 'mention',
    displayName: 'Mentions',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ users: [], trigger: '@', max: 8, onMention: null, endpoint: null, minChars: 1 }, opts || {});
      var popup = null, active = 0, items = [], query = '', anchorRange = null;

      function close() {
        ed._detachInlinePopup(popup);
        popup = null; anchorRange = null; items = [];
      }

      function filter(q) {
        q = q.toLowerCase();
        return cfg.users.filter(function (u) { return u.name.toLowerCase().indexOf(q) >= 0; }).slice(0, cfg.max);
      }

      /** Keeps only well-formed people from a server reply. Anything else is dropped. */
      function validPerson(u) {
        if (!u || typeof u !== 'object') return null;
        var name = typeof u.name === 'string' ? u.name.replace(/\s+/g, ' ').trim().slice(0, 100) : '';
        if (!name) return null;
        if (u.id === undefined || u.id === null || String(u.id) === '' || String(u.id).length > 64) return null;
        return { id: String(u.id), name: name };
      }

      /** Asks the server for matches. Resolves to a list, which is empty on any failure. */
      function searchServer(q) {
        var url = cfg.endpoint + (cfg.endpoint.indexOf('?') < 0 ? '?' : '&') + 'q=' + encodeURIComponent(q);
        return fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (list) { return (Array.isArray(list) ? list : []).map(validPerson).filter(Boolean).slice(0, cfg.max); })
          .catch(function () { return []; });
      }

      function render() {
        if (!popup) {
          popup = document.createElement('div');
          popup.className = 'aurora-popover aurora-mention-list';
          popup.setAttribute('role', 'listbox');
          popup.setAttribute('aria-label', ed.t('mentionLabel'));
          // On the page body, fixed, so the editor's overflow cannot clip it.
          ed._attachInlinePopup(popup);
        }
        popup.textContent = '';
        if (!items.length) {
          popup.appendChild(Object.assign(document.createElement('div'), { className: 'aurora-cm-title', textContent: ed.t('noMention') }));
          return;
        }
        items.forEach(function (u, i) {
          var b = document.createElement('button');
          b.type = 'button'; b.className = 'aurora-popover-item';
          b.setAttribute('role', 'option');
          b.setAttribute('aria-selected', i === active ? 'true' : 'false');
          b.textContent = u.name;
          b.addEventListener('mousedown', function (e) { e.preventDefault(); insert(u); });
          popup.appendChild(b);
        });
        positionPopup();
      }

      function positionPopup() {
        var r = anchorRange && anchorRange.getBoundingClientRect ? anchorRange.getBoundingClientRect() : null;
        if (!r || !popup) return;
        ed._placeAtCaret(popup, r);
      }

      // Finds the trigger and the typed query before the caret, within the current text node.
      function currentQuery() {
        var sel = ed._currentRange();
        if (!sel || !sel.collapsed) return null;
        var node = sel.startContainer;
        if (node.nodeType !== 3) return null;
        var before = node.data.slice(0, sel.startOffset);
        var idx = before.lastIndexOf(cfg.trigger);
        if (idx < 0) return null;
        var q = before.slice(idx + cfg.trigger.length);
        if (/\s/.test(q)) return null;
        if (idx > 0 && !/\s/.test(before.charAt(idx - 1))) return null;
        return { node: node, start: idx, end: sel.startOffset, query: q };
      }

      // Escape cancels the mention: the typed trigger and its query are removed, so the text is clean and a
      // following / can open the slash menu (it needs whitespace or a line start before it).
      function cancelTrigger() {
        var q = currentQuery();
        if (q) {
          var range = document.createRange();
          range.setStart(q.node, q.start);
          range.setEnd(q.node, q.end);
          range.deleteContents();
          var r = document.createRange();
          r.setStart(q.node, q.start); r.collapse(true);
          ed._setSelectionRange(r);
          ed.afterEdit();
        }
        close();
      }

      function insert(u) {
        var q = currentQuery();
        if (!q) return;
        var range = document.createRange();
        range.setStart(q.node, q.start);
        range.setEnd(q.node, q.end);
        range.deleteContents();
        var span = document.createElement('span');
        span.className = 'aurora-mention';
        span.setAttribute('data-mention', String(u.id));
        span.setAttribute('contenteditable', 'false');
        span.textContent = cfg.trigger + u.name;
        range.insertNode(span);
        var sp = document.createTextNode('\u00A0');
        span.parentNode.insertBefore(sp, span.nextSibling);
        var r2 = document.createRange();
        r2.setStart(sp, 1); r2.collapse(true);
        ed._setSelectionRange(r2);
        close();
        ed.afterEdit();
        if (typeof cfg.onMention === 'function') cfg.onMention.call(ed, u);
        ed.emit('mention', u);
      }

      var timer = null, latest = 0;

      function showFor(q, list) {
        items = list;
        active = Math.min(active, Math.max(0, items.length - 1));
        var rng = document.createRange();
        rng.setStart(q.node, q.start); rng.setEnd(q.node, q.end);
        anchorRange = rng;
        render();
      }

      ed.on('change', function () {
        var q = currentQuery();
        if (!q) { close(); clearTimeout(timer); return; }
        query = q.query;
        if (!cfg.endpoint) { showFor(q, filter(query)); return; }
        // Server mode: wait for typing to pause, then ask. An older reply is ignored.
        clearTimeout(timer);
        if (query.length < cfg.minChars) { close(); return; }
        timer = setTimeout(function () {
          var mine = ++latest;
          searchServer(query).then(function (list) {
            if (mine !== latest) return;
            var now = currentQuery();
            if (!now || now.query !== query) return;
            showFor(now, list);
          });
        }, 200);
      });

      ed.editable.addEventListener('keydown', function (e) {
        if (!popup || !items.length) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % items.length; render(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + items.length) % items.length; render(); }
        else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); insert(items[active]); }
        else if (e.key === 'Escape') { e.preventDefault(); cancelTrigger(); }
      });
      ed.on('blur', close);
      ed.addContextMenuHook(function () { return []; });

      return {
        users: cfg.users,
        setUsers: function (u) { cfg.users = u; },
        close: close
      };
    },
    destroy: function () {}
  });
})(window.AuroraDocs);
