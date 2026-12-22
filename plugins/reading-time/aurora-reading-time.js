/* Plugin: reading time. Shows a small reading-time badge under the editor, and gives the estimate
 * through a small API. The badge is editor chrome: it is never inserted into the saved HTML.
 *
 * Options:
 *   wordsPerMinute: 200   reading speed used for the estimate
 *   stopAt: null          CSS selector; counting stops after the first matching element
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
      readingSummary: 'Reading time: {minutes} min · {words} words',
      readingSummaryOne: 'Reading time: {minutes} min · {words} word'
    },
    de: {
      readingTime: 'Lesezeit',
      readingEmpty: 'Lesezeit: noch kein Text',
      readingSummary: 'Lesezeit: {minutes} Min. · {words} Wörter',
      readingSummaryOne: 'Lesezeit: {minutes} Min. · {words} Wort'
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
      var stopAt = options && typeof options.stopAt === 'string' ? options.stopAt.trim() : '';
      var t = ed.t.bind(ed);
      var badge = null;
      var listening = false;
      var timer = null;

      function matchesStop(el) {
        if (!stopAt || !el || el.nodeType !== 1) return false;
        try { return !!el.matches && el.matches(stopAt); } catch (e) { return false; }
      }

      function skippedNode(el) {
        if (!el || el.nodeType !== 1) return false;
        var name = el.nodeName;
        if (name === 'SCRIPT' || name === 'STYLE') return true;
        if (el.classList && el.classList.contains('ad-watermark')) return true;
        try { return !!(el.matches && el.matches('[data-aurora-ui]')); } catch (e) { return false; }
      }

      function walk(node, out) {
        if (!node) return true;
        if (node.nodeType === 3) {
          out.push(node.nodeValue || '');
          return true;
        }
        if (node.nodeType !== 1) return true;
        if (skippedNode(node)) return true;
        if (node.nodeName === 'BR') {
          out.push('\n');
          return true;
        }
        if (matchesStop(node)) return false;
        var child = node.firstChild;
        while (child) {
          if (!walk(child, out)) return false;
          child = child.nextSibling;
        }
        if (BLOCKS.test(node.nodeName)) out.push(' ');
        return true;
      }

      function text() {
        var parts = [];
        walk(ed.editable, parts);
        return parts.join('');
      }

      function stats() {
        var raw = text();
        var words = countWords(raw);
        var seconds = words ? Math.max(1, Math.ceil(words / wpm * 60)) : 0;
        var minutes = seconds ? Math.max(1, Math.ceil(seconds / 60)) : 0;
        return { words: words, characters: raw.replace(/\s/g, '').length, minutes: minutes, seconds: seconds };
      }

      function clearTimer() {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
      }

      function refresh() {
        clearTimer();
        if (!badge) return;
        var value = stats();
        badge.textContent = value.words
          ? t(value.words === 1 ? 'readingSummaryOne' : 'readingSummary',
            { minutes: value.minutes, words: value.words })
          : t('readingEmpty');
      }

      function onChange() {
        if (!badge || timer) return;
        timer = setTimeout(function () {
          timer = null;
          if (badge) refresh();
        }, 150);
      }

      function onLoad() {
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
          ed.on('contentload', onLoad);
        }
        return api;
      }

      function hide() {
        clearTimer();
        if (badge) badge.remove();
        badge = null;
        if (listening) {
          listening = false;
          ed.off('change', onChange);
          ed.off('contentload', onLoad);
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
