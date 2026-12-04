/* Plugin: spell-check toggle. A toolbar button that turns the browser's own spell
 * checker on or off for the editor. The state is saved per editor and restored
 * on load. It uses the native spellcheck attribute, so the browser does the
 * checking and offers its own suggestions.
 *
 * Options: {enabled: true, lang: null (sets the lang attribute when given), onChange: fn(on)}
 * Also exposes api.enabled(), api.setEnabled(on), api.toggle().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { spellOn: 'Spell check on', spellOff: 'Spell check off', spellcheck: 'Spell check' },
    de: {
      spellOn: 'Rechtschreibprüfung an',
      spellOff: 'Rechtschreibprüfung aus',
      spellcheck: 'Rechtschreibprüfung'
    }
  };

  AuroraDocs.registerPlugin({
    name: 'spellcheck',
    displayName: 'Spell check',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ enabled: true, lang: null, onChange: null }, opts || {});
      var key = 'aurora-spellcheck-' + (ed.root.id || 'default');
      var on = cfg.enabled;
      try {
        var saved = window.localStorage && localStorage.getItem(key);
        if (saved === 'on' || saved === 'off') on = saved === 'on';
      } catch (e) { /* storage may be blocked; keep the option value */ }

      function paint() {
        ed.editable.setAttribute('spellcheck', on ? 'true' : 'false');
        if (cfg.lang) ed.editable.setAttribute('lang', cfg.lang);
        // The toolbar button's pressed state comes from the command's active() hook; the core owns it.
        ed._updateButtonStates && ed._updateButtonStates();
      }

      function setEnabled(value) {
        on = !!value;
        try { if (window.localStorage) localStorage.setItem(key, on ? 'on' : 'off'); } catch (e) { /* ignore */ }
        paint();
        ed.emit('spellcheck', { enabled: on });
        if (typeof cfg.onChange === 'function') cfg.onChange.call(ed, on);
        return on;
      }

      ed.addCommand({
        name: 'spellcheck', group: 'view', label: 'spellcheck', type: 'button',
        active: function () { return on; },
        run: function () { setEnabled(!on); }
      });

      ed.on('ready', paint);
      paint();

      return {
        enabled: function () { return on; },
        setEnabled: setEnabled,
        toggle: function () { return setEnabled(!on); }
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);
