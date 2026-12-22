/* AuroraDocs — formatting engine.
 * All edits are DOM operations on Ranges. Nothing here calls document.execCommand().
 *   - inline tags (bold, italic, ...) and style spans (colour, font, size) are
 *     applied by wrapping text nodes; removal splits ancestors around the text.
 *   - block types, alignment, nested lists and indentation work on the nearest block.
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var ZWSP = '\u200B';

  var TAG_FOR = { bold: 'strong', italic: 'em', underline: 'u', strike: 's', sub: 'sub', sup: 'sup', code: 'code' };
  var BLOCK_NAMES = ['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'PRE', 'TD', 'TH', 'FIGCAPTION', 'DIV', 'DT', 'DD'];
  var STRIP_TAGS = ['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL', 'INS', 'SUB', 'SUP', 'CODE', 'SPAN', 'FONT', 'MARK', 'A'];

  /* ---------- DOM helpers ---------- */

  function tagPred(names) {
    return function (el) { return el.nodeType === 1 && names.indexOf(el.nodeName) >= 0; };
  }
  function stylePred(prop) {
    return function (el) { return el.nodeType === 1 && el.nodeName === 'SPAN' && el.style.getPropertyValue(prop) !== ''; };
  }

  function findAncestor(node, pred, stop) {
    var n = node.parentNode;
    while (n && n !== stop) {
      if (pred(n)) return n;
      n = n.parentNode;
    }
    return null;
  }

  // Splits `stop` so that everything after `node` (within stop) moves to a clone placed after stop.
  function splitAfter(node, stop) {
    var cur = node;
    while (cur !== stop) {
      var parent = cur.parentNode;
      if (cur.nextSibling) {
        var clone = parent.cloneNode(false);
        while (cur.nextSibling) clone.appendChild(cur.nextSibling);
        parent.parentNode.insertBefore(clone, parent.nextSibling);
      }
      cur = parent;
    }
  }
  // Mirror of splitAfter: everything before `node` moves to a clone placed before stop.
  function splitBefore(node, stop) {
    var cur = node;
    while (cur !== stop) {
      var parent = cur.parentNode;
      if (cur.previousSibling) {
        var clone = parent.cloneNode(false);
        while (cur.previousSibling) clone.insertBefore(cur.previousSibling, clone.firstChild);
        parent.parentNode.insertBefore(clone, parent);
      }
      cur = parent;
    }
  }
  // After this, `stop` contains only the ancestry of `node`.
  function isolate(node, stop) {
    splitAfter(node, stop);
    splitBefore(node, stop);
    return stop;
  }

  function unwrap(el) {
    var parent = el.parentNode;
    while (el.firstChild) parent.insertBefore(el.firstChild, el);
    parent.removeChild(el);
  }

  function onlyStyleLeft(el) {
    if (el.getAttribute('style') === '') el.removeAttribute('style');
    return el.attributes.length === 0;
  }

  function sameAttrs(a, b) {
    if (a.attributes.length !== b.attributes.length) return false;
    for (var i = 0; i < a.attributes.length; i++) {
      var at = a.attributes[i];
      if (b.getAttribute(at.name) !== at.value) return false;
    }
    return true;
  }

  function wrapNodes(nodes, makeEl) {
    var last = null;
    nodes.forEach(function (n) {
      var prev = n.previousSibling;
      var proto = makeEl();
      if (last && last.parentNode === n.parentNode && last.nextSibling === n) {
        last.appendChild(n);
        return;
      }
      if (prev && prev.nodeType === 1 && prev.nodeName === proto.nodeName && sameAttrs(prev, proto)) {
        prev.appendChild(n);
        last = prev;
        return;
      }
      n.parentNode.insertBefore(proto, n);
      proto.appendChild(n);
      last = proto;
    });
  }

  // Text nodes wholly inside range, with boundary text nodes split so each node is fully in or out.
  function textNodesInRange(range) {
    var root = range.commonAncestorContainer;
    if (root.nodeType === 3) root = root.parentNode;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var candidates = [];
    var n;
    while ((n = walker.nextNode())) {
      if (range.intersectsNode(n)) candidates.push(n);
    }
    var out = [];
    candidates.forEach(function (node) {
      var s = node === range.startContainer ? range.startOffset : 0;
      var e = node === range.endContainer ? range.endOffset : node.length;
      if (e <= s || e === 0 || s >= node.length) return;
      if (e < node.length) node.splitText(e);
      var target = s > 0 ? node.splitText(s) : node;
      if (target.length) out.push(target);
    });
    return out;
  }

  function nearestBlock(editable, node) {
    var n = node.nodeType === 3 ? node.parentNode : node;
    while (n && n !== editable) {
      if (n.nodeType === 1 && BLOCK_NAMES.indexOf(n.nodeName) >= 0) return n;
      n = n.parentNode;
    }
    return null;
  }

  function sameSelectedLines(a, b) { return a === b; }

  /* ---------- selection helpers (used by the formatter) ---------- */

  P._rangeForFormat = function () {
    var r = this._currentRange();
    if (!r) r = this._ensureRange();
    return r;
  };

  /** Collapsed carets get a zero-width marker so formatting can apply to the next typed text. */
  P._prepareInlineTargets = function (range) {
    if (range.collapsed) {
      var marker = document.createTextNode(ZWSP);
      range.insertNode(marker);
      var r = document.createRange();
      r.selectNodeContents(marker);
      this._setSelectionRange(r);
      return { nodes: [marker], collapsed: true };
    }
    return { nodes: textNodesInRange(range), collapsed: false };
  };

  P._finishInlineTargets = function (info) {
    if (!info.nodes.length) return;
    var first = info.nodes[0], last = info.nodes[info.nodes.length - 1];
    var r = document.createRange();
    if (info.collapsed) {
      r.setStart(last, last.length);
      r.collapse(true);
    } else {
      r.setStart(first, 0);
      r.setEnd(last, last.length);
    }
    this._setSelectionRange(r);
  };

  /* ---------- inline formatting ---------- */

  /** Toggles bold/italic/underline/strike/sub/sup/code on the selection. */
  P.toggleInline = function (name) {
    var tag = TAG_FOR[name];
    if (!tag) return;
    this._pushHistory();
    var range = this._rangeForFormat();
    var info = this._prepareInlineTargets(range);
    var pred = tagPred([tag.toUpperCase()]);
    var ed = this.editable;
    var allActive = info.nodes.length > 0 && info.nodes.every(function (n) { return !!findAncestor(n, pred, ed); });
    if (allActive) {
      info.nodes.forEach(function (n) { removeWrapper(n, pred, ed, function () { return true; }); });
    } else {
      info.nodes.forEach(function (n) {
        if (!findAncestor(n, pred, ed)) wrapNodes([n], function () { return document.createElement(tag); });
      });
    }
    this._finishInlineTargets(info);
    this.afterEdit();
  };

  // Isolates `node` from each matching ancestor, then unwraps that ancestor.
  function removeWrapper(node, pred, stop, unwrapIt) {
    var guard = 0, a;
    while ((a = findAncestor(node, pred, stop)) && guard++ < 200) {
      isolate(node, a);
      if (unwrapIt(a)) unwrap(a);
    }
  }

  /** Applies a CSS property as an inline span over the selection. value=null removes it. */
  P.applyInlineStyle = function (prop, value) {
    this._pushHistory();
    var ed = this.editable;
    var range = this._rangeForFormat();
    var info = this._prepareInlineTargets(range);
    var pred = stylePred(prop);
    info.nodes.forEach(function (n) {
      removeWrapper(n, pred, ed, function (el) {
        el.style.removeProperty(prop);
        return onlyStyleLeft(el);
      });
    });
    if (value) {
      wrapNodes(info.nodes, function () {
        var s = document.createElement('span');
        s.style.setProperty(prop, value);
        return s;
      });
    }
    this._finishInlineTargets(info);
    this.afterEdit();
  };

  /** Removes all inline formatting (and links) from the selection; block styles are kept. */
  P.clearFormatting = function () {
    this._pushHistory();
    var ed = this.editable;
    var info = this._prepareInlineTargets(this._rangeForFormat());
    var pred = tagPred(STRIP_TAGS);
    info.nodes.forEach(function (n) {
      removeWrapper(n, pred, ed, function () { return true; });
    });
    this._finishInlineTargets(info);
    this.afterEdit();
  };

  /** Reports whether an inline format is active at the caret or across the whole selection. */
  P.isInlineActive = function (name) {
    var range = this._currentRange();
    if (!range) return false;
    var pred = name === 'font-family' ? null : tagPred([TAG_FOR[name].toUpperCase()]);
    if (!pred) return false;
    var ed = this.editable;
    if (range.collapsed) {
      var node = range.startContainer.nodeType === 3 ? range.startContainer : range.startContainer;
      return !!(node && node !== ed && findAncestor(node.nodeType === 3 ? node : node, pred, ed));
    }
    var nodes = textNodesProbe(range);
    return nodes.length > 0 && nodes.every(function (n) { return !!findAncestor(n, pred, ed); });
  };

  // Like textNodesInRange but without splitting, so it can be used for state checks.
  function textNodesProbe(range) {
    var root = range.commonAncestorContainer;
    if (root.nodeType === 3) return range.toString() ? [root] : [];
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var out = [], n;
    while ((n = walker.nextNode())) if (range.intersectsNode(n) && n.length) out.push(n);
    return out;
  }

  /* ---------- block formatting ---------- */

  /** Blocks touched by the current selection (nearest block of each text node). */
  P._selectedBlocks = function () {
    var range = this._currentRange() || this._ensureRange();
    var ed = this.editable;
    var blocks = [];
    function add(b) { if (b && blocks.indexOf(b) < 0) blocks.push(b); }
    if (range.collapsed) { add(nearestBlock(ed, range.startContainer)); return blocks; }
    textNodesProbe(range).forEach(function (n) { add(nearestBlock(ed, n)); });
    if (!blocks.length) add(nearestBlock(ed, range.startContainer));
    return blocks;
  };

  /** Sets block type: p, h1, h2, h3, h4, h5, h6, pre, or blockquote (wraps the block). */
  P.setBlockType = function (tag) {
    this._pushHistory();
    var ed = this.editable;
    this._selectedBlocks().forEach(function (block) {
      if (/^(LI|TD|TH|FIGCAPTION|DT|DD)$/.test(block.nodeName)) return;
      if (tag === 'blockquote') {
        if (block.parentNode.nodeName === 'BLOCKQUOTE') {
          unwrap(block.parentNode);
          return;
        }
        var bq = document.createElement('blockquote');
        block.parentNode.insertBefore(bq, block);
        bq.appendChild(block);
        return;
      }
      tag = tag.toLowerCase();
      if (block.nodeName.toLowerCase() === tag) return;
      var el = document.createElement(tag);
      Array.prototype.slice.call(block.attributes).forEach(function (a) { el.setAttribute(a.name, a.value); });
      while (block.firstChild) el.appendChild(block.firstChild);
      block.parentNode.replaceChild(el, block);
    });
    // restore a valid selection after block replacement
    this.afterEdit();
  };

  /** Current block-type value for the toolbar: p, h1..h6, pre, blockquote. */
  P.getBlockType = function () {
    var ed = this.editable;
    var sel = this._currentRange();
    if (!sel) return 'p';
    var b = nearestBlock(ed, sel.startContainer);
    if (!b) return 'p';
    if (b.parentNode && b.parentNode.nodeName === 'BLOCKQUOTE') return 'blockquote';
    var n = b.nodeName.toLowerCase();
    return /^(h[1-6]|pre)$/.test(n) ? n : 'p';
  };

  /** text-align on each selected block. value: left | center | right | justify | '' */
  P.setAlign = function (value) {
    this._pushHistory();
    this._selectedBlocks().forEach(function (b) {
      if (value) b.style.textAlign = value; else b.style.removeProperty('text-align');
      if (b.getAttribute('style') === '') b.removeAttribute('style');
    });
    this.afterEdit();
  };

  /** Adds a CSS class to the nearest block (used by the class context-menu plugin). */
  P.setBlockClass = function (className) {
    this._pushHistory();
    var ed = this.editable;
    var range = this._currentRange();
    var target = range ? (nearestBlock(ed, range.startContainer) || null) : null;
    if (!target) return false;
    var classes = (target.getAttribute('class') || '').split(/\s+/).filter(Boolean);
    if (className && classes.indexOf(className) < 0) classes.push(className);
    if (!className) classes = [];
    if (classes.length) target.setAttribute('class', classes.join(' ')); else target.removeAttribute('class');
    this.afterEdit();
    return true;
  };

  /* ---------- lists (nested) ---------- */

  function listParent(li) {
    var p = li.parentNode;
    return p && (p.nodeName === 'UL' || p.nodeName === 'OL') ? p : null;
  }

  // Converts one list item into a paragraph, isolating it from its list first.
  function liToParagraph(li) {
    var list = listParent(li);
    if (!list) return;
    isolate(li, list);
    var p = document.createElement('p');
    var nested = [];
    while (li.firstChild) {
      var c = li.firstChild;
      if (c.nodeType === 1 && (c.nodeName === 'UL' || c.nodeName === 'OL')) nested.push(li.removeChild(c));
      else p.appendChild(li.removeChild(c));
    }
    if (!p.firstChild) p.appendChild(document.createElement('br'));
    // A list nested in a list item stays nested under the paragraph's position.
    var parent = list.parentNode;
    parent.insertBefore(p, list);
    nested.forEach(function (n) { parent.insertBefore(n, list); });
    parent.removeChild(list);
  }

  function replaceListTag(list, tag) {
    var el = document.createElement(tag);
    Array.prototype.slice.call(list.attributes).forEach(function (a) { el.setAttribute(a.name, a.value); });
    while (list.firstChild) el.appendChild(list.firstChild);
    list.parentNode.replaceChild(el, list);
    return el;
  }

  /** Toggles a bullet (UL) or numbered (OL) list over the selected blocks. */
  P.toggleList = function (type) {
    this._pushHistory();
    var tag = type === 'ol' ? 'OL' : 'UL';
    var blocks = this._selectedBlocks();
    var allSame = blocks.length > 0 && blocks.every(function (b) {
      return b.nodeName === 'LI' && listParent(b) && listParent(b).nodeName === tag;
    });
    if (allSame) {
      blocks.forEach(liToParagraph);
      this.afterEdit();
      return;
    }
    // Convert list items of the other type first.
    blocks.forEach(function (b) {
      var lp = b.nodeName === 'LI' && listParent(b);
      if (lp && lp.nodeName !== tag && lp.parentNode) {
        // only convert a list once, and only if it is wholly selected or the item is alone
        replaceListTag(lp, tag);
      }
    });
    var pending = this._selectedBlocks().filter(function (b) {
      return !(b.nodeName === 'LI' && listParent(b) && listParent(b).nodeName === tag);
    });
    var groups = [];
    pending.forEach(function (b) {
      if (!b.parentNode || /^(TD|TH)$/.test(b.nodeName)) return;
      var last = groups[groups.length - 1];
      if (last && last.parent === b.parentNode && last.end === b.previousElementSibling) {
        last.items.push(b);
        last.end = b;
      } else {
        groups.push({ parent: b.parentNode, items: [b], end: b });
      }
    });
    groups.forEach(function (g) {
      var list = document.createElement(tag === 'OL' ? 'ol' : 'ul');
      g.parent.insertBefore(list, g.items[0]);
      g.items.forEach(function (b) {
        if (b.nodeName === 'LI') {
          list.appendChild(b);
          return;
        }
        var li = document.createElement('li');
        while (b.firstChild) li.appendChild(b.firstChild);
        if (!li.firstChild) li.appendChild(document.createElement('br'));
        list.appendChild(li);
        b.parentNode && b.parentNode.removeChild(b);
      });
    });
    this.afterEdit();
  };

  /** Indents selected list items under the previous item, or blocks by a margin. */
  P.indent = function () { this._changeIndent(1); };
  P.outdent = function () { this._changeIndent(-1); };

  P._changeIndent = function (dir) {
    this._pushHistory();
    var blocks = this._selectedBlocks();
    blocks.forEach(function (b) {
      if (b.nodeName === 'LI') {
        if (dir > 0) indentItem(b); else outdentItem(b);
      } else if (!/^(TD|TH)$/.test(b.nodeName)) {
        var cur = parseFloat(b.style.marginLeft) || 0;
        var next = Math.max(0, cur + dir * 40);
        if (next) b.style.marginLeft = next + 'px'; else b.style.removeProperty('margin-left');
        if (b.getAttribute('style') === '') b.removeAttribute('style');
      }
    });
    this.afterEdit();
  };

  function indentItem(li) {
    var list = listParent(li);
    var prev = li.previousElementSibling;
    if (!list || !prev || prev.nodeName !== 'LI') return;
    var subTag = list.nodeName;
    var sub = null;
    for (var c = prev.lastElementChild; c; c = c.previousElementSibling) {
      if (c.nodeName === subTag) { sub = c; break; }
    }
    if (!sub) {
      sub = document.createElement(subTag.toLowerCase());
      prev.appendChild(sub);
    }
    sub.appendChild(li);
  }

  function outdentItem(li) {
    var list = listParent(li);
    if (!list) return;
    var parentLi = list.parentNode;
    if (!parentLi || parentLi.nodeName !== 'LI') {
      liToParagraph(li);
      return;
    }
    // items after li stay nested under li, so they keep their position in the tree
    var trailing = [];
    for (var n = li.nextElementSibling; n; n = n.nextElementSibling) trailing.push(n);
    if (trailing.length) {
      var sub = document.createElement(list.nodeName.toLowerCase());
      trailing.forEach(function (t) { sub.appendChild(t); });
      li.appendChild(sub);
    }
    parentLi.parentNode.insertBefore(li, parentLi.nextSibling);
    if (!list.firstElementChild) list.parentNode.removeChild(list);
  }

  /** Class name of the block at the caret (first class), or null. */
  P.getBlockClassName = function () {
    var r = this._currentRange();
    if (!r) return null;
    var b = nearestBlock(this.editable, r.startContainer);
    if (!b) return null;
    var c = (b.getAttribute('class') || '').split(/\s+/).filter(Boolean)[0];
    return c || null;
  };

  /** True while the code view is showing. */
  P.isCodeView = function () { return this.mode === 'code'; };

  /* ---------- font helper for the toolbar indicator ---------- */

  /** Returns the computed font-family of the element at the caret (or the editable). */
  P.getFontAtCaret = function () {
    var r = this._currentRange();
    var node = r ? r.startContainer : this.editable;
    var el = node.nodeType === 1 ? node : node.parentNode;
    if (!el || !this.editable.contains(el)) el = this.editable;
    return {
      element: el.nodeName.toLowerCase(),
      family: window.getComputedStyle(el).fontFamily,
      size: window.getComputedStyle(el).fontSize
    };
  };

  /** Converts a computed colour ("rgb(r, g, b)" or "rgba(...)") to "#rrggbb", or null when transparent. */
  function rgbToHex(c) {
    if (!c) return null;
    var m = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)(?:[ ,\/]+([\d.]+%?))?/i.exec(c);
    if (!m) return /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : null;
    if (m[4] !== undefined) {
      var a = m[4].charAt(m[4].length - 1) === '%' ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      if (a === 0) return null;
    }
    return '#' + [m[1], m[2], m[3]].map(function (n) { return ('0' + parseInt(n, 10).toString(16)).slice(-2); }).join('');
  }
  AuroraDocs.rgbToHex = rgbToHex;

  /** Returns the text and background colours at the caret as "#rrggbb" (null when none is set). */
  P.getColorAtCaret = function () {
    var r = this._currentRange();
    var node = r ? r.startContainer : this.editable;
    var el = node.nodeType === 1 ? node : node.parentNode;
    if (!el || !this.editable.contains(el)) el = this.editable;
    var cs = window.getComputedStyle(el);
    // Only a background set on the text itself counts; the editor surface is not a highlight.
    var bg = null, node2 = el;
    while (node2 && node2 !== this.editable && node2.nodeType === 1) {
      bg = rgbToHex(window.getComputedStyle(node2).backgroundColor);
      if (bg) break;
      node2 = node2.parentNode;
    }
    return { text: rgbToHex(cs.color) || '#000000', background: bg };
  };

  var WALK_BLOCKS = /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DD|DIV|DL|DT|FIGCAPTION|FIGURE|FOOTER|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|TABLE|TBODY|TD|TFOOT|TH|THEAD|TR|UL)$/;

  /**
   * Walks a subtree for text. Options:
   *   range            only read text inside this DOM Range
   *   skip(el)         true to skip the element and its children
   *   stop(el)         true to stop the whole walk at this element
   *   text(node, a, b) a text node and the slice to read
   *   br(el)           a BR element
   *   block(el, edge)  a block element, 'start' before its children and 'end' after them
   */
  AuroraDocs.walkText = function (root, opts) {
    opts = opts || {};
    var range = opts.range || null;
    var stopped = false;
    function walk(node) {
      if (!node || stopped) return;
      if (node.nodeType === 3) {
        var start = 0;
        var end = node.nodeValue ? node.nodeValue.length : 0;
        if (range) {
          if (typeof range.intersectsNode === 'function' && !range.intersectsNode(node)) return;
          if (node === range.startContainer) start = range.startOffset;
          if (node === range.endContainer) end = range.endOffset;
          if (end <= start) return;
        }
        if (opts.text) opts.text(node, start, end);
        return;
      }
      if (node.nodeType !== 1) return;
      if (node !== root && opts.skip && opts.skip(node)) return;
      var tag = node.nodeName.toUpperCase();
      if (tag === 'BR') { if (opts.br) opts.br(node); return; }
      if (opts.stop && opts.stop(node)) { stopped = true; return; }
      var block = node !== root && WALK_BLOCKS.test(tag);
      if (block && opts.block) opts.block(node, 'start');
      for (var child = node.firstChild; child; child = child.nextSibling) walk(child);
      if (block && opts.block && !stopped) opts.block(node, 'end');
    }
    walk(root);
    return !stopped;
  };

  AuroraDocs.textNodesInRange = textNodesInRange;
  AuroraDocs.ZWSP = ZWSP;
})(window.AuroraDocs);
