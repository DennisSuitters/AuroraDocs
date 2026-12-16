/* AuroraToastr — a Toastr-compatible facade over AuroraToasts.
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
 * The third argument may set `timeOut` for that call, as milliseconds or a per-kind object.
 * The `max` option is accepted as another name for `maxOpened`.
 */
(function (root, factory) {
  var api = factory(typeof module === 'object' && module && module.exports
    ? require('./aurora-toasts.js') : (root && root.AuroraToasts));
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.toastr = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function (AuroraToasts) {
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
  var manager = null;

  function ensure() {
    if (!AuroraToasts) throw new Error('AuroraToastr needs aurora-toasts.js on the page');
    if (!manager) manager = AuroraToasts.create({});
    return manager;
  }

  function baseConfig() {
    var base = toastr.options || {};
    var maxValue = base.maxOpened !== undefined ? base.maxOpened : base.max;
    var label = base.closeLabel;
    return {
      position: POSITIONS[base.positionClass] || 'top-right',
      max: maxValue === undefined ? 4 : Number(maxValue),
      timeOut: base.timeOut,
      newestAtEdge: base.newestAtEdge === true,
      history: base.history,
      labels: base.labels,
      // Always set it, with null meaning the manager's default, so deleting the option resets it.
      closeLabel: label == null ? null : String(label)
    };
  }

  function callTimeOut(override, kind) {
    if (override.timeOut == null) return null;
    if (typeof override.timeOut !== 'object') return override.timeOut;
    return typeof override.timeOut[kind] === 'number' ? override.timeOut[kind] : null;
  }

  function fire(kind, message, title, override) {
    var o = override && typeof override === 'object' ? override : {};
    var text = title == null || title === '' ? String(message == null ? '' : message)
      : String(title) + ': ' + String(message == null ? '' : message);
    var m = ensure();
    m.configure(baseConfig());
    return m.show(text, kind, callTimeOut(o, kind));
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
    clear: function () { return manager ? manager.clear() : 0; },
    close: function (target) { return manager ? manager.close(target) : false; },
    destroy: function () {
      if (manager) { manager.destroy(); manager = null; }
    }
  };
  return toastr;
});
