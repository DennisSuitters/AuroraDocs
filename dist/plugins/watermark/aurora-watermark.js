/* Plugin: watermark. Adds a text or logo watermark such as DRAFT over the editor and the saved
 * document. The mark is a script-free element at the top of the document; load
 * plugins/watermark/aurora-watermark.css where a saved page is shown outside the editor.
 *
 * Saved markup:
 *   <div class="ad-watermark" contenteditable="false" aria-hidden="true" style="color:#111111;opacity:0.14">
 *     <span class="ad-watermark-text" style="font-size:72px;transform:rotate(-30deg)">DRAFT</span>
 *   </div>
 *
 * A repeated watermark adds the class ad-watermark-repeat and a .ad-watermark-grid with tiled
 * .ad-watermark-cell copies. A logo adds <img class="ad-watermark-logo" src="..." alt="">.
 *
 * One watermark is kept per document. Setting a new one replaces the old one, and an empty text
 * with no image removes it. The state can be read and restored through editor.getData('watermark')
 * and stays in step after undo, redo and setHTML().
 *
 * Options:
 *   text: ''             initial text; leave empty so the plugin starts without a mark
 *   color: '#111111'     CSS colour of the text
 *   size: 72             font size in pixels
 *   angle: -30           rotation in degrees (-90 to 90)
 *   opacity: 0.14        opacity of the whole mark (0.03 to 0.8)
 *   repeat: false        repeat the mark in a 3x3 grid across the page
 *   image: null          optional logo URL or data:image URL
 *
 * Public API (editor.getPlugin('watermark')):
 *   set(text, opts?)     adds or replaces the watermark; empty text with no image removes it;
 *                        opts: { color, size, angle, opacity, repeat, image }; returns the state
 *   get()                the current state or null:
 *                        { text, color, size, angle, opacity, repeat, image }
 *   clear()              removes the watermark
 */
(function (AuroraDocs) {
  'use strict';

  var MAX_IMAGE_BYTES = 2 * 1024 * 1024;
  // A 2 MB file becomes about 2.67 MB as a base64 data URL, so the stored string has its own limit.
  var MAX_IMAGE_LENGTH = Math.ceil(MAX_IMAGE_BYTES * 4 / 3) + 1024;
  var IMAGE_DATA = /^data:image\/(png|jpe?g|gif|webp);/i;
  var IMAGE_URL = /^(https?:\/\/|\/|\.\/|\.\.\/)/i;

  var strings = {
    en: {
      watermark: 'Watermark',
      watermarkTitle: 'Watermark',
      watermarkText: 'Watermark text',
      watermarkTextHint: 'Leave this empty to remove the watermark. For example: DRAFT or CONFIDENTIAL.',
      watermarkColor: 'Colour',
      watermarkSize: 'Font size (px)',
      watermarkAngle: 'Angle (degrees)',
      watermarkOpacity: 'Opacity',
      watermarkRepeat: 'Repeat across the page',
      watermarkImage: 'Logo image (optional)',
      watermarkImageHint: 'Choose a PNG, JPEG, GIF or WebP image under 2 MB. The logo repeats with the watermark.',
      watermarkImageSet: 'Logo image ready',
      watermarkImageRemove: 'Remove logo',
      watermarkImageTooBig: 'The image is too large. Choose one under 2 MB.',
      watermarkImageBad: 'Choose a PNG, JPEG, GIF or WebP image.',
      watermarkApply: 'Apply watermark',
      watermarkApplied: 'Watermark applied',
      watermarkRemoved: 'Watermark removed',
      watermarkDefault: 'DRAFT'
    },
    de: {
      watermark: 'Wasserzeichen',
      watermarkTitle: 'Wasserzeichen',
      watermarkText: 'Text des Wasserzeichens',
      watermarkTextHint: 'Leer lassen, um das Wasserzeichen zu entfernen. Zum Beispiel: ENTWURF oder VERTRAULICH.',
      watermarkColor: 'Farbe',
      watermarkSize: 'Schriftgröße (px)',
      watermarkAngle: 'Winkel (Grad)',
      watermarkOpacity: 'Deckkraft',
      watermarkRepeat: 'Über die Seite wiederholen',
      watermarkImage: 'Logobild (optional)',
      watermarkImageHint: 'PNG-, JPEG-, GIF- oder WebP-Bild unter 2 MB wählen. Das Logo wird mit dem Wasserzeichen wiederholt.',
      watermarkImageSet: 'Logobild bereit',
      watermarkImageRemove: 'Logo entfernen',
      watermarkImageTooBig: 'Das Bild ist zu groß. Bitte eines unter 2 MB wählen.',
      watermarkImageBad: 'Bitte ein PNG-, JPEG-, GIF- oder WebP-Bild wählen.',
      watermarkApply: 'Wasserzeichen anwenden',
      watermarkApplied: 'Wasserzeichen angewendet',
      watermarkRemoved: 'Wasserzeichen entfernt',
      watermarkDefault: 'ENTWURF'
    }
  };

  function clamp(value, low, high, fallback) {
    var n = Number(value);
    if (!Number.isFinite(n)) n = fallback;
    return Math.max(low, Math.min(high, n));
  }

  function normaliseImage(value) {
    if (value == null) return null;
    var v = String(value).trim();
    if (!v || v.length > MAX_IMAGE_LENGTH) return null;
    if (IMAGE_DATA.test(v)) return v;
    if (!IMAGE_URL.test(v)) return null;
    if (typeof AuroraDocs.isSafeUrl === 'function' && !AuroraDocs.isSafeUrl(v)) return null;
    return v;
  }

  function normaliseColor(value) {
    var raw = String(value == null ? '#111111' : value).trim().slice(0, 40) || '#111111';
    if (typeof document === 'undefined') return raw;
    var probe = document.createElement('span');
    probe.style.color = raw;
    return probe.style.color || raw;
  }

  AuroraDocs.registerPlugin({
    name: 'watermark',
    displayName: 'Watermark',
    strings: strings,

    init: function (ed, options) {
      var cfg = Object.assign({
        text: '', color: '#111111', size: 72, angle: -30,
        opacity: 0.14, repeat: false, image: null
      }, options || {});
      var t = ed.t.bind(ed);

      function normalise(text, opts) {
        var value = AuroraDocs.dialog.clean(text, 80);
        var o = opts && typeof opts === 'object' ? opts : {};
        var image = normaliseImage(o.image);
        if (!value && !image) return null;
        return {
          text: value,
          color: normaliseColor(o.color),
          size: Math.round(clamp(o.size == null ? 72 : o.size, 16, 240, 72)),
          angle: Math.round(clamp(o.angle == null ? -30 : o.angle, -90, 90, -30)),
          opacity: Math.round(clamp(o.opacity == null ? 0.14 : o.opacity, 0.03, 0.8, 0.14) * 100) / 100,
          repeat: !!o.repeat,
          image: image
        };
      }

      function mark() {
        var list = ed.editable.querySelectorAll('.ad-watermark');
        return list.length ? list[0] : null;
      }

      function removeMarks() {
        var list = ed.editable.querySelectorAll('.ad-watermark');
        var removed = list.length > 0;
        for (var i = 0; i < list.length; i++) list[i].remove();
        return removed;
      }

      function addParts(parent, state) {
        if (state.image) {
          parent.appendChild(AuroraDocs.make('img', {
            class: 'ad-watermark-logo', src: state.image, alt: '', 'aria-hidden': 'true'
          }));
        }
        if (state.text) {
          var span = AuroraDocs.make('span', { class: 'ad-watermark-text', text: state.text });
          span.style.fontSize = state.size + 'px';
          span.style.transform = 'rotate(' + state.angle + 'deg)';
          parent.appendChild(span);
        }
      }

      function build(state) {
        var box = AuroraDocs.make('div', {
          class: 'ad-watermark' + (state.repeat ? ' ad-watermark-repeat' : ''),
          contenteditable: 'false',
          'aria-hidden': 'true'
        });
        box.style.color = state.color;
        box.style.opacity = String(state.opacity);
        if (state.repeat) {
          var grid = AuroraDocs.make('div', { class: 'ad-watermark-grid' });
          for (var i = 0; i < 9; i++) {
            var cell = AuroraDocs.make('span', { class: 'ad-watermark-cell' });
            addParts(cell, state);
            grid.appendChild(cell);
          }
          box.appendChild(grid);
        } else {
          addParts(box, state);
        }
        return box;
      }

      function current() {
        var el = mark();
        if (!el) return null;
        var span = el.querySelector('.ad-watermark-text');
        var img = el.querySelector('.ad-watermark-logo');
        var size = span ? parseInt(span.style.fontSize, 10) : 72;
        var match = span ? /rotate\((-?\d+(?:\.\d+)?)deg\)/.exec(span.style.transform || '') : null;
        var opacity = parseFloat(el.style.opacity);
        return {
          text: span ? String(span.textContent || '').trim() : '',
          color: normaliseColor(el.style.color || '#111111'),
          size: isFinite(size) ? size : 72,
          angle: match ? Number(match[1]) : -30,
          opacity: isFinite(opacity) ? opacity : 0.14,
          repeat: el.classList.contains('ad-watermark-repeat'),
          image: img ? normaliseImage(img.getAttribute('src')) : null
        };
      }

      function sameState(a, b) {
        if (!a || !b) return !a && !b;
        return a.text === b.text && a.color === b.color && a.size === b.size
          && a.angle === b.angle && a.opacity === b.opacity && a.repeat === b.repeat
          && a.image === b.image;
      }

      function syncData() {
        var live = current();
        var stored = ed.getData('watermark');
        if (!live) {
          if (stored != null) ed.setData('watermark', null);
          return;
        }
        var state = normalise(live.text, live);
        if (state && !sameState(state, stored)) ed.setData('watermark', state);
      }

      function set(text, opts) {
        var state = normalise(text, opts);
        if (!state) {
          if (!mark()) {
            if (ed.getData('watermark') != null) ed.setData('watermark', null);
            return null;
          }
          if (ed._pushHistory) ed._pushHistory();
          removeMarks();
          ed.setData('watermark', null);
          ed.afterEdit();
          ed.notify(t('watermarkRemoved'), 'ok', 1500);
          return null;
        }
        if (ed._pushHistory) ed._pushHistory();
        removeMarks();
        ed.editable.insertBefore(build(state), ed.editable.firstChild);
        ed.setData('watermark', state);
        ed.afterEdit();
        ed.notify(t('watermarkApplied'), 'ok', 1500);
        return state;
      }

      function clear() { return set(''); }

      var initial = ed.getData('watermark');
      if (initial && typeof initial === 'object' && (initial.text || initial.image)) {
        var stored = normalise(initial.text, initial);
        if (stored && !mark()) ed.editable.insertBefore(build(stored), ed.editable.firstChild);
        if (stored && !sameState(stored, initial)) ed.setData('watermark', stored);
      } else if ((cfg.text || cfg.image) && !mark()) {
        var seeded = normalise(cfg.text, cfg);
        if (seeded && !ed.getData('watermark')) {
          ed.editable.insertBefore(build(seeded), ed.editable.firstChild);
          ed.setData('watermark', seeded);
        }
      }
      if (mark() && ed.getData('watermark') == null) syncData();
      ed.on('change', syncData);
      ed.on('contentload', syncData);
      ed.on('destroy', function () {
        ed.off('change', syncData);
        ed.off('contentload', syncData);
      });

      ed.registerModal('watermark', function (api) {
        var kit = AuroraDocs.dialog;
        var state = current() || normalise(cfg.text, cfg) || {
          text: '', color: normaliseColor(cfg.color), size: cfg.size, angle: cfg.angle,
          opacity: cfg.opacity, repeat: cfg.repeat, image: normaliseImage(cfg.image)
        };
        var text = kit.input('text', state.text || '', { 'aria-label': t('watermarkText'), placeholder: t('watermarkDefault') });
        var hint = kit.hint(t('watermarkTextHint'));
        var color = kit.input('text', state.color, { 'aria-label': t('watermarkColor') });
        var size = kit.input('number', String(state.size), { min: '16', max: '240', 'aria-label': t('watermarkSize') });
        var angle = kit.input('number', String(state.angle), { min: '-90', max: '90', 'aria-label': t('watermarkAngle') });
        var opacity = kit.input('number', String(state.opacity), { min: '0.03', max: '0.8', step: '0.01', 'aria-label': t('watermarkOpacity') });
        var repeat = kit.checkbox(t('watermarkRepeat'), state.repeat);

        var imageData = state.image || '';
        var fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'image/png,image/jpeg,image/gif,image/webp';
        fileInput.setAttribute('aria-label', t('watermarkImage'));
        fileInput.style.maxWidth = '100%';
        fileInput.style.display = 'block';
        var imageNote = kit.hint('');
        var preview = document.createElement('img');
        preview.className = 'ad-watermark-preview';
        preview.alt = '';
        preview.style.display = 'none';
        preview.style.maxWidth = '90px';
        preview.style.maxHeight = '40px';
        preview.style.marginTop = '6px';
        var removeImage = kit.button('secondary', t('watermarkImageRemove'));
        removeImage.style.marginTop = '6px';

        function paintImage() {
          if (imageData) {
            imageNote.textContent = t('watermarkImageSet');
            preview.src = imageData;
            preview.style.display = 'block';
            removeImage.hidden = false;
          } else {
            imageNote.textContent = t('watermarkImageHint');
            preview.removeAttribute('src');
            preview.style.display = 'none';
            removeImage.hidden = true;
          }
        }
        paintImage();

        fileInput.addEventListener('change', function () {
          var file = fileInput.files && fileInput.files[0];
          if (!file) return;
          if (file.size > MAX_IMAGE_BYTES) {
            fileInput.value = '';
            ed.notify(t('watermarkImageTooBig'), 'error');
            return;
          }
          var reader = new FileReader();
          reader.onload = function () {
            var result = String(reader.result || '');
            if (result.length > MAX_IMAGE_LENGTH) {
              fileInput.value = '';
              ed.notify(t('watermarkImageTooBig'), 'error');
              return;
            }
            var next = normaliseImage(result);
            if (!next) {
              ed.notify(t('watermarkImageBad'), 'error');
              return;
            }
            imageData = next;
            paintImage();
          };
          reader.onerror = function () { ed.notify(t('watermarkImageBad'), 'error'); };
          reader.readAsDataURL(file);
        });
        removeImage.addEventListener('click', function () {
          imageData = '';
          fileInput.value = '';
          paintImage();
        });

        api.body.appendChild(kit.field(t('watermarkText'), text));
        api.body.appendChild(hint);
        api.body.appendChild(kit.field(t('watermarkColor'), color));
        api.body.appendChild(kit.field(t('watermarkSize'), size));
        api.body.appendChild(kit.field(t('watermarkAngle'), angle));
        api.body.appendChild(kit.field(t('watermarkOpacity'), opacity));
        api.body.appendChild(repeat.el);
        api.body.appendChild(kit.field(t('watermarkImage'), fileInput));
        api.body.appendChild(imageNote);
        api.body.appendChild(preview);
        api.body.appendChild(removeImage);
        kit.foot(api, t('watermarkApply'), function () {
          api.close();
          set(text.value, {
            color: color.value, size: size.value, angle: angle.value,
            opacity: opacity.value, repeat: repeat.input.checked, image: imageData
          });
        });
        kit.focus(text, true);
      });

      ed.addCommand({
        name: 'watermark', group: 'insert', type: 'button', label: 'watermark', icon: 'print',
        active: function () { return !!mark(); },
        run: function () { ed.openModal('watermark', { title: 'watermarkTitle' }); }
      });

      return { set: set, get: current, clear: clear };
    }
  });
})(window.AuroraDocs);
