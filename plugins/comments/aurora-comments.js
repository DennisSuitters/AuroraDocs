/* Plugin: comments. Attach a note to the selected text. The anchor is a <span>
 * with an id of the form "aurora-c-<n>", so it survives the sanitizer and
 * getHTML()/setHTML(). The notes themselves are kept in the plugin's store, keyed
 * by that id, and can be saved with a storage adapter.
 *
 * Options:
 *   storage: null          {load(docId) -> {id: {text, author, at, replies}}, save(docId, map)}
 *   docId: 'default'
 *   author: 'You'          name recorded on new comments and replies
 *   users: []              optional [{id, name}] for @mention suggestions in comment dialogs
 *   onChange: fn(list)
 * Also exposes api.add(text), api.reply(id, text, author?), api.removeReply(id, replyId),
 * api.list(), api.remove(id), api.resolve(id), api.count(), api.summary(), api.exportMarkdown(),
 * api.exportJSON() and api.download(filename?).
 * summary() returns { docId, total, open, resolved,
 *   comments: [{ id, text, author, at, resolved, quote, replies: [{ id, text, author, at }] }] }
 * with comments in natural number order and quote taken from the live anchor span.
 * exportMarkdown() returns a Markdown review summary with ISO timestamps, or '' when there are no comments;
 * download(filename?) saves it as a .md file and returns the sanitised filename, or false.
 * exportJSON() returns pretty JSON of summary(). Records loaded from the storage adapter are
 * validated: invalid ids, entries without text and non-object records are dropped, replies keep
 * only valid r-<n> ids and non-empty text, text and author values are coerced to trimmed strings,
 * a non-numeric timestamp is replaced with the current time, and resolved becomes a boolean.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { comments: 'Comments', commentAdd: 'Add comment', commentPrompt: 'Comment on the selected text',
          commentNone: 'Select text to comment on.', commentEmpty: 'No comments yet.',
          commentRemove: 'Remove', commentResolve: 'Resolve', commentAdded: 'Comment added.',
          commentCopy: 'Copy summary', commentExport: 'Export .md',
          commentCopied: 'Comment summary copied.', commentCopyFail: 'Could not copy the comment summary.',
          commentExported: 'Comment summary exported: {name}', commentExportFail: 'Could not export the comment summary.',
          commentSummaryHeading: 'Comment summary',
          commentSummaryMeta: 'Document: {docId}. Open: {open}. Resolved: {resolved}.',
          commentSummaryOpen: 'Open',
          commentSummaryResolved: 'Resolved',
          commentReply: 'Reply', commentReplyPrompt: 'Reply to this comment',
          commentReplyAdded: 'Reply added.', commentReplyNone: 'That comment is no longer available.',
          commentRemoveReply: 'Remove reply', commentMentions: 'Mention a person' },
    de: {
      comments: 'Kommentare',
      commentAdd: 'Kommentar hinzufügen',
      commentPrompt: 'Kommentar zum markierten Text',
      commentNone: 'Markieren Sie Text, den Sie kommentieren möchten.',
      commentEmpty: 'Noch keine Kommentare.',
      commentRemove: 'Entfernen',
      commentResolve: 'Erledigt',
      commentAdded: 'Kommentar hinzugefügt.',
      commentCopy: 'Zusammenfassung kopieren',
      commentExport: '.md exportieren',
      commentCopied: 'Kommentarzusammenfassung kopiert.',
      commentCopyFail: 'Die Kommentarzusammenfassung konnte nicht kopiert werden.',
      commentExported: 'Kommentarzusammenfassung exportiert: {name}',
      commentExportFail: 'Die Kommentarzusammenfassung konnte nicht exportiert werden.',
      commentSummaryHeading: 'Kommentarzusammenfassung',
      commentSummaryMeta: 'Dokument: {docId}. Offen: {open}. Erledigt: {resolved}.',
      commentSummaryOpen: 'Offen',
      commentSummaryResolved: 'Erledigt',
      commentReply: 'Antworten',
      commentReplyPrompt: 'Auf diesen Kommentar antworten',
      commentReplyAdded: 'Antwort hinzugefügt.',
      commentReplyNone: 'Dieser Kommentar ist nicht mehr verfügbar.',
      commentRemoveReply: 'Antwort entfernen',
      commentMentions: 'Person erwähnen'
    }
  };

  var PREFIX = 'aurora-c-';
  var ID_RE = /^aurora-c-([1-9]\d*)$/;

  AuroraDocs.registerPlugin({
    name: 'comments',
    displayName: 'Comments',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ storage: null, docId: 'default', author: 'You', users: [], onChange: null }, opts || {});

      function storedTime(value, fallback) {
        return typeof value === 'number' && isFinite(value) && value > 0 ? value : fallback;
      }

      function cleanAuthor(value, fallback) {
        return String(value == null ? fallback : value).trim() || fallback;
      }

      function loadReplies(raw, fallbackAt) {
        var out = [], seen = {};
        if (!Array.isArray(raw)) return out;
        raw.forEach(function (item) {
          if (!item || typeof item !== 'object' || Array.isArray(item)) return;
          var text = String(item.text == null ? '' : item.text).trim();
          var id = typeof item.id === 'string' && /^r-[1-9]\d*$/.test(item.id) ? item.id : null;
          if (!text || !id || seen[id]) return;
          seen[id] = true;
          out.push({ id: id, text: text, author: cleanAuthor(item.author, cfg.author), at: storedTime(item.at, fallbackAt) });
        });
        return out;
      }

      /** Loads stored comments and drops invalid ids, non-objects, empty text and bad replies. */
      function loadStore(raw) {
        var out = {};
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
        Object.keys(raw).forEach(function (id) {
          if (!ID_RE.test(id)) return;
          var item = raw[id];
          if (!item || typeof item !== 'object' || Array.isArray(item)) return;
          var note = String(item.text == null ? '' : item.text).trim();
          if (!note) return;
          var at = storedTime(item.at, Date.now());
          out[id] = {
            text: note,
            author: cleanAuthor(item.author, cfg.author),
            at: at,
            resolved: !!item.resolved,
            replies: loadReplies(item.replies, at)
          };
        });
        return out;
      }

      var store = loadStore(cfg.storage && typeof cfg.storage.load === 'function' ? cfg.storage.load(cfg.docId) : {});
      var seq = Object.keys(store).reduce(function (m, k) {
        var n = parseInt(k.slice(PREFIX.length), 10); return isNaN(n) ? m : Math.max(m, n);
      }, 0);
      var replySeq = 0;
      Object.keys(store).forEach(function (id) {
        store[id].replies.forEach(function (r) {
          var m = /^r-(\d+)$/.exec(r.id);
          if (m) replySeq = Math.max(replySeq, parseInt(m[1], 10));
        });
      });
      var users = cleanUsers(cfg.users);

      function persist() {
        if (cfg.storage && typeof cfg.storage.save === 'function') cfg.storage.save(cfg.docId, Object.assign({}, store));
        if (typeof cfg.onChange === 'function') cfg.onChange.call(ed, list());
      }

      function list() {
        return Object.keys(store).map(function (id) { return Object.assign({ id: id }, store[id]); });
      }

      function commentNumber(id) {
        var m = /^aurora-c-(\d+)$/.exec(String(id || ''));
        return m ? parseInt(m[1], 10) : Infinity;
      }

      /** A stable order by comment number, then id. */
      function sortedList() {
        return list().sort(function (a, b) {
          var na = commentNumber(a.id), nb = commentNumber(b.id);
          if (na !== nb) return na - nb;
          var sa = String(a.id), sb = String(b.id);
          return sa < sb ? -1 : sa > sb ? 1 : 0;
        });
      }

      /** The live text inside a comment anchor, or '' when the anchor is gone. */
      function quoteOf(id) {
        var key = String(id || '');
        var span = ed.editable && /^aurora-c-\d+$/.test(key) ? ed.editable.querySelector('#' + key) : null;
        return span ? String(span.textContent || '').replace(/\s+/g, ' ').trim() : '';
      }

      function oneLine(value) {
        return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
      }

      function cleanUsers(raw) {
        var out = [], seen = {};
        if (!Array.isArray(raw)) return out;
        raw.forEach(function (u) {
          if (!u || typeof u !== 'object') return;
          var name = oneLine(u.name).slice(0, 80);
          var key = name.toLowerCase();
          if (!name || seen[key]) return;
          seen[key] = true;
          out.push({ id: String(u.id == null ? name : u.id).slice(0, 64), name: name });
        });
        return out.slice(0, 50);
      }

      function formatWhen(at) {
        var d = new Date(at);
        return isNaN(d.getTime()) ? '' : d.toLocaleString();
      }

      /** Adds a small @mention picker below a comment or reply field; plain text, no markup. */
      function bindMentions(field, container) {
        if (!users.length) return;
        var bar = AuroraDocs.make('div', { class: 'aurora-comment-mentions' });
        bar.setAttribute('role', 'group');
        bar.setAttribute('aria-label', ed.t('commentMentions'));
        bar.setAttribute('style', 'display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;');
        container.appendChild(bar);
        function token() {
          var pos = typeof field.selectionStart === 'number' ? field.selectionStart : field.value.length;
          var before = field.value.slice(0, pos);
          var m = /(?:^|\s)@([^\s@]*)$/.exec(before);
          return { pos: pos, start: m ? pos - m[1].length - 1 : -1, query: m ? m[1].toLowerCase() : '' };
        }
        function paint() {
          bar.textContent = '';
          var t = token();
          var shown = users.filter(function (u) {
            return !t.query || u.name.toLowerCase().indexOf(t.query) === 0;
          }).slice(0, 12);
          shown.forEach(function (u) {
            var b = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: '@' + u.name });
            b.setAttribute('style', 'width:auto;');
            b.addEventListener('mousedown', function (e) { e.preventDefault(); });
            b.addEventListener('click', function () {
              var cur = token();
              var at = cur.start >= 0 ? cur.start : cur.pos;
              var before = field.value.slice(0, at);
              var after = field.value.slice(cur.pos);
              var insert = (cur.start >= 0 ? '' : (before && !/\s$/.test(before) ? ' ' : '')) + '@' + u.name + ' ';
              field.value = before + insert + after;
              var pos = before.length + insert.length;
              field.focus();
              field.setSelectionRange(pos, pos);
              paint();
            });
            bar.appendChild(b);
          });
          bar.hidden = !shown.length;
        }
        field.addEventListener('input', paint);
        field.addEventListener('keyup', paint);
        field.addEventListener('click', paint);
        paint();
      }

      function commentField(dlg, label) {
        var field = document.createElement('textarea');
        field.className = 'aurora-comment-field';
        field.rows = 3;
        field.setAttribute('aria-label', label);
        dlg.body.appendChild(AuroraDocs.dialog.field(label, field));
        bindMentions(field, dlg.body);
        return field;
      }

      /** Escapes the few Markdown characters that could break a list item or quote. */
      function escapeMd(value) {
        return oneLine(value).replace(/([\\`*_[\]<>])/g, '\\$1');
      }

      function summary() {
        var items = sortedList().map(function (c) {
          var replies = (Array.isArray(c.replies) ? c.replies : []).map(function (r) {
            return { id: r.id, text: String(r.text || ''), author: String(r.author || ''), at: r.at || 0 };
          });
          return {
            id: c.id,
            text: String(c.text || ''),
            author: String(c.author || ''),
            at: c.at || 0,
            resolved: !!c.resolved,
            quote: quoteOf(c.id),
            replies: replies
          };
        });
        var resolved = items.filter(function (c) { return c.resolved; }).length;
        return {
          docId: cfg.docId,
          total: items.length,
          open: items.length - resolved,
          resolved: resolved,
          comments: items
        };
      }

      function exportMarkdown() {
        var data = summary();
        if (!data.comments.length) return '';
        var lines = [
          '# ' + ed.t('commentSummaryHeading'),
          '',
          ed.t('commentSummaryMeta', {
            docId: escapeMd(data.docId),
            open: data.open,
            resolved: data.resolved
          }),
          ''
        ];
        data.comments.forEach(function (c) {
          var state = c.resolved ? ed.t('commentSummaryResolved') : ed.t('commentSummaryOpen');
          var when = '';
          if (c.at) {
            var date = new Date(c.at);
            if (!isNaN(date.getTime())) when = date.toISOString();
          }
          lines.push('- **' + escapeMd(c.author) + '** (' + state + (when ? ', ' + when : '') + '): ' + escapeMd(c.text));
          if (c.quote) lines.push('  > ' + escapeMd(c.quote));
          (c.replies || []).forEach(function (r) {
            var replyWhen = '';
            if (r.at) {
              var replyDate = new Date(r.at);
              if (!isNaN(replyDate.getTime())) replyWhen = replyDate.toISOString();
            }
            lines.push('  - **' + escapeMd(r.author) + '**' + (replyWhen ? ' (' + replyWhen + ')' : '') + ': ' + escapeMd(r.text));
          });
        });
        return lines.join('\n') + '\n';
      }

      function exportJSON() {
        return JSON.stringify(summary(), null, 2);
      }

      /** A safe .md filename: no path parts or control characters, always ending in .md. */
      function safeFilename(value) {
        var name = String(value == null ? '' : value)
          .replace(/[\u0000-\u001f\u007f\\/:*?"<>|]+/g, '-')
          .replace(/\.{2,}/g, '.')
          .replace(/^[.\-]+/, '')
          .trim()
          .slice(0, 120);
        if (!name) name = 'comments.md';
        if (!/\.md$/i.test(name)) name += '.md';
        return name;
      }

      function download(filename) {
        var md = exportMarkdown();
        if (!md) { ed.notify(ed.t('commentEmpty'), 'info'); return false; }
        var name = safeFilename(filename || ('comments-' + cfg.docId + '.md'));
        try {
          var blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
          var url = URL.createObjectURL(blob);
          var link = document.createElement('a');
          link.href = url;
          link.download = name;
          link.style.display = 'none';
          document.body.appendChild(link);
          link.click();
          if (link.parentNode) link.parentNode.removeChild(link);
          setTimeout(function () {
            try { URL.revokeObjectURL(url); } catch (e) { /* the URL is already gone */ }
          }, 100);
          ed.notify(ed.t('commentExported', { name: name }), 'info');
          return name;
        } catch (e) {
          ed.notify(ed.t('commentExportFail'), 'error');
          return false;
        }
      }

      function copySummary() {
        var md = exportMarkdown();
        if (!md) { ed.notify(ed.t('commentEmpty'), 'info'); return false; }
        if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
          ed.notify(ed.t('commentCopyFail'), 'error');
          return false;
        }
        try {
          return navigator.clipboard.writeText(md).then(function () {
            ed.notify(ed.t('commentCopied'), 'info');
            return true;
          }, function () {
            ed.notify(ed.t('commentCopyFail'), 'error');
            return false;
          });
        } catch (e) {
          ed.notify(ed.t('commentCopyFail'), 'error');
          return false;
        }
      }

      // Wrap the current selection in a comment span, then store its note.
      // The dialog takes focus, so read the editor's own range (saved when the user selected),
      // not the live selection, which is inside the dialog by now.
      function add(text) {
        var range = ed._currentRange ? ed._currentRange() : null;
        if (!range || range.collapsed) {
          ed.notify(ed.t('commentNone'), 'error');
          return null;
        }
        var id = PREFIX + (++seq);
        ed._pushHistory();
        var span = document.createElement('span');
        span.id = id;
        span.className = 'aurora-comment';
        try {
          range.surroundContents(span);
        } catch (e) {
          // A selection that crosses element boundaries can't be wrapped directly; wrap its contents.
          span.appendChild(range.extractContents());
          range.insertNode(span);
        }
        store[id] = { text: String(text || '').trim(), author: cfg.author, at: Date.now(), resolved: false, replies: [] };
        ed.afterEdit();
        persist();
        ed.notify(ed.t('commentAdded'), 'info');
        return id;
      }

      function remove(id) {
        if (!store[id]) return false;
        delete store[id];
        var span = ID_RE.test(id) ? ed.editable.querySelector('#' + id) : null;
        if (span) {
          while (span.firstChild) span.parentNode.insertBefore(span.firstChild, span);
          span.parentNode.removeChild(span);
        }
        ed.afterEdit();
        persist();
        return true;
      }

      function resolve(id) {
        if (!store[id]) return false;
        store[id].resolved = !store[id].resolved;
        persist();
        return true;
      }

      function reply(id, text, replyAuthor) {
        if (!store[id]) return null;
        var body = String(text || '').trim();
        if (!body) return null;
        var item = {
          id: 'r-' + (++replySeq),
          text: body,
          author: cleanAuthor(replyAuthor, cfg.author),
          at: Date.now()
        };
        store[id].replies.push(item);
        persist();
        return item;
      }

      function removeReply(id, replyId) {
        if (!store[id] || !Array.isArray(store[id].replies)) return false;
        var i = store[id].replies.findIndex(function (r) { return r.id === replyId; });
        if (i < 0) return false;
        store[id].replies.splice(i, 1);
        persist();
        return true;
      }

      // The note is entered in a dialog, not window.prompt, so it matches the editor's
      // look, is keyboard accessible, and does not block the page.
      ed.registerModal('comment', function (dlg) {
        var field = commentField(dlg, ed.t('commentPrompt'));
        AuroraDocs.dialog.foot(dlg, ed.t('commentAdd'), function () {
          var text = field.value.trim();
          if (!text) { field.focus(); return; }
          dlg.close();
          add(text);
        });
        setTimeout(function () { field.focus(); }, 0);
      });

      ed.registerModal('commentReply', function (dlg, payload) {
        var id = payload && payload.commentId;
        if (!id || !store[id]) {
          dlg.close();
          ed.notify(ed.t('commentReplyNone'), 'error');
          return;
        }
        dlg.body.appendChild(AuroraDocs.make('div', { class: 'aurora-cm-title', text: store[id].text }));
        var field = commentField(dlg, ed.t('commentReplyPrompt'));
        AuroraDocs.dialog.foot(dlg, ed.t('commentReply'), function () {
          var text = field.value.trim();
          if (!text) { field.focus(); return; }
          dlg.close();
          if (!reply(id, text)) ed.notify(ed.t('commentReplyNone'), 'error');
          else ed.notify(ed.t('commentReplyAdded'), 'info');
        });
        setTimeout(function () { field.focus(); }, 0);
      });

      ed.addCommand({
        name: 'comment', group: 'insert', label: 'commentAdd', type: 'button',
        run: function () {
          var sel = window.getSelection();
          if (!sel || !sel.rangeCount || sel.isCollapsed || !ed.editable.contains(sel.anchorNode)) {
            ed.notify(ed.t('commentNone'), 'error');
            return;
          }
          ed._saveSelectionForUI && ed._saveSelectionForUI();
          ed.openModal('comment', { title: 'commentAdd' });
        }
      });

      ed.addCommand({
        name: 'commentList', group: 'view', type: 'popover', label: 'comments', panelRole: 'group',
        popover: function () {
          var wrap = AuroraDocs.make('div', { class: 'aurora-comments aurora-palette-title-wrap' });
          var items = sortedList();
          if (!items.length) {
            wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-cm-title', text: ed.t('commentEmpty') }));
          }
          items.forEach(function (c) {
            var row = AuroraDocs.make('div', { class: 'aurora-comment-row' + (c.resolved ? ' is-resolved' : '') });
            row.appendChild(AuroraDocs.make('div', { class: 'aurora-comment-text', text: c.text }));
            var when = formatWhen(c.at);
            row.appendChild(AuroraDocs.make('div', {
              class: 'aurora-cm-title',
              text: c.author + (when ? ' · ' + when : '') + (c.resolved ? ' · ✓' : '')
            }));
            (c.replies || []).forEach(function (r) {
              var replyRow = AuroraDocs.make('div', { class: 'aurora-comment-reply' });
              replyRow.appendChild(AuroraDocs.make('div', { class: 'aurora-comment-text', text: r.text }));
              var rw = formatWhen(r.at);
              replyRow.appendChild(AuroraDocs.make('div', { class: 'aurora-cm-title', text: '↳ ' + r.author + (rw ? ' · ' + rw : '') }));
              var rr = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('commentRemoveReply') });
              rr.addEventListener('mousedown', function (e) { e.preventDefault(); });
              rr.addEventListener('click', function () { ed._closePopover(); removeReply(c.id, r.id); });
              replyRow.appendChild(rr);
              row.appendChild(replyRow);
            });
            var replyBtn = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('commentReply') });
            var res = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('commentResolve') });
            var rm = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('commentRemove') });
            replyBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
            res.addEventListener('mousedown', function (e) { e.preventDefault(); });
            rm.addEventListener('mousedown', function (e) { e.preventDefault(); });
            replyBtn.addEventListener('click', function () {
              ed._closePopover();
              ed.openModal('commentReply', { title: 'commentReply', commentId: c.id });
            });
            res.addEventListener('click', function () { resolve(c.id); ed._closePopover(); });
            rm.addEventListener('click', function () { remove(c.id); ed._closePopover(); });
            row.appendChild(replyBtn); row.appendChild(res); row.appendChild(rm);
            wrap.appendChild(row);
          });
          var actions = AuroraDocs.make('div', { class: 'aurora-comments-actions' });
          actions.setAttribute('style', 'display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;padding-top:4px;border-top:1px solid var(--aurora-border);');
          var copy = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('commentCopy') });
          var exp = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('commentExport') });
          copy.setAttribute('style', 'width:auto;');
          exp.setAttribute('style', 'width:auto;');
          if (!items.length) { copy.disabled = true; exp.disabled = true; }
          copy.addEventListener('mousedown', function (e) { e.preventDefault(); });
          exp.addEventListener('mousedown', function (e) { e.preventDefault(); });
          copy.addEventListener('click', function () { copySummary(); });
          exp.addEventListener('click', function () { download(); });
          actions.appendChild(copy); actions.appendChild(exp);
          wrap.appendChild(actions);
          return wrap;
        }
      });

      return {
        add: add,
        reply: reply,
        removeReply: removeReply,
        list: list,
        remove: remove,
        resolve: resolve,
        count: function () { return Object.keys(store).length; },
        summary: summary,
        exportMarkdown: exportMarkdown,
        exportJSON: exportJSON,
        download: download
      };
    },
    destroy: function () { /* the toolbar buttons are removed with the editor */ }
  });
})(window.AuroraDocs);
