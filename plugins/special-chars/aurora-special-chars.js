/* Plugin: special characters. A searchable picker with currency, math, arrows, punctuation and
 * common symbols, inserted as plain text at the caret.
 *
 * Options: none.
 *
 * Public API (editor.getPlugin('special-chars')):
 *   groups()          the group labels, in picker order
 *   search(query)     [{ char, name, group }] matching a character, name or group
 *   insert(char)      inserts a character as text at the caret; returns true
 */
(function (AuroraDocs) {
  'use strict';

  var GROUPS = [
    { label: 'scCurrency', items: [
      ['€', 'Euro sign', 'Euro-Zeichen'], ['£', 'Pound sign', 'Pfundzeichen'],
      ['¥', 'Yen sign', 'Yen-Zeichen'], ['$', 'Dollar sign', 'Dollarzeichen'],
      ['¢', 'Cent sign', 'Cent-Zeichen'], ['₹', 'Indian rupee sign', 'Indisches Rupie-Zeichen'],
      ['₽', 'Russian ruble sign', 'Russisches Rubel-Zeichen'], ['₩', 'Won sign', 'Won-Zeichen'],
      ['₿', 'Bitcoin sign', 'Bitcoin-Zeichen'], ['₺', 'Turkish lira sign', 'Türkisches Lira-Zeichen'],
      ['¤', 'Currency sign', 'Währungszeichen'], ['₴', 'Hryvnia sign', 'Hrywnja-Zeichen']
    ] },
    { label: 'scMath', items: [
      ['±', 'Plus-minus sign', 'Plus-minus-Zeichen'], ['×', 'Multiplication sign', 'Malzeichen'],
      ['÷', 'Division sign', 'Divisionszeichen'], ['≈', 'Almost equal to', 'Ungefähr gleich'],
      ['≠', 'Not equal to', 'Ungleich'], ['≤', 'Less than or equal to', 'Kleiner oder gleich'],
      ['≥', 'Greater than or equal to', 'Größer oder gleich'], ['∞', 'Infinity', 'Unendlich'],
      ['∑', 'Summation', 'Summe'], ['∏', 'Product', 'Produkt'],
      ['√', 'Square root', 'Quadratwurzel'], ['∂', 'Partial derivative', 'Partielle Ableitung'],
      ['∆', 'Increment', 'Delta'], ['∫', 'Integral', 'Integral'],
      ['°', 'Degree sign', 'Gradzeichen'], ['µ', 'Micro sign', 'Mikro-Zeichen']
    ] },
    { label: 'scArrows', items: [
      ['←', 'Left arrow', 'Pfeil nach links'], ['→', 'Right arrow', 'Pfeil nach rechts'],
      ['↑', 'Up arrow', 'Pfeil nach oben'], ['↓', 'Down arrow', 'Pfeil nach unten'],
      ['↔', 'Left-right arrow', 'Pfeil nach links und rechts'], ['⇐', 'Left double arrow', 'Doppelpfeil nach links'],
      ['⇒', 'Right double arrow', 'Doppelpfeil nach rechts'], ['⇔', 'Left-right double arrow', 'Doppelpfeil nach links und rechts'],
      ['↗', 'Up-right arrow', 'Pfeil nach oben rechts'], ['↘', 'Down-right arrow', 'Pfeil nach unten rechts'],
      ['↖', 'Up-left arrow', 'Pfeil nach oben links'], ['↙', 'Down-left arrow', 'Pfeil nach unten links'],
      ['↩', 'Return arrow', 'Rückläufer'], ['↪', 'Forward arrow', 'Weiterleitungspfeil']
    ] },
    { label: 'scPunctuation', items: [
      ['—', 'Em dash', 'Gedankenstrich'], ['–', 'En dash', 'Halbgeviertstrich'],
      ['…', 'Ellipsis', 'Auslassungspunkte'], ['•', 'Bullet', 'Aufzählungszeichen'],
      ['·', 'Middle dot', 'Mittelpunkt'], ['«', 'Left guillemet', 'Guillemet links'],
      ['»', 'Right guillemet', 'Guillemet rechts'], ['“', 'Left double quotation mark', 'Deutsches Anführungszeichen unten'],
      ['”', 'Right double quotation mark', 'Deutsches Anführungszeichen oben'], ['‘', 'Left single quotation mark', 'Einfaches Anführungszeichen unten'],
      ['’', 'Right single quotation mark', 'Einfaches Anführungszeichen oben'], ['¡', 'Inverted exclamation mark', 'Umgekehrtes Ausrufezeichen'],
      ['¿', 'Inverted question mark', 'Umgekehrtes Fragezeichen'], ['§', 'Section sign', 'Paragraphenzeichen'],
      ['¶', 'Pilcrow sign', 'Absatzzeichen'], ['†', 'Dagger', 'Dolchzeichen'],
      ['‡', 'Double dagger', 'Doppeldolch'], ['′', 'Prime', 'Strich'], ['″', 'Double prime', 'Doppelstrich']
    ] },
    { label: 'scSymbols', items: [
      ['©', 'Copyright sign', 'Urheberrechtszeichen'], ['®', 'Registered sign', 'Eingetragenes Warenzeichen'],
      ['™', 'Trademark sign', 'Warenzeichen'], ['✓', 'Check mark', 'Häkchen'],
      ['✔', 'Heavy check mark', 'Kräftiges Häkchen'], ['✗', 'Ballot X', 'Kreuzzeichen'],
      ['★', 'Filled star', 'Gefüllter Stern'], ['☆', 'White star', 'Leerer Stern'],
      ['♥', 'Heart', 'Herz'], ['♪', 'Music note', 'Note'],
      ['☀', 'Sun', 'Sonne'], ['☎', 'Telephone', 'Telefon'],
      ['✉', 'Envelope', 'Briefumschlag'], ['⚠', 'Warning sign', 'Warnzeichen'],
      ['ℹ', 'Information sign', 'Informationszeichen'], ['☺', 'Smiling face', 'Lächelndes Gesicht']
    ] }
  ];

  var strings = {
    en: {
      specialChars: 'Special characters',
      specialCharsTitle: 'Special characters',
      specialCharsHint: 'Choose a character to insert at the caret.',
      specialCharsSearch: 'Search characters',
      specialCharsSearchPlaceholder: 'Currency, arrows, math…',
      specialCharsNoResults: 'No character matches your search.',
      specialCharsClose: 'Close',
      specialCharsInserted: 'Character inserted',
      scCurrency: 'Currency',
      scMath: 'Math',
      scArrows: 'Arrows',
      scPunctuation: 'Punctuation',
      scSymbols: 'Symbols'
    },
    de: {
      specialChars: 'Sonderzeichen',
      specialCharsTitle: 'Sonderzeichen',
      specialCharsHint: 'Ein Zeichen auswählen und an der Schreibmarke einfügen.',
      specialCharsSearch: 'Zeichen suchen',
      specialCharsSearchPlaceholder: 'Währung, Pfeile, Mathematik…',
      specialCharsNoResults: 'Kein Zeichen passt zur Suche.',
      specialCharsClose: 'Schließen',
      specialCharsInserted: 'Zeichen eingefügt',
      scCurrency: 'Währung',
      scMath: 'Mathematik',
      scArrows: 'Pfeile',
      scPunctuation: 'Satzzeichen',
      scSymbols: 'Symbole'
    }
  };

  AuroraDocs.registerPlugin({
    name: 'special-chars',
    displayName: 'Special characters',
    strings: strings,

    init: function (ed) {
      var t = function (key, vars) { return ed.t(key, vars); };

      function all() {
        var lang = ed.options.lang;
        var out = [];
        GROUPS.forEach(function (group) {
          var label = t(group.label);
          group.items.forEach(function (row) {
            var name = String(lang === 'de' ? row[2] : row[1]);
            out.push({
              char: row[0],
              name: name,
              group: label,
              hay: (row[0] + ' ' + name + ' ' + label).toLowerCase()
            });
          });
        });
        return out;
      }

      function entries() {
        return all().map(function (item) {
          return { char: item.char, name: item.name, group: item.group };
        });
      }

      function search(query) {
        var q = String(query == null ? '' : query).trim().toLowerCase();
        return all().filter(function (item) {
          return !q || item.hay.indexOf(q) >= 0;
        }).map(function (item) {
          return { char: item.char, name: item.name, group: item.group };
        });
      }

      function insert(ch) {
        var value = String(ch == null ? '' : ch).slice(0, 16);
        if (!value) return false;
        if (ed._restoreRange) ed._restoreRange();
        ed.insertText(value);
        ed.notify(t('specialCharsInserted'), 'ok', 1500);
        return true;
      }

      ed.registerModal('special-chars', function (api) {
        var kit = AuroraDocs.dialog;
        var searchInput = kit.input('search', '', {
          placeholder: t('specialCharsSearchPlaceholder'),
          'aria-label': t('specialCharsSearch')
        });
        var hint = document.createElement('p');
        hint.textContent = t('specialCharsHint');
        var status = document.createElement('p');
        status.className = 'aurora-field-hint';
        status.setAttribute('role', 'status');
        status.hidden = true;
        status.textContent = t('specialCharsNoResults');
        api.body.appendChild(hint);
        api.body.appendChild(kit.field(t('specialCharsSearch'), searchInput));
        api.body.appendChild(status);

        var sections = [];
        var byGroup = {};
        all().forEach(function (item) {
          (byGroup[item.group] || (byGroup[item.group] = [])).push(item);
        });
        GROUPS.forEach(function (group) {
          var label = t(group.label);
          var section = document.createElement('section');
          section.className = 'ad-special-group';
          var heading = document.createElement('h4');
          heading.textContent = label;
          section.appendChild(heading);
          var grid = document.createElement('div');
          grid.className = 'ad-special-grid';
          var buttons = [];
          (byGroup[label] || []).forEach(function (item) {
            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'aurora-secondary';
            button.textContent = item.char;
            button.setAttribute('aria-label', item.name);
            button.title = item.name;
            button.addEventListener('click', function () {
              api.close();
              insert(item.char);
            });
            grid.appendChild(button);
            buttons.push({ button: button, hay: item.hay });
          });
          section.appendChild(grid);
          api.body.appendChild(section);
          sections.push({ section: section, buttons: buttons });
        });

        var cancel = kit.button('secondary', t('specialCharsClose'));
        cancel.addEventListener('click', api.close);
        api.foot.appendChild(cancel);

        function filter() {
          var q = searchInput.value.trim().toLowerCase();
          var shown = 0;
          sections.forEach(function (item) {
            var visible = 0;
            item.buttons.forEach(function (entry) {
              var match = !q || entry.hay.indexOf(q) >= 0;
              entry.button.hidden = !match;
              if (match) visible++;
            });
            item.section.hidden = !visible;
            shown += visible;
          });
          status.hidden = shown > 0;
        }
        searchInput.addEventListener('input', filter);
        setTimeout(function () { searchInput.focus(); }, 0);
      });

      ed.addCommand({
        name: 'specialChars', group: 'insert', type: 'button', label: 'specialChars', icon: 'emoji',
        run: function () { ed.openModal('special-chars', { title: 'specialCharsTitle' }); }
      });

      return {
        groups: function () { return GROUPS.map(function (group) { return t(group.label); }); },
        search: search,
        insert: insert
      };
    }
  });
})(window.AuroraDocs);
