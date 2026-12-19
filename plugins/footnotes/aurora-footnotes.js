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
 *   renumber()              rebuilds numbering and the notes section
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { footnoteInsert: 'Footnote', footnoteAsk: 'Footnote text', footnoteAdd: 'Insert footnote', footnoteHeading: 'Notes', footnoteBack: 'Back to text', footnoteEmpty: 'Type the note text first' },
    de: { footnoteInsert: 'Fußnote', footnoteAsk: 'Fußnotentext', footnoteAdd: 'Fußnote einfügen', footnoteHeading: 'Anmerkungen', footnoteBack: 'Zurück zum Text', footnoteEmpty: 'Bitte zuerst den Fußnotentext eingeben' }
  };

  AuroraDocs.registerPlugin({
    name: 'footnotes',
    displayName: 'Footnotes',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ heading: null, maxLength: 500 }, opts || {});
      var t = function (k) { return ed.t(k); };
      var heading = cfg.heading || t('footnoteHeading');

      /** Every footnote reference in the editable, in document order. */
      function refs() {
        return Array.prototype.slice.call(ed.editable.querySelectorAll('sup.footnote-ref > a'));
      }

      function notes() {
        return refs().map(function (a, i) {
          return { n: i + 1, text: a.getAttribute('data-note') || '' };
        });
      }

      /** Rebuilds the numbering and the notes section from the references. */
      function renumber() {
        var list = refs();
        list.forEach(function (a, i) {
          var n = i + 1;
          a.textContent = String(n);
          a.id = 'fnref-' + n;
          a.setAttribute('href', '#fn-' + n);
          a.setAttribute('aria-label', 'Footnote ' + n);
        });
        var old = ed.editable.querySelector('section.footnotes');
        if (old) old.parentNode.removeChild(old);
        if (!list.length) return;
        var section = document.createElement('section');
        section.className = 'footnotes';
        var h = document.createElement('h2');
        h.textContent = heading;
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
        var note = String(text || '').replace(/\s+/g, ' ').trim().slice(0, cfg.maxLength);
        if (!note) { ed.notify(t('footnoteEmpty'), 'error'); return false; }
        ed._restoreRange();
        var sup = document.createElement('sup');
        sup.className = 'footnote-ref';
        var a = document.createElement('a');
        a.setAttribute('data-note', note);
        a.textContent = '0';
        a.id = 'fnref-new-' + Date.now();
        sup.appendChild(a);
        var r = ed._currentRange();
        if (!r) return false;
        r.collapse(false);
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

      // The note is entered in a dialog, not window.prompt, so it matches the editor's look
      // and does not block the page.
      ed.registerModal('footnote', function (dlg) {
        var kit = AuroraDocs.dialog;
        var field = document.createElement('textarea');
        field.className = 'aurora-footnote-field';
        field.rows = 3;
        field.maxLength = cfg.maxLength;
        dlg.body.appendChild(kit.field(t('footnoteAsk'), field));
        var error = document.createElement('p');
        error.className = 'aurora-footnote-error';
        error.setAttribute('role', 'alert');
        error.hidden = true;
        dlg.body.appendChild(error);
        function submit() {
          var text = field.value.trim();
          if (!text) {
            error.textContent = t('footnoteEmpty');
            error.hidden = false;
            field.setAttribute('aria-invalid', 'true');
            field.focus();
            return;
          }
          dlg.close();
          insert(text);
        }
        field.addEventListener('input', function () {
          error.hidden = true;
          field.removeAttribute('aria-invalid');
        });
        field.addEventListener('keydown', function (event) {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            submit();
          }
        });
        kit.foot(dlg, t('footnoteAdd'), submit);
        setTimeout(function () { field.focus(); }, 0);
      });

      ed.addCommand({
        name: 'footnote', group: 'insert', type: 'button', label: 'footnoteInsert', icon: 'footnote',
        run: function () {
          ed._saveSelectionForUI && ed._saveSelectionForUI();
          ed.openModal('footnote', { title: 'footnoteInsert' });
        }
      });

      // Keep numbering right after any edit, including edits made elsewhere in the text.
      var pending = false;
      ed.on('change', function () {
        if (pending) return;
        pending = true;
        setTimeout(function () { pending = false; renumber(); }, 0);
      });

      return {
        notes: notes,
        insert: insert,
        renumber: renumber
      };
    }
  });
})(window.AuroraDocs);
