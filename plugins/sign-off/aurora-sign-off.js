/* Plugin: sign-off block. Inserts a signature block with a signature line, name, role, date and
 * an optional note. The styles are inline and use only declarations the sanitiser keeps, so the
 * block holds its shape in saved HTML and in email output.
 *
 * Saved markup:
 *   <div class="ad-signoff" style="margin:16px 0;padding:12px 14px;border:1px solid #d0d5dd;…">
 *     <div class="ad-signoff-line" style="width:240px;max-width:100%;height:1px;border:1px solid #333333;…"></div>
 *     <p class="ad-signoff-name" style="…">Ada Lovelace</p>
 *     <p class="ad-signoff-role" style="…">Lead engineer</p>
 *     <time class="ad-signoff-date" datetime="2026-12-21" style="…">21 December 2026</time>
 *     <p class="ad-signoff-note" style="…">Signed for the release.</p>
 *   </div>
 *
 * An ISO date YYYY-MM-DD is shown in the editor language and kept in datetime. Free text stays
 * as written and carries no datetime.
 *
 * Options: none.
 *
 * Public API (editor.getPlugin('sign-off')):
 *   insert(fields)     inserts a block at the caret; fields: { name, role, date, note };
 *                      name is required; returns the element or null
 *   edit(target?)      opens an existing .ad-signoff in the dialog; the one at the caret by default
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      signOff: 'Sign-off',
      signOffTitle: 'Insert sign-off block',
      signOffEditTitle: 'Edit sign-off block',
      signOffName: 'Name',
      signOffRole: 'Role or title',
      signOffDate: 'Date',
      signOffNote: 'Note (optional)',
      signOffHint: 'The name is required. The other fields are optional.',
      signOffDateHint: 'Use YYYY-MM-DD for a dated block, or type a date as text.',
      signOffInsert: 'Insert sign-off',
      signOffInserted: 'Sign-off block inserted',
      signOffUpdate: 'Save changes',
      signOffUpdated: 'Sign-off block updated',
      signOffAsk: 'Enter a name for the sign-off.',
      signOffNotFound: 'There is no sign-off block here to edit.'
    },
    de: {
      signOff: 'Unterschriftsblock',
      signOffTitle: 'Unterschriftsblock einfügen',
      signOffEditTitle: 'Unterschriftsblock bearbeiten',
      signOffName: 'Name',
      signOffRole: 'Funktion oder Titel',
      signOffDate: 'Datum',
      signOffNote: 'Notiz (optional)',
      signOffHint: 'Der Name ist erforderlich. Die anderen Felder sind optional.',
      signOffDateHint: 'JJJJ-MM-TT für ein Datum mit Zeitangabe verwenden oder das Datum als Text eingeben.',
      signOffInsert: 'Unterschriftsblock einfügen',
      signOffInserted: 'Unterschriftsblock eingefügt',
      signOffUpdate: 'Änderungen speichern',
      signOffUpdated: 'Unterschriftsblock aktualisiert',
      signOffAsk: 'Bitte einen Namen für den Unterschriftsblock eingeben.',
      signOffNotFound: 'Hier gibt es keinen Unterschriftsblock zum Bearbeiten.'
    }
  };

  function paragraph(className, style, text) {
    var p = document.createElement('p');
    p.className = className;
    p.setAttribute('style', style);
    p.textContent = text;
    return p;
  }

  function isoParts(value) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value == null ? '' : value).trim());
    if (!match) return null;
    var year = Number(match[1]);
    var month = Number(match[2]);
    var day = Number(match[3]);
    var date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return { iso: match[0], date: date };
  }

  function localeFor(lang) {
    var value = String(lang || 'en').toLowerCase();
    if (value.indexOf('en') === 0) return 'en-GB';
    if (value.indexOf('de') === 0) return 'de-DE';
    return String(lang || 'en');
  }

  function formatDate(value, lang) {
    var parsed = isoParts(value);
    if (!parsed) return null;
    try {
      return new Intl.DateTimeFormat(localeFor(lang), {
        day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
      }).format(parsed.date);
    } catch (e) {
      return parsed.iso;
    }
  }

  function todayISO() {
    var now = new Date();
    var month = now.getMonth() + 1;
    var day = now.getDate();
    return now.getFullYear() + '-' + (month < 10 ? '0' : '') + month + '-' + (day < 10 ? '0' : '') + day;
  }

  AuroraDocs.registerPlugin({
    name: 'sign-off',
    displayName: 'Sign-off block',
    strings: strings,

    init: function (ed) {
      var t = ed.t.bind(ed);
      var clean = AuroraDocs.dialog.clean;

      function dateElement(value) {
        var raw = clean(value, 80);
        if (!raw) return null;
        var time = document.createElement('time');
        time.className = 'ad-signoff-date';
        time.setAttribute('style', 'margin:0;color:#555555;font-size:13px;display:block;');
        var display = formatDate(raw, ed.options.lang);
        if (display) {
          time.setAttribute('datetime', raw);
          time.textContent = display;
        } else {
          time.textContent = raw;
        }
        return time;
      }

      function createBox(fields) {
        var data = fields && typeof fields === 'object' ? fields : {};
        var name = clean(data.name, 120);
        if (!name) return null;
        var box = document.createElement('div');
        box.classList.add('ad-signoff');
        box.setAttribute('style', 'margin:16px 0;padding:12px 14px;border:1px solid #d0d5dd;background-color:#ffffff;max-width:360px;');
        var line = document.createElement('div');
        line.classList.add('ad-signoff-line');
        line.setAttribute('style', 'width:240px;max-width:100%;height:1px;border:1px solid #333333;margin:0 0 22px;');
        box.appendChild(line);
        box.appendChild(paragraph('ad-signoff-name', 'margin:0 0 2px;font-weight:700;font-size:16px;', name));
        var role = clean(data.role, 120);
        if (role) box.appendChild(paragraph('ad-signoff-role', 'margin:0 0 2px;color:#555555;', role));
        var date = dateElement(data.date);
        if (date) box.appendChild(date);
        var note = clean(data.note, 500);
        if (note) box.appendChild(paragraph('ad-signoff-note', 'margin:8px 0 0;font-size:13px;', note));
        return box;
      }

      function insert(fields) {
        var box = createBox(fields);
        if (!box) {
          ed.notify(t('signOffAsk'), 'error');
          return null;
        }
        if (ed._restoreRange) ed._restoreRange();
        ed.insertHTML(box.outerHTML);
        ed.notify(t('signOffInserted'), 'ok', 1500);
        return box;
      }

      function dataOf(box) {
        if (!box || !box.classList || !box.classList.contains('ad-signoff')) return null;
        var nameEl = box.querySelector('.ad-signoff-name');
        var roleEl = box.querySelector('.ad-signoff-role');
        var dateEl = box.querySelector('.ad-signoff-date');
        var noteEl = box.querySelector('.ad-signoff-note');
        return {
          name: nameEl ? String(nameEl.textContent || '').trim() : '',
          role: roleEl ? String(roleEl.textContent || '').trim() : '',
          date: dateEl ? String(dateEl.getAttribute('datetime') || dateEl.textContent || '').trim() : '',
          note: noteEl ? String(noteEl.textContent || '').trim() : ''
        };
      }

      function signOffAt(node) {
        if (!node) return null;
        if (node.nodeType === 3) node = node.parentNode;
        var box = node && node.closest ? node.closest('.ad-signoff') : null;
        return box && ed.editable.contains(box) ? box : null;
      }

      function signOffAtCaret(editor) {
        var target = editor || ed;
        var range = target._currentRange ? target._currentRange() : null;
        if (!range) return null;
        var found = signOffAt(range.startContainer) || signOffAt(range.endContainer);
        if (found) return found;
        if (range.collapsed) return null;
        var common = range.commonAncestorContainer;
        if (common && common.nodeType === 3) common = common.parentNode;
        var inside = common && common.nodeType === 1 && common.querySelector
          ? common.querySelector('.ad-signoff') : null;
        return inside && ed.editable.contains(inside) ? inside : null;
      }

      function openDialog(target) {
        if (target) ed.openModal('sign-off', { title: 'signOffEditTitle', target: target });
        else ed.openModal('sign-off', { title: 'signOffTitle' });
      }

      function edit(target) {
        var box = target || signOffAtCaret(ed);
        if (!box || !ed.editable.contains(box)) {
          ed.notify(t('signOffNotFound'), 'error');
          return false;
        }
        openDialog(box);
        return true;
      }

      function replace(target, fields) {
        var box = createBox(fields);
        if (!box) {
          ed.notify(t('signOffAsk'), 'error');
          return null;
        }
        if (ed._pushHistory) ed._pushHistory();
        if (target && target.parentNode && ed.editable.contains(target)) {
          target.parentNode.replaceChild(box, target);
        } else {
          if (ed._restoreRange) ed._restoreRange();
          ed.insertHTML(box.outerHTML);
          ed.notify(t('signOffInserted'), 'ok', 1500);
          return box;
        }
        ed.afterEdit();
        ed.notify(t('signOffUpdated'), 'ok', 1500);
        return box;
      }

      ed.registerModal('sign-off', function (api, opts) {
        var kit = AuroraDocs.dialog;
        var target = opts && opts.target && ed.editable.contains(opts.target) ? opts.target : null;
        var initial = target ? dataOf(target) : null;
        var name = kit.input('text', initial ? initial.name : undefined, { 'aria-label': t('signOffName') });
        var role = kit.input('text', initial ? initial.role : undefined, { 'aria-label': t('signOffRole') });
        var date = kit.input('text', initial ? initial.date : todayISO(), {
          'aria-label': t('signOffDate'), placeholder: t('signOffDateHint')
        });
        var note = kit.input('text', initial ? initial.note : undefined, { 'aria-label': t('signOffNote') });
        var hint = kit.hint(t('signOffHint'));
        api.body.appendChild(kit.field(t('signOffName'), name));
        api.body.appendChild(hint);
        api.body.appendChild(kit.field(t('signOffRole'), role));
        api.body.appendChild(kit.field(t('signOffDate'), date));
        api.body.appendChild(kit.field(t('signOffNote'), note));
        kit.foot(api, target ? t('signOffUpdate') : t('signOffInsert'), function () {
          if (!name.value.trim()) { ed.notify(t('signOffAsk'), 'error'); name.focus(); return; }
          var fields = { name: name.value, role: role.value, date: date.value, note: note.value };
          api.close();
          if (target && ed.editable.contains(target)) replace(target, fields);
          else insert(fields);
        });
        kit.focus(name);
      });

      function onDblClick(event) {
        var box = signOffAt(event.target);
        if (!box) return;
        event.preventDefault();
        openDialog(box);
      }
      ed.editable.addEventListener('dblclick', onDblClick);
      ed.on('destroy', function () {
        ed.editable.removeEventListener('dblclick', onDblClick);
      });

      ed.addCommand({
        name: 'signOff', group: 'insert', type: 'button', label: 'signOff', icon: 'document-properties',
        run: function (editor) {
          var target = signOffAtCaret(editor || ed);
          if (target) openDialog(target);
          else openDialog(null);
        }
      });

      return { insert: insert, edit: edit };
    }
  });
})(window.AuroraDocs);
