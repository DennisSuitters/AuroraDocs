/* AuroraDocs — built-in word count.
 *
 * Shows "Words: n · Characters: n" in the right status slot, with the selected word count
 * appended while a selection is inside the editing area.
 *
 * Option:
 *   wordcount: { enabled: true, chars: true, selection: true, onCount: null }
 *     enabled    false hides the counter entirely
 *     chars      false shows words only
 *     selection  false never appends the selected count
 *     onCount    function(stats) called after every count
 *
 * Public methods: wordCount() returns { words, characters, selectedWords }; refreshWordCount().
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;

  function stats(ed) {
    var text = ed.getText().replace(/\u200B/g, '');
    var trimmed = text.trim();
    var words = trimmed ? trimmed.split(/\s+/).length : 0;
    var chars = text.replace(/\s/g, '').length;
    var sel = window.getSelection();
    var selWords = 0;
    if (sel && sel.rangeCount && !sel.isCollapsed && ed.editable.contains(sel.anchorNode)) {
      var st = sel.toString().trim();
      selWords = st ? st.split(/\s+/).length : 0;
    }
    return { words: words, characters: chars, selectedWords: selWords };
  }

  P._initWordCount = function () {
    var ed = this;
    var cfg = Object.assign({ enabled: true, chars: true, selection: true, onCount: null }, this.options.wordcount || {});
    var on = cfg.enabled !== false;
    var el = document.createElement('span');
    el.className = 'aurora-wordcount';
    el.setAttribute('aria-live', 'off');
    el.hidden = !on;
    ed.statusExtra.parentNode.insertBefore(el, ed.statusExtra);

    function update() {
      if (!on) return;
      var s = stats(ed);
      var text = cfg.chars
        ? ed.t('wordCount', { words: s.words, chars: s.characters })
        : ed.t('words') + ': ' + s.words;
      if (cfg.selection && s.selectedWords) text += ' · ' + ed.t('selected') + ': ' + s.selectedWords;
      el.textContent = text + ' · ';
      if (typeof cfg.onCount === 'function') cfg.onCount.call(ed, s);
      ed.emit('wordcount', s);
    }

    ed.on('change', update);
    ed.on('ready', update);
    document.addEventListener('selectionchange', update);
    ed.on('destroy', function () { document.removeEventListener('selectionchange', update); });
    update();

    this._wordcount = {
      stats: function () { return stats(ed); },
      refresh: update,
      enabled: function () { return on; },
      setEnabled: function (value) {
        on = !!value;
        el.hidden = !on;
        if (on) update();
        return on;
      }
    };
  };

  /** Current counts: words, characters without spaces, and words in the selection. */
  P.wordCount = function () {
    return this._wordcount ? this._wordcount.stats() : stats(this);
  };

  /** Recomputes the status counter now; a no-op when the counter is off. */
  P.refreshWordCount = function () {
    if (this._wordcount) this._wordcount.refresh();
    return this;
  };
})(window.AuroraDocs);
