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
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      mergeFields: 'Merge fields',
      mergeFieldsTitle: 'Merge fields',
      mergeData: 'Fill fields',
      mergeJsonCsv: 'Data (JSON or CSV)',
      mergeInsertField: 'Insert field',
      mergeApply: 'Fill fields',
      mergeField: 'Field',
      mergeNone: 'No fields found in the data.',
      mergeMissing: '{count} field(s) had no value and were left as they were.',
      mergeDone: 'Fields filled',
      mergeHint: 'Paste a JSON object, or CSV with a header row and one data row.',
      mergePreview: 'Preview',
      mergeEmpty: 'Paste JSON or CSV data first.',
      mergeFieldLabel: 'Field name',
      mergeDataLabel: 'Merge data',
      mergeKeep: 'Leave missing fields in place',
      mergeBadData: 'That data could not be read. Use JSON or CSV with a header row.',
      mergeNoFields: 'Insert a field first'
    },
    de: {
      mergeFields: 'Serienfelder',
      mergeFieldsTitle: 'Serienfelder',
      mergeData: 'Felder füllen',
      mergeJsonCsv: 'Daten (JSON oder CSV)',
      mergeInsertField: 'Feld einfügen',
      mergeApply: 'Felder füllen',
      mergeField: 'Feld',
      mergeNone: 'Keine Felder in den Daten gefunden.',
      mergeMissing: '{count} Feld(er) hatten keinen Wert und wurden unverändert gelassen.',
      mergeDone: 'Felder gefüllt',
      mergeHint: 'Fügen Sie ein JSON-Objekt ein oder CSV mit einer Kopfzeile und einer Datenzeile.',
      mergePreview: 'Vorschau',
      mergeEmpty: 'Bitte zuerst JSON- oder CSV-Daten einfügen.',
      mergeFieldLabel: 'Feldname',
      mergeDataLabel: 'Seriendaten',
      mergeKeep: 'Fehlende Felder unverändert lassen',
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
        var source = data === undefined ? (cfg.data || SAMPLE) : data;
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

      function fill(data) {
        if (!data || typeof data !== 'object') return { filled: 0, missing: 0 };
        var filled = 0, missing = {};
        textNodes().forEach(function (node) {
          var value = node.nodeValue || '';
          if (value.indexOf('{{') < 0) return;
          var changed = value.replace(FIELD, function (match, key) {
            if (has(data, key)) { filled += 1; return String(data[key]); }
            missing[key] = 1;
            return match;
          });
          if (changed !== value) node.nodeValue = changed;
        });
        var missingCount = Object.keys(missing).length;
        if (filled) {
          ed.afterEdit();
          ed.notify(t('mergeDone'), 'info');
        }
        if (missingCount) ed.notify(t('mergeMissing', { count: missingCount }), 'info');
        return { filled: filled, missing: missingCount };
      }

      function preview(data) {
        if (!data || typeof data !== 'object') return '';
        var text = ed.getText ? ed.getText() : ed.editable.textContent;
        return String(text).replace(FIELD, function (match, key) {
          return has(data, key) ? String(data[key]) : match;
        });
      }

      ed.registerModal('merge-fields', function (dlg, opts) {
        var options2 = opts || {};
        var mode = options2.mode === 'fill' ? 'fill' : 'insert';
        var wrap = document.createElement('div');
        wrap.className = 'aurora-field';
        var label = document.createElement('label');
        label.textContent = t('mergeDataLabel');
        label.htmlFor = 'ad-merge-' + Math.random().toString(36).slice(2, 8);
        var field = document.createElement('textarea');
        field.id = label.htmlFor;
        field.rows = 4;
        field.setAttribute('placeholder', t('mergeHint'));
        field.value = options2.data !== undefined ? String(options2.data)
          : (cfg.data !== null ? String(cfg.data) : SAMPLE);
        wrap.appendChild(label);
        wrap.appendChild(field);
        dlg.body.appendChild(wrap);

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
            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'aurora-secondary';
            button.textContent = '{{' + key + '}}';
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

        var cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'aurora-secondary';
        cancel.textContent = ed.t('cancel');
        cancel.addEventListener('click', dlg.close);
        dlg.foot.appendChild(cancel);

        if (mode === 'fill') {
          var apply = document.createElement('button');
          apply.type = 'button';
          apply.className = 'aurora-primary';
          apply.textContent = t('mergeApply');
          apply.addEventListener('click', function () {
            var data = current();
            if (!data) { field.focus(); return; }
            dlg.close();
            fill(data);
          });
          dlg.foot.appendChild(apply);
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
          ed.openModal('merge-fields', { mode: 'insert' });
        }
      });

      ed.addCommand({
        name: 'mergeData',
        group: 'insert',
        type: 'button',
        label: 'mergeData',
        icon: 'merge-fields',
        run: function () {
          ed.openModal('merge-fields', { mode: 'fill' });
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
