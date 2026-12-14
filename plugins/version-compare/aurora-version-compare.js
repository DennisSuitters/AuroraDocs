/* Plugin: version compare. Save a named copy of the document, then compare a saved copy with
 * the current text and restore it when needed. The comparison is the core's `AuroraDocs.diffHTML`,
 * the same word diff the revisions and language-version dialogs show.
 *
 * Versions live in this browser, under `aurora-versions:<key>`, so nothing leaves the page. The
 * saved copy is the editor's own sanitised HTML.
 *
 * When the browser storage is full, the oldest copies are dropped so the newest one is stored. If
 * not even the newest one fits, it stays in this session and the editor says so: it never reports
 * a save that did not happen.
 *
 * Options:
 *   key: null        the storage key; the page path and editor id by default
 *   limit: 20        the number of versions kept; older ones are dropped
 *
 * Public API (editor.getPlugin('version-compare')):
 *   versions()       [{ id, label, at, html }], newest first
 *   save(label)      store the current document under a name
 *   compare()        open the compare dialog
 *   diff(from, to)   the word diff between two saved copies, or between a copy and the
 *                    text now; `'current'` means the live text
 *   restore(id)      put a saved copy back in the editor
 *   remove(id)       delete one saved copy
 *
 * The compare dialog has two selects, so any two saved copies can be compared without
 * restoring either one; the second choice can also be the text as it is now.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      versionCompare: 'Compare versions',
      versionSave: 'Save version',
      versionSaved: 'Version saved',
      versionSessionOnly: 'This browser cannot store the version. It stays for this session only.',
      versionLabel: 'Version name',
      versionList: 'Saved versions',
      versionNone: 'No saved versions yet. Save one first.',
      versionRestore: 'Restore this version',
      versionDelete: 'Delete',
      versionRestored: 'Version restored',
      versionDiff: 'Differences',
      versionIdentical: 'The two texts are the same.',
      versionFrom: 'From', versionTo: 'To', versionCurrent: 'Current text',
      versionStorage: 'Versions are stored in this browser.',
      versionEmptyName: 'Type a name for the version.',
      versionSaveButton: 'Save',
      versionDeleted: 'Version deleted'
    },
    de: {
      versionCompare: 'Versionen vergleichen',
      versionSave: 'Version speichern',
      versionSaved: 'Version gespeichert',
      versionSessionOnly: 'Dieser Browser kann die Version nicht speichern. Sie bleibt nur f\u00fcr diese Sitzung erhalten.',
      versionLabel: 'Name der Version',
      versionList: 'Gespeicherte Versionen',
      versionNone: 'Noch keine gespeicherte Version. Speichern Sie zuerst eine.',
      versionRestore: 'Diese Version wiederherstellen',
      versionDelete: 'Löschen',
      versionRestored: 'Version wiederhergestellt',
      versionDiff: 'Unterschiede',
      versionIdentical: 'Beide Texte sind gleich.',
      versionFrom: 'Von', versionTo: 'Bis', versionCurrent: 'Aktueller Text',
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

      /**
       * Writes the list. When the browser storage is full, the oldest copies are dropped and the
       * write is tried again, so the newest copy is the one that survives. The list in memory
       * changes only when a smaller list was actually stored.
       */
      function persist() {
        var list = versions;
        for (;;) {
          try {
            window.localStorage.setItem(storageKey(), JSON.stringify(list));
            versions = list;
            return true;
          } catch (e) {
            if (list.length <= 1) return false;
            list = list.slice(0, list.length - 1);
          }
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
        if (persist()) {
          ed.notify(t('versionSaved'), 'ok', 1500);
        } else {
          ed.notify(t('versionSessionOnly'), 'error', 3000);
        }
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

      /** The HTML of a saved copy, or the text as it is now; null for an unknown id. */
      function htmlOf(id) {
        if (id === 'current') return ed.getHTML();
        for (var i = 0; i < versions.length; i++) if (versions[i].id === id) return versions[i].html;
        return null;
      }

      /** The word diff between two saved copies, or between a copy and the text now. */
      function diff(fromId, toId) {
        var a = htmlOf(fromId), b = htmlOf(toId);
        if (a === null || b === null) return null;
        return AuroraDocs.diffHTML(a, b);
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

      /* ---------- dialogs ---------- */

      ed.registerModal('version-save', function (dlg, modalOpts) {
        var kit = AuroraDocs.dialog;
        var input = kit.input('text', (modalOpts && modalOpts.label) || new Date().toLocaleString());
        dlg.body.appendChild(kit.field(t('versionLabel'), input));

        kit.foot(dlg, t('versionSaveButton'), function () {
          var name = input.value.replace(/\s+/g, ' ').trim();
          if (!name) { input.focus(); ed.notify(t('versionEmptyName'), 'error'); return; }
          dlg.close();
          save(name);
        });
        setTimeout(function () { input.focus(); input.select(); }, 0);
      });

      ed.registerModal('version-compare', function (dlg) {
        var kit = AuroraDocs.dialog;
        var listBox = document.createElement('div');
        var diffBox = document.createElement('div');
        diffBox.className = 'ad-vc-diff';
        dlg.body.appendChild(makeNote(t('versionStorage')));

        // Two choices: any saved copy, or the text as it is now. The diff below follows them,
        // so two saved copies can be compared without restoring either one.
        var pickRow = document.createElement('div');
        pickRow.className = 'ad-vc-pick';
        var fromPick = kit.select([], { 'aria-label': t('versionFrom') });
        var toPick = kit.select([], { 'aria-label': t('versionTo') });
        pickRow.appendChild(kit.field(t('versionFrom'), fromPick));
        pickRow.appendChild(kit.field(t('versionTo'), toPick));
        dlg.body.appendChild(pickRow);
        dlg.body.appendChild(listBox);
        dlg.body.appendChild(diffBox);
        fromPick.addEventListener('change', function () { showDiff(fromPick.value, toPick.value); });
        toPick.addEventListener('change', function () { showDiff(fromPick.value, toPick.value); });

        /** One option per saved copy, then the text as it is now. */
        function fillPicks(fromId, toId) {
          [fromPick, toPick].forEach(function (select) {
            select.textContent = '';
            versions.forEach(function (version) {
              var option = document.createElement('option');
              option.value = version.id;
              option.textContent = version.label + ' — ' + new Date(version.at).toLocaleString();
              select.appendChild(option);
            });
            var current = document.createElement('option');
            current.value = 'current';
            current.textContent = t('versionCurrent');
            select.appendChild(current);
          });
          fromPick.value = fromId;
          toPick.value = toId;
        }

        function labelOf(id) {
          if (id === 'current') return t('versionCurrent');
          for (var i = 0; i < versions.length; i++) if (versions[i].id === id) return versions[i].label;
          return '';
        }

        function makeNote(text) {
          var p = document.createElement('p');
          p.className = 'ad-vc-note';
          p.textContent = text;
          return p;
        }

        function rebuild() {
          listBox.textContent = '';
          diffBox.textContent = '';
          if (!versions.length) {
            pickRow.hidden = true;
            listBox.appendChild(makeNote(t('versionNone')));
            return;
          }
          pickRow.hidden = false;
          var title = document.createElement('div');
          title.className = 'ad-vc-title';
          title.textContent = t('versionList');
          listBox.appendChild(title);
          versions.forEach(function (version) {
            listBox.appendChild(versionRow(version));
          });
          fillPicks(versions[0].id, 'current');
          showDiff(versions[0].id, 'current');
        }

        function versionRow(version) {
          var row = document.createElement('div');
          row.className = 'ad-vc-row';
          var name = document.createElement('div');
          name.className = 'ad-vc-label';
          name.textContent = version.label;
          row.appendChild(name);
          var when = document.createElement('div');
          when.className = 'ad-vc-when';
          when.textContent = new Date(version.at).toLocaleString();
          row.appendChild(when);
          var actions = document.createElement('div');
          actions.className = 'ad-vc-actions';
          var compare = kit.button('secondary', t('versionCompare'));
          compare.addEventListener('click', function () {
            fromPick.value = version.id;
            toPick.value = 'current';
            showDiff(version.id, 'current');
          });
          actions.appendChild(compare);
          var restore = kit.button('primary', t('versionRestore'));
          restore.addEventListener('click', function () {
            dlg.close();
            restore(version.id);
          });
          actions.appendChild(restore);
          var del = kit.button('secondary', t('versionDelete'));
          del.addEventListener('click', function () {
            remove(version.id);
            rebuild();
          });
          actions.appendChild(del);
          row.appendChild(actions);
          return row;
        }

        /** The change between the two chosen texts, word by word, from the core's diff. */
        function showDiff(fromId, toId) {
          diffBox.textContent = '';
          var result = diff(fromId, toId);
          if (!result) {
            diffBox.appendChild(makeNote(t('versionNone')));
            return;
          }
          if (!result.added && !result.removed) {
            diffBox.appendChild(makeNote(t('versionIdentical')));
            return;
          }
          var title = document.createElement('div');
          title.className = 'ad-vc-title';
          title.textContent = t('versionDiff') + ': ' + labelOf(fromId) + ' → ' + labelOf(toId);
          diffBox.appendChild(title);
          var text = document.createElement('div');
          text.className = 'ad-vc-text';
          result.segments.forEach(function (segment) {
            if (segment.type === 'same') {
              text.appendChild(document.createTextNode(' ' + segment.text));
              return;
            }
            var mark = document.createElement('span');
            mark.className = segment.type === 'add' ? 'ad-diff-add' : 'ad-diff-del';
            mark.textContent = ' ' + segment.text;
            text.appendChild(mark);
          });
          diffBox.appendChild(text);
        }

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
        diff: diff,
        restore: restore,
        remove: remove
      };
    }
  });
})(window.AuroraDocs);
