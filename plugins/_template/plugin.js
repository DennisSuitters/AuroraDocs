/* Plugin template — copy this file to plugins/my-feature/aurora-my-feature.js, add the entry to
 * plugins/manifest.json, and edit it. A plugin folder holds the source, its minified twin (written
 * by build-min.mjs), its generated demo page and any content it reads.
 *
 * Rules of the road:
 *   - Register before an editor is created: AuroraDocs.registerPlugin({...}) runs at load.
 *   - init(editor, options) runs once per editor instance and may return an API object;
 *     editor.getPlugin('my-feature') then returns that object.
 *   - Use editor.addCommand() for toolbar buttons and shortcuts, editor.on() for events,
 *     and editor.t() for every string. Ship en and de tables; a language file can
 *     translate the same keys later (see docs/TRANSLATING.md).
 *   - Remove every listener you add in destroy(), so an editor can be destroyed and the
 *     page reused. Listeners on document/window outlive the editor otherwise.
 *   - Saved content goes through editor.getHTML(), which sanitises. Never write to
 *     editor.editable and call getHTML() without passing the change through the editor's
 *     own insert helpers (insertHTML, insertNode) or the sanitiser.
 *
 * This file is not a real plugin: the build, the manifest and the checks only look for
 * plugins/<folder>/aurora-*.js, so the skeleton's name keeps it out of all of them.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { myFeature: 'My feature', myFeatureDone: 'Inserted', myFeatureDialog: 'My feature', myFeatureField: 'Text' },
    de: { myFeature: 'Meine Funktion', myFeatureDone: 'Eingefügt', myFeatureDialog: 'Meine Funktion', myFeatureField: 'Text' }
  };

  AuroraDocs.registerPlugin({
    name: 'my-feature',
    displayName: 'My feature',
    strings: strings,

    init: function (editor, options) {
      var opts = Object.assign({ greeting: 'Hello' }, options || {});
      var onKey = null;   // any listener that needs removing in destroy()

      // A toolbar button (and its shortcut). `label` is a string key, `text` is the
      // fallback label when no icon named `icon` exists.
      editor.addCommand({
        name: 'myFeature',
        group: 'insert',
        label: 'myFeature',
        icon: 'footnote',
        shortcut: 'Mod+Alt+Y',
        run: function (ed) {
          ed.insertHTML('<p>' + escapeHtml(opts.greeting) + '</p>');
          ed.notify(ed.t('myFeatureDone'), 'ok', 1500);
        }
      });

      // A dialog. editor.registerModal() adds a type for editor.openModal(type).
      editor.registerModal('my-feature', function (api) {
        var label = document.createElement('label');
        label.textContent = editor.t('myFeatureField');
        var input = document.createElement('input');
        input.type = 'text';
        input.value = opts.greeting;
        input.setAttribute('aria-label', editor.t('myFeatureField'));
        api.body.appendChild(label);
        api.body.appendChild(input);

        var insert = document.createElement('button');
        insert.type = 'button';
        insert.className = 'aurora-primary';
        insert.textContent = editor.t('insert');
        insert.addEventListener('click', function () {
          editor._restoreRange();
          editor.insertHTML('<p>' + escapeHtml(input.value) + '</p>');
          api.close();
        });
        api.foot.appendChild(insert);
      });

      // Listen to the editor and clean up after yourself.
      var onChange = function () { /* ... */ };
      editor.on('change', onChange);

      return {
        greet: function (name) {
          editor.insertHTML('<p>' + escapeHtml(name || opts.greeting) + '</p>');
        },
        open: function () { editor.openModal('my-feature'); }
      };
    },

    destroy: function () {
      // Called when the editor is destroyed. Remove page-level listeners here:
      // document.removeEventListener('keydown', onKey);
    }
  });

  function escapeHtml(value) {
    return String(value).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
})(window.AuroraDocs);
