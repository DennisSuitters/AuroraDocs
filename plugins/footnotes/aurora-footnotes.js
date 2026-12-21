/* Plugin: footnotes. Insert a numbered footnote at the caret. The note text is stored on
 * the reference itself, so the notes stay with the text when it is saved, reloaded or
 * exported. Numbers follow document order, so adding or moving a note renumbers the rest.
 *
 * Saved markup (only standard, sanitised elements and attributes). The ids carry the editor
 * namespace, so two editors on one page never share a target:
 *   in the text:   <sup class="footnote-ref"><a href="#{ns}-fn-1" id="{ns}-fnref-1" data-note="...">1</a></sup>
 *   at the end:    <section class="footnotes"><ol><li id="{ns}-fn-1">...text <a href="#{ns}-fnref-1">↩</a></li></ol></section>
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
      footnoteInsert: 'Footnote', footnoteEditTitle: 'Edit footnote', footnoteEditTitleNum: 'Edit footnote {n}',
      footnoteAsk: 'Footnote text',
      footnoteAdd: 'Insert footnote', footnoteSave: 'Save footnote', footnoteDelete: 'Delete footnote',
      footnoteHeading: 'Notes', footnoteBack: 'Back to text', footnoteRef: 'Footnote {n}',
      footnoteEmpty: 'Type the note text first',
      footnoteCaret: 'Place the caret in the document first',
      footnoteMissing: 'This footnote is no longer in the document',
      footnoteTooLong: 'The note is too long (maximum {max} characters)',
      footnoteOver: '{n} characters over the limit · Ctrl/Cmd+Enter',
      footnoteDeleted: 'Footnote deleted · Ctrl/Cmd+Z to undo',
      footnoteCount: '{n} characters left · Ctrl/Cmd+Enter'
    },
    de: {
      footnoteInsert: 'Fußnote', footnoteEditTitle: 'Fußnote bearbeiten', footnoteEditTitleNum: 'Fußnote {n} bearbeiten',
      footnoteAsk: 'Fußnotentext',
      footnoteAdd: 'Fußnote einfügen', footnoteSave: 'Fußnote speichern', footnoteDelete: 'Fußnote löschen',
      footnoteHeading: 'Anmerkungen', footnoteBack: 'Zurück zum Text', footnoteRef: 'Fußnote {n}',
      footnoteEmpty: 'Bitte zuerst den Fußnotentext eingeben',
      footnoteCaret: 'Setzen Sie die Schreibmarke zuerst in das Dokument',
      footnoteMissing: 'Diese Fußnote ist nicht mehr im Dokument',
      footnoteTooLong: 'Der Fußnotentext ist zu lang (höchstens {max} Zeichen)',
      footnoteOver: '{n} Zeichen über dem Limit · Strg/Befehl+Enter',
      footnoteDeleted: 'Fußnote gelöscht · Strg/Befehl+Z zum Rückgängigmachen',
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
      // The last section built, so a keystroke in the text does not rebuild the notes list.
      var lastRefs = [];
      var lastTexts = [];
      var lastHeading = null;
      var prefix = ed.ns;
      // Unsaved edits are keyed by a stable per-reference id. The id follows an anchor while it
      // stays in the DOM and returns across history snapshots by position or saved text.
      var drafts = {};
      var lastNotes = [];
      var idSeq = 0;
      var segmenter = null;
      try {
        if (window.Intl && window.Intl.Segmenter) segmenter = new window.Intl.Segmenter(undefined, { granularity: 'grapheme' });
      } catch (err) { segmenter = null; }

      /** False while the editor is read-only or locked, where notes must not change. */
      function canEdit() { return !ed._readOnly && !ed._locked; }

      /** Every footnote reference in the editable, in document order. */
      function refs() {
        return Array.prototype.slice.call(ed.editable.querySelectorAll('sup.footnote-ref > a'));
      }

      function notes() {
        return refs().map(function (a, i) {
          return { n: i + 1, text: a.getAttribute('data-note') || '' };
        });
      }

      /** Tidies the note text but keeps its line breaks and does not shorten it. */
      function clean(text) {
        return String(text == null ? '' : text)
          .replace(/\r\n?/g, '\n')
          .replace(/[ \t]+/g, ' ')
          .replace(/ *\n */g, '\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
      }

      /** Counts user-perceived characters (graphemes), so a toned or joined emoji counts as one. */
      function charCount(text) {
        if (segmenter && typeof Symbol !== 'undefined' && Symbol.iterator) {
          var n = 0;
          var it = segmenter.segment(text)[Symbol.iterator]();
          while (!it.next().done) n++;
          return n;
        }
        return text.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '_').length;
      }

      /** Gives every reference a stable id and carries ids across history rebuilds. */
      function syncIds(list) {
        var old = lastNotes || [];
        var used = {};
        list.forEach(function (a) {
          var carried = a._fnDraftId || a.getAttribute('data-aurora-fn-id');
          if (carried && !used[carried]) { a._fnDraftId = carried; used[carried] = true; }
        });
        if (old.length === list.length) {
          list.forEach(function (a, i) {
            if (!a._fnDraftId && old[i] && !used[old[i].id]) {
              a._fnDraftId = old[i].id;
              used[old[i].id] = true;
            }
          });
        }
        list.forEach(function (a) {
          if (!a._fnDraftId) {
            var text = a.getAttribute('data-note') || '';
            for (var i = 0; i < old.length; i++) {
              if (!used[old[i].id] && old[i].text === text) {
                a._fnDraftId = old[i].id;
                used[old[i].id] = true;
                break;
              }
            }
          }
          if (!a._fnDraftId) a._fnDraftId = 'fn' + (++idSeq);
          // Runtime-only marker: the sanitiser strips it from saved HTML, while history snapshots
          // keep it, so undo restores each draft to its exact note even among duplicate texts.
          a.setAttribute('data-aurora-fn-id', a._fnDraftId);
        });
        lastNotes = list.map(function (a) {
          return { text: a.getAttribute('data-note') || '', id: a._fnDraftId };
        });
      }
      function noteKey(a) {
        var list = refs();
        if (list.indexOf(a) < 0) return null;
        syncIds(list);
        return a._fnDraftId;
      }
      function draftFor(key) {
        return key !== null && Object.prototype.hasOwnProperty.call(drafts, key) ? drafts[key] : undefined;
      }
      function saveDraft(key, value, saved) {
        if (key === null) return;
        if (value === saved) delete drafts[key];
        else drafts[key] = value;
      }
      function dropDraft(key) { if (key !== null) delete drafts[key]; }

      function inNotes(node) {
        var el = node && node.nodeType === 3 ? node.parentNode : node;
        return !!(el && el.closest && el.closest('section.footnotes'));
      }

      /** Rebuilds the numbering and the notes section from the references. */
      function renumber() {
        var list = refs();
        syncIds(list);
        var heading = cfg.heading || t('footnoteHeading');
        var texts = list.map(function (a) { return a.getAttribute('data-note') || ''; });
        var sections = Array.prototype.slice.call(ed.editable.querySelectorAll('section.footnotes'));
        // Keep the list where it is and skip the rebuild when nothing that it shows has changed.
        var same = list.length === lastRefs.length && heading === lastHeading;
        for (var c = 0; same && c < list.length; c++) {
          if (list[c] !== lastRefs[c] || texts[c] !== lastTexts[c]) same = false;
        }
        if (same) {
          if (!list.length) { if (!sections.length) return; }
          else if (sections.length === 1 && sections[0].parentNode === ed.editable) return;
        }
        list.forEach(function (a, i) {
          var n = i + 1;
          a.textContent = String(n);
          a.id = prefix + '-fnref-' + n;
          a.tabIndex = -1;
          a.setAttribute('href', '#' + prefix + '-fn-' + n);
          a.setAttribute('aria-label', t('footnoteRef', { n: n }));
        });
        lastRefs = list.slice();
        lastTexts = texts.slice();
        lastHeading = heading;
        // Remember where the first old list sits, so a rebuilt list stays in place.
        var firstOld = sections.length ? sections[0] : null;
        var keepPos = firstOld && firstOld.parentNode === ed.editable;
        var next = keepPos ? firstOld.nextSibling : null;
        sections.forEach(function (old) {
          if (old.parentNode) old.parentNode.removeChild(old);
        });
        if (!list.length) return;
        var section = document.createElement('section');
        section.className = 'footnotes';
        // The generated list is output, not editable text: typing in it would be lost on the next rebuild.
        section.setAttribute('contenteditable', 'false');
        var h = document.createElement('h2');
        h.textContent = heading;
        var ol = document.createElement('ol');
        list.forEach(function (a, i) {
          var n = i + 1;
          var li = document.createElement('li');
          li.id = prefix + '-fn-' + n;
          li.tabIndex = 0;
          li.title = t('footnoteEditTitleNum', { n: n });
          li.textContent = (a.getAttribute('data-note') || '') + ' ';
          var back = document.createElement('a');
          back.href = '#' + prefix + '-fnref-' + n;
          back.textContent = '↩';
          back.setAttribute('aria-label', t('footnoteBack'));
          li.appendChild(back);
          ol.appendChild(li);
        });
        section.appendChild(h);
        section.appendChild(ol);
        if (keepPos) ed.editable.insertBefore(section, next && next.parentNode === ed.editable ? next : null);
        else ed.editable.appendChild(section);
      }

      /** The caret range when it is in the editable text, not in the generated notes list. */
      function caretRange() {
        if (ed._restoreRange) ed._restoreRange();
        var r = ed._currentRange ? ed._currentRange() : null;
        if (!r || !ed.editable.contains(r.startContainer) || !ed.editable.contains(r.endContainer)
          || inNotes(r.startContainer) || inNotes(r.endContainer)) return null;
        return r;
      }

      /** Inserts a reference at the caret. The text is trimmed and length-limited. */
      function insert(text) {
        if (!canEdit()) return false;
        var note = clean(text);
        if (!note) { ed.notify(t('footnoteEmpty'), 'error'); return false; }
        if (charCount(note) > cfg.maxLength) {
          ed.notify(t('footnoteTooLong', { max: cfg.maxLength }), 'error');
          return false;
        }
        var r = caretRange();
        if (!r) {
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
        if (!canEdit()) return false;
        var sup = a && a.parentNode;
        if (!sup || sup.nodeName !== 'SUP' || !/(^|\s)footnote-ref(\s|$)/.test(String(sup.className || ''))
          || !ed.editable.contains(sup)) return false;
        if (ed._pushHistory) ed._pushHistory();
        dropDraft(noteKey(a));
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
        if (!ed.editable.contains(r.startContainer) || !ed.editable.contains(r.endContainer)
          || inNotes(r.startContainer) || inNotes(r.endContainer)) return '';
        return clean(r.toString());
      }

      function byIndex(n) {
        if (typeof n !== 'number' || n < 1 || Math.floor(n) !== n) return null;
        return refs()[n - 1] || null;
      }

      /** The reference that belongs to a generated note item. */
      function refForLi(li) {
        if (!li || !li.parentNode) return null;
        var items = Array.prototype.slice.call(li.parentNode.children);
        var idx = items.indexOf(li);
        return idx < 0 ? null : (refs()[idx] || null);
      }

      /** Puts the caret after a reference, focuses the reference and scrolls it into view. */
      function jumpToRef(a) {
        if (!a) return;
        var sup = a.parentNode;
        var after = document.createRange();
        after.setStartAfter(sup);
        after.collapse(true);
        if (ed._setSelectionRange) ed._setSelectionRange(after);
        if (a.focus) {
          try { a.focus({ preventScroll: true }); } catch (err) { a.focus(); }
        } else if (ed.editable.focus) {
          ed.editable.focus();
        }
        if (a.scrollIntoView) a.scrollIntoView({ block: 'nearest' });
        else if (sup && sup.scrollIntoView) sup.scrollIntoView({ block: 'nearest' });
      }

      function openFootnote(target, initialText) {
        if (!canEdit()) return false;
        var n = 0;
        if (target) {
          var idx = refs().indexOf(target);
          if (idx >= 0) n = idx + 1;
        }
        ed.openModal('footnote', {
          title: target ? 'footnoteEditTitleNum' : 'footnoteInsert',
          titleVars: target ? { n: n } : null,
          target: target || null,
          initialText: target ? '' : (initialText || '')
        });
        return true;
      }

      // Clicking a reference with Ctrl/Cmd goes to its note; clicking a note opens it for
      // editing; clicking the back arrow returns to the reference in the text.
      if (ed.editable && ed.editable.addEventListener) {
        ed.editable.addEventListener('click', function (event) {
          var target = event.target;
          if (!target || !target.closest) return;
          var back = target.closest('section.footnotes li a[href]');
          if (back) {
            event.preventDefault();
            var id = String(back.getAttribute('href') || '').slice(1);
            var match = null;
            refs().forEach(function (a) { if (!match && a.id === id) match = a; });
            if (match) jumpToRef(match);
            return;
          }
          var a = refFrom(target);
          if (a) {
            if (event.ctrlKey || event.metaKey) {
              event.preventDefault();
              var list = refs();
              var idx = list.indexOf(a);
              var sec = ed.editable.querySelector('section.footnotes');
              var ol = sec && sec.querySelector('ol');
              var item = idx >= 0 && ol ? ol.children[idx] : null;
              if (item) {
                if (item.focus) {
                  try { item.focus({ preventScroll: true }); } catch (err) { item.focus(); }
                }
                if (item.scrollIntoView) item.scrollIntoView({ block: 'nearest' });
              }
            }
            return;
          }
          if (!canEdit()) return;
          var li = target.closest('section.footnotes li');
          if (!li) return;
          var sel = window.getSelection ? window.getSelection() : null;
          if (sel && !sel.isCollapsed && String(sel).trim()) return;
          event.preventDefault();
          var ref = refForLi(li);
          if (ref) openFootnote(ref);
        });
        ed.editable.addEventListener('keydown', function openNoteFromKeyboard(event) {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          if (!canEdit()) return;
          var target = event.target;
          if (!target || !target.closest || target.closest('a')) return;
          var li = target.closest('section.footnotes li');
          if (!li) return;
          var ref = refForLi(li);
          if (!ref) return;
          event.preventDefault();
          openFootnote(ref);
        });
      }

      // The note is entered in a dialog, not window.prompt, so it matches the editor's look
      // and does not block the page.
      ed.registerModal('footnote', function (dlg) {
        var kit = AuroraDocs.dialog;
        var target = dlg.opts && dlg.opts.target;
        var targetKey = target ? noteKey(target) : null;
        var savedText = target ? (target.getAttribute('data-note') || '') : '';
        var titleEl = dlg.dialog.querySelector('.aurora-dialog-head h3');
        var field = document.createElement('textarea');
        field.id = ed.ns + '-footnote-text';
        field.rows = 3;
        var draft = draftFor(targetKey);
        field.value = target ? (draft !== undefined ? draft : savedText) : clean(dlg.opts && dlg.opts.initialText);
        var wrap = kit.field(t('footnoteAsk'), field);
        dlg.body.appendChild(wrap);
        var draftRow = document.createElement('div');
        draftRow.id = ed.ns + '-footnote-draft';
        draftRow.className = 'aurora-footnote-draft';
        draftRow.hidden = true;
        var draftMsg = document.createElement('span');
        draftMsg.textContent = t('draftRestored');
        var discardBtn = kit.button('secondary', t('draftDiscard'));
        discardBtn.className += ' aurora-footnote-discard';
        discardBtn.addEventListener('click', function () {
          if (!target) return;
          dropDraft(targetKey);
          field.value = savedText;
          clearError();
          updateCount();
          syncDraft();
          live.textContent = t('draftDiscarded');
          field.focus();
        });
        draftRow.appendChild(draftMsg);
        draftRow.appendChild(discardBtn);
        dlg.body.appendChild(draftRow);
        var live = document.createElement('p');
        live.className = 'aurora-sr-only';
        live.setAttribute('role', 'status');
        live.setAttribute('aria-live', 'polite');
        dlg.body.appendChild(live);
        var hint = document.createElement('p');
        hint.id = ed.ns + '-footnote-hint';
        hint.className = 'aurora-field-hint';
        wrap.appendChild(hint);
        var error = document.createElement('p');
        error.id = ed.ns + '-footnote-error';
        error.className = 'aurora-field-error';
        error.hidden = true;
        error.setAttribute('role', 'alert');
        wrap.appendChild(error);
        function syncDescribed() {
          var ids = [hint.id];
          if (!draftRow.hidden) ids.push(draftRow.id);
          if (!error.hidden) ids.push(error.id);
          field.setAttribute('aria-describedby', ids.join(' '));
        }
        function syncDraft() {
          draftRow.hidden = !(target && draftFor(targetKey) !== undefined);
          syncDescribed();
        }
        function updateCount() {
          var len = charCount(clean(field.value));
          var left = cfg.maxLength - len;
          hint.textContent = left < 0
            ? t('footnoteOver', { n: -left })
            : t('footnoteCount', { n: left });
        }
        function showError(message) {
          error.textContent = message;
          error.hidden = false;
          field.setAttribute('aria-invalid', 'true');
          field.setAttribute('aria-errormessage', error.id);
          syncDescribed();
          field.focus();
        }
        function clearError() {
          error.hidden = true;
          field.removeAttribute('aria-invalid');
          field.removeAttribute('aria-errormessage');
          syncDescribed();
        }
        updateCount();
        syncDraft();
        if (target && draft !== undefined) live.textContent = t('draftRestored');
        function submit() {
          var text = clean(field.value);
          if (!text) { showError(t('footnoteEmpty')); return; }
          if (charCount(text) > cfg.maxLength) {
            showError(t('footnoteTooLong', { max: cfg.maxLength }));
            return;
          }
          if (target) {
            if (!ed.editable.contains(target)) { showError(t('footnoteMissing')); return; }
            if (!canEdit()) { showError(t('footnoteMissing')); return; }
            if (text === savedText) { dropDraft(targetKey); dlg.close(); return; }
            if (ed._pushHistory) ed._pushHistory();
            target.setAttribute('data-note', text);
            dropDraft(targetKey);
            renumber();
            ed.afterEdit();
            dlg.close();
            return;
          }
          // Keep the dialog and its text when the caret is not in the text.
          if (!caretRange()) {
            showError(t('footnoteCaret'));
            return;
          }
          dlg.close();
          insert(text);
        }
        field.addEventListener('input', function () {
          clearError();
          updateCount();
          if (target) { saveDraft(targetKey, field.value, savedText); syncDraft(); }
        });
        field.addEventListener('keydown', function (event) {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            submit();
          }
        });
        var primary = kit.foot(dlg, target ? t('footnoteSave') : t('footnoteAdd'), submit);
        if (target) {
          var prev = kit.button('secondary', t('prev'));
          var next = kit.button('secondary', t('next'));
          var del = kit.button('secondary', t('footnoteDelete'));
          function syncNav() {
            var list = refs();
            var idx = list.indexOf(target);
            prev.disabled = idx <= 0;
            next.disabled = idx < 0 || idx >= list.length - 1;
          }
          function navTo(step) {
            var list = refs();
            var idx = list.indexOf(target);
            var to = idx >= 0 ? list[idx + step] : null;
            if (!to) return;
            saveDraft(targetKey, field.value, savedText);
            target = to;
            targetKey = noteKey(target);
            savedText = target.getAttribute('data-note') || '';
            var title = t('footnoteEditTitleNum', { n: idx + step + 1 });
            if (titleEl) titleEl.textContent = title;
            var nextDraft = draftFor(targetKey);
            field.value = nextDraft !== undefined ? nextDraft : savedText;
            clearError();
            updateCount();
            syncDraft();
            syncNav();
            live.textContent = title;
            field.focus();
          }
          prev.addEventListener('click', function () { navTo(-1); });
          next.addEventListener('click', function () { navTo(1); });
          del.addEventListener('click', function () {
            if (removeRef(target)) {
              dlg.close();
              ed.notify(t('footnoteDeleted'), 'info');
            } else showError(t('footnoteMissing'));
          });
          syncNav();
          dlg.foot.insertBefore(prev, primary);
          dlg.foot.insertBefore(next, primary);
          dlg.foot.insertBefore(del, primary);
        }
      });

      ed.addCommand({
        name: 'footnote', group: 'insert', type: 'button', label: 'footnoteInsert', icon: 'footnote',
        run: function () {
          if (!canEdit()) return;
          ed._saveSelectionForUI && ed._saveSelectionForUI();
          var target = currentRef();
          openFootnote(target, target ? '' : selectedText());
        }
      });

      ed.addContextMenuHook(function (target) {
        if (!canEdit()) return [];
        var a = refFrom(target);
        if (a) return [
          { label: t('footnoteEditTitle'), run: function () { openFootnote(a); } },
          { label: t('footnoteDelete'), run: function () {
            if (removeRef(a)) ed.notify(t('footnoteDeleted'), 'info');
          } }
        ];
        if (target && target.closest) {
          var li = target.closest('section.footnotes li');
          if (li) {
            var ref = refForLi(li);
            if (ref) return [{ label: t('footnoteEditTitle'), run: function () { openFootnote(ref); } }];
          }
        }
        return [];
      });

      // Keep numbering right after any edit, including edits made elsewhere in the text.
      var pending = false;
      ed.on('contentload', function () { drafts = {}; lastNotes = []; });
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
          return openFootnote(a);
        },
        remove: function (n) {
          return removeRef(byIndex(n));
        },
        renumber: renumber
      };
    }
  });
})(window.AuroraDocs);
