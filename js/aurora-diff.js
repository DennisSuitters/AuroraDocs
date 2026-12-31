/* Word-level diff for revisions. Compares two pieces of editor HTML by their text, word by word,
 * and returns a list of segments: { type: 'same' | 'add' | 'del', text }.
 *
 * The output is plain data. Render it with textContent (never innerHTML), so a revision's
 * contents can never run as markup when it is shown.
 *
 * The diff compares text only. A change that is only formatting (bold, italic, a link's
 * address) is not shown, because the words are the same. Use the revision itself to
 * see those.
 *
 * AuroraDocs.diffHTML(oldHTML, newHTML) -> { segments, added, removed }
 */
(function (AuroraDocs) {
  'use strict';

  /** Plain text of an HTML string, with block boundaries kept as spaces. */
  function textOf(html) {
    // Parsed in an inert document, so no script or image runs while we read the text.
    var doc = document.implementation.createHTMLDocument('');
    var markup = String(html || '');
    if (AuroraDocs && typeof AuroraDocs.setHTML === 'function') AuroraDocs.setHTML(doc.body, markup);
    else if (AuroraDocs && typeof AuroraDocs.html === 'function') doc.body.innerHTML = AuroraDocs.html(markup);
    else doc.body.innerHTML = markup;
    var out = [];
    (function walk(node) {
      for (var n = node.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) out.push(n.nodeValue);
        else if (n.nodeType === 1) {
          var tag = n.nodeName;
          if (tag === 'SCRIPT' || tag === 'STYLE') continue;
          var block = /^(P|LI|H[1-6]|DIV|BLOCKQUOTE|PRE|TR|TD|TH|TABLE|SECTION|UL|OL)$/.test(tag);
          if (block) out.push(' ');
          walk(n);
          if (block) out.push(' ');
        }
      }
    })(doc.body);
    return out.join('').replace(/\s+/g, ' ').trim();
  }

  /** Longest-common-subsequence over word arrays. Fine for documents up to a few thousand words. */
  function lcsTable(a, b) {
    var n = a.length, m = b.length;
    var rows = [];
    for (var i = 0; i <= n; i++) rows.push(new Array(m + 1).fill(0));
    for (i = n - 1; i >= 0; i--) {
      for (var j = m - 1; j >= 0; j--) {
        rows[i][j] = a[i] === b[j] ? rows[i + 1][j + 1] + 1 : Math.max(rows[i + 1][j], rows[i][j + 1]);
      }
    }
    return rows;
  }

  function diffWords(a, b) {
    // Very large inputs fall back to a whole-text replacement rather than a huge table.
    if (a.length * b.length > 4000000) {
      return [{ type: 'del', text: a.join(' ') }, { type: 'add', text: b.join(' ') }];
    }
    var rows = lcsTable(a, b);
    var out = [], i = 0, j = 0;
    function push(type, text) {
      var last = out[out.length - 1];
      if (last && last.type === type) last.text += ' ' + text;
      else out.push({ type: type, text: text });
    }
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { push('same', a[i]); i++; j++; }
      else if (rows[i + 1][j] >= rows[i][j + 1]) { push('del', a[i]); i++; }
      else { push('add', b[j]); j++; }
    }
    while (i < a.length) { push('del', a[i++]); }
    while (j < b.length) { push('add', b[j++]); }
    return out;
  }

  AuroraDocs.diffHTML = function (oldHTML, newHTML) {
    var a = textOf(oldHTML).split(' ').filter(Boolean);
    var b = textOf(newHTML).split(' ').filter(Boolean);
    var segments = diffWords(a, b);
    var added = 0, removed = 0;
    segments.forEach(function (s) {
      var count = s.text.split(' ').length;
      if (s.type === 'add') added += count;
      if (s.type === 'del') removed += count;
    });
    return { segments: segments, added: added, removed: removed };
  };
})(window.AuroraDocs);
