/* Plugin: paste from Word, Google Docs, LibreOffice and OpenOffice.
 * On paste of Office HTML, a modal lets the user choose what to keep (headings,
 * lists, tables, inline styles, links, images) and how images are imported:
 * as data URIs (embedded) or kept as references to the original sources.
 * Output is plain HTML5 that then goes through the sanitiser.
 *
 * Word tracked changes (ins/del elements, w:insText/w:delText runs and mso-element:ins/del
 * spans) stay as safe inline <ins>/<del> marks, with the docx-ins/docx-del classes and author in
 * title so Word round trips keep them and the track-changes plugin sees them. Word field codes
 * keep their result text (a HYPERLINK field result becomes a safe link), and Word list
 * paragraphs become nested <ol>/<ul> lists from the @list rules in the pasted <style> block.
 * Word comment references and mso-element:comment bodies become span.docx-comment anchors with
 * the note text in title. When the comments plugin is loaded, Insert hands those anchors to its
 * add() API; otherwise the safe titled span remains. Anchors or bodies that cannot be matched
 * are left out; no script or network is used.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { officeTitle: 'Paste from Office', officeDetected: 'Detected {app} content',
      officeOpts: 'Conversion options', keepHeadings: 'Headings', keepLists: 'Lists',
      keepTables: 'Tables', keepStyles: 'Inline styles (bold, colour, size)', keepLinks: 'Links',
      keepImages: 'Images', imgMode: 'Image import', imgData: 'Embed as data URI',
      imgRef: 'Keep as references (external URL / file path)', imgSkip: 'Skip images',
      stripFonts: 'Remove font-family declarations', previewLabel: 'Preview',
      pasteConverted: 'Pasted and converted', pasteNothing: 'Nothing to paste' },
    de: {
      officeTitle: 'Aus Office einfügen',
      officeDetected: 'Inhalt aus {app} erkannt',
      officeOpts: 'Konvertierungsoptionen',
      keepHeadings: 'Überschriften',
      keepLists: 'Listen',
      keepTables: 'Tabellen',
      keepStyles: 'Inline-Formate (fett, Farbe, Größe)',
      keepLinks: 'Links',
      keepImages: 'Bilder',
      imgMode: 'Bildimport',
      imgData: 'Als Data-URI einbetten',
      imgRef: 'Als Verweise behalten (externe URL / Dateipfad)',
      imgSkip: 'Bilder überspringen',
      stripFonts: 'Schriftfamilien-Angaben entfernen',
      previewLabel: 'Vorschau',
      pasteConverted: 'Eingefügt und konvertiert',
      pasteNothing: 'Nichts zum Einfügen'
    }
  };

  function detectApp(html) {
    if (/urn:schemas-microsoft-com:office:word|ProgId content="Word\.Document"|class="?Mso/i.test(html)) return 'Microsoft Word';
    if (/docs-internal-guid|id="docs-internal-guid/i.test(html)) return 'Google Docs';
    if (/LibreOffice|OpenOffice|sdfootnote|sdfield/i.test(html)) return 'LibreOffice/OpenOffice';
    return null;
  }

  function addClass(el, name) {
    var list = String(el.getAttribute('class') || '').split(/\s+/).filter(Boolean);
    if (list.indexOf(name) < 0) list.push(name);
    el.setAttribute('class', list.join(' '));
  }

  function wordStyleValue(el, prop) {
    var style = String(el.getAttribute('style') || '');
    var re = new RegExp('(?:^|;)\\s*' + prop + '\\s*:\\s*([^;]+)', 'i');
    var m = re.exec(style);
    return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
  }

  function hasWordStyle(el, prop, value) {
    var raw = String(el.getAttribute('style') || '');
    return new RegExp('(?:^|;)\\s*' + prop + '\\s*:\\s*' + value + '\\s*(?:;|$)', 'i').test(raw);
  }

  /** Comment notes from Word's mso-element:comment blocks, in document order. */
  function wordComments(root) {
    var bodies = [];
    Array.prototype.slice.call(root.querySelectorAll('[style]')).forEach(function (el) {
      if (!hasWordStyle(el, 'mso-element', 'comment')) return;
      if (bodies.some(function (b) { return b.el.contains(el); })) return;
      var authorEl = el.querySelector('[style*="mso-comment-author"]');
      var author = authorEl ? wordStyleValue(authorEl, 'mso-comment-author') : '';
      if (!author && authorEl) author = String(authorEl.textContent || '').trim();
      var parts = [];
      Array.prototype.slice.call(el.querySelectorAll('p')).forEach(function (p) {
        if (authorEl && (p === authorEl || authorEl.contains(p))) return;
        var text = String(p.textContent || '').replace(/\s+/g, ' ').trim();
        if (text) parts.push(text);
      });
      if (!parts.length) {
        var clone = el.cloneNode(true);
        Array.prototype.slice.call(clone.querySelectorAll('[style*="mso-comment-author"],[style*="mso-comment-date"]')).forEach(function (n) {
          if (n.parentNode) n.parentNode.removeChild(n);
        });
        var fallback = String(clone.textContent || '').replace(/\s+/g, ' ').trim();
        if (fallback) parts.push(fallback);
      }
      var text = parts.join(' ').replace(/\s+/g, ' ').trim();
      if (author && text.indexOf(author + ':') === 0) text = text.slice(author.length + 1).trim();
      var holder = /_com_\d+/.test(el.id || '') ? el : el.querySelector('[id^="_com_"]');
      var num = holder ? (/(\d+)\s*$/.exec(holder.id) || [])[1] : '';
      if (text) bodies.push({ el: el, author: author, text: text, num: num || '', used: false });
    });
    return bodies;
  }

  /** Nearest ancestor (or self) with the given tag name, up to `root`. */
  function closestTag(node, tag, root) {
    var n = node && node.nodeType === 3 ? node.parentNode : node;
    while (n && n !== root) {
      if (n.nodeType === 1 && n.nodeName === tag) return n;
      n = n.parentNode;
    }
    return null;
  }

  /** Author metadata from an element or the nearest marked ancestor. */
  function wordAuthor(el, root) {
    var n = el;
    while (n && n !== root) {
      if (n.nodeType === 1) {
        var who = n.getAttribute('w:author') || n.getAttribute('author') ||
          n.getAttribute('data-author') || n.getAttribute('title') ||
          wordStyleValue(n, 'mso-author') || '';
        if (who) return who;
      }
      n = n.parentNode;
    }
    return '';
  }

  /** Unwraps conditional comments that carry Word field markers, drops the other ones. */
  function prepareWordHTML(html) {
    return String(html || '')
      .replace(/<!--\[if[\s\S]*?<!\[endif\]-->/gi, function (block) {
        if (/mso-element\s*:\s*field-(?:begin|separator|end)/i.test(block)) {
          return block.replace(/^<!--\[if[^\]]*\]>/i, '').replace(/<!\[endif\]-->$/i, '');
        }
        return '';
      })
      .replace(/<\?xml[\s\S]*?\?>/gi, '');
  }

  var FIELD_MARK = /mso-element\s*:\s*field-(begin|separator|end)\b/i;

  function fieldKind(el) {
    var m = FIELD_MARK.exec(el.getAttribute('style') || '');
    return m ? m[1].toLowerCase() : '';
  }

  /** Keeps only a field link target that is safe: web, mail, phone, fragment or relative path. */
  function safeFieldHref(value) {
    var s = String(value || '').replace(/\u00a0/g, ' ').trim();
    if (!s || s.length > 2000 || /[\u0000-\u001F\u007F\s"'<>]/.test(s)) return '';
    if (/^(https?:|mailto:|tel:)/i.test(s)) return s;
    if (/^[a-z][a-z0-9+.-]*:/i.test(s) || /^\/\//.test(s)) return '';
    if (/^(?:\/|\.{1,2}\/|#)/.test(s)) return s;
    if (/^[A-Za-z0-9._~\-/]+(?:\?[^#\s]*)?(?:#[^\s]*)?$/.test(s)) return s;
    return '';
  }

  /** The safe href of a HYPERLINK field instruction, or ''. */
  function hyperlinkField(instruction) {
    var s = String(instruction || '').replace(/\u00a0/g, ' ').trim();
    if (!/^HYPERLINK\b/i.test(s)) return '';
    var rest = s.replace(/^HYPERLINK\b/i, '').trim();
    var url = '';
    // A switch such as \l starts with a backslash and is not the URL itself.
    if (rest && !/^\\[A-Za-z]/.test(rest)) {
      var m = /^(?:"([^"]*)"|'([^']*)'|(\S+))/.exec(rest);
      if (m) url = m[1] != null ? m[1] : m[2] != null ? m[2] : (m[3] || '');
    }
    var anchor = /\\l\s+(?:"([^"]*)"|'([^']*)'|(\S+))/i.exec(s);
    var bookmark = anchor ? (anchor[1] != null ? anchor[1] : anchor[2] != null ? anchor[2] : anchor[3]) : '';
    if (bookmark) {
      if (!url) url = '#' + bookmark;
      else if (url.indexOf('#') < 0) url += '#' + bookmark;
    }
    return safeFieldHref(url);
  }

  /** Replaces Word field codes with their result text; a HYPERLINK result becomes a link. */
  function mapWordFields(root) {
    var marks = [];
    Array.prototype.slice.call(root.querySelectorAll('[style]')).forEach(function (el) {
      var kind = fieldKind(el);
      if (kind) marks.push({ el: el, kind: kind });
    });
    if (!marks.length) return;
    var open = [], fields = [];
    marks.forEach(function (m) {
      if (!m.el.parentNode) return;
      if (m.kind === 'begin') open.push({ begin: m.el, sep: null, end: null });
      else if (m.kind === 'separator') {
        if (open.length) open[open.length - 1].sep = m.el;
      } else if (m.kind === 'end') {
        var f = open.pop();
        if (f) { f.end = m.el; fields.push(f); }
      }
    });
    // Inner fields close first, so mapping them before outer ones keeps every range valid.
    fields.forEach(function (f) {
      var begin = f.begin, sep = f.sep, end = f.end;
      if (!begin.parentNode || !end.parentNode || !root.contains(begin) || !root.contains(end)) return;
      var instruction = '';
      if (sep && sep.parentNode) {
        try {
          var instr = document.createRange();
          instr.setStartAfter(begin);
          instr.setEndBefore(sep);
          instruction = instr.toString();
          instr.deleteContents();
        } catch (err) { instruction = ''; }
      }
      var href = hyperlinkField(instruction);
      if (href && sep && sep.parentNode) {
        try {
          var res = document.createRange();
          res.setStartAfter(sep);
          res.setEndBefore(end);
          if (res.toString().trim()) {
            var content = res.extractContents();
            var onlyAnchor = content.childNodes.length === 1 && content.firstChild.nodeName === 'A' ? content.firstChild : null;
            if (onlyAnchor) {
              if (!onlyAnchor.getAttribute('href')) onlyAnchor.setAttribute('href', href);
              res.insertNode(onlyAnchor);
            } else {
              var a = document.createElement('a');
              a.setAttribute('href', href);
              a.appendChild(content);
              res.insertNode(a);
            }
          }
        } catch (err2) { /* leave the result text as it is */ }
      }
      if (sep && sep.parentNode) sep.parentNode.removeChild(sep);
      if (begin.parentNode) begin.parentNode.removeChild(begin);
      if (end.parentNode) end.parentNode.removeChild(end);
    });
  }

  /** Map Word review marks to safe ins/del and date-free docx-comment anchors before cleanup. */
  function mapWordReview(root) {
    function makeMark(el, tag, author) {
      var mark = document.createElement(tag);
      var cls = el.getAttribute('class') || '';
      if (cls) mark.setAttribute('class', cls);
      addClass(mark, tag === 'ins' ? 'docx-ins' : 'docx-del');
      if (author) {
        mark.setAttribute('title', author);
        mark.setAttribute('data-author', author);
      }
      while (el.firstChild) mark.appendChild(el.firstChild);
      if (el.parentNode) el.parentNode.replaceChild(mark, el);
      return mark;
    }

    Array.prototype.slice.call(root.querySelectorAll('*')).forEach(function (el) {
      if (!el.parentNode) return;
      var name = String(el.nodeName || '').toLowerCase();
      // w:insText / w:delText carry only the text of a tracked run. Inside a mark they are
      // unwrapped into it; on their own they become the matching mark.
      if (name === 'w:instext' || name === 'w:deltext') {
        var want = name === 'w:instext' ? 'ins' : 'del';
        if (closestTag(el, want.toUpperCase(), root)) unwrapEl(el);
        else makeMark(el, want, wordAuthor(el, root));
        return;
      }
      var author = wordAuthor(el, root);
      if (name === 'w:ins' || hasWordStyle(el, 'mso-element', 'ins')) makeMark(el, 'ins', author);
      else if (name === 'w:del' || hasWordStyle(el, 'mso-element', 'del')) makeMark(el, 'del', author);
    });
    Array.prototype.slice.call(root.querySelectorAll('ins,del')).forEach(function (el) {
      var tag = el.nodeName.toLowerCase();
      addClass(el, tag === 'ins' ? 'docx-ins' : 'docx-del');
      var author = el.getAttribute('title') || el.getAttribute('data-author') || '';
      if (author) {
        if (!el.getAttribute('title')) el.setAttribute('title', author);
        el.setAttribute('data-author', author);
      }
    });

    var bodies = wordComments(root);
    var anchors = Array.prototype.slice.call(root.querySelectorAll('[style]')).filter(function (el) {
      return /mso-comment-(?:reference|continuation)\s*:/i.test(el.getAttribute('style') || '');
    });
    anchors.forEach(function (el) {
      if (!String(el.textContent || '').trim() && !el.querySelector('img')) return;
      var style = el.getAttribute('style') || '';
      var prop = /mso-comment-reference\s*:/i.test(style) ? 'mso-comment-reference' : 'mso-comment-continuation';
      var ref = wordStyleValue(el, prop);
      var num = (/(\d+)\s*$/.exec(ref) || [])[1] || '';
      var body = (num && bodies.filter(function (b) { return b.num === num; })[0]) ||
        bodies.filter(function (b) { return !b.used; })[0];
      if (!body || !body.text) return;
      body.used = true;
      addClass(el, 'docx-comment');
      el.setAttribute('title', (body.author ? body.author + ': ' : '') + body.text);
    });
    Array.prototype.slice.call(root.querySelectorAll('[class]')).forEach(function (el) {
      var cls = String(el.getAttribute('class') || '');
      if (/\b(?:MsoCommentReference|msocomanchor)\b/i.test(cls) && el.parentNode) el.parentNode.removeChild(el);
    });
    Array.prototype.slice.call(root.querySelectorAll('[style]')).forEach(function (el) {
      if (hasWordStyle(el, 'mso-element', 'comment') || hasWordStyle(el, 'mso-element', 'comment-list')) {
        if (el.parentNode) el.parentNode.removeChild(el);
      }
    });
  }

  function adoptComments(ed, before) {
    var api = ed.getPlugin && ed.getPlugin('comments');
    if (!api || typeof api.add !== 'function' || !ed.editable) return;
    var list = Array.prototype.slice.call(ed.editable.querySelectorAll('span.docx-comment')).filter(function (span) {
      return before.indexOf(span) < 0 && String(span.getAttribute('title') || '').trim();
    });
    if (!list.length) return;
    var sel = window.getSelection();
    var saved = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
    list.forEach(function (span) {
      if (!span.parentNode) return;
      var text = String(span.getAttribute('title') || '').trim();
      var range = document.createRange();
      range.selectNodeContents(span);
      if (range.collapsed) range.selectNode(span);
      if (sel) { sel.removeAllRanges(); sel.addRange(range); }
      var added = null;
      try { added = api.add(text); } catch (err) { added = null; }
      if (!added) return;
      var anchor = ed.editable.querySelector('#' + added);
      if (anchor && anchor !== span && span.parentNode) {
        while (span.firstChild) span.parentNode.insertBefore(span.firstChild, span);
        span.parentNode.removeChild(span);
      }
    });
    if (saved && sel) { try { sel.removeAllRanges(); sel.addRange(saved); } catch (err) { /* old range is gone */ } }
  }

  var NUMBER_FORMATS = {
    decimal: { tag: 'ol', type: '' },
    'lower-alpha': { tag: 'ol', type: 'a' },
    'upper-alpha': { tag: 'ol', type: 'A' },
    'lower-letter': { tag: 'ol', type: 'a' },
    'upper-letter': { tag: 'ol', type: 'A' },
    'lower-roman': { tag: 'ol', type: 'i' },
    'upper-roman': { tag: 'ol', type: 'I' },
    bullet: { tag: 'ul', type: '' },
    image: { tag: 'ul', type: '' },
    none: { tag: 'ul', type: '' }
  };

  /** Word's @list lN:levelK rules from <style>, keyed "lN:levelK". */
  function readListDefs(root) {
    var css = '';
    Array.prototype.slice.call(root.querySelectorAll('style')).forEach(function (s) {
      css += '\n' + (s.textContent || '');
    });
    var defs = Object.create(null);
    var re = /@list\s+(l\d+)\s*:\s*level(\d+)\s*\{([^}]*)\}/gi, m;
    while ((m = re.exec(css))) {
      var body = m[3];
      var fmt = /mso-level-number-format\s*:\s*([a-z-]+)/i.exec(body);
      var startM = /mso-level-start-at\s*:\s*(\d+)/i.exec(body);
      var name = (fmt ? fmt[1] : '').toLowerCase();
      var chosen = NUMBER_FORMATS[name] || NUMBER_FORMATS.decimal;
      defs[m[1].toLowerCase() + ':level' + m[2]] = {
        tag: chosen.tag, type: chosen.type || '', format: name || 'decimal',
        start: startM ? parseInt(startM[1], 10) : 1
      };
    }
    return defs;
  }

  function listInfo(p) {
    var style = String(p.getAttribute('style') || '');
    var m = /mso-list\s*:\s*(l\d+)\s+level(\d+)(?:\s+lfo\d+)?/i.exec(style);
    if (!m && !/MsoListParagraph/i.test(String(p.getAttribute('class') || ''))) return null;
    return {
      id: (m ? m[1] : 'l0').toLowerCase(),
      level: Math.max(1, Math.min(9, m ? parseInt(m[2], 10) : 1))
    };
  }

  /** Removes Word's visible list marker and decides the list tag and numbering type. */
  function stripListMarker(p, def) {
    var marker = '';
    var ignores = Array.prototype.slice.call(p.querySelectorAll('[style]')).filter(function (el) {
      return /mso-list\s*:\s*ignore/i.test(el.getAttribute('style') || '');
    });
    ignores.forEach(function (el) {
      marker += String(el.textContent || '');
      if (el.parentNode) el.parentNode.removeChild(el);
    });
    if (!marker) {
      // Some Word versions put the marker at the start of the first text node instead of a span.
      var first = p.firstChild;
      while (first && first.nodeType === 1 && /^(SPAN|FONT)$/.test(first.nodeName)
        && !String(first.textContent || '').trim()) first = first.nextSibling;
      var textNode = null;
      if (first && first.nodeType === 3) textNode = first;
      else if (first && first.firstChild && first.firstChild.nodeType === 3) textNode = first.firstChild;
      if (textNode) {
        var mm = /^[\s\u00a0]*((?:\d{1,3}|[A-Za-z]|[ivxlcdmIVXLCDM]{1,6})[.)]|[\u2022\u00b7\u25aa\u25e6\u2013\u2014\-])[\s\u00a0]+/.exec(textNode.nodeValue || '');
        if (mm) {
          marker = mm[1];
          textNode.nodeValue = textNode.nodeValue.slice(mm[0].length);
        }
      }
    }
    var hint = String(marker || '').replace(/\u00a0/g, ' ').trim();
    var kind = def;
    if (!kind) {
      if (/^(?:\d{1,3}|[A-Za-z]|[ivxlcdmIVXLCDM]{1,6})[.)]$/.test(hint)) {
        var type = '';
        if (/^[a-z][.)]$/.test(hint)) type = 'a';
        else if (/^[A-Z][.)]$/.test(hint)) type = 'A';
        kind = { tag: 'ol', type: type, start: 1 };
      } else {
        kind = NUMBER_FORMATS.bullet;
      }
    }
    return {
      tag: kind.tag, type: kind.type || '',
      start: kind.start && kind.start > 1 ? kind.start : 1
    };
  }

  function applyListAttrs(list, kind) {
    if (list.nodeName !== 'OL') return;
    if (kind.type) list.setAttribute('type', kind.type);
    if (kind.start && kind.start !== 1) list.setAttribute('start', String(kind.start));
  }

  /** Turns Word list paragraphs into real nested lists, one level per `levelN` in mso-list. */
  function convertWordLists(root, defs) {
    var paragraphs = Array.prototype.slice.call(root.querySelectorAll('p.MsoListParagraph, p[style*="mso-list"]'));
    var open = [];   // level index -> { list, lastLi, key }
    paragraphs.forEach(function (p) {
      if (!p.parentNode) return;
      var info = listInfo(p);
      if (!info) return;
      var kind = stripListMarker(p, defs[info.id + ':level' + info.level] || null);
      var key = info.id + '|' + kind.tag + '|' + kind.type;
      var level = info.level;
      if (open.length > level) open.length = level;
      if (level > 1 && open.length < level - 1) level = open.length + 1;
      while (open.length < level) {
        var parentLi = open.length ? open[open.length - 1].lastLi : null;
        if (!parentLi) { level = open.length ? open.length : 1; break; }
        var nested = document.createElement(kind.tag);
        applyListAttrs(nested, kind);
        parentLi.appendChild(nested);
        open.push({ list: nested, lastLi: null, key: key });
      }
      if (level > open.length) level = open.length ? open.length : 1;
      var slot = level - 1;
      var state = open[slot];
      if (!state || state.key !== key) {
        var list = document.createElement(kind.tag);
        applyListAttrs(list, kind);
        if (level === 1) {
          p.parentNode.insertBefore(list, p);
        } else {
          var holder = open[slot - 1] && open[slot - 1].lastLi;
          if (holder) {
            holder.appendChild(list);
          } else {
            p.parentNode.insertBefore(list, p);
            level = 1; slot = 0;
          }
        }
        state = { list: list, lastLi: null, key: key };
        open[slot] = state;
        open.length = slot + 1;
      }
      var li = document.createElement('li');
      while (p.firstChild) li.appendChild(p.firstChild);
      if (!li.firstChild) li.appendChild(document.createElement('br'));
      state.list.appendChild(li);
      state.lastLi = li;
      if (p.parentNode) p.parentNode.removeChild(p);
    });
  }

  function convert(html, o) {
    var tpl = document.createElement('template');
    AuroraDocs.setHTML(tpl, prepareWordHTML(html));
    var root = tpl.content;
    var listDefs = readListDefs(root);

    // Drop office-only nodes.
    root.querySelectorAll('style,meta,link,xml,o\\:p,script,title').forEach(function (n) { n.remove(); });
    mapWordReview(root);
    mapWordFields(root);
    root.querySelectorAll('*').forEach(function (el) {
      var nn = el.nodeName.toLowerCase();
      if (/^(o|v|w|m):/.test(nn)) { el.remove(); return; }
    });

    // Map Office styles to semantic tags.
    root.querySelectorAll('p,span,div').forEach(function (el) {
      var cls = el.getAttribute('class') || '';
      var style = el.getAttribute('style') || '';
      if (o.headings) {
        var h = /mso-style-name:\s*"?Heading\s*([1-6])/i.exec(style) || /MsoHeading([1-6])|Heading([1-6])/i.exec(cls);
        var lvl = h && (h[1] || h[2]);
        if (h && el.nodeName === 'P') {
          var hn = document.createElement('h' + lvl);
          while (el.firstChild) hn.appendChild(el.firstChild);
          el.parentNode.replaceChild(hn, el);
          return;
        }
      }
      if (el.nodeName === 'SPAN' && !o.styles && !/\bdocx-comment\b/.test(el.getAttribute('class') || '')) { unwrapEl(el); return; }
    });

    // Lists: Word uses <p class=MsoListParagraph> with mso-list and @list style rules.
    if (o.lists) {
      convertWordLists(root, listDefs);
    } else {
      root.querySelectorAll('ul,ol,li').forEach(function (el) { unwrapEl(el); });
    }

    // Tables: flatten spans to real attributes, drop Office table styling.
    if (!o.tables) {
      root.querySelectorAll('table').forEach(function (t) {
        var wrap = document.createElement('div');
        t.parentNode.insertBefore(wrap, t);
        Array.prototype.slice.call(t.querySelectorAll('tr')).forEach(function (tr) {
          var p = document.createElement('p');
          Array.prototype.slice.call(tr.querySelectorAll('td,th')).forEach(function (c) {
            p.appendChild(document.createTextNode(c.textContent.trim() + '  '));
          });
          wrap.appendChild(p);
        });
        t.remove();
      });
    }

    // Images.
    var imgs = root.querySelectorAll('img');
    imgs.forEach(function (img) {
      if (!o.images || o.imageMode === 'skip') { img.remove(); return; }
      var src = img.getAttribute('src') || '';
      if (o.imageMode === 'reference') {
        // keep as reference: leave src as is (external URL or file:// path converted to a relative name)
        if (/^file:/i.test(src)) img.setAttribute('src', src.replace(/^file:\/\/\/?/, '').split('/').pop());
      }
      img.removeAttribute('width');
      img.removeAttribute('height');
      img.removeAttribute('style');
      img.removeAttribute('class');
      img.setAttribute('loading', 'lazy');
    });

    // Office inline styles: keep only colour/bold/italic/size if chosen.
    root.querySelectorAll('[style]').forEach(function (el) {
      var keep = [];
      (el.getAttribute('style') || '').split(';').forEach(function (d) {
        var p = d.split(':');
        if (p.length < 2) return;
        var prop = p[0].trim().toLowerCase(), val = p.slice(1).join(':').trim();
        if (prop === 'font-weight' && /bold|700|800|900/i.test(val) && o.styles) keep.push(['font-weight', val]);
        if (prop === 'font-style' && /italic/i.test(val) && o.styles) keep.push(['font-style', val]);
        if (prop === 'color' && o.styles && !/^#?(000000|auto)$/i.test(val)) keep.push(['color', val]);
        if (prop === 'text-align' && o.styles) keep.push(['text-align', val]);
        if (prop === 'text-decoration' && /underline/i.test(val) && o.styles) keep.push(['text-decoration', 'underline']);
        if (prop === 'font-family' && o.styles && !o.stripFonts) keep.push(['font-family', val.replace(/"/g, "'")]);
        if (prop === 'font-size' && o.styles) keep.push(['font-size', val]);
      });
      var keepClass = String(el.getAttribute('class') || '').split(/\s+/).filter(function (c) {
        return /^docx-(?:comment|ins|del)$/.test(c);
      });
      el.removeAttribute('style');
      el.removeAttribute('class');
      if (keepClass.length) el.setAttribute('class', keepClass.join(' '));
      if (keep.length) el.setAttribute('style', keep.map(function (k) { return k[0] + ': ' + k[1]; }).join('; '));
    });

    // Links: keep if chosen, else text only.
    if (!o.links) {
      root.querySelectorAll('a').forEach(function (a) { unwrapEl(a); });
    }

    // Office class names (MsoNormal, MsoListParagraph, Mso*) carry no meaning in HTML5: drop them.
    root.querySelectorAll('[class]').forEach(function (el) {
      var keep = (el.getAttribute('class') || '').split(/\s+/).filter(function (c) {
        return c && !/^Mso/i.test(c);
      });
      if (keep.length) el.setAttribute('class', keep.join(' ')); else el.removeAttribute('class');
    });

    // Word bookmarks and page markers.
    root.querySelectorAll('a[name],a[id]').forEach(function (a) { if (!a.getAttribute('href')) unwrapEl(a); });
    root.querySelectorAll('span:empty,font').forEach(function (el) { unwrapEl(el); });

    // Empty paragraphs from Word are kept as line breaks; collapse runs of them.
    root.querySelectorAll('p').forEach(function (p) {
      if (!p.textContent.replace(/\u00a0/g, ' ').trim() && !p.querySelector('img,table,br')) AuroraDocs.setHTML(p, '<br>');
    });

    var out = document.createElement('div');
    out.appendChild(root);
    return out.innerHTML;
  }

  function unwrapEl(el) {
    var p = el.parentNode;
    if (!p) return;
    while (el.firstChild) p.insertBefore(el.firstChild, el);
    p.removeChild(el);
  }

  var plugin = {
    name: 'office-paste',
    displayName: 'Office paste',
    strings: strings,
    init: function (ed, opts) {
      var t = function (k, v) { return ed.t(k, v); };
      var defaults = { headings: true, lists: true, tables: true, styles: true, links: true, images: true,
        imageMode: 'data', stripFonts: false, threshold: 20000 };
      var cfg = Object.assign({}, defaults, opts || {});

      ed.addPasteHandler(function (ctx) {
        if (ctx.plain) return false;
        var html = ctx.html || '';
        var app = detectApp(html);
        if (!app) return false;
        var edit = Object.assign({}, cfg);
        openOptions(ed, html, app, edit);
        ctx.handled = true;
        return true;
      });

      // The modal's content is built per paste from the pending HTML (stored in opts.payload).
      ed.registerModal('office', function (api, opts) {
        buildOptions(ed, api, opts.payload.html, opts.payload.app, opts.payload.edit);
      });

      function openOptions(ed, html, app, o) {
        ed.openModal('office', { title: 'officeTitle', payload: { html: html, app: app, edit: o } });
      }

      function buildOptions(ed, dlgApi, html, app, o) {
        var body = dlgApi.body;
        var h = document.createElement('p');
        h.textContent = t('officeDetected', { app: app });
        body.appendChild(h);
        var state = Object.assign({}, o);
        var controls = {};

        function box(key, label) {
          var check = AuroraDocs.dialog.checkbox(t(label), !!state[key]);
          check.input.addEventListener('change', function () { state[key] = check.input.checked; refresh(); });
          controls[key] = check.input;
          body.appendChild(check.el);
        }
        box('headings', 'keepHeadings');
        box('lists', 'keepLists');
        box('tables', 'keepTables');
        box('styles', 'keepStyles');
        box('links', 'keepLinks');
        box('images', 'keepImages');
        box('stripFonts', 'stripFonts');

        var mode = AuroraDocs.dialog.select([['data', 'imgData'], ['reference', 'imgRef'], ['skip', 'imgSkip']].map(function (pair) {
          return [pair[0], t(pair[1])];
        }), null, state.imageMode);
        mode.addEventListener('change', function () { state.imageMode = mode.value; refresh(); });
        body.appendChild(AuroraDocs.dialog.field(t('imgMode'), mode));

        var preview = document.createElement('div');
        preview.className = 'aurora-editable';
        preview.style.maxHeight = '200px';
        preview.style.overflow = 'auto';
        preview.style.border = '1px solid currentColor';
        preview.style.borderRadius = '4px';
        preview.style.padding = '8px';
        body.appendChild(preview);

        function refresh() {
          AuroraDocs.setHTML(preview, ed.sanitize(convert(html, state)));
        }
        refresh();

        var insertBtn = AuroraDocs.dialog.button('primary', t('insert'));
        insertBtn.addEventListener('click', function () {
          var finish = function () {
            var before = ed.editable ? Array.prototype.slice.call(ed.editable.querySelectorAll('span.docx-comment')) : [];
            ed._restoreRange();
            ed.insertHTML(preview.innerHTML);
            adoptComments(ed, before);
            ed.notify(t('pasteConverted'), 'ok');
            dlgApi.close();
          };
          if (state.imageMode === 'data') embedImages(preview, finish, state.threshold); else finish();
        });
        var cancel = AuroraDocs.dialog.button('secondary', t('cancel'));
        cancel.addEventListener('click', dlgApi.close);
        dlgApi.foot.appendChild(cancel);
        dlgApi.foot.appendChild(insertBtn);
      }

      // Converts <img src="file:..."> or blob: URLs to data URIs when the image mode is 'data'.
      function embedImages(container, done, threshold) {
        var limit = typeof threshold === 'number' ? threshold : cfg.threshold;
        var imgs = container.querySelectorAll('img[src]');
        var pending = imgs.length;
        if (!pending) return done();
        Array.prototype.forEach.call(imgs, function (img) {
          var src = img.getAttribute('src');
          if (/^data:/i.test(src)) { if (--pending === 0) done(); return; }
          AuroraDocs.fetchImage(src, {
            types: /^image\/(png|jpe?g|gif|webp|bmp)$/,
            maxBytes: limit > 0 ? limit : 0
          }).then(function (found) {
            if (!found) return null;
            // Images over the threshold stay as references, so one large paste cannot bloat the document.
            return new Promise(function (resolve) {
              var fr = new FileReader();
              fr.onload = function () { resolve(fr.result); };
              fr.readAsDataURL(new Blob([found.bytes], { type: found.mime }));
            });
          }).then(function (uri) {
            if (uri) img.setAttribute('src', uri);
          }).catch(function () {
            // Unreachable image: drop it and tell the user.
            img.remove();
          }).then(function () { if (--pending === 0) done(); });
        });
      }

      return { convert: function (html, o2) { return convert(html, Object.assign({}, cfg, o2 || {})); } };
    }
  };

  AuroraDocs.registerPlugin(plugin);
  AuroraDocs.officeConvert = convert;
})(window.AuroraDocs);
