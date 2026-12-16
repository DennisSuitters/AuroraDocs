/* AuroraToastr — a Toastr-compatible facade over AuroraToasts, with a bridge to AuroraToast.
 *
 * Load aurora-toasts.js first, then this script. It sets `toastr` on the page (and
 * `module.exports` in CommonJS) with the common Toastr calls:
 *
 *   toastr.options.positionClass = 'toast-bottom-right';
 *   toastr.options.timeOut = 3000;
 *   toastr.success('Saved', 'Draft');
 *   toastr.error('Save failed');
 *   toastr.clear();
 *
 * A `title` is put before the message as `title: message`, because a card has one text line.
 * The third argument may set `timeOut` for that call, as milliseconds or a per-kind object, and
 * `tag` so `close(tag)` can remove that card. The `max` option is accepted as another name for
 * `maxOpened`.
 *
 * Supported options: `positionClass`, `maxOpened`, `max`, `timeOut`, `newestAtEdge`, `compact`,
 * `theme`, `direction`, `closeLabel`, `labels`, `progressBar`, `closeButton`, `preventDuplicates`,
 * `target`, `engine`, `onShown`, `onHidden` and `onclick`. Other Toastr options have no effect.
 * `clear()` ignores the arguments Toastr passes.
 *
 * When both engines are on the page, `engine: 'toasts'` (default) uses AuroraToasts and
 * `engine: 'compat'` uses AuroraToast. Without aurora-toasts.js on the page, the facade uses
 * AuroraToast through a small adapter when auroratoast.js is loaded.
 */
(function (root, factory) {
  var isCjs = typeof module === 'object' && module && module.exports;
  var api = factory(
    isCjs ? require('./aurora-toasts.js') : (root && root.AuroraToasts),
    isCjs ? null : (root && root.AuroraToast)
  );
  if (isCjs) module.exports = api;
  if (root) root.toastr = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function (AuroraToasts, AuroraToast) {
  'use strict';

  var POSITIONS = {
    'toast-top-right': 'top-right',
    'toast-bottom-right': 'bottom-right',
    'toast-top-left': 'top-left',
    'toast-bottom-left': 'bottom-left',
    'top-right': 'top-right',
    'bottom-right': 'bottom-right',
    'top-left': 'top-left',
    'bottom-left': 'bottom-left'
  };
  var COMPAT_POSITIONS = {
    'top-right': 'top-end',
    'bottom-right': 'bottom-end',
    'top-left': 'top-start',
    'bottom-left': 'bottom-start'
  };
  var manager = null;
  var compat = null;

  function useCompat() {
    var base = toastr.options || {};
    if (base.engine === 'compat') {
      if (!AuroraToast) throw new Error('AuroraToastr engine "compat" needs auroratoast.js on the page');
      return true;
    }
    return !AuroraToasts && !!AuroraToast;
  }

  function ensure() {
    if (!AuroraToasts) throw new Error('AuroraToastr needs aurora-toasts.js or auroratoast.js on the page');
    if (!manager) manager = AuroraToasts.create({});
    return manager;
  }

  function toastsOptions(base) {
    var maxValue = base.maxOpened !== undefined ? base.maxOpened : base.max;
    var label = base.closeLabel;
    var container = base.target == null ? null : base.target;
    return {
      position: POSITIONS[base.positionClass] || 'top-right',
      max: maxValue === undefined ? 4 : Number(maxValue),
      timeOut: base.timeOut,
      newestAtEdge: base.newestAtEdge === true,
      compact: base.compact === true,
      theme: base.theme == null ? '' : String(base.theme),
      direction: base.direction == null ? '' : String(base.direction),
      progressBar: base.progressBar !== false,
      closeButton: base.closeButton !== false,
      dedupe: base.preventDuplicates === true,
      container: container,
      labels: base.labels,
      // Always set it, with null meaning the manager's default, so deleting the option resets it.
      closeLabel: label == null ? null : String(label),
      onShow: function (card) {
        bindClick(card);
        if (typeof toastr.options.onShown === 'function') toastr.options.onShown(card);
      },
      onClose: function (card, reason) {
        if (typeof toastr.options.onHidden === 'function') toastr.options.onHidden(card, reason);
      },
      onError: typeof base.onError === 'function' ? function (scope, error) {
        if (typeof toastr.options.onError === 'function') toastr.options.onError(scope, error);
      } : null
    };
  }

  function bindClick(card) {
    if (!card || card.__auroraToastrClick) return;
    card.__auroraToastrClick = true;
    card.addEventListener('click', function (event) {
      if (typeof toastr.options.onclick === 'function') toastr.options.onclick(event);
    });
  }

  function callTimeOut(override, kind) {
    if (override.timeOut == null) return null;
    if (typeof override.timeOut !== 'object') return override.timeOut;
    return typeof override.timeOut[kind] === 'number' ? override.timeOut[kind] : null;
  }

  function compatKind(kind) {
    return kind === 'ok' ? 'success' : kind;
  }

  function compatTimeOut(kind) {
    var base = toastr.options || {};
    var t = base.timeOut;
    if (t && typeof t === 'object') {
      if (typeof t[kind] === 'number') return t[kind];
      if (kind === 'ok' && typeof t.ok === 'number') return t.ok;
      return undefined;
    }
    return typeof t === 'number' && isFinite(t) ? t : undefined;
  }

  function ensureCompat() {
    if (!AuroraToast) throw new Error('AuroraToastr engine "compat" needs auroratoast.js on the page');
    if (compat) return compat;
    var base = toastr.options || {};
    var pos = POSITIONS[base.positionClass] || 'top-right';
    var label = base.closeLabel;
    var maxValue = base.maxOpened !== undefined ? base.maxOpened : base.max;
    compat = new AuroraToast({
      host: base.target == null ? undefined : base.target,
      position: COMPAT_POSITIONS[pos] || 'bottom-end',
      cap: maxValue === undefined ? 4 : Number(maxValue),
      labels: { close: label == null || label === '' ? 'Close' : String(label) },
      onToast: function (detail) {
        bindClick(detail.element);
        if (typeof toastr.options.onShown === 'function') toastr.options.onShown(detail.element);
      },
      onClose: function (detail) {
        if (typeof toastr.options.onHidden === 'function') toastr.options.onHidden(detail.element, detail.reason);
      },
      onError: typeof base.onError === 'function' ? function (scope, error) {
        if (typeof toastr.options.onError === 'function') toastr.options.onError(scope, error);
      } : null
    });
    return compat;
  }

  function fireCompat(kind, text, tag, override) {
    var t = ensureCompat();
    var timeout = callTimeOut(override, kind);
    if (timeout == null) timeout = compatTimeOut(kind);
    var opts = { key: tag == null ? undefined : tag };
    if (typeof timeout === 'number') {
      if (timeout > 0) opts.duration = timeout;
      else opts.sticky = true;
    }
    return t.show(text, compatKind(kind), null, opts);
  }

  function fire(kind, message, title, override) {
    var o = override && typeof override === 'object' ? override : {};
    var text = title == null || title === '' ? String(message == null ? '' : message)
      : String(title) + ': ' + String(message == null ? '' : message);
    var tag = o.tag == null || o.tag === '' ? undefined : String(o.tag);
    if (useCompat()) {
      if (manager) { manager.destroy(); manager = null; }
      return fireCompat(kind, text, tag, o);
    }
    if (compat) { compat.destroy(); compat = null; }
    var m = ensure();
    m.configure(toastsOptions(toastr.options || {}));
    var card = m.show(text, kind, callTimeOut(o, kind), tag);
    return card;
  }

  var toastr = {
    options: {
      positionClass: 'toast-top-right',
      maxOpened: 4
    },
    success: function (message, title, override) { return fire('ok', message, title, override); },
    info: function (message, title, override) { return fire('info', message, title, override); },
    warning: function (message, title, override) { return fire('warning', message, title, override); },
    error: function (message, title, override) { return fire('error', message, title, override); },
    /** Remove every card. Any arguments are ignored, as Toastr callers pass them. */
    clear: function () {
      var gone = 0;
      if (compat) gone += compat.dismissAll();
      if (manager) gone += manager.clear();
      return gone;
    },
    close: function (target) {
      if (compat) {
        if (target && target.nodeType === 1) { compat.close(target, 'close'); return true; }
        return compat.closeKey(target) > 0;
      }
      return manager ? manager.close(target) : false;
    },
    destroy: function () {
      if (manager) { manager.destroy(); manager = null; }
      if (compat) { compat.destroy(); compat = null; }
    }
  };
  return toastr;
});
