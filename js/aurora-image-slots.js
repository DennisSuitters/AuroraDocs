/* AuroraDocs — built-in image slots.
 *
 * A snippet or template can mark an image as a slot: <img data-aurora-slot="hero" src="...">.
 * Clicking a slot opens the file manager in image mode; the picked file replaces the slot's
 * picture, and the editor is marked changed.
 *
 * Slots show a dashed outline while the feature is on. The outline is a UI marker and is removed
 * from the saved HTML, so the content stays clean.
 *
 * Option:
 *   imageSlots: { enabled: true, onPick: null }
 *     enabled  false turns the outline and the click picker off
 *     onPick   function(slotName, url, ref) called after a pick
 *
 * Public methods: imageSlots() lists the slot names; pickImageSlot(name) opens the picker for one;
 * imageSlotsEnabled(), setImageSlotsEnabled(on).
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var SLOT_ATTR = 'data-aurora-slot';
  var MARK_CLASS = 'aurora-slot-mark';

  P._initImageSlots = function () {
    var ed = this;
    var opts = this.options.imageSlots || {};
    var on = opts.enabled !== false;

    function editable() { return ed.editable; }

    function slotImages() {
      var root = editable();
      return root ? Array.prototype.slice.call(root.querySelectorAll('img[' + SLOT_ATTR + ']')) : [];
    }

    function markSlots() {
      slotImages().forEach(function (img) {
        if (on) {
          img.classList.add(MARK_CLASS);
          img.setAttribute('title', ed.t('imageSlotsHint'));
        } else {
          img.classList.remove(MARK_CLASS);
          img.removeAttribute('title');
        }
      });
    }

    // Pick a file for one slot. Resolves to the URL, or null if the writer cancelled.
    function pick() {
      return new Promise(function (resolve) {
        var done = false;
        ed.openFileManager({
          mode: 'image',
          onPick: function (url) {
            if (done) return;
            done = true;
            resolve(url);
          },
          // The picker closed without a pick.
          onCancel: function () { if (!done) { done = true; resolve(null); } }
        });
      });
    }

    function applyUrl(slotName, img, url, ref) {
      // Accept only a URL the sanitiser keeps: parse it as an image and read the src back.
      // A script scheme or other unsafe address comes back without a src, so it is refused.
      var probe = document.createElement('div');
      AuroraDocs.setHTML(probe, ed.sanitize('<img>'));
      probe.firstChild.setAttribute('src', url);
      var kept = ed.sanitize(probe.innerHTML);
      var keptDom = document.createElement('div');
      AuroraDocs.setHTML(keptDom, kept);
      var keptSrc = keptDom.querySelector('img') && keptDom.querySelector('img').getAttribute('src');
      if (!keptSrc || keptSrc !== url) {
        ed.notify(ed.t('imageSlotsBadFile') || 'That file cannot be used as an image.', 'error');
        return false;
      }
      img.setAttribute('src', url);
      if (ref && ref.name && !img.getAttribute('alt')) img.setAttribute('alt', ref.name.replace(/\.[a-z0-9]+$/i, ''));
      ed._setDirty(true);
      ed.emit('change');
      if (typeof opts.onPick === 'function') opts.onPick(slotName, url, ref);
      return true;
    }

    function findSlot(name) {
      return slotImages().filter(function (img) { return img.getAttribute(SLOT_ATTR) === name; })[0] || null;
    }

    function openSlot(img) {
      var name = img.getAttribute(SLOT_ATTR);
      pick(name).then(function (url) {
        if (url == null) return;
        var target = findSlot(name) || img;
        applyUrl(name, target, url, null);
      });
    }

    // Clicking a slot image opens the picker for that slot.
    editable() && editable().addEventListener('click', function (e) {
      var img = e.target && e.target.closest ? e.target.closest('img[' + SLOT_ATTR + ']') : null;
      if (!img || !on) return;
      e.preventDefault();
      openSlot(img);
    });

    // Keyboard access: a slot image takes focus with Tab, and Enter or Space opens its picker.
    // The browser moves focus out of a focused image before Enter is handled, so Enter is matched
    // on the caret instead: when the caret sits right next to a slot, Enter opens it.
    function slotNextToCaret() {
      var sel = window.getSelection();
      if (!sel || !sel.rangeCount || !sel.isCollapsed) return null;
      var r = sel.getRangeAt(0), node = r.startContainer, off = r.startOffset;
      var el = node.nodeType === 1 ? node : node.parentNode;
      if (!el || !editable() || !editable().contains(el)) return null;
      var before = node.nodeType === 1 ? node.childNodes[off - 1] : (off === 0 ? node.previousSibling : null);
      var after = node.nodeType === 1 ? node.childNodes[off] : (off === node.textContent.length ? node.nextSibling : null);
      var cand = [before, after];
      for (var i = 0; i < cand.length; i++) {
        var c = cand[i];
        if (c && c.nodeType === 1 && c.matches && c.matches('img[' + SLOT_ATTR + ']')) return c;
      }
      return null;
    }

    function keyboardSlot(e) {
      if (!on) return;
      var target = e.target;
      var focusedSlot = target && target.nodeType === 1 && target.matches && target.matches('img[' + SLOT_ATTR + ']') ? target : null;
      if (e.key === ' ' || e.key === 'Spacebar') {
        if (!focusedSlot) return;
        e.preventDefault(); e.stopPropagation();
        openSlot(focusedSlot);
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var next = focusedSlot || slotNextToCaret();
        if (!next) return;
        e.preventDefault(); e.stopPropagation();
        openSlot(next);
      }
    }
    editable() && editable().addEventListener('keydown', keyboardSlot, true);

    function markFocusable() {
      slotImages().forEach(function (img) {
        if (on) {
          img.setAttribute('tabindex', '0');
          img.setAttribute('role', 'button');
          img.setAttribute('aria-label', (img.getAttribute('alt') || img.getAttribute(SLOT_ATTR)) + ' – change image');
        } else {
          img.removeAttribute('tabindex');
          img.removeAttribute('role');
          img.removeAttribute('aria-label');
        }
      });
    }

    ed.on('change', function () { markSlots(); markFocusable(); });
    ed.on('ready', function () { markSlots(); markFocusable(); });

    this._imageSlots = {
      slots: function () {
        return slotImages().map(function (img) { return img.getAttribute(SLOT_ATTR); });
      },
      pick: function (name) {
        return pick(name).then(function (url) {
          if (url == null) return null;
          var img = findSlot(name);
          // Resolve null for a refused address, so the caller never receives an unsafe URL.
          if (!img || !applyUrl(name, img, url, null)) return null;
          return url;
        });
      },
      enabled: function () { return on; },
      setEnabled: function (value) { on = !!value; markSlots(); markFocusable(); return this; }
    };
  };

  /** The slot names found in the document, in order. */
  P.imageSlots = function () { return this._imageSlots ? this._imageSlots.slots() : []; };

  /** Opens the file manager for a named slot. Resolves to the URL, or null. */
  P.pickImageSlot = function (name) {
    return this._imageSlots ? this._imageSlots.pick(name) : Promise.resolve(null);
  };

  P.imageSlotsEnabled = function () { return this._imageSlots ? this._imageSlots.enabled() : false; };

  P.setImageSlotsEnabled = function (on) {
    if (this._imageSlots) this._imageSlots.setEnabled(on);
    return this;
  };
})(window.AuroraDocs);
