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
 * Public API (editor.getPlugin('merge-fields')):
 *   fields(data)            field names from JSON/CSV text (default data when omitted)
 *   insert(key)             inserts {{key}} at the caret
 *   fill(data)              fills the document; returns { filled, missing }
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
      mergeHint: 'Paste a JSON object, or CSV with a header row and one data row.',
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
      mergeHint: 'Fügen Sie ein JSON-Objekt ein oder CSV mit einer Kopfzeile und einer Datenzeile.',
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
       * JSON object or CSV text to { field: value }. Throws when the text is not usable,
       * so the dialog can say so instead of silently filling nothing.
       */
      function parseData(raw) {
        var text = String(raw === undefined || raw === null ? '' : raw).trim();
        if (!text) return null;
        if (text.charAt(0) === '{' || text.charAt(0) === '[') {
          var parsed;
          try { parsed = JSON.parse(text); } catch (e) { throw new Error('json'); }
          if (!parsed || typeof parsed !== 'object' || Object.prototype.toString.call(parsed) === '[object Array]') {
            throw new Error('json');
          }
          var out = flatten(parsed, '', {});
          if (!Object.keys(out).length) throw new Error('json');
          return out;
        }
        var rows = csvRows(text);
        if (!rows.length) return null;
        var header = rows[0];
        var values = rows[1] || [];
        var data = {};
        header.forEach(function (name, index) {
          var key = String(name || '').trim();
          if (key) data[key] = values[index] === undefined ? '' : String(values[index]);
        });
        if (!Object.keys(data).length) throw new Error('csv');
        return data;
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
          showFields(current());
        }
        field.addEventListener('input', refresh);
        refresh();

        if (mode === 'fill') {
          kit.foot(dlg, t('mergeApply'), function () {
            var data = current();
            if (!data) { field.focus(); return; }
            dlg.close();
            fill(data);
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
        insert: insert,
        fill: fill,
        preview: preview
      };
    }
  });
})(window.AuroraDocs);
