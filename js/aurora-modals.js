/* AuroraDocs — modal system.
 * Two engines build the same dialog markup:
 *   aurorabox  — the dialog runs in AuroraBox's inline panel (needs window.AuroraBox);
 *   native     — a built <dialog> with showModal(); also the automatic fallback
 *                when AuroraBox is not loaded, or options.dialog.engine is 'native'.
 * Dialogs are created on demand and removed on close. */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var make = AuroraDocs.make;
  var global = window;
  var seq = 0;   // unique ids across editors on one page, for titles and AuroraBox templates

  /** The control that opened the dialog, if it is still a useful focus target. */
  function activeOpener(self) {
    var a = self && self._commandTrigger && self._commandTrigger.isConnected
      ? self._commandTrigger : document.activeElement;
    if (!a || a.nodeType !== 1 || a === document.body || a === document.documentElement) return null;
    if (a.closest && a.closest('dialog[open], .aurorabox')) return null;
    return a;
  }
  function restoreFocus(self, opener) {
    try {
      if (opener && opener.isConnected && typeof opener.focus === 'function'
          && opener.getClientRects().length) {
        opener.focus({ preventScroll: true });
        if (document.activeElement === opener) return;
      }
    } catch (e) { /* fall back to the editor */ }
    if (self.editable && !self._destroyed) self.editable.focus({ preventScroll: true });
  }

  /** Which engine a dialog uses: 'aurorabox' when AuroraBox is loaded and not forced off. */
  function useAuroraBox(self, dcfg) {
    var engine = (dcfg && dcfg.engine) || (self.options.dialog && self.options.dialog.engine) || 'auto';
    if (engine === 'native') return false;
    if (engine !== 'auto' && engine !== 'aurorabox') return false;
    return !!(global.AuroraBox && typeof global.AuroraBox.open === 'function');
  }

  /** Builds the shared dialog markup: shell, head (title + X), body and foot. */
  /**
   * Marks the controls a dialog has now and watches for more. A plugin builder can return before
   * its form exists (the Templates picker builds fields when a tile is chosen), so a one-time walk
   * after `builder.call()` is not enough.
   */
  function markDialogFields(body) {
    markFieldControls(body);
    if (typeof MutationObserver !== 'function' || !body) return null;
    var observer = new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var added = records[i].addedNodes;
        for (var j = 0; j < added.length; j++) markFieldControls(added[j]);
      }
    });
    observer.observe(body, { childList: true, subtree: true });
    return observer;
  }

  function buildShell(self, type, opts, dcfg, tag, extraAttrs) {
    // formStyles: 'editor' opts this dialog out of the host page's form styling; the class is what
    // the stylesheet's re-asserted field skin is scoped to.
    var cls = 'aurora-dialog aurora-theme-' + (self.themeName ? self.themeName() : (self.options.theme === 'dark' ? 'dark' : 'light'));
    if (dcfg.formStyles === 'editor') cls += ' aurora-form-styles-editor';
    // Engines before CSS cascade layers cannot apply the low-priority field skin; the stylesheet
    // repeats it under this class for them.
    if (!(global.CSS && global.CSS.supports && global.CSS.supports('background', 'revert-layer'))) cls += ' aurora-no-layers';
    var attrs = Object.assign({
      class: cls,
      'data-modal': type
    }, extraAttrs || {});
    var dlg = make(tag, attrs);
    // Dialogs live under <body>, so they carry the editor's direction beside its theme.
    if (self._panelDirection) self._panelDirection(dlg);
    // Animation: per-dialog options win over the editor's dialog options.
    var openT = DIALOG_TRANSITIONS.indexOf(dcfg.openTransition) >= 0 ? dcfg.openTransition : 'fade-zoom';
    var closeT = DIALOG_TRANSITIONS.indexOf(dcfg.closeTransition) >= 0 ? dcfg.closeTransition : openT;
    dlg.setAttribute('data-open-transition', openT);
    dlg.setAttribute('data-close-transition', closeT);
    dlg.style.setProperty('--aurora-dlg-duration', Math.max(0, +dcfg.duration || 180) + 'ms');
    var titleId = self.ns + '-modal-' + (++seq) + '-title';
    var head = make('div', { class: 'aurora-dialog-head' });
    var title = make('h3', { id: titleId, text: self.t(opts.title || type + 'Title', opts.titleVars) });
    var close = make('button', { type: 'button', class: 'aurora-close', 'aria-label': self.t('close'), text: '×' });
    head.appendChild(title);
    head.appendChild(close);
    var body = make('div', { class: 'aurora-dialog-body', tabindex: '0', role: 'region', 'aria-labelledby': titleId });
    var foot = make('div', { class: 'aurora-dialog-foot' });
    var box = make('div', { class: 'aurora-dialog-box' });
    box.appendChild(head); box.appendChild(body); box.appendChild(foot);
    dlg.appendChild(box);
    dlg.setAttribute('aria-labelledby', titleId);
    dlg.addEventListener('keydown', function (e) { trapDialogTab(dlg, e); });
    return { dlg: dlg, head: head, body: body, foot: foot, close: close, box: box };
  }

  /**
   * Opens a dialog. Built-in types: image | link | video | audio | table | help | about | filemanager.
   * Plugins can register more with editor.registerModal(type, builder).
   */
  P.openModal = function (type, opts) {
    opts = opts || {};
    var builder = this._modalBuilders && this._modalBuilders[type];
    if (!builder) { this.notify('Unknown modal: ' + type, 'error'); return null; }
    var dcfg = Object.assign({}, this.options.dialog || {}, opts.dialog || {});
    if (useAuroraBox(this, dcfg)) return this._openModalInAuroraBox(type, opts, builder, dcfg);
    return this._openNativeModal(type, opts, builder, dcfg);
  };

  /** Native engine: a <dialog> under document.body, opened with showModal(). */
  P._openNativeModal = function (type, opts, builder, dcfg) {
    var self = this;
    var opener = activeOpener(self);
    var saved = this._currentRange();
    // Dialogs live under document.body, outside the editor root, so they carry the
    // editor's theme class themselves; otherwise the theme variables are undefined.
    var dlg = buildShell(this, type, opts, dcfg, 'dialog', { 'aria-modal': 'true' });
    var body = dlg.body, foot = dlg.foot;

    var api = {
      dialog: dlg.dlg, body: body, foot: foot, editor: this, opts: opts,
      focusTarget: null, focusSelect: false,
      close: function () { self._closeModal(dlg.dlg); },
      setResult: function (v) { dlg.dlg._result = v; }
    };
    dlg.close.addEventListener('click', api.close);
    // Close on backdrop click: a click whose target is the dialog itself (outside the box).
    dlg.dlg.addEventListener('mousedown', function (e) { dlg.dlg._downOnBackdrop = e.target === dlg.dlg; });
    dlg.dlg.addEventListener('click', function (e) {
      if (e.target === dlg.dlg && dlg.dlg._downOnBackdrop) self._closeModal(dlg.dlg);
    });
    // Esc: stop the browser closing it at once, so it closes through the same animated path as the X.
    dlg.dlg.addEventListener('cancel', function (e) { e.preventDefault(); self._closeModal(dlg.dlg); });
    dlg.dlg.addEventListener('close', function () { self._removeModal(dlg.dlg); });

    builder.call(this, api, opts);
    var fieldObserver = markDialogFields(body);
    document.body.appendChild(dlg.dlg);
    this._modals.push({ kind: 'native', dlg: dlg.dlg, close: api.close, range: saved ? saved.cloneRange() : null, opts: opts, fieldObserver: fieldObserver, opener: opener });
    if (this._toastModalHold) this._toastModalHold();
    dlg.dlg.showModal();
    var focusTarget = api.focusTarget || firstControl(body);
    if (focusTarget) {
      focusTarget.focus();
      if (api.focusSelect && focusTarget.select) focusTarget.select();
    }
    return api;
  };

  /**
   * AuroraBox engine. The same dialog markup goes into a <template>; AuroraBox.open('#id')
   * clones it into its inline panel. cloneNode does not copy event listeners, so once the
   * aurorabox:content event says the clone is in, the clone is swapped for the original
   * element (moving a node keeps its listeners). Closing goes through AuroraBox.close();
   * the aurorabox:closed event then runs the same cleanup the native engine does.
   */
  P._openModalInAuroraBox = function (type, opts, builder, dcfg) {
    var self = this;
    var AB = global.AuroraBox;
    var opener = activeOpener(self);
    var saved = this._currentRange();
    var shellId = this.ns + '-abmodal-' + (++seq);
    // AuroraBox hosts this in a native <dialog>, which already gives the modal dialog role and
    // name. A second role="dialog" inside it would nest dialogs and announce the name twice.
    var shell = buildShell(this, type, opts, dcfg, 'div', { id: shellId });
    var dlg = shell.dlg, body = shell.body, foot = shell.foot;
    var entry = { kind: 'box', dlg: dlg, levelDlg: null, close: null, range: saved ? saved.cloneRange() : null, opts: opts, opened: false, done: false, opener: opener };
    var result;
    // AuroraBox writes its deep-link hash for inline panels (its current build does not
    // honour hash: '' for inline opens), so the page's own hash is remembered and restored.
    var preHash = location.hash;

    function cleanup() {
      if (entry.done) return;
      entry.done = true;
      if (entry.fieldObserver) { entry.fieldObserver.disconnect(); entry.fieldObserver = null; }
      if (entry.removeOpened) { entry.removeOpened(); entry.removeOpened = null; }
      document.removeEventListener('aurorabox:content', onContent);
      document.removeEventListener('aurorabox:closed', onOurLevelClosed);
      // Parity with the native engine, where the dialog fires a close event on teardown.
      try { dlg.dispatchEvent(new global.Event('close')); } catch (e) { /* very old engines */ }
      // Restore the page's own URL hash (replaceState does not fire hashchange).
      try {
        if (location.hash !== preHash && /#aurorabox=/.test(location.hash))
          history.replaceState(null, '', location.pathname + location.search + preHash);
      } catch (e) { /* ignore */ }
      if (entry.tpl && entry.tpl.parentNode) entry.tpl.parentNode.removeChild(entry.tpl);
      if (dlg.parentNode) dlg.parentNode.removeChild(dlg);
      var i = self._modals.indexOf(entry);
      if (i >= 0) self._modals.splice(i, 1);
      if (self._toastModalHold) self._toastModalHold();
      if (entry.range) self._savedRange = entry.range;
      if (opts && typeof opts.onClose === 'function') opts.onClose.call(self, result);
      restoreFocus(self, entry.opener);
    }
    // AuroraBox v1.2 stacks dialogs — one <dialog> element per stack level — and
    // dispatches aurorabox:closed on the dialog element that closed, AFTER emptying
    // that level's content (so our shell is no longer inside it). A dialog closing
    // in another level (for example AuroraFM's help modal, opened from a stacked
    // manager) must NOT tear this session down; only our own level may.
    function onOurLevelClosed(e) {
      var t = e && e.target;
      if (t && t.nodeType === 1) {          // the closing <dialog>
        if (t !== entry.levelDlg) return;   // another AuroraBox level closed
      } else if (AB.isOpen && AB.isOpen()) {
        return;                             // not attributed to a dialog, session still open
      }
      cleanup();
    }
    function onContent() {
      var clone = document.getElementById(shellId);
      if (!clone || clone === dlg || !clone.parentNode) return;
      // Swap AuroraBox's listener-less clone for the original element.
      clone.parentNode.replaceChild(dlg, clone);
      entry.opened = true;
      // Remember the AuroraBox stack level that hosts this dialog, so the
      // aurorabox:closed handler can tell our level's close from another's.
      entry.levelDlg = dlg.closest('dialog');
      // AuroraBox focuses the dialog's first button (the header Close button) after it opens.
      // Move focus to the requested or first visible body control once that has happened.
      var onOpened = function () {
        document.removeEventListener('aurorabox:opened', onOpened);
        entry.removeOpened = null;
        if (!entry.opened || entry.done) return;
        var active = document.activeElement;
        if (!api.focusTarget && active && body.contains(active)) return;
        var focusTarget = api.focusTarget || firstControl(body);
        if (focusTarget) {
          focusTarget.focus();
          if (api.focusSelect && focusTarget.select) focusTarget.select();
        }
      };
      entry.removeOpened = function () { document.removeEventListener('aurorabox:opened', onOpened); };
      document.addEventListener('aurorabox:opened', onOpened);
    }
    entry.close = function () {
      if (entry.done) return;
      if (entry.opened) { AB.close(); return; }   // cleanup runs on aurorabox:closed
      cleanup();
    };

    var api = {
      dialog: dlg, body: body, foot: foot, editor: self, opts: opts,
      focusTarget: null, focusSelect: false,
      close: entry.close,
      setResult: function (v) { result = v; }
    };
    shell.close.addEventListener('click', api.close);

    builder.call(self, api, opts);
    entry.fieldObserver = markDialogFields(body);
    var tpl = make('template', { id: shellId + '-tpl' });
    tpl.content.appendChild(dlg);
    document.body.appendChild(tpl);
    entry.tpl = tpl;
    this._modals.push(entry);
    if (this._toastModalHold) this._toastModalHold();
    document.addEventListener('aurorabox:content', onContent);
    document.addEventListener('aurorabox:closed', onOurLevelClosed);
    try {
      // hash: '' keeps AuroraBox from writing its own #aurorabox= deep link.
      AB.open('#' + tpl.id, { theme: this.themeName ? this.themeName() : (this.options.theme === 'dark' ? 'dark' : 'light'), hash: '' });
    } catch (e) {
      cleanup();
      throw e;
    }
    // Safety net: if AuroraBox never reports injected content, undo the open.
    setTimeout(function () { if (!entry.opened) cleanup(); }, 600);
    return api;
  };

  P.registerModal = function (type, builder) {
    this._modalBuilders = this._modalBuilders || Object.create(null);
    this._modalBuilders[type] = builder;
  };

  /** Dialog transitions, selectable with options.dialog.openTransition / closeTransition. */
  var DIALOG_TRANSITIONS = ['fade-zoom', 'fade', 'zoom', 'slide-up', 'slide-down', 'slide-left', 'slide-right', 'flip', 'drop', 'none'];
  P.dialogTransitions = function () { return DIALOG_TRANSITIONS.slice(); };

  /** Reduced motion: skip the animation and close straight away. */
  function prefersNoMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /**
   * Closes a dialog with its exit animation. The dialog is closed (and removed) once the
   * animation ends, or after a short fallback timer if the animation never fires.
   */
  P._closeModal = function (dlg) {
    if (!dlg || dlg._closing) return;
    if (!dlg.open) { this._removeModal(dlg); return; }
    dlg._closing = true;
    var self = this;
    var finish = function () {
      if (dlg._finished) return;
      dlg._finished = true;
      if (dlg.open) dlg.close();
      self._removeModal(dlg);
    };
    if (prefersNoMotion()) { finish(); return; }
    dlg.classList.add('aurora-closing');
    var box = dlg.querySelector('.aurora-dialog-box');
    if (box) box.addEventListener('animationend', function (e) { if (e.target === box) finish(); });
    var ms = parseFloat(dlg.style.getPropertyValue('--aurora-dlg-duration')) || 180;
    setTimeout(finish, ms + 80);
  };

  P._removeModal = function (dlg) {
    if (dlg) dlg._finished = true;
    var idx = -1;
    var opener = null;
    var removed = false;
    for (var i = 0; i < this._modals.length; i++) if (this._modals[i].dlg === dlg) idx = i;
    if (idx >= 0) {
      var entry = this._modals.splice(idx, 1)[0];
      removed = true;
      opener = entry.opener;
      if (this._toastModalHold) this._toastModalHold();
      if (entry.fieldObserver) { entry.fieldObserver.disconnect(); entry.fieldObserver = null; }
      if (entry.range) this._savedRange = entry.range;
      if (entry.opts && typeof entry.opts.onClose === 'function') entry.opts.onClose.call(this, dlg._result);
    }
    if (dlg && dlg.parentNode) dlg.parentNode.removeChild(dlg);
    // dlg.close() can fire the native close event after _removeModal has already torn this
    // dialog down; only the call that owned the entry may move focus.
    if (removed) restoreFocus(this, opener);
  };

  P.closeModals = function () {
    this._modals.slice().forEach(function (m) { m.close(); });
  };

  /**
   * Changes the formStyles option and restyles the dialogs already open, so a CMS that learns its
   * form CSS late (or toggles it) does not have to close and reopen. Returns the editor.
   */
  P.setDialogFormStyles = function (mode) {
    this.options.dialog = Object.assign({}, this.options.dialog, { formStyles: mode });
    var on = mode === 'editor';
    for (var i = 0; i < this._modals.length; i++) {
      var dlg = this._modals[i].dlg;
      if (dlg && dlg.classList) dlg.classList.toggle('aurora-form-styles-editor', on);
    }
    return this;
  };

  /* ---------- small form helpers ---------- */

  // Every input, select and textarea inside a field carries `aurora-field-input`: a stable hook a
  // host can style without a bare element selector, and the marker the field tests look for.
  function markFieldControls(control) {
    if (!control || control.nodeType !== 1) return;
    var all = /^(INPUT|SELECT|TEXTAREA)$/.test(control.nodeName)
      ? [control]
      : (control.querySelectorAll ? control.querySelectorAll('input, select, textarea') : []);
    for (var i = 0; i < all.length; i++) if (all[i].classList) all[i].classList.add('aurora-field-input');
  }
  // A field's label points at its control: the control takes an id when it has none, so the
  // association is real and not only visual.
  var fieldSeq = 0;
  function field(label, control) {
    markFieldControls(control);
    var formControl = control && /^(INPUT|SELECT|TEXTAREA)$/.test(control.nodeName);
    if (formControl && !control.id) control.id = 'aurora-fld-' + (++fieldSeq);
    var labelAttrs = formControl ? { for: control.id, text: label } : { text: label };
    return make('div', { class: 'aurora-field' }, [make('label', labelAttrs), control]);
  }
  function input(type, value, attrs) {
    return make('input', Object.assign({ type: type, value: value == null ? '' : value }, attrs || {}));
  }
  function checkbox(label, checked) {
    var c = make('input', { type: 'checkbox' });
    c.checked = !!checked;
    return { el: make('label', { class: 'aurora-field-check' }, [c, label]), input: c };
  }
  function footButtons(api, primaryText, onPrimary) {
    var cancel = make('button', { type: 'button', class: 'aurora-secondary', text: api.editor.t('cancel') });
    cancel.addEventListener('click', api.close);
    var ok = make('button', { type: 'button', class: 'aurora-primary', text: primaryText });
    ok.addEventListener('click', onPrimary);
    api.foot.appendChild(cancel);
    api.foot.appendChild(ok);
    return ok;
  }
  function escape(value) {
    return AuroraDocs.escapeText(value == null ? '' : value).replace(/'/g, '&#39;');
  }
  function option(value, text) {
    return make('option', { value: value, text: text });
  }
  function select(options, attrs, value) {
    var el = make('select', attrs || {}, (options || []).map(function (pair) { return option(pair[0], pair[1]); }));
    if (value !== undefined && value !== null) el.value = value;
    return el;
  }
  function button(kind, text) {
    return make('button', { type: 'button', class: kind === 'primary' ? 'aurora-primary' : 'aurora-secondary', text: text });
  }
  function clean(value, limit) {
    var out = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
    return limit ? out.slice(0, limit) : out;
  }
  function hint(text) {
    return make('p', { class: 'aurora-field-hint', text: text == null ? '' : text });
  }
  function focus(control, select) {
    setTimeout(function () {
      if (!control) return;
      control.focus();
      if (select && control.select) control.select();
    }, 0);
  }
  /** Focusable controls inside a dialog shell, in tab order, skipping hidden or disabled ones. */
  function dialogStops(container) {
    if (!container) return [];
    var list = container.querySelectorAll('button, input, select, textarea, a[href], [tabindex]');
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el.disabled || el.hidden || el.tabIndex < 0) continue;
      if (el.type === 'hidden') continue;
      if (el.closest && el.closest('[hidden], [aria-hidden="true"]')) continue;
      if (!el.getClientRects().length) continue;
      out.push(el);
    }
    return out;
  }
  /** Keeps Tab and Shift+Tab inside the dialog shell instead of dropping focus on the page body. */
  function trapDialogTab(container, e) {
    if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    if (!container.contains(e.target)) return;
    var stops = dialogStops(container);
    if (!stops.length) return;
    var first = stops[0], last = stops[stops.length - 1];
    if (e.shiftKey) {
      if (e.target === first) {
        e.preventDefault(); e.stopPropagation(); last.focus();
      }
    } else if (e.target === last) {
      e.preventDefault(); e.stopPropagation(); first.focus();
    }
  }
  /** The first body control a keyboard user can see and reach, skipping hidden or disabled ones. */
  function firstControl(body) {
    if (!body) return null;
    var list = body.querySelectorAll('input,select,textarea,button');
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el.disabled || el.hidden || el.tabIndex < 0) continue;
      if (el.type === 'hidden') continue;
      if (el.closest && el.closest('[hidden]')) continue;
      if (!el.getClientRects().length) continue;
      return el;
    }
    return null;
  }
  function text(value) { return value == null ? '' : String(value); }
  function trim(value) { return text(value).trim(); }
  function lines(value) { return text(value).replace(/\r\n?/g, '\n').split('\n'); }
  function at(editable, selector, node) {
    var el = node && node.nodeType === 3 ? node.parentNode : node;
    if (!el || !el.closest) return null;
    var found = el.closest(selector);
    return found && editable && editable.contains(found) ? found : null;
  }
  function atCaret(editor, selector) {
    var range = editor && editor._currentRange ? editor._currentRange() : null;
    if (!range) return null;
    var found = at(editor.editable, selector, range.startContainer) || at(editor.editable, selector, range.endContainer);
    if (found) return found;
    if (range.collapsed) return null;
    var common = range.commonAncestorContainer;
    if (common && common.nodeType === 3) common = common.parentNode;
    var inside = common && common.nodeType === 1 && common.querySelector ? common.querySelector(selector) : null;
    return inside && editor.editable.contains(inside) ? inside : null;
  }
  function dblclick(editor, selector, onPick) {
    function handler(event) {
      var target = at(editor.editable, selector, event.target);
      if (!target) return;
      event.preventDefault();
      onPick(target);
    }
    function remove() { editor.editable.removeEventListener('dblclick', handler); }
    editor.editable.addEventListener('dblclick', handler);
    editor.on('destroy', remove);
  }
  function fail(editor, message) {
    editor.notify(message, 'error');
    return false;
  }
  /** Reads a chosen file as text with FileReader; rejects when the file cannot be read. */
  function readTextFile(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(new Error('The file could not be read')); };
      reader.readAsText(file);
    });
  }

  /**
   * The plugin kit. A plugin dialog needs the same few pieces as a built-in one, and copying them
   * into every plugin made the same markup and the same escaping run through many files. They live
   * here once, beside the dialogs that use them:
   *
   *   AuroraDocs.dialog.escape(v)                  v escaped for text or a quoted attribute
   *   AuroraDocs.dialog.field(label, control)      a labelled field, the control marked and named
   *   AuroraDocs.dialog.input(type, value, attrs)  an input with a value and extra attributes
   *   AuroraDocs.dialog.checkbox(label, checked)   { el, input } for a labelled checkbox
   *   AuroraDocs.dialog.option(value, text)        one <option>
   *   AuroraDocs.dialog.select(options, attrs, v)  a select from [value, text] pairs, set to v
   *   AuroraDocs.dialog.button(kind, text)         a primary or secondary button
   *   AuroraDocs.dialog.foot(api, text, run)       the cancel button and the primary button
   *   AuroraDocs.dialog.clean(value, limit?)       collapsed, trimmed text, optionally cut short
   *   AuroraDocs.dialog.text(value)                value as a string, empty for null or undefined
   *   AuroraDocs.dialog.trim(value)                trimmed text
   *   AuroraDocs.dialog.lines(value)               normalized lines; CRLF and CR become LF
   *   AuroraDocs.dialog.at(editable, sel, node)    closest matching element inside editable
   *   AuroraDocs.dialog.atCaret(editor, sel)       matching element at the caret or in the selection
   *   AuroraDocs.dialog.dblclick(editor, sel, fn)  opens fn(target) on a double-click of sel
   *   AuroraDocs.dialog.fail(editor, message)      shows an error notice and returns false
   *   AuroraDocs.dialog.readTextFile(file)         reads a chosen file as text; Promise<string>
   *   AuroraDocs.dialog.hint(text)                 a field hint paragraph
   *   AuroraDocs.dialog.focus(control, select?)    focuses a control after the dialog opens
   */
  AuroraDocs.dialog = {
    escape: escape,
    field: field,
    input: input,
    checkbox: checkbox,
    option: option,
    select: select,
    button: button,
    foot: footButtons,
    clean: clean,
    text: text,
    trim: trim,
    lines: lines,
    at: at,
    atCaret: atCaret,
    dblclick: dblclick,
    fail: fail,
    readTextFile: readTextFile,
    hint: hint,
    focus: focus
  };

  /* ---------- image modal (figure + figcaption) ---------- */

  P._modalBuildersInit = function () {
    var self = this;
    if (this._modalBuilders) return;
    this._modalBuilders = Object.create(null);

    this.registerModal('image', function (api, opts) {
      var ed = this, t = function (k) { return ed.t(k); };
      var target = opts.target && opts.target.nodeName === 'IMG' ? opts.target : null;
      var fig = target && target.closest ? target.closest('figure') : null;
      // The caption that belongs to this picture, not simply the first caption in the figure.
      var cap = fig ? ed._figureCaptionOf(fig, target) : null;
      function pxSize(v) { var m = /^([\d.]+)px$/i.exec(String(v || '').trim()); return m ? m[1] : ''; }
      var src = input('text', target ? target.getAttribute('src') : '', { placeholder: 'https://… or data:image/…', 'aria-label': t('src') });
      var alt = input('text', target ? target.getAttribute('alt') : '', { 'aria-label': t('alt') });
      var title = input('text', target ? target.getAttribute('title') : '', { 'aria-label': t('title') });
      // The resizer keeps sizes in inline styles, so seed from those when the attributes are absent.
      var w = input('number', target ? (target.getAttribute('width') || pxSize(target.style.width)) : '', { min: '0', 'aria-label': t('width') });
      var h = input('number', target ? (target.getAttribute('height') || pxSize(target.style.height)) : '', { min: '0', 'aria-label': t('height') });
      var align = make('select', { 'aria-label': t('align') }, [
        make('option', { value: '', text: t('none') }),
        make('option', { value: 'left', text: t('left') }),
        make('option', { value: 'center', text: t('center') }),
        make('option', { value: 'right', text: t('right') })
      ]);
      align.value = target ? (target.style.float || target.getAttribute('data-align') || '') : '';
      var caption = input('text', cap ? cap.textContent : '', { 'aria-label': t('caption') });
      // A new picture is only wrapped when it has a caption; an existing figure always stays.
      var figureChk = checkbox(t('figure'), !!fig);
      var keepFig = figureChk.input;
      var decorative = checkbox(t('decorative'), !!target && target.getAttribute('data-decorative') === 'true');
      var dec = decorative.input;
      function syncCaption() {
        caption.disabled = !keepFig.checked;
        if (!keepFig.checked) caption.value = '';
      }
      keepFig.addEventListener('change', syncCaption);
      syncCaption();
      dec.addEventListener('change', function () {
        alt.disabled = dec.checked;
        if (dec.checked) alt.value = '';
      });
      alt.disabled = dec.checked;
      var upBtn = ed.fileUploadButton('image', function (url) { src.value = url; });
      var filesBtn = make('button', { type: 'button', text: t('files') });
      filesBtn.addEventListener('click', function () { ed.openFileManager({ mode: 'image', onPick: function (url) { src.value = url; } }); });

      api.body.appendChild(field(t('src'), make('div', { class: 'aurora-field-row' }, [src, upBtn, filesBtn])));
      api.body.appendChild(field(t('alt'), alt));
      api.body.appendChild(field(t('title'), title));
      // Lock aspect ratio: while on, changing one size sets the other to keep the picture's ratio.
      // The ratio is the picture's own shape, read from the preview once it has loaded.
      var lock = checkbox(t('lockRatio'), true);
      var ratio = 0;   // width / height of the picture; 0 until it is known
      function follow(from) {
        if (!lock.input.checked || !ratio) return;
        if (from === 'w' && w.value) h.value = String(Math.round(Number(w.value) / ratio));
        if (from === 'h' && h.value) w.value = String(Math.round(Number(h.value) * ratio));
      }
      w.addEventListener('input', function () { follow('w'); });
      h.addEventListener('input', function () { follow('h'); });
      api.body.appendChild(field(t('width') + ' / ' + t('height'), make('div', { class: 'aurora-field-row' }, [w, h])));
      api.body.appendChild(field('', lock.el));
      api.body.appendChild(field(t('align'), align));
      api.body.appendChild(field(t('figure'), figureChk.el));
      api.body.appendChild(field(t('caption'), caption));
      api.body.appendChild(field('', decorative.el));
      // Responsive sources: a <picture> can hold several <source> elements, and the dialog used to
      // edit only the <img>, leaving them unreachable. Empty rows are ignored on save.
      var sourceList = make('div', { class: 'aurora-img-sources' });
      var sourceRows = [];
      function addSourceRow(data) {
        var d = data || {};
        var row = make('div', { class: 'aurora-img-source' });
        var url = input('text', d.srcset || '', { placeholder: 'a-2x.jpg 2x', 'aria-label': t('srcset') });
        var media = input('text', d.media || '', { placeholder: '(min-width: 800px)', 'aria-label': t('mediaQuery') });
        var mime = input('text', d.type || '', { placeholder: 'image/webp', 'aria-label': t('mimeType') });
        var del = make('button', { type: 'button', class: 'aurora-img-source-remove', text: '×', 'aria-label': t('removeMedia') });
        var entry = { row: row, srcset: url, media: media, type: mime };
        del.addEventListener('click', function () {
          sourceRows = sourceRows.filter(function (r) { return r !== entry; });
          row.remove();
        });
        row.appendChild(url);
        row.appendChild(media);
        row.appendChild(mime);
        row.appendChild(del);
        sourceList.appendChild(row);
        sourceRows.push(entry);
      }
      if (target && target.closest) {
        var pic = target.closest('picture');
        if (pic) Array.prototype.forEach.call(pic.querySelectorAll('source'), function (s) {
          addSourceRow({ srcset: s.getAttribute('srcset') || '', media: s.getAttribute('media') || '', type: s.getAttribute('type') || '' });
        });
      }
      var addSourceBtn = make('button', { type: 'button', text: t('addSource') });
      addSourceBtn.addEventListener('click', function () { addSourceRow({}); });
      api.body.appendChild(field(t('sources') + ' · ' + t('mediaQuery') + ' · ' + t('mimeType'), make('div', null, [sourceList, addSourceBtn])));

      // Preview
      var preview = make('img', { alt: '', style: { maxWidth: '100%', maxHeight: '160px', display: 'block', margin: '8px auto' } });
      // The picture's own shape sets the ratio the lock keeps. It is read when the preview loads.
      preview.addEventListener('load', function () {
        if (preview.naturalWidth && preview.naturalHeight) ratio = preview.naturalWidth / preview.naturalHeight;
      });
      src.addEventListener('input', function () { preview.src = src.value; });
      preview.src = src.value;
      api.body.appendChild(make('div', { class: 'aurora-field' }, [make('span', { class: 'aurora-label', text: '' }), preview]));

      if (target) {
        var removeBtn = make('button', { type: 'button', class: 'aurora-img-remove', text: t('removeMedia') });
        removeBtn.addEventListener('click', function () {
          api.editor._removeImage(target);
          api.close();
        });
        api.foot.appendChild(removeBtn);
      }
      footButtons(api, target ? t('update') : t('insert'), function () {
        var url = src.value.trim();
        if (!url) { api.editor.notify(t('src') + ' is required', 'error'); return; }
        var sourceData = [], badSource = false;
        sourceRows.forEach(function (row) {
          var s = row.srcset.value.trim();
          if (!s) return;
          if (!AuroraDocs.sanitize('<img src="/x.jpg" srcset="' + escapeAttr(s) + '">', {}).includes('srcset=')) { badSource = true; return; }
          sourceData.push({ srcset: s, media: row.media.value.trim(), type: row.type.value.trim() });
        });
        if (badSource) { api.editor.notify('Unsafe image URL', 'error'); return; }
        // Final URL check: the sanitiser drops the src attribute if the scheme is unsafe.
        if (!AuroraDocs.sanitize('<img src="' + escapeAttr(url) + '">', {}).includes('src="')) {
          api.editor.notify('Unsafe image URL', 'error'); return;
        }
        var img = target || make('img');
        img.setAttribute('src', url);
        if (dec.checked) {
          // A decorative picture needs an empty alt, not a missing one: screen readers then skip it.
          img.setAttribute('alt', '');
          img.setAttribute('data-decorative', 'true');
        } else {
          setOrRemove(img, 'alt', alt.value.trim());
          img.removeAttribute('data-decorative');
        }
        setOrRemove(img, 'title', title.value);
        var wv = String(w.value || '').trim();
        var hv = String(h.value || '').trim();
        setOrRemove(img, 'width', wv);
        setOrRemove(img, 'height', hv);
        // The resizer writes inline styles, which win over the attributes. The dialog is the authority
        // here, so it writes both and clears a stale size rather than leaving the old one in place.
        if (wv) img.style.width = wv + 'px'; else img.style.removeProperty('width');
        if (hv) img.style.height = hv + 'px'; else img.style.removeProperty('height');
        if (align.value) { img.style.float = align.value; img.setAttribute('data-align', align.value); }
        else { img.style.removeProperty('float'); img.removeAttribute('data-align'); }
        if (img.getAttribute('style') === '') img.removeAttribute('style');
        // Apply the source rows: build a picture when there are sources, update it when there is
        // one, and unwrap it when every source was removed.
        var picNow = img.closest ? img.closest('picture') : null;
        if (sourceData.length) {
          if (!picNow) {
            picNow = make('picture');
            if (img.parentNode) img.parentNode.insertBefore(picNow, img);
            picNow.appendChild(img);
          }
          Array.prototype.slice.call(picNow.querySelectorAll('source')).forEach(function (s) { s.remove(); });
          sourceData.forEach(function (s) {
            var so = make('source', { srcset: s.srcset });
            if (s.media) so.setAttribute('media', s.media);
            if (s.type) so.setAttribute('type', s.type);
            picNow.insertBefore(so, img);
          });
        } else if (picNow) {
          picNow.parentNode.insertBefore(img, picNow);
          picNow.remove();
        }
        var text = caption.value.trim();
        if (!target) {
          api.editor._restoreRange();
          api.editor._pushHistory();
          var out = img;
          if (keepFig.checked) {
            out = make('figure');
            out.appendChild(img);
            if (text) out.appendChild(make('figcaption', { text: text }));
          }
          api.editor.insertNode(out);
        } else {
          // Only this picture's own frame and caption change: siblings in a shared figure stay.
          api.editor._updateImageFigure(img, keepFig.checked, text);
        }
        api.editor.afterEdit();
        api.close();
      });
    });

    this.registerModal('link', function (api, opts) {
      var ed = this, t = function (k) { return ed.t(k); };
      var target = opts.target && opts.target.nodeName === 'A' ? opts.target : null;
      var selText = target ? target.textContent : (ed._currentRange() ? ed._currentRange().toString() : '');
      var text = input('text', selText, { 'aria-label': t('text') });
      var hrefNow = target ? target.getAttribute('href') || '' : '';
      var url = input('url', hrefNow, { 'aria-label': t('url'), placeholder: 'https://' });
      var types = AuroraDocs.LINK_TYPES || ['web', 'email', 'tel', 'sms'];
      var allowed = AuroraDocs.linkTypesFor ? AuroraDocs.linkTypesFor(ed.markup, ed.options.markupLinkTypes) : types;
      var typeNames = { web: 'linkTypeWeb', email: 'linkTypeEmail', tel: 'linkTypePhone', sms: 'linkTypeSms' };
      var typeSel = make('select', { 'aria-label': t('linkType') }, types.map(function (kind) {
        var option = make('option', { value: kind, text: t(typeNames[kind]) });
        if (allowed.indexOf(kind) < 0) option.disabled = true;
        return option;
      }));
      var hintId = 'aurora-link-hint-' + ed.uid;
      var hint = make('p', { class: 'aurora-link-hint', id: hintId, role: 'status' });
      var useHttps = checkbox(t('linkUseHttps'), false);
      useHttps.el.hidden = true;
      var bare = function (kind, value) {
        var v = String(value == null ? '' : value).trim();
        if (kind === 'email') return v.replace(/^mailto:/i, '');
        if (kind === 'tel') return v.replace(/^tel:/i, '');
        if (kind === 'sms') return v.replace(/^sms:/i, '');
        return v;
      };
      var syncPlaceholder = function () {
        var kind = typeSel.value;
        url.setAttribute('placeholder', kind === 'email' ? 'name@example.com'
          : kind === 'tel' || kind === 'sms' ? '+1 555 0100' : 'https://');
      };
      typeSel.value = AuroraDocs.linkTypeOf ? AuroraDocs.linkTypeOf(hrefNow) : 'web';
      if (allowed.indexOf(typeSel.value) < 0) typeSel.value = allowed[0] || 'web';
      url.value = bare(typeSel.value, hrefNow);
      syncPlaceholder();
      var title = input('text', target ? target.getAttribute('title') : '', { 'aria-label': t('title') });
      var targetSel = make('select', { 'aria-label': t('target') }, [
        make('option', { value: '_self', text: t('sameWindow') }),
        make('option', { value: '_blank', text: t('newWindow') })
      ]);
      targetSel.value = target && target.getAttribute('target') === '_blank' ? '_blank' : '_self';
      var saved = (ed.options.links || []);
      var pick = make('select', { 'aria-label': t('chooseLink') }, [make('option', { value: '', text: t('chooseLink') })]);
      // The entry's type, or null when this profile cannot carry it. A saved SMS link is no more
      // usable in an email document than the SMS option is, so neither is offered.
      var savedType = function (l) {
        var kind = AuroraDocs.linkTypeOf ? AuroraDocs.linkTypeOf(l.url) : 'web';
        return allowed.indexOf(kind) < 0 ? null : kind;
      };
      // An entry this profile cannot carry is disabled and grouped under one heading: a greyed row on
      // its own reads as a mistake rather than a rule, and says nothing about why it is missing.
      var blocked = make('optgroup', { label: t('unavailableLinks') });
      saved.forEach(function (l, i) {
        var option = make('option', { value: String(i), text: l.label || l.url });
        if (savedType(l)) pick.appendChild(option);
        else { option.disabled = true; blocked.appendChild(option); }
      });
      if (blocked.children.length) pick.appendChild(blocked);
      // The label the picker itself wrote, so the next pick replaces it while text the writer typed
      // is left alone. The empty value is the placeholder, not saved[0]. Editing a link starts from
      // the anchor's own text, because there the writer is choosing a saved link and its label is
      // the better one; a selection in the document is text they already chose and stays.
      var pickedText = target ? selText : '';
      /** Selects the entry the URL field spells, so the picker shows state and not only the last pick. */
      var syncPick = function () {
        var value = url.value.trim();
        var match = '';
        for (var i = 0; i < saved.length; i++) {
          var kind = savedType(saved[i]);
          if (kind && kind === typeSel.value && bare(kind, saved[i].url) === value) { match = String(i); break; }
        }
        pick.value = match;
      };
      pick.addEventListener('change', function () {
        var index = pick.value === '' ? -1 : Number(pick.value);
        var l = index >= 0 ? saved[index] : null;
        var kind = l ? savedType(l) : null;
        if (!l || !kind) { pick.value = ''; return; }
        typeSel.value = kind;
        url.value = bare(kind, l.url);
        syncPlaceholder();
        if (l.label && (!text.value.trim() || text.value === pickedText)) {
          text.value = l.label;
          pickedText = l.label;
        }
        // An entry may carry the dialog's other fields; one that does not leaves the writer's own
        // value in place, so picking a link never silently clears a title or window target.
        if (l.title) title.value = l.title;
        if (l.target === '_blank' || l.target === '_self') targetSel.value = l.target;
        // A <select> reports no change when the same entry is chosen twice, so the picker goes back
        // to its placeholder: the URL field is the state, the picker is an action.
        pick.value = '';
        updateHint();
        // The pick just changed three fields at once, so it says what it applied: the hint is the
        // dialog's live region and would otherwise stay silent on success.
        if (!hint.textContent) hint.textContent = l.label ? l.label + ' — ' + url.value : url.value;
      });
      typeSel.addEventListener('change', function () {
        url.value = bare(typeSel.value, url.value);
        syncPlaceholder();
        url.focus();
        syncPick();
        updateHint();
      });
      var updateHint = function () {
        var kind = typeSel.value;
        var href = AuroraDocs.normalizeLink ? AuroraDocs.normalizeLink(kind, url.value, ed.markup, ed.options.markupLinkTypes) : null;
        hint.textContent = '';
        hint.className = 'aurora-link-hint';
        url.removeAttribute('aria-invalid');
        useHttps.el.hidden = true;
        useHttps.input.checked = false;
        if (!url.value.trim()) return;
        if (!href) {
          hint.textContent = t('linkInvalid').replace('{type}', t(typeNames[kind] || 'linkTypeWeb'));
          hint.className = 'aurora-link-hint aurora-link-hint-error';
          url.setAttribute('aria-invalid', 'true');
          return;
        }
        if (href !== url.value.trim()) {
          hint.textContent = t('linkNormalised').replace('{href}', href);
        }
        if (kind === 'web' && /^http:\/\//i.test(href)) {
          useHttps.el.hidden = false;
          if (!hint.textContent) hint.textContent = t('linkInsecure');
        }
        var shown = kind === 'web' ? href : bare(kind, href);
        var typed = text.value.trim();
        if (typed && shown && typed !== shown && /^(?:https?:\/\/|www\.|[^\s@]+@[^\s@]+$|\+?[\d().\-\s]{7,}$)/i.test(typed)) {
          hint.textContent = t('linkTextMismatch');
          hint.className = 'aurora-link-hint aurora-link-hint-warn';
        }
      };
      // Typed text is the writer's from then on: a later pick must not overwrite it.
      text.addEventListener('input', function () { pickedText = ''; updateHint(); });
      url.addEventListener('input', function () { syncPick(); updateHint(); });
      useHttps.input.addEventListener('change', function () {
        if (useHttps.input.checked && /^http:\/\//i.test(url.value.trim())) url.value = url.value.trim().replace(/^http:/i, 'https:');
        updateHint();
      });
      // The picker comes first: it is the shortcut that fills the fields below it, and it returns to
      // its placeholder afterwards, so the dialog reads "choose a link, then adjust it".
      if (saved.length) api.body.appendChild(field(t('selectLink'), pick));
      api.body.appendChild(field(t('text'), text));
      api.body.appendChild(field(t('linkType'), typeSel));
      api.body.appendChild(field(t('url'), url));
      api.body.appendChild(hint);
      api.body.appendChild(useHttps.el);
      api.body.appendChild(field(t('title'), title));
      api.body.appendChild(field(t('target'), targetSel));
      updateHint();
      url.setAttribute('aria-describedby', hintId);
      footButtons(api, target ? t('update') : t('insert'), function () {
        var kind = typeSel.value;
        var href = AuroraDocs.normalizeLink ? AuroraDocs.normalizeLink(kind, url.value, ed.markup, ed.options.markupLinkTypes) : null;
        if (!href) {
          var label = t(typeNames[kind] || 'linkTypeWeb');
          api.editor.notify(t('linkInvalid').replace('{type}', label), 'error');
          url.setAttribute('aria-invalid', 'true');
          hint.textContent = t('linkInvalid').replace('{type}', label);
          hint.className = 'aurora-link-hint aurora-link-hint-error';
          url.focus();
          return;
        }
        var a = target || make('a');
        a.setAttribute('href', href);
        if (text.value.trim() && (!target || target.textContent !== text.value)) a.textContent = text.value;
        if (!a.textContent) a.textContent = kind === 'web' ? href : bare(kind, href);
        setOrRemove(a, 'title', title.value);
        if (targetSel.value === '_blank') { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); }
        else { a.removeAttribute('target'); a.removeAttribute('rel'); }
        if (!target) {
          api.editor._restoreRange();
          api.editor.insertNode(a);
        }
        api.editor.afterEdit();
        api.close();
      });
      // The URL field is where the link dialog starts, not the link-suggest search box or Close button.
      api.focusTarget = url;
      api.focusSelect = true;
    });

    this.registerModal('video', function (api, opts) { buildMediaModal.call(this, api, opts, 'video'); });
    this.registerModal('audio', function (api, opts) { buildMediaModal.call(this, api, opts, 'audio'); });

    if (AuroraDocs.hasTables) this.registerModal('table', function (api, opts) {
      var ed = this, t = function (k) { return ed.t(k); };
      var rows = input('number', 3, { min: '1', max: '50', 'aria-label': t('rows') });
      var cols = input('number', 3, { min: '1', max: '30', 'aria-label': t('cols') });
      var hdr = checkbox(t('header'), true);
      var ftr = checkbox(t('footer'), false);
      var cap = input('text', '', { 'aria-label': t('caption') });
      api.body.appendChild(field(t('rows'), rows));
      api.body.appendChild(field(t('cols'), cols));
      api.body.appendChild(field(t('header'), hdr.el));
      api.body.appendChild(field(t('footer'), ftr.el));
      api.body.appendChild(field(t('caption'), cap));
      footButtons(api, t('insert'), function () {
        api.editor._restoreRange();
        api.editor.insertTable({ rows: +rows.value, cols: +cols.value, header: hdr.input.checked, footer: ftr.input.checked, caption: cap.value.trim() });
        api.close();
      });
    });

    this.registerModal('help', function (api) {
      var ed = this;
      var rows = [];
      var list = ed.getShortcuts();
      list.forEach(function (s) {
        rows.push(make('tr', null, [
          make('td', { text: s.label }),
          make('td', null, [make('kbd', { text: s.keys })])
        ]));
      });
      api.body.appendChild(make('table', { class: 'aurora-help-table' }, [make('tbody', null, rows)]));
      footButtons(api, ed.t('close'), api.close);
    });

    // Readable names for the About list: a plugin's displayName, else its ID split into words.
    function pluginNames(editor) {
      return Object.keys(editor.plugins).map(function (id) {
        var p = editor.plugins[id] || {};
        if (p.displayName) return p.displayName;
        var words = String(id).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').trim();
        return words.charAt(0).toUpperCase() + words.slice(1);
      }).join(', ');
    }
    this.registerModal('about', function (api) {
      var ed = this;
      var status = ed.pluginStatus ? ed.pluginStatus() : { skipped: {} };
      var skipped = Object.keys(status.skipped || {});
      var body = make('div', null, [
        make('p', { text: 'AuroraDocs ' + AuroraDocs.VERSION }),
        make('p', { text: ed.t('version') + ': ' + AuroraDocs.VERSION + ' · ' + ed.t('plugins') + ': ' + pluginNames(ed) }),
        skipped.length ? make('p', { class: 'aurora-plugin-skipped', text: ed.t('pluginsSkipped') + ': ' + skipped.map(function (name) { return name + ' (' + (status.skipped[name] || []).join(', ') + ')'; }).join(', ') }) : null,
        make('p', { text: 'Plain JavaScript · no document.execCommand()' })
      ]);
      api.body.appendChild(body);
      footButtons(api, ed.t('close'), api.close);
    });

    // The editor's own confirmation for a lossy markup switch, so the ask is themed, translated and
    // async-capable instead of a native window.confirm(). `requestMarkup()` waits for onClose.
    this.registerModal('markupconfirm', function (api, opts) {
      var ed = this;
      api.body.appendChild(make('p', { text: (opts && opts.message) || ed.t('markupConfirm') }));
      function answer(value) { api.setResult(value); api.close(); }
      var cancel = make('button', { type: 'button', class: 'aurora-secondary', text: ed.t('cancel') });
      cancel.addEventListener('click', function () { answer(false); });
      var ok = make('button', { type: 'button', class: 'aurora-primary', text: ed.t('markupContinue') });
      ok.addEventListener('click', function () { answer(true); });
      api.foot.appendChild(cancel);
      api.foot.appendChild(ok);
      ok.focus();
    });

    // A writer-facing view of the document contract: why a link cannot be inserted, why a plugin
    // is off, and which save-metadata version the reference endpoints will write.
    this.registerModal('profile', function (api) {
      var ed = this;
      var info = ed.profileInfo ? ed.profileInfo() : { markup: ed.markup, linkTypes: [], activePlugins: [], skippedPlugins: {}, metadataVersion: 1 };
      var labels = {
        html: ed.t('profileHtml'), email: ed.t('profileEmail'), plain: ed.t('profilePlain')
      };
      function row(label, value) {
        return make('div', { class: 'aurora-profile-row' }, [
          make('span', { class: 'aurora-profile-key', text: label }),
          make('span', { class: 'aurora-profile-value', text: value })
        ]);
      }
      var skipped = Object.keys(info.skippedPlugins);
      var body = make('div', { class: 'aurora-profile-dialog' }, [
        row(ed.t('profileCurrent'), labels[info.markup] || info.markup),
        row(ed.t('profileLinks'), info.linkTypes.length ? info.linkTypes.join(', ') : ed.t('profileNone')),
        row(ed.t('profilePlugins'), info.activePlugins.length ? info.activePlugins.join(', ') : ed.t('profileNone')),
        skipped.length ? row(ed.t('profileSkipped'), skipped.map(function (name) {
          return name + ' (' + (info.skippedPlugins[name] || []).join(', ') + ')';
        }).join(', ')) : null,
        row(ed.t('profileMetadata'), String(info.metadataVersion)),
        make('p', { class: 'aurora-hint', text: ed.t('profileHint') })
      ]);
      api.body.appendChild(body);
      footButtons(api, ed.t('close'), api.close);
    });

    this.registerModal('filemanager', function (api, opts) {
      // AuroraFM (vendor/fm.min.js) is mounted into the dialog body. Used by
      // openFileManager when the dialog must stack above an AuroraBox session.
      // It mounts in AuroraFM's modal mode (_modal), the same build AuroraFM.open()
      // uses, so the manager brings its full styling: tab header, close button and
      // its own Insert control. The editor shell stays invisible around it.
      var ed = this;
      var host = make('div', { class: 'aurora-fm-host' });
      api.body.appendChild(host);
      // The manager's completion: Insert resolves with the selection (one asset
      // object in single-pick mode, an array in multiple mode), the close button
      // resolves with null. Both close this dialog.
      var fmOpts = Object.assign({}, opts.fmOptions || {}, {
        _modal: true,
        onSelect: function (value) {
          var assets = Array.isArray(value) ? value : (value && typeof value === 'object' ? [value] : []);
          api.setResult(assets);
          api.close();
        }
      });
      var fm = global.AuroraFM.mount(host, fmOpts);
      // The manager carries its own head and foot; drop the editor's chrome and
      // name the dialog for screen readers directly. (api has no head handle, so
      // the head is found in the dialog.)
      var shellHead = api.dialog.querySelector('.aurora-dialog-head');
      if (shellHead && shellHead.parentNode) shellHead.parentNode.removeChild(shellHead);
      if (api.foot && api.foot.parentNode) api.foot.parentNode.removeChild(api.foot);
      api.dialog.removeAttribute('aria-labelledby');
      api.dialog.setAttribute('aria-label', this.t('fileManager'));
      // When the dialog is removed, tear the manager down and then run the caller's handler.
      var prevOnClose = opts.onClose;
      opts.onClose = function (result) {
        fm.destroy();
        if (typeof prevOnClose === 'function') prevOnClose.call(this, result);
      };
    });
  };

  function setOrRemove(el, name, value) {
    if (value === '' || value === null || value === undefined) el.removeAttribute(name);
    else el.setAttribute(name, value);
  }

  function escapeAttr(v) { return String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

  function buildMediaModal(api, opts, kind) {
    var ed = this, t = function (k) { return ed.t(k); };
    var target = opts.target && opts.target.nodeName === (kind === 'video' ? 'VIDEO' : 'AUDIO') ? opts.target : null;
    var src = input('text', target ? target.getAttribute('src') : '', { 'aria-label': t('src') });
    var poster = input('text', target ? target.getAttribute('poster') : '', { 'aria-label': t('poster') });
    var w = input('number', target ? (target.getAttribute('width') || '') : '', { min: '0', 'aria-label': t('width') });
    var h = input('number', target ? (target.getAttribute('height') || '') : '', { min: '0', 'aria-label': t('height') });
    var controls = checkbox(t('controls'), target ? target.hasAttribute('controls') : true);
    var autoplay = checkbox(t('autoplay'), target && target.hasAttribute('autoplay'));
    var loop = checkbox(t('loop'), target && target.hasAttribute('loop'));
    var muted = checkbox(t('muted'), target && target.hasAttribute('muted'));
    var preload = make('select', { 'aria-label': t('preload') }, ['none', 'metadata', 'auto'].map(function (v) {
      // The value is the HTML attribute; the label is the text the user reads.
      var labels = { none: t('preloadNone'), metadata: t('preloadMetadata'), auto: t('preloadAuto') };
      return make('option', { value: v, text: labels[v] });
    }));
    preload.value = target ? (target.getAttribute('preload') || 'metadata') : 'metadata';
    var upBtn = ed.fileUploadButton(kind, function (url) { src.value = url; });
    var filesBtn = make('button', { type: 'button', text: t('files') });
    filesBtn.addEventListener('click', function () {
      ed.openFileManager({ mode: kind, onPick: function (url) { src.value = url; } });
    });
    api.body.appendChild(field(t('src'), make('div', { class: 'aurora-field-row' }, [src, upBtn, filesBtn])));
    if (kind === 'video') {
      api.body.appendChild(field(t('poster'), poster));
      api.body.appendChild(field(t('width') + ' / ' + t('height'), make('div', { class: 'aurora-field-row' }, [w, h])));
    }
    api.body.appendChild(field(t('preload'), preload));
    var flags = make('div', { class: 'aurora-field' }, [make('span', { class: 'aurora-label', text: '' }), make('div', null, [
      controls.el, autoplay.el, loop.el, muted.el
    ])]);
    api.body.appendChild(flags);

    footButtons(api, target ? t('update') : t('insert'), function () {
      var url = src.value.trim();
      if (!url) { ed.notify(t('src') + ' is required', 'error'); return; }
      var el = target || make(kind);
      el.setAttribute('src', url);
      setOrRemove(el, 'poster', kind === 'video' ? poster.value.trim() : '');
      if (kind === 'video') { setOrRemove(el, 'width', w.value); setOrRemove(el, 'height', h.value); }
      el.setAttribute('preload', preload.value);
      if (controls.input.checked) el.setAttribute('controls', ''); else el.removeAttribute('controls');
      if (autoplay.input.checked) el.setAttribute('autoplay', ''); else el.removeAttribute('autoplay');
      if (loop.input.checked) el.setAttribute('loop', ''); else el.removeAttribute('loop');
      if (muted.input.checked) el.setAttribute('muted', ''); else el.removeAttribute('muted');
      if (!target) {
        ed._restoreRange();
        ed.insertNode(el);
      }
      ed.afterEdit();
      api.close();
    });
  }

  /* ---------- keyboard shortcut list for the help modal ---------- */

  P.getShortcuts = function () {
    var self = this;
    var out = [];
    this.commands.forEach(function (cmd) {
      if (self.features[cmd.name] === false) return;
      var sc = self._shortcutFor(cmd);
      if (!sc) return;
      out.push({ name: cmd.name, label: self.t(cmd.label || cmd.name), keys: self._shortcutLabel(sc) });
    });
    // The text menu bar has keys of its own. They are listed only when the bar is shown, and they
    // work only while a menu button has focus, so they never clash with the editor shortcuts above.
    if (this.options.toolbarStyle === 'text') {
      out.push({ name: 'menuBarOpen', label: this.t('menuBarOpen'), keys: this._keyLabel('Enter / Space / ↓') });
      out.push({ name: 'menuBarMove', label: this.t('menuBarMove'), keys: this._keyLabel('← / →') });
      out.push({ name: 'menuBarLetter', label: this.t('menuBarLetter'), keys: this._keyLabel('Underlined letter') });
    }
    return out;
  };

  // A key label for a row that is not a command shortcut, formatted like the others.
  P._keyLabel = function (text) { return text; };

  /* ---------- file manager bridge (AuroraFM) ---------- */

  /**
   * Maps the editor's fileManager options and a mode to AuroraFM mount options.
   * cfg.options passes anything straight through to AuroraFM (see its typings).
   */
  function buildFmOptions(self, cfg, opts) {
    var fmOpts = Object.assign({}, cfg.options || {});
    if (cfg.url) fmOpts.endpoint = cfg.url;
    if (cfg.token) fmOpts.token = cfg.token;
    var mode = opts.mode || 'any';
    if (!fmOpts.accept) {
      if (mode === 'image') fmOpts.accept = 'image/*';
      else if (mode === 'video') fmOpts.accept = 'video/*';
      else if (mode === 'audio') fmOpts.accept = 'audio/*';
    }
    // No tabs override: AuroraFM decides which provider tabs to show from the
    // backend's config and the accept filter, so pages keep the tabs their
    // backend actually offers (e.g. the keyless Commons tab).
    if (!fmOpts.theme) fmOpts.theme = (self.themeName ? self.themeName() : (self.options.theme === 'dark' ? 'dark' : 'light')) === 'dark' ? 'dark' : 'light';
    if (!fmOpts.lang && self.options.lang) fmOpts.lang = self.options.lang;
    return fmOpts;
  }

  /**
   * Opens the file manager (AuroraFM). Normal flow: AuroraFM.open(), its own modal
   * picker (AuroraBox when that is loaded, otherwise a native fm-dialog), resolving
   * with the selected assets. When an editor dialog is already open in the AuroraBox
   * engine, AuroraBox cannot host a second dialog, so the manager is mounted into a
   * native <dialog> stacked above the AuroraBox session instead.
   *
   * opts: { mode: 'any'|'image'|'video'|'audio', onPick(url, asset), onCancel() }.
   * onPick is called once per selected asset with its full-size URL; the second
   * argument is the AuroraFM asset object ({src, alt, title, filename, …}).
   */
  P.openFileManager = function (opts) {
    opts = opts || {};
    var self = this;
    var cfg = this.options.fileManager || {};
    if (!(global.AuroraFM && typeof global.AuroraFM.open === 'function')) {
      this.notify('The file manager (AuroraFM) is not loaded. Add vendor/fm.min.js to the page.', 'error');
      return;
    }
    var fmOpts = buildFmOptions(this, cfg, opts);
    function emit(value) {
      // open() resolves with one asset object in single-pick mode and an array in
      // multiple mode (the typings only mention the array); normalise to an array.
      var assets = Array.isArray(value) ? value : (value && typeof value === 'object' ? [value] : []);
      if (assets.length && typeof opts.onPick === 'function') {
        assets.forEach(function (a) {
          opts.onPick.call(self, (a && (a.src || a.url)) || '', a);
        });
      } else if (typeof opts.onCancel === 'function') {
        opts.onCancel.call(self);
      }
    }
    var overBox = !!(global.AuroraBox && this._modals.some(function (m) { return m.kind === 'box'; }));
    if (overBox) {
      this.openModal('filemanager', {
        title: 'fileManager',
        dialog: { engine: 'native' },
        fmOptions: fmOpts,
        onClose: function (sel) { emit(sel); }
      });
    } else {
      global.AuroraFM.open(fmOpts).then(emit, function () { emit(null); });
    }
  };

  /**
   * A plain "Upload" button: a native file input that posts the file to the AuroraFM
   * server backend (fm.php's upload action) and passes the stored file's URL to onDone.
   * Nothing is opened in a dialog.
   */
  P.fileUploadButton = function (mode, onDone) {
    var self = this;
    var cfg = this.options.fileManager || {};
    var endpoint = cfg.url || 'fm.php';
    var sep = endpoint.indexOf('?') >= 0 ? '&' : '?';
    var input = make('input', { type: 'file', class: 'aurora-hidden-file', accept: mode === 'any' ? '' : mode + '/*', 'aria-label': this.t('upload') });
    var btn = make('button', { type: 'button', text: this.t('upload') });
    btn.addEventListener('click', function () { input.click(); });
    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      if (!f) return;
      var fd = new FormData();
      // Field names follow AuroraFM's server contract (fm.php): file, name, dir.
      fd.append('file', f);
      fd.append('name', f.name);
      fd.append('dir', '');
      // fm.php checks the CSRF token as a token field on the POST body.
      if (cfg.token) fd.append('token', cfg.token);
      btn.disabled = true;
      self.notify(self.t('uploading') || 'Uploading…');
      // fm.php refuses writes without its CSRF token. When the page does not supply
      // one, read it from the backend's config action (same origin, session cookie)
      // and cache it per endpoint for the next uploads.
      var ready = cfg.token ? Promise.resolve() : fmConfigToken(endpoint).then(function (token) { if (token) fd.append('token', token); });
      ready.then(function () {
        return AuroraDocs.request(endpoint + sep + 'action=upload', {
          method: 'POST', body: fd, credentials: 'same-origin', ok: false
        }).then(function (r) { return AuroraDocs.readResponse(r, { as: 'text', maxBytes: 512 * 1024 }).then(function (t) {
            if (t === null) throw new Error('Upload failed: the reply is too large');
            var j; try { j = JSON.parse(t); } catch (e) { throw new Error('Upload failed: server did not return JSON (is the fm.php backend running?)'); }
            if (!j.ok) throw new Error(j.error || 'Upload failed');
            return j;
          }); });
      })
        .then(function (j) {
          var a = j.result || {};
          var name = a.title || a.filename || f.name;
          var url = a.src || a.url;
          if (!url) throw new Error('Upload response had no file URL');
          self.notify((self.t('uploaded') || 'Uploaded') + ': ' + name + ' → ' + url);
          if (typeof onDone === 'function') onDone(url, a);
        })
        .catch(function (e) { self.notify(e.message, 'error'); })
        .then(function () { btn.disabled = false; input.value = ''; });
    });
    var wrap = make('span', null, [btn, input]);
    return wrap;
  };

  // The CSRF token of an fm.php endpoint, read from its config action and cached
  // for the browser session. Resolves '' when the backend does not answer.
  var fmTokenCache = {};
  function fmConfigToken(endpoint) {
    if (!fmTokenCache[endpoint]) {
      var sep = endpoint.indexOf('?') >= 0 ? '&' : '?';
      fmTokenCache[endpoint] = AuroraDocs.request(endpoint + sep + 'action=config', {
        credentials: 'same-origin', headers: { 'Accept': 'application/json' }, ok: false
      })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return AuroraDocs.readResponse(r, { as: 'json', maxBytes: 128 * 1024 });
        })
        .then(function (j) { return (j && j.ok && j.csrf) ? j.csrf : ''; })
        .catch(function () { return ''; });
    }
    return fmTokenCache[endpoint];
  }

  P.getModalBuilder = function (type) { return this._modalBuilders && this._modalBuilders[type]; };
})(window.AuroraDocs);
