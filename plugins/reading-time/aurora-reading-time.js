/* Plugin: reading time. Shows a small reading-time badge under the editor, and gives the estimate
 * through a small API. The badge is editor chrome: it is never inserted into the saved HTML.
 *
 * Options:
 *   wordsPerMinute: 200   reading speed used for the estimate
 *
 * Public API (editor.getPlugin('reading-time')):
 *   stats()         { words, characters, minutes, seconds } for the current document
 *   show()          shows the badge and keeps it up to date; returns the API
 *   hide()          removes the badge
 *   toggle()        shows or hides the badge; returns true when visible
 *   visible()       true while the badge is shown
 *   refresh()       updates the badge text now
 */
(function (AuroraDocs) {
  'use strict';

  var CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff]/g;
  var BLOCKS = /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DD|DIV|DL|DT|FIGCAPTION|FIGURE|FOOTER|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|TABLE|TBODY|TD|TFOOT|TH|THEAD|TR|UL)$/;

  var strings = {
    en: {
      readingTime: 'Reading time',
      readingEmpty: 'Reading time: no text yet',
      readingSummary: 'Reading time: {minutes} min · {words} words'
    },
    de: {
      readingTime: 'Lesezeit',
      readingEmpty: 'Lesezeit: noch kein Text',
      readingSummary: 'Lesezeit: {minutes} Min. · {words} Wörter'
    }
  };

  function countWords(text) {
    var value = String(text || '').trim();
    if (!value) return 0;
    var cjk = (value.match(CJK) || []).length;
    var rest = value.replace(CJK, ' ');
    var words;
    if (typeof RegExp.prototype.unicode !== 'undefined') {
      try {
        words = (rest.match(/[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu) || []).length;
      } catch (e) {
        words = (rest.match(/[A-Za-z0-9\u00C0-\u024F][A-Za-z0-9\u00C0-\u024F'’\-]*/g) || []).length;
      }
    } else {
      words = (rest.match(/[A-Za-z0-9\u00C0-\u024F][A-Za-z0-9\u00C0-\u024F'’\-]*/g) || []).length;
    }
    return cjk + words;
  }

  AuroraDocs.registerPlugin({
    name: 'reading-time',
    displayName: 'Reading time',
    strings: strings,

    init: function (ed, options) {
      var wpm = Number(options && options.wordsPerMinute != null ? options.wordsPerMinute : 200);
      if (!Number.isFinite(wpm) || wpm <= 0) wpm = 200;
      var t = ed.t.bind(ed);
      var badge = null;
      var listening = false;

      function text() {
        var copy = ed.editable.cloneNode(true);
        Array.prototype.forEach.call(copy.querySelectorAll('.ad-watermark,script,style,[data-aurora-ui]'), function (el) {
          el.remove();
        });
        Array.prototype.forEach.call(copy.querySelectorAll('br'), function (br) {
          br.parentNode.replaceChild(document.createTextNode('\n'), br);
        });
        Array.prototype.forEach.call(copy.querySelectorAll('*'), function (el) {
          if (BLOCKS.test(el.nodeName)) el.appendChild(document.createTextNode(' '));
        });
        return copy.textContent || '';
      }

      function stats() {
        var raw = text();
        var words = countWords(raw);
        var seconds = words ? Math.max(1, Math.ceil(words / wpm * 60)) : 0;
        var minutes = seconds ? Math.max(1, Math.ceil(seconds / 60)) : 0;
        return { words: words, characters: raw.replace(/\s/g, '').length, minutes: minutes, seconds: seconds };
      }

      function refresh() {
        if (!badge) return;
        var value = stats();
        badge.textContent = value.words
          ? t('readingSummary', { minutes: value.minutes, words: value.words })
          : t('readingEmpty');
      }

      function onChange() {
        if (badge) refresh();
      }

      function show() {
        if (!badge) {
          badge = document.createElement('div');
          badge.className = 'ad-reading-time';
          badge.setAttribute('style', 'padding:6px 12px;font-size:12px;color:#555555;text-align:right;border:1px solid #e3e6ea;background-color:#ffffff;');
          badge.setAttribute('role', 'status');
          refresh();
          ed.root.appendChild(badge);
        }
        if (!listening) {
          listening = true;
          ed.on('change', onChange);
          ed.on('contentload', onChange);
        }
        return api;
      }

      function hide() {
        if (badge) badge.remove();
        badge = null;
        if (listening) {
          listening = false;
          ed.off('change', onChange);
          ed.off('contentload', onChange);
        }
        return api;
      }

      function toggle() {
        if (badge) { hide(); return false; }
        show();
        return true;
      }

      ed.addCommand({
        name: 'readingTime', group: 'view', type: 'button', label: 'readingTime', icon: 'word-count', plainSafe: true,
        active: function () { return !!badge; },
        run: function () { toggle(); }
      });

      ed.on('destroy', hide);

      var api = {
        stats: stats,
        show: show,
        hide: hide,
        toggle: toggle,
        visible: function () { return !!badge; },
        refresh: refresh
      };
      return api;
    }
  });
})(window.AuroraDocs);
