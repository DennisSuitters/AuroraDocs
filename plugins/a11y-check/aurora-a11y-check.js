/* Plugin: accessibility checker. A toolbar button that checks the content for common
 * accessibility problems a writer can fix, and marks each one in place (the same way the
 * SEO and link checks mark theirs). It does not open a dialog, and the marks are never saved.
 *
 * Checks (based on WCAG 2.2 success criteria, see the README):
 *   - images without alt text (1.1.1). A decorative image is exempt when marked so.
 *   - heading order: a level is skipped, such as H2 straight to H4 (1.3.1)
 *   - an empty heading (1.3.1, 2.4.6)
 *   - a link with no text, which a screen reader cannot announce (2.4.4, 4.1.2)
 *   - a form control without a label, aria-label, aria-labelledby or wrapping label (1.3.1, 4.1.2)
 *   - a radio or checkbox group without a fieldset and legend (or a named group role) (1.3.1)
 *   - a duplicate id in the document (4.1.1)
 *   - a table without a header row or header cells (1.3.1)
 *   - table header/scope mismatches, such as scope on a td or scope="col" in tbody (1.3.1)
 *   - a collapsible block whose summary is missing or empty (1.3.1, 4.1.2)
 *   - text that is too small to read comfortably: below minFontPx (1.4.4)
 *   - text with too little colour contrast (1.4.3): 4.5:1 normally, 3:1 for large text
 *
 * Severity: 'error' for problems that block a user, 'warning' for ones to review.
 *
 * Options:
 *   minFontPx: 12     text smaller than this is flagged (0 turns the check off)
 *   checks: {}        turn individual checks off, for example {tableHeaders: false, contrast: false}
 *   onReport: fn(report)  called with { errors: [...], warnings: [...] } after each run
 *
 * Public API (editor.getPlugin('a11y-check')):
 *   run()      checks now and returns the report
 *   clear()    removes the marks
 *
 * Contrast reads the rendered colours with getComputedStyle, walking ancestors for the effective
 * background and compositing translucent layers over white. Hidden elements, watermarks and
 * editor UI are skipped. Large text (24px, or 18.66px bold) needs 3:1; other text needs 4.5:1.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      a11yButton: 'Accessibility check',
      a11yAltMissing: 'Image has no alt text. Describe it, or mark it decorative.',
      a11yAltFilename: 'Alt text is only a file name. Describe what the picture shows.',
      a11yHeadingSkip: 'Heading level skips from %1 to %2. Use the next level down.',
      a11yHeadingEmpty: 'This heading is empty.',
      a11yLinkEmpty: 'This link has no text a screen reader can read.',
      a11yFormLabel: 'This form control has no label. Add a label, aria-label or aria-labelledby.',
      a11yFormGroup: 'Related radio or checkbox fields need a fieldset with a legend.',
      a11yDuplicateId: 'This id is used more than once: “%1”. IDs must be unique.',
      a11yTableHeaders: 'This table has no header cells. Mark the first row as headers.',
      a11yTableHeaderCells: 'This table header row uses data cells. Use header cells (th) in the first row.',
      a11yTableScopeOnCell: 'The scope attribute only applies to header cells (th), not data cells (td).',
      a11yTableScopeInvalid: 'The scope value “%1” is not valid. Use row, col, rowgroup or colgroup.',
      a11yTableScopePosition: 'A column scope header should be in the table head (thead).',
      a11yDetailsLabel: 'This collapsible block has no summary, so a screen reader cannot name it.',
      a11yDetailsEmpty: 'This summary is empty, so the block has no name.',
      a11yFontSmall: 'Text is %1px. Use at least %2px for body text.',
      a11yContrast: 'Text contrast is %1:1; use at least %2:1.',
      a11yNone: 'No accessibility problems found.'
    },
    de: {
      a11yButton: 'Barrierefreiheit prüfen',
      a11yAltMissing: 'Bild hat keinen Alternativtext. Beschreibe es oder markiere es als dekorativ.',
      a11yAltFilename: 'Der Alternativtext ist nur ein Dateiname. Beschreibe, was das Bild zeigt.',
      a11yHeadingSkip: 'Überschriftenebene springt von %1 auf %2. Verwende die nächste Ebene.',
      a11yHeadingEmpty: 'Diese Überschrift ist leer.',
      a11yLinkEmpty: 'Dieser Link hat keinen Text, den ein Screenreader vorlesen kann.',
      a11yFormLabel: 'Dieses Formularfeld hat keine Beschriftung. Fügen Sie ein Label, aria-label oder aria-labelledby hinzu.',
      a11yFormGroup: 'Zusammengehörige Radio- oder Kontrollkästchen-Felder brauchen ein fieldset mit legend.',
      a11yDuplicateId: 'Diese ID wird mehrfach verwendet: „%1“. IDs müssen eindeutig sein.',
      a11yTableHeaders: 'Diese Tabelle hat keine Kopfzellen. Markiere die erste Zeile als Kopfzeile.',
      a11yTableHeaderCells: 'Diese Tabellenkopfzeile verwendet Datenzellen. Verwenden Sie Kopfzellen (th) in der ersten Zeile.',
      a11yTableScopeOnCell: 'Das Attribut scope gilt nur für Kopfzellen (th), nicht für Datenzellen (td).',
      a11yTableScopeInvalid: 'Der scope-Wert „%1“ ist ungültig. Verwenden Sie row, col, rowgroup oder colgroup.',
      a11yTableScopePosition: 'Kopfzellen mit Spaltenbezug gehören in den Tabellenkopf (thead).',
      a11yDetailsLabel: 'Dieser aufklappbare Block hat keine Zusammenfassung, ein Screenreader kann ihn nicht benennen.',
      a11yDetailsEmpty: 'Diese Zusammenfassung ist leer, der Block hat keinen Namen.',
      a11yFontSmall: 'Text ist %1px. Verwende für Fließtext mindestens %2px.',
      a11yContrast: 'Textkontrast ist %1:1; verwende mindestens %2:1.',
      a11yNone: 'Keine Barrierefreiheitsprobleme gefunden.'
    }
  };

  var ATTR = 'data-aurora-a11y';
  var MSG = 'data-aurora-a11y-msg';

  function fill(s, a, b) { return s.replace('%1', a).replace('%2', b); }

  /** A table's first row as evidence: the cells joined, not one run of every word in the table. */
  function tableText(tbl) {
    var row = tbl.querySelector('tr');
    var cells = row ? Array.prototype.slice.call(row.querySelectorAll('th,td')) : [];
    return cells.map(function (cell) {
      return (cell.textContent || '').trim();
    }).filter(Boolean).join(' | ');
  }

  /** Computed rgb()/rgba() colour, including the space-separated and slash forms. */
  function parseColor(value) {
    var m = /^rgba?\(\s*([\d.]+)(?:\s*,\s*|\s+)([\d.]+)(?:\s*,\s*|\s+)([\d.]+)(?:(?:\s*,\s*|\s*\/\s*)([\d.]+))?\s*\)$/i
      .exec(String(value || '').trim());
    if (!m) return null;
    return {
      r: +m[1], g: +m[2], b: +m[3],
      a: m[4] === undefined ? 1 : Math.max(0, Math.min(1, +m[4]))
    };
  }

  function blend(src, dst) {
    var a = src.a;
    return {
      r: src.r * a + dst.r * (1 - a),
      g: src.g * a + dst.g * (1 - a),
      b: src.b * a + dst.b * (1 - a),
      a: 1
    };
  }

  function luminance(c) {
    function channel(v) {
      v = v / 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    }
    return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
  }

  function contrastRatio(fg, bg) {
    var a = luminance(fg), b = luminance(bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }

  function backgroundOf(el) {
    var layers = [], node = el;
    while (node && node.nodeType === 1) {
      var color = parseColor(window.getComputedStyle(node).backgroundColor);
      if (color && color.a > 0) {
        layers.push(color);
        if (color.a >= 1) break;
      }
      node = node.parentElement;
    }
    var out = { r: 255, g: 255, b: 255, a: 1 };
    for (var i = layers.length - 1; i >= 0; i--) out = blend(layers[i], out);
    return out;
  }

  function ownText(el) {
    for (var node = el.firstChild; node; node = node.nextSibling) {
      if (node.nodeType === 3 && /\S/.test(node.nodeValue || '')) return true;
    }
    return false;
  }

  function hiddenText(el) {
    if (el.closest && el.closest('.ad-watermark,[data-aurora-ui],script,style,textarea,button,select,option,noscript,[hidden]')) return true;
    for (var node = el; node && node.nodeType === 1; node = node.parentElement) {
      var cs = window.getComputedStyle(node);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse'
        || parseFloat(cs.opacity) === 0 || node.getAttribute('aria-hidden') === 'true') return true;
    }
    return false;
  }

  AuroraDocs.registerPlugin({
    name: 'a11y-check',
    displayName: 'Accessibility checker',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ minFontPx: 12, checks: {}, onReport: null }, opts || {});
      var t = function (k) { return ed.t(k); };
      var on = function (name) { return cfg.checks[name] !== false; };

      function labelNamed(label) {
        return !!(label && (label.textContent.trim() || label.querySelector('img[alt]:not([alt=""])')));
      }

      function idText(id) {
        var node = document.getElementById(id);
        return node && node.textContent ? node.textContent.trim() : '';
      }

      /** An accessible name from aria-label or aria-labelledby. */
      function hasAriaName(el) {
        if ((el.getAttribute('aria-label') || '').trim()) return true;
        var ids = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
        for (var i = 0; i < ids.length; i++) { if (idText(ids[i])) return true; }
        return false;
      }

      /** A control is named by an aria name or a label (explicit or wrapping). */
      function hasLabel(el) {
        if (hasAriaName(el)) return true;
        var labels = el.labels || [];
        for (var i = 0; i < labels.length; i++) { if (labelNamed(labels[i])) return true; }
        return false;
      }

      function clear() {
        Array.prototype.forEach.call(ed.editable.querySelectorAll('[' + ATTR + ']'), function (n) {
          n.removeAttribute(ATTR);
          n.removeAttribute(MSG);
        });
        ed.editable.classList.remove('aurora-a11y-on');
      }

      function mark(el, severity, message) {
        // Keep the first, most serious mark if an element is hit twice.
        if (el.getAttribute(ATTR) === 'error') return;
        el.setAttribute(ATTR, severity);
        el.setAttribute(MSG, message);
      }

      /** Runs the checks and returns the report. */
      function run() {
        clear();
        var report = { errors: [], warnings: [] };
        function add(el, severity, message, text) {
          mark(el, severity, message);
          var shown = text === undefined ? (el.textContent || '') : text;
          (severity === 'error' ? report.errors : report.warnings).push({ message: message, text: shown.trim().slice(0, 80) });
        }

        if (on('altMissing')) {
          Array.prototype.forEach.call(ed.editable.querySelectorAll('img'), function (img) {
            var alt = img.getAttribute('alt');
            if (img.getAttribute('data-decorative') === 'true' || img.getAttribute('role') === 'presentation') return;
            if (alt === null || alt.trim() === '') add(img, 'error', t('a11yAltMissing'));
            else if (/^[^\s\\/]+\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(alt.trim())) add(img, 'warning', t('a11yAltFilename'));
          });
        }

        if (on('headingOrder') || on('headingEmpty')) {
          var prev = 0;
          Array.prototype.forEach.call(ed.editable.querySelectorAll('h1,h2,h3,h4,h5,h6'), function (h) {
            var level = +h.tagName.charAt(1);
            if (on('headingEmpty') && !h.textContent.trim() && !h.querySelector('img,svg')) {
              add(h, 'error', t('a11yHeadingEmpty'));
            }
            if (on('headingOrder') && prev && level > prev + 1) {
              add(h, 'warning', fill(t('a11yHeadingSkip'), 'H' + prev, 'H' + level));
            }
            prev = level;
          });
        }

        if (on('linkEmpty')) {
          Array.prototype.forEach.call(ed.editable.querySelectorAll('a[href]'), function (a) {
            var named = a.textContent.trim() || a.getAttribute('aria-label') || a.getAttribute('title') || a.querySelector('img[alt]:not([alt=""])');
            if (!named) add(a, 'error', t('a11yLinkEmpty'));
          });
        }

        if (on('formLabels')) {
          Array.prototype.forEach.call(ed.editable.querySelectorAll('input,select,textarea'), function (field) {
            if (field.tagName === 'INPUT' && /^(hidden|submit|reset|button|image)$/i.test(field.type || '')) return;
            if (field.closest && field.closest('[hidden],.ad-watermark,[data-aurora-ui],script,style,noscript')) return;
            if (hasLabel(field)) return;
            add(field, 'error', t('a11yFormLabel'));
          });
        }

        if (on('formGroups')) {
          var groups = Object.create(null);
          Array.prototype.forEach.call(ed.editable.querySelectorAll('input[type="radio"],input[type="checkbox"]'), function (box) {
            var name = box.getAttribute('name');
            if (!name) return;
            var key = box.type + '\u0000' + name;
            (groups[key] || (groups[key] = [])).push(box);
          });
          Object.keys(groups).forEach(function (key) {
            var boxes = groups[key];
            if (boxes.length < 2) return;
            var first = boxes[0];
            var fieldset = first.closest && first.closest('fieldset');
            var legend = null;
            if (fieldset) {
              for (var child = fieldset.firstElementChild; child; child = child.nextElementSibling) {
                if (child.tagName === 'LEGEND') { legend = child; break; }
              }
            }
            if (legend && legend.textContent.trim()) return;
            var roleGroup = first.closest && first.closest('[role="group"],[role="radiogroup"]');
            if (roleGroup && hasAriaName(roleGroup)) return;
            add(first, 'warning', t('a11yFormGroup'));
          });
        }

        if (on('duplicateIds')) {
          var seenIds = Object.create(null);
          Array.prototype.forEach.call(ed.editable.querySelectorAll('[id]'), function (el) {
            var id = el.getAttribute('id');
            if (!id) return;
            if (seenIds[id]) { add(el, 'warning', fill(t('a11yDuplicateId'), id, '')); return; }
            seenIds[id] = true;
          });
        }

        if (on('tableHeaders')) {
          Array.prototype.forEach.call(ed.editable.querySelectorAll('table'), function (tbl) {
            if (!tbl.querySelector('th')) { add(tbl, 'warning', t('a11yTableHeaders'), tableText(tbl)); return; }
            var thead = tbl.querySelector('thead');
            if (thead && !thead.querySelector('th')) add(tbl, 'warning', t('a11yTableHeaderCells'), tableText(tbl));
          });
        }

        if (on('tableScope')) {
          Array.prototype.forEach.call(ed.editable.querySelectorAll('th[scope],td[scope]'), function (cell) {
            var scope = String(cell.getAttribute('scope') || '').trim().toLowerCase();
            if (cell.tagName !== 'TH') { add(cell, 'warning', t('a11yTableScopeOnCell')); return; }
            if (['row', 'col', 'rowgroup', 'colgroup'].indexOf(scope) < 0) { add(cell, 'warning', fill(t('a11yTableScopeInvalid'), scope, '')); return; }
            if ((scope === 'col' || scope === 'colgroup') && !(cell.closest && cell.closest('thead'))) {
              add(cell, 'warning', t('a11yTableScopePosition'));
            }
          });
        }

        if (on('detailsLabel') || on('detailsEmpty')) {
          Array.prototype.forEach.call(ed.editable.querySelectorAll('details'), function (block) {
            // Only the first child names the block; a summary deeper inside is not its label.
            var head = block.firstElementChild;
            if (!head || head.tagName !== 'SUMMARY') {
              if (on('detailsLabel')) add(block, 'error', t('a11yDetailsLabel'));
              return;
            }
            if (on('detailsEmpty') && !head.textContent.trim()) add(head, 'error', t('a11yDetailsEmpty'));
          });
        }

        if (cfg.minFontPx > 0) {
          // Only the editor's own text blocks are measured, so headings and captions are not penalised.
          Array.prototype.forEach.call(ed.editable.querySelectorAll('p,li'), function (el) {
            if (!el.textContent.trim()) return;
            var size = parseFloat(window.getComputedStyle(el).fontSize);
            if (size && size < cfg.minFontPx) add(el, 'warning', fill(t('a11yFontSmall'), Math.round(size), cfg.minFontPx));
          });
        }

        if (on('contrast')) {
          var flagged = new WeakMap();
          var signature = function (fg, bg, need) {
            return [fg.r, fg.g, fg.b, bg.r, bg.g, bg.b, need].map(function (v) { return Math.round(v * 100); }).join(',');
          };
          Array.prototype.forEach.call(ed.editable.querySelectorAll('*'), function (el) {
            if (!ownText(el) || hiddenText(el)) return;
            var cs = window.getComputedStyle(el);
            var fg = parseColor(cs.color);
            if (!fg) return;
            var bg = backgroundOf(el);
            if (fg.a < 1) fg = blend(fg, bg);
            var size = parseFloat(cs.fontSize) || 16;
            var weight = cs.fontWeight === 'bold' ? 700 : (parseInt(cs.fontWeight, 10) || 400);
            var large = size >= 24 || (size >= 18.66 && weight >= 700);
            var need = large ? 3 : 4.5;
            var ratio = contrastRatio(fg, bg);
            if (ratio >= need) return;
            var sig = signature(fg, bg, need);
            // Do not repeat the same finding on a child whose inherited colours are already flagged.
            for (var up = el.parentElement; up && up !== ed.editable; up = up.parentElement) {
              if (flagged.get(up) === sig) return;
            }
            flagged.set(el, sig);
            add(el, 'warning', fill(t('a11yContrast'), ratio.toFixed(2), String(need)));
          });
        }

        ed.editable.classList.add('aurora-a11y-on');
        if (typeof cfg.onReport === 'function') cfg.onReport.call(ed, report);
        return report;
      }

      ed.addCommand({
        name: 'a11yCheck', group: 'tools', type: 'button', label: 'a11yButton', icon: 'a11y',
        run: function () {
          // Pressing again clears the marks, as the SEO and link checks do.
          if (ed.editable.querySelector('[' + ATTR + ']')) { clear(); return; }
          run();
        }
      });

      return {
        // Resolves to the report, the same as the link and SEO checks. The report is also
        // passed to onReport synchronously, so the existing callback keeps working.
        run: function () { return Promise.resolve(run()); },
        clear: clear,
        setOption: function (name, value) { cfg[name] = value; return this; }
      };
    }
  });
})(window.AuroraDocs);
