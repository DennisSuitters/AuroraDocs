/* Plugin: tracked changes. While it is on, typed text is marked as an insertion (<ins>) and
 * deleted text stays in the document as a deletion (<del>), so a reviewer can accept or reject
 * each change. It is off by default: with it off, the editor behaves exactly as before.
 *
 * Options: {enabled: false, author: '', onChange: fn(on)}
 * Methods: enabled(), setEnabled(on), toggle(), changes(), accept(el), reject(el),
 *          acceptAll(), rejectAll(), next(), prev(), clearEmptyMarks()
 * Command: 'trackChanges' (toolbar button; also reachable through the plugin API).
 *
 * Saved HTML keeps <ins> and <del> while tracking is on, because they are the record of changes.
 * Accept all removes the deletions and keeps the insertions as plain text.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      trackChanges: 'Track changes', trackOn: 'Track changes on', trackOff: 'Track changes off',
      trackAccept: 'Accept', trackReject: 'Reject', trackAcceptAll: 'Accept all', trackRejectAll: 'Reject all',
      trackNext: 'Next change', trackPrev: 'Previous change', trackNone: 'No changes to review.',
      trackInserted: 'Inserted', trackDeleted: 'Deleted'
    },
    de: {
      trackChanges: 'Änderungen verfolgen', trackOn: 'Änderungen verfolgen an', trackOff: 'Änderungen verfolgen aus',
      trackAccept: 'Annehmen', trackReject: 'Ablehnen', trackAcceptAll: 'Alle annehmen', trackRejectAll: 'Alle ablehnen',
      trackNext: 'Nächste Änderung', trackPrev: 'Vorherige Änderung', trackNone: 'Keine Änderungen zu prüfen.',
      trackInserted: 'Eingefügt', trackDeleted: 'Gelöscht'
    }
  };

  AuroraDocs.registerPlugin({
    name: 'track-changes',
    displayName: 'Track changes',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ enabled: false, author: '', onChange: null }, opts || {});
      var on = !!cfg.enabled;
      var editable = ed.editable;

      // ---- recording -------------------------------------------------------------------------
      // beforeinput fires before the browser changes the DOM. Typed text is wrapped after the
      // browser inserts it; deletions are wrapped instead of being removed.
      var insertMark = null; // { node, offset } where the typed run starts

      editable.addEventListener('beforeinput', function (e) {
        if (!on) return;
        var type = e.inputType || '';
        var sel = window.getSelection();
        if (!sel || !sel.rangeCount) return;
        var range = sel.getRangeAt(0);
        if (!editable.contains(range.startContainer)) return;

        if (type.indexOf('insert') === 0) {
          // Record where the typed text will start, then let the browser insert it.
          insertMark = { node: range.startContainer, offset: range.startOffset };
          // Typing inside a deletion would put new text inside it: step past the deletion first.
          var del = closestMark(range.startContainer, 'DEL');
          if (del) {
            // Typing inside a deletion: cancel the browser insert and add the typed text as one tracked
            // insertion just after the whole deletion run, with the caret after it. This covers a single
            // character, several characters, and paste, so the text lands in the same place each time.
            var text = e.data != null ? e.data : (e.dataTransfer ? e.dataTransfer.getData('text/plain') : '');
            if (text) {
              e.preventDefault();
              var after = endOfDeletionRun(del);
              var ins = document.createElement('ins');
              if (author()) ins.setAttribute('data-author', author());
              ins.appendChild(document.createTextNode(text));
              var pos = document.createRange(); pos.setStartAfter(after); pos.collapse(true);
              sel.removeAllRanges(); sel.addRange(pos);
              ed.insertNode(ins);
              placeCaretAfter(ins);
              ed.afterEdit();
              insertMark = null;
            } else {
              // Nothing to insert as text (for example a paste of non-text data): move the caret past the deletion.
              var past = document.createRange(); past.setStartAfter(endOfDeletionRun(del)); past.collapse(true);
              sel.removeAllRanges(); sel.addRange(past);
              insertMark = { node: past.startContainer, offset: past.startOffset };
            }
          }
          return;
        }

        if (type.indexOf('delete') === 0) {
          // Keep the text: wrap what the delete would remove in <del>, then move past it.
          e.preventDefault();
          markDeletion(range, type);
        }
      });

      // A paste does not go through beforeinput (the core paste handler inserts the text itself), so the
      // typing branch above never sees it. Handle a paste that lands inside a deletion here: insert the
      // pasted text as one tracked <ins> after the deletion run, the same as typing does.
      if (ed.addPasteHandler) {
        ed.addPasteHandler(function (ctx) {
          if (!on || !ctx.text) return false;
          var sel = window.getSelection();
          if (!sel || !sel.rangeCount) return false;
          var range = sel.getRangeAt(0);
          if (!editable.contains(range.startContainer)) return false;
          var del = closestMark(range.startContainer, 'DEL');
          if (!del) return false;
          var after = endOfDeletionRun(del);
          var ins = document.createElement('ins');
          if (author()) ins.setAttribute('data-author', author());
          // Keep line breaks as they are in plain text, as the core paste does.
          var lines = ctx.text.replace(/\r\n?/g, '\n').split('\n');
          lines.forEach(function (line, idx) {
            if (idx) ins.appendChild(document.createElement('br'));
            ins.appendChild(document.createTextNode(line));
          });
          var pos = document.createRange(); pos.setStartAfter(after); pos.collapse(true);
          sel.removeAllRanges(); sel.addRange(pos);
          ed.insertNode(ins);
          placeCaretAfter(ins);
          ed.afterEdit();
          return true;
        });
      }

      // After the browser has inserted the typed text, wrap exactly that text in <ins>.
      editable.addEventListener('input', function (e) {
        if (!on || !insertMark) return;
        var mark = insertMark; insertMark = null;
        var sel = window.getSelection();
        if (!sel || !sel.rangeCount) return;
        var end = sel.getRangeAt(0);
        // The typed run is the text between the recorded start and the caret now.
        var r = document.createRange();
        try {
          r.setStart(mark.node, mark.offset);
          r.setEnd(end.startContainer, end.startOffset);
        } catch (err) { return; }
        if (r.collapsed && e.data && end.startContainer.nodeType === 3 && end.startOffset >= e.data.length) {
          // Typing into an empty block replaces the placeholder <br> and can leave the caret in a
          // new text node, so the recorded mark no longer spans the typed text. Wrap the characters
          // that were just typed instead, ending at the caret.
          r.setStart(end.startContainer, end.startOffset - e.data.length);
          r.setEnd(end.startContainer, end.startOffset);
        }
        if (r.collapsed) return;
        if (closestMark(r.commonAncestorContainer, 'INS')) return;
        // Engines differ in how they insert typed text: Chromium and WebKit extend one text node,
        // Firefox starts a new one per keystroke. Without this, a word typed in Firefox becomes one
        // <ins> per character. Join the run into the insertion immediately before it.
        var firstNode = r.startContainer.nodeType === 3
          ? r.startContainer
          : r.startContainer.childNodes[r.startOffset];
        var before = firstNode ? firstNode.previousSibling : null;
        if (before && before.nodeName === 'INS' && (before.getAttribute('data-author') || '') === author() && !before.querySelector('ins')) {
          before.appendChild(r.extractContents());
          // extractContents can leave an empty text node between the marks; drop it.
          if (firstNode && firstNode.nodeType === 3 && firstNode.data === '' && firstNode.parentNode) firstNode.parentNode.removeChild(firstNode);
          placeCaretAfter(before);
          ed.afterEdit();
          return;
        }
        wrapRange(r, 'ins');
        placeCaretAfter(editable.querySelector('ins:last-of-type') || editable);
        ed.afterEdit();
      });

      // ---- marking helpers -------------------------------------------------------------------
      function author() { return cfg.author || ''; }

      // The last <del> of a run of adjacent deletions that starts at `del` (only whitespace-free siblings
      // are joined, so a deletion followed by a normal word stops the run there).
      function endOfDeletionRun(del) {
        var last = del;
        while (last.nextSibling && last.nextSibling.nodeName === 'DEL' && sameAuthor(last.nextSibling, del)) {
          last = last.nextSibling;
        }
        return last;
      }

      function sameAuthor(a, b) {
        return (a.getAttribute('data-author') || '') === (b.getAttribute('data-author') || '');
      }

      // Join a new deletion into the deletion just before or after it, so one deleted word is one mark.
      function joinDeletion(el) {
        // Splitting a text node leaves empty text nodes between marks; drop them so the marks are siblings.
        var parent = el.parentNode;
        if (parent) {
          Array.prototype.slice.call(parent.childNodes).forEach(function (n) {
            if (n.nodeType === 3 && n.data === '') parent.removeChild(n);
          });
        }
        var prev = el.previousSibling;
        if (prev && prev.nodeName === 'DEL' && sameAuthor(prev, el)) {
          while (el.firstChild) prev.appendChild(el.firstChild);
          el.parentNode.removeChild(el);
          el = prev;
        }
        var next = el.nextSibling;
        if (next && next.nodeName === 'DEL' && sameAuthor(next, el)) {
          while (next.firstChild) el.appendChild(next.firstChild);
          next.parentNode.removeChild(next);
        }
        // Merging moves the characters over as separate text nodes; one node keeps the text simple to edit.
        el.normalize();
        return el;
      }

      function closestMark(node, tag) {
        var n = node && node.nodeType === 3 ? node.parentNode : node;
        while (n && n !== editable) { if (n.nodeName === tag) return n; n = n.parentNode; }
        return null;
      }

      function placeCaretAfter(el) {
        var r = document.createRange();
        r.setStartAfter(el); r.collapse(true);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
      }

      // Mark the characters a delete would remove as <del>, and move the caret past them, so
      // the text stays visible and can be accepted or rejected later.
      function markDeletion(range, type) {
        var forward = type === 'deleteContentForward' || type === 'deleteWordForward';
        var r = range.cloneRange();
        if (!r.collapsed) {
          // A selection: mark the whole selection.
          wrapRange(r, 'del');
          return;
        }
        var node = range.startContainer;
        if (node.nodeType !== 3) return;
        var len = 1;
        var start = forward ? range.startOffset : Math.max(0, range.startOffset - len);
        var end = forward ? Math.min(node.length, range.startOffset + len) : range.startOffset;
        if (end <= start) return;
        var target = document.createRange();
        target.setStart(node, start); target.setEnd(node, end);
        // Joining merges this character into the deletion beside it (one word, one mark).
        var mark = joinDeletion(wrapRange(target, 'del'));
        // Put the caret inside a text node next to the mark, so the next keystroke is handled on text.
        // Setting it on the parent element instead left the following Backspace with nothing to act on.
        var caret = document.createRange();
        if (forward) {
          var nextText = mark.nextSibling;
          if (nextText && nextText.nodeType === 3) caret.setStart(nextText, 0);
          else caret.setStartAfter(mark);
        } else {
          var prevText = mark.previousSibling;
          if (prevText && prevText.nodeType === 3) caret.setStart(prevText, prevText.length);
          else caret.setStartBefore(mark);
        }
        caret.collapse(true);
        var s = window.getSelection(); if (s) { s.removeAllRanges(); s.addRange(caret); }
        ed.afterEdit();
      }

      function wrapRange(range, tag) {
        var el = document.createElement(tag);
        if (author()) el.setAttribute('data-author', author());
        try {
          range.surroundContents(el);
        } catch (err) {
          // The range splits elements: wrap the text nodes one by one.
          var walker = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT);
          var nodes = []; var n;
          while ((n = walker.nextNode())) if (range.intersectsNode(n)) nodes.push(n);
          nodes.forEach(function (t) {
            var sub = document.createRange();
            sub.selectNodeContents(t);
            if (t === range.startContainer) sub.setStart(t, range.startOffset);
            if (t === range.endContainer) sub.setEnd(t, range.endOffset);
            var w = document.createElement(tag);
            if (author()) w.setAttribute('data-author', author());
            sub.surroundContents(w);
          });
        }
        return el;
      }

      // ---- review ----------------------------------------------------------------------------
      function changes() {
        return Array.prototype.slice.call(editable.querySelectorAll('ins, del'));
      }

      function accept(el) {
        if (!el) return;
        if (el.nodeName === 'DEL') el.parentNode.removeChild(el);
        else unwrap(el);
        ed.afterEdit();
      }

      function reject(el) {
        if (!el) return;
        if (el.nodeName === 'INS') el.parentNode.removeChild(el);
        else unwrap(el);
        ed.afterEdit();
      }

      function unwrap(el) {
        var parent = el.parentNode;
        while (el.firstChild) parent.insertBefore(el.firstChild, el);
        parent.removeChild(el);
        parent.normalize();
      }

      function acceptAll() {
        changes().forEach(function (el) { if (el.parentNode) accept(el); });
      }

      function rejectAll() {
        changes().forEach(function (el) { if (el.parentNode) reject(el); });
      }

      function clearEmptyMarks() {
        editable.querySelectorAll('ins, del').forEach(function (el) {
          if (!el.textContent) el.parentNode.removeChild(el);
        });
      }

      function step(direction) {
        var list = changes();
        if (!list.length) return null;
        var sel = window.getSelection();
        var anchor = sel && sel.rangeCount ? sel.getRangeAt(0).startContainer : null;
        var idx = -1;
        for (var i = 0; i < list.length; i++) {
          if (anchor && list[i].contains(anchor)) { idx = i; break; }
        }
        var next = direction > 0 ? (idx + 1) % list.length : (idx <= 0 ? list.length - 1 : idx - 1);
        if (idx === -1 && direction > 0) next = 0;
        var target = list[next];
        target.scrollIntoView({ block: 'nearest' });
        var r = document.createRange(); r.selectNodeContents(target);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
        return target;
      }

      // ---- on / off --------------------------------------------------------------------------
      function setEnabled(value) {
        on = !!value;
        editable.classList.toggle('aurora-tracking-on', on);
        // Refresh the toolbar so the button shows the current state (aria-pressed) at once.
        if (ed._updateButtonStates) ed._updateButtonStates();
        if (typeof cfg.onChange === 'function') cfg.onChange.call(ed, on);
        ed.emit('trackchanges', { enabled: on });
        return on;
      }

      ed.addCommand({
        name: 'trackChanges', group: 'review', icon: 'track', text: 'trackChanges',
        active: function () { return on; },
        run: function () { setEnabled(!on); }
      });

      return {
        enabled: function () { return on; },
        setEnabled: setEnabled,
        toggle: function () { return setEnabled(!on); },
        changes: changes,
        accept: accept,
        reject: reject,
        acceptAll: acceptAll,
        rejectAll: rejectAll,
        next: function () { return step(1); },
        prev: function () { return step(-1); },
        clearEmptyMarks: clearEmptyMarks
      };
    }
  });
})(window.AuroraDocs);
