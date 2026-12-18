/* AuroraDocs — extra commands: subscript/superscript, horizontal rule, code block,
 * block quote, justify, fullscreen, print, read-only, autosave and special characters.
 * Loaded after the core, before the UI is built. Nothing here uses document.execCommand().
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var make = AuroraDocs.make;

  var EXTRA_FEATURES = {
    sub: true, sup: true, hr: true, codeBlock: true, quote: true, justify: true,
    fullscreen: true, print: true, readOnly: true, emoji: true, commandPalette: true, unlink: true
  };

  var EMOJI = ['😀', '😂', '😍', '🤔', '👍', '👏', '🎉', '🔥', '✅', '❌', '⚠️', 'ℹ️', '💡', '📌', '📎', '🔗', '📷', '📝', '⭐', '❤️'];
  var SPECIAL = ['—', '–', '…', '©', '®', '™', '€', '£', '¥', '§', '¶', '•', '←', '→', '↑', '↓', '≈', '≠', '≤', '≥', '±', '×', '÷', '°', '½', '¼', '¾', '“', '”', '‘', '’'];

  /* ---------- commands (added to the core command registry) ---------- */

  P._registerExtraCommands = function () {
    var self = this;
    var extra = [
      { name: 'sub', group: 'inline', shortcut: 'Mod+,', label: 'sub', run: function (ed) { ed.toggleInline('sub'); },
        active: function (ed) { return ed.isInlineActive('sub'); } },
      { name: 'sup', group: 'inline', shortcut: 'Mod+.', label: 'sup', run: function (ed) { ed.toggleInline('sup'); },
        active: function (ed) { return ed.isInlineActive('sup'); } },
      { name: 'hr', group: 'insert', label: 'hr', run: function (ed) { ed.insertHorizontalRule(); } },
      { name: 'pageBreak', group: 'insert', label: 'pageBreak', icon: 'hr', handlesCode: false,
        run: function (ed) { ed.insertPageBreak(); } },
      { name: 'codeBlock', group: 'insert', label: 'codeBlock', shortcut: 'Mod+Alt+p', run: function (ed) { ed.toggleCodeBlock(); },
        active: function (ed) { return ed.getBlockType() === 'pre'; } },
      { name: 'quote', group: 'text', label: 'quote', shortcut: 'Mod+Shift+q', run: function (ed) { ed.toggleBlockQuote(); },
        active: function (ed) { return ed.getBlockType() === 'blockquote'; } },
      { name: 'justify', group: 'align', type: 'popover', label: 'justify', handlesCode: false,
        popover: function (ed) {
          var self = ed;
          var items = [
            { label: self.t('alignLeft') || 'Left', value: 'left' },
            { label: self.t('alignCenter') || 'Centre', value: 'center' },
            { label: self.t('alignRight') || 'Right', value: 'right' },
            { label: self.t('justifyAlign') || 'Justify', value: 'justify' }
          ];
          return self._listPopover(items, function (value) { self.setAlign(value); });
        } },
      { name: 'fullscreen', group: 'view', type: 'button', label: 'fullscreen', shortcut: 'F11', handlesCode: true,
        run: function (ed) { ed.toggleFullscreen(); },
        active: function (ed) { return !!ed._fullscreen; } },
      { name: 'print', group: 'file', label: 'print', shortcut: 'Mod+p', handlesCode: true, run: function (ed) { ed.print(); } },
      { name: 'commandPalette', group: 'view', label: 'commandPalette', icon: 'search', shortcut: 'Mod+Shift+p', handlesCode: true,
        run: function (ed) { ed.openCommandPalette(); } },
      { name: 'customizeToolbar', group: 'view', label: 'customizeToolbar', icon: 'theme-select', hidden: true, handlesCode: true,
        run: function (ed) { ed.openToolbarCustomize(); } },
      { name: 'customizeRibbon', group: 'view', label: 'customizeRibbon', icon: 'theme-select', hidden: true, handlesCode: true,
        run: function (ed) { ed.openRibbonCustomize(); } },
      { name: 'linkEdit', group: 'link', label: 'link', icon: 'link', hidden: true, contextual: 'link', ribbonOrder: 10,
        enabled: function (ed) { return !!ed._linkAtCaret(); },
        run: function (ed) { ed.openModal('link', { target: ed._linkAtCaret() }); } },
      { name: 'unlink', group: 'link', label: 'unlink', icon: 'unlink', hidden: true, contextual: 'link', ribbonOrder: 20,
        enabled: function (ed) { return !!ed._linkAtCaret(); },
        run: function (ed) {
          var a = ed._linkAtCaret();
          if (a) { ed._pushHistory(); AuroraDocs.unwrap(a); ed.afterEdit(); }
        } },
      { name: 'imageEdit', group: 'image', label: 'editImage', icon: 'image', hidden: true, contextual: 'image', ribbonOrder: 10,
        enabled: function (ed) { return !!ed._imageAtCaret(); },
        run: function (ed) { var img = ed._imageAtCaret(); if (img) ed.openModal('image', { target: img }); } },
      { name: 'imageRemove', group: 'image', label: 'removeMedia', icon: 'image', hidden: true, contextual: 'image', ribbonOrder: 20,
        enabled: function (ed) { return !!ed._imageAtCaret(); },
        run: function (ed) {
          var img = ed._imageAtCaret();
          if (img) ed._removeImage(img);
        } },
      { name: 'readOnly', group: 'view', type: 'button', label: 'readOnly', handlesCode: true,
        run: function (ed) { ed.setReadOnly(!ed.isReadOnly()); },
        active: function (ed) { return ed.isReadOnly(); } },
      { name: 'emoji', group: 'insert', type: 'popover', label: 'emoji', handlesCode: false,
        defaultToolbar: false,
        popover: function (ed) { return ed._charPopover(); } }
    ];
    extra.forEach(function (c) {
      if (self.features[c.name] === false) return;
      self.commands.set(c.name, Object.assign({ type: 'button' }, c));
    });
  };

  /**
   * Print settings, shared by print() and printPreview():
   *
   *   pageSize   'auto' (the browser's default), 'A4', 'Letter', 'Legal', …; with page
   *              numbers on, the paginator uses A4 for 'auto' because no browser exposes
   *              its default paper size
   *   margin     any CSS length, or { top, right, bottom, left }
   *   header     running header text; {title}, {date}, {url} are replaced
   *   footer     running footer text
   *   pageNumbers  prints "Page X of Y" on every page; Chrome ignores the @page margin
   *                boxes, so the print document also lays the content out into pages
   *   title      prints the document title in the page header when no header is set
   */
  P._printConfig = function () {
    var cfg = this.options.print === true ? {} : (this.options.print || {});
    var margin = cfg.margin === undefined ? '18mm' : cfg.margin;
    if (margin && typeof margin === 'object') {
      margin = [margin.top || '18mm', margin.right || '18mm', margin.bottom || '18mm', margin.left || '18mm'].join(' ');
    }
    return {
      pageSize: cfg.pageSize || 'auto',
      margin: margin || '18mm',
      header: cfg.header === undefined ? '' : String(cfg.header),
      footer: cfg.footer === undefined ? '' : String(cfg.footer),
      pageNumbers: cfg.pageNumbers !== false,
      title: cfg.title !== false
    };
  };

  /** Fills {title}, {date}, {url} and {page} in running header/footer text. */
  P._printTokens = function (text) {
    var title = this.options.title || this.options.id || document.title || 'AuroraDocs';
    var date = '';
    try { date = new Date().toLocaleDateString(this.options.lang || undefined); } catch (e) { date = new Date().toDateString(); }
    var url = '';
    try { url = location.href; } catch (e) { url = ''; }
    return String(text)
      .replace(/\{title\}/g, title)
      .replace(/\{date\}/g, date)
      .replace(/\{url\}/g, url)
      .replace(/\{page\}/g, '');
  };

  /* ---------- block operations ---------- */

  /** Inserts a page break at the caret. It prints (and exports to .docx) as a page break. */
  P.insertPageBreak = function () {
    this._pushHistory();
    var block = this._selectedBlocks()[0];
    var hr = document.createElement('hr');
    hr.className = 'page-break';
    hr.setAttribute('aria-label', this.t('pageBreak') || 'Page break');
    var p = document.createElement('p');
    p.appendChild(document.createElement('br'));
    if (block && block.parentNode) {
      block.parentNode.insertBefore(hr, block.nextSibling);
      hr.parentNode.insertBefore(p, hr.nextSibling);
    } else {
      this.editable.appendChild(hr);
      this.editable.appendChild(p);
    }
    this._placeCaret(p);
    this.afterEdit();
  };

  P.insertHorizontalRule = function () {
    this._pushHistory();
    var r = this._currentRange() || this._restoreRange();
    var hr = document.createElement('hr');
    var block = this._selectedBlocks()[0];
    if (block && block.parentNode) {
      block.parentNode.insertBefore(hr, block.nextSibling);
      var p = document.createElement('p');
      p.appendChild(document.createElement('br'));
      hr.parentNode.insertBefore(p, hr.nextSibling);
      this._placeCaret(p);
    } else {
      this.editable.appendChild(hr);
    }
    this.afterEdit();
  };

  /** Toggles a <pre> block. Lines inside a code block keep their line breaks. */
  P.toggleCodeBlock = function () {
    this._pushHistory();
    var blocks = this._selectedBlocks();
    var isPre = blocks.length && blocks.every(function (b) { return b.nodeName === 'PRE'; });
    var ed = this.editable;
    if (isPre) {
      blocks.forEach(function (b) {
        var p = document.createElement('p');
        p.textContent = b.textContent;
        b.parentNode.replaceChild(p, b);
        selectNode(p);
      });
    } else {
      blocks.forEach(function (b) {
        if (b.nodeName === 'PRE' || b.parentNode === ed && b.nodeName === 'LI') return;
        var pre = document.createElement('pre');
        pre.textContent = b.textContent;
        b.parentNode.replaceChild(pre, b);
        selectNode(pre);
      });
    }
    this.afterEdit();
  };

  /** Toggles a blockquote around the selected blocks. */
  P.toggleBlockQuote = function () {
    this._pushHistory();
    var blocks = this._selectedBlocks();
    // A quote is a blockquote that wraps the selected paragraphs, so look up the enclosing one too.
    var quotes = [];
    blocks.forEach(function (b) {
      var q = b.nodeName === 'BLOCKQUOTE' ? b : enclosing(b, 'BLOCKQUOTE', this.editable);
      if (q && quotes.indexOf(q) < 0) quotes.push(q);
    }, this);
    var isQuote = blocks.length && quotes.length && blocks.every(function (b) {
      return b.nodeName === 'BLOCKQUOTE' || enclosing(b, 'BLOCKQUOTE', this.editable);
    }, this);
    if (isQuote) {
      quotes.forEach(function (q) {
        var parent = q.parentNode;
        while (q.firstChild) parent.insertBefore(q.firstChild, q);
        parent.removeChild(q);
      });
    } else {
      var first = blocks[0];
      if (!first) return;
      var bq = document.createElement('blockquote');
      first.parentNode.insertBefore(bq, first);
      blocks.forEach(function (b) { bq.appendChild(b); });
      selectNode(bq);
    }
    this.afterEdit();
  };

  /* ---------- editor modes ---------- */

  // A transformed, filtered or contained ancestor becomes the containing block for a fixed
  // descendant, so `position: fixed` would cover that ancestor instead of the viewport and its
  // overflow would clip the editor. Fullscreen moves the root out to <body> when that is the case.
  function fixedContainingBlock(el) {
    var doc = el.ownerDocument || document;
    var view = doc.defaultView;
    if (!view) return null;
    for (var node = el.parentElement; node && node !== doc.documentElement; node = node.parentElement) {
      var cs = view.getComputedStyle(node);
      if (!cs) continue;
      if ((cs.transform && cs.transform !== 'none')
        || (cs.translate && cs.translate !== 'none')
        || (cs.rotate && cs.rotate !== 'none')
        || (cs.scale && cs.scale !== 'none')
        || (cs.perspective && cs.perspective !== 'none')
        || (cs.filter && cs.filter !== 'none')
        || (cs.backdropFilter && cs.backdropFilter !== 'none')
        || (cs.containerType && cs.containerType !== 'normal')
        || (cs.contentVisibility && cs.contentVisibility !== 'visible')
        || /(paint|layout|strict|content)/.test(cs.contain || '')
        || /(transform|perspective|filter|contain)/.test(cs.willChange || '')) return node;
    }
    return null;
  }

  // The properties an ancestor selector can change on the root or its chrome. The snapshot is taken
  // while the root is still in place and diffed after the move, so only values the move actually
  // changed are written back; layout the fullscreen class owns (position, inset, width, height) is
  // deliberately absent.
  var FULLSCREEN_STYLE_PROPS = [
    'color', 'background-color', 'background-image', 'background-position', 'background-size', 'background-repeat',
    'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
    'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
    'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
    'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
    'box-shadow', 'outline-color', 'outline-width', 'outline-style',
    'font-family', 'font-size', 'font-weight', 'font-style', 'font-variant', 'line-height',
    'letter-spacing', 'word-spacing', 'text-align', 'text-transform', 'text-decoration-line',
    'text-decoration-color', 'text-indent', 'white-space', 'direction', 'writing-mode',
    'opacity', 'visibility', 'fill', 'stroke', 'caret-color', 'accent-color',
    'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
    'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
    'display', 'gap', 'row-gap', 'column-gap', 'flex-direction', 'flex-wrap',
    'align-items', 'align-content', 'justify-content', 'grid-template-columns', 'grid-template-rows',
    'min-width', 'max-width', 'min-height', 'max-height'
  ];

  function styleValues(el) {
    var view = (el.ownerDocument || document).defaultView;
    var cs = view && view.getComputedStyle(el);
    if (!cs) return null;
    var values = {};
    for (var i = 0; i < FULLSCREEN_STYLE_PROPS.length; i++) {
      values[FULLSCREEN_STYLE_PROPS[i]] = cs.getPropertyValue(FULLSCREEN_STYLE_PROPS[i]);
    }
    return values;
  }

  /** A snapshot of the values a reparent can change, for the root and everything inside it. */
  function snapshotFullscreenStyles(root) {
    var nodes = [root].concat(Array.prototype.slice.call(root.querySelectorAll('*')));
    var snap = [];
    for (var i = 0; i < nodes.length; i++) {
      var values = styleValues(nodes[i]);
      if (values) snap.push({ node: nodes[i], values: values });
    }
    // A rule scoped by an ancestor can define a custom property on the root itself (e.g.
    // `#cms .aurora { --brand: … }`); the wrapper carries inherited properties, but a property
    // defined on the root has to come back inline. Descendants inherit it from the root again.
    var view = (root.ownerDocument || document).defaultView;
    var cs = view && view.getComputedStyle(root);
    if (cs && snap[0]) {
      var custom = {};
      for (var j = 0; j < cs.length; j++) {
        var name = cs[j];
        if (name.slice(0, 2) === '--') custom[name] = cs.getPropertyValue(name);
      }
      snap[0].custom = custom;
    }
    return snap;
  }

  /** Re-applies only the values the move changed, remembering what to remove on exit. */
  function applyFullscreenStyles(snap) {
    var changes = [];
    for (var i = 0; i < snap.length; i++) {
      var entry = snap[i], node = entry.node;
      var view = (node.ownerDocument || document).defaultView;
      var cs = view && view.getComputedStyle(node);
      if (!cs) continue;
      var values = entry.values;
      for (var prop in values) {
        if (!Object.prototype.hasOwnProperty.call(values, prop)) continue;
        var wanted = values[prop];
        if (!wanted || cs.getPropertyValue(prop) === wanted) continue;
        changes.push({
          node: node, prop: prop,
          value: node.style.getPropertyValue(prop), priority: node.style.getPropertyPriority(prop)
        });
        node.style.setProperty(prop, wanted, 'important');
      }
      if (entry.custom) {
        for (var name in entry.custom) {
          if (!Object.prototype.hasOwnProperty.call(entry.custom, name)) continue;
          var customValue = entry.custom[name];
          if (!customValue || cs.getPropertyValue(name) === customValue) continue;
          changes.push({
            node: node, prop: name,
            value: node.style.getPropertyValue(name), priority: node.style.getPropertyPriority(name)
          });
          node.style.setProperty(name, customValue);
        }
      }
    }
    return changes;
  }

  function restoreFullscreenStyles(changes) {
    for (var i = changes.length - 1; i >= 0; i--) {
      var change = changes[i];
      if (change.value) change.node.style.setProperty(change.prop, change.value, change.priority);
      else change.node.style.removeProperty(change.prop);
    }
  }

  /** Custom properties are inherited from ancestors; a display:contents host keeps them without a box. */
  function copyAncestorStyleContext(el, host) {
    var doc = el.ownerDocument || document;
    var view = doc.defaultView;
    if (!view) return;
    var chain = [];
    for (var p = el.parentElement; p && p !== doc.documentElement; p = p.parentElement) chain.unshift(p);
    for (var i = 0; i < chain.length; i++) {
      var cs = view.getComputedStyle(chain[i]);
      for (var j = 0; j < cs.length; j++) {
        var name = cs[j];
        if (name.slice(0, 2) === '--') host.style.setProperty(name, cs.getPropertyValue(name));
      }
    }
  }

  /** Moves the root to <body> for the duration of fullscreen, then puts it back. */
  P._breakOutFullscreen = function (on) {
    var doc = this.root.ownerDocument || document;
    if (on) {
      if (this.root.parentNode === doc.body || !fixedContainingBlock(this.root)) return;
      var active = doc.activeElement;
      this._fullscreenHome = { parent: this.root.parentNode, next: this.root.nextSibling };
      this._fullscreenStyle = snapshotFullscreenStyles(this.root);
      var host = doc.createElement('div');
      host.className = 'aurora-fullscreen-host';
      host.style.cssText = 'display:contents';
      copyAncestorStyleContext(this.root, host);
      doc.body.appendChild(host);
      host.appendChild(this.root);
      this._fullscreenHost = host;
      this._fullscreenStyleChanges = applyFullscreenStyles(this._fullscreenStyle);
      // Moving a focused node can drop focus; put it back on whatever the reader was using.
      if (active && this.root.contains(active) && typeof active.focus === 'function') {
        try { active.focus({ preventScroll: true }); } catch (e) { active.focus(); }
      }
      return;
    }
    var home = this._fullscreenHome;
    this._fullscreenHome = null;
    if (home) {
      if (home.parent && home.parent.isConnected) {
        home.parent.insertBefore(this.root, home.next && home.next.parentNode === home.parent ? home.next : null);
      } else {
        doc.body.appendChild(this.root);
      }
    }
    if (this._fullscreenHost && this._fullscreenHost.parentNode) this._fullscreenHost.parentNode.removeChild(this._fullscreenHost);
    this._fullscreenHost = null;
    // Back among its ancestors first, so removing the inline copies cannot flash the unstyled state.
    if (this._fullscreenStyleChanges) restoreFullscreenStyles(this._fullscreenStyleChanges);
    this._fullscreenStyle = null;
    this._fullscreenStyleChanges = null;
  };

  // The class rule is the fallback; the same layout is also written inline with !important, because
  // a host page rule such as `#app .aurora { position: relative !important }` outranks every
  // stylesheet selector. An inline important value wins over that, and it is removed on exit.
  function fullscreenLayout() {
    var view = (typeof window !== 'undefined' && window) || {};
    var dvh = view.CSS && view.CSS.supports && view.CSS.supports('height', '100dvh');
    return [
      ['position', 'fixed'], ['inset', '0'], ['z-index', '10000'],
      ['width', '100%'], ['height', dvh ? '100dvh' : '100%'], ['max-width', 'none'],
      ['border-radius', '0'], ['margin', '0'], ['display', 'flex'],
      ['flex-direction', 'column'], ['overscroll-behavior', 'contain']
    ];
  }

  P._applyFullscreenLayout = function () {
    if (this._fullscreenLayout) return;
    var layout = fullscreenLayout(), saved = [];
    for (var i = 0; i < layout.length; i++) {
      var prop = layout[i][0];
      saved.push({
        prop: prop,
        value: this.root.style.getPropertyValue(prop),
        priority: this.root.style.getPropertyPriority(prop)
      });
      this.root.style.setProperty(prop, layout[i][1], 'important');
    }
    this._fullscreenLayout = saved;
  };

  P._clearFullscreenLayout = function () {
    var saved = this._fullscreenLayout;
    if (!saved) return;
    this._fullscreenLayout = null;
    for (var i = saved.length - 1; i >= 0; i--) {
      var item = saved[i];
      if (item.value) this.root.style.setProperty(item.prop, item.value, item.priority);
      else this.root.style.removeProperty(item.prop);
    }
  };

  /**
   * The page behind a fullscreen editor must not scroll: its scrollbar takes width from the mode,
   * and the page moves under a box that already covers it. The two overflow values come back with
   * their priority on exit, so a host's own setup is kept.
   */
  P._lockPageScroll = function (on) {
    if (typeof document === 'undefined' || !document.body) return;
    if (on) {
      if (this._pageScrollSaved) return;
      this._pageScrollSaved = [document.documentElement, document.body].map(function (node) {
        return {
          node: node,
          value: node.style.getPropertyValue('overflow'),
          priority: node.style.getPropertyPriority('overflow')
        };
      });
      this._pageScrollSaved.forEach(function (item) {
        item.node.style.setProperty('overflow', 'hidden', 'important');
      });
      return;
    }
    var saved = this._pageScrollSaved;
    if (!saved) return;
    this._pageScrollSaved = null;
    saved.forEach(function (item) {
      if (item.value) item.node.style.setProperty('overflow', item.value, item.priority);
      else item.node.style.removeProperty('overflow');
    });
  };

  P.toggleFullscreen = function () {
    var on = !this._fullscreen;
    this._fullscreen = on;
    // Take the inline layout off first, so the move home and the style restore see the page's own
    // inline values and not the ones this mode wrote.
    if (!on) {
      this._clearFullscreenLayout();
      this._lockPageScroll(false);
      this._breakOutFullscreen(false);
    }
    this.root.classList.toggle('aurora-fullscreen', on);
    if (on) {
      this._breakOutFullscreen(true);
      this._applyFullscreenLayout();
      this._lockPageScroll(true);
    }
    this._setFullscreenToolbar(on);
    this._fullscreenPrintHook(on);
    this.emit('fullscreen', { on: on });
    this._updateState && this._updateState();
  };

  /** True when the visible area is a phone's: a narrow window, or a short one in landscape. */
  P._fsNarrow = function () {
    if (typeof window === 'undefined') return false;
    var vv = window.visualViewport;
    var w = vv && vv.width ? vv.width : window.innerWidth;
    var h = vv && vv.height ? vv.height : window.innerHeight;
    return w <= 560 || h <= 420;
  };

  /** Opens the folded bar. The keyboard path moves the focus to the first command. */
  P._fsShowBar = function (focusFirst) {
    var tb = this.toolbar;
    if (!tb) return;
    var ed = this.editable;
    var top = ed ? ed.scrollTop : 0;
    tb.classList.add('aurora-tb-show');
    var grip = tb.querySelector('.aurora-fs-grip');
    if (grip) grip.setAttribute('aria-expanded', 'true');
    // The bar hides its overflow commands only while this mode is on, so it is laid out again now
    // that its own rule applies; that is what turns the open bar into one row with More.
    if (typeof this._layoutFlatToolbar === 'function') this._layoutFlatToolbar();
    if (focusFirst) {
      var first = tb.querySelector('.aurora-btn:not([disabled])');
      if (first) first.focus({ preventScroll: true });
    }
    // The bar grows above the text, which moves the page under the caret: put it back.
    var restore = function () { if (ed) ed.scrollTop = top; };
    restore();
    (window.requestAnimationFrame || function (fn) { setTimeout(fn, 0); })(restore);
  };

  /**
   * Folds the bar back to the grip, where a focus cannot open it by itself. Folding shortens the bar
   * above the text, so the scroll position and the selection come back exactly where they were.
   */
  P._fsFoldBar = function (focusGrip) {
    var tb = this.toolbar;
    if (!tb) return;
    var ed = this.editable;
    var top = ed ? ed.scrollTop : 0, left = ed ? ed.scrollLeft : 0;
    var range = !focusGrip && this._currentRange ? this._currentRange() : null;
    if (range) range = range.cloneRange();
    tb.classList.remove('aurora-tb-show');
    var grip = tb.querySelector('.aurora-fs-grip');
    if (grip) {
      grip.setAttribute('aria-expanded', 'false');
      if (focusGrip) grip.focus({ preventScroll: true });
    }
    var restore = function () {
      if (!ed) return;
      ed.scrollTop = top;
      ed.scrollLeft = left;
      if (range) {
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      }
    };
    restore();
    (window.requestAnimationFrame || function (fn) { setTimeout(fn, 0); })(restore);
  };

  /** A command chosen from the folded bar folds it again, so the text keeps the room. */
  P._fsAfterCommand = function (cmd) {
    var tb = this.toolbar;
    if (!tb || !this._fsToolbarFolded) return;
    if (!cmd || cmd.name === 'fullscreen') return;
    // A panel is anchored to its button, so its command keeps the bar open until the panel closes.
    if (cmd.type === 'popover' || typeof cmd.popover === 'function') return;
    if (!tb.classList.contains('aurora-tb-show')) return;
    this._fsFoldBar(false);
  };

  /** Alt+F10 puts the keyboard on the toolbar, as a desktop program does. */
  P._fsToolbarKey = function (e) {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.key !== 'F10') return;
    var tb = this.toolbar;
    if (!tb) return;
    e.preventDefault();
    if (this._fsToolbarFolded) { this._fsShowBar(true); return; }
    var first = tb.querySelector('.aurora-btn:not([disabled]), .aurora-fs-grip');
    if (first) first.focus({ preventScroll: true });
  };

  /**
   * The grip is a button, so a reader without a pointer has a focus stop and a way to open the
   * bar. It is rebuilt with the toolbar, because a render clears the bar.
   */
  P._appendFoldGrip = function () {
    var self = this, tb = this.toolbar;
    if (!tb || !this._fsToolbarFolded) return;
    var grip = tb.querySelector('.aurora-fs-grip');
    if (!grip) {
      grip = document.createElement('button');
      grip.type = 'button';
      grip.className = 'aurora-fs-grip';
      grip.setAttribute('aria-label', this.t('showToolbar'));
      grip.setAttribute('aria-expanded', 'false');
      grip.addEventListener('click', function () { self._fsShowBar(true); });
      tb.insertBefore(grip, tb.firstChild);
    }
    // A phone folds the bar, so the command that leaves the mode must stay in reach even when the
    // bar is shut. It sits in the corner beside the grip and works in both states.
    var exit = tb.querySelector('.aurora-fs-exit');
    if (!exit) {
      exit = document.createElement('button');
      exit.type = 'button';
      exit.className = 'aurora-fs-exit';
      exit.setAttribute('aria-label', this.t('exitFullscreen'));
      exit.textContent = '\u00d7';
      exit.addEventListener('mousedown', function (e) { e.preventDefault(); });
      exit.addEventListener('click', function () {
        if (self._fullscreen) self.toggleFullscreen();
        if (self.editable) self.editable.focus({ preventScroll: true });
      });
      tb.appendChild(exit);
    }
    if (!this._fsGripKey) {
      this._fsGripKey = function (e) {
        if (e.key !== 'Escape' || !tb.classList.contains('aurora-tb-show')) return;
        e.preventDefault();
        e.stopPropagation();
        self._fsFoldBar(true);
      };
      tb.addEventListener('keydown', this._fsGripKey);
    }
    grip.setAttribute('aria-expanded', String(tb.classList.contains('aurora-tb-show')));
  };

  // A phone has no room for a row of buttons above the text, so fullscreen there folds the toolbar
  // to a short grip. A touch opens it, a second touch on the text folds it, Enter on the grip opens
  // it for the keyboard, and a window that is widened again brings the whole bar back, because the
  // fold is checked on every resize. The check reads the visible area, so a keyboard that covers
  // half the screen, or a phone held sideways, folds the bar too.
  P._setFullscreenToolbar = function (on, resized) {
    var self = this, tb = this.toolbar;
    if (!tb) return;
    var fold = !!(on && this._fsNarrow() && !this.options.autoHideToolbar);
    this.root.classList.toggle('aurora-fs-compact', fold);
    if (on && !this._fsResize) {
      this._fsResize = function () { self._setFullscreenToolbar(true, true); };
      window.addEventListener('resize', this._fsResize);
      if (window.visualViewport) window.visualViewport.addEventListener('resize', this._fsResize);
    }
    if (on && !this._fsKey) {
      this._fsKey = function (e) { self._fsToolbarKey(e); };
      document.addEventListener('keydown', this._fsKey, true);
    }
    if (!on && this._fsResize) {
      window.removeEventListener('resize', this._fsResize);
      if (window.visualViewport) window.visualViewport.removeEventListener('resize', this._fsResize);
      this._fsResize = null;
    }
    if (!on && this._fsKey) {
      document.removeEventListener('keydown', this._fsKey, true);
      this._fsKey = null;
    }
    if (fold === !!this._fsToolbarFolded) return;
    this._fsToolbarFolded = fold;
    if (fold) {
      this._setupAutoHide();
      // The bar stays folded until a pointer on the text or the grip opens it. One pointer event
      // covers mouse, touch and pen, so a tap cannot toggle the bar twice.
      if (!this._fsWake) {
        this._fsWake = function (e) {
          if (e.target.closest && e.target.closest('.aurora-fs-grip')) return;
          if (tb.contains(e.target)) return;
          if (tb.classList.contains('aurora-tb-show')) self._fsFoldBar(false);
          else self._fsShowBar(false);
        };
        this.main.addEventListener('pointerdown', this._fsWake, true);
      }
      if (!resized) tb.classList.remove('aurora-tb-show');
      this._appendFoldGrip();
    } else {
      this._teardownAutoHide();
      if (this._fsWake) {
        this.main.removeEventListener('pointerdown', this._fsWake, true);
        this._fsWake = null;
      }
      var grip = tb.querySelector('.aurora-fs-grip');
      if (grip && grip.parentNode) grip.parentNode.removeChild(grip);
      var exit = tb.querySelector('.aurora-fs-exit');
      if (exit && exit.parentNode) exit.parentNode.removeChild(exit);
      if (this._fsGripKey) {
        tb.removeEventListener('keydown', this._fsGripKey);
        this._fsGripKey = null;
      }
    }
  };

  /**
   * A browser print of the page while the editor fills the window would print one viewport-tall box
   * instead of the document. The editor leaves fullscreen for the print and comes back after it.
   * The listeners last for one fullscreen pass, so nothing is left on the page when the mode ends.
   */
  P._fullscreenPrintHook = function (on) {
    var self = this;
    var want = !!(on || this._fsPrintResume);
    if (want && !this._onBeforePrint) {
      this._onBeforePrint = function () {
        if (!self._fullscreen) return;
        self._fsPrintResume = true;
        self.toggleFullscreen();
      };
      this._onAfterPrint = function () {
        if (!self._fsPrintResume) return;
        self._fsPrintResume = false;
        self.toggleFullscreen();
      };
      window.addEventListener('beforeprint', this._onBeforePrint);
      window.addEventListener('afterprint', this._onAfterPrint);
      return;
    }
    if (!want && this._onBeforePrint) {
      window.removeEventListener('beforeprint', this._onBeforePrint);
      window.removeEventListener('afterprint', this._onAfterPrint);
      this._onBeforePrint = null;
      this._onAfterPrint = null;
    }
  };

  /**
   * The lock is a view-only state for publishing: no editing, no toolbar, and a context menu with
   * only print and fullscreen. Unlike Read-only it cannot be undone from the page; the caller
   * unlocks it with setLocked(false). Print and fullscreen stay available while locked.
   */
  P.isLocked = function () { return !!this._locked; };

  P.setLocked = function (on) {
    this._locked = !!on;
    var locked = this._locked;
    this.root.classList.toggle('aurora-locked', locked);
    this.editable.setAttribute('contenteditable', locked ? 'false' : 'true');
    // The toolbar is hidden and stays hidden: auto-hide and the pin cannot show it while locked.
    // The pin is removed too, so a locked editor has no control for opening the toolbar.
    if (this.toolbar) {
      this.toolbar.hidden = locked;
      this.toolbar.setAttribute('aria-hidden', locked ? 'true' : 'false');
      if (locked) this.toolbar.classList.remove('aurora-tb-show', 'aurora-tb-pinned');
      var pin = this.toolbar.querySelector('.aurora-tb-pin');
      if (locked && pin) pin.parentNode.removeChild(pin);
      if (!locked && this.options.autoHideToolbar && !this.toolbar.querySelector('.aurora-tb-pin')) {
        if (typeof this._appendAutoHidePin === 'function') this._appendAutoHidePin();
      }
    }
    this.emit('locked', { on: locked });
    if (typeof this._updateState === 'function') this._updateState();
  };

  P.isReadOnly = function () { return !!this._readOnly; };

  P.setReadOnly = function (on) {
    // A locked editor stays locked: read-only cannot release it, and releasing read-only does not unlock it.
    if (this._locked) return;
    this._readOnly = !!on;
    this.editable.setAttribute('contenteditable', on ? 'false' : 'true');
    this.root.classList.toggle('aurora-readonly', !!on);
    if (this._updateToolbarMode) this._updateToolbarMode();
    this.emit('readonly', { on: !!on });
    this._updateState && this._updateState();
  };

  /**
   * Lays the print document into page boxes with the header, footer and "Page N of M" on each
   * page. Chrome ignores @page margin boxes, so this is what shows page numbers there. The function
   * is serialised into the print window, which has no editor scripts. It builds fresh nodes from a
   * saved copy of the content on each pass, so it runs at once, again on load and before print.
   */
  function printPaginate(cfg) {
    if (!cfg) return;
    // The CSS named page sizes.
    var SIZES = {
      a3: ['297mm', '420mm'], a4: ['210mm', '297mm'], a5: ['148mm', '210mm'],
      b4: ['250mm', '353mm'], b5: ['176mm', '250mm'], 'jis-b4': ['257mm', '364mm'],
      'jis-b5': ['182mm', '257mm'], letter: ['215.9mm', '279.4mm'],
      legal: ['215.9mm', '355.6mm'], ledger: ['11in', '17in']
    };
    var rawSize = String(cfg.pageSize || 'auto').trim().toLowerCase();
    var landscape = /\blandscape\b/.test(rawSize);
    var sizeKey = rawSize.replace(/\b(portrait|landscape)\b/g, '').trim();
    var pair = SIZES[sizeKey];
    if (!pair) {
      var parts = sizeKey.split(/\s+/);
      if (parts.length === 2 && /^\d*\.?\d+(mm|cm|in|pt|px)$/.test(parts[0])
        && /^\d*\.?\d+(mm|cm|in|pt|px)$/.test(parts[1])) pair = parts;
    }
    // Browsers do not expose their default paper size, so 'auto' and any unknown name use A4.
    if (!pair) pair = SIZES.a4;
    if (landscape) pair = [pair[1], pair[0]];

    var content = document.getElementById('print-content');
    if (!content) return;
    var sourceHtml = content.innerHTML;
    var oldRunning = document.querySelectorAll('body > .running');
    var i;
    for (i = 0; i < oldRunning.length; i++) oldRunning[i].parentNode.removeChild(oldRunning[i]);
    content.parentNode.removeChild(content);
    var rule = document.createElement('style');
    rule.id = 'print-page-rule';
    rule.textContent = '@page{size:' + pair[0] + ' ' + pair[1] + ';margin:0}';
    document.head.appendChild(rule);

    var probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;box-sizing:border-box;width:'
      + pair[0] + ';height:' + pair[1] + ';padding:' + cfg.margin;
    document.body.appendChild(probe);
    var box = probe.getBoundingClientRect();
    var probeStyle = getComputedStyle(probe);
    var innerH = box.height - (parseFloat(probeStyle.paddingTop) || 0)
      - (parseFloat(probeStyle.paddingBottom) || 0);
    probe.parentNode.removeChild(probe);

    var wrap = null;
    var pages = [];
    var current = null;
    var bodyH = 0;

    function buildPage() {
      var page = document.createElement('div');
      page.className = 'print-page';
      page.style.width = pair[0];
      page.style.height = pair[1];
      page.style.padding = cfg.margin;
      var top = document.createElement('div');
      top.className = 'running running-top';
      top.setAttribute('aria-hidden', 'true');
      top.textContent = cfg.header || '';
      var body = document.createElement('div');
      body.className = 'print-page-body';
      body.style.height = bodyH + 'px';
      var foot = document.createElement('div');
      foot.className = 'print-page-footer';
      var bottom = document.createElement('div');
      bottom.className = 'running running-bottom';
      bottom.setAttribute('aria-hidden', 'true');
      bottom.textContent = cfg.footer || '';
      var number = document.createElement('div');
      number.className = 'print-page-number';
      number.textContent = 'Page 1 of 1';
      foot.appendChild(bottom);
      foot.appendChild(number);
      page.appendChild(top);
      page.appendChild(body);
      page.appendChild(foot);
      return { el: page, body: body, top: top, foot: foot, number: number };
    }
    function fits() { return current.body.scrollHeight <= bodyH + 1; }
    function hasContent() { return current.body.childNodes.length > 0; }
    function newPage() {
      current = buildPage();
      wrap.appendChild(current.el);
      pages.push(current);
    }
    function isBreak(node) {
      return !!(node && node.nodeType === 1 && node.classList && node.classList.contains('page-break'));
    }
    var BLOCKS = /^(P|DIV|H[1-6]|UL|OL|LI|TABLE|THEAD|TBODY|TFOOT|TR|BLOCKQUOTE|FIGURE|SECTION|ARTICLE|PRE|DL|DT|DD)$/;
    function hasBlockChildren(el) {
      for (var k = 0; k < el.children.length; k++) {
        if (BLOCKS.test(el.children[k].tagName)) return true;
      }
      return false;
    }
    function pieceFits(piece) {
      var body = current.body;
      body.appendChild(piece);
      var ok = fits();
      body.removeChild(piece);
      return ok;
    }
    function locate(el, offset) {
      var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null, false);
      var pos = 0, node, last = null;
      while ((node = walker.nextNode())) {
        var len = node.nodeValue.length;
        if (offset <= pos + len) return [node, offset - pos];
        pos += len;
        last = node;
      }
      return last ? [last, last.nodeValue.length] : [el, el.childNodes.length];
    }
    function sliceElement(el, start, end) {
      var clone = el.cloneNode(false);
      if (end <= start) return clone;
      var full = el.textContent || '';
      var a = start === 0 ? [el, 0] : locate(el, start);
      var b = end >= full.length ? [el, el.childNodes.length] : locate(el, end);
      var range = document.createRange();
      range.setStart(a[0], a[1]);
      range.setEnd(b[0], b[1]);
      clone.appendChild(range.cloneContents());
      return clone;
    }
    function splitInline(el) {
      var text = el.textContent || '';
      if (!/\S/.test(text)) return;
      if (el.querySelector && el.querySelector('img,svg,video,canvas,table,figure,pre,hr')) return;
      if (el.parentNode) el.parentNode.removeChild(el);
      var remaining = el;
      while (remaining && /\S/.test(remaining.textContent || '')) {
        if (pieceFits(remaining)) {
          current.body.appendChild(remaining);
          return;
        }
        var full = remaining.textContent || '';
        var ends = [], re = /\S+/g, match;
        while ((match = re.exec(full))) ends.push(match.index + match[0].length);
        var lo = 0, hi = ends.length - 1, best = -1;
        while (lo <= hi) {
          var mid = (lo + hi) >> 1;
          if (pieceFits(sliceElement(remaining, 0, ends[mid]))) { best = mid; lo = mid + 1; }
          else hi = mid - 1;
        }
        if (best < 0) {
          if (hasContent()) { newPage(); continue; }
          best = 0;
        }
        var cut = ends[best];
        current.body.appendChild(sliceElement(remaining, 0, cut));
        remaining = sliceElement(remaining, cut, full.length);
        if (/\S/.test(remaining.textContent || '') && !fits()) newPage();
      }
    }
    function splitTable(table) {
      var heads = [], cols = [], rows = [];
      var k;
      for (k = 0; k < table.children.length; k++) {
        var part = table.children[k];
        if (part.tagName === 'THEAD') {
          for (var h = 0; h < part.children.length; h++) {
            if (part.children[h].tagName === 'TR') heads.push(part.children[h]);
          }
        } else if (part.tagName === 'TR') {
          rows.push(part);
        } else if (part.tagName === 'TBODY' || part.tagName === 'TFOOT') {
          for (var r = 0; r < part.children.length; r++) {
            if (part.children[r].tagName === 'TR') rows.push(part.children[r]);
          }
        } else {
          cols.push(part);
        }
      }
      if (table.parentNode) table.parentNode.removeChild(table);
      var tbody = null;
      function openTable() {
        var shell = table.cloneNode(false);
        for (var c = 0; c < cols.length; c++) shell.appendChild(cols[c].cloneNode(true));
        if (heads.length) {
          var thead = document.createElement('thead');
          for (var j = 0; j < heads.length; j++) thead.appendChild(heads[j].cloneNode(true));
          shell.appendChild(thead);
        }
        tbody = document.createElement('tbody');
        shell.appendChild(tbody);
        current.body.appendChild(shell);
      }
      openTable();
      for (k = 0; k < rows.length; k++) {
        tbody.appendChild(rows[k]);
        if (fits()) continue;
        if (tbody.childNodes.length > 1) {
          tbody.removeChild(rows[k]);
          newPage();
          openTable();
          tbody.appendChild(rows[k]);
        }
      }
    }
    function splitChildren(el) {
      var kids = [];
      var k;
      for (k = 0; k < el.childNodes.length; k++) kids.push(el.childNodes[k]);
      if (el.parentNode) el.parentNode.removeChild(el);
      var shell = null;
      function openShell() {
        shell = el.cloneNode(false);
        current.body.appendChild(shell);
      }
      for (k = 0; k < kids.length; k++) {
        var kid = kids[k];
        if (kid.nodeType === 3 && !/\S/.test(kid.nodeValue)) continue;
        if (isBreak(kid)) {
          if (hasContent()) { newPage(); shell = null; }
          continue;
        }
        if (!shell) openShell();
        shell.appendChild(kid);
        if (fits()) continue;
        if (shell.childNodes.length > 1) {
          shell.removeChild(kid);
          newPage();
          openShell();
          shell.appendChild(kid);
          if (fits()) continue;
        }
        shell.removeChild(kid);
        if (!shell.childNodes.length && shell.parentNode) shell.parentNode.removeChild(shell);
        shell = null;
        current.body.appendChild(kid);
        if (!fits()) splitNode(kid);
      }
    }
    function splitNode(node) {
      if (!node || node.nodeType !== 1) return;
      if (node.tagName === 'TABLE') { splitTable(node); return; }
      if (hasBlockChildren(node)) { splitChildren(node); return; }
      splitInline(node);
    }
    function place(node) {
      if (isBreak(node)) {
        if (hasContent()) newPage();
        return;
      }
      if (node.nodeType === 3 && !/\S/.test(node.nodeValue)) return;
      var had = hasContent();
      current.body.appendChild(node);
      if (fits()) return;
      if (!had) { splitNode(node); return; }
      current.body.removeChild(node);
      newPage();
      current.body.appendChild(node);
      if (!fits()) splitNode(node);
    }
    function render() {
      if (wrap && wrap.parentNode) wrap.parentNode.removeChild(wrap);
      wrap = document.createElement('div');
      wrap.className = 'print-pages';
      document.body.appendChild(wrap);
      pages = [];
      var sample = buildPage();
      wrap.appendChild(sample.el);
      bodyH = Math.max(1, innerH - sample.top.offsetHeight - sample.foot.offsetHeight);
      sample.body.style.height = bodyH + 'px';
      pages.push(sample);
      current = sample;
      var source = document.createElement('div');
      source.innerHTML = sourceHtml;
      var nodes = Array.prototype.slice.call(source.childNodes);
      var i;
      for (i = 0; i < nodes.length; i++) place(nodes[i]);
      while (pages.length > 1 && !pages[pages.length - 1].body.childNodes.length) {
        var last = pages.pop();
        last.el.parentNode.removeChild(last.el);
      }
      for (i = 0; i < pages.length; i++) {
        pages[i].number.textContent = 'Page ' + (i + 1) + ' of ' + pages.length;
      }
    }
    render();
    window.addEventListener('load', render);
    window.addEventListener('beforeprint', render);
  }

  /** The paged document shared by print and print preview. */
  P._printDocument = function (preview) {
    var cfg = this._printConfig();
    var title = escapeText(this.options.title || this.options.id || 'AuroraDocs');
    var html = this.getHTML();
    var header = cfg.header || (cfg.title ? '{title}' : '');
    var topText = header ? this._printTokens(header) : '';
    var bottomText = this._printTokens(cfg.footer);
    var top = escapeText(topText);
    var bottom = escapeText(bottomText);
    // Margin boxes are the only place a page counter is defined in print CSS. Chrome ignores
    // them, so when page numbers are on, the inline script below lays the document out into
    // page boxes too. Without them, the fixed header/footer still repeat on every page.
    var marginBoxes = '@page{' + (cfg.pageNumbers ? '@bottom-center{content:"Page " counter(page) " of " counter(pages);font:10px system-ui,sans-serif;color:#555}' : '') +
      (top ? '@top-center{content:"' + top.replace(/"/g, '\\"') + '";font:10px system-ui,sans-serif;color:#555}' : '') + '}';
    var css = '@page{size:' + cfg.pageSize + ';margin:' + cfg.margin + '}' + marginBoxes +
      'body{font:16px/1.5 system-ui,sans-serif;margin:0;color:#000}' +
      'table{border-collapse:collapse}td,th{border:1px solid #888;padding:4px}th{text-align:start}' +
      'img{max-width:100%}hr{border:0;border-top:1px solid #888}hr.page-break{border:0;break-after:page;page-break-after:always;height:0;margin:0}' +
      'pre{white-space:pre-wrap;background:#f3f4f6;padding:8px;break-inside:avoid}' +
      'blockquote{border-left:3px solid #888;margin-left:0;padding-left:1em}h1,h2,h3{break-after:avoid}' +
      // PDF bookmarks, so a printed PDF keeps a navigable outline (Chrome and Firefox read these).
      'h1{bookmark-level:1}h2{bookmark-level:2}h3{bookmark-level:3}h4{bookmark-level:4}h5{bookmark-level:5}h6{bookmark-level:6}' +
      'tr,img{break-inside:avoid}thead{display:table-header-group}' +
      '.footnotes{break-inside:avoid;border-top:1px solid #888;margin-top:1.5em;font-size:.9em}' +
      '.footnote-ref a{text-decoration:none;color:inherit}' +
      '.docx-header,.docx-footer{border:1px solid #bbb;padding:.5em;margin:.5em 0;font-size:.9em}' +
      '.docx-comment{background:#fff3b0}.docx-del{text-decoration:line-through;color:#b00}.docx-ins{text-decoration:underline}' +
      '.running{position:fixed;left:0;right:0;color:#555;font:10px system-ui,sans-serif;display:none}' +
      '.running-top{top:0}.running-bottom{bottom:0}' +
      '.print-page{box-sizing:border-box;overflow:hidden;background:#fff;break-after:page;page-break-after:always}' +
      '.print-page:last-child{break-after:auto;page-break-after:auto}' +
      '.print-page-body{overflow:hidden}' +
      '.print-page .running{display:block;position:static;left:auto;right:auto}' +
      '.print-page .running:empty{display:none}' +
      '.print-page-footer{display:flex;align-items:baseline;gap:12px;color:#555;font:10px system-ui,sans-serif}' +
      '.print-page-footer .running-bottom{flex:1 1 auto}' +
      '.print-page-number{flex:none;white-space:nowrap;text-align:end}' +
      '@media screen{.print-pages{padding:16px 0;background:#e5e7eb}.print-page{margin:0 auto 16px;box-shadow:0 1px 4px rgba(0,0,0,.2)}}' +
      '.preview-bar{display:flex;gap:8px;align-items:center;padding:10px 16px;background:#f3f4f6;border-bottom:1px solid #ccc;font:13px system-ui,sans-serif}' +
      '.preview-bar button{padding:6px 14px;border:1px solid #888;border-radius:5px;background:#fff;cursor:pointer}' +
      // The saved markup can carry the plugin blocks; the print window has no editor stylesheet.
      '.ad-tabs{position:relative;display:flex;flex-wrap:wrap;align-items:flex-start;border:1px solid #bbb;border-radius:6px;margin:10px 0;padding:8px}' +
      '.ad-tab{display:contents}' +
      '.ad-tab>input[type="radio"]{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}' +
      '.ad-tab>label{display:inline-block;padding:4px 10px;margin:0 4px 6px 0;border:1px solid #bbb;border-radius:5px}' +
      '.ad-tab>input[type="radio"]:checked+label{background:#444;border-color:#444;color:#fff}' +
      '.ad-tab>.ad-tab-panel{order:1;flex:1 0 100%;min-width:0;display:none;border-top:1px solid #bbb;margin-top:2px;padding-top:6px}' +
      '.ad-tab>input[type="radio"]:checked~.ad-tab-panel{display:block}' +
      '.ad-gallery{margin:10px 0}' +
      '.ad-gallery-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}' +
      '.ad-gallery-item{margin:0}' +
      '.ad-gallery-item img{display:block;max-width:100%;height:auto}' +
      '.ad-gallery-item figcaption,.ad-gallery>.ad-gallery-caption{margin-top:4px;font-size:.875em;color:#555;text-align:start}' +
      'figure,.ad-gallery,.ad-tabs{break-inside:avoid}' +
      '@media print{.preview-bar{display:none}body{margin:0}.running{display:block}}';
    var bar = preview ? '<div class="preview-bar"><strong>' + escapeText(this.t('printPreview')) + '</strong><button type="button" onclick="window.print()">' + escapeText(this.t('printNow')) + '</button></div>' : '';
    var running = '<div class="running running-top" aria-hidden="true">' + top + '</div>' +
      '<div class="running running-bottom" aria-hidden="true">' + bottom + '</div>';
    var pager = '';
    if (cfg.pageNumbers) {
      var data = JSON.stringify({ pageSize: cfg.pageSize, margin: cfg.margin, header: topText, footer: bottomText })
        .replace(/<\//g, '<\\/');
      pager = '<script>(' + printPaginate.toString().replace(/<\//g, '<\\/') + ')(' + data + ');</' + 'script>';
    }
    var lang = escapeText(this.options.lang || 'en');
    // Relative pictures and links in the saved document resolve against the editor's page.
    var base = '';
    try { base = '<base href="' + escapeText(location.href.replace(/[?#].*$/, '')) + '">'; } catch (e) { base = ''; }
    return '<!doctype html><html lang="' + lang + '"><head><meta charset="utf-8">' + base + '<title>' + title + '</title><style>' + css + '</style></head><body>' + bar + running + '<div id="print-content">' + html + '</div>' + pager + '</body></html>';
  };

  /** Prints only the editor content in a clean window. options.preview opens the preview instead. */
  P.print = function (opts) {
    if (opts && opts.preview) return this.printPreview();
    var w = window.open('', '_blank', 'width=800,height=900');
    if (w) w.opener = null;
    if (!w) { this.notify(this.t('printBlocked') || 'Pop-up blocked', 'error'); return; }
    var doc = w.document;
    doc.open(); doc.write(AuroraDocs.html(this._printDocument(false))); doc.close();
    w.focus(); w.print();
  };

  /** A page-aware preview in a clean window; the Print button there opens the browser dialog. */
  P.printPreview = function () {
    var w = window.open('', '_blank', 'width=900,height=1000');
    if (w) w.opener = null;
    if (!w) { this.notify(this.t('printBlocked') || 'Pop-up blocked', 'error'); return null; }
    var doc = w.document;
    doc.open(); doc.write(AuroraDocs.html(this._printDocument(true))); doc.close();
    w.focus();
    return w;
  };

  function escapeText(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- autosave ---------- */

  /**
   * options.autosave = { interval } in milliseconds (default 30000), or a truthy value for the default.
   * The save goes to the editor's own save option (save.url), not to a URL in this object.
   * Saves only when the content changed since the last save. Uses save() so the dirty state
   * and save events behave as for a manual save.
   */
  P._startAutosave = function () {
    // A form submit saves and leaves the page: an interval would reload it over and over.
    if (this._saveVia && this._saveVia() === 'button') return;
    var cfg = this.options.autosave;
    if (!cfg) return;
    var self = this;
    var base = (cfg && cfg.interval) || 30000;
    var failures = 0;
    var inFlight = false;
    // Each tick checks the editor and saves only when it changed. A tick is skipped while a save
    // is still in flight, and after a failure the wait doubles (up to 5 minutes), so a server that
    // is down is not hit every interval.
    function tick() {
      if (inFlight || !self._dirty || self._readOnly || self.mode === 'code') { schedule(); return; }
      inFlight = true;
      self.save().then(function () { failures = 0; }, function () {
        failures++;
        self.notify(self.t('autosaveFailed') || 'Autosave failed', 'error');
      }).then(function () { inFlight = false; schedule(); });
    }
    function schedule() {
      if (self._destroyed) return;
      var wait = failures ? Math.min(base * Math.pow(2, failures), 300000) : base;
      self._autosaveTimer = setTimeout(tick, wait);
    }
    schedule();
    this.on && this.on('destroy', function () { clearTimeout(self._autosaveTimer); });
  };

  /* ---------- draft recovery ---------- */

  /**
   * options.drafts keeps a local copy of unsaved content, so a reload, crash or closed tab does
   * not lose work. null (the default) is off. true turns it on with the defaults below.
   *
   *   storage  'local' (localStorage, survives a browser restart) or 'session' (this tab only)
   *   key      storage key; default 'auroradocs:draft:' + options.id, the container's
   *            data-draft-id, its id, or (for a container with no id) its position in the page
   *   interval milliseconds after the last edit before the copy is written (default 800)
   *   restore  'prompt' shows a Restore / Discard banner on load, 'auto' restores at once,
   *            false only records the draft (use draft() and restoreDraft() yourself)
   *   maxBytes largest copy to store, in characters (default 2 MB). Above it the write is refused
   *            before it can hit the browser quota, so a huge document cannot fill storage with
   *            a copy that would fail to save silently.
   *
   * The copy is the sanitised HTML, and restoring it runs it through the sanitiser again, so a
   * draft cannot introduce markup the editor would refuse. A successful save clears it.
   */
  P._draftConfig = function () {
    var cfg = this.options.drafts;
    if (!cfg) return null;
    var o = cfg === true ? {} : cfg;
    return {
      storage: o.storage === 'session' ? 'session' : 'local',
      key: o.key || null,
      interval: o.interval > 0 ? o.interval : 800,
      restore: o.restore === undefined ? 'prompt' : o.restore,
      maxBytes: o.maxBytes > 0 ? o.maxBytes : 2 * 1024 * 1024
    };
  };

  P._draftKey = function () {
    var cfg = this._draftConfig();
    if (!cfg) return null;
    if (cfg.key) return cfg.key;
    // options.id defaults to the generated instance name (aurora-1, aurora-2, …), which is stable
    // within a page but shifts if editors are created conditionally. The container's own id, the
    // data-draft-id the page gave it, or (for a host with neither) its position in the page, is
    // the stable name a reload can find again.
    return 'auroradocs:draft:' + (this._draftId || this.ns);
  };

  /** The storage object, or null when storage is unavailable (private mode, a blocked cookie jar). */
  P._draftStore = function () {
    var cfg = this._draftConfig();
    if (!cfg) return null;
    try {
      return cfg.storage === 'session' ? window.sessionStorage : window.localStorage;
    } catch (e) {
      return null;
    }
  };

  /** The stored draft as { html, at }, or null. Never throws: unreadable storage reads as no draft. */
  P.draft = function () {
    var store = this._draftStore();
    if (!store) return null;
    try {
      var raw = store.getItem(this._draftKey());
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || typeof data.html !== 'string' || typeof data.at !== 'number') return null;
      return { html: data.html, at: data.at, markup: typeof data.markup === 'string' ? data.markup : null };
    } catch (e) {
      return null;
    }
  };

  /**
   * Writes the draft now. Returns false when drafts are off, the document is over maxBytes, or
   * storage refuses the write. draftError() says which, so a host can tell a full quota from a
   * document that is simply too large for a copy to be worth keeping.
   */
  P.saveDraft = function () {
    var cfg = this._draftConfig();
    if (!cfg) return false;   // drafts are off: not a failure, so draftError() stays null
    var store = this._draftStore();
    if (!store) { this._draftError = 'unavailable'; return false; }
    // The profile is part of the copy: restoring it later can tell a draft written as rich HTML
    // from one written in the profile the editor is in now, instead of guessing from the content.
    var payload = JSON.stringify({ html: this.getHTML(), at: Date.now(), markup: this.markup, version: AuroraDocs.VERSION });
    // Measured in characters rather than bytes: the limit is a guard against filling the origin's
    // storage, and this is the cheapest conservative approximation available synchronously.
    if (payload.length > cfg.maxBytes) {
      this._draftError = 'too-large';
      this._warnDraft('too-large');
      return false;
    }
    try {
      store.setItem(this._draftKey(), payload);
      this._draftError = null;
      this._draftWarned = null;
      return true;
    } catch (e) {
      this._draftError = 'quota';
      this._warnDraft('quota');
      return false;
    }
  };

  /** Why the last saveDraft() failed: 'too-large' | 'quota' | 'unavailable', or null. */
  P.draftError = function () { return this._draftError || null; };

  /** Tells the writer once per cause, instead of on every debounced retry. */
  P._warnDraft = function (reason) {
    if (this._draftWarned === reason) return;
    this._draftWarned = reason;
    this.notify(this.t(reason === 'too-large' ? 'draftTooLarge' : 'draftStorageFull'), 'error', 8000);
  };

  /** Removes the stored draft. */
  P._clearDraft = function () {
    var store = this._draftStore();
    this._dismissDraftNotice();
    if (!store) return;
    try { store.removeItem(this._draftKey()); } catch (e) { /* storage may be read-only */ }
  };

  P._dismissDraftNotice = function () {
    if (this._draftNotice && this._draftNotice.parentNode) this._draftNotice.parentNode.removeChild(this._draftNotice);
    this._draftNotice = null;
  };

  /**
   * Applies the stored draft. Returns false when there is none, or when the restore was refused.
   * The content is sanitised again and written in the current profile.
   */
  P.restoreDraft = function (opts) {
    var d = this.draft();
    if (!d) return false;
    var quiet = !!(opts && opts.quiet);
    // A draft can be richer than the profile the editor is in now (the host changed `markup`
    // between sessions, or the draft predates a switch). Writing it converts the copy, and the
    // debounced save then replaces the stored draft with the converted one, so ask first or say
    // what the restore drops instead of flattening the draft silently.
    if (!quiet && this._lossesIn(d.html, this.markup)) {
      if (this.options.confirmMarkup === 'dialog' && typeof this.requestMarkup === 'function') {
        // The switch dialog is the place to ask: it names both profiles and can switch back.
        this.requestMarkup(d.markup || 'html').then(function (ok) {
          if (ok) this.restoreDraft({ quiet: true });
        }.bind(this));
        return true;
      }
      if (this.options.confirmMarkup) {
        if (typeof window.confirm === 'function' && !window.confirm(this.t('draftMarkupConfirm'))) return false;
      } else {
        this.notify(this.t('draftMarkupWarn'), 'error', 10000);
      }
    }
    this.setHTML(d.html, { quiet: true });
    this._dismissDraftNotice();
    this.notify(this.t('draftRestored'), 'ok');
    return true;
  };

  /** Forgets the stored draft. */
  P.discardDraft = function () {
    this._clearDraft();
    this.notify(this.t('draftDiscarded'), 'ok');
  };

  P._showDraftNotice = function (d) {
    if (this._draftNotice || !this.root) return;
    var self = this;
    var when = '';
    try { when = new Date(d.at).toLocaleString(); } catch (e) { when = ''; }
    var text = this.t('draftFound') + (when ? ' \u00b7 ' + when : '');
    var restore = make('button', { type: 'button', class: 'aurora-draft-restore', text: this.t('draftRestore') });
    var discard = make('button', { type: 'button', class: 'aurora-draft-discard', text: this.t('draftDiscard') });
    restore.addEventListener('click', function () { self.restoreDraft(); });
    discard.addEventListener('click', function () { self.discardDraft(); });
    var box = make('div', { class: 'aurora-draft', role: 'status' }, [
      make('span', { class: 'aurora-draft-text', text: text }), restore, discard
    ]);
    this._draftNotice = box;
    this.root.insertBefore(box, this.root.firstChild);
  };

  /** Called once at init: starts the debounced writes and offers an existing draft. */
  P._startDrafts = function () {
    var cfg = this._draftConfig();
    if (!cfg) return;
    var self = this;
    var timer = null;
    this.on('change', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { if (!self._destroyed) self.saveDraft(); }, cfg.interval);
    });
    this.on('destroy', function () { clearTimeout(timer); });

    // Another tab writing this document's draft would be silently overwritten by the next autosave
    // here. Only local storage is shared between tabs, and only unsaved work is worth warning about.
    if (cfg.storage === 'local' && typeof window !== 'undefined') {
      var draftKey = this._draftKey();
      var onStorage = function (e) {
        if (self._destroyed || e.key !== draftKey || !self.isDirty()) return;
        self.notify(self.t('draftOtherTab'), 'error', 8000);
      };
      window.addEventListener('storage', onStorage);
      this.on('destroy', function () { window.removeEventListener('storage', onStorage); });
    }

    var d = this.draft();
    if (!d) return;
    // A copy that matches the content on the page is not worth offering, and restoring it would
    // mark an unchanged document dirty. Drop it and move on.
    if (d.html === this.getHTML()) { this._clearDraft(); return; }
    if (cfg.restore === 'auto') { this.restoreDraft(); return; }
    if (cfg.restore === 'prompt') this._showDraftNotice(d);
  };

  /* ---------- special characters and emoji ---------- */

  P._charPopover = function () {
    var self = this;
    var wrap = make('div', { class: 'aurora-chars' });
    function grid(items, label) {
      var g = make('div', { class: 'aurora-chars-grid', role: 'group', 'aria-label': label });
      items.forEach(function (ch) {
        g.appendChild(make('button', { type: 'button', class: 'aurora-char', text: ch, 'aria-label': ch, '@click': function () {
          self._closePopover(); self._restoreRange(); self.insertText(ch);
        } }));
      });
      return g;
    }
    wrap.appendChild(grid(EMOJI, this.t('emoji') || 'Emoji'));
    wrap.appendChild(grid(SPECIAL, this.t('specialChars') || 'Special characters'));
    return wrap;
  };

  /** Inserts plain text at the caret (as a text node, never as HTML). */
  P.insertText = function (text) {
    this._pushHistory();
    var r = this._currentRange() || this._restoreRange();
    if (!r) { this.editable.appendChild(document.createTextNode(text)); this.afterEdit(); return; }
    r.deleteContents();
    var node = document.createTextNode(text);
    r.insertNode(node);
    var after = document.createRange();
    after.setStartAfter(node); after.collapse(true);
    var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(after);
    this.afterEdit();
  };

  function enclosing(node, name, stop) {
    var n = node.parentNode;
    while (n && n !== stop) { if (n.nodeName === name) return n; n = n.parentNode; }
    return null;
  }

  /** Selects the contents of a node (keeps the editor's selection on the block we just made). */
  function selectNode(node) {
    var r = document.createRange();
    r.selectNodeContents(node);
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  }

  /** Puts the caret at the start of an element. */
  P._placeCaret = function (el) {
    var r = document.createRange();
    r.selectNodeContents(el); r.collapse(true);
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  };

  AuroraDocs.escapeText = escapeText;
  AuroraDocs.EXTRA_FEATURES = EXTRA_FEATURES;
})(window.AuroraDocs);
