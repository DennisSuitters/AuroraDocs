/* Plugin: Markdown import and export. Converts the document to Markdown, or
 * replaces it with Markdown text. Covers the common subset: headings, paragraphs,
 * bold, italic, strikethrough (~~text~~ or --text--), inline code, code blocks, links, bare URLs,
 * task lists, footnotes, images, bullet
 * and numbered lists, blockquotes and horizontal rules.
 *
 * Imported HTML goes through the editor's sanitizer before it is inserted, so a
 * Markdown file cannot inject script or unsafe links.
 *
 * YAML front matter with slug, excerpt, canonical, image or tags fields is applied to the
 * Content metadata plugin on import and written back on export when that plugin is loaded.
 * A fenced math block (```math) becomes a real equation when the math plugin is loaded, and
 * stays readable text without it. A typed footnote definition converts matching references.
 *
 * Options: {onExport: fn(markdown)}
 * Also exposes api.toMarkdown(), api.fromMarkdown(md), api.importMarkdown(md).
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { mdTitle: 'Markdown', mdExport: 'Export Markdown', mdImport: 'Import Markdown',
          mdImportHint: 'Paste Markdown below. It replaces the current content.',
          mdDone: 'Markdown imported.', mdExported: 'Markdown copied to the clipboard.',
          mdApply: 'Import', mdCancel: 'Cancel',
          mdRef: 'Markdown syntax', mdRefTitle: 'Markdown syntax reference',
          mdRefHint: 'Type the Markdown in the first column. The second column shows what it becomes. Bold, italic, strikethrough and code convert as you type the closing marker. Some elements convert on Enter; others when the block is complete.',
          mdRefType: 'You type', mdRefGet: 'You get', mdRefLive: 'Converts', mdRefLiveYes: 'On Enter', mdRefLiveInline: 'As you type', mdRefLiveBlock: 'When complete', mdRefLiveNo: 'Not converted',
          mdRefLimits: 'Limits', mdRefLimitsList: 'Footnotes convert on import, export and when a definition line ends. Task boxes can be ticked in the editor. HTML tags are shown as text unless HTML is allowed.',
          mdRefClose: 'Close' },
    de: {
      mdTitle: 'Markdown',
      mdExport: 'Markdown exportieren',
      mdImport: 'Markdown importieren',
      mdImportHint: 'Fügen Sie unten Markdown ein. Der aktuelle Inhalt wird ersetzt.',
      mdDone: 'Markdown importiert.',
      mdExported: 'Markdown in die Zwischenablage kopiert.',
      mdApply: 'Importieren',
      mdCancel: 'Abbrechen',
      mdRef: 'Markdown-Syntax',
      mdRefTitle: 'Markdown-Syntax-Übersicht',
      mdRefHint: 'Geben Sie das Markdown in der ersten Spalte ein. Die zweite Spalte zeigt, was daraus wird. Fett, kursiv, durchgestrichen und Code werden umgewandelt, sobald Sie das schließende Zeichen tippen. Manche Elemente werden mit Enter umgewandelt, andere, sobald der Block vollständig ist.',
      mdRefType: 'Sie tippen', mdRefGet: 'Sie erhalten', mdRefLive: 'Umwandlung', mdRefLiveYes: 'Mit Enter', mdRefLiveInline: 'Beim Tippen', mdRefLiveBlock: 'Wenn vollständig', mdRefLiveNo: 'Nicht umgewandelt',
      mdRefLimits: 'Einschränkungen', mdRefLimitsList: 'Fußnoten werden beim Import, Export und beim Abschluss einer Definitionszeile umgewandelt. Aufgabenkästchen lassen sich im Editor anklicken. HTML-Tags werden als Text angezeigt, sofern HTML nicht erlaubt ist.',
      mdRefClose: 'Schließen'
    }
  };

  var core = window.AuroraMarkdown;

  /** Renders fenced math with the math plugin when it is loaded; otherwise keeps safe text. */
  function decorateMath(html) {
    if (typeof document === 'undefined' || !window.AuroraDocs || !AuroraDocs.math
        || typeof AuroraDocs.math.render !== 'function') return html;
    var tpl = document.createElement('template');
    AuroraDocs.setHTML(tpl, html);
    Array.prototype.forEach.call(tpl.content.querySelectorAll('span.math[title]'), function (el) {
      var tex = el.getAttribute('title') || '';
      try { AuroraDocs.setHTML(el, AuroraDocs.math.render(tex)); } catch (e) { /* keep the source text */ }
    });
    return tpl.innerHTML;
  }

  function fromMarkdown(md, opts) { return decorateMath(core.toHtml(md, opts)); }
  function toMarkdown(root) { return core.toMarkdown(root); }

  /** Splits a leading YAML front matter block into simple key/value data and the body. */
  function splitFrontMatter(md) {
    var text = String(md || '').replace(/\r\n?/g, '\n');
    var m = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(text);
    if (!m) return { body: text, data: null };
    var data = {}, current = null;
    function scalar(v) {
      v = String(v == null ? '' : v).trim();
      if (/^"[\s\S]*"$/.test(v)) { try { return JSON.parse(v); } catch (e) { return v.slice(1, -1); } }
      if (/^'[\s\S]*'$/.test(v)) return v.slice(1, -1).replace(/''/g, "'");
      return v;
    }
    m[1].split('\n').forEach(function (line) {
      if (!line.trim() || /^\s*#/.test(line)) return;
      var item = /^\s*-\s+(.*)$/.exec(line);
      if (item && current) {
        if (!Array.isArray(data[current])) data[current] = [];
        data[current].push(scalar(item[1]));
        return;
      }
      var pair = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line);
      if (!pair) { current = null; return; }
      current = pair[1];
      var val = pair[2].trim();
      if (!val) data[current] = [];
      else if (/^\[(.*)\]$/.test(val)) {
        data[current] = val.slice(1, -1).split(',').map(scalar).filter(function (x) { return x !== ''; });
      } else data[current] = scalar(val);
    });
    return { body: text.slice(m[0].length), data: data };
  }

  function frontMeta(data) {
    var out = {};
    function pick() {
      for (var i = 0; i < arguments.length; i++) {
        if (Object.prototype.hasOwnProperty.call(data, arguments[i]) && data[arguments[i]] != null) return data[arguments[i]];
      }
      return undefined;
    }
    var slug = pick('slug');
    if (slug != null && String(slug).trim()) out.slug = String(slug).trim().toLowerCase();
    var excerpt = pick('excerpt', 'description', 'summary');
    if (excerpt != null && String(excerpt).trim()) out.excerpt = String(excerpt).trim();
    var canonical = pick('canonical', 'canonicalUrl', 'url');
    if (canonical != null && String(canonical).trim()) out.canonical = String(canonical).trim();
    var social = pick('socialImage', 'social_image', 'image', 'og_image');
    if (social != null && String(social).trim()) out.socialImage = String(social).trim();
    var tags = pick('tags', 'categories');
    if (tags != null) {
      if (Array.isArray(tags)) out.tags = tags.map(function (x) { return String(x); });
      else if (String(tags).trim()) out.tags = String(tags).split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    }
    return out;
  }

  function metaFrontMatter(api) {
    if (!api || typeof api.get !== 'function') return '';
    var meta = api.get() || {}, lines = [];
    function add(key, value) { if (value) lines.push(key + ': ' + JSON.stringify(String(value))); }
    add('slug', meta.slug); add('excerpt', meta.excerpt);
    add('canonical', meta.canonical); add('socialImage', meta.socialImage);
    if (Array.isArray(meta.tags) && meta.tags.length) {
      lines.push('tags: [' + meta.tags.map(function (tag) { return JSON.stringify(String(tag)); }).join(', ') + ']');
    }
    return lines.length ? '---\n' + lines.join('\n') + '\n---\n\n' : '';
  }

  // ---------- Live conversion on Enter ----------
  // Only a line that completes a construct is converted, so typing mid-line is never touched.
  // The trigger set is deliberately small: a heading, a rule, a table row, a closed fence, or a blank bullet.
  function completeBlockText(text, opts) {
    var t = text.replace(/\u200B/g, '');
    if (/^ {0,3}#{1,6}\s+\S/.test(t)) return 'heading';
    if (/^ {0,3}([-*_])(\s*\1){2,}\s*$/.test(t)) return 'rule';
    if (/^\s*\|.*\|\s*$/.test(t) && t.indexOf('|', 1) !== -1) return 'table';
    if (/^\s*```\s*$/.test(t)) return 'fence-close';
    // A blank line ends a list. So does an empty bullet (`- ` with no text): Enter on it means
    // "I am done", so the list converts. Enter on an item with text starts the next item instead.
    if (opts && opts.listEnd && (/^\s*$/.test(t) || /^\s*(?:[-*+]|\d+[.)])\s*$/.test(t))) return 'list-end';
    // A line that is one whole link, image, quote or bare URL converts on Enter. The whole line must be
    // the construct, so a sentence that merely contains a link stays as typed.
    if (/^\s*>\s+\S/.test(t)) return 'inline-line';
    if (/^\s*\[[^\]\n]+\]\((?:[^()\s]|\([^()\s]*\))+\)\s*$/.test(t)) return 'inline-line';
    if (/^\s*!\[[^\]\n]*\]\((?:[^()\s]|\([^()\s]*\))+\)\s*$/.test(t)) return 'inline-line';
    if (/^\s*https?:\/\/\S+\s*$/.test(t)) return 'inline-line';
    // A line that is one complete element (<div ...>text</div>), or a lone void tag such as <hr>.
    if (opts && opts.allowHtml && (/^\s*<([a-zA-Z][a-zA-Z0-9-]*)(\s[^<>]*)?>[^<]*<\/\1\s*>\s*$/.test(t) || /^\s*<(hr|br|img)(\s[^<>]*)?\/?>\s*$/i.test(t))) return 'html';
    return null;
  }

  // Live inline conversion. When a closing marker is typed (** * _ ~~ `), the text it closes is converted
  // to bold, italic, underscore emphasis, strikethrough or code, with the caret kept after it. Only the
  // text node in the current paragraph is changed. Undo restores the typed text.
  var INLINE_RULES = [
    { re: /\*\*([^*\n]+?)\*\*$/, tag: 'strong' },
    { re: /~~([^~\n]+?)~~$/, tag: 'del' },
    { re: /(^|[^\w-])--(?=\S)([^\n]*?\S)--$/, tag: 'del', group: 2, lead: 1 },
    { re: /`([^`\n]+?)`$/, tag: 'code' },
    // A marker that is backslash-escaped (\*) is literal, so the lead character must not be a backslash.
    { re: /(^|[^*\w\\])\*([^*\n]+?)\*$/, tag: 'em', group: 2, lead: 1 }
  ];
  function enableInlineLive(ed) {
    ed.editable.addEventListener('input', function (e) {
      if (e.inputType !== 'insertText' || !e.data) return;
      if (ed.mode !== 'wysiwyg') return;
      if (e.data !== '*' && e.data !== '~' && e.data !== '`' && e.data !== '-') return;
      var r = ed._currentRange();
      if (!r || !r.collapsed) return;
      var node = r.startContainer;
      if (node.nodeType !== 3) return;
      var block = node.parentNode;
      while (block && block !== ed.editable && !/^(P|DIV|H[1-6]|LI|BLOCKQUOTE|TD|TH)$/.test(block.nodeName)) block = block.parentNode;
      if (!block || block === ed.editable || block.closest('pre,code')) return;
      // Only convert when the caret is at the end of the typed text, so nothing after it is disturbed.
      if (node.textContent.length !== r.startOffset) return;
      var before = node.textContent.slice(0, r.startOffset);
      for (var i = 0; i < INLINE_RULES.length; i++) {
        var rule = INLINE_RULES[i];
        var m = rule.re.exec(before);
        if (!m) continue;
        var inner = m[rule.group || 1];
        var lead = rule.lead ? m[rule.lead] : '';
        var start = m.index + lead.length;
        // Do not convert an empty marker pair such as "**" or a lone marker.
        if (!inner || /^\s|\s$/.test(inner)) continue;
        var el = document.createElement(rule.tag);
        el.textContent = inner;
        var pre = node.textContent.slice(0, start);
        ed._pushHistory();
        var parent = node.parentNode;
        var after = document.createTextNode('\u200B');
        var before2 = document.createTextNode(pre);
        parent.replaceChild(after, node);
        parent.insertBefore(el, after);
        parent.insertBefore(before2, el);
        if (!before2.textContent) parent.removeChild(before2);
        var caret = document.createRange();
        caret.setStart(after, 1);
        caret.collapse(true);
        ed._setSelectionRange(caret);
        ed.afterEdit();
        return;
      }
    });
  }

  // Clicking a task box ticks or unticks it. The change is a normal edit, so it marks the document dirty.
  function enableTaskToggle(ed) {
    ed.editable.addEventListener('click', function (e) {
      var box = e.target;
      if (!box || !box.classList || !box.classList.contains('task-box')) return;
      var li = box.parentNode;
      if (!li || li.nodeName !== 'LI') return;
      ed._pushHistory();
      li.classList.toggle('task-done');
      ed.afterEdit();
    });
  }

  function enableLiveConvert(ed, opts) {
    ed.editable.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (ed.mode !== 'wysiwyg') return;
      var r = ed._currentRange();
      if (!r || !r.collapsed) return;

      // The block the caret is in (a paragraph, heading, list item, table cell or code block).
      var block = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
      while (block && block !== ed.editable && !/^(P|DIV|H[1-6]|LI|PRE|BLOCKQUOTE)$/.test(block.nodeName)) block = block.parentNode;
      if (!block || block === ed.editable) return;
      if (block.nodeName === 'PRE' || block.closest('pre')) return; // code is never converted

      // Text of the block up to the caret, as typed.
      var before = document.createRange();
      before.selectNodeContents(block);
      before.setEnd(r.startContainer, r.startOffset);
      // Only convert when the caret is at the end of the block. Enter in the middle of a line
      // must keep its normal behaviour, or the text after the caret would be left behind.
      var after = document.createRange();
      after.setStart(r.startContainer, r.startOffset);
      after.setEnd(block, block.childNodes.length);
      if (after.toString().replace(/\u200B/g, '').length > 0) return;
      var typed = before.toString().replace(/\u200B/g, '');

      // A completed footnote definition links the plain-text references that already use its
      // label and builds the notes list, using the same converter as import and export.
      var noteDef = /^\[\^([^\]\s]+)\]:\s+\S/.exec(typed);
      if (noteDef && block.nodeName === 'P') {
        var noteLabel = noteDef[1];
        var refToken = new RegExp('\\[\\^' + noteLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\]');
        var topBlocks = Array.prototype.slice.call(ed.editable.children);
        var noteRefs = topBlocks.filter(function (node) {
          if (node === block) return false;
          if (!/^(P|DIV|H[1-6]|BLOCKQUOTE)$/.test(node.nodeName)) return false;
          var txt = node.textContent.replace(/\u200B/g, '').trim();
          return !/^\[\^[^\]\s]+\]:/.test(txt) && refToken.test(txt);
        });
        if (noteRefs.length) {
          e.preventDefault();
          ed._pushHistory();
          var usedLabels = {};
          noteRefs.forEach(function (node) {
            var rx = /\[\^([^\]\s]+)\]/g, hit;
            while ((hit = rx.exec(node.textContent.replace(/\u200B/g, '')))) usedLabels[hit[1]] = true;
          });
          var defLines = [typed], removeDefs = [block];
          topBlocks.forEach(function (node) {
            if (node === block) return;
            var txt = node.textContent.replace(/\u200B/g, '').trim();
            var dm = /^\[\^([^\]\s]+)\]:/.exec(txt);
            if (dm && usedLabels[dm[1]]) { defLines.push(txt); removeDefs.push(node); }
          });
          var md = noteRefs.map(function (node) { return node.textContent.replace(/\u200B/g, ''); }).join('\n\n')
            + '\n\n' + defLines.join('\n');
          var noteHtml = fromMarkdown(md, opts);
          var noteTpl = document.createElement('template');
          AuroraDocs.setHTML(noteTpl, ed.sanitize(noteHtml));
          var noteFrag = noteTpl.content;
          var noteLast = noteFrag.lastChild;
          var anchor = noteRefs[0];
          anchor.parentNode.replaceChild(noteFrag, anchor);
          noteRefs.slice(1).forEach(function (node) { if (node.parentNode) node.parentNode.removeChild(node); });
          removeDefs.forEach(function (node) { if (node.parentNode) node.parentNode.removeChild(node); });
          var afterNote = document.createElement('p');
          afterNote.appendChild(document.createElement('br'));
          if (noteLast && noteLast.parentNode) noteLast.parentNode.insertBefore(afterNote, noteLast.nextSibling);
          else ed.editable.appendChild(afterNote);
          var noteCaret = document.createRange();
          noteCaret.setStart(afterNote, 0);
          noteCaret.collapse(true);
          ed._setSelectionRange(noteCaret);
          ed.afterEdit();
          return;
        }
      }

      // Enter on a list item with text starts the next item: a new line that begins with the
      // same bullet, with the caret after it. The list stays open until an empty bullet or a blank line.
      var item = /^(\s*)([-*+]|\d+[.)])\s+\S/.exec(typed);
      if (item && block.nodeName === 'P') {
        var bullet = /^\d/.test(item[2]) ? (parseInt(item[2], 10) + 1) + item[2].slice(String(parseInt(item[2], 10)).length) : item[2];
        e.preventDefault();
        ed._pushHistory();
        var next = document.createElement('p');
        // A non-breaking space after the bullet: a normal trailing space collapses when the next
        // character is typed, so "- " would become "-two". It is still a space in the Markdown.
        next.textContent = item[1] + bullet + '\u00A0';
        block.parentNode.insertBefore(next, block.nextSibling);
        var caretNext = document.createRange();
        caretNext.setStart(next.firstChild, next.firstChild.length);
        caretNext.collapse(true);
        ed._setSelectionRange(caretNext);
        ed.afterEdit();
        return;
      }
      var kind = completeBlockText(typed, Object.assign({}, opts, { listEnd: true }));
      if (!kind) return;

      var html = null;
      if (kind === 'heading' || kind === 'rule' || kind === 'inline-line') {
        html = fromMarkdown(typed, opts);
      } else if (kind === 'html') {
        // A single HTML block line. Without allowHtml the line stays text, so this branch only runs when enabled.
        html = fromMarkdown(typed, opts);
      } else if (kind === 'list-end') {
        // The list ends on an empty line. Convert the run of list items above the caret, nested by indentation.
        var LIST = /^\s*(?:[-*+]|\d+[.)])\s+\S/;
        var items = [];
        var pv = block.previousElementSibling;
        while (pv && pv.nodeName === 'P' && LIST.test(pv.textContent.replace(/\u200B/g, ''))) {
          items.unshift(pv);
          pv = pv.previousElementSibling;
        }
        if (!items.length) return;
        // Typed indentation comes back as alternating non-breaking and normal spaces. Treat a
        // non-breaking space as a normal one so an indented "- item" nests under its parent.
        // A list item keeps only its text. Drop a bullet typed twice ("- - item") so the converter sees one marker.
        var itemLines = items.map(function (n) {
          return n.textContent.replace(/\u200B/g, '').replace(/\u00A0/g, ' ').replace(/^(\s*)(?:[-*+]|\d+[.)])\s+(?=(?:[-*+]|\d+[.)])\s)/, '$1');
        });
        html = fromMarkdown(itemLines.join('\n'), opts);
        // The converted list replaces the items. Keep the first item as the anchor for the swap below,
        // and remove only the rest. The swap then removes the anchor with replaceChild.
        block = items[0];
        items.slice(1).forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
        // An empty bullet under the caret is the Enter that ends the list. It is not part of the
        // converted list, so remove its line as well.
        if (/^\s*(?:[-*+]|\d+[.)])\s*$/.test(typed) && r.startContainer && block !== r.startContainer) {
          var emptyLine = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
          while (emptyLine && emptyLine.parentNode !== ed.editable) emptyLine = emptyLine.parentNode;
          if (emptyLine && emptyLine !== items[0] && emptyLine.parentNode) emptyLine.parentNode.removeChild(emptyLine);
        }
      } else if (kind === 'fence-close') {
        // Convert the code block the closing fence completes: the lines above it, back to the opening fence.
        var fence = [block];
        var fp = block.previousElementSibling;
        var opened = false;
        while (fp && fp.nodeName === 'P') {
          var ft = fp.textContent.replace(/\u200B/g, '');
          fence.unshift(fp);
          if (/^\s*```/.test(ft)) { opened = true; break; }
          fp = fp.previousElementSibling;
        }
        if (!opened || fence.length < 2) return;
        var fenceLines = fence.map(function (n, idx) {
          return idx === fence.length - 1 ? typed : n.textContent.replace(/\u200B/g, '');
        });
        html = fromMarkdown(fenceLines.join('\n'), opts);
        block = fence[0];
        fence.slice(1).forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
      } else if (kind === 'table') {
        // Convert the whole pipe table the caret is in. The rows are the consecutive
        // paragraphs above and including this one, and the table must have a separator row.
        // Collect the header, separator and body rows as typed paragraphs above the caret.
        var rows = [block];
        var prev = block.previousElementSibling;
        while (prev && prev.nodeName === 'P' && /^\s*\|.*\|\s*$/.test(prev.textContent.replace(/\u200B/g, ''))) {
          rows.unshift(prev);
          prev = prev.previousElementSibling;
        }
        // Need a header and a separator row. The separator row must be the second row.
        if (rows.length < 3) return;
        var sepRow = rows[1].textContent.replace(/\u200B/g, '');
        if (!/^\s*\|?\s*:?-{3,}/.test(sepRow) || !/\|/.test(sepRow)) return;
        // Use the text of each row as typed, not the caret's partial line.
        var lines = rows.map(function (n, idx) {
          return idx === rows.length - 1 ? typed : n.textContent.replace(/\u200B/g, '');
        });
        html = fromMarkdown(lines.join('\n'), opts);
        // Remove every row of the group; the converted table goes where the first row was.
        block = rows[0];
        rows.slice(1).forEach(function (row) { if (row.parentNode) row.parentNode.removeChild(row); });
      } else {
        return;
      }
      if (html === null) return;

      e.preventDefault();
      ed._pushHistory();
      var tpl = document.createElement('template');
      AuroraDocs.setHTML(tpl, ed.sanitize(html));
      var frag = tpl.content;
      var lastNode = frag.lastChild;
      block.parentNode.replaceChild(frag, block);

      // The caret goes into a new paragraph after the converted block, so the user can keep typing.
      var p = document.createElement('p');
      p.appendChild(document.createElement('br'));
      if (lastNode && lastNode.parentNode) lastNode.parentNode.insertBefore(p, lastNode.nextSibling);
      else ed.editable.appendChild(p);
      var caret = document.createRange();
      caret.setStart(p, 0);
      caret.collapse(true);
      ed._setSelectionRange(caret);
      ed.afterEdit();
    });
  }

  // The reference lists each element with an example. The "you get" column is produced by the
  // converter when the dialog opens, so it always matches the code. "live" says how the element
  // is converted while typing: 'enter' (on Enter), 'block' (when the block is complete), or null.
  var REFERENCE = [
    { md: '# Title', name: 'heading', live: 'enter' },
    { md: '---', name: 'rule', live: 'enter' },
    { md: '**bold**', name: 'bold', live: 'inline' },
    { md: '*italic*', name: 'italic', live: 'inline' },
    { md: '~~strike~~ or --strike--', name: 'strikethrough', live: 'inline' },
    { md: '`code`', name: 'inline code', live: 'inline' },
    { md: '[link](https://example.com)', name: 'link', live: 'enter' },
    { md: 'https://example.com', name: 'bare URL', live: 'enter' },
    { md: '![alt text](https://example.com/image.png)', name: 'image', live: 'enter' },
    { md: '> quote', name: 'blockquote', live: 'enter' },
    { md: '- item one\n- item two', name: 'bullet list', live: 'enter' },
    { md: '- [ ] todo\n- [x] done', name: 'task list (converts when the list ends)', live: 'enter' },
    { md: 'Text[^1]\n\n[^1]: A note.', name: 'footnote (converts when the definition line ends)', live: 'enter' },
    { md: '1. first\n2. second', name: 'numbered list', live: 'enter' },
    { md: '- outer\n    - inner', name: 'nested list (four spaces)', live: 'enter' },
    { md: '| Name | Qty |\n|:--|--:|\n| Pen | 2 |', name: 'table with alignment', live: 'block' },
    { md: '```js\nlet a = 1;\n```', name: 'code block with language', live: 'block' },
    { md: 'Use \\*stars\\* here', name: 'escaped character', live: null }
  ];

  function refRow(ed, item) {
    var tr = AuroraDocs.make('tr');
    var typed = AuroraDocs.make('td', null, [AuroraDocs.make('pre', { class: 'aurora-md-ref-src', text: item.md })]);
    var got = AuroraDocs.make('td');
    // The converter's output, sanitized as an insertion would be. Shown in a box, not the editor.
    var html = fromMarkdown(item.md, {});
    var box = AuroraDocs.make('div', { class: 'aurora-md-ref-out' });
    AuroraDocs.setHTML(box, ed.sanitize(html));
    got.appendChild(box);
    var liveText = item.live === 'enter' ? ed.t('mdRefLiveYes') : item.live === 'inline' ? ed.t('mdRefLiveInline') : item.live === 'block' ? ed.t('mdRefLiveBlock') : ed.t('mdRefLiveNo');
    var live = AuroraDocs.make('td', { text: liveText });
    tr.appendChild(typed); tr.appendChild(got); tr.appendChild(live);
    return tr;
  }

  function openReference(ed) {
    ed.registerModal('markdown-ref', function (dlg) {
      var hint = AuroraDocs.make('p', { text: ed.t('mdRefHint') });
      dlg.body.appendChild(hint);
      var head = AuroraDocs.make('tr', null, [
        AuroraDocs.make('th', { scope: 'col', text: ed.t('mdRefType') }),
        AuroraDocs.make('th', { scope: 'col', text: ed.t('mdRefGet') }),
        AuroraDocs.make('th', { scope: 'col', text: ed.t('mdRefLive') })
      ]);
      var rows = REFERENCE.map(function (item) { return refRow(ed, item); });
      var table = AuroraDocs.make('table', { class: 'aurora-md-ref' }, [
        AuroraDocs.make('thead', null, [head]),
        AuroraDocs.make('tbody', null, rows)
      ]);
      dlg.body.appendChild(table);
      var lim = AuroraDocs.make('p', { class: 'aurora-md-ref-limits' }, [
        AuroraDocs.make('strong', { text: ed.t('mdRefLimits') + ': ' }),
        document.createTextNode(ed.t('mdRefLimitsList'))
      ]);
      dlg.body.appendChild(lim);
      var close = AuroraDocs.dialog.button('primary', ed.t('mdRefClose'));
      close.addEventListener('click', dlg.close);
      dlg.foot.appendChild(close);
      setTimeout(function () { close.focus(); }, 0);
    });
    ed.openModal('markdown-ref', { title: 'mdRefTitle' });
  }

  AuroraDocs.registerPlugin({
    name: 'markdown',
    displayName: 'Markdown',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ onExport: null, liveConvert: true, allowHtml: false }, opts || {});
      if (cfg.liveConvert) { enableLiveConvert(ed, { allowHtml: cfg.allowHtml }); enableInlineLive(ed); }
      enableTaskToggle(ed);

      // Export the document as the current profile writes it, not the live DOM: email loses its
      // classes and players, plain is text, and both match what save() would have stored.
      function profileRoot() {
        var probe = document.createElement('div');
        AuroraDocs.setHTML(probe, ed.getHTML());
        return probe;
      }
      function contentMetaApi() {
        try { return ed.getPlugin && ed.getPlugin('content-meta'); } catch (e) { return null; }
      }
      /** Applies front matter metadata when content-meta is loaded; otherwise keeps the text. */
      function applyFrontMatter(md) {
        var split = splitFrontMatter(md);
        if (!split.data) return md;
        var api = contentMetaApi();
        if (!api) return md;
        var mapped = frontMeta(split.data);
        if (!Object.keys(mapped).length) return md;
        var current = typeof api.get === 'function' ? api.get() : null;
        var merged = Object.assign({}, current || {}, mapped);
        if (typeof api.set === 'function') {
          if (!api.set(merged)) return md;
        } else {
          try { ed.setData('cms.meta', merged); } catch (e) { return md; }
        }
        return split.body;
      }
      function exportMarkdown() {
        return metaFrontMatter(contentMetaApi()) + toMarkdown(profileRoot());
      }
      function exportMd() {
        var md = exportMarkdown();
        if (typeof cfg.onExport === 'function') cfg.onExport.call(ed, md);
        ed.emit('markdown:export', { markdown: md, markup: ed.markup });
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(md).then(function () { ed.notify(ed.t('mdExported'), 'info'); }, function () {});
        }
        return md;
      }

      function importMd(md) {
        ed._pushHistory();
        var body = applyFrontMatter(md);
        var html = fromMarkdown(body, { allowHtml: cfg.allowHtml });
        ed.setHTML(html);
        ed.afterEdit();
        ed.notify(ed.t('mdDone'), 'info');
      }

      ed.registerModal('markdown', function (dlg) {
        var hint = document.createElement('p');
        hint.textContent = ed.t('mdImportHint');
        var field = document.createElement('textarea');
        field.rows = 10;
        field.className = 'aurora-md-field';
        field.setAttribute('aria-label', ed.t('mdImport'));
        dlg.body.appendChild(hint);
        dlg.body.appendChild(field);
        // The import dialog's cancel button keeps its own label, so the pair is built by hand.
        var cancel = AuroraDocs.dialog.button('secondary', ed.t('mdCancel'));
        cancel.addEventListener('click', dlg.close);
        var apply = AuroraDocs.dialog.button('primary', ed.t('mdApply'));
        apply.addEventListener('click', function () {
          var md = field.value;
          if (!md.trim()) { field.focus(); return; }
          dlg.close();
          importMd(md);
        });
        dlg.foot.appendChild(cancel); dlg.foot.appendChild(apply);
        setTimeout(function () { field.focus(); }, 0);
      });

      ed.addCommand({
        name: 'markdown', group: 'view', type: 'popover', label: 'mdTitle',
        popover: function () {
          var wrap = AuroraDocs.make('div', { class: 'aurora-palette-title-wrap' });
          wrap.appendChild(ed._listPopover([
            { label: ed.t('mdExport'), value: 'export' },
            { label: ed.t('mdImport'), value: 'import' },
            { label: ed.t('mdRef'), value: 'reference' }
          ], function (v) {
            if (v === 'export') exportMd();
            else if (v === 'reference') openReference(ed);
            else ed.openModal('markdown', { title: 'mdImport' });
          }));
          return wrap;
        }
      });

      return {
        toMarkdown: exportMarkdown,
        fromMarkdown: fromMarkdown,
        importMarkdown: importMd
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);
