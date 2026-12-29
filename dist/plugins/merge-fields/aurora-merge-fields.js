/* Plugin: merge fields. Inserts {{placeholders}} and fills them from JSON or CSV data.
 *
 * A field is plain text, so it saves, sanitises and prints like any other word. Filling
 * replaces only the text nodes: markup, pictures and tables stay as they are, and an
 * unknown field is left in place instead of becoming an empty hole.
 *
 * Options:
 *   data: null              default data text for the dialog (JSON or CSV)
 *   sample: {...}           default JSON shown in the dialog
 *
 * CSV text holds one data row per copy: the fill dialog offers "one copy per row" when the
 * text has more than one row, and adds one filled copy of the content for every row, each after
 * a page break. The reference list and the glossary are not copied, and all the copies come back
 * with one undo.
 *
 * Public API (editor.getPlugin('merge-fields')):
 *   fields(data)            field names from JSON/CSV text (default data when omitted)
 *   rows(data)              every row as { field: value }; one object per CSV row
 *   insert(key)             inserts {{key}} at the caret
 *   fill(data)              fills the document; returns { filled, missing }
 *   fillAll(list)           appends one filled copy per row; returns { copies, filled, missing }
 *   preview(data)           returns the filled text without changing the document
 *
 * A fill takes one history snapshot before it changes a text node, so one undo brings the
 * placeholders back. An unknown field is left as it was, and that counts in `missing`.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      mergeFields: 'Merge fields',
      mergeData: 'Fill fields',
      mergeInsertField: 'Insert field',
      mergeApply: 'Fill fields',
      mergeNone: 'No fields found in the data.',
      mergeMissing: '{count} field(s) had no value and were left as they were.',
      mergeDone: 'Fields filled',
      mergeHint: 'Paste a JSON object, or CSV with a header row and one row per copy.',
      mergeOneCopy: 'Add one copy per row',
      mergeCopies: '{count} copies added',
      mergeCopiesOne: 'One copy added',
      mergeEmpty: 'Paste JSON or CSV data first.',
      mergeDataLabel: 'Merge data',
      mergeBadData: 'That data could not be read. Use JSON or CSV with a header row.',
      mergeNoFields: 'Insert a field first'
    },
    de: {
      mergeFields: 'Serienfelder',
      mergeData: 'Felder füllen',
      mergeInsertField: 'Feld einfügen',
      mergeApply: 'Felder füllen',
      mergeNone: 'Keine Felder in den Daten gefunden.',
      mergeMissing: '{count} Feld(er) hatten keinen Wert und wurden unverändert gelassen.',
      mergeDone: 'Felder gefüllt',
      mergeHint: 'Fügen Sie ein JSON-Objekt ein oder CSV mit einer Kopfzeile und einer Zeile pro Kopie.',
      mergeOneCopy: 'Eine Kopie pro Zeile anfügen',
      mergeCopies: '{count} Kopien angefügt',
      mergeCopiesOne: 'Eine Kopie angefügt',
      mergeEmpty: 'Bitte zuerst JSON- oder CSV-Daten einfügen.',
      mergeDataLabel: 'Seriendaten',
      mergeBadData: 'Diese Daten konnten nicht gelesen werden. Verwenden Sie JSON oder CSV mit Kopfzeile.',
      mergeNoFields: 'Bitte zuerst ein Feld einfügen'
    }
  };

  var SAMPLE = '{"first_name":"Ada","order_id":"A-1042"}';
  var FIELD = /\{\{\s*([A-Za-z_$][\w$.-]*)\s*\}\}/g;
  var KEY = /^[A-Za-z_$][\w$.-]*$/;

  AuroraDocs.registerPlugin({
    name: 'merge-fields',
    displayName: 'Merge fields',
    strings: strings,
    init: function (ed, options) {
      var cfg = Object.assign({ data: null, sample: null }, options || {});
      var t = function (k, vars) { return ed.t(k, vars); };
      var doc = ed.editable.ownerDocument;

      function has(obj, key) {
        return Object.prototype.hasOwnProperty.call(obj, key);
      }

      function flatten(value, prefix, out) {
        Object.keys(value).forEach(function (name) {
          var item = value[name];
          var key = prefix ? prefix + '.' + name : name;
          if (item === null || item === undefined) {
            out[key] = '';
          } else if (typeof item === 'object') {
            if (Object.prototype.toString.call(item) === '[object Array]') {
              out[key] = item.filter(function (v) {
                return v === null || typeof v !== 'object';
              }).join(', ');
            } else {
              flatten(item, key, out);
            }
          } else {
            out[key] = String(item);
          }
        });
        return out;
      }

      /** CSV rows, with quoted commas and doubled quotes handled. */
      function csvRows(text) {
        var rows = [], row = [], cell = '', quote = false, i = 0;
        while (i < text.length) {
          var c = text.charAt(i);
          if (quote) {
            if (c === '"') {
              if (text.charAt(i + 1) === '"') { cell += '"'; i += 2; continue; }
              quote = false; i += 1; continue;
            }
            cell += c; i += 1; continue;
          }
          if (c === '"') { quote = true; i += 1; continue; }
          if (c === ',') { row.push(cell); cell = ''; i += 1; continue; }
          if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i += 1; continue; }
          if (c === '\r') { i += 1; continue; }
          cell += c; i += 1;
        }
        row.push(cell);
        rows.push(row);
        return rows.filter(function (r) {
          return r.some(function (v) { return String(v).trim() !== ''; });
        });
      }

      /**
       * JSON or CSV text to every row as { field: value }. A JSON object is one row and a JSON
       * array is one row per object; a CSV file is one row per data row under the header.
       * Throws when the text is not usable, so the dialog can say so instead of filling nothing.
       */
      function rowsOf(raw) {
        var text = String(raw === undefined || raw === null ? '' : raw).trim();
        if (!text) return [];
        if (text.charAt(0) === '{' || text.charAt(0) === '[') {
          var parsed;
          try { parsed = JSON.parse(text); } catch (e) { throw new Error('json'); }
          if (!parsed || typeof parsed !== 'object') throw new Error('json');
          var list = Object.prototype.toString.call(parsed) === '[object Array]' ? parsed : [parsed];
          var out = [];
          list.forEach(function (item) {
            if (!item || typeof item !== 'object' ||
              Object.prototype.toString.call(item) === '[object Array]') throw new Error('json');
            var flat = flatten(item, '', {});
            if (!Object.keys(flat).length) throw new Error('json');
            out.push(flat);
          });
          return out;
        }
        var lines = csvRows(text);
        if (!lines.length) return [];
        var header = lines[0];
        var all = [];
        for (var r = 1; r < lines.length; r++) {
          var data = {};
          var any = false;
          header.forEach(function (name, index) {
            var key = String(name || '').trim();
            if (!key) return;
            data[key] = lines[r][index] === undefined ? '' : String(lines[r][index]);
            any = true;
          });
          if (any) all.push(data);
        }
        if (!all.length) throw new Error('csv');
        return all;
      }

      /** The first row as { field: value }, or null. */
      function parseData(raw) {
        var list = rowsOf(raw);
        return list.length ? list[0] : null;
      }

      function fields(data) {
        var source = data === undefined ? (cfg.data || cfg.sample || SAMPLE) : data;
        try {
          var parsed = parseData(source);
          return parsed ? Object.keys(parsed) : [];
        } catch (e) {
          return [];
        }
      }

      /** Every text node in the editable, collected before any change. */
      function textNodes() {
        var walker = doc.createTreeWalker(ed.editable, 4 /* NodeFilter.SHOW_TEXT */, null, false);
        var nodes = [], node;
        while ((node = walker.nextNode())) nodes.push(node);
        return nodes;
      }

      function insert(key) {
        var name = String(key || '').trim();
        if (!KEY.test(name)) { ed.notify(t('mergeNoFields'), 'error'); return false; }
        if (ed._pushHistory) ed._pushHistory();
        ed._restoreRange();
        var range = ed._currentRange();
        var text = doc.createTextNode('{{' + name + '}}');
        if (!range) {
          ed.editable.appendChild(text);
          ed.afterEdit();
          return true;
        }
        range.collapse(false);
        range.insertNode(text);
        var after = doc.createRange();
        after.setStartAfter(text);
        after.collapse(true);
        ed._setSelectionRange(after);
        ed.afterEdit();
        return true;
      }

      /** One text with every known field replaced; an unknown field stays as it was. */
      function apply(text, data, stats) {
        return String(text).replace(FIELD, function (match, key) {
          if (has(data, key)) {
            if (stats) stats.filled += 1;
            return String(data[key]);
          }
          if (stats) stats.missing[key] = 1;
          return match;
        });
      }

      function fill(data) {
        if (!data || typeof data !== 'object') return { filled: 0, missing: 0 };
        var stats = { filled: 0, missing: {} };
        var pushed = false;
        textNodes().forEach(function (node) {
          var value = node.nodeValue || '';
          if (value.indexOf('{{') < 0) return;
          var changed = apply(value, data, stats);
          if (changed === value) return;
          // One snapshot before the first change, so one undo brings every placeholder back.
          if (!pushed) {
            if (ed._pushHistory) ed._pushHistory();
            pushed = true;
          }
          node.nodeValue = changed;
        });
        var missingCount = Object.keys(stats.missing).length;
        if (stats.filled) {
          ed.afterEdit();
          ed.notify(t('mergeDone'), 'info');
        }
        if (missingCount) ed.notify(t('mergeMissing', { count: missingCount }), 'info');
        return { filled: stats.filled, missing: missingCount };
      }

      /** Replaces the known fields in the text nodes inside `container`. */
      function fillContainer(container, data, stats) {
        var walker = doc.createTreeWalker(container, 4 /* NodeFilter.SHOW_TEXT */, null, false);
        var node;
        while ((node = walker.nextNode())) {
          var value = node.nodeValue || '';
          if (value.indexOf('{{') < 0) continue;
          var changed = apply(value, data, stats);
          if (changed !== value) node.nodeValue = changed;
        }
      }

      /** True for the sections a copy must not repeat: the references and the glossary. */
      function section(node) {
        return node.nodeType === 1 && /(^|\s)(ad-refs|ad-glossary)(\s|$)/.test(String(node.className || ''));
      }

      /**
       * Appends one filled copy of the content per row, each after a page break. The template is
       * read once, before any copy is added, and one history snapshot covers every copy.
       */
      function fillAll(list) {
        var rows = Object.prototype.toString.call(list) === '[object Array]' ? list : [];
        rows = rows.filter(function (row) { return row && typeof row === 'object'; });
        if (!rows.length) return { copies: 0, filled: 0, missing: 0 };
        var template = [];
        var child;
        for (child = ed.editable.firstChild; child; child = child.nextSibling) {
          if (section(child)) continue;
          template.push(child.cloneNode(true));
        }
        if (!template.length) return { copies: 0, filled: 0, missing: 0 };
        var stats = { filled: 0, missing: {} };
        if (ed._pushHistory) ed._pushHistory();
        var copies = 0;
        rows.forEach(function (row) {
          var rule = doc.createElement('hr');
          rule.className = 'page-break';
          ed.editable.appendChild(rule);
          template.forEach(function (node) {
            var copy = node.cloneNode(true);
            ed.editable.appendChild(copy);
            fillContainer(copy, row, stats);
          });
          copies += 1;
        });
        var missingCount = Object.keys(stats.missing).length;
        ed.afterEdit();
        ed.notify(copies === 1 ? t('mergeCopiesOne') : t('mergeCopies', { count: copies }), 'info');
        if (missingCount) ed.notify(t('mergeMissing', { count: missingCount }), 'info');
        return { copies: copies, filled: stats.filled, missing: missingCount };
      }

      function preview(data) {
        if (!data || typeof data !== 'object') return '';
        var text = ed.getText ? ed.getText() : ed.editable.textContent;
        return apply(text, data, null);
      }

      ed.registerModal('merge-fields', function (dlg, opts) {
        var kit = AuroraDocs.dialog;
        var options2 = opts || {};
        var mode = options2.mode === 'fill' ? 'fill' : 'insert';
        var field = document.createElement('textarea');
        field.rows = 4;
        field.setAttribute('placeholder', t('mergeHint'));
        field.value = options2.data !== undefined ? String(options2.data)
          : (cfg.data !== null ? String(cfg.data) : (cfg.sample !== null ? String(cfg.sample) : SAMPLE));
        dlg.body.appendChild(kit.field(t('mergeDataLabel'), field));

        var status = document.createElement('p');
        status.setAttribute('aria-live', 'polite');
        dlg.body.appendChild(status);

        var list = document.createElement('div');
        list.className = 'ad-merge-fields';
        dlg.body.appendChild(list);

        function current() {
          try {
            var data = parseData(field.value);
            status.textContent = data ? '' : t('mergeEmpty');
            return data;
          } catch (e) {
            status.textContent = t('mergeBadData');
            return null;
          }
        }

        function showFields(data) {
          while (list.firstChild) list.removeChild(list.firstChild);
          if (!data) return;
          var keys = Object.keys(data);
          if (!keys.length) {
            var none = document.createElement('p');
            none.textContent = t('mergeNone');
            list.appendChild(none);
            return;
          }
          var title = document.createElement('p');
          title.textContent = t('mergeInsertField');
          list.appendChild(title);
          keys.forEach(function (key) {
            var button = kit.button('secondary', '{{' + key + '}}');
            button.setAttribute('aria-label', t('mergeInsertField') + ': ' + key);
            button.addEventListener('click', function () {
              dlg.close();
              insert(key);
            });
            list.appendChild(button);
          });
        }

        function refresh() {
          var data = current();
          var found = null;
          try { found = rowsOf(field.value); } catch (e) { found = null; }
          copyRow.hidden = !(data && found && found.length > 1);
          showFields(data);
        }
        // Only a sheet with more than one data row can make more than one copy. The box sits in
        // a plain div, because the label's own flex rule would keep it visible when hidden.
        var rowBox = kit.checkbox(t('mergeOneCopy'), true);
        var copyRow = document.createElement('div');
        copyRow.className = 'ad-merge-copy';
        copyRow.hidden = true;
        copyRow.appendChild(rowBox.el);
        dlg.body.appendChild(copyRow);

        field.addEventListener('input', refresh);
        refresh();

        if (mode === 'fill') {
          kit.foot(dlg, t('mergeApply'), function () {
            var data = current();
            if (!data) { field.focus(); return; }
            var list = null;
            try { list = rowsOf(field.value); } catch (e) { list = null; }
            var many = !!list && list.length > 1 && rowBox.input.checked;
            dlg.close();
            if (many) fillAll(list); else fill(data);
          });
        } else {
          var cancel = kit.button('secondary', ed.t('cancel'));
          cancel.addEventListener('click', dlg.close);
          dlg.foot.appendChild(cancel);
        }

        setTimeout(function () { field.focus(); }, 0);
      });

      ed.addCommand({
        name: 'mergeFields',
        group: 'insert',
        type: 'button',
        label: 'mergeFields',
        icon: 'merge-fields',
        run: function () {
          ed.openModal('merge-fields', { title: 'mergeFields', mode: 'insert' });
        }
      });

      ed.addCommand({
        name: 'mergeData',
        group: 'insert',
        type: 'button',
        label: 'mergeData',
        icon: 'merge-fields',
        run: function () {
          ed.openModal('merge-fields', { title: 'mergeFields', mode: 'fill' });
        }
      });

      return {
        fields: fields,
        rows: rowsOf,
        insert: insert,
        fill: fill,
        fillAll: fillAll,
        preview: preview
      };
    }
  });
})(window.AuroraDocs);
