/* Plugin: section numbering. Numbers the headings of a document ("1", "1.1", "1.2", "2") from
 * their order, and inserts references such as "Section 2.1" that keep their number when the text
 * moves. Numbers are not stored: they are computed from the order of the headings on every pass,
 * so inserting, moving or deleting a heading renumbers the rest.
 *
 * Saved markup (only standard, sanitised elements and attributes):
 *   number:     <h2 id="ad-sec-1"><span class="ad-secnum">1 </span>Introduction</h2>
 *   reference:  <a class="ad-secref" href="#ad-sec-1" title="Section 1 — Introduction">Section 1</a>
 *
 * A numbered heading keeps the id it already has; a new one gets an id such as "ad-sec-1" that no
 * other element uses, so a reference never points at a renamed heading. A reference whose heading
 * is gone keeps its address and text, and broken() reports it.
 *
 * Numbering on or off is kept in the editor data under 'sectionNumbers' ({ enabled: true }) when
 * it is toggled, and also read from the .ad-secnum spans in the loaded content, so saved HTML
 * keeps its numbering after a reload and through the sanitiser. Headings inside an inserted
 * table of contents block (.ad-toc) are not numbered.
 *
 * Options (pluginOptions['section-numbers'], also pluginOptions.sectionNumbers):
 *   maxLevel: 3        number headings from h1 up to this level (1-6); deeper headings stay plain
 *   separator: '.'     joins the levels of a number, e.g. "1.2"
 *   prefix: ''         text before the number
 *   suffix: ' '        text after the number
 *
 * Public API (editor.getPlugin('section-numbers')):
 *   enabled()                  true while numbering is on
 *   numbers()                  [{ level, text, id, number }] for every numbered heading
 *   targets()                  the same list with a spoken label, e.g. "Section 2.1 — Methods"
 *   apply()                    turns numbering on for the document
 *   clear()                    turns numbering off and removes the number spans
 *   renumber()                 rewrites every reference text from the current heading order
 *   insertReference(indexOrId) inserts a reference to a numbered heading at the caret
 *   broken()                   [{ href, text }] for references whose heading is gone
 *
 * The "Section numbering" command toggles numbering on and off. The "Section reference" command
 * lists the numbered headings in a dialog and inserts a reference to the one chosen.
 */
(function (AuroraDocs) {
  'use strict';

  var KEY = 'sectionNumbers';
  var NUM_CLASS = 'ad-secnum';
  var REF_CLASS = 'ad-secref';
  var HEADINGS = 'h1,h2,h3,h4,h5,h6';

  var strings = {
    en: {
      sectionNumbers: 'Section numbering',
      sectionReference: 'Section reference',
      sectionNumbersOn: 'Section numbering on',
      sectionNumbersOff: 'Section numbering off',
      sectionRefLabel: 'Section {number}',
      sectionRefHint: 'Pick a numbered section to reference.',
      sectionRefNone: 'There are no numbered sections to reference.',
      sectionRefInsert: 'Insert reference: {label}'
    },
    de: {
      sectionNumbers: 'Abschnittsnummerierung',
      sectionReference: 'Abschnittsverweis',
      sectionNumbersOn: 'Abschnittsnummerierung an',
      sectionNumbersOff: 'Abschnittsnummerierung aus',
      sectionRefLabel: 'Abschnitt {number}',
      sectionRefHint: 'Wählen Sie einen nummerierten Abschnitt für den Verweis.',
      sectionRefNone: 'Es gibt keine nummerierten Abschnitte für einen Verweis.',
      sectionRefInsert: 'Verweis einfügen: {label}'
    }
  };

  AuroraDocs.registerPlugin({
    name: 'section-numbers',
    displayName: 'Section numbering',
    strings: strings,

    init: function (ed, opts) {
      var all = (ed.options && ed.options.pluginOptions) || {};
      var alias = all.sectionNumbers && typeof all.sectionNumbers === 'object' ? all.sectionNumbers : {};
      var given = opts && typeof opts === 'object' ? opts : {};
      var cfg = Object.assign({ maxLevel: 3, separator: '.', prefix: '', suffix: ' ' }, alias, given);
      var maxLevel = parseInt(cfg.maxLevel, 10);
      if (!(maxLevel >= 1 && maxLevel <= 6)) maxLevel = 3;
      var separator = String(cfg.separator == null ? '' : cfg.separator).slice(0, 4) || '.';
      var prefix = String(cfg.prefix == null ? '' : cfg.prefix).slice(0, 12);
      var suffix = cfg.suffix == null ? ' ' : String(cfg.suffix).slice(0, 12);
      var t = function (key, vars) { return ed.t(key, vars); };
      var on = false;
      var busy = false;

      /** The text of a heading without its number span. */
      function headingText(el) {
        var copy = el.cloneNode(true);
        Array.prototype.forEach.call(copy.querySelectorAll('.' + NUM_CLASS), function (span) {
          if (span.parentNode) span.parentNode.removeChild(span);
        });
        return String(copy.textContent || '').replace(/\s+/g, ' ').trim();
      }

      /** Keeps an existing id; gives a new heading one that no other element uses. */
      function ensureId(el, n) {
        if (el.id) return el.id;
        var id = 'ad-sec-' + n;
        while (ed.editable.querySelector('[id="' + id + '"]')) {
          n += 1;
          id = 'ad-sec-' + n;
        }
        el.id = id;
        return id;
      }

      /** Every heading up to maxLevel with its computed number, in document order. */
      function list() {
        var out = [];
        var counters = [0, 0, 0, 0, 0, 0];
        Array.prototype.forEach.call(ed.editable.querySelectorAll(HEADINGS), function (h) {
          // The title of an inserted table of contents is not a section.
          for (var p = h.parentNode; p && p !== ed.editable; p = p.parentNode) {
            if (p.classList && p.classList.contains('ad-toc')) return;
          }
          var level = parseInt(h.nodeName.charAt(1), 10);
          if (level > maxLevel) return;
          counters[level - 1] += 1;
          for (var i = level; i < 6; i++) counters[i] = 0;
          var number = counters.slice(0, level).filter(function (n) { return n > 0; }).join(separator);
          out.push({ level: level, text: headingText(h), number: number, element: h });
        });
        out.forEach(function (item, i) { item.id = ensureId(item.element, i + 1); });
        return out;
      }

      function labelOf(item) {
        var base = t('sectionRefLabel', { number: item.number });
        return item.text ? base + ' — ' + item.text : base;
      }

      function numbers() {
        return list().map(function (item) {
          return { level: item.level, text: item.text, id: item.id, number: item.number };
        });
      }

      function targets() {
        return list().map(function (item) {
          return { level: item.level, text: item.text, id: item.id, number: item.number, label: labelOf(item) };
        });
      }

      /**
       * Brings the number spans in line with the headings and the on flag. Only a changed text or a
       * missing span is touched, so typing inside a heading does not move its caret around.
       */
      function syncSpans() {
        var items = list();
        var byId = {};
        items.forEach(function (item) { byId[item.id] = item; });
        Array.prototype.forEach.call(ed.editable.querySelectorAll(HEADINGS), function (h) {
          var item = h.id && Object.prototype.hasOwnProperty.call(byId, h.id) ? byId[h.id] : null;
          var spans = Array.prototype.slice.call(h.querySelectorAll('.' + NUM_CLASS));
          if (!on || !item) {
            spans.forEach(function (span) { if (span.parentNode) span.parentNode.removeChild(span); });
            return;
          }
          var text = prefix + item.number + suffix;
          var keep = null;
          if (h.firstChild && h.firstChild.nodeType === 1 && h.firstChild.classList
            && h.firstChild.classList.contains(NUM_CLASS)) keep = h.firstChild;
          if (!keep) {
            for (var i = 0; i < spans.length; i++) {
              if (spans[i].parentNode === h) { keep = spans[i]; break; }
            }
          }
          if (!keep && spans.length) keep = spans[0];
          if (!keep) {
            keep = document.createElement('span');
            keep.className = NUM_CLASS;
          }
          if (keep.textContent !== text) keep.textContent = text;
          spans.forEach(function (span) {
            if (span !== keep && span.parentNode) span.parentNode.removeChild(span);
          });
          if (h.firstChild !== keep) h.insertBefore(keep, h.firstChild);
        });
      }

      function paintLink(link, item) {
        var text = t('sectionRefLabel', { number: item.number });
        var label = labelOf(item);
        var changed = false;
        if (link.textContent !== text) { link.textContent = text; changed = true; }
        if (link.getAttribute('title') !== label) { link.setAttribute('title', label); changed = true; }
        if (link.getAttribute('aria-label') !== label) { link.setAttribute('aria-label', label); changed = true; }
        return changed;
      }

      /** Rewrites the text of every reference from the current order. Returns true on a change. */
      function renumber() {
        var links = ed.editable.querySelectorAll('a.' + REF_CLASS);
        if (!links.length) return false;
        var byId = {};
        list().forEach(function (item) { byId[item.id] = item; });
        var changed = false;
        Array.prototype.forEach.call(links, function (link) {
          var href = link.getAttribute('href') || '';
          if (href.charAt(0) !== '#') return;
          var item = byId[href.slice(1)];
          if (!item) return;
          if (paintLink(link, item)) changed = true;
        });
        return changed;
      }

      /** References whose target heading is not numbered in the content, in document order. */
      function broken() {
        var links = ed.editable.querySelectorAll('a.' + REF_CLASS);
        if (!links.length) return [];
        var byId = {};
        targets().forEach(function (item) { byId[item.id] = item; });
        var out = [];
        Array.prototype.forEach.call(links, function (link) {
          var href = link.getAttribute('href') || '';
          if (href.charAt(0) !== '#' || byId[href.slice(1)]) return;
          out.push({ href: href, text: String(link.textContent || '').replace(/\s+/g, ' ').trim() });
        });
        return out;
      }

      function insertReference(indexOrId) {
        var items = list();
        var item = null;
        if (typeof indexOrId === 'number') {
          if (indexOrId >= 0 && indexOrId < items.length) item = items[indexOrId];
        } else {
          for (var i = 0; i < items.length; i++) {
            if (items[i].id === indexOrId) { item = items[i]; break; }
          }
        }
        if (!item) return false;
        ed._restoreRange();
        var link = document.createElement('a');
        link.className = REF_CLASS;
        link.setAttribute('href', '#' + item.id);
        paintLink(link, item);
        if (ed._pushHistory) ed._pushHistory();
        var range = ed._currentRange();
        if (range) {
          range.deleteContents();
          range.insertNode(link);
          var after = document.createRange();
          after.setStartAfter(link);
          after.collapse(true);
          ed._setSelectionRange(after);
        } else {
          ed.editable.appendChild(link);
        }
        if (ed._pushHistory) ed._pushHistory();
        ed.afterEdit();
        return true;
      }

      function storedFlag() {
        var data = ed.getData(KEY);
        return data && typeof data === 'object' && typeof data.enabled === 'boolean' ? data.enabled : null;
      }

      function persist() {
        if (storedFlag() !== on) ed.setData(KEY, { enabled: on });
      }

      function setOn(next, announce) {
        next = !!next;
        if (next === on) {
          if (next) { syncSpans(); }
          return on;
        }
        if (ed._pushHistory) ed._pushHistory();
        busy = true;
        try {
          on = next;
          syncSpans();
          persist();
          if (ed._pushHistory) ed._pushHistory();
          ed.afterEdit();
        } finally {
          busy = false;
        }
        if (ed._updateButtonStates) ed._updateButtonStates();
        if (announce) ed.notify(t(on ? 'sectionNumbersOn' : 'sectionNumbersOff'), 'ok', 1500);
        return on;
      }

      /**
       * Reads the state from the editor data and from the content. A saved document that carries
       * number spans turns numbering on, so the numbers stay visible after a reload.
       */
      function seed() {
        if (busy) return;
        busy = true;
        try {
          var flag = storedFlag();
          var hasSpans = !!ed.editable.querySelector('.' + NUM_CLASS);
          on = hasSpans || flag === true;
          if (on) syncSpans();
        } finally {
          busy = false;
        }
        if (on && storedFlag() !== true) ed.setData(KEY, { enabled: true });
        if (ed._updateButtonStates) ed._updateButtonStates();
      }

      ed.registerModal('section-reference', function (api) {
        var kit = AuroraDocs.dialog;
        var items = targets();
        if (!items.length) {
          api.body.appendChild(AuroraDocs.make('p', { text: t('sectionRefNone') }));
          return;
        }
        api.body.appendChild(AuroraDocs.make('p', { text: t('sectionRefHint') }));
        items.forEach(function (item) {
          var button = kit.button('secondary', item.label);
          button.setAttribute('aria-label', t('sectionRefInsert', { label: item.label }));
          button.addEventListener('click', function () {
            api.close();
            insertReference(item.id);
          });
          // One row each, so a long list of sections reads as a list and not a row of buttons.
          api.body.appendChild(AuroraDocs.make('div', null, [button]));
        });
      });

      ed.addCommand({
        name: 'sectionNumbers',
        group: 'insert',
        type: 'button',
        label: 'sectionNumbers',
        icon: 'section-numbers',
        active: function () { return on; },
        run: function () { setOn(!on, true); }
      });

      ed.addCommand({
        name: 'sectionReference',
        group: 'insert',
        type: 'button',
        label: 'sectionReference',
        icon: 'section-numbers',
        run: function () {
          ed.openModal('section-reference', { title: 'sectionReference' });
        }
      });

      // Keep numbers and references right after any edit. Only spans and link text change, so the
      // pass does not call afterEdit() and cannot feed itself. Undo and redo restore the spans
      // without toggling the flag, so follow the content when the two disagree.
      ed.on('change', function () {
        if (busy) return;
        busy = true;
        try {
          var hasSpans = !!ed.editable.querySelector('.' + NUM_CLASS);
          if (hasSpans !== on && (hasSpans || ed.editable.querySelector(HEADINGS))) {
            on = hasSpans;
            persist();
            if (ed._updateButtonStates) ed._updateButtonStates();
          }
          if (on) syncSpans();
          renumber();
        } finally {
          busy = false;
        }
      });

      ed.on('contentload', seed);
      seed();

      return {
        enabled: function () { return on; },
        numbers: numbers,
        targets: targets,
        apply: function () { return setOn(true, false); },
        clear: function () { return setOn(false, false); },
        renumber: renumber,
        insertReference: insertReference,
        broken: broken
      };
    }
  });
})(window.AuroraDocs);
