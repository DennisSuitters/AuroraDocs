/* Plugin: character or word limit. Caps how long the document may be and shows
 * the count against the limit. Input that would go over the limit is refused
 * and the user is told why, so the editor never holds more than the cap.
 *
 * Options:
 *   mode: 'characters' | 'words'   what to count (default 'characters')
 *   max: 500                       the limit
 *   warnAt: 0.9                    show a warning at this fraction of the limit
 *   onLimit: fn(stats)             called when input is refused
 * Also exposes api.count(), api.remaining(), api.max().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { limitChars: 'Characters', limitWords: 'Words', limitOf: '{count} of {max} {unit}',
          limitReached: 'Limit reached: the document is at {max} {unit}.' },
    de: {
      limitChars: 'Zeichen',
      limitWords: 'Wörter',
      limitOf: '{count} von {max} {unit}',
      limitReached: 'Grenze erreicht: Das Dokument hat {max} {unit}.'
    }
  };

  function countOf(ed, mode) {
    // Count the characters in the content, not the layout: innerText adds line breaks
    // between blocks that the user never typed. Code view has no contenteditable, so it
    // falls back to the source text.
    var text = ed.mode === 'code' ? ed.getText() : ed.editable.textContent;
    text = text.replace(/\u200B/g, '');
    if (mode === 'words') {
      var t = text.trim();
      return t ? t.split(/\s+/).length : 0;
    }
    return text.length;
  }

  AuroraDocs.registerPlugin({
    name: 'limit',
    displayName: 'Character limit',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ mode: 'characters', max: 500, warnAt: 0.9, onLimit: null }, opts || {});
      var unit = cfg.mode === 'words' ? ed.t('limitWords') : ed.t('limitChars');

      var el = document.createElement('span');
      el.className = 'aurora-limit';
      el.setAttribute('aria-live', 'off');
      ed.statusExtra.parentNode.insertBefore(el, ed.statusExtra);

      var warned = false;

      function current() { return countOf(ed, cfg.mode); }

      function paint() {
        var n = current();
        var text = ed.t('limitOf', { count: n, max: cfg.max, unit: unit });
        el.textContent = text + ' · ';
        var atWarn = n >= cfg.max * cfg.warnAt && n < cfg.max;
        el.classList.toggle('is-warning', atWarn);
        el.classList.toggle('is-full', n >= cfg.max);
        // The counter is aria-live off because it changes on every keystroke. Announce the warning
        // threshold once instead, through the editor's polite status slot.
        if (atWarn && !warned) { warned = true; ed.notify(text, 'info'); }
        else if (!atWarn) warned = false;
      }

      function selectedLength() {
        var sel = window.getSelection && window.getSelection();
        if (!sel || sel.isCollapsed || !ed.editable.contains(sel.anchorNode)) return 0;
        var t = sel.toString();
        return cfg.mode === 'words' ? (t.trim() ? t.trim().split(/\s+/).length : 0) : t.length;
      }

      // Refuse an edit that would go over the limit. Checked on beforeinput for typing
      // and on paste, so the document never exceeds the cap.
      function wouldExceed(extra) {
        return current() + extra > cfg.max;
      }

      ed.editable.addEventListener('beforeinput', function (e) {
        if (!e.data && e.inputType !== 'insertFromPaste' && e.inputType !== 'insertFromDrop') return;
        var added = e.data ? (cfg.mode === 'words' ? 1 : e.data.length) : 0;
        // Typing over a selection replaces it, so only the net growth counts against the limit.
        var replaced = selectedLength();
        if (added && wouldExceed(Math.max(0, added - replaced))) {
          e.preventDefault();
          refuse();
        }
      });

      // Paste goes through the editor's paste pipeline, which inserts the text unless a
      // handler returns true. Returning true here refuses an over-limit paste before insertion.
      ed.addPasteHandler(function (ctx) {
        var clip = ctx.text || '';
        if (!clip) return false;
        var added = cfg.mode === 'words' ? clip.trim().split(/\s+/).filter(Boolean).length : clip.length;
        if (wouldExceed(Math.max(0, added - selectedLength()))) {
          refuse();
          return true;
        }
        return false;
      });

      function refuse() {
        var stats = { count: current(), max: cfg.max, mode: cfg.mode };
        ed.notify(ed.t('limitReached', { max: cfg.max, unit: unit }), 'error');
        if (typeof cfg.onLimit === 'function') cfg.onLimit.call(ed, stats);
        ed.emit('limit', stats);
      }

      ed.on('change', paint);
      ed.on('ready', paint);
      paint();

      return {
        count: current,
        remaining: function () { return Math.max(0, cfg.max - current()); },
        max: function () { return cfg.max; }
      };
    },
    destroy: function () { /* the status element is removed with the editor */ }
  });
})(window.AuroraDocs);
