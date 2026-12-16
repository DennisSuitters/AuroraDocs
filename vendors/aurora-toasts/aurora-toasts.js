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
  var TOAST_LABELS = { close: 'Close', count: '{count} times', region: 'Notifications', alert: 'Errors' };
  var VERSION = '1.2.0';
  var toastRoots = [];   // one entry for each container: live regions, stacks and manager count
  var toastItems = [];   // one record for each card, oldest first
  var toastModals = [];  // open modal dialogs by scope, in the order they opened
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
      timeOut: timeOut,
      newestAtEdge: cfg.newestAtEdge === true,
      compact: cfg.compact === true,
      closeButton: cfg.closeButton !== false,
      progressBar: cfg.progressBar !== false,
      dedupe: cfg.dedupe !== false
    };
  }

  /** The spoken and visible wording, with English defaults. */
  function toastLabels(value, base) {
    var out = {};
    ['close', 'count', 'region', 'alert'].forEach(function (k) {
      out[k] = base && base[k] != null && base[k] !== '' ? base[k] : TOAST_LABELS[k];
    });
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      ['close', 'count', 'region', 'alert'].forEach(function (k) {
        if (value[k] != null && value[k] !== '') out[k] = String(value[k]);
      });
    }
    return out;
  }

  function toastCountText(labels, count) {
    return String(labels.count || TOAST_LABELS.count).replace(/\{count\}/g, String(count));
  }

  /** Custom properties for each card, with non-string values turned into strings. */
  function toastCardVars(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    var vars = {};
    Object.keys(value).forEach(function (k) {
      if (k.indexOf('--') === 0 && value[k] != null) vars[k] = String(value[k]);
    });
    return vars;
  }

  function sameCardVars(a, b) {
    var x = a || {}, y = b || {};
    var xk = Object.keys(x), yk = Object.keys(y);
    if (xk.length !== yk.length) return false;
    for (var i = 0; i < xk.length; i++) {
      if (x[xk[i]] !== y[xk[i]]) return false;
    }
    return true;
  }

  function applyCardVars(item, vars) {
    (item.cardVarNames || []).forEach(function (k) { item.el.style.removeProperty(k); });
    var names = [];
    Object.keys(vars || {}).forEach(function (k) {
      if (k.indexOf('--') !== 0) return;
      item.el.style.setProperty(k, vars[k]);
      names.push(k);
    });
    item.cardVarNames = names;
  }

  /** Runs a page callback without letting it break the toast state. */
  function toastCall(manager, name, args) {
    var fn = manager[name];
    if (typeof fn !== 'function') return;
    try { fn.apply(null, args); }
    catch (err) {
      if (typeof console !== 'undefined' && console.error) console.error('AuroraToasts ' + name + ' failed:', err);
    }
  }

  /** Reports a rejected or throwing card action to the manager's onError. */
  function toastActionError(manager, err) {
    if (typeof manager.onError === 'function') {
      try { manager.onError('toastAction', err); } catch (_) { /* host error */ }
    } else if (typeof console !== 'undefined' && console.error) {
      console.error(err);
    }
  }

  /** True while a card action promise is still running. */
  function actionKey(act) {
    return act && act.id != null && act.id !== '' ? String(act.id) : String(act && act.label);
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

  /** The extra classes a card of this manager carries: its theme and compact mode. */
  function toastCardClass(manager) {
    return toastThemeClass(manager) + (manager.config.compact ? ' aurora-toast-compact' : '');
  }

  function toastClassName(item, themeCls) {
    return 'aurora-toast aurora-toast-' + item.kind + themeCls +
      (item.actions && item.actions.length > 1 ? ' aurora-toast-multi' : '') +
      (item.fading ? ' aurora-toast-out' : '') +
      (item.paused ? ' aurora-toast-paused' : '') +
      (item.busy ? ' aurora-toast-busy' : '');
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
      'aria-live': assertive ? 'assertive' : 'polite',
      'aria-label': entry.labels ? (assertive ? entry.labels.alert : entry.labels.region) : null
    });
    entry.root.insertBefore(node, entry.root.firstChild);
    if (assertive) entry.alert = node;
    else entry.live = node;
    return node;
  }

  function applyLiveLabels(entry, labels) {
    if (!entry || !labels) return;
    entry.labels = labels;
    if (entry.live) entry.live.setAttribute('aria-label', labels.region);
    if (entry.alert) entry.alert.setAttribute('aria-label', labels.alert);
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
    return item.hovered || item.owner.held || item.busy || item.el.contains(document.activeElement);
  }

  /** Sets the countdown line to the card's full time (or hides it when the card has no timeout). */
  function toastProgress(item) {
    item.progress.hidden = item.left <= 0 || !item.owner.config.progressBar;
    if (item.left <= 0 || item.progress.hidden) return;
    item.progress.style.setProperty('--aurora-toast-duration', item.left + 'ms');
    item.progress.style.animation = 'none';
    void item.progress.offsetWidth;
    item.progress.style.animation = '';
  }

  /**
   * A full corner pushes a card out, so a page in a loop cannot bury itself. The cap of a shared
   * corner is the smallest `max` of the managers that have cards in it. A plain card goes before a
   * card with an action, and both go before an error; a new plain card can be the one that goes when
   * every other card is protected. The manager that holds the most cards there loses its oldest
   * first, so a burst from one manager takes its own cards off before a quiet manager's. A focused
   * card stays. A held card goes only when every card at its priority is held too.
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
      var focused = mine.filter(function (it) { return it.el.contains(document.activeElement); })[0];
      var candidates = mine.filter(function (it) { return it !== focused; });
      if (!candidates.length) return;
      var rank = function (it) {
        if (it.kind === 'error') return 2;
        return it.actions && it.actions.length ? 1 : 0;
      };
      var lowest = 2;
      candidates.forEach(function (it) { if (rank(it) < lowest) lowest = rank(it); });
      var pool = candidates.filter(function (it) { return rank(it) === lowest; });
      // The newest card stays when it shares the lowest rank with another card.
      var rest = pool.filter(function (it) { return it !== keep; });
      if (rest.length) pool = rest;
      var unheld = pool.filter(function (it) { return !heldToast(it); });
      if (unheld.length) pool = unheld;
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
        if (oldest) { dropToast(oldest, null, 'trim'); break; }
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

  /** Brings a stack to the top of the browser top layer, above any dialog shown since. */
  function raiseToasts(host) {
    if (!host || typeof host.showPopover !== 'function') return;
    try {
      if (typeof host.hidePopover === 'function' && host.matches(':popover-open')) host.hidePopover();
      host.showPopover();
    } catch (e) { /* no popover support: the CSS z-index keeps the stack in view */ }
  }

  function toastModalStack(scope) {
    for (var i = 0; i < toastModals.length; i++) {
      if (toastModals[i].scope === scope) return toastModals[i];
    }
    var entry = { scope: scope, list: [] };
    toastModals.push(entry);
    return entry;
  }

  /** The last opened modal dialog for a toast root, so its stack can live in the modal top layer. */
  function toastModalOf(entry) {
    if (typeof document === 'undefined') return null;
    var scope = entry && entry.root && entry.root.getRootNode ? entry.root.getRootNode() : document;
    if (!scope || typeof scope.querySelectorAll !== 'function') scope = document;
    var list;
    try { list = Array.prototype.slice.call(scope.querySelectorAll('dialog:modal')); } catch (e) { return null; }
    var stack = toastModalStack(scope);
    stack.list = stack.list.filter(function (d) {
      return d && d.isConnected && d.getRootNode() === scope && list.indexOf(d) >= 0;
    });
    list.forEach(function (d) {
      if (d && d.isConnected && stack.list.indexOf(d) < 0) stack.list.push(d);
    });
    return stack.list.length ? stack.list[stack.list.length - 1] : null;
  }

  /** Moves every stack of a root into the topmost modal dialog, or back when no modal is open. */
  function syncToastModal(entry) {
    if (!entry || !entry.root) return;
    var target = toastModalOf(entry) || entry.root;
    Object.keys(entry.hosts).forEach(function (k) {
      var host = entry.hosts[k];
      if (!host || !host.isConnected) return;
      if (host.parentNode !== target) target.insertBefore(host, target.firstChild);
      raiseToasts(host);
    });
  }

  function syncAllToastModals(event) {
    var target = event && event.target;
    if (!target || String(target.tagName || '').toUpperCase() !== 'DIALOG') return;
    var scope = target.getRootNode ? target.getRootNode() : document;
    var stack = toastModalStack(scope);
    var i = stack.list.indexOf(target);
    if (i >= 0) stack.list.splice(i, 1);
    var open = false;
    try { open = target.isConnected && typeof target.matches === 'function' && target.matches('dialog:modal'); }
    catch (e) { open = !!(target.isConnected && target.open); }
    if (open) stack.list.push(target);
    toastRoots.slice().forEach(syncToastModal);
    layoutToasts();
  }

  /** The stack for one corner. Managers in the same corner share it; another corner has its own. */
  function toastHost(entry, position) {
    var target = toastModalOf(entry) || entry.root;
    var host = entry.hosts[position];
    if (host && host.isConnected) {
      if (host.parentNode !== target) target.insertBefore(host, target.firstChild);
      raiseToasts(host);
      return host;
    }
    host = make('div', { class: 'aurora-toasts', popover: 'manual' });
    if (position === 'bottom-right' || position === 'bottom-left') host.classList.add('aurora-toasts-bottom');
    if (position === 'top-left' || position === 'bottom-left') host.classList.add('aurora-toasts-left');
    target.insertBefore(host, target.firstChild);
    entry.hosts[position] = host;
    raiseToasts(host);
    return host;
  }

  function removeHostIfEmpty(entry, host) {
    if (!host || host.children.length) return;
    if (entry) {
      Object.keys(entry.hosts).forEach(function (k) {
        if (entry.hosts[k] === host) delete entry.hosts[k];
      });
    }
    if (host.isConnected) host.remove();
  }

  /** Takes one card off its stack: its timer and its node, then that stack if it was the last one. */
  function dropToast(item, focusTarget, reason) {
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
    toastCall(item.owner, 'onClose', [item.el, reason || 'close']);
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

  /** One action or a list of actions, with invalid entries removed. */
  function toastActions(action) {
    return (Array.isArray(action) ? action : [action]).filter(function (a) {
      return a && typeof a === 'object' && a.label != null && a.label !== '';
    });
  }

  /** Adds, changes or removes the action buttons, always before Close. */
  function setCardAction(item, action) {
    var acts = toastActions(action);
    var active = typeof document !== 'undefined' ? document.activeElement : null;
    var focusedIndex = -1;
    var focusedKey = '';
    if (active && item.actWrap && item.actWrap.contains(active)) {
      var oldButtons = item.actWrap.children;
      for (var i = 0; i < oldButtons.length; i++) {
        if (oldButtons[i] === active) {
          focusedIndex = i;
          focusedKey = oldButtons[i].getAttribute('data-aurora-action') || '';
          break;
        }
      }
    }
    item.actions = acts;
    if (!acts.length) {
      if (item.actWrap) { item.actWrap.remove(); item.actWrap = null; }
      if (focusedIndex >= 0 && item.close && item.close.isConnected && !item.close.hidden) {
        item.close.focus({ preventScroll: true });
      }
      return;
    }
    if (!item.actWrap) {
      item.actWrap = make('span', { class: 'aurora-toast-actions' });
      item.el.insertBefore(item.actWrap, item.close);
    }
    while (item.actWrap.firstChild) item.actWrap.removeChild(item.actWrap.firstChild);
    acts.forEach(function (act) {
      var btn = make('button', {
        type: 'button', class: 'aurora-toast-action', text: String(act.label),
        'data-aurora-action': actionKey(act)
      });
      if (item.busy) btn.disabled = true;
      btn.addEventListener('click', function (event) {
        runCardAction(item, act, event);
      });
      item.actWrap.appendChild(btn);
    });
    if (focusedIndex >= 0) {
      var next = null;
      if (focusedKey) {
        var newButtons = item.actWrap.children;
        for (var j = 0; j < newButtons.length; j++) {
          if (newButtons[j].getAttribute('data-aurora-action') === focusedKey) { next = newButtons[j]; break; }
        }
      }
      if (!next) next = item.actWrap.children[focusedIndex] || null;
      if (!next && item.close && item.close.isConnected && !item.close.hidden) next = item.close;
      if (next) {
        try { next.focus({ preventScroll: true }); } catch (e) { next.focus(); }
      }
    }
  }

  /** Marks an action promise as busy: the card stays open and its actions wait. */
  function setActionBusy(item, busy) {
    item.busy = busy;
    if (busy) {
      item.el.setAttribute('aria-busy', 'true');
      if (item.hold) item.hold();
    } else {
      item.el.removeAttribute('aria-busy');
    }
    item.el.classList.toggle('aurora-toast-busy', busy);
    var buttons = item.actWrap ? item.actWrap.querySelectorAll('.aurora-toast-action') : [];
    for (var i = 0; i < buttons.length; i++) buttons[i].disabled = busy;
  }

  /** Runs one action. A thenable keeps the card open and busy until it settles. */
  function runCardAction(item, act, event) {
    if (item.busy) return;
    var result;
    try {
      result = typeof act.onClick === 'function' ? act.onClick(event, item.el) : undefined;
    } catch (err) {
      item.dismiss(true, 'action');
      toastActionError(item.owner, err);
      return;
    }
    if (result && typeof result.then === 'function') {
      setActionBusy(item, true);
      result.then(function () {
        if (item.gone) return;
        setActionBusy(item, false);
        item.dismiss(true, 'action');
      }, function (err) {
        if (item.gone) return;
        setActionBusy(item, false);
        item.arm();
        toastActionError(item.owner, err);
      });
      return;
    }
    item.dismiss(true, 'action');
  }

  /** Adds a card at the end of its stack, or at the corner edge when newestAtEdge is on. */
  function placeToast(item, host) {
    if (item.owner.config.newestAtEdge) host.insertBefore(item.el, host.firstChild);
    else host.appendChild(item.el);
  }

  /** Moves a live card to its manager's current stack and keeps keyboard focus in it. */
  function moveToast(item, entry, position) {
    var active = typeof document !== 'undefined' ? document.activeElement : null;
    var hadFocus = !!(active && item.el.contains(active) && typeof active.focus === 'function');
    var oldHost = item.el.parentNode;
    var oldEntry = item.rootEntry;
    item.el.remove();
    removeHostIfEmpty(oldEntry, oldHost);
    item.rootEntry = entry;
    item.position = position;
    placeToast(item, toastHost(entry, position));
    if (hadFocus && document.activeElement !== active) {
      try { active.focus({ preventScroll: true }); } catch (e) { try { active.focus(); } catch (err) { /* ignore */ } }
    }
  }

  /** Gives a manager its container and its live regions. */
  function setManagerRoot(manager, root) {
    var old = manager.rootEntry;
    if (old && old.root === root) return old;
    var entry = toastRootEntry(root);
    if (old) old.owners = Math.max(0, old.owners - 1);
    entry.owners++;
    manager.rootEntry = entry;
    applyLiveLabels(entry, manager.labels);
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
    // Each card carries its manager's theme and compact flags, so two managers with different
    // settings can share a corner without repainting each other's cards.
    var themeCls = toastCardClass(manager);
    var kind = toastKind(type);
    var text = String(message == null ? '' : message);
    var key = tag == null ? '' : String(tag);
    syncToastModal(entry);
    // A repeat is not a second card. The same message from the same manager in the same corner
    // restarts its countdown and adds a count; a tag turns the card it names into the new message,
    // so a working card ("Saving…") becomes its result instead of standing beside it.
    var match = null;
    for (var i = 0; i < toastItems.length; i++) {
      var it = toastItems[i];
      if (it.owner === manager && !it.fading && it.position === cfg.position &&
        it.rootEntry === entry &&
        (key ? it.tag === key : (cfg.dedupe && it.tag === '' && it.kind === kind && it.text === text))) {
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
      match.close.hidden = !cfg.closeButton;
      toastProgress(match);
      match.arm();
      if (changed) toastAnnounce(entry, text, kind === 'error');
      else if (match.count > 1) toastAnnounce(entry, text + ', ' + toastCountText(manager.labels, match.count), kind === 'error');
      layoutToasts();
      return match.el;
    }
    var host = toastHost(entry, cfg.position);
    // A card without a timeout has no countdown to pause, so it never carries the paused class.
    var waitNew = toastWait(cfg, text, timeout, kind);
    // The card is the picture, not the announcement: the live regions above speak the message, so
    // the card carries no role of its own and a message is never read twice.
    var toast = make('div', { class: 'aurora-toast aurora-toast-' + kind });
    // A right-to-left page keeps its cards right-to-left, whatever the page around it sets.
    if (manager.direction === 'rtl') toast.setAttribute('dir', 'rtl');
    var icon = make('span', { class: 'aurora-toast-icon', 'aria-hidden': 'true', text: toastIcon(kind) });
    toast.appendChild(icon);
    var label = make('span', { class: 'aurora-toast-text', text: text });
    toast.appendChild(label);
    var countEl = make('span', { class: 'aurora-toast-count', 'aria-hidden': 'true' });
    toast.appendChild(countEl);
    var close = make('button', { type: 'button', class: 'aurora-toast-close', 'aria-label': manager.labels.close },
      [make('span', { text: '\u00d7', 'aria-hidden': 'true' })]);
    if (!cfg.closeButton) close.hidden = true;
    toast.appendChild(close);
    var progress = make('span', { class: 'aurora-toast-progress', 'aria-hidden': 'true' });
    toast.appendChild(progress);
    var item = {
      el: toast, icon: icon, label: label, countEl: countEl, count: 1, close: close, progress: progress,
      text: text, kind: kind, tag: key, timeout: timeout, timer: 0, owner: manager,
      rootEntry: entry, gone: false, fading: false, paused: waitNew > 0, hovered: false,
      position: cfg.position, left: waitNew, started: 0, arm: null, hold: null, dismiss: null,
      actions: [], actWrap: null, prevFocus: null, cardVarNames: [], busy: false
    };
    setCardAction(item, action);
    toast.className = toastClassName(item, themeCls);
    toastItems.push(item);
    // A card that is going away waits for its fade, then leaves through the one drop path.
    item.dismiss = function (restore, reason) {
      if (item.gone || item.fading) return;
      var target = restore ? toastFocusTarget(item) : null;
      item.fading = true;
      item.hold();
      toast.classList.add('aurora-toast-out');
      setTimeout(function () {
        // An action callback may move focus to a dialog; only restore it when the card still owns it.
        var active = document.activeElement;
        var keep = item.el.contains(active) || active === document.body || !active;
        dropToast(item, keep ? target : null, reason || 'close');
      }, 160);
    };
    // A card made in a hidden tab waits: the countdown starts when the page is shown.
    item.arm = function () {
      if (item.fading || item.started || item.busy || item.left <= 0 || document.hidden || heldToast(item)) return;
      item.started = Date.now();
      item.timer = setTimeout(function () { item.dismiss(false, 'timeout'); }, item.left);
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
    close.addEventListener('click', function () { item.dismiss(true, 'close'); });
    toast.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        item.dismiss(true, 'escape');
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
    applyCardVars(item, manager.cardVars);
    if (key !== '') toast.setAttribute('data-aurora-tag', key);
    placeToast(item, host);
    if (!toastWatching) {
      toastWatching = true;
      document.addEventListener('visibilitychange', pauseToastTimers);
      document.addEventListener('toggle', syncAllToastModals, true);
      window.addEventListener('resize', layoutToasts);
    }
    toastProgress(item);
    toastAnnounce(entry, text, kind === 'error');
    trimToasts(manager, item);
    item.arm();
    layoutToasts();
    toastCall(manager, 'onShow', [toast]);
    return toast;
  }

  function clearManager(manager) {
    var gone = toastItems.filter(function (it) { return it.owner === manager && !it.gone; });
    gone.forEach(function (it) {
      dropToast(it, it.el.contains(document.activeElement) ? toastFocusTarget(it) : null, 'clear');
    });
    return gone.length;
  }

  function findManagerCard(manager, target) {
    if (target == null || target === '') return null;
    var isEl = !!(target && target.nodeType === 1);
    var key = isEl ? '' : String(target);
    for (var i = 0; i < toastItems.length; i++) {
      var it = toastItems[i];
      if (it.owner !== manager || it.gone) continue;
      if (isEl ? it.el === target : it.tag === key) return it;
    }
    return null;
  }

  function closeManager(manager, target) {
    var item = findManagerCard(manager, target);
    if (!item) return false;
    dropToast(item, item.el.contains(document.activeElement) ? toastFocusTarget(item) : null, 'api');
    return true;
  }

  /** Changes one card in place: its sentence, kind, action and timeout. */
  function updateManagerCard(manager, target, message, type, timeout, action) {
    var item = findManagerCard(manager, target);
    if (!item || item.fading) return null;
    var cfg = manager.config;
    var kind = toastKind(type);
    var text = String(message == null ? '' : message);
    var changed = item.kind !== kind || item.text !== text;
    item.hold();
    item.kind = kind;
    item.text = text;
    item.timeout = timeout;
    if (changed) {
      item.count = 1;
      item.countEl.textContent = '';
    }
    item.icon.textContent = toastIcon(kind);
    item.label.textContent = text;
    setCardAction(item, action);
    var wait = toastWait(cfg, text, timeout, kind);
    item.left = wait;
    item.paused = wait > 0;
    item.el.className = toastClassName(item, toastCardClass(manager));
    item.close.hidden = !cfg.closeButton;
    toastProgress(item);
    item.arm();
    if (changed) toastAnnounce(item.rootEntry, text, kind === 'error');
    layoutToasts();
    return item.el;
  }

  /** Repaints the live cards of a manager after its theme, direction, labels or layout changes. */
  function repaintManager(manager) {
    var themeCls = toastCardClass(manager);
    toastItems.forEach(function (it) {
      if (it.owner !== manager || it.fading || it.gone) return;
      it.el.className = toastClassName(it, themeCls);
      if (manager.direction === 'rtl') {
        if (it.el.getAttribute('dir') !== 'rtl') it.el.setAttribute('dir', 'rtl');
      } else if (it.el.hasAttribute('dir')) {
        it.el.removeAttribute('dir');
      }
      it.close.setAttribute('aria-label', manager.labels.close);
      it.close.hidden = !manager.config.closeButton;
      var hideProgress = it.left <= 0 || !manager.config.progressBar;
      if (it.progress.hidden !== hideProgress) toastProgress(it);
      else it.progress.hidden = hideProgress;
      applyCardVars(it, manager.cardVars);
    });
  }

  /** Applies a configure() change to the cards that are already on the page. */
  function syncManagerCards(manager, timeoutChanged, orderChanged) {
    var entry = manager.rootEntry;
    if (!entry) return;
    var cfg = manager.config;
    toastItems.slice().forEach(function (it) {
      if (it.owner !== manager || it.gone || it.fading) return;
      if (orderChanged || it.rootEntry !== entry || it.position !== cfg.position) moveToast(it, entry, cfg.position);
      if (timeoutChanged) {
        var wait = toastWait(cfg, it.text, it.timeout, it.kind);
        clearTimeout(it.timer);
        it.started = 0;
        it.left = wait;
        it.paused = wait > 0;
        it.el.className = toastClassName(it, toastCardClass(manager));
        toastProgress(it);
        it.arm();
      }
    });
    trimToasts(manager, null);
    layoutToasts();
  }

  function destroyManager(manager) {
    if (manager._destroyed) return;
    manager._destroyed = true;
    toastOwners = Math.max(0, toastOwners - 1);
    toastItems.slice().forEach(function (it) { if (it.owner === manager) dropToast(it, null, 'destroy'); });
    var entry = manager.rootEntry;
    manager.rootEntry = null;
    if (entry) {
      entry.owners = Math.max(0, entry.owners - 1);
      if (entry.owners === 0) releaseRoot(entry);
    }
    if (toastOwners) return;
    toastModals = [];
    if (toastWatching) {
      document.removeEventListener('visibilitychange', pauseToastTimers);
      document.removeEventListener('toggle', syncAllToastModals, true);
      window.removeEventListener('resize', layoutToasts);
      toastWatching = false;
    }
  }

  /** Updates the manager options; changes to position, cap, timeout, container, theme, direction,
   * close label, focus target, card variables, order and callbacks reach the live cards too. */
  function configureManager(manager, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var oldTheme = manager.theme, oldDirection = manager.direction;
    var oldLabels = manager.labels;
    var oldConfig = manager.config, oldVars = manager.cardVars;
    manager.config = toastConfig(opts);
    var labels = toastLabels(opts.labels, oldLabels);
    if (opts.closeLabel !== undefined) {
      labels.close = opts.closeLabel == null || opts.closeLabel === '' ? TOAST_LABELS.close : String(opts.closeLabel);
    }
    manager.labels = labels;
    var labelsChanged = labels.close !== oldLabels.close || labels.count !== oldLabels.count ||
      labels.region !== oldLabels.region || labels.alert !== oldLabels.alert;
    if (opts.theme !== undefined) manager.theme = opts.theme || '';
    if (opts.direction !== undefined) manager.direction = opts.direction || '';
    if (opts.focusTarget !== undefined) manager.focusTarget = opts.focusTarget || null;
    if (opts.container !== undefined) manager.container = opts.container;
    if (opts.onShow !== undefined) manager.onShow = typeof opts.onShow === 'function' ? opts.onShow : null;
    if (opts.onClose !== undefined) manager.onClose = typeof opts.onClose === 'function' ? opts.onClose : null;
    if (opts.onError !== undefined) manager.onError = typeof opts.onError === 'function' ? opts.onError : null;
    if (opts.cardVars !== undefined) manager.cardVars = toastCardVars(opts.cardVars);
    var timeoutChanged = !sameTimeout(oldConfig, manager.config);
    var orderChanged = oldConfig.newestAtEdge !== manager.config.newestAtEdge;
    var varsChanged = !sameCardVars(oldVars, manager.cardVars);
    if (typeof document !== 'undefined' && document.body) {
      var root = toastResolveRoot(manager.container);
      if (!manager.rootEntry || manager.rootEntry.root !== root) setManagerRoot(manager, root);
    }
    if (manager.theme !== oldTheme || manager.direction !== oldDirection || labelsChanged ||
      oldConfig.compact !== manager.config.compact || oldConfig.closeButton !== manager.config.closeButton ||
      oldConfig.progressBar !== manager.config.progressBar || varsChanged) {
      repaintManager(manager);
    }
    if (manager.rootEntry && labelsChanged) applyLiveLabels(manager.rootEntry, labels);
    if (manager.rootEntry) syncManagerCards(manager, timeoutChanged, orderChanged);
    return manager;
  }

  /**
   * Makes one toast manager. `options` is `{ position, max, timeOut, newestAtEdge, theme, direction,
   * closeLabel, container, focusTarget, cardVars, onShow, onClose }`; only `position`, `max` and
   * `timeOut` are needed for plain use. Its cards leave when it is destroyed, and the last manager
   * takes the live regions away.
   */
  function create(options) {
    var manager = {
      config: toastConfig({}),
      theme: '',
      direction: '',
      labels: toastLabels(null, null),
      container: undefined,
      focusTarget: null,
      cardVars: {},
      onShow: null,
      onClose: null,
      onError: null,
      held: false,
      rootEntry: null,
      _destroyed: false
    };
    manager.configure = function (next) { return configureManager(manager, next); };
    /** Shows a card and returns it, or null when there is no document to draw on. */
    manager.show = function (message, type, timeout, tag, action) {
      return showToast(manager, message, type, timeout, tag, action);
    };
    /** Changes one card in place and returns it, or null when it is gone. */
    manager.update = function (target, message, type, timeout, action) {
      return updateManagerCard(manager, target, message, type, timeout, action);
    };
    /** Takes away the card with this tag or element and returns true when one went. */
    manager.close = function (target) { return closeManager(manager, target); };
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
