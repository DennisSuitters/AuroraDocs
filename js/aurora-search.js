/* AuroraDocs — built-in find and replace.
 *
 * The bar lives in the full-width status slot, so it never takes the room that notices need.
 * Matches are painted with the CSS Custom Highlight API (CSS.highlights), so the DOM is never
 * modified; a browser without the API still finds matches and moves the caret to them.
 *
 * Option:
 *   search: { enabled: true }   set false to start with the button and both shortcuts off
 *
 * Public methods:
 *   openSearch(needle?, caseSensitive?)  open the bar, optionally with a search already run
 *   closeSearch()                        close the bar and clear the highlights
 *   searchEnabled(), setSearchEnabled(on)
 *   searchCount()                        the number of matches in the bar
 *
 * Shortcut: Mod+F opens find, Mod+H opens it with the replace field focused.
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  // Highlight names are document-wide, and the ::highlight() rules must live in the stylesheet (a
  // <style> element breaks a strict `style-src 'self'` policy), so the names come from a fixed pool
  // matched by the rules in css/auroradocs.css. A slot is claimed when an editor builds its search
  // UI and released when it is destroyed, so two live editors never share names even after a page
  // has created and destroyed many of them.
  var HIGHLIGHT_SLOTS = 32;
  var slotUse = [];
  var warnedSlots = false;

  function takeSlot() {
    for (var i = 0; i < HIGHLIGHT_SLOTS; i++) {
      if (!slotUse[i]) { slotUse[i] = true; return i + 1; }
    }
    if (!warnedSlots) {
      warnedSlots = true;
      console.warn('AuroraDocs: more than ' + HIGHLIGHT_SLOTS + ' editors are open; search highlights may overlap.');
    }
    return 0;                       // no free slot: the uid fallback may collide with another editor
  }

  function releaseSlot(slot) {
    if (slot > 0) slotUse[slot - 1] = false;
  }

  function textWalk(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentNode;
        if (p && p.nodeName === 'SCRIPT') return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [], n;
    while ((n = w.nextNode())) nodes.push(n);
    return nodes;
  }

  // Finds all matches as Range objects over the editable's text nodes.
  // Works across text nodes, so a phrase split by bold/italic is still found.
  function findRanges(root, needle, caseSensitive) {
    if (!needle) return [];
    var nodes = textWalk(root);
    var full = '', map = [];
    nodes.forEach(function (n) {
      for (var i = 0; i < n.data.length; i++) map.push({ node: n, offset: i });
      full += n.data;
    });
    var hay = caseSensitive ? full : full.toLowerCase();
    var nd = caseSensitive ? needle : needle.toLowerCase();
    var ranges = [];
    var idx = hay.indexOf(nd);
    while (idx !== -1) {
      var s = map[idx], e = map[idx + nd.length - 1];
      var r = document.createRange();
      r.setStart(s.node, s.offset);
      r.setEnd(e.node, e.offset + 1);
      ranges.push(r);
      idx = hay.indexOf(nd, idx + Math.max(1, nd.length));
    }
    return ranges;
  }

  P._initSearch = function () {
    var ed = this;
    var t = function (k, v) { return ed.t(k, v); };
    var cfg = this.options.search || {};
    var enabled = cfg.enabled !== false;
    var hasHighlights = typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight !== 'undefined';
    var state = { ranges: [], current: -1, needle: '', caseSensitive: false };
    var hlAll = null, hlCur = null;

    // Per-instance highlight names from the pool: the ::highlight() rules live in the stylesheet,
    // because a <style> element would break under a strict `style-src 'self'` policy.
    var slot = takeSlot();
    var ownsSlot = slot > 0;
    if (!slot) slot = ((ed.uid - 1) % HIGHLIGHT_SLOTS) + 1;
    var hlName = 'aurora-search-' + slot;
    var hlCurName = 'aurora-search-current-' + slot;
    if (hasHighlights) {
      hlAll = new Highlight();
      hlCur = new Highlight();
      CSS.highlights.set(hlName, hlAll);
      CSS.highlights.set(hlCurName, hlCur);
    }

    var input = document.createElement('input');
    input.type = 'search';
    input.placeholder = t('findPlaceholder');
    input.setAttribute('aria-label', t('find'));
    var rep = document.createElement('input');
    rep.type = 'text';
    rep.placeholder = t('replacePlaceholder');
    rep.setAttribute('aria-label', t('replace'));
    var count = document.createElement('span');
    count.className = 'aurora-search-count';
    count.setAttribute('aria-live', 'polite');
    function btn(label, fn, title) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = label; b.title = title || label;
      b.addEventListener('click', fn);
      return b;
    }
    var cs = document.createElement('label');
    var csBox = document.createElement('input'); csBox.type = 'checkbox';
    cs.appendChild(csBox); cs.appendChild(document.createTextNode(' ' + t('matchCase')));

    var bar = document.createElement('div');
    bar.className = 'aurora-search-bar';
    bar.setAttribute('role', 'search');
    var prev = btn('‹', function () { step(-1); }, t('prev'));
    var next = btn('›', function () { step(1); }, t('next'));
    var repOne = btn(t('replace'), function () { replaceCurrent(); }, t('replace'));
    var repAll = btn(t('replaceAll'), function () { replaceAll(); }, t('replaceAll'));
    var close = btn('×', function () { closeBar(); }, t('searchClose'));
    close.setAttribute('aria-label', t('searchClose'));
    [input, rep, prev, next, repOne, repAll, cs, close, count].forEach(function (el) { bar.appendChild(el); });
    ed.root.classList.add('aurora-has-search');

    function paintAll() {
      if (!hasHighlights) return;
      hlAll.clear(); hlCur.clear();
      state.ranges.forEach(function (r) { hlAll.add(r); });
      if (state.current >= 0 && state.ranges[state.current]) hlCur.add(state.ranges[state.current]);
    }

    function run() {
      state.needle = input.value;
      state.caseSensitive = csBox.checked;
      state.ranges = findRanges(ed.editable, state.needle, state.caseSensitive);
      state.current = state.ranges.length ? 0 : -1;
      paintAll();
      updateCount();
      revealCurrent();
    }

    function updateCount() {
      if (!state.needle) { count.textContent = ''; return; }
      count.textContent = state.ranges.length
        ? t('matches', { n: state.ranges.length }) + ' · ' + (state.current + 1) + '/' + state.ranges.length
        : t('noMatches');
    }

    function revealCurrent() {
      var r = state.ranges[state.current];
      if (!r) return;
      var el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
      // Focus stays in the search input on purpose.
    }

    function step(dir) {
      if (!state.ranges.length) return;
      state.current = (state.current + dir + state.ranges.length) % state.ranges.length;
      paintAll(); updateCount(); revealCurrent();
    }

    function replaceCurrent() {
      var r = state.ranges[state.current];
      if (!r || ed.isLocked()) return;
      var replacement = rep.value;
      ed._pushHistory();
      r.deleteContents();
      r.insertNode(document.createTextNode(replacement));
      ed.afterEdit();
      run();
    }

    function replaceAll() {
      if (!state.needle || ed.isLocked()) return;
      ed._pushHistory();
      // Replace from last to first so earlier ranges stay valid.
      var ranges = findRanges(ed.editable, state.needle, state.caseSensitive);
      for (var i = ranges.length - 1; i >= 0; i--) {
        ranges[i].deleteContents();
        ranges[i].insertNode(document.createTextNode(rep.value));
      }
      ed.afterEdit();
      ed.notify(t('matches', { n: ranges.length }), 'ok');
      run();
    }

    function openBar() {
      var sel = ed._currentRange();
      if (sel && !sel.collapsed) input.value = sel.toString().slice(0, 200);
      ed.lockStatus('search');
      ed.setStatus('wide', bar);
      ed.root.classList.add('aurora-search-open');
      input.focus();
      input.select();
      if (input.value) run();
    }

    function closeBar() {
      state.ranges = []; state.current = -1;
      paintAll();
      ed.lockStatus(null);
      ed.setStatus('wide', null);
      ed.root.classList.remove('aurora-search-open');
      ed.focus();
    }

    input.addEventListener('input', run);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
      if (e.key === 'Escape') { e.preventDefault(); closeBar(); }
    });
    rep.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeBar(); });
    csBox.addEventListener('change', run);

    ed.addCommand({
      name: 'search',
      group: 'insert',
      icon: 'find',
      text: null,
      label: 'searchTitle',
      shortcut: 'Mod+f',
      run: function () { if (enabled) openBar(); }
    });
    ed.setFeature('search', enabled);

    ed.registerShortcut('mod+f', function () { if (enabled) openBar(); });
    ed.registerShortcut('mod+h', function () { if (enabled) { openBar(); rep.focus(); } });

    // Keep the highlights valid when the document changes. Our own replaces call run() directly.
    var busy = false;
    ed.on('change', function () {
      if (busy || !state.needle || !bar.isConnected) return;
      busy = true; run(); busy = false;
    });

    ed.on('destroy', function () {
      if (hasHighlights) {
        CSS.highlights.delete(hlName);
        CSS.highlights.delete(hlCurName);
      }
      if (ownsSlot) releaseSlot(slot);
    });

    this._search = {
      open: openBar,
      close: closeBar,
      count: function () { return state.ranges.length; },
      enabled: function () { return enabled; },
      setEnabled: function (on) {
        enabled = !!on;
        ed.setFeature('search', enabled);
        if (!enabled && bar.isConnected) closeBar();
        return enabled;
      }
    };
  };

  /** Opens the find bar, optionally searching for `needle` at once. */
  P.openSearch = function (needle, caseSensitive) {
    if (!this._search) return this;
    this._search.open();
    if (needle !== undefined) {
      var bar = this.statusWide.querySelector('.aurora-search-bar');
      if (bar) {
        var box = bar.querySelector('input[type="search"]');
        var cs = bar.querySelector('input[type="checkbox"]');
        if (box) { box.value = String(needle); box.dispatchEvent(new Event('input', { bubbles: true })); }
        if (cs) { cs.checked = !!caseSensitive; cs.dispatchEvent(new Event('change', { bubbles: true })); }
      }
    }
    return this;
  };

  /** Closes the find bar and clears its highlights. */
  P.closeSearch = function () {
    if (this._search) this._search.close();
    return this;
  };

  /** Whether the find button and both shortcuts are on. */
  P.searchEnabled = function () { return this._search ? this._search.enabled() : false; };

  /** Turns the find button and both shortcuts on or off at run time. */
  P.setSearchEnabled = function (on) {
    if (this._search) this._search.setEnabled(on);
    return this;
  };

  /** The number of matches in the open find bar; 0 when it is closed. */
  P.searchCount = function () { return this._search ? this._search.count() : 0; };
})(window.AuroraDocs);
