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
  var VERSION = '1.0.0';
  var toastHosts = {};   // position -> stack node
  var toastLive = null;  // polite status region
  var toastAlert = null; // assertive alert region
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

  /** The option as one shape, so a plain `true` and a full object behave the same. */
  function toastConfig(value) {
    var cfg = value && typeof value === 'object' ? value : {};
    return {
      position: TOAST_SIDES.indexOf(cfg.position) >= 0 ? cfg.position : 'top-right',
      max: typeof cfg.max === 'number' && cfg.max > 0 ? Math.min(cfg.max, 6) : 4,
      timeOut: typeof cfg.timeOut === 'number' ? cfg.timeOut : 4000
    };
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

  /**
   * The announcement channel: one visually hidden live region for normal messages and one for
   * errors. A screen reader announces a change inside a region it already knows; a region inserted
   * together with its text is often not announced at all. So the regions are made first, and only
   * their content changes later. Each message is a new line, not a replacement: two messages in the
   * same moment would otherwise leave only the second one spoken.
   */
  function toastLiveRegion(assertive) {
    var node = assertive ? toastAlert : toastLive;
    if (node && node.isConnected) return node;
    node = make('div', {
      class: 'aurora-toasts-live',
      role: assertive ? 'alert' : 'status',
      'aria-live': assertive ? 'assertive' : 'polite'
    });
    document.body.insertBefore(node, document.body.firstChild);
    if (assertive) toastAlert = node;
    else toastLive = node;
    return node;
  }

  function toastAnnounce(text, assertive) {
    var live = toastLiveRegion(assertive);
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
  function toastWait(cfg, text, timeout) {
    if (timeout != null) return timeout > 0 ? Number(timeout) : 0;
    if (cfg.timeOut <= 0) return 0;
    return cfg.timeOut + Math.min(cfg.timeOut, Math.max(0, text.length - 40) * 40);
  }

  /** True while the reader is on a card, by a hovering pointer or by the keyboard. */
  function heldToast(item) {
    return item.hovered || item.el.contains(document.activeElement);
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
  function trimToasts(cfg, keep) {
    var cap = cfg.max;
    for (;;) {
      var mine = toastItems.filter(function (it) { return it.position === cfg.position; });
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
    ['top-left', 'bottom-left'].forEach(function (position) {
      if (toastHosts[position]) toastHosts[position].style.removeProperty('--aurora-toast-shift');
    });
    if (typeof window === 'undefined' || !window.matchMedia || !window.matchMedia('(max-width: 480px)').matches) return;
    ['top', 'bottom'].forEach(function (edge) {
      var right = toastHosts[edge + '-right'];
      var left = toastHosts[edge + '-left'];
      if (!right || !left) return;
      var gap = Math.round(right.getBoundingClientRect().height);
      if (gap > 0) left.style.setProperty('--aurora-toast-shift', (edge === 'top' ? gap + 8 : -(gap + 8)) + 'px');
    });
  }

  /** The stack for one corner. Managers in the same corner share it; another corner has its own. */
  function toastContainer(position) {
    var host = toastHosts[position];
    if (host && host.isConnected) return host;
    host = make('div', { class: 'aurora-toasts' });
    if (position === 'bottom-right' || position === 'bottom-left') host.classList.add('aurora-toasts-bottom');
    if (position === 'top-left' || position === 'bottom-left') host.classList.add('aurora-toasts-left');
    document.body.insertBefore(host, document.body.firstChild);
    toastHosts[position] = host;
    return host;
  }

  /** Takes one card off its stack: its timer and its node, then that stack if it was the last one. */
  function dropToast(item) {
    if (item.gone) return;
    item.gone = true;
    item.started = 0;
    item.left = 0;
    clearTimeout(item.timer);
    item.el.remove();
    var i = toastItems.indexOf(item);
    if (i >= 0) toastItems.splice(i, 1);
    var host = toastHosts[item.position];
    if (host && !host.children.length) {
      host.remove();
      delete toastHosts[item.position];
    }
    layoutToasts();
  }

  /**
   * Adds one corner toast. The look follows Toastr: a coloured card, an icon, the message and a
   * close button, stacked in the corner and gone after its timeout. `0` keeps it until it is
   * closed, as Toastr does. No message is ever inserted as HTML.
   */
  function showToast(manager, message, type, timeout, tag, action) {
    if (manager._destroyed || typeof document === 'undefined' || !document.body) return null;
    var cfg = manager.config;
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
      match.count = key ? 1 : match.count + 1;
      match.countEl.textContent = match.count > 1 ? '\u00d7' + match.count : '';
      match.left = toastWait(cfg, text, timeout);
      match.el.className = toastClassName(match, themeCls);
      toastProgress(match);
      match.arm();
      if (changed) toastAnnounce(text, kind === 'error');
      layoutToasts();
      return match.el;
    }
    var host = toastContainer(cfg.position);
    // The card is the picture, not the announcement: the live regions above speak the message, so
    // the card carries no role of its own and a message is never read twice.
    var toast = make('div', { class: 'aurora-toast aurora-toast-' + kind + themeCls + ' aurora-toast-paused' });
    // A right-to-left page keeps its cards right-to-left, whatever the page around it sets.
    if (manager.direction === 'rtl') toast.setAttribute('dir', 'rtl');
    var icon = make('span', { class: 'aurora-toast-icon', 'aria-hidden': 'true', text: toastIcon(kind) });
    toast.appendChild(icon);
    var label = make('span', { class: 'aurora-toast-text', text: text });
    toast.appendChild(label);
    var countEl = make('span', { class: 'aurora-toast-count', 'aria-hidden': 'true' });
    toast.appendChild(countEl);
    var act = action && typeof action === 'object' && action.label != null && action.label !== '' ? action : null;
    var actBtn = null;
    if (act) {
      actBtn = make('button', { type: 'button', class: 'aurora-toast-action', text: String(act.label) });
      toast.appendChild(actBtn);
    }
    var close = make('button', { type: 'button', class: 'aurora-toast-close', 'aria-label': manager.closeLabel || 'Close' },
      [make('span', { text: '\u00d7', 'aria-hidden': 'true' })]);
    toast.appendChild(close);
    var progress = make('span', { class: 'aurora-toast-progress', 'aria-hidden': 'true' });
    toast.appendChild(progress);
    var item = {
      el: toast, icon: icon, label: label, countEl: countEl, count: 1, close: close, progress: progress,
      text: text, kind: kind, tag: key, timer: 0, owner: manager,
      gone: false, fading: false, paused: true, hovered: false, position: cfg.position,
      left: 0, started: 0, arm: null, hold: null
    };
    item.left = toastWait(cfg, text, timeout);
    toastItems.push(item);
    // A card that is going away waits for its fade, then leaves through the one drop path.
    item.dismiss = function () {
      if (item.gone || item.fading) return;
      item.fading = true;
      item.hold();
      toast.classList.add('aurora-toast-out');
      setTimeout(function () { dropToast(item); }, 160);
    };
    // A card made in a hidden tab waits: the countdown starts when the page is shown.
    item.arm = function () {
      if (item.fading || item.started || item.left <= 0 || document.hidden || heldToast(item)) return;
      item.started = Date.now();
      item.timer = setTimeout(item.dismiss, item.left);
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
      item.paused = true;
      toast.classList.add('aurora-toast-paused');
    };
    close.addEventListener('click', item.dismiss);
    if (actBtn) {
      actBtn.addEventListener('click', function (event) {
        item.dismiss();
        if (typeof act.onClick === 'function') act.onClick(event, toast);
      });
    }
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
    toast.addEventListener('focusin', item.hold);
    toast.addEventListener('focusout', item.arm);
    host.appendChild(toast);
    if (!toastWatching) {
      toastWatching = true;
      document.addEventListener('visibilitychange', pauseToastTimers);
      window.addEventListener('resize', layoutToasts);
    }
    toastProgress(item);
    toastAnnounce(text, kind === 'error');
    trimToasts(cfg, item);
    item.arm();
    layoutToasts();
    return toast;
  }

  function clearManager(manager) {
    var gone = toastItems.filter(function (it) { return it.owner === manager && !it.gone; });
    gone.forEach(function (it) { dropToast(it); });
    return gone.length;
  }

  function closeManager(manager, tag) {
    if (tag == null || tag === '') return false;
    var key = String(tag);
    for (var i = 0; i < toastItems.length; i++) {
      var it = toastItems[i];
      if (it.owner === manager && it.tag === key && !it.gone) {
        dropToast(it);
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
      if (manager.direction === 'rtl') it.el.setAttribute('dir', 'rtl');
      else it.el.removeAttribute('dir');
      it.close.setAttribute('aria-label', manager.closeLabel || 'Close');
    });
  }

  function destroyManager(manager) {
    if (manager._destroyed) return;
    manager._destroyed = true;
    toastOwners = Math.max(0, toastOwners - 1);
    toastItems.slice().forEach(function (it) { if (it.owner === manager) dropToast(it); });
    if (toastOwners) return;
    if (toastLive) { toastLive.remove(); toastLive = null; }
    if (toastAlert) { toastAlert.remove(); toastAlert = null; }
    if (toastWatching) {
      document.removeEventListener('visibilitychange', pauseToastTimers);
      window.removeEventListener('resize', layoutToasts);
      toastWatching = false;
    }
  }

  /** Updates the corner, cap, timeout and optional theme, direction and close label of a manager. */
  function configureManager(manager, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var oldTheme = manager.theme, oldDirection = manager.direction, oldLabel = manager.closeLabel;
    manager.config = toastConfig(opts);
    if (opts.theme !== undefined) manager.theme = opts.theme || '';
    if (opts.direction !== undefined) manager.direction = opts.direction || '';
    if (opts.closeLabel !== undefined) manager.closeLabel = opts.closeLabel == null ? 'Close' : String(opts.closeLabel);
    if (manager.theme !== oldTheme || manager.direction !== oldDirection || manager.closeLabel !== oldLabel) {
      repaintManager(manager);
    }
    return manager;
  }

  /**
   * Makes one toast manager. `options` is `{ position, max, timeOut, theme, direction, closeLabel }`;
   * only `position`, `max` and `timeOut` are needed for plain use. Its cards leave when it is
   * destroyed, and the last manager takes the live regions away.
   */
  function create(options) {
    var manager = {
      config: toastConfig({}),
      theme: '',
      direction: '',
      closeLabel: 'Close',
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
    /** Takes away every card of this manager and leaves the toast layer. */
    manager.destroy = function () { destroyManager(manager); };
    configureManager(manager, options);
    toastOwners++;
    if (typeof document !== 'undefined' && document.body) {
      toastLiveRegion(false);
      toastLiveRegion(true);
    }
    return manager;
  }

  return {
    create: create,
    sides: TOAST_SIDES.slice(),
    version: VERSION
  };
});
