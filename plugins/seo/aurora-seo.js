/* Plugin: SEO check. A toolbar button that checks the editor's content against
 * Google's published guidance. It shows a busy overlay while the check runs, locks
 * the editable during that time, then marks each problem in place: an outline and a
 * tinted background coloured by severity. Hovering a marked element shows its
 * description in a small tip beside it. No dialog is opened.
 *
 * Severity: 'error' (red) must be fixed. 'warning' (amber) is a suggestion.
 * The marks are removed when the button is pressed again, and they are never saved:
 * getHTML() returns the content without them.
 *
 * Checks (guidance from Google Search Central):
 *   - H1 use: with warnH1 on, flags an H1 in the editor (your CMS adds the page H1)
 *   - heading order: no level skipped, such as H2 straight to H4
 *   - a descriptive first heading, not a vague word such as "Home"
 *   - images have alt text that describes the image (not missing, a file name or repeated keywords)
 *   - links have descriptive text (not empty or "click here")
 *   - content length (minWords) and paragraph length
 *
 * Options:
 *   warnH1: false  flag an H1 in the editor (default off)
 *   checks: {}     turn individual checks off, for example {headingOrder: false}
 *   minWords: 300  content below this many words gets a notice (0 turns it off)
 *   onReport: fn(report)  called with the report after each check
 *
 * Also exposes api.run() (checks now and returns the report), api.clear(),
 * api.visible(), api.setVisible(on) and api.setOption(name, value).
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      seo: 'SEO check',
      seoChecking: 'Checking content…',
      seoClear: 'Clear SEO marks',
      seoNone: 'No SEO problems found.',
      seoErrorTag: 'Fix',
      seoWarningTag: 'Suggestion',
      seoH1Used: 'This content has an H1 heading. Your CMS adds the page H1, so use H2 or lower here.',
      seoHeadingSkip: 'The heading level jumps from H{from} to H{to}. Use the levels in order.',
      seoHeadingVague: 'This first heading is vague. Use a descriptive title.',
      seoImgNoAlt: 'This image has no alt text. Describe what it shows.',
      seoImgFileName: 'This alt text looks like a file name. Describe the image instead.',
      seoImgStuffed: 'This alt text repeats words. Describe the image in plain words.',
      seoLinkEmpty: 'This link has no text. Add text that says where it goes.',
      seoLinkVague: 'This link says "{text}". Use text that describes where it goes.',
      seoShort: 'The content is {n} words. Consider adding more useful detail.',
      seoLongPara: 'This paragraph has {n} words. Shorter paragraphs are easier to read.'
    },
    de: {
      seo: 'SEO-Prüfung',
      seoChecking: 'Inhalt wird geprüft…',
      seoClear: 'SEO-Markierungen entfernen',
      seoNone: 'Keine SEO-Probleme gefunden.',
      seoErrorTag: 'Beheben',
      seoWarningTag: 'Hinweis',
      seoH1Used: 'Dieser Inhalt hat eine H1-Überschrift. Ihr CMS setzt die Seiten-H1, daher hier H2 oder niedriger verwenden.',
      seoHeadingSkip: 'Die Überschriftenebene springt von H{from} auf H{to}. Nutzen Sie die Ebenen in Reihenfolge.',
      seoHeadingVague: 'Diese erste Überschrift ist unklar. Verwenden Sie einen aussagekräftigen Titel.',
      seoImgNoAlt: 'Dieses Bild hat keinen Alternativtext. Beschreiben Sie, was es zeigt.',
      seoImgFileName: 'Dieser Alternativtext sieht aus wie ein Dateiname. Beschreiben Sie das Bild stattdessen.',
      seoImgStuffed: 'Dieser Alternativtext wiederholt Wörter. Beschreiben Sie das Bild in einfachen Worten.',
      seoLinkEmpty: 'Dieser Link hat keinen Text. Fügen Sie einen Text hinzu, der das Ziel beschreibt.',
      seoLinkVague: 'Dieser Link sagt „{text}“. Verwenden Sie einen Text, der das Ziel beschreibt.',
      seoShort: 'Der Inhalt hat {n} Wörter. Ergänzen Sie nützliche Details.',
      seoLongPara: 'Dieser Absatz hat {n} Wörter. Kürzere Absätze sind leichter zu lesen.'
    }
  };

  // Phrases Google advises against for link text, compared in lower case.
  var VAGUE_LINKS = ['click here', 'here', 'read more', 'learn more', 'more', 'this', 'link', 'more info', 'details'];
  // Vague first headings. Google advises a descriptive title over words like these.
  var VAGUE_HEADINGS = ['home', 'welcome', 'untitled', 'new page', 'profile', 'page', 'title', 'heading', 'start'];

  // Marker attributes the plugin adds to the content while marks are shown. They are
  // removed on clear and are never part of the saved HTML.
  var ATTR_SEVERITY = 'data-aurora-seo';
  var ATTR_MESSAGE = 'data-aurora-seo-msg';

  function words(text) {
    var t = String(text || '').trim();
    return t ? t.split(/\s+/).length : 0;
  }

  AuroraDocs.registerPlugin({
    name: 'seo',
    displayName: 'SEO check',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ warnH1: false, checks: {}, minWords: 300, onReport: null }, opts || {});
      var visible = true;     // whether the marks are shown
      var marked = [];        // elements currently carrying a mark
      var checking = false;
      var overlay = null;     // the busy overlay, while a check runs

      function on(name) { return cfg.checks[name] !== false; }

      // Collect the problems in the editor's current content. Returns findings with
      // {level, message, el}; the content itself is not changed here.
      function analyse() {
        var root = ed.editable;
        var findings = [];
        function add(level, message, el) { findings.push({ level: level, message: message, el: el || null }); }

        // H1 use. The editor never requires an H1; with warnH1 on, an H1 is flagged.
        var h1s = root.querySelectorAll('h1');
        if (on('h1') && cfg.warnH1 && h1s.length > 0) add('warning', ed.t('seoH1Used'), h1s[0]);

        // Heading order: a level must be at most one more than the level before it.
        if (on('headingOrder')) {
          var prev = 0;
          var heads = root.querySelectorAll('h1,h2,h3,h4,h5,h6');
          for (var i = 0; i < heads.length; i++) {
            var lvl = parseInt(heads[i].nodeName.charAt(1), 10);
            if (prev && lvl > prev + 1) add('warning', ed.t('seoHeadingSkip', { from: prev, to: lvl }), heads[i]);
            prev = lvl;
          }
        }

        // The first heading should be descriptive.
        if (on('headingText')) {
          var first = root.querySelector('h1, h2');
          if (first) {
            var ft = first.textContent.trim().toLowerCase().replace(/[.:!]+$/, '');
            if (VAGUE_HEADINGS.indexOf(ft) >= 0) add('warning', ed.t('seoHeadingVague'), first);
          }
        }

        // Images need alt text that describes them.
        if (on('images')) {
          var imgs = root.querySelectorAll('img');
          for (var j = 0; j < imgs.length; j++) {
            var alt = (imgs[j].getAttribute('alt') || '').trim();
            if (!alt) add('error', ed.t('seoImgNoAlt'), imgs[j]);
            else if (/\.(jpe?g|png|gif|svg|webp|avif)$/i.test(alt) || /^(img|image|photo|pic|dsc)[-_ ]?\d*$/i.test(alt)) add('warning', ed.t('seoImgFileName'), imgs[j]);
            else {
              // A word repeated in a long alt text suggests keyword stuffing.
              var ws = alt.toLowerCase().split(/\W+/).filter(Boolean);
              var seen = {}, dup = false;
              for (var k = 0; k < ws.length; k++) { if (ws[k].length > 3) { if (seen[ws[k]]) dup = true; seen[ws[k]] = true; } }
              if (dup) add('warning', ed.t('seoImgStuffed'), imgs[j]);
            }
          }
        }

        // Links need text that says where they go.
        if (on('links')) {
          var links = root.querySelectorAll('a[href]');
          for (var m = 0; m < links.length; m++) {
            var lt = links[m].textContent.replace(/\s+/g, ' ').trim();
            if (!lt && !links[m].querySelector('img[alt]')) add('error', ed.t('seoLinkEmpty'), links[m]);
            else if (VAGUE_LINKS.indexOf(lt.toLowerCase().replace(/[.!:]+$/, '')) >= 0) add('warning', ed.t('seoLinkVague', { text: lt }), links[m]);
          }
        }

        // Length. A very short page is a weak signal; very long paragraphs are hard to read.
        var total = words(root.textContent);
        if (on('length') && cfg.minWords > 0 && total > 0 && total < cfg.minWords) add('warning', ed.t('seoShort', { n: total }), null);
        if (on('readability')) {
          var ps = root.querySelectorAll('p');
          for (var q = 0; q < ps.length; q++) {
            var pw = words(ps[q].textContent);
            if (pw > 120) add('warning', ed.t('seoLongPara', { n: pw }), ps[q]);
          }
        }

        var report = {
          errors: findings.filter(function (f) { return f.level === 'error'; }),
          warnings: findings.filter(function (f) { return f.level === 'warning'; }),
          words: total,
          h1Count: h1s.length
        };
        return report;
      }

      // Mark each finding's element with its severity and message. Findings with no
      // element (for example, a short-content notice) are not marked in place.
      function mark(report) {
        clear();
        report.errors.concat(report.warnings).forEach(function (f) {
          if (!f.el || !f.el.setAttribute) return;
          // A severity is kept at its highest level: an error wins over a warning on the same element.
          var prior = f.el.getAttribute(ATTR_SEVERITY);
          if (prior === 'error' && f.level === 'warning') { f.el.setAttribute(ATTR_MESSAGE, f.el.getAttribute(ATTR_MESSAGE) + ' ' + f.message); return; }
          f.el.setAttribute(ATTR_SEVERITY, f.level);
          f.el.setAttribute(ATTR_MESSAGE, f.message);
          if (marked.indexOf(f.el) < 0) marked.push(f.el);
        });
        ed.editable.classList.toggle('aurora-seo-on', visible);
      }

      // Remove every mark. Called before a new check and when the marks are cleared.
      function clear() {
        hideTip();
        marked.forEach(function (el) {
          el.removeAttribute(ATTR_SEVERITY);
          el.removeAttribute(ATTR_MESSAGE);
        });
        marked = [];
        // Turn the editor's marks-on state off too, so visible() and the styling agree after clear().
        ed.editable.classList.remove('aurora-seo-on');
        // Also sweep the content, in case an element was replaced since it was marked.
        var stray = ed.editable.querySelectorAll('[' + ATTR_SEVERITY + '], [' + ATTR_MESSAGE + ']');
        for (var i = 0; i < stray.length; i++) { stray[i].removeAttribute(ATTR_SEVERITY); stray[i].removeAttribute(ATTR_MESSAGE); }
      }

      // Hover tip. A single tip element is reused. It is placed beside the marked element,
      // at its right edge when there is room and its left edge otherwise, so it never covers
      // the text being described. It is shown on hover or keyboard focus and removed on leave.
      var tip = null;
      function showTip(el) {
        if (!visible || !el || !el.getAttribute) return;
        var sev = el.getAttribute(ATTR_SEVERITY);
        var msg = el.getAttribute(ATTR_MESSAGE);
        if (!sev || !msg) return;
        if (!tip) {
          tip = AuroraDocs.make('div', { class: 'aurora-seo-tip', role: 'tooltip' });
          ed.root.appendChild(tip);
        }
        tip.className = 'aurora-seo-tip is-' + sev;
        tip.textContent = '';
        tip.appendChild(AuroraDocs.make('strong', { text: ed.t(sev === 'error' ? 'seoErrorTag' : 'seoWarningTag') }));
        tip.appendChild(document.createTextNode(msg));
        tip.style.display = 'block';
        var rr = ed.root.getBoundingClientRect();
        var er = el.getBoundingClientRect();
        var tw = tip.offsetWidth, th = tip.offsetHeight;
        var left = er.right - rr.left + 8;
        if (left + tw > rr.width - 4) left = Math.max(4, er.left - rr.left - tw - 8);
        var top = Math.max(4, er.top - rr.top);
        if (top + th > rr.height - 4) top = Math.max(4, rr.height - th - 4);
        tip.style.left = left + 'px';
        tip.style.top = top + 'px';
      }
      function hideTip() { if (tip) tip.style.display = 'none'; }

      // Listen on the editable so the handlers survive re-marking. Hover and focus both
      // find the nearest marked element.
      function markedTarget(e) {
        var t = e.target;
        return t && t.closest ? t.closest('[' + ATTR_SEVERITY + ']') : null;
      }
      ed.editable.addEventListener('mouseover', function (e) {
        var el = markedTarget(e);
        if (el) showTip(el); else hideTip();
      });
      ed.editable.addEventListener('mouseleave', hideTip);
      ed.editable.addEventListener('focusin', function (e) {
        var el = markedTarget(e);
        if (el) showTip(el);
      });
      ed.editable.addEventListener('focusout', hideTip);

      // The busy overlay sits over the editor and blocks typing while a check runs.
      function showBusy() {
        if (overlay) return;
        overlay = AuroraDocs.make('div', { class: 'aurora-seo-busy', role: 'status', 'aria-live': 'polite' });
        overlay.appendChild(AuroraDocs.make('span', { class: 'aurora-seo-spinner', 'aria-hidden': 'true' }));
        overlay.appendChild(AuroraDocs.make('span', { class: 'aurora-seo-busy-text', text: ed.t('seoChecking') }));
        ed.root.appendChild(overlay);
        ed.editable.setAttribute('contenteditable', 'false');
        ed.editable.setAttribute('aria-busy', 'true');
      }

      function hideBusy() {
        if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
        overlay = null;
        if (!ed._destroyed) {
          ed.editable.setAttribute('contenteditable', 'true');
          ed.editable.removeAttribute('aria-busy');
          // The toolbar button had focus, and the overlay took it away. Return focus to the
          // editable so the user can keep typing without clicking back in.
          if (ed.editable.focus) ed.editable.focus({ preventScroll: true });
        }
      }

      // Run a check: show the overlay, let it paint, analyse, mark, then remove the overlay.
      // The check runs after a frame so the spinner is visible before the work starts.
      // The overlay stays up for at least MIN_BUSY_MS so a fast check still shows its spinner;
      // otherwise a check that finishes within a frame would flash and disappear unseen.
      var MIN_BUSY_MS = 350;
      function run() {
        if (checking) return null;
        checking = true;
        var shownAt = Date.now();
        showBusy();
        var done = null;
        var p = new Promise(function (resolve) { done = resolve; });
        // Wait two frames so the overlay has painted before the analysis blocks the page.
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            var report;
            try {
              report = analyse();
              mark(report);
              if (typeof cfg.onReport === 'function') cfg.onReport.call(ed, report);
            } catch (err) {
              report = { errors: [], warnings: [], words: 0, h1Count: 0, failed: true };
            }
            // Hold the overlay until the minimum time has passed, then remove it and unlock.
            var wait = Math.max(0, MIN_BUSY_MS - (Date.now() - shownAt));
            setTimeout(function () {
              hideBusy();
              checking = false;
              done(report);
            }, wait);
          });
        });
        return p;
      }

      // The toolbar button runs a check when pressed; pressing it again clears the marks.
      ed.addCommand({
        name: 'seo', group: 'view', type: 'button', label: 'seo',
        run: function () {
          // Decide from the DOM, not from the marked list: replacing the content removes the
          // marks but leaves stale entries in the list, which would make the next press clear.
          if (ed.editable.querySelector('[' + ATTR_SEVERITY + ']')) { clear(); return; }
          run();
        }
      });

      return {
        run: function () { return run(); },
        clear: function () { clear(); return this; },
        visible: function () { return visible; },
        setVisible: function (on) {
          visible = !!on;
          ed.editable.classList.toggle('aurora-seo-on', visible);
          return this;
        },
        setOption: function (name, value) { cfg[name] = value; return this; }
      };
    },
    destroy: function () { /* the button and marks are removed with the editor */ }
  });
})(window.AuroraDocs);
