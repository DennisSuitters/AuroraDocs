/* Plugin: watermark. Adds a text watermark such as DRAFT over the editor and the saved document.
 * The mark is a script-free element at the top of the document; load
 * plugins/watermark/aurora-watermark.css where a saved page is shown outside the editor.
 *
 * Saved markup:
 *   <div class="ad-watermark" contenteditable="false" aria-hidden="true" style="color:#111111">
 *     <span class="ad-watermark-text" style="font-size:72px;transform:rotate(-30deg)">DRAFT</span>
 *   </div>
 *
 * One watermark is kept per document. Setting a new one replaces the old one, and an empty text
 * removes it. The state can be read and restored through editor.getData('watermark').
 *
 * Options:
 *   text: ''             initial text; leave empty so the plugin starts without a mark
 *   color: '#111111'     CSS colour of the text
 *   size: 72             font size in pixels
 *   angle: -30           rotation in degrees (-90 to 90)
 *
 * Public API (editor.getPlugin('watermark')):
 *   set(text, opts?)     adds or replaces the watermark; empty text removes it; returns the state
 *   get()                the current state or null: { text, color, size, angle }
 *   clear()              removes the watermark
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      watermark: 'Watermark',
      watermarkTitle: 'Watermark',
      watermarkText: 'Watermark text',
      watermarkTextHint: 'Leave this empty to remove the watermark. For example: DRAFT or CONFIDENTIAL.',
      watermarkColor: 'Colour',
      watermarkSize: 'Font size (px)',
      watermarkAngle: 'Angle (degrees)',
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

  AuroraDocs.registerPlugin({
    name: 'watermark',
    displayName: 'Watermark',
    strings: strings,

    init: function (ed, options) {
      var cfg = Object.assign({ text: '', color: '#111111', size: 72, angle: -30 }, options || {});
      var t = ed.t.bind(ed);

      function normalise(text, opts) {
        var value = AuroraDocs.dialog.clean(text, 80);
        if (!value) return null;
        var o = opts && typeof opts === 'object' ? opts : {};
        return {
          text: value,
          color: String(o.color == null ? '#111111' : o.color).trim().slice(0, 40) || '#111111',
          size: Math.round(clamp(o.size == null ? 72 : o.size, 16, 240, 72)),
          angle: Math.round(clamp(o.angle == null ? -30 : o.angle, -90, 90, -30))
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

      function build(state) {
        var box = document.createElement('div');
        box.className = 'ad-watermark';
        box.setAttribute('contenteditable', 'false');
        box.setAttribute('aria-hidden', 'true');
        box.style.color = state.color;
        var span = document.createElement('span');
        span.className = 'ad-watermark-text';
        span.textContent = state.text;
        span.style.fontSize = state.size + 'px';
        span.style.transform = 'rotate(' + state.angle + 'deg)';
        box.appendChild(span);
        return box;
      }

      function current() {
        var el = mark();
        if (!el) return null;
        var span = el.querySelector('.ad-watermark-text') || el;
        var size = parseInt(span.style.fontSize, 10);
        var match = /rotate\((-?\d+(?:\.\d+)?)deg\)/.exec(span.style.transform || '');
        return {
          text: String(span.textContent || '').trim(),
          color: el.style.color || '#111111',
          size: isFinite(size) ? size : 72,
          angle: match ? Number(match[1]) : -30
        };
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
      if (initial && typeof initial === 'object' && initial.text) {
        var stored = normalise(initial.text, initial);
        if (stored && !mark()) ed.editable.insertBefore(build(stored), ed.editable.firstChild);
      } else if (cfg.text && !mark()) {
        var seeded = normalise(cfg.text, cfg);
        if (seeded && !ed.getData('watermark')) {
          ed.editable.insertBefore(build(seeded), ed.editable.firstChild);
          ed.setData('watermark', seeded);
        }
      }

      ed.registerModal('watermark', function (api) {
        var kit = AuroraDocs.dialog;
        var state = current() || normalise(cfg.text, cfg) || { text: '', color: cfg.color, size: cfg.size, angle: cfg.angle };
        var text = kit.input('text', state.text, { 'aria-label': t('watermarkText'), placeholder: t('watermarkDefault') });
        var hint = kit.hint(t('watermarkTextHint'));
        var color = kit.input('text', state.color, { 'aria-label': t('watermarkColor') });
        var size = kit.input('number', String(state.size), { min: '16', max: '240', 'aria-label': t('watermarkSize') });
        var angle = kit.input('number', String(state.angle), { min: '-90', max: '90', 'aria-label': t('watermarkAngle') });
        api.body.appendChild(kit.field(t('watermarkText'), text));
        api.body.appendChild(hint);
        api.body.appendChild(kit.field(t('watermarkColor'), color));
        api.body.appendChild(kit.field(t('watermarkSize'), size));
        api.body.appendChild(kit.field(t('watermarkAngle'), angle));
        kit.foot(api, t('watermarkApply'), function () {
          api.close();
          set(text.value, { color: color.value, size: size.value, angle: angle.value });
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
