/* Plugin: lorem ipsum. Inserts placeholder paragraphs at the caret.
 *
 * The words are generated, not one fixed block of text: the same count gives the same paragraphs
 * every time, so a template looks the same after a reload and a test can read it. The first
 * paragraph starts with the classic "Lorem ipsum dolor sit amet…".
 *
 * Saved markup is plain paragraphs, so nothing here needs a class or a style:
 *   <p>Lorem ipsum dolor sit amet, consectetur adipiscing elit. …</p>
 *
 * Options:
 *   paragraphs: 3   the count the dialog opens with (1 to 30)
 *
 * Public API (editor.getPlugin('lorem-ipsum')):
 *   paragraphs(count)   one string per paragraph
 *   html(count)         the same paragraphs as <p> markup
 *   insert(count)       inserts them at the caret; returns the count
 *
 * One insert is one history step, so one undo removes the whole placeholder.
 */
(function (AuroraDocs) {
  'use strict';

  var LIMIT = 30;
  var FIRST = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';
  var WORDS = ('lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor ' +
    'incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ' +
    'ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit ' +
    'voluptate velit esse cillum eu fugiat nulla pariatur excepteur sint occaecat cupidatat non ' +
    'proident sunt culpa qui officia deserunt mollit anim id est laborum').split(' ');

  var strings = {
    en: {
      loremIpsum: 'Lorem ipsum',
      loremParagraphs: 'Paragraphs',
      loremHint: 'How many paragraphs to insert (1 to 30).',
      loremInsert: 'Insert text',
      loremDone: 'Placeholder text inserted'
    },
    de: {
      loremIpsum: 'Lorem ipsum',
      loremParagraphs: 'Absätze',
      loremHint: 'Wie viele Absätze eingefügt werden (1 bis 30).',
      loremInsert: 'Text einfügen',
      loremDone: 'Platzhaltertext eingefügt'
    }
  };

  AuroraDocs.registerPlugin({
    name: 'lorem-ipsum',
    displayName: 'Lorem ipsum',
    strings: strings,

    init: function (ed, options) {
      var cfg = Object.assign({ paragraphs: 3 }, options || {});
      var t = function (key) { return ed.t(key); };

      /** A small seeded generator, so the same count always gives the same words. */
      function random(seed) {
        var state = seed % 2147483647;
        if (state <= 0) state += 2147483646;
        return function () {
          state = (state * 16807) % 2147483647;
          return state;
        };
      }

      /** A count from the option or the dialog, kept between 1 and LIMIT. */
      function countOf(value) {
        var n = Math.floor(Number(value));
        if (!isFinite(n)) n = Math.floor(Number(cfg.paragraphs));
        if (!isFinite(n)) n = 3;
        return Math.max(1, Math.min(LIMIT, n));
      }

      function sentence(rnd) {
        var length = 8 + rnd() % 6;
        var words = [];
        for (var i = 0; i < length; i++) words.push(WORDS[rnd() % WORDS.length]);
        var text = words.join(' ');
        return text.charAt(0).toUpperCase() + text.slice(1) + '.';
      }

      function paragraph(rnd) {
        var parts = [];
        var count = 3 + rnd() % 3;
        for (var i = 0; i < count; i++) parts.push(sentence(rnd));
        return parts.join(' ');
      }

      function paragraphs(count) {
        var n = countOf(count);
        var rnd = random(7);
        var out = [];
        for (var i = 0; i < n; i++) out.push(paragraph(rnd));
        if (out.length) out[0] = FIRST + ' ' + out[0];
        return out;
      }

      function htmlOf(count) {
        return paragraphs(count).map(function (text) {
          return '<p>' + text + '</p>';
        }).join('');
      }

      function insert(count) {
        var list = paragraphs(count);
        if (ed._restoreRange) ed._restoreRange();
        ed.insertHTML(htmlOf(list.length));
        ed.notify(t('loremDone'), 'ok', 1500);
        return list.length;
      }

      ed.registerModal('lorem-ipsum', function (dlg) {
        var kit = AuroraDocs.dialog;
        var field = kit.input('number', String(countOf(cfg.paragraphs)), {
          min: '1',
          max: String(LIMIT),
          step: '1',
          'aria-label': t('loremParagraphs')
        });
        dlg.body.appendChild(kit.field(t('loremParagraphs'), field));
        var hint = document.createElement('p');
        hint.textContent = t('loremHint');
        dlg.body.appendChild(hint);
        kit.foot(dlg, t('loremInsert'), function () {
          var count = countOf(field.value);
          dlg.close();
          insert(count);
        });
        setTimeout(function () { field.focus(); field.select(); }, 0);
      });

      ed.addCommand({
        name: 'loremIpsum',
        group: 'insert',
        type: 'button',
        label: 'loremIpsum',
        icon: 'lorem-ipsum',
        run: function () {
          ed.openModal('lorem-ipsum', { title: 'loremIpsum' });
        }
      });

      return {
        paragraphs: paragraphs,
        html: htmlOf,
        insert: insert
      };
    }
  });
})(window.AuroraDocs);
