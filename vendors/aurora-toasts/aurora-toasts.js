/* AuroraToasts — standalone corner toast cards in the Toastr style.
 *
 * No dependencies. The script sets `AuroraToasts` on the page (and `module.exports` in CommonJS).
 *
 *   var toasts = AuroraToasts.create({ position: 'top-right', max: 4, timeOut: 4000 });
 *   toasts.show('Draft saved', 'ok');
 *   toasts.clear();
 *   toasts.destroy();
 *
 * Each manager owns its cards and its place in one corner. Managers that share a corner share the
 * stack, and the stack keeps the smallest cap in use there. A full corner drops the oldest card of
 * the manager that holds the most there. The messages go into two visually hidden live regions: a
 * polite status region for normal messages and an assertive alert region for errors, so a screen
 * reader hears each message once with a fitting urgency.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.AuroraToasts = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  var TOAST_SIDES = ['top-right', 'bottom-right', 'top-left', 'bottom-left'];
  var TIMEOUT_KEYS = ['ok', 'info', 'warning', 'error'];
  var VERSION = '1.0.0';
  var toastRoots = [];   // one entry for each container: live regions, stacks and manager count
  var toastItems = [];   // one record for each card, oldest first
  var toastOwners = 0;   // managers on the page
  var toastWatching = false;

  /** Small DOM builder: attributes, `text`, and children. Nothing is ever inserted as HTML. */
  function make(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'text') node.textContent = v;
        else if (k === 'class') node.className = v;
        else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, String(v));
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }

  /** The timeout option as a number or a fresh per-kind map, so a later mutation is seen. */
  function toastTimeOut(t) {
    if (typeof t === 'number' && isFinite(t)) return t;
    if (!t || typeof t !== 'object' || Array.isArray(t)) return null;
    var map = {};
    TIMEOUT_KEYS.forEach(function (k) {
      if (typeof t[k] === 'number' && isFinite(t[k])) map[k] = t[k];
    });
    return map;
  }

  /** The option as one shape, so a plain `true` and a full object behave the same. */
  function toastConfig(value) {
    var cfg = value && typeof value === 'object' ? value : {};
    var timeOut = toastTimeOut(cfg.timeOut);
    return {
      position: TOAST_SIDES.indexOf(cfg.position) >= 0 ? cfg.position : 'top-right',
      max: typeof cfg.max === 'number' && cfg.max > 0 ? Math.min(cfg.max, 6) : 4,
      timeOut: timeOut
    };
  }

  /** The base time for one kind: a number covers every kind, an object names each one. */
  function toastTimeoutOf(cfg, kind) {
    var t = cfg.timeOut;
    if (typeof t === 'number') return t;
    if (t && typeof t === 'object') {
      var v = t[kind === 'success' ? 'ok' : kind];
      if (typeof v === 'number') return v;
    }
    // An error stays until the reader closes it unless the page sets another time.
    return kind === 'error' ? 0 : 4000;
  }

  function sameTimeout(a, b) {
    var x = a.timeOut, y = b.timeOut;
    if (x === y) return true;
    if (typeof x === 'number' || typeof y === 'number' || !x || !y) return false;
    for (var i = 0; i < TIMEOUT_KEYS.length; i++) {
      if (x[TIMEOUT_KEYS[i]] !== y[TIMEOUT_KEYS[i]]) return false;
    }
    return true;
  }

  /** `ok` is Toastr's success; anything unknown is information. */
  function toastKind(type) {
    if (type === 'ok') return 'success';
    if (type === 'warning' || type === 'error') return type;
    return 'info';
  }

  function toastThemeClass(manager) {
    return manager.theme === 'dark' || manager.theme === 'hc'
      ? ' aurora-theme-' + manager.theme : '';
  }

  function toastClassName(item, themeCls) {
    return 'aurora-toast aurora-toast-' + item.kind + themeCls +
      (item.fading ? ' aurora-toast-out' : '') +
      (item.paused ? ' aurora-toast-paused' : '');
  }

  /** Where cards go: an element, a selector, or a function that returns one; body by default. */
  function toastResolveRoot(value) {
    if (typeof document === 'undefined' || !document.body) return null;
    var node = value;
    if (typeof node === 'function') {
      try { node = node(); } catch (e) { node = null; }
    }
    if (typeof node === 'string') node = document.querySelector(node);
    if (!node || (node.nodeType !== 1 && node.nodeType !== 11)) node = document.body;
    return node;
  }

  function toastRootEntry(root) {
    for (var i = 0; i < toastRoots.length; i++) {
      if (toastRoots[i].root === root) return toastRoots[i];
    }
    var entry = { root: root, live: null, alert: null, hosts: {}, owners: 0 };
    toastRoots.push(entry);
    return entry;
  }

  /**
   * The announcement channel: one visually hidden live region for normal messages and one for
   * errors. A screen reader announces a change inside a region it already knows; a region inserted
   * together with its text is often not announced at all. So the regions are made first, and only
   * their content changes later. Each message is a new line, not a replacement: two messages in the
   * same moment would otherwise leave only the second one spoken.
   */
  function toastLiveRegion(entry, assertive) {
    var node = assertive ? entry.alert : entry.live;
    if (node && node.isConnected) return node;
    node = make('div', {
      class: 'aurora-toasts-live',
      role: assertive ? 'alert' : 'status',
      'aria-live': assertive ? 'assertive' : 'polite'
    });
    entry.root.insertBefore(node, entry.root.firstChild);
    if (assertive) entry.alert = node;
    else entry.live = node;
    return node;
  }

  function toastAnnounce(entry, text, assertive) {
    var live = toastLiveRegion(entry, assertive);
    // A separate task, so the region exists on the page before its content changes.
    setTimeout(function () {
      live.appendChild(make('div', { text: text }));
      // Three recent lines are enough to read the burst; older ones leave the page silently.
      while (live.children.length > 3) live.removeChild(live.firstElementChild);
    }, 60);
  }

  /**
   * The countdown stops while the tab is hidden and starts again on return, so a message that
   * arrives in the background is still on the page when the user comes back.
   */
  function pauseToastTimers() {
    toastItems.forEach(function (it) {
      if (document.hidden) it.hold(); else it.arm();
    });
  }

  /** The mark on a card: Toastr's tick, an i, or an exclamation mark. */
  function toastIcon(kind) {
    return kind === 'success' ? '\u2713' : kind === 'info' ? 'i' : '!';
  }

  /**
   * How long a card stays. A long message needs longer to read, so the option's `timeOut` grows by
   * 40 ms for each character past 40 and stops at twice itself. A timeout the caller passes is used
   * as it is (a caller who says 2000 means 2000), and 0 keeps a card until it is closed.
   */
  function toastWait(cfg, text, timeout, kind) {
    if (timeout != null) return timeout > 0 ? Number(timeout) : 0;
    var base = toastTimeoutOf(cfg, kind);
    if (!(base > 0)) return 0;
    return base + Math.min(base, Math.max(0, text.length - 40) * 40);
  }

  /** True while the reader is on a card, by a hovering pointer, the keyboard or a manager hold. */
  function heldToast(item) {
    return item.hovered || item.owner.held || item.el.contains(document.activeElement);
  }

  /** Sets the countdown line to the card's full time (or hides it when the card has no timeout). */
  function toastProgress(item) {
    item.progress.hidden = item.left <= 0;
    if (item.left <= 0) return;
    item.progress.style.setProperty('--aurora-toast-duration', item.left + 'ms');
    item.progress.style.animation = 'none';
    void item.progress.offsetWidth;
    item.progress.style.animation = '';
  }

  /**
   * A full corner pushes a card out, so a page in a loop cannot bury itself. The cap of a shared
   * corner is the smallest `max` of the managers that have cards in it. The manager that holds the
   * most cards there loses its oldest first, so a burst from one manager takes its own cards off
   * before a quiet manager's. The newest card stays, and so does a card the reader is on: a hovered
   * or focused card goes only when every older card is held as well.
   */
  function trimToasts(manager, keep) {
    var entry = manager.rootEntry;
    if (!entry) return;
    var cfg = manager.config;
    var cap = cfg.max;
    for (;;) {
      var mine = toastItems.filter(function (it) {
        return it.rootEntry === entry && it.position === cfg.position;
      });
      mine.forEach(function (it) {
        if (it.owner.config.max < cap) cap = it.owner.config.max;
      });
      if (mine.length <= cap) return;
      var rest = mine.filter(function (it) { return it !== keep; });
      var pool = rest.filter(function (it) { return !heldToast(it); });
      if (!pool.length) pool = rest;
      if (!pool.length) return;
      // The count runs over the whole corner, so two managers with two cards each take turns and
      // each keeps one; only a card in the pool can be the one that goes.
      var counts = [];
      mine.forEach(function (it) {
        var row = counts.filter(function (c) { return c.owner === it.owner; })[0];
        if (row) row.n++; else counts.push({ owner: it.owner, n: 1 });
      });
      counts.sort(function (a, b) { return b.n - a.n; });
      for (var i = 0; i < counts.length; i++) {
        var oldest = pool.filter(function (it) { return it.owner === counts[i].owner; })[0];
        if (oldest) { dropToast(oldest); break; }
      }
    }
  }

  /**
   * On a phone both corners of one edge span the page, so two stacks would land on the same place.
   * The left stack of an edge moves past the right one there; a wider screen keeps them side by
   * side. The shift is a custom property, so the CSS keeps the corners and this only spaces them.
   */
  function layoutToasts() {
    toastRoots.slice().forEach(function (entry) {
      Object.keys(entry.hosts).forEach(function (position) {
        if (entry.hosts[position]) entry.hosts[position].style.removeProperty('--aurora-toast-shift');
      });
      if (typeof window === 'undefined' || !window.matchMedia ||
        !window.matchMedia('(max-width: 480px)').matches) return;
      ['top', 'bottom'].forEach(function (edge) {
        var right = entry.hosts[edge + '-right'];
        var left = entry.hosts[edge + '-left'];
        if (!right || !left || !right.isConnected || !left.isConnected) return;
        var gap = Math.round(right.getBoundingClientRect().height);
        if (gap > 0) left.style.setProperty('--aurora-toast-shift', (edge === 'top' ? gap + 8 : -(gap + 8)) + 'px');
      });
    });
  }

  /** The stack for one corner. Managers in the same corner share it; another corner has its own. */
  function toastHost(entry, position) {
    var host = entry.hosts[position];
    if (host && host.isConnected) return host;
    host = make('div', { class: 'aurora-toasts' });
    if (position === 'bottom-right' || position === 'bottom-left') host.classList.add('aurora-toasts-bottom');
    if (position === 'top-left' || position === 'bottom-left') host.classList.add('aurora-toasts-left');
    entry.root.insertBefore(host, entry.root.firstChild);
    entry.hosts[position] = host;
    return host;
  }

  function removeHostIfEmpty(entry, host) {
    if (!entry || !host || host.children.length) return;
    Object.keys(entry.hosts).forEach(function (k) {
      if (entry.hosts[k] === host) delete entry.hosts[k];
    });
    if (host.isConnected) host.remove();
  }

  /** Takes one card off its stack: its timer and its node, then that stack if it was the last one. */
  function dropToast(item, focusTarget) {
    if (item.gone) return;
    item.gone = true;
    item.started = 0;
    item.left = 0;
    clearTimeout(item.timer);
    var host = item.el.parentNode;
    var entry = item.rootEntry;
    item.el.remove();
    removeHostIfEmpty(entry, host);
    var i = toastItems.indexOf(item);
    if (i >= 0) toastItems.splice(i, 1);
    layoutToasts();
    if (focusTarget && focusTarget.isConnected && typeof focusTarget.focus === 'function') {
      focusTarget.focus({ preventScroll: true });
    }
  }

  /** Where focus goes after a card button takes the card away. */
  function toastFocusTarget(item) {
    var prev = item.prevFocus;
    if (prev && prev.isConnected && prev !== document.body && typeof prev.focus === 'function') return prev;
    var target = item.owner.focusTarget;
    if (typeof target === 'function') {
      try { target = target(item); } catch (e) { target = null; }
    }
    if (typeof target === 'string' && document.querySelector) target = document.querySelector(target);
    if (target && target.isConnected && target !== document.body && typeof target.focus === 'function') {
      return target;
    }
    return null;
  }

  /** Adds, changes or removes the action button, always before Close. */
  function setCardAction(item, action) {
    var act = action && typeof action === 'object' && action.label != null && action.label !== '' ? action : null;
    item.action = act;
    if (!act) {
      if (item.actBtn) { item.actBtn.remove(); item.actBtn = null; }
      return;
    }
    if (!item.actBtn) {
      item.actBtn = make('button', { type: 'button', class: 'aurora-toast-action' });
      item.actBtn.addEventListener('click', function (event) {
        var current = item.action;
        item.dismiss(true);
        if (current && typeof current.onClick === 'function') current.onClick(event, item.el);
      });
      item.el.insertBefore(item.actBtn, item.close);
    }
    item.actBtn.textContent = String(act.label);
  }

  /** Moves a live card to its manager's current stack. */
  function moveToast(item, entry, position) {
    var oldHost = item.el.parentNode;
    var oldEntry = item.rootEntry;
    item.el.remove();
    removeHostIfEmpty(oldEntry, oldHost);
    item.rootEntry = entry;
    item.position = position;
    toastHost(entry, position).appendChild(item.el);
  }

  /** Gives a manager its container and its live regions. */
  function setManagerRoot(manager, root) {
    var old = manager.rootEntry;
    if (old && old.root === root) return old;
    var entry = toastRootEntry(root);
    if (old) old.owners = Math.max(0, old.owners - 1);
    entry.owners++;
    manager.rootEntry = entry;
    toastLiveRegion(entry, false);
    toastLiveRegion(entry, true);
    if (old && old.owners === 0) releaseRoot(old);
    return entry;
  }

  function ensureManagerRoot(manager) {
    if (manager.rootEntry) return manager.rootEntry;
    var root = toastResolveRoot(manager.container);
    if (!root) return null;
    return setManagerRoot(manager, root);
  }

  function releaseRoot(entry) {
    if (entry.live) { entry.live.remove(); entry.live = null; }
    if (entry.alert) { entry.alert.remove(); entry.alert = null; }
    Object.keys(entry.hosts).forEach(function (k) {
      var host = entry.hosts[k];
      if (host && !host.children.length) host.remove();
      delete entry.hosts[k];
    });
    var i = toastRoots.indexOf(entry);
    if (i >= 0) toastRoots.splice(i, 1);
  }

  /**
   * Adds one corner toast. The look follows Toastr: a coloured card, an icon, the message and a
   * close button, stacked in the corner and gone after its timeout. `0` keeps it until it is
   * closed, as Toastr does. No message is ever inserted as HTML.
   */
  function showToast(manager, message, type, timeout, tag, action) {
    if (manager._destroyed || typeof document === 'undefined' || !document.body) return null;
    if (!ensureManagerRoot(manager)) return null;
    var cfg = manager.config;
    var entry = manager.rootEntry;
    // Each card carries its manager's theme class, so two managers with different themes can share
    // a corner without repainting each other's cards.
    var themeCls = toastThemeClass(manager);
    var kind = toastKind(type);
    var text = String(message == null ? '' : message);
    var key = tag == null ? '' : String(tag);
    // A repeat is not a second card. The same message from the same manager in the same corner
    // restarts its countdown and adds a count; a tag turns the card it names into the new message,
    // so a working card ("Saving…") becomes its result instead of standing beside it.
    var match = null;
    for (var i = 0; i < toastItems.length; i++) {
      var it = toastItems[i];
      if (it.owner === manager && !it.fading && it.position === cfg.position &&
        it.rootEntry === entry &&
        (key ? it.tag === key : (it.tag === '' && it.kind === kind && it.text === text))) {
        match = it;
        break;
      }
    }
    if (match) {
      match.hold();
      var changed = match.kind !== kind || match.text !== text;
      match.kind = kind;
      match.icon.textContent = toastIcon(kind);
      match.label.textContent = text;
      match.text = text;
      match.timeout = timeout;
      match.count = key ? 1 : match.count + 1;
      match.countEl.textContent = match.count > 1 ? '\u00d7' + match.count : '';
      setCardAction(match, action);
      var wait = toastWait(cfg, text, timeout, kind);
      match.left = wait;
      match.paused = wait > 0;
      match.el.className = toastClassName(match, themeCls);
      toastProgress(match);
      match.arm();
      if (changed) toastAnnounce(entry, text, kind === 'error');
      layoutToasts();
      return match.el;
    }
    var host = toastHost(entry, cfg.position);
    // A card without a timeout has no countdown to pause, so it never carries the paused class.
    var waitNew = toastWait(cfg, text, timeout, kind);
    // The card is the picture, not the announcement: the live regions above speak the message, so
    // the card carries no role of its own and a message is never read twice.
    var toast = make('div', {
      class: 'aurora-toast aurora-toast-' + kind + themeCls + (waitNew > 0 ? ' aurora-toast-paused' : '')
    });
    // A right-to-left page keeps its cards right-to-left, whatever the page around it sets.
    if (manager.direction === 'rtl') toast.setAttribute('dir', 'rtl');
    var icon = make('span', { class: 'aurora-toast-icon', 'aria-hidden': 'true', text: toastIcon(kind) });
    toast.appendChild(icon);
    var label = make('span', { class: 'aurora-toast-text', text: text });
    toast.appendChild(label);
    var countEl = make('span', { class: 'aurora-toast-count', 'aria-hidden': 'true' });
    toast.appendChild(countEl);
    var close = make('button', { type: 'button', class: 'aurora-toast-close', 'aria-label': manager.closeLabel || 'Close' },
      [make('span', { text: '\u00d7', 'aria-hidden': 'true' })]);
    toast.appendChild(close);
    var progress = make('span', { class: 'aurora-toast-progress', 'aria-hidden': 'true' });
    toast.appendChild(progress);
    var item = {
      el: toast, icon: icon, label: label, countEl: countEl, count: 1, close: close, progress: progress,
      text: text, kind: kind, tag: key, timeout: timeout, timer: 0, owner: manager,
      rootEntry: entry, gone: false, fading: false, paused: waitNew > 0, hovered: false,
      position: cfg.position, left: waitNew, started: 0, arm: null, hold: null, dismiss: null,
      action: null, actBtn: null, prevFocus: null
    };
    setCardAction(item, action);
    toastItems.push(item);
    // A card that is going away waits for its fade, then leaves through the one drop path.
    item.dismiss = function (restore) {
      if (item.gone || item.fading) return;
      var target = restore ? toastFocusTarget(item) : null;
      item.fading = true;
      item.hold();
      toast.classList.add('aurora-toast-out');
      setTimeout(function () {
        // An action callback may move focus to a dialog; only restore it when the card still owns it.
        var active = document.activeElement;
        var keep = item.el.contains(active) || active === document.body || !active;
        dropToast(item, keep ? target : null);
      }, 160);
    };
    // A card made in a hidden tab waits: the countdown starts when the page is shown.
    item.arm = function () {
      if (item.fading || item.started || item.left <= 0 || document.hidden || heldToast(item)) return;
      item.started = Date.now();
      item.timer = setTimeout(function () { item.dismiss(false); }, item.left);
      item.paused = false;
      toast.classList.remove('aurora-toast-paused');
    };
    // Hovering, focusing or hiding the tab takes the time that is left, not the full countdown, so
    // a card is not given a second life by every pointer that crosses it. A touch does not hold:
    // only a pointer that can hover does.
    item.hold = function () {
      if (item.started) {
        item.left = Math.max(0, item.left - (Date.now() - item.started));
        item.started = 0;
      }
      clearTimeout(item.timer);
      if (item.left > 0) {
        item.paused = true;
        toast.classList.add('aurora-toast-paused');
      }
    };
    close.addEventListener('click', function () { item.dismiss(true); });
    toast.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        item.dismiss(true);
      }
    });
    toast.addEventListener('pointerenter', function (e) {
      if (e.pointerType === 'touch') return;
      item.hovered = true;
      item.hold();
    });
    toast.addEventListener('pointerleave', function (e) {
      if (e.pointerType === 'touch') return;
      item.hovered = false;
      item.arm();
    });
    toast.addEventListener('focusin', function (e) {
      var from = e.relatedTarget;
      if (from && from !== toast && !toast.contains(from)) item.prevFocus = from;
      else if (!from) item.prevFocus = null;
      item.hold();
    });
    toast.addEventListener('focusout', item.arm);
    host.appendChild(toast);
    if (!toastWatching) {
      toastWatching = true;
      document.addEventListener('visibilitychange', pauseToastTimers);
      window.addEventListener('resize', layoutToasts);
    }
    toastProgress(item);
    toastAnnounce(entry, text, kind === 'error');
    trimToasts(manager, item);
    item.arm();
    layoutToasts();
    return toast;
  }

  function clearManager(manager) {
    var gone = toastItems.filter(function (it) { return it.owner === manager && !it.gone; });
    gone.forEach(function (it) {
      dropToast(it, it.el.contains(document.activeElement) ? toastFocusTarget(it) : null);
    });
    return gone.length;
  }

  function closeManager(manager, tag) {
    if (tag == null || tag === '') return false;
    var key = String(tag);
    for (var i = 0; i < toastItems.length; i++) {
      var it = toastItems[i];
      if (it.owner === manager && it.tag === key && !it.gone) {
        dropToast(it, it.el.contains(document.activeElement) ? toastFocusTarget(it) : null);
        return true;
      }
    }
    return false;
  }

  /** Repaints the live cards of a manager after its theme, direction or close label changes. */
  function repaintManager(manager) {
    var themeCls = toastThemeClass(manager);
    toastItems.forEach(function (it) {
      if (it.owner !== manager || it.fading || it.gone) return;
      it.el.className = toastClassName(it, themeCls);
      if (manager.direction === 'rtl') {
        if (it.el.getAttribute('dir') !== 'rtl') it.el.setAttribute('dir', 'rtl');
      } else if (it.el.hasAttribute('dir')) {
        it.el.removeAttribute('dir');
      }
      it.close.setAttribute('aria-label', manager.closeLabel || 'Close');
    });
  }

  /** Applies a configure() change to the cards that are already on the page. */
  function syncManagerCards(manager, timeoutChanged, cornerChanged) {
    var entry = manager.rootEntry;
    if (!entry) return;
    var cfg = manager.config;
    toastItems.slice().forEach(function (it) {
      if (it.owner !== manager || it.gone || it.fading) return;
      if (it.rootEntry !== entry || it.position !== cfg.position) moveToast(it, entry, cfg.position);
      if (timeoutChanged) {
        var wait = toastWait(cfg, it.text, it.timeout, it.kind);
        clearTimeout(it.timer);
        it.started = 0;
        it.left = wait;
        it.paused = wait > 0;
        it.el.className = toastClassName(it, toastThemeClass(manager));
        toastProgress(it);
        it.arm();
      }
    });
    if (timeoutChanged || cornerChanged) trimToasts(manager, null);
    layoutToasts();
  }

  function destroyManager(manager) {
    if (manager._destroyed) return;
    manager._destroyed = true;
    toastOwners = Math.max(0, toastOwners - 1);
    toastItems.slice().forEach(function (it) { if (it.owner === manager) dropToast(it); });
    var entry = manager.rootEntry;
    manager.rootEntry = null;
    if (entry) {
      entry.owners = Math.max(0, entry.owners - 1);
      if (entry.owners === 0) releaseRoot(entry);
    }
    if (toastOwners) return;
    if (toastWatching) {
      document.removeEventListener('visibilitychange', pauseToastTimers);
      window.removeEventListener('resize', layoutToasts);
      toastWatching = false;
    }
  }

  /** Updates the manager options; changes to position, cap, timeout, container, theme, direction,
   * close label and focus target reach the live cards too. */
  function configureManager(manager, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var oldTheme = manager.theme, oldDirection = manager.direction, oldLabel = manager.closeLabel;
    var oldConfig = manager.config;
    manager.config = toastConfig(opts);
    if (opts.theme !== undefined) manager.theme = opts.theme || '';
    if (opts.direction !== undefined) manager.direction = opts.direction || '';
    if (opts.closeLabel !== undefined) manager.closeLabel = opts.closeLabel == null ? 'Close' : String(opts.closeLabel);
    if (opts.focusTarget !== undefined) manager.focusTarget = opts.focusTarget || null;
    if (opts.container !== undefined) manager.container = opts.container;
    var timeoutChanged = !sameTimeout(oldConfig, manager.config);
    var cornerChanged = oldConfig.position !== manager.config.position ||
      oldConfig.max !== manager.config.max;
    if (typeof document !== 'undefined' && document.body) {
      var root = toastResolveRoot(manager.container);
      if (!manager.rootEntry || manager.rootEntry.root !== root) {
        setManagerRoot(manager, root);
        cornerChanged = true;
      }
    }
    if (manager.theme !== oldTheme || manager.direction !== oldDirection || manager.closeLabel !== oldLabel) {
      repaintManager(manager);
    }
    if (manager.rootEntry) syncManagerCards(manager, timeoutChanged, cornerChanged);
    return manager;
  }

  /**
   * Makes one toast manager. `options` is `{ position, max, timeOut, theme, direction, closeLabel,
   * container, focusTarget }`; only `position`, `max` and `timeOut` are needed for plain use. Its
   * cards leave when it is destroyed, and the last manager takes the live regions away.
   */
  function create(options) {
    var manager = {
      config: toastConfig({}),
      theme: '',
      direction: '',
      closeLabel: 'Close',
      container: undefined,
      focusTarget: null,
      held: false,
      rootEntry: null,
      _destroyed: false
    };
    manager.configure = function (next) { return configureManager(manager, next); };
    /** Shows a card and returns it, or null when there is no document to draw on. */
    manager.show = function (message, type, timeout, tag, action) {
      return showToast(manager, message, type, timeout, tag, action);
    };
    /** Takes away the card with this tag and returns true when one went. */
    manager.close = function (tag) { return closeManager(manager, tag); };
    /** Takes away every card of this manager and returns how many went. */
    manager.clear = function () { return clearManager(manager); };
    /** Pauses every card of this manager until resume(), so a dialog or a reader can hold them. */
    manager.hold = function () {
      manager.held = true;
      toastItems.forEach(function (it) {
        if (it.owner === manager && !it.gone && !it.fading) it.hold();
      });
      return manager;
    };
    /** Lets the cards of this manager run again with the time that was left. */
    manager.resume = function () {
      manager.held = false;
      toastItems.forEach(function (it) {
        if (it.owner === manager && !it.gone && !it.fading) it.arm();
      });
      return manager;
    };
    /** Takes away every card of this manager and leaves the toast layer. */
    manager.destroy = function () { destroyManager(manager); };
    configureManager(manager, options);
    toastOwners++;
    return manager;
  }

  return {
    create: create,
    sides: TOAST_SIDES.slice(),
    version: VERSION
  };
});
