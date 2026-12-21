/* Plugin: sign-off block. Inserts a signature block with a signature line, name, role, date and
 * an optional note. The styles are inline and use only declarations the sanitiser keeps, so the
 * block holds its shape in saved HTML and in email output.
 *
 * Saved markup:
 *   <div class="ad-signoff" style="margin:16px 0;padding:12px 14px;border:1px solid #d0d5dd;…">
 *     <div class="ad-signoff-line" style="width:240px;max-width:100%;height:1px;border:1px solid #333333;…"></div>
 *     <p class="ad-signoff-name" style="…">Ada Lovelace</p>
 *     <p class="ad-signoff-role" style="…">Lead engineer</p>
 *     <p class="ad-signoff-date" style="…">21 December 2026</p>
 *     <p class="ad-signoff-note" style="…">Signed for the release.</p>
 *   </div>
 *
 * Options: none.
 *
 * Public API (editor.getPlugin('sign-off')):
 *   insert(fields)     inserts a block at the caret; fields: { name, role, date, note };
 *                      name is required; returns the element or null
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      signOff: 'Sign-off',
      signOffTitle: 'Insert sign-off block',
      signOffName: 'Name',
      signOffRole: 'Role or title',
      signOffDate: 'Date',
      signOffNote: 'Note (optional)',
      signOffHint: 'The name is required. The other fields are optional.',
      signOffDateHint: 'For example: 21 December 2026',
      signOffInsert: 'Insert sign-off',
      signOffInserted: 'Sign-off block inserted',
      signOffAsk: 'Enter a name for the sign-off.'
    },
    de: {
      signOff: 'Unterschriftsblock',
      signOffTitle: 'Unterschriftsblock einfügen',
      signOffName: 'Name',
      signOffRole: 'Funktion oder Titel',
      signOffDate: 'Datum',
      signOffNote: 'Notiz (optional)',
      signOffHint: 'Der Name ist erforderlich. Die anderen Felder sind optional.',
      signOffDateHint: 'Zum Beispiel: 21. Dezember 2026',
      signOffInsert: 'Unterschriftsblock einfügen',
      signOffInserted: 'Unterschriftsblock eingefügt',
      signOffAsk: 'Bitte einen Namen für den Unterschriftsblock eingeben.'
    }
  };

  function paragraph(className, style, text) {
    var p = document.createElement('p');
    p.className = className;
    p.setAttribute('style', style);
    p.textContent = text;
    return p;
  }

  AuroraDocs.registerPlugin({
    name: 'sign-off',
    displayName: 'Sign-off block',
    strings: strings,

    init: function (ed) {
      var t = ed.t.bind(ed);
      var clean = AuroraDocs.dialog.clean;

      function insert(fields) {
        var data = fields && typeof fields === 'object' ? fields : {};
        var name = clean(data.name, 120);
        if (!name) {
          ed.notify(t('signOffAsk'), 'error');
          return null;
        }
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
        var date = clean(data.date, 80);
        if (date) box.appendChild(paragraph('ad-signoff-date', 'margin:0;color:#555555;font-size:13px;', date));
        var note = clean(data.note, 500);
        if (note) box.appendChild(paragraph('ad-signoff-note', 'margin:8px 0 0;font-size:13px;', note));
        if (ed._restoreRange) ed._restoreRange();
        ed.insertHTML(box.outerHTML);
        ed.notify(t('signOffInserted'), 'ok', 1500);
        return box;
      }

      ed.registerModal('sign-off', function (api) {
        var kit = AuroraDocs.dialog;
        var name = kit.input('text', undefined, { 'aria-label': t('signOffName') });
        var role = kit.input('text', undefined, { 'aria-label': t('signOffRole') });
        var date = kit.input('text', undefined, { 'aria-label': t('signOffDate'), placeholder: t('signOffDateHint') });
        var note = kit.input('text', undefined, { 'aria-label': t('signOffNote') });
        var hint = kit.hint(t('signOffHint'));
        api.body.appendChild(kit.field(t('signOffName'), name));
        api.body.appendChild(hint);
        api.body.appendChild(kit.field(t('signOffRole'), role));
        api.body.appendChild(kit.field(t('signOffDate'), date));
        api.body.appendChild(kit.field(t('signOffNote'), note));
        kit.foot(api, t('signOffInsert'), function () {
          if (!name.value.trim()) { ed.notify(t('signOffAsk'), 'error'); name.focus(); return; }
          var fields = { name: name.value, role: role.value, date: date.value, note: note.value };
          api.close();
          insert(fields);
        });
        kit.focus(name);
      });

      ed.addCommand({
        name: 'signOff', group: 'insert', type: 'button', label: 'signOff', icon: 'document-properties',
        run: function () { ed.openModal('sign-off', { title: 'signOffTitle' }); }
      });

      return { insert: insert };
    }
  });
})(window.AuroraDocs);
