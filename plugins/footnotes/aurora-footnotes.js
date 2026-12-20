/* Plugin: footnotes. Insert a numbered footnote at the caret. The note text is stored on
 * the reference itself, so the notes stay with the text when it is saved, reloaded or
 * exported. Numbers follow document order, so adding or moving a note renumbers the rest.
 *
 * Saved markup (only standard, sanitised elements and attributes):
 *   in the text:   <sup class="footnote-ref"><a href="#fn-1" id="fnref-1" data-note="...">1</a></sup>
 *   at the end:    <section class="footnotes"><ol><li id="fn-1">...text <a href="#fnref-1">↩</a></li></ol></section>
 *
 * Options:
 *   heading: 'Notes'        the heading above the notes
 *   maxLength: 500          longest note accepted
 *
 * Public API (editor.getPlugin('footnotes')):
 *   notes()                 returns [{ n, text }] in document order
 *   insert(text)            adds a footnote with the given text at the caret
 *   edit(n)                 opens the dialog for note n (1-based)
 *   remove(n)               removes note n and renumbers the rest
 *   renumber()              rebuilds numbering and the notes section
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      footnoteInsert: 'Footnote', footnoteEditTitle: 'Edit footnote', footnoteAsk: 'Footnote text',
      footnoteAdd: 'Insert footnote', footnoteSave: 'Save footnote', footnoteDelete: 'Delete footnote',
      footnoteHeading: 'Notes', footnoteBack: 'Back to text', footnoteRef: 'Footnote {n}',
      footnoteEmpty: 'Type the note text first',
      footnoteCaret: 'Place the caret in the document first',
      footnoteMissing: 'This footnote is no longer in the document',
      footnoteCount: '{n} characters left · Ctrl/Cmd+Enter'
    },
    de: {
      footnoteInsert: 'Fußnote', footnoteEditTitle: 'Fußnote bearbeiten', footnoteAsk: 'Fußnotentext',
      footnoteAdd: 'Fußnote einfügen', footnoteSave: 'Fußnote speichern', footnoteDelete: 'Fußnote löschen',
      footnoteHeading: 'Anmerkungen', footnoteBack: 'Zurück zum Text', footnoteRef: 'Fußnote {n}',
      footnoteEmpty: 'Bitte zuerst den Fußnotentext eingeben',
      footnoteCaret: 'Setzen Sie die Schreibmarke zuerst in das Dokument',
      footnoteMissing: 'Diese Fußnote ist nicht mehr im Dokument',
      footnoteCount: '{n} Zeichen übrig · Strg/Befehl+Enter'
    }
  };

  AuroraDocs.registerPlugin({
    name: 'footnotes',
    displayName: 'Footnotes',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ heading: null, maxLength: 500 }, opts || {});
      var t = function (k, vars) { return ed.t(k, vars); };

      /** Every footnote reference in the editable, in document order. */
      function refs() {
        return Array.prototype.slice.call(ed.editable.querySelectorAll('sup.footnote-ref > a'));
      }

      function notes() {
        return refs().map(function (a, i) {
          return { n: i + 1, text: a.getAttribute('data-note') || '' };
        });
      }

      function clean(text) {
        return String(text || '').replace(/\s+/g, ' ').trim().slice(0, cfg.maxLength);
      }

      /** Rebuilds the numbering and the notes section from the references. */
      function renumber() {
        var list = refs();
        list.forEach(function (a, i) {
          var n = i + 1;
          a.textContent = String(n);
          a.id = 'fnref-' + n;
          a.setAttribute('href', '#fn-' + n);
          a.setAttribute('aria-label', t('footnoteRef', { n: n }));
        });
        // Remove every old list, including a stale one pasted or loaded from a saved document.
        Array.prototype.slice.call(ed.editable.querySelectorAll('section.footnotes')).forEach(function (old) {
          if (old.parentNode) old.parentNode.removeChild(old);
        });
        if (!list.length) return;
        var section = document.createElement('section');
        section.className = 'footnotes';
        // The generated list is output, not editable text: typing in it would be lost on the next rebuild.
        section.setAttribute('contenteditable', 'false');
        var h = document.createElement('h2');
        h.textContent = cfg.heading || t('footnoteHeading');
        var ol = document.createElement('ol');
        list.forEach(function (a, i) {
          var n = i + 1;
          var li = document.createElement('li');
          li.id = 'fn-' + n;
          li.textContent = (a.getAttribute('data-note') || '') + ' ';
          var back = document.createElement('a');
          back.href = '#fnref-' + n;
          back.textContent = '↩';
          back.setAttribute('aria-label', t('footnoteBack'));
          li.appendChild(back);
          ol.appendChild(li);
        });
        section.appendChild(h);
        section.appendChild(ol);
        ed.editable.appendChild(section);
      }

      /** Inserts a reference at the caret. The text is trimmed and length-limited. */
      function insert(text) {
        var note = clean(text);
        if (!note) { ed.notify(t('footnoteEmpty'), 'error'); return false; }
        if (ed._restoreRange) ed._restoreRange();
        var r = ed._currentRange ? ed._currentRange() : null;
        if (!r || !ed.editable.contains(r.startContainer) || !ed.editable.contains(r.endContainer)) {
          ed.notify(t('footnoteCaret'), 'error');
          return false;
        }
        if (ed._pushHistory) ed._pushHistory();
        var sup = document.createElement('sup');
        sup.className = 'footnote-ref';
        var a = document.createElement('a');
        a.setAttribute('data-note', note);
        sup.appendChild(a);
        if (!r.collapsed) r.deleteContents();
        r.insertNode(sup);
        // Put the caret after the reference, not inside it.
        var after = document.createRange();
        after.setStartAfter(sup);
        after.collapse(true);
        ed._setSelectionRange(after);
        renumber();
        ed.afterEdit();
        return true;
      }

      function removeRef(a) {
        var sup = a && a.parentNode;
        if (!sup || sup.nodeName !== 'SUP' || !/(^|\s)footnote-ref(\s|$)/.test(String(sup.className || ''))
          || !ed.editable.contains(sup)) return false;
        if (ed._pushHistory) ed._pushHistory();
        var parent = sup.parentNode;
        var next = sup.nextSibling;
        parent.removeChild(sup);
        var after = document.createRange();
        if (next) after.setStart(next, 0);
        else after.setStart(parent, parent.childNodes.length);
        after.collapse(true);
        ed._setSelectionRange(after);
        renumber();
        ed.afterEdit();
        return true;
      }

      /** The footnote anchor at a DOM node, or null when the node is not inside one. */
      function refFrom(node) {
        var el = node && node.nodeType === 3 ? node.parentNode : node;
        if (!el || el.nodeType !== 1 || !el.closest) return null;
        var sup = el.closest('sup.footnote-ref');
        var a = el.closest('a') || (sup && sup.querySelector('a'));
        if (!sup || !a || a.parentNode !== sup) return null;
        return ed.editable.contains(a) ? a : null;
      }

      function currentRef() {
        var sel = window.getSelection ? window.getSelection() : null;
        if (!sel || !sel.rangeCount) return null;
        var r = sel.getRangeAt(0);
        return ed.editable.contains(r.commonAncestorContainer) ? refFrom(r.startContainer) : null;
      }

      /** Cleaned text of the current selection inside the document, or an empty string. */
      function selectedText() {
        var sel = window.getSelection ? window.getSelection() : null;
        if (!sel || !sel.rangeCount || sel.isCollapsed) return '';
        var r = sel.getRangeAt(0);
        if (!ed.editable.contains(r.startContainer) || !ed.editable.contains(r.endContainer)) return '';
        return clean(r.toString());
      }

      function byIndex(n) {
        if (typeof n !== 'number' || n < 1 || Math.floor(n) !== n) return null;
        return refs()[n - 1] || null;
      }

      function openFootnote(target, initialText) {
        ed.openModal('footnote', {
          title: target ? 'footnoteEditTitle' : 'footnoteInsert',
          target: target || null,
          initialText: target ? '' : (initialText || '')
        });
      }

      // The note is entered in a dialog, not window.prompt, so it matches the editor's look
      // and does not block the page.
      ed.registerModal('footnote', function (dlg) {
        var kit = AuroraDocs.dialog;
        var target = dlg.opts && dlg.opts.target;
        var field = document.createElement('textarea');
        field.id = ed.ns + '-footnote-text';
        field.rows = 3;
        field.maxLength = cfg.maxLength;
        field.value = target ? (target.getAttribute('data-note') || '') : clean(dlg.opts && dlg.opts.initialText);
        var wrap = kit.field(t('footnoteAsk'), field);
        dlg.body.appendChild(wrap);
        var hint = document.createElement('p');
        hint.id = ed.ns + '-footnote-hint';
        hint.className = 'aurora-field-hint';
        wrap.appendChild(hint);
        var error = document.createElement('p');
        error.id = ed.ns + '-footnote-error';
        error.className = 'aurora-field-error';
        error.setAttribute('role', 'alert');
        error.hidden = true;
        wrap.appendChild(error);
        field.setAttribute('aria-describedby', hint.id);
        function updateCount() {
          hint.textContent = t('footnoteCount', { n: Math.max(0, cfg.maxLength - field.value.length) });
        }
        function showError(message) {
          error.textContent = message;
          error.hidden = false;
          field.setAttribute('aria-invalid', 'true');
          field.setAttribute('aria-errormessage', error.id);
          field.focus();
        }
        function clearError() {
          error.hidden = true;
          field.removeAttribute('aria-invalid');
          field.removeAttribute('aria-errormessage');
        }
        updateCount();
        function submit() {
          var text = clean(field.value);
          if (!text) { showError(t('footnoteEmpty')); return; }
          if (target) {
            if (!ed.editable.contains(target)) { showError(t('footnoteMissing')); return; }
            if (ed._pushHistory) ed._pushHistory();
            target.setAttribute('data-note', text);
            renumber();
            ed.afterEdit();
            dlg.close();
            return;
          }
          // Keep the dialog and its text when the caret is not in the document.
          var range = ed._currentRange ? ed._currentRange() : null;
          if (!range) {
            showError(t('footnoteCaret'));
            return;
          }
          dlg.close();
          insert(text);
        }
        field.addEventListener('input', function () {
          clearError();
          updateCount();
        });
        field.addEventListener('keydown', function (event) {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            submit();
          }
        });
        var primary = kit.foot(dlg, target ? t('footnoteSave') : t('footnoteAdd'), submit);
        if (target) {
          var del = kit.button('secondary', t('footnoteDelete'));
          del.addEventListener('click', function () {
            if (removeRef(target)) dlg.close();
            else showError(t('footnoteMissing'));
          });
          dlg.foot.insertBefore(del, primary);
        }
      });

      ed.addCommand({
        name: 'footnote', group: 'insert', type: 'button', label: 'footnoteInsert', icon: 'footnote',
        run: function () {
          ed._saveSelectionForUI && ed._saveSelectionForUI();
          var target = currentRef();
          openFootnote(target, target ? '' : selectedText());
        }
      });

      ed.addContextMenuHook(function (target) {
        var a = refFrom(target);
        if (!a) return [];
        return [
          { label: t('footnoteEditTitle'), run: function () { openFootnote(a); } },
          { label: t('footnoteDelete'), run: function () { removeRef(a); } }
        ];
      });

      // Keep numbering right after any edit, including edits made elsewhere in the text.
      var pending = false;
      ed.on('change', function () {
        if (pending) return;
        pending = true;
        setTimeout(function () { pending = false; renumber(); }, 0);
      });
      ed.on('ready', renumber);

      return {
        notes: notes,
        insert: insert,
        edit: function (n) {
          var a = byIndex(n);
          if (!a) return false;
          openFootnote(a);
          return true;
        },
        remove: function (n) {
          return removeRef(byIndex(n));
        },
        renumber: renumber
      };
    }
  });
})(window.AuroraDocs);
