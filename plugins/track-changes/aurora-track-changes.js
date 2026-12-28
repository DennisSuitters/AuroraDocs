/* Plugin: tracked changes. While it is on, typed text is marked as an insertion (<ins>) and
 * deleted text stays in the document as a deletion (<del>), so a reviewer can accept or reject
 * each change. It is off by default: with it off, the editor behaves exactly as before.
 *
 * Options: {enabled: false, author: '', onChange: fn(on)}
 * Methods: enabled(), setEnabled(on), toggle(), changes(options?), accept(el), reject(el),
 *          acceptAll(options?), rejectAll(options?), next(options?), prev(options?), authors(),
 *          clearEmptyMarks()
 * changes({ author }) (or changes('Ada')) filters by author; authors() returns
 * [{ author, count }] in first-seen order. Each mark keeps its author and ISO timestamp in the
 * allowed title attribute (and data-author in the live editor), so metadata survives saving;
 * data-author alone is stripped by the shared sanitiser.
 * Command: 'trackChanges' (toolbar button; also reachable through the plugin API).
 *
 * Saved HTML keeps <ins> and <del> while tracking is on, because they are the record of changes.
 * Accept all removes the deletions and keeps the insertions as plain text.
 *
 * Formatting changes are recorded too: an inline toggle (bold, italic, underline, strike, sub, sup,
 * code), an alignment change and a block type change mark the changed element with class
 * `ad-fmt-mark` and a JSON title `{t:"fmt", author, at, changes:[...]}`. Accept keeps the new format
 * and clears the mark; reject restores the format the element had before the change.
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
              markMeta(ins);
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
          markMeta(ins);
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
        if (before && before.nodeName === 'INS' && metaOf(before).author === author() && !before.querySelector('ins')) {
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

      // ---- formatting tracking ---------------------------------------------------------------
      // The changed element carries the record (class ad-fmt-mark plus a JSON title with author,
      // time and previous state). The hooks wrap the editor methods so toolbar clicks and shortcuts
      // use the same path; while tracking is off they pass every call straight through.
      var FMT_TAGS = { bold: 'strong', italic: 'em', underline: 'u', strike: 's', sub: 'sub', sup: 'sup', code: 'code' };
      var FMT_CLASS = 'ad-fmt-mark';
      var CHANGE_SELECTOR = 'ins, del, .' + FMT_CLASS;
      var BLOCK_TAGS = /^(P|H[1-6]|BLOCKQUOTE|PRE|DIV|LI|TD|TH|FIGCAPTION|DT|DD)$/;
      var origToggleInline = ed.toggleInline;
      var origSetAlign = ed.setAlign;
      var origSetBlockType = ed.setBlockType;
      var methodsRestored = false;

      function restoreMethods() {
        if (methodsRestored) return;
        methodsRestored = true;
        if (origToggleInline) ed.toggleInline = origToggleInline;
        if (origSetAlign) ed.setAlign = origSetAlign;
        if (origSetBlockType) ed.setBlockType = origSetBlockType;
      }
      if (ed.on) ed.on('destroy', restoreMethods);

      function hasClass(el, name) { return !!(el && el.classList && el.classList.contains(name)); }

      function findAncestorTag(node, tagName) {
        var n = node && node.nodeType === 3 ? node.parentNode : node;
        while (n && n !== editable) {
          if (n.nodeType === 1 && n.nodeName === tagName) return n;
          n = n.parentNode;
        }
        return null;
      }

      function findAncestorFmtMark(node) {
        var n = node && node.nodeType === 3 ? node.parentNode : node;
        while (n && n !== editable) {
          if (n.nodeType === 1 && hasClass(n, FMT_CLASS)) return n;
          n = n.parentNode;
        }
        return null;
      }

      // Text nodes touched by a range, without splitting them.
      function probeTextNodes(range) {
        var root = range.commonAncestorContainer;
        if (root.nodeType === 3) return range.toString() ? [root] : [];
        var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
        var out = [], n;
        while ((n = walker.nextNode())) if (range.intersectsNode(n) && n.length) out.push(n);
        return out;
      }

      function readFmtMark(el) {
        var title = el && el.getAttribute ? el.getAttribute('title') || '' : '';
        if (title.charAt(0) !== '{') return null;
        try {
          var data = JSON.parse(title);
          if (data && data.t === 'fmt' && Array.isArray(data.changes)) return data;
        } catch (e) { /* an ordinary title, not a format mark */ }
        return null;
      }

      /** Adds or merges a format change on an element; the first previous state is kept for reject. */
      function addFormatMeta(el, change) {
        if (!el || !el.getAttribute) return;
        var existing = readFmtMark(el);
        var data = existing
          ? { t: 'fmt', author: existing.author, at: existing.at, prevTitle: existing.prevTitle,
              changes: existing.changes.slice() }
          : { t: 'fmt', changes: [] };
        if (!existing) {
          var oldTitle = el.getAttribute('title');
          if (oldTitle) data.prevTitle = oldTitle;
        }
        var list = data.changes;
        if (change.kind === 'inline') {
          var at = -1;
          for (var i = 0; i < list.length; i++) {
            if (list[i].kind === 'inline' && list[i].format === change.format) { at = i; break; }
          }
          if (at >= 0) list[at] = change; else list.push(change);
        } else if (change.kind === 'align') {
          var atA = -1;
          for (var j = 0; j < list.length; j++) if (list[j].kind === 'align') { atA = j; break; }
          if (atA >= 0) list[atA] = { kind: 'align', from: list[atA].from, to: change.to };
          else list.push(change);
        } else if (change.kind === 'block') {
          var atB = -1;
          for (var k = 0; k < list.length; k++) if (list[k].kind === 'block') { atB = k; break; }
          if (atB >= 0) {
            list[atB] = { kind: 'block', fromTag: list[atB].fromTag, toTag: change.toTag,
              fromQuote: list[atB].fromQuote, toQuote: change.toQuote };
          } else list.push(change);
        } else {
          list.push(change);
        }
        data.author = author();
        data.at = new Date().toISOString();
        el.classList.add(FMT_CLASS);
        el.setAttribute('title', JSON.stringify(data));
      }

      function clearFormatMark(el, data) {
        if (!el) return;
        el.classList.remove(FMT_CLASS);
        if (!el.getAttribute('class')) el.removeAttribute('class');
        var prev = data && data.prevTitle;
        if (prev) el.setAttribute('title', prev); else el.removeAttribute('title');
      }

      function formatFinish() {
        if (typeof ed._pushHistory === 'function') ed._pushHistory();
        ed.afterEdit();
      }

      /** Wraps the text nodes of a range in marker spans after an inline format was removed. */
      function markRemovedInline(range, format, tag) {
        probeTextNodes(range).forEach(function (node) {
          if (!node.parentNode || !node.nodeValue) return;
          if (findAncestorFmtMark(node)) return;
          var span = document.createElement('span');
          addFormatMeta(span, { kind: 'inline', format: format, action: 'removed', tag: tag });
          node.parentNode.insertBefore(span, node);
          span.appendChild(node);
        });
      }

      if (origToggleInline) {
        ed.toggleInline = function (name) {
          var format = String(name == null ? '' : name).toLowerCase();
          var tag = FMT_TAGS[format];
          if (!on || !tag) return origToggleInline.apply(this, arguments);
          var range = ed._currentRange ? ed._currentRange() : null;
          if (!range || range.collapsed || !editable.contains(range.commonAncestorContainer)) {
            return origToggleInline.apply(this, arguments);
          }
          var nodes = probeTextNodes(range);
          if (!nodes.length) return origToggleInline.apply(this, arguments);
          var tagName = tag.toUpperCase();
          var wasAll = nodes.every(function (n) { return !!findAncestorTag(n, tagName); });
          var beforeTags = wasAll ? null : Array.prototype.slice.call(editable.getElementsByTagName(tag));
          var result = origToggleInline.apply(this, arguments);
          if (wasAll) {
            var after = ed._currentRange ? ed._currentRange() : null;
            if (after && !after.collapsed) markRemovedInline(after, format, tag);
          } else {
            var added = [];
            var nowTags = editable.getElementsByTagName(tag);
            for (var i = 0; i < nowTags.length; i++) {
              if (beforeTags.indexOf(nowTags[i]) < 0) added.push(nowTags[i]);
            }
            if (!added.length) {
              // The wrapper merged into an existing tag next to the selection: mark the tag at the caret.
              var afterAdd = ed._currentRange ? ed._currentRange() : null;
              if (afterAdd && !afterAdd.collapsed) {
                probeTextNodes(afterAdd).forEach(function (n) {
                  var a = findAncestorTag(n, tagName);
                  if (a && !hasClass(a, FMT_CLASS) && added.indexOf(a) < 0) added.push(a);
                });
              }
            }
            added.forEach(function (el) {
              if (!hasClass(el, FMT_CLASS)) addFormatMeta(el, { kind: 'inline', format: format, action: 'added' });
            });
          }
          formatFinish();
          return result;
        };
      }

      if (origSetAlign) {
        ed.setAlign = function (value) {
          if (!on) return origSetAlign.apply(this, arguments);
          var blocks = ed._selectedBlocks ? ed._selectedBlocks() : [];
          var before = blocks.map(function (b) { return { el: b, align: (b.style && b.style.textAlign) || '' }; });
          var result = origSetAlign.apply(this, arguments);
          var changed = false;
          before.forEach(function (item) {
            var el = item.el;
            if (!el || !editable.contains(el)) return;
            var now = (el.style && el.style.textAlign) || '';
            if (now === item.align) return;
            addFormatMeta(el, { kind: 'align', from: item.align, to: now });
            changed = true;
          });
          if (changed) formatFinish();
          return result;
        };
      }

      function inQuote(el) { return !!(el && el.parentNode && el.parentNode.nodeName === 'BLOCKQUOTE'); }

      if (origSetBlockType) {
        ed.setBlockType = function (tag) {
          if (!on) return origSetBlockType.apply(this, arguments);
          var requested = String(tag == null ? '' : tag).toLowerCase();
          var blocks = ed._selectedBlocks ? ed._selectedBlocks() : [];
          var entries = [];
          blocks.forEach(function (b) {
            if (!b || !b.parentNode || !editable.contains(b)) return;
            if (/^(LI|TD|TH|FIGCAPTION|DT|DD)$/.test(b.nodeName)) return;
            var entry = { el: b, fromTag: b.nodeName.toLowerCase(), fromQuote: inQuote(b), marker: null };
            if (requested !== 'blockquote') {
              entry.marker = document.createComment('ad-fmt');
              b.parentNode.insertBefore(entry.marker, b);
            }
            entries.push(entry);
          });
          var result = origSetBlockType.apply(this, arguments);
          if (!on) {
            entries.forEach(function (item) {
              if (item.marker && item.marker.parentNode) item.marker.parentNode.removeChild(item.marker);
            });
            return result;
          }
          var changed = false;
          entries.forEach(function (item) {
            var el;
            if (item.marker) {
              el = item.marker.nextSibling;
              if (item.marker.parentNode) item.marker.parentNode.removeChild(item.marker);
              if (!el) return;
            } else {
              el = item.el;
              if (!el || !editable.contains(el)) return;
            }
            var toTag = el.nodeName.toLowerCase();
            var toQuote = inQuote(el);
            if (toTag === item.fromTag && toQuote === item.fromQuote) return;
            addFormatMeta(el, { kind: 'block', fromTag: item.fromTag, toTag: toTag,
              fromQuote: item.fromQuote, toQuote: toQuote });
            changed = true;
          });
          if (changed) formatFinish();
          return result;
        };
      }

      // ---- marking helpers -------------------------------------------------------------------
      function author() { return cfg.author || ''; }

      /** Writes author and timestamp into allowed markup; data-author stays for the live DOM. */
      function markMeta(el) {
        var at = new Date().toISOString();
        var who = author();
        if (who) el.setAttribute('data-author', who);
        el.setAttribute('title', (who ? who + ' · ' : '') + at);
        return el;
      }

      /** Reads author and timestamp back from a new title, a JSON format mark, or an older data-author. */
      function metaOf(el) {
        var fallback = el.getAttribute('data-author') || '';
        var title = el.getAttribute('title') || '';
        if (!title) return { author: fallback, at: '', format: null };
        if (title.charAt(0) === '{') {
          try {
            var data = JSON.parse(title);
            if (data && data.t === 'fmt' && Array.isArray(data.changes)) {
              return { author: data.author || fallback, at: data.at || '', format: data.changes };
            }
          } catch (e) { /* not JSON: fall through to the plain title formats */ }
        }
        var m = /^(.*?)\s+·\s+(\d{4}-\d{2}-\d{2}T\S+)$/.exec(title);
        if (m) return { author: fallback || m[1], at: m[2], format: null };
        if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(title)) return { author: fallback, at: title, format: null };
        return { author: fallback || title, at: '', format: null };
      }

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
        return metaOf(a).author === metaOf(b).author;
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
        markMeta(el);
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
            markMeta(w);
            sub.surroundContents(w);
          });
        }
        return el;
      }

      // ---- review ----------------------------------------------------------------------------
      function filterAuthor(options) {
        if (typeof options === 'string') return options;
        if (options && typeof options === 'object' && options.author !== undefined && options.author !== null) {
          return String(options.author);
        }
        return null;
      }

      function changes(options) {
        var list = Array.prototype.slice.call(editable.querySelectorAll(CHANGE_SELECTOR));
        var want = filterAuthor(options);
        return want === null ? list : list.filter(function (el) { return metaOf(el).author === want; });
      }

      function authors() {
        var out = [], index = {};
        changes().forEach(function (el) {
          var who = metaOf(el).author;
          if (!Object.prototype.hasOwnProperty.call(index, who)) {
            index[who] = { author: who, count: 0 };
            out.push(index[who]);
          }
          index[who].count += 1;
        });
        return out;
      }

      function acceptFormat(el) {
        var data = readFmtMark(el);
        var allRemoved = data && data.changes.length && data.changes.every(function (c) {
          return c.kind === 'inline' && c.action === 'removed';
        });
        // A removed-format marker span is dropped; an added-format mark or a block mark keeps the
        // current format and only loses the record.
        if (el.nodeName === 'SPAN' && allRemoved) { unwrap(el); return; }
        clearFormatMark(el, data);
      }

      function replaceTag(el, tag) {
        var replacement = document.createElement(tag);
        Array.prototype.slice.call(el.attributes).forEach(function (attr) {
          if (attr.name === 'class') {
            var classes = attr.value.split(/\s+/).filter(function (c) { return c && c !== FMT_CLASS; });
            if (classes.length) replacement.setAttribute('class', classes.join(' '));
            return;
          }
          if (attr.name === 'title') {
            var mark = readFmtMark(el);
            if (mark) {
              if (mark.prevTitle) replacement.setAttribute('title', mark.prevTitle);
              return;
            }
          }
          replacement.setAttribute(attr.name, attr.value);
        });
        while (el.firstChild) replacement.appendChild(el.firstChild);
        if (el.parentNode) el.parentNode.replaceChild(replacement, el);
        return replacement;
      }

      function setQuote(el, want) {
        if (want) {
          if (!inQuote(el)) {
            var bq = document.createElement('blockquote');
            el.parentNode.insertBefore(bq, el);
            bq.appendChild(el);
          }
          return el;
        }
        if (inQuote(el)) {
          var quote = el.parentNode;
          var outer = quote.parentNode;
          if (outer) {
            while (quote.firstChild) outer.insertBefore(quote.firstChild, quote);
            outer.removeChild(quote);
          }
        }
        return el;
      }

      function rejectFormat(el) {
        var data = readFmtMark(el);
        var list = data ? data.changes.slice() : [];
        var inlineOnly = list.length > 0 && list.every(function (c) { return c.kind === 'inline'; });
        if (inlineOnly && list[0].action === 'removed') {
          // Rejecting a removed format puts the original tag back around the text.
          var parent = el.parentNode;
          var change = list[list.length - 1];
          var tag = String(change.tag || FMT_TAGS[change.format] || 'strong').toLowerCase();
          var wrap = document.createElement(tag);
          while (el.firstChild) wrap.appendChild(el.firstChild);
          if (parent) {
            parent.insertBefore(wrap, el);
            parent.removeChild(el);
            parent.normalize();
          }
          return;
        }
        if (inlineOnly) { unwrap(el); return; }
        // Block-level mark on a block element: undo the latest change first so both kinds of
        // change on one block restore in the right order.
        var current = el;
        for (var i = list.length - 1; i >= 0; i--) {
          var c = list[i];
          if (c.kind === 'block') {
            if (c.fromTag && c.fromTag !== current.nodeName.toLowerCase()) current = replaceTag(current, c.fromTag);
            if (!!c.fromQuote !== !!c.toQuote) current = setQuote(current, !!c.fromQuote);
          } else if (c.kind === 'align') {
            if (c.from) current.style.textAlign = c.from;
            else current.style.removeProperty('text-align');
            if (current.getAttribute('style') === '') current.removeAttribute('style');
          }
        }
        clearFormatMark(current, data);
        if (current.parentNode) current.parentNode.normalize();
      }

      function accept(el) {
        if (!el) return;
        if (hasClass(el, FMT_CLASS)) acceptFormat(el);
        else if (el.nodeName === 'DEL') el.parentNode.removeChild(el);
        else unwrap(el);
        ed.afterEdit();
      }

      function reject(el) {
        if (!el) return;
        if (hasClass(el, FMT_CLASS)) rejectFormat(el);
        else if (el.nodeName === 'INS') el.parentNode.removeChild(el);
        else unwrap(el);
        ed.afterEdit();
      }

      function unwrap(el) {
        var parent = el.parentNode;
        while (el.firstChild) parent.insertBefore(el.firstChild, el);
        parent.removeChild(el);
        parent.normalize();
      }

      function acceptAll(options) {
        changes(options).forEach(function (el) { if (el.parentNode) accept(el); });
      }

      function rejectAll(options) {
        changes(options).forEach(function (el) { if (el.parentNode) reject(el); });
      }

      function clearEmptyMarks() {
        editable.querySelectorAll('ins, del').forEach(function (el) {
          if (!el.textContent) el.parentNode.removeChild(el);
        });
        editable.querySelectorAll('.' + FMT_CLASS).forEach(function (el) {
          if (el.textContent) return;
          // An empty block keeps its place: only its mark goes. Empty inline marks are removed.
          if (BLOCK_TAGS.test(el.nodeName)) clearFormatMark(el, readFmtMark(el));
          else if (el.parentNode) unwrap(el);
        });
      }

      function step(direction, options) {
        var list = changes(options);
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
        authors: authors,
        accept: accept,
        reject: reject,
        acceptAll: acceptAll,
        rejectAll: rejectAll,
        next: function (options) { return step(1, options); },
        prev: function (options) { return step(-1, options); },
        clearEmptyMarks: clearEmptyMarks
      };
    }
  });
})(window.AuroraDocs);
