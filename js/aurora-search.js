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

  var REGEX_MAX_PATTERN = 500;
  var REGEX_MAX_TEXT = 1000000;
  var REGEX_MAX_STEPS = 200000;
  var REGEX_MAX_MS = 1000;
  var MAX_MATCHES = 10000;
  var WORD_CHAR;
  try { WORD_CHAR = new RegExp('[\\p{L}\\p{N}\\p{M}_]', 'u'); }
  catch (err) { WORD_CHAR = /[A-Za-z0-9_\u00C0-\u024F]/; }
  function isWordChar(ch) { return !!ch && WORD_CHAR.test(ch); }

  // A group that repeats and itself contains a repeat or an alternation can backtrack without
  // bound on a non-matching string, so such a pattern is refused before it can freeze the page.
  function unsafeRegex(pattern) {
    var stack = [];
    for (var i = 0; i < pattern.length; i++) {
      var ch = pattern.charAt(i);
      if (ch === '\\') { i++; continue; }
      if (ch === '[') {
        i++;
        while (i < pattern.length && pattern.charAt(i) !== ']') { if (pattern.charAt(i) === '\\') i++; i++; }
        continue;
      }
      if (ch === '(') { stack.push({ inner: false }); continue; }
      if (ch === ')') {
        var group = stack.pop();
        if (!group) continue;
        var next = pattern.charAt(i + 1);
        var repeats = next === '*' || next === '+' || next === '{';
        if (repeats && group.inner) return true;
        if (stack.length && (repeats || next === '?')) stack[stack.length - 1].inner = true;
        continue;
      }
      if (stack.length && (ch === '*' || ch === '+' || ch === '{' || ch === '|')) {
        stack[stack.length - 1].inner = true;
      }
    }
    return false;
  }

  /** Expands $1, $&, $$, $<name>, $` and $' the way String.replace does for a regex match. */
  function expandReplacement(template, match) {
    var text = String(template == null ? '' : template);
    var input = match.input || '';
    var groups = match.length - 1;
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (ch !== '$' || i === text.length - 1) { out += ch; continue; }
      var next = text.charAt(i + 1);
      if (next === '$') { out += '$'; i++; continue; }
      if (next === '&') { out += match[0]; i++; continue; }
      if (next === '`') { out += input.slice(0, match.index); i++; continue; }
      if (next === "'") { out += input.slice(match.index + match[0].length); i++; continue; }
      if (next === '<') {
        if (match.groups) {
          var close = text.indexOf('>', i + 2);
          if (close !== -1) {
            var name = text.slice(i + 2, close);
            if (Object.prototype.hasOwnProperty.call(match.groups, name)) {
              out += match.groups[name] == null ? '' : match.groups[name];
              i = close;
              continue;
            }
          }
        }
        out += ch; continue;
      }
      if (next >= '0' && next <= '9') {
        var two = text.slice(i + 1, i + 3);
        var n = parseInt(two, 10);
        var used = 0;
        if (/^[0-9]{2}$/.test(two) && n >= 1 && n <= groups) used = 2;
        else {
          n = parseInt(next, 10);
          if (n >= 1 && n <= groups) used = 1;
        }
        if (used) {
          out += match[n] == null ? '' : match[n];
          i += used;
          continue;
        }
      }
      out += ch;
    }
    return out;
  }

  // Finds all matches as Range objects over the editable's text nodes.
  // Works across text nodes, so a phrase split by bold/italic is still found.
  function findRanges(root, needle, caseSensitive, opts) {
    opts = opts || {};
    if (!needle) return { ranges: [], matches: [], truncated: false, error: '' };
    var selection = opts.selectionOnly ? opts.selection : null;
    if (opts.selectionOnly && (!selection || selection.collapsed
      || !root.contains(selection.startContainer) || !root.contains(selection.endContainer))) {
      return { ranges: [], matches: [], truncated: false, error: '' };
    }
    var nodes = textWalk(root);
    var full = '', map = [];
    nodes.forEach(function (n) {
      if (selection && !selection.intersectsNode(n)) return;
      var from = 0, to = n.data.length;
      if (selection && n === selection.startContainer) from = selection.startOffset;
      if (selection && n === selection.endContainer) to = selection.endOffset;
      if (to <= from) return;
      for (var i = from; i < to; i++) map.push({ node: n, offset: i });
      full += n.data.slice(from, to);
    });
    if (!full) return { ranges: [], matches: [], truncated: false, error: '' };
    var ranges = [];
    var matches = [];
    var truncated = false;
    var wholeWord = !!opts.wholeWord;
    function add(start, end, match) {
      if (end <= start) return false;
      if (ranges.length >= MAX_MATCHES) { truncated = true; return false; }
      var s = map[start], e = map[end - 1];
      if (!s || !e) return true;
      var r = document.createRange();
      r.setStart(s.node, s.offset);
      r.setEnd(e.node, e.offset + 1);
      ranges.push(r);
      if (match) matches.push(match);
      return true;
    }
    function boundaryOk(start, end) {
      return !wholeWord || (!isWordChar(full.charAt(start - 1)) && !isWordChar(full.charAt(end)));
    }
    if (opts.regex) {
      if (needle.length > REGEX_MAX_PATTERN) return { ranges: [], matches: [], truncated: false, error: 'regexTooLong' };
      if (full.length > REGEX_MAX_TEXT) return { ranges: [], matches: [], truncated: false, error: 'searchTooLarge' };
      if (unsafeRegex(needle)) return { ranges: [], matches: [], truncated: false, error: 'regexUnsafe' };
      var re;
      try { re = new RegExp(needle, caseSensitive ? 'g' : 'gi'); }
      catch (err) { return { ranges: [], matches: [], truncated: false, error: 'invalidRegex' }; }
      var m, steps = 0, started = Date.now();
      while ((m = re.exec(full))) {
        if (++steps > REGEX_MAX_STEPS || ((steps & 255) === 0 && Date.now() - started > REGEX_MAX_MS)) {
          return { ranges: [], matches: [], truncated: false, error: 'regexTooSlow' };
        }
        if (!m[0].length) { re.lastIndex++; continue; }
        var end = m.index + m[0].length;
        if (boundaryOk(m.index, end) && add(m.index, end, m) === false) break;
      }
      return { ranges: ranges, matches: matches, truncated: truncated, error: '' };
    }
    var hay = caseSensitive ? full : full.toLowerCase();
    var nd = caseSensitive ? needle : needle.toLowerCase();
    var idx = nd ? hay.indexOf(nd) : -1;
    while (idx !== -1) {
      if (boundaryOk(idx, idx + nd.length) && add(idx, idx + nd.length, null) === false) break;
      idx = hay.indexOf(nd, idx + Math.max(1, nd.length));
    }
    if (idx !== -1 && ranges.length >= MAX_MATCHES) truncated = true;
    return { ranges: ranges, matches: matches, truncated: truncated, error: '' };
  }

  P._initSearch = function () {
    var ed = this;
    var t = function (k, v) { return ed.t(k, v); };
    var cfg = this.options.search || {};
    var enabled = cfg.enabled !== false;
    var hasHighlights = typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight !== 'undefined';
    var state = { ranges: [], matches: [], truncated: false, current: -1, needle: '', caseSensitive: false,
      wholeWord: false, regex: false, selectionOnly: false, error: '', selection: null };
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
    function checkLabel(labelKey) {
      var label = document.createElement('label');
      var box = document.createElement('input');
      box.type = 'checkbox';
      label.appendChild(box);
      label.appendChild(document.createTextNode(' ' + t(labelKey)));
      return { label: label, box: box };
    }
    var cs = checkLabel('matchCase');
    var ww = checkLabel('wholeWord');
    var rx = checkLabel('regex');
    var sel = checkLabel('selectionOnly');
    var csBox = cs.box, wwBox = ww.box, rxBox = rx.box, selBox = sel.box;

    var bar = document.createElement('div');
    bar.className = 'aurora-search-bar';
    bar.setAttribute('role', 'search');
    var prev = btn('‹', function () { step(-1); }, t('prev'));
    var next = btn('›', function () { step(1); }, t('next'));
    var repOne = btn(t('replace'), function () { replaceCurrent(); }, t('replace'));
    var repAll = btn(t('replaceAll'), function () { replaceAll(); }, t('replaceAll'));
    var close = btn('×', function () { closeBar(); }, t('searchClose'));
    close.setAttribute('aria-label', t('searchClose'));
    [input, rep, prev, next, repOne, repAll, cs.label, ww.label, rx.label, sel.label, close, count].forEach(function (el) { bar.appendChild(el); });
    ed.root.classList.add('aurora-has-search');

    function paintAll() {
      if (!hasHighlights) return;
      hlAll.clear(); hlCur.clear();
      state.ranges.forEach(function (r) { hlAll.add(r); });
      if (state.current >= 0 && state.ranges[state.current]) hlCur.add(state.ranges[state.current]);
    }

    function currentSelection() {
      if (!state.selectionOnly) return null;
      var range = state.selection;
      if (range && !range.collapsed && ed.editable.contains(range.commonAncestorContainer)) return range;
      var now = ed._currentRange();
      return now && !now.collapsed ? now : null;
    }

    function run() {
      state.needle = input.value;
      state.caseSensitive = csBox.checked;
      state.wholeWord = wwBox.checked;
      state.regex = rxBox.checked;
      state.selectionOnly = selBox.checked;
      var selection = currentSelection();
      var found = findRanges(ed.editable, state.needle, state.caseSensitive, {
        wholeWord: state.wholeWord, regex: state.regex, selectionOnly: state.selectionOnly, selection: selection
      });
      state.ranges = found.ranges;
      state.matches = found.matches || [];
      state.truncated = !!found.truncated;
      state.error = found.error || '';
      state.current = state.ranges.length ? 0 : -1;
      paintAll();
      updateCount();
      revealCurrent();
    }

    function updateCount() {
      if (state.error) { count.textContent = t(state.error); return; }
      if (!state.needle) { count.textContent = ''; return; }
      count.textContent = state.ranges.length
        ? t('matches', { n: state.ranges.length }) + ' · ' + (state.current + 1) + '/' + state.ranges.length
          + (state.truncated ? ' · ' + t('matchesCapped', { n: state.ranges.length }) : '')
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
      var replacement = state.regex && state.matches[state.current]
        ? expandReplacement(rep.value, state.matches[state.current]) : rep.value;
      var at = state.current;
      ed._pushHistory();
      r.deleteContents();
      r.insertNode(document.createTextNode(replacement));
      ed.afterEdit();
      run();
      if (state.ranges.length) {
        state.current = at >= state.ranges.length ? 0 : at;
        paintAll(); updateCount(); revealCurrent();
      }
    }

    function replaceAll() {
      if (!state.needle || state.error || ed.isLocked()) return;
      var found = findRanges(ed.editable, state.needle, state.caseSensitive, {
        wholeWord: state.wholeWord, regex: state.regex, selectionOnly: state.selectionOnly, selection: currentSelection()
      });
      if (found.error || !found.ranges.length) return;
      ed._pushHistory();
      var ranges = found.ranges;
      // Matches inside single text nodes are applied as one string edit per node: deleting and
      // inserting 10,000 separate ranges in one text node is quadratic and freezes the page.
      var single = ranges.every(function (r) { return r.startContainer === r.endContainer; });
      if (single) {
        var nodes = [];
        ranges.forEach(function (r, i) {
          var node = r.startContainer;
          var entry = null;
          for (var k = 0; k < nodes.length; k++) if (nodes[k].node === node) { entry = nodes[k]; break; }
          if (!entry) { entry = { node: node, ops: [] }; nodes.push(entry); }
          entry.ops.push({ start: r.startOffset, end: r.endOffset,
            text: state.regex && found.matches[i] ? expandReplacement(rep.value, found.matches[i]) : rep.value });
        });
        nodes.forEach(function (entry) {
          var value = entry.node.nodeValue || '';
          entry.ops.sort(function (a, b) { return b.start - a.start; });
          entry.ops.forEach(function (op) {
            value = value.slice(0, op.start) + op.text + value.slice(op.end);
          });
          entry.node.nodeValue = value;
        });
      } else {
        // Replace from last to first so earlier ranges stay valid.
        for (var i = ranges.length - 1; i >= 0; i--) {
          var replacement = state.regex && found.matches[i]
            ? expandReplacement(rep.value, found.matches[i]) : rep.value;
          ranges[i].deleteContents();
          ranges[i].insertNode(document.createTextNode(replacement));
        }
      }
      ed.afterEdit();
      ed.notify(t('matches', { n: found.ranges.length }), 'ok');
      run();
    }

    function openBar() {
      var sel = ed._currentRange();
      state.selection = sel && !sel.collapsed ? sel.cloneRange() : null;
      if (sel && !sel.collapsed) input.value = sel.toString().slice(0, 200);
      ed.lockStatus('search');
      ed.setStatus('wide', bar);
      ed.root.classList.add('aurora-search-open');
      input.focus();
      input.select();
      if (input.value) run();
    }

    function closeBar() {
      state.ranges = []; state.matches = []; state.truncated = false; state.current = -1; state.error = ''; state.selection = null;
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
    [csBox, wwBox, rxBox, selBox].forEach(function (box) { box.addEventListener('change', run); });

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

    function readOptions() {
      return { caseSensitive: csBox.checked, wholeWord: wwBox.checked,
        regex: rxBox.checked, selectionOnly: selBox.checked };
    }
    this._search = {
      open: openBar,
      close: closeBar,
      count: function () { return state.ranges.length; },
      enabled: function () { return enabled; },
      options: readOptions,
      setOptions: function (opts) {
        opts = opts || {};
        if ('caseSensitive' in opts) csBox.checked = !!opts.caseSensitive;
        if ('wholeWord' in opts) wwBox.checked = !!opts.wholeWord;
        if ('regex' in opts) rxBox.checked = !!opts.regex;
        if ('selectionOnly' in opts) selBox.checked = !!opts.selectionOnly;
        if (bar.isConnected) run();
        return readOptions();
      },
      setEnabled: function (on) {
        enabled = !!on;
        ed.setFeature('search', enabled);
        if (!enabled && bar.isConnected) closeBar();
        return enabled;
      }
    };
  };

  /** Opens the find bar, optionally searching for `needle` at once. */
  P.openSearch = function (needle, caseSensitive, options) {
    if (!this._search) return this;
    if (typeof caseSensitive === 'object' && caseSensitive !== null) {
      options = caseSensitive;
      caseSensitive = undefined;
    }
    this._search.open();
    var changed = false;
    if (options && typeof options === 'object') {
      this._search.setOptions(options);
      changed = true;
    }
    var bar = this.statusWide.querySelector('.aurora-search-bar');
    if (!bar) return this;
    var box = bar.querySelector('input[type="search"]');
    if (box && needle !== undefined) {
      box.value = String(needle);
      changed = true;
    }
    if (caseSensitive !== undefined) {
      var cs = bar.querySelector('input[type="checkbox"]');
      if (cs) { cs.checked = !!caseSensitive; changed = true; }
    }
    if (changed && box) box.dispatchEvent(new Event('input', { bubbles: true }));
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

  /** Current find/replace option flags. */
  P.searchOptions = function () { return this._search ? this._search.options() : {}; };

  /** Sets find/replace option flags: caseSensitive, wholeWord, regex, selectionOnly. */
  P.setSearchOptions = function (options) {
    if (this._search) this._search.setOptions(options);
    return this;
  };
})(window.AuroraDocs);
