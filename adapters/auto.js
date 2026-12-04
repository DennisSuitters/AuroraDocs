/* AuroraDocs auto-mount: every [data-aurora-docs] element becomes an editor on load.
 *
 *   <script src="/dist/auroradocs.js"></script>
 *   <script src="/adapters/auto.js"></script>
 *
 *   <div data-aurora-docs data-aurora-options='{"theme":"dark","langPath":"../lang/"}'>
 *     <p>Editable on load.</p>
 *   </div>
 *
 * A host's options come from data-aurora-options as JSON; an element without the attribute gets
 * the defaults, and a value that is not a JSON object is reported once and ignored. The draft key
 * is the host's data-draft-id, its id, or its position in the page, so an id-less host can still
 * keep its unsaved copy under a name the page chose.
 *
 * window.AuroraAuto.init(root) mounts the hosts inside root (the document by default) and resolves
 * with the editors, reusing any that are already mounted. It runs once on DOMContentLoaded, or
 * immediately when the page is already parsed, and AuroraAuto.ready is that automatic mount.
 */
(function (global) {
  'use strict';

  var AuroraDocs = global.AuroraDocs;
  if (!AuroraDocs) throw new Error('aurora auto: load dist/auroradocs.js first');

  var ATTR = 'data-aurora-docs';
  var OPTIONS_ATTR = 'data-aurora-options';
  var warned = typeof WeakSet === 'function' ? new WeakSet() : null;
  var settle;
  var Auto = {
    attribute: ATTR,
    optionsAttribute: OPTIONS_ATTR,
    /** Resolves with the editors the automatic mount created (empty when the page has none). */
    ready: new Promise(function (resolve) { settle = resolve; })
  };

  function optionsFor(el) {
    var raw = el.getAttribute(OPTIONS_ATTR);
    if (!raw) return undefined;
    try {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
      throw new Error('not an object');
    } catch (err) {
      // One bad attribute costs that element its options, not the page its editors.
      if (warned && warned.has(el)) return undefined;
      if (warned) warned.add(el);
      console.warn('AuroraDocs auto: ' + OPTIONS_ATTR + ' on <' + el.nodeName.toLowerCase()
        + (el.id ? '#' + el.id : '') + '> is not a JSON object, so the defaults are used.');
      return undefined;
    }
  }

  /** Mounts the marked elements inside root, reusing the editors that already exist there. */
  function init(root) {
    var scope = root || global.document;
    if (!scope || !scope.querySelectorAll) return Promise.resolve([]);
    var hosts = Array.prototype.slice.call(scope.querySelectorAll('[' + ATTR + ']'));
    if (scope.nodeType === 1 && scope.hasAttribute(ATTR)) hosts.unshift(scope);
    if (!hosts.length) return Promise.resolve([]);
    // No options attribute on the page means no per-host options to pass, so a second init() does
    // not warn that options were ignored for editors that already exist.
    var configured = hosts.some(function (el) { return el.hasAttribute(OPTIONS_ATTR); });
    return AuroraDocs.createAll(hosts, configured ? function (el) { return optionsFor(el); } : undefined);
  }

  Auto.init = init;
  global.AuroraAuto = Auto;

  function start() {
    init(global.document).then(settle, function (err) {
      console.error('AuroraDocs auto: ' + (err && err.message));
      settle([]);
    });
  }

  if (global.document && global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})(typeof window !== 'undefined' ? window : this);
