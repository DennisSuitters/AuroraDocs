/* Plugin: comments. Attach a note to the selected text. The anchor is a <span>
 * with an id of the form "aurora-c-<n>", so it survives the sanitizer and
 * getHTML()/setHTML(). The notes themselves are kept in the plugin's store, keyed
 * by that id, and can be saved with a storage adapter.
 *
 * Options:
 *   storage: null          {load(docId) -> {id: {text, author, at}}, save(docId, map)}
 *   docId: 'default'
 *   author: 'You'          name recorded on new comments
 *   onChange: fn(list)
 * Also exposes api.add(text), api.list(), api.remove(id), api.resolve(id), api.count().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { comments: 'Comments', commentAdd: 'Add comment', commentPrompt: 'Comment on the selected text',
          commentNone: 'Select text to comment on.', commentEmpty: 'No comments yet.',
          commentRemove: 'Remove', commentResolve: 'Resolve', commentAdded: 'Comment added.' },
    de: {
      comments: 'Kommentare',
      commentAdd: 'Kommentar hinzufügen',
      commentPrompt: 'Kommentar zum markierten Text',
      commentNone: 'Markieren Sie Text, den Sie kommentieren möchten.',
      commentEmpty: 'Noch keine Kommentare.',
      commentRemove: 'Entfernen',
      commentResolve: 'Erledigt',
      commentAdded: 'Kommentar hinzugefügt.'
    }
  };

  var PREFIX = 'aurora-c-';

  AuroraDocs.registerPlugin({
    name: 'comments',
    displayName: 'Comments',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ storage: null, docId: 'default', author: 'You', onChange: null }, opts || {});
      var store = cfg.storage && typeof cfg.storage.load === 'function' ? (cfg.storage.load(cfg.docId) || {}) : {};
      var seq = Object.keys(store).reduce(function (m, k) {
        var n = parseInt(k.slice(PREFIX.length), 10); return isNaN(n) ? m : Math.max(m, n);
      }, 0);

      function persist() {
        if (cfg.storage && typeof cfg.storage.save === 'function') cfg.storage.save(cfg.docId, Object.assign({}, store));
        if (typeof cfg.onChange === 'function') cfg.onChange.call(ed, list());
      }

      function list() {
        return Object.keys(store).map(function (id) { return Object.assign({ id: id }, store[id]); });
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
        store[id] = { text: String(text || '').trim(), author: cfg.author, at: Date.now(), resolved: false };
        ed.afterEdit();
        persist();
        ed.notify(ed.t('commentAdded'), 'info');
        return id;
      }

      function remove(id) {
        if (!store[id]) return false;
        delete store[id];
        var span = ed.editable.querySelector('#' + id);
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

      // The note is entered in a dialog, not window.prompt, so it matches the editor's
      // look, is keyboard accessible, and does not block the page.
      ed.registerModal('comment', function (dlg) {
        var field = document.createElement('textarea');
        field.className = 'aurora-comment-field';
        field.rows = 3;
        field.setAttribute('aria-label', ed.t('commentPrompt'));
        // Wrap the label and field in the shared field layout, so the textarea lines up with
        // its label and fills the dialog like the other dialog fields.
        var wrap = document.createElement('div');
        wrap.className = 'aurora-field';
        var label = document.createElement('label');
        label.textContent = ed.t('commentPrompt');
        label.htmlFor = 'aurora-comment-' + Math.random().toString(36).slice(2, 8);
        field.id = label.htmlFor;
        wrap.appendChild(label);
        wrap.appendChild(field);
        dlg.body.appendChild(wrap);
        var addBtn = document.createElement('button');
        addBtn.type = 'button'; addBtn.className = 'aurora-primary'; addBtn.textContent = ed.t('commentAdd');
        addBtn.addEventListener('click', function () {
          var text = field.value.trim();
          if (!text) { field.focus(); return; }
          dlg.close();
          add(text);
        });
        var cancel = document.createElement('button');
        cancel.type = 'button'; cancel.className = 'aurora-secondary'; cancel.textContent = ed.t('cancel');
        cancel.addEventListener('click', dlg.close);
        dlg.foot.appendChild(cancel); dlg.foot.appendChild(addBtn);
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
          var items = list();
          if (!items.length) {
            wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-cm-title', text: ed.t('commentEmpty') }));
            return wrap;
          }
          items.forEach(function (c) {
            var row = AuroraDocs.make('div', { class: 'aurora-comment-row' + (c.resolved ? ' is-resolved' : '') });
            row.appendChild(AuroraDocs.make('div', { class: 'aurora-comment-text', text: c.text }));
            row.appendChild(AuroraDocs.make('div', { class: 'aurora-cm-title', text: c.author + (c.resolved ? ' · ✓' : '') }));
            var res = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('commentResolve') });
            var rm = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('commentRemove') });
            res.addEventListener('mousedown', function (e) { e.preventDefault(); });
            rm.addEventListener('mousedown', function (e) { e.preventDefault(); });
            res.addEventListener('click', function () { resolve(c.id); ed._closePopover(); });
            rm.addEventListener('click', function () { remove(c.id); ed._closePopover(); });
            row.appendChild(res); row.appendChild(rm);
            wrap.appendChild(row);
          });
          return wrap;
        }
      });

      return {
        add: add,
        list: list,
        remove: remove,
        resolve: resolve,
        count: function () { return Object.keys(store).length; }
      };
    },
    destroy: function () { /* the toolbar buttons are removed with the editor */ }
  });
})(window.AuroraDocs);
