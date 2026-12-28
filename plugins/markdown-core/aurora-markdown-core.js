/*!
 * AuroraDocs Markdown core: a dependency-free Markdown <-> HTML converter.
 *
 * Supports headings, paragraphs, emphasis, strikethrough (~~ or --), links, bare URLs,
 * task lists, footnotes, images, code
 * spans and fenced code, blockquotes, horizontal rules, nested ordered and
 * unordered lists (indentation based), GitHub-style pipe tables with alignment,
 * and raw HTML when the caller opts in. The output is an HTML string. Callers
 * must pass it through the editor's sanitizer before inserting it.
 *
 * Exposed as window.AuroraMarkdown (and CommonJS, so it can be tested in Node).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AuroraMarkdown = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Bold, italic, underscore emphasis and strikethrough. Shared by the text and by link labels.
  function formatEmphasis(text) {
    text = text.replace(/\*\*((?:[^*\n]|\*(?!\*)[^*\n]+\*)+?)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
    text = text.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    text = text.replace(/(^|[^\w])_([^_\n]+)_(?!\w)/g, '$1<em>$2</em>');
    text = text.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
    // --text-- is also strikethrough. It needs a word edge before the opening dashes and no space just
    // inside them, so "wait -- then -- go" and "a--b--c" stay as text.
    text = text.replace(/(^|[^\w-])--(?=\S)([^\n]*?\S)--(?![\w-])/g, '$1<del>$2</del>');
    return text;
  }

  // Inline formatting. Code spans are protected first so their contents stay literal.
  // When allowHtml is true, inline tags are passed through unescaped; the sanitizer then decides what survives.
  function inline(src, opts) {
    var allowHtml = !!(opts && opts.allowHtml);
    var text = String(src);
    var store = [];
    var keep = function (html) { store.push(html); return '\u0000' + (store.length - 1) + '\u0000'; };

    // 1. Code spans: literal, escaped, and untouched by later rules.
    text = text.replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, function (_, ticks, c) {
      return keep('<code>' + escapeHtml(c) + '</code>');
    });

    // 1b. Backslash escapes: "\" before ASCII punctuation is that character, literally.
    // Stored now so no later rule can format or split it.
    text = text.replace(/\\([!-\/:-@\[-`{-~])/g, function (_, ch) {
      return keep(escapeHtml(ch));
    });

    // 2. Raw inline HTML (opt-in). Stored so the escaping below does not touch it.
    if (allowHtml) {
      text = text.replace(/<\/?[a-zA-Z][a-zA-Z0-9-]*(\s[^<>]*)?\/?>/g, function (tag) { return keep(tag); });
    }

    // 3. Escape everything that is left, so typed "<" and "&" stay as text.
    text = escapeHtml(text);

    // 3b. Footnote references [^label] (only when a definition exists; see toHtml). Stored so the
    // link and emphasis rules cannot touch the label. Numbered in order of first use.
    if (opts && opts.footnotes) {
      text = text.replace(/\[\^([^\]\s]+)\]/g, function (whole, label) {
        var f = opts.footnotes;
        if (!f.defs.hasOwnProperty(label)) return whole;
        if (!f.nums.hasOwnProperty(label)) { f.order.push(label); f.nums[label] = f.order.length; }
        var n = f.nums[label];
        return keep('<sup class="footnote-ref"><a href="#fn-' + n + '" id="fnref-' + n + '" data-note="' +
          escapeHtml(f.defs[label]) + '">' + n + '</a></sup>');
      });
    }

    // 4. Images and links. The URL may contain one level of balanced parentheses.
    // An image is stored as a placeholder, so a link whose label is an image keeps the image
    // inside the label. The label is restored in step 6, which expands nested placeholders.
    text = text.replace(/!\[([^\]]*)\]\(((?:[^()\s]|\([^()\s]*\))+)(?:\s+&quot;([^&]*)&quot;)?\)/g, function (_, alt, src2, title) {
      return keep('<img alt="' + alt + '" src="' + src2 + '"' + (title ? ' title="' + title + '"' : '') + '>');
    });
    text = text.replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g, function (_, label, href) {
      // Emphasis inside the label is formatted now, before the link is stored, so *b* in [a *b* c](url) is italic.
      return keep('<a href="' + href + '">' + formatEmphasis(label) + '</a>');
    });

    // 4b. Bare URLs. A typed http:// or https:// address becomes a link. It stops at whitespace and at
    // trailing punctuation, and it is not linked inside an existing link or tag (the text before it is
    // checked). Stored like the other links, so emphasis and the sanitiser do not change it.
    text = text.replace(/(^|[\s(])(https?:\/\/[^\s<>"'\u0000]+[^\s<>"'\u0000.,;:!?)\]])/g, function (_, lead, url) {
      return lead + keep('<a href="' + url + '">' + url + '</a>');
    });

    // 5. Emphasis. Bold first, and bold may contain single-asterisk italic (**a *b* c**), so the
    // bold pattern accepts a lone '*' inside it but not a '**' that would close early.
    // Underscores need a word boundary to avoid snake_case.
    text = formatEmphasis(text);

    // 6. Put the protected pieces back. A stored piece can contain another stored piece (an image
    // inside a link label), so keep restoring until none are left.
    var PLACE = /\u0000(\d+)\u0000/g;
    while (PLACE.test(text)) {
      PLACE.lastIndex = 0;
      text = text.replace(PLACE, function (_, i) { return store[+i]; });
    }
    return text;
  }

  // ----- block parsing -----

  var RE = {
    fence: /^(\s*)(```+|~~~+)\s*([\w+#.-]*)\s*$/,
    heading: /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/,
    hr: /^ {0,3}([-*_])(\s*\1){2,}\s*$/,
    quote: /^ {0,3}>\s?/,
    bullet: /^(\s*)[-*+]\s+(.*)$/,
    ordered: /^(\s*)(\d+)[.)]\s+(.*)$/,
    tableSep: /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/,
    htmlBlock: /^\s*<\/?[a-zA-Z][a-zA-Z0-9-]*[\s>\/]/
  };

  function indentOf(s) {
    var m = /^(\s*)/.exec(s);
    return m[1].replace(/\t/g, '    ').length;
  }

  function isTableStart(lines, i) {
    if (i + 1 >= lines.length) return false;
    var head = lines[i], sep = lines[i + 1];
    return head.indexOf('|') !== -1 && sep.indexOf('|') !== -1 || (head.indexOf('|') !== -1 && RE.tableSep.test(sep));
  }

  function splitRow(line) {
    var s = line.trim();
    if (s.charAt(0) === '|') s = s.slice(1);
    if (s.charAt(s.length - 1) === '|' && s.charAt(s.length - 2) !== '\\') s = s.slice(0, -1);
    var cells = [], cur = '', code = false;
    for (var k = 0; k < s.length; k++) {
      var ch = s.charAt(k);
      if (ch === '`') code = !code;
      if (ch === '\\' && s.charAt(k + 1) === '|') { cur += '|'; k++; continue; }
      if (ch === '|' && !code) { cells.push(cur.trim()); cur = ''; continue; }
      cur += ch;
    }
    cells.push(cur.trim());
    return cells;
  }

  function alignments(sepLine) {
    return splitRow(sepLine).map(function (c) {
      var l = c.charAt(0) === ':', r = c.charAt(c.length - 1) === ':';
      return l && r ? 'center' : r ? 'right' : l ? 'left' : '';
    });
  }

  function renderTable(lines, opts) {
    var head = splitRow(lines[0]);
    var aligns = alignments(lines[1]);
    var cell = function (tag, text, idx) {
      var a = aligns[idx] ? ' style="text-align:' + aligns[idx] + '"' : '';
      return '<' + tag + a + '>' + inline(text, opts) + '</' + tag + '>';
    };
    var out = '<table><thead><tr>' + head.map(function (c, idx) { return cell('th', c, idx); }).join('') + '</tr></thead><tbody>';
    for (var r = 2; r < lines.length; r++) {
      var cells = splitRow(lines[r]);
      out += '<tr>' + head.map(function (_, idx) { return cell('td', cells[idx] || '', idx); }).join('') + '</tr>';
    }
    return out + '</tbody></table>';
  }

  // Parse a list starting at lines[i]. Nesting is decided by indentation: a deeper
  // indented item becomes a child of the previous item. Returns {html, next}.
  function parseList(lines, i, opts) {
    var baseIndent = indentOf(lines[i]);
    var ordered = RE.ordered.test(lines[i]);
    var tag = ordered ? 'ol' : 'ul';
    var items = [];
    var j = i;

    while (j < lines.length) {
      var line = lines[j];
      if (line.trim() === '') {
        // A blank line ends the list unless the next item continues it.
        var k = j + 1;
        while (k < lines.length && lines[k].trim() === '') k++;
        if (k < lines.length && indentOf(lines[k]) >= baseIndent && (RE.bullet.test(lines[k]) || RE.ordered.test(lines[k]))) { j = k; continue; }
        break;
      }
      var ind = indentOf(line);
      var m = ordered ? RE.ordered.exec(line) : RE.bullet.exec(line);
      var isItem = (ordered ? RE.ordered : RE.bullet).test(line);
      if (ind < baseIndent) break;
      if (ind === baseIndent && isItem && ((ordered && RE.ordered.test(line)) || (!ordered && RE.bullet.test(line)))) {
        items.push({ text: m[ordered ? 3 : 2], children: '' });
        j++;
        continue;
      }
      if (ind === baseIndent) break; // a different list type at the same level ends this one
      // Deeper line: continuation text or a nested list under the last item.
      var last = items[items.length - 1];
      if (!last) break;
      if (RE.bullet.test(line) || RE.ordered.test(line)) {
        var sub = parseList(lines, j, opts);
        last.children += sub.html;
        j = sub.next;
      } else {
        last.text += ' ' + line.trim();
        j++;
      }
    }

    var html = '<' + tag + '>' + items.map(function (it) {
      // Task item: "- [ ] text" or "- [x] text" in a bullet list. The sanitiser keeps class names,
      // so the checked state is a class and the box is drawn with CSS.
      var task = !ordered && /^\[( |x|X)\](?:\s+|$)/.exec(it.text);
      if (task) {
        var done = task[1] !== ' ';
        var body = it.text.slice(task[0].length);
        return '<li class="task-item' + (done ? ' task-done' : '') + '"><span class="task-box" aria-hidden="true"></span>' +
          inline(body, opts) + it.children + '</li>';
      }
      return '<li>' + inline(it.text, opts) + it.children + '</li>';
    }).join('') + '</' + tag + '>';
    return { html: html, next: j };
  }

  function parseBlocks(lines, opts) {
    var html = [];
    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      var m;

      if ((m = RE.fence.exec(line))) {
        var fence = m[2], lang = m[3], code = [];
        i++;
        while (i < lines.length && lines[i].trim().indexOf(fence) !== 0) { code.push(lines[i]); i++; }
        i++; // closing fence
        if (/^(?:math|latex|tex)$/i.test(lang)) {
          var tex = code.join('\n').trim();
          // The math plugin renders the same class and title in the editor. Without that plugin
          // the source remains visible as safe text, so no formula is lost.
          html.push('<span class="math" title="' + escapeHtml(tex) + '">' + escapeHtml(tex) + '</span>');
          continue;
        }
        html.push('<pre' + (lang ? ' data-lang="' + escapeHtml(lang) + '"' : '') + '>' + escapeHtml(code.join('\n')) + '</pre>');
        continue;
      }

      if ((m = RE.heading.exec(line))) {
        html.push('<h' + m[1].length + '>' + inline(m[2], opts) + '</h' + m[1].length + '>');
        i++; continue;
      }

      if (RE.hr.test(line)) { html.push('<hr>'); i++; continue; }

      if (RE.quote.test(line)) {
        var q = [];
        while (i < lines.length && RE.quote.test(lines[i])) { q.push(lines[i].replace(RE.quote, '')); i++; }
        html.push('<blockquote>' + parseBlocks(q, opts).join('') + '</blockquote>');
        continue;
      }

      if (isTableStart(lines, i) && RE.tableSep.test(lines[i + 1])) {
        var t = [lines[i], lines[i + 1]];
        i += 2;
        while (i < lines.length && lines[i].trim() !== '' && lines[i].indexOf('|') !== -1) { t.push(lines[i]); i++; }
        html.push(renderTable(t, opts));
        continue;
      }

      if (RE.bullet.test(line) || RE.ordered.test(line)) {
        var list = parseList(lines, i, opts);
        html.push(list.html);
        i = list.next;
        continue;
      }

      if (opts && opts.allowHtml && RE.htmlBlock.test(line)) {
        // Raw HTML block: keep lines until a blank line. The caller's sanitizer decides what survives.
        var h = [];
        while (i < lines.length && lines[i].trim() !== '') { h.push(lines[i]); i++; }
        html.push(h.join('\n'));
        continue;
      }

      if (line.trim() === '') { i++; continue; }

      // Paragraph: consecutive lines until a blank line or another block starts.
      var para = [];
      while (i < lines.length && lines[i].trim() !== '' &&
             !RE.fence.test(lines[i]) && !RE.heading.test(lines[i]) && !RE.quote.test(lines[i]) &&
             !RE.bullet.test(lines[i]) && !RE.ordered.test(lines[i]) && !RE.hr.test(lines[i])) {
        para.push(lines[i]); i++;
      }
      html.push('<p>' + inline(para.join(' '), opts) + '</p>');
    }
    return html;
  }

  /** Markdown -> HTML string. Options: allowHtml (default false). */
  function toHtml(md, opts) {
    var lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    // Footnote definitions: "[^label]: text" lines. Indented lines continue the note, so a
    // multi-line note survives export and import. Their text is kept for the notes list; the
    // definition lines are removed from the body.
    var footnotes = { defs: {}, nums: {}, order: [] };
    var kept = [];
    var defLabel = null;
    lines.forEach(function (ln) {
      var d = /^\[\^([^\]\s]+)\]:\s*(.*)$/.exec(ln);
      if (d) { defLabel = d[1]; footnotes.defs[defLabel] = d[2]; return; }
      if (defLabel && /^(?: {4}|\t)/.test(ln)) {
        footnotes.defs[defLabel] += '\n' + ln.replace(/^(?: {4}|\t)/, '');
        return;
      }
      defLabel = null;
      kept.push(ln);
    });
    var o = Object.assign({ allowHtml: false }, opts || {});
    o.footnotes = footnotes;
    var body = parseBlocks(kept, o).join('');
    if (!footnotes.order.length) return body;
    // The same markup as the footnotes plugin, so an imported note is a real note: the text
    // lives in data-note and the plugin renumbers the list in place.
    var notes = footnotes.order.map(function (label, idx) {
      var n = idx + 1;
      return '<li id="fn-' + n + '">' + inline(footnotes.defs[label], Object.assign({}, o, { footnotes: null })) +
        ' <a href="#fnref-' + n + '" aria-label="Back to text">&#8617;</a></li>';
    }).join('');
    return body + '<section class="footnotes"><h2>Notes</h2><ol>' + notes + '</ol></section>';
  }

  // ----- HTML -> Markdown -----

  // Escape typed text so it comes back out as text. Markdown markers and the characters that
  // can open HTML or an entity get a backslash. Line-start markers (#, -, +, >, digits+.) are
  // escaped too, so a typed "# not a heading" stays a paragraph.
  function escapeMd(text) {
    var out = String(text).replace(/[\\`*_\[\]<>&~|]/g, '\\$&');
    out = out.replace(/^(\s*)([#>+-])(?=\s)/, '$1\\$2');
    out = out.replace(/^(\s*)(\d+)\.(?=\s)/, '$1$2\\.');
    return out;
  }


  // Nested lists are indented by four spaces per level, which both CommonMark and this parser accept.
  function listToMd(node, depth) {
    var ordered = node.nodeName === 'OL';
    var n = 0, out = [];
    Array.prototype.forEach.call(node.children, function (li) {
      if (li.nodeName !== 'LI') return;
      n++;
      var bullet = ordered ? n + '. ' : '- ';
      var pad = new Array(depth * 4 + 1).join(' ');
      var body = '', nested = '';
      Array.prototype.forEach.call(li.childNodes, function (c) {
        if (c.nodeType === 1 && (c.nodeName === 'UL' || c.nodeName === 'OL')) nested += listToMd(c, depth + 1);
        else body += blockOrInline(c, depth);
      });
      out.push(pad + bullet + body.replace(/\s+/g, ' ').trim() + '\n' + nested);
    });
    return out.join('');
  }

  function cellText(cell) {
    return Array.prototype.map.call(cell.childNodes, function (c) { return inlineMd(c); }).join('')
      .replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|');
  }

  function tableToMd(table) {
    var rows = Array.prototype.slice.call(table.rows);
    if (!rows.length) return '';
    var cols = Math.max.apply(null, rows.map(function (r) { return r.cells.length; }));
    var line = function (cells) {
      var out = [];
      for (var c = 0; c < cols; c++) out.push(cells[c] !== undefined ? cells[c] : '');
      return '| ' + out.join(' | ') + ' |';
    };
    var head = Array.prototype.map.call(rows[0].cells, cellText);
    // Column alignment comes from the header cell's text-align, written as : markers in the separator row.
    var sep = [];
    for (var c = 0; c < cols; c++) {
      var hc = rows[0].cells[c];
      var al = hc ? (hc.style.textAlign || hc.getAttribute('align') || '') : '';
      sep.push(al === 'center' ? ':---:' : al === 'right' ? '---:' : al === 'left' ? ':---' : '---');
    }
    var lines = [line(head), line(sep)];
    rows.slice(1).forEach(function (r) { lines.push(line(Array.prototype.map.call(r.cells, cellText))); });
    return '\n\n' + lines.join('\n') + '\n\n';
  }

  var mdNotes = null;

  function inlineMd(node) {
    if (node.nodeType === 3) return escapeMd(node.textContent.replace(/\u200B/g, ''));
    if (node.nodeType !== 1) return '';
    if (node.nodeName === 'SUP' && node.classList && node.classList.contains('footnote-ref')) {
      var fref = node.querySelector('a[data-note]');
      var ftext = fref ? (fref.getAttribute('data-note') || '') : node.textContent;
      if (!mdNotes) return '';
      mdNotes.push(ftext);
      return '[^' + mdNotes.length + ']';
    }
    var kids = function () { return Array.prototype.map.call(node.childNodes, inlineMd).join(''); };
    switch (node.nodeName) {
      case 'STRONG': case 'B': return '**' + kids() + '**';
      case 'EM': case 'I': return '*' + kids() + '*';
      case 'DEL': case 'S': case 'STRIKE': return '~~' + kids() + '~~';
      case 'CODE': return node.parentNode && node.parentNode.nodeName === 'PRE' ? node.textContent : '`' + node.textContent + '`';
      case 'A': return '[' + kids() + '](' + (node.getAttribute('href') || '') + ')';
      case 'IMG': return '![' + (node.getAttribute('alt') || '') + '](' + (node.getAttribute('src') || '') + ')';
      case 'BR': return '  \n';
      case 'SCRIPT': case 'STYLE': return '';
      default: return kids();
    }
  }

  // Block-level conversion. Unknown elements that hold block content are walked; unknown inline ones keep their text.
  function blockOrInline(node, depth) {
    if (node.nodeType === 3) return escapeMd(node.textContent.replace(/\u200B/g, ''));
    if (node.nodeType !== 1) return '';
    var tag = node.nodeName;
    // The generated notes list is rebuilt from the references, so it is not written as body text.
    if ((tag === 'SECTION' || tag === 'DIV') && node.classList && node.classList.contains('footnotes')) return '';
    var kids = function () { return Array.prototype.map.call(node.childNodes, function (c) { return blockOrInline(c, depth); }).join(''); };
    if (tag === 'SPAN' && node.classList && node.classList.contains('math') && node.getAttribute('title')) {
      return '\n\n```math\n' + node.getAttribute('title') + '\n```\n\n';
    }
    switch (tag) {
      case 'H1': case 'H2': case 'H3': case 'H4': case 'H5': case 'H6':
        return '\n\n' + new Array(+tag.charAt(1) + 1).join('#') + ' ' + kids().trim() + '\n\n';
      case 'P': return '\n\n' + Array.prototype.map.call(node.childNodes, inlineMd).join('').trim() + '\n\n';
      case 'DIV': return '\n\n' + kids().trim() + '\n\n';
      case 'PRE': return '\n\n```' + (node.getAttribute('data-lang') || '') + '\n' + node.textContent.replace(/\n$/, '') + '\n```\n\n';
      case 'HR': return '\n\n---\n\n';
      case 'BLOCKQUOTE':
        return '\n\n' + blockOrInline(node.cloneNode(true), depth).trim().split('\n').map(function (l) { return '> ' + l; }).join('\n') + '\n\n';
      case 'UL': case 'OL': return '\n\n' + listToMd(node, 0) + '\n';
      case 'TABLE': return tableToMd(node);
      // A figure keeps its picture and puts the caption on its own, italic line; running the two
      // together would turn the caption into part of the image line on re-import.
      case 'FIGURE':
        var fig = '';
        Array.prototype.forEach.call(node.children, function (c) {
          if (c.nodeName === 'FIGCAPTION') fig += '\n\n*' + inlineMd(c).trim() + '*';
          else fig += '\n\n' + inlineMd(c);
        });
        return fig + '\n\n';
      case 'SCRIPT': case 'STYLE': return '';
      default: return inlineMd(node);
    }
  }

  /** HTML -> Markdown string. Pass the editable root. */
  function toMarkdown(root) {
    var notes = [];
    mdNotes = notes;
    var out = '';
    try {
      out = Array.prototype.map.call(root.childNodes, function (c) { return blockOrInline(c, 0); }).join('');
    } finally {
      mdNotes = null;
    }
    if (notes.length) {
      var defs = notes.map(function (text, idx) {
        var lines = String(text).replace(/\r\n?/g, '\n').split('\n');
        return '[^' + (idx + 1) + ']: ' + lines[0] + lines.slice(1).map(function (line) { return '\n    ' + line; }).join('');
      }).join('\n\n');
      out = out.replace(/\s+$/, '') + '\n\n' + defs + '\n';
    }
    return out.replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  return { toHtml: toHtml, toMarkdown: toMarkdown, inline: inline, escapeHtml: escapeHtml };
});
