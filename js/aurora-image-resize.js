/* AuroraDocs — built-in image resize and rotate.
 *
 * Click an image in the editing area to select it. A dashed overlay appears over the picture
 * with two handles:
 *   - the square handle at the bottom-right resizes the image, keeping its proportions;
 *   - the round handle above the picture rotates it, in steps of 15 degrees.
 * Click outside the image, or press Escape, to deselect.
 *
 * The new width and height go into the image's attributes, and the rotation is saved as a
 * rotate() transform with a data-rotate attribute, so both survive save and reload. The overlay
 * and handles are editor UI (data-aurora-ui) and are never saved.
 *
 * An image with data-aurora-no-resize is not selectable and cannot be resized or rotated, even by
 * the public methods: plugins use it for pictures that are part of a larger widget, such as the
 * tiles of the map plugin's static map.
 *
 * Option:
 *   imageResize: { enabled: true, minSize: 24, step: 15 }
 *
 * Public methods: selectImage(img), deselectImage(), focusImageHandle(), rotateImage(img, deg),
 * resizeImage(img, width), imageResizeEnabled(), setImageResizeEnabled(on).
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;

  function normaliseAngle(deg) {
    var a = ((Number(deg) || 0) % 360 + 360) % 360;
    if (a > 180) a -= 360;
    return Math.round(a * 1000) / 1000;
  }

  P._initImageResize = function () {
    var ed = this;
    var cfg = Object.assign({ enabled: true, minSize: 24, step: 15 }, this.options.imageResize || {});
    var on = cfg.enabled !== false;
    var current = null;      // the selected <img>
    var overlay = null;      // the editor-UI box over it
    var drag = null;         // the active drag, if any

    function rotationOf(img) {
      var d = parseFloat(img.getAttribute('data-rotate'));
      if (!isNaN(d)) return normaliseAngle(d);
      var m = /rotate\(\s*(-?[\d.]+)deg\s*\)/i.exec(img.getAttribute('style') || '');
      return m ? normaliseAngle(parseFloat(m[1])) : 0;
    }

    function applyRotation(img, deg) {
      var a = normaliseAngle(deg);
      if (a === 0) {
        img.removeAttribute('data-rotate');
        var st = (img.getAttribute('style') || '').replace(/transform\s*:[^;]*;?\s*/i, '').trim();
        if (st) img.setAttribute('style', st); else img.removeAttribute('style');
      } else {
        img.setAttribute('data-rotate', String(a));
        var rest = (img.getAttribute('style') || '').replace(/transform\s*:[^;]*;?\s*/i, '').trim();
        img.setAttribute('style', (rest ? rest + '; ' : '') + 'transform: rotate(' + a + 'deg)');
      }
      return a;
    }

    function build() {
      overlay = document.createElement('div');
      overlay.className = 'aurora-img-overlay';
      overlay.setAttribute('data-aurora-ui', '');
      // The handles are keyboard reachable, so the overlay is a labelled group, not hidden.
      overlay.setAttribute('role', 'group');
      overlay.setAttribute('aria-label', ed.t('imageResize'));
      // Structural styles are inline as well as in the stylesheet: a host stylesheet that
      // targets bare divs (a CMS, for example) must not stop the handles from appearing.
      overlay.style.position = 'absolute';
      overlay.style.boxSizing = 'border-box';
      overlay.style.zIndex = '3';
      overlay.style.pointerEvents = 'none';
      overlay.style.transformOrigin = 'center center';
      var rot = document.createElement('div');
      rot.className = 'aurora-img-rotate';
      rot.setAttribute('role', 'button');
      rot.setAttribute('tabindex', '0');
      rot.setAttribute('title', ed.t('imageRotateHandle') + ' (↑ ↓)');
      rot.setAttribute('aria-label', ed.t('imageRotateHandle'));
      var res = document.createElement('div');
      res.className = 'aurora-img-resize';
      res.setAttribute('role', 'button');
      res.setAttribute('tabindex', '0');
      res.setAttribute('title', ed.t('imageResizeHandle') + ' (← →)');
      res.setAttribute('aria-label', ed.t('imageResizeHandle'));
      [rot, res].forEach(function (handle) {
        handle.style.position = 'absolute';
        handle.style.display = 'block';
        handle.style.boxSizing = 'border-box';
        handle.style.pointerEvents = 'auto';
      });
      overlay.appendChild(rot);
      overlay.appendChild(res);
      // Mount inside the editor root, not on document.body: the root holds the sticky toolbar, so
      // the overlay shares its stacking context and the toolbar stays above it when content scrolls.
      ed.root.appendChild(overlay);
      rot.addEventListener('pointerdown', startRotate);
      res.addEventListener('pointerdown', startResize);
      rot.addEventListener('keydown', onRotateKey);
      res.addEventListener('keydown', onResizeKey);
    }

    /** Arrow keys resize (−/+ 10 px, Shift for 1 px) and rotate (± the step). */
    function onResizeKey(e) {
      if (!current || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault(); e.stopPropagation();
      var delta = (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 1 : 10);
      resize(current, layoutSize(current).w + delta);
      afterKeyboardEdit();
    }
    function onRotateKey(e) {
      if (!current) return;
      var rad = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!rad) return;
      e.preventDefault(); e.stopPropagation();
      applyRotation(current, rotationOf(current) + rad * cfg.step);
      afterKeyboardEdit();
    }
    function afterKeyboardEdit() {
      position();
      ed.emit('change');
      ed._setDirty && ed._setDirty(true);
      ed._pushHistory && ed._pushHistory();
    }

    /** The image's size before any rotation. getBoundingClientRect() would return the
     *  bounding box of a rotated picture, so the overlay is sized from offset values. */
    function layoutSize(img) {
      return { w: img.offsetWidth || img.getBoundingClientRect().width, h: img.offsetHeight || img.getBoundingClientRect().height };
    }

    function position() {
      if (!overlay || !current) return;
      var r = current.getBoundingClientRect();
      var rootBox = ed.root.getBoundingClientRect();
      var size = layoutSize(current);
      // The overlay sits inside the editor root, so measure the centre from the root's top-left.
      var cx = r.left + r.width / 2 - rootBox.left;
      var cy = r.top + r.height / 2 - rootBox.top;
      overlay.style.width = size.w + 'px';
      overlay.style.height = size.h + 'px';
      overlay.style.left = (cx - size.w / 2) + 'px';
      overlay.style.top = (cy - size.h / 2) + 'px';
      overlay.style.transform = 'rotate(' + rotationOf(current) + 'deg)';
    }

    function select(img) {
      if (!on || !img || img.tagName !== 'IMG') return;
      if (noResize(img)) { deselect(); return; }
      if (!overlay) build();
      current = img;
      overlay.hidden = false;
      overlay.style.display = 'block';   // a host's div rule must not beat the visible state
      position();
    }

    function deselect() {
      current = null;
      if (overlay) { overlay.hidden = true; overlay.style.display = 'none'; }
    }

    function startResize(e) {
      if (!current) return;
      e.preventDefault(); e.stopPropagation();
      var r = current.getBoundingClientRect();
      drag = { kind: 'resize', startX: e.clientX, startW: layoutSize(current).w, ratio: r.height ? r.width / r.height : 1, img: current };
      e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', endDrag);
    }

    function startRotate(e) {
      if (!current) return;
      e.preventDefault(); e.stopPropagation();
      var r = current.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      drag = { kind: 'rotate', cx: cx, cy: cy, start: rotationOf(current), a0: Math.atan2(e.clientY - cy, e.clientX - cx), img: current };
      e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', endDrag);
    }

    function onMove(e) {
      if (!drag) return;
      if (drag.kind === 'resize') {
        var w = Math.max(cfg.minSize, drag.startW + (e.clientX - drag.startX));
        resize(drag.img, w);
      } else {
        var a = Math.atan2(e.clientY - drag.cy, e.clientX - drag.cx);
        var deg = drag.start + (a - drag.a0) * 180 / Math.PI;
        applyRotation(drag.img, Math.round(deg / cfg.step) * cfg.step);
      }
      position();
    }

    function endDrag() {
      if (!drag) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', endDrag);
      drag = null;
      ed.emit('change');
      ed._setDirty && ed._setDirty(true);
      if (ed._pushHistory) ed._pushHistory();
      position();
    }

    // Public methods accept only an <img>; anything else returns null instead of throwing.
    function isImage(img) { return !!img && img.nodeName === 'IMG'; }
    /** Pictures that belong to a widget (a map's tiles, for example) opt out of the overlay. */
    function noResize(img) { return isImage(img) && img.hasAttribute('data-aurora-no-resize'); }

    /** Sets the width (height follows the picture's proportions). Returns the new size. */
    function resize(img, w) {
      var ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : null;
      var curr = layoutSize(img);
      var aspect = ratio || (curr.h ? curr.w / curr.h : 1);
      var width = Math.max(cfg.minSize, Math.round(w));
      var height = Math.max(cfg.minSize, Math.round(width / aspect));
      img.setAttribute('width', String(width));
      img.setAttribute('height', String(height));
      // An inline style size (for example style="width:300px") overrides the attributes.
      img.style.width = width + 'px';
      img.style.height = height + 'px';
      return { width: width, height: height };
    }

    // Selecting an image on click; clicking elsewhere clears the selection.
    var host = ed.editable;
    function onClick(e) {
      var target = e.target;
      if (target && target.tagName === 'IMG' && host.contains(target)) select(target);
      else deselect();
    }
    function onEscape(e) { if (e.key === 'Escape') deselect(); }
    // A click anywhere outside the image and its handles clears the selection.
    function onOutside(e) {
      if (!current) return;
      var target = e.target;
      if (target === current || (overlay && overlay.contains(target))) return;
      deselect();
    }
    host.addEventListener('click', onClick);
    document.addEventListener('keydown', onEscape);
    document.addEventListener('pointerdown', onOutside);
    window.addEventListener('resize', position);
    host.addEventListener('scroll', position);
    document.addEventListener('scroll', position, true);
    // The page-level listeners outlive the editor, so they are removed with it.
    ed.on('destroy', function () {
      host.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onEscape);
      document.removeEventListener('pointerdown', onOutside);
      window.removeEventListener('resize', position);
      host.removeEventListener('scroll', position);
      document.removeEventListener('scroll', position, true);
    });

    this._imageResize = {
      enabled: function () { return on; },
      /** Focuses the resize handle, so a keyboard user can adjust a selected image. */
      focusHandle: function () {
        var handle = overlay && overlay.querySelector('.aurora-img-resize');
        if (handle) { handle.focus(); return true; }
        return false;
      },
      setEnabled: function (value) { on = !!value; if (!on) deselect(); return this; },
      select: select,
      deselect: deselect,
      rotate: function (img, deg) {
        if (!isImage(img) || noResize(img)) return null;
        var a = applyRotation(img, deg); if (current === img) position(); return a;
      },
      resize: function (img, w) {
        if (!isImage(img) || noResize(img)) return null;
        var s = resize(img, w); if (current === img) position(); return s;
      }
    };
  };

  /** Selects an image and shows the resize/rotate overlay over it. */
  P.selectImage = function (img) {
    if (this._imageResize && img && img.hasAttribute && img.hasAttribute('data-aurora-no-resize')) {
      this._imageResize.deselect();
      return this;
    }
    if (this._imageResize) this._imageResize.select(img);
    return this;
  };

  /** Removes the overlay. */
  P.deselectImage = function () {
    if (this._imageResize) this._imageResize.deselect();
    return this;
  };

  /** Focuses the resize handle. Returns false when no image is selected. */
  P.focusImageHandle = function () {
    return this._imageResize ? this._imageResize.focusHandle() : false;
  };

  /** Sets an image's rotation in degrees, normalised to -180..180. Returns the angle. */
  P.rotateImage = function (img, deg) {
    return this._imageResize ? this._imageResize.rotate(img, deg) : null;
  };

  /** Sets an image's width, keeping its proportions. Returns { width, height }. */
  P.resizeImage = function (img, width) {
    return this._imageResize ? this._imageResize.resize(img, width) : null;
  };

  P.imageResizeEnabled = function () { return this._imageResize ? this._imageResize.enabled() : false; };

  P.setImageResizeEnabled = function (on) {
    if (this._imageResize) this._imageResize.setEnabled(on);
    return this;
  };
})(window.AuroraDocs);
