/* Plugin: version compare. Save a named copy of the document, then compare a saved copy with
 * the current text and restore it when needed.
 *
 * Versions live in this browser, under `aurora-versions:<key>`, so nothing leaves the page. The
 * saved copy is the editor's own sanitised HTML.
 *
 * Options:
 *   key: null        the storage key; the page path and editor id by default
 *   limit: 20        the number of versions kept; older ones are dropped
 *
 * Public API (editor.getPlugin('version-compare')):
 *   versions()       [{ id, label, at, html }], newest first
 *   save(label)      store the current document under a name
 *   compare()        open the compare dialog
 *   restore(id)      put a saved copy back in the editor
 *   remove(id)       delete one saved copy
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      versionCompare: 'Compare versions',
      versionSave: 'Save version',
      versionSaved: 'Version saved',
      versionLabel: 'Version name',
      versionList: 'Saved versions',
      versionNone: 'No saved versions yet. Save one first.',
      versionCurrent: 'Current text',
      versionOld: 'Saved version',
      versionRestore: 'Restore this version',
      versionDelete: 'Delete',
      versionRestored: 'Version restored',
      versionAsk: 'Name this version',
      versionDiff: 'Differences',
      versionIdentical: 'The two texts are the same.',
      versionStorage: 'Versions are stored in this browser.',
      versionEmptyName: 'Type a name for the version.',
      versionSaveButton: 'Save',
      versionDeleted: 'Version deleted'
    },
    de: {
      versionCompare: 'Versionen vergleichen',
      versionSave: 'Version speichern',
      versionSaved: 'Version gespeichert',
      versionLabel: 'Name der Version',
      versionList: 'Gespeicherte Versionen',
      versionNone: 'Noch keine gespeicherte Version. Speichern Sie zuerst eine.',
      versionCurrent: 'Aktueller Text',
      versionOld: 'Gespeicherte Version',
      versionRestore: 'Diese Version wiederherstellen',
      versionDelete: 'Löschen',
      versionRestored: 'Version wiederhergestellt',
      versionAsk: 'Benennen Sie diese Version',
      versionDiff: 'Unterschiede',
      versionIdentical: 'Beide Texte sind gleich.',
      versionStorage: 'Versionen werden in diesem Browser gespeichert.',
      versionEmptyName: 'Geben Sie einen Namen für die Version ein.',
      versionSaveButton: 'Speichern',
      versionDeleted: 'Version gelöscht'
    }
  };

  var PREFIX = 'aurora-versions:';

  AuroraDocs.registerPlugin({
    name: 'version-compare',
    displayName: 'Version compare',
    strings: strings,

    init: function (ed, options) {
      var cfg = Object.assign({ key: null, limit: 20 }, options || {});
      var t = function (k) { return ed.t(k); };

      function storageKey() {
        var page = '';
        try { page = window.location.pathname + window.location.search; } catch (e) { page = ''; }
        return PREFIX + (cfg.key || (page + '#' + (ed.id || 'editor')));
      }

      function load() {
        try {
          var raw = window.localStorage.getItem(storageKey());
          var list = raw ? JSON.parse(raw) : [];
          return Object.prototype.toString.call(list) === '[object Array]' ? list : [];
        } catch (e) {
          return [];
        }
      }

      var versions = load();

      function persist() {
        try {
          window.localStorage.setItem(storageKey(), JSON.stringify(versions));
          return true;
        } catch (e) {
          ed.notify(t('versionStorage'), 'error');
          return false;
        }
      }

      function save(label) {
        var name = String(label || '').replace(/\s+/g, ' ').trim();
        if (!name) name = new Date().toLocaleString();
        var entry = {
          id: 'v' + Date.now() + '-' + Math.floor(Math.random() * 1000),
          label: name,
          at: Date.now(),
          html: ed.getHTML()
        };
        versions.unshift(entry);
        if (cfg.limit > 0 && versions.length > cfg.limit) versions = versions.slice(0, cfg.limit);
        persist();
        ed.notify(t('versionSaved'), 'ok', 1500);
        return entry;
      }

      function restore(id) {
        var found = null;
        for (var i = 0; i < versions.length; i++) if (versions[i].id === id) found = versions[i];
        if (!found) return false;
        ed.setHTML(found.html);
        ed.notify(t('versionRestored'), 'ok', 1500);
        return true;
      }

      function remove(id) {
        var next = [];
        for (var i = 0; i < versions.length; i++) if (versions[i].id !== id) next.push(versions[i]);
        if (next.length === versions.length) return false;
        versions = next;
        persist();
        ed.notify(t('versionDeleted'), 'info', 1500);
        return true;
      }

      /* ---------- the text diff ---------- */

      /** The plain lines of a document, one per block, so a diff reads like the page. */
      function linesOf(html) {
        var box = document.createElement('div');
        AuroraDocs.setHTML(box, html || '');
        var parts = [];
        collect(box, parts);
        var text = parts.join('').replace(/\u200B/g, '').replace(/\r/g, '');
        var lines = [];
        text.split('\n').forEach(function (line) {
          var clean = line.replace(/[ \t]+/g, ' ').trim();
          if (clean) lines.push(clean);
        });
        return lines;
      }

      function collect(node, out) {
        for (var child = node.firstChild; child; child = child.nextSibling) {
          if (child.nodeType === 3) {
            out.push(child.nodeValue);
          } else if (child.nodeType === 1) {
            var block = /^(P|DIV|H[1-6]|LI|BLOCKQUOTE|PRE|FIGCAPTION|TR|TD|TH|DT|DD)$/.test(child.nodeName);
            if (block && out.length) out.push('\n');
            collect(child, out);
            if (block) out.push('\n');
          }
        }
      }

      /** Longest common subsequence over lines; small documents only, with a plain fallback. */
      function diffLines(oldText, newText) {
        var a = oldText || [];
        var b = newText || [];
        var n = a.length, m = b.length;
        if (n * m > 250000) {
          var simple = [];
          var shared = Math.min(n, m);
          for (var s = 0; s < shared; s++) {
            simple.push({ type: a[s] === b[s] ? 'same' : 'del', text: a[s] });
            if (a[s] !== b[s]) simple.push({ type: 'ins', text: b[s] });
          }
          for (var x = shared; x < n; x++) simple.push({ type: 'del', text: a[x] });
          for (var y = shared; y < m; y++) simple.push({ type: 'ins', text: b[y] });
          return simple;
        }
        var table = [];
        for (var i = 0; i <= n; i++) {
          table[i] = [];
          for (var j = 0; j <= m; j++) table[i][j] = 0;
        }
        for (i = n - 1; i >= 0; i--) {
          for (j = m - 1; j >= 0; j--) {
            table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1
              : Math.max(table[i + 1][j], table[i][j + 1]);
          }
        }
        var out = [];
        i = 0; j = 0;
        while (i < n && j < m) {
          if (a[i] === b[j]) { out.push({ type: 'same', text: a[i] }); i++; j++; }
          else if (table[i + 1][j] >= table[i][j + 1]) { out.push({ type: 'del', text: a[i] }); i++; }
          else { out.push({ type: 'ins', text: b[j] }); j++; }
        }
        while (i < n) { out.push({ type: 'del', text: a[i] }); i++; }
        while (j < m) { out.push({ type: 'ins', text: b[j] }); j++; }
        return out;
      }

      function lineNode(text, type) {
        var row = document.createElement('div');
        row.textContent = (type === 'ins' ? '+ ' : type === 'del' ? '- ' : '  ') + text;
        row.className = 'ad-diff-' + type;
        if (type === 'ins') row.style.backgroundColor = '#d9f2dd';
        if (type === 'del') row.style.backgroundColor = '#fbdcdc';
        row.style.padding = '1px 4px';
        row.style.fontFamily = 'monospace';
        row.style.whiteSpace = 'pre-wrap';
        return row;
      }

      function pane(title, items, side) {
        var box = document.createElement('div');
        box.style.display = 'inline-block';
        box.style.verticalAlign = 'top';
        box.style.width = '49%';
        box.style.maxHeight = '45vh';
        box.style.overflow = 'auto';
        box.style.border = '1px solid #ccc';
        box.style.padding = '4px';
        box.style.margin = '0 1% 8px 0';
        var head = document.createElement('div');
        head.textContent = title;
        head.style.fontWeight = '600';
        head.style.margin = '0 0 4px';
        box.appendChild(head);
        var shown = 0;
        for (var i = 0; i < items.length; i++) {
          var item = items[i];
          var use = item.type === 'same' || (side === 'old' ? item.type === 'del' : item.type === 'ins');
          if (!use) continue;
          box.appendChild(lineNode(item.text, item.type));
          shown++;
        }
        if (!shown) {
          var none = document.createElement('div');
          none.textContent = '—';
          none.style.color = '#666';
          box.appendChild(none);
        }
        return box;
      }

      /* ---------- dialogs ---------- */

      ed.registerModal('version-save', function (dlg, modalOpts) {
        var wrap = document.createElement('div');
        wrap.className = 'aurora-field';
        var label = document.createElement('label');
        label.textContent = t('versionLabel');
        var input = document.createElement('input');
        input.type = 'text';
        input.id = 'aurora-version-name-' + Math.random().toString(36).slice(2, 8);
        label.htmlFor = input.id;
        input.value = (modalOpts && modalOpts.label) || new Date().toLocaleString();
        wrap.appendChild(label);
        wrap.appendChild(input);
        dlg.body.appendChild(wrap);

        var saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'aurora-primary';
        saveBtn.textContent = t('versionSaveButton');
        saveBtn.addEventListener('click', function () {
          var name = input.value.replace(/\s+/g, ' ').trim();
          if (!name) { input.focus(); ed.notify(t('versionEmptyName'), 'error'); return; }
          dlg.close();
          save(name);
        });
        var cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'aurora-secondary';
        cancel.textContent = ed.t('cancel');
        cancel.addEventListener('click', dlg.close);
        dlg.foot.appendChild(cancel);
        dlg.foot.appendChild(saveBtn);
        setTimeout(function () { input.focus(); input.select(); }, 0);
      });

      ed.registerModal('version-compare', function (dlg) {
        dlg.body.appendChild(makeNote(t('versionStorage')));
        var listBox = document.createElement('div');
        var diffBox = document.createElement('div');
        diffBox.style.margin = '8px 0 0';

        function rebuild() {
          while (listBox.firstChild) listBox.removeChild(listBox.firstChild);
          while (diffBox.firstChild) diffBox.removeChild(diffBox.firstChild);
          if (!versions.length) {
            listBox.appendChild(makeNote(t('versionNone')));
            return;
          }
          var title = document.createElement('div');
          title.textContent = t('versionList');
          title.style.fontWeight = '600';
          title.style.margin = '0 0 4px';
          listBox.appendChild(title);
          versions.forEach(function (version) {
            listBox.appendChild(versionRow(version));
          });
          showDiff(versions[0]);
        }

        function makeNote(text) {
          var p = document.createElement('p');
          p.textContent = text;
          p.style.margin = '0 0 8px';
          p.style.color = '#555';
          return p;
        }

        function versionRow(version) {
          var row = document.createElement('div');
          row.style.border = '1px solid #ddd';
          row.style.padding = '6px 8px';
          row.style.margin = '0 0 6px';

          var name = document.createElement('div');
          name.textContent = version.label;
          name.style.fontWeight = '600';
          row.appendChild(name);

          var when = document.createElement('div');
          when.textContent = new Date(version.at).toLocaleString();
          when.style.color = '#666';
          when.style.fontSize = '0.9em';
          row.appendChild(when);

          var actions = document.createElement('div');
          actions.style.marginTop = '4px';

          var compare = document.createElement('button');
          compare.type = 'button';
          compare.className = 'aurora-secondary';
          compare.textContent = t('versionCompare');
          compare.addEventListener('click', function () { showDiff(version); });
          actions.appendChild(compare);

          var restore = document.createElement('button');
          restore.type = 'button';
          restore.className = 'aurora-primary';
          restore.textContent = t('versionRestore');
          restore.style.marginLeft = '4px';
          restore.addEventListener('click', function () {
            dlg.close();
            restore(version.id);
          });
          actions.appendChild(restore);

          var del = document.createElement('button');
          del.type = 'button';
          del.className = 'aurora-secondary';
          del.textContent = t('versionDelete');
          del.style.marginLeft = '4px';
          del.addEventListener('click', function () {
            remove(version.id);
            rebuild();
          });
          actions.appendChild(del);

          row.appendChild(actions);
          return row;
        }

        function showDiff(version) {
          while (diffBox.firstChild) diffBox.removeChild(diffBox.firstChild);
          var oldLines = linesOf(version.html);
          var newLines = linesOf(ed.getHTML());
          var items = diffLines(oldLines, newLines);
          var changed = false;
          for (var i = 0; i < items.length; i++) if (items[i].type !== 'same') { changed = true; break; }
          if (!changed) {
            diffBox.appendChild(makeNote(t('versionIdentical')));
            return;
          }
          var heading = document.createElement('div');
          heading.textContent = t('versionDiff');
          heading.style.fontWeight = '600';
          heading.style.margin = '0 0 4px';
          diffBox.appendChild(heading);
          diffBox.appendChild(pane(t('versionOld') + ': ' + version.label, items, 'old'));
          diffBox.appendChild(pane(t('versionCurrent'), items, 'new'));
        }

        dlg.body.appendChild(listBox);
        dlg.body.appendChild(diffBox);
        rebuild();
      });

      ed.addCommand({
        name: 'saveVersion',
        group: 'tools',
        type: 'button',
        label: 'versionSave',
        icon: 'save',
        run: function () { ed.openModal('version-save', { title: 'versionSave' }); }
      });

      ed.addCommand({
        name: 'compareVersions',
        group: 'tools',
        type: 'button',
        label: 'versionCompare',
        icon: 'compare',
        run: function () { ed.openModal('version-compare', { title: 'versionCompare' }); }
      });

      return {
        versions: function () {
          return versions.map(function (v) {
            return { id: v.id, label: v.label, at: v.at, html: v.html };
          });
        },
        save: save,
        compare: function () { ed.openModal('version-compare', { title: 'versionCompare' }); },
        restore: restore,
        remove: remove
      };
    }
  });
})(window.AuroraDocs);
