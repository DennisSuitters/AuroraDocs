/* Plugin: live theme selector. A toolbar control that switches the editor's theme
 * on the fly, without reloading. The themes come from options.themes, so you can
 * add your own; each entry is {id, label, vars} where vars are CSS custom
 * properties applied to the editor root (for example {'--aurora-bg': '#fff8e7'}).
 *
 * Options: {themes: [...] (default light, dark, sepia), current: 'light',
 *           onChange: fn(themeId, theme)}
 * Also exposes api.themes(), api.current(), api.set(id).
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      themeLabel: 'Theme', themeDefault: 'Light', themeDark: 'Dark', themeHC: 'High contrast', themeSepia: 'Sepia',
      themeCurrent: 'Current theme'
    },
    de: {
      themeLabel: 'Design',
      themeDefault: 'Hell',
      themeDark: 'Dunkel',
      themeHC: 'Kontrastreich',
      themeSepia: 'Sepia',
      themeCurrent: 'Aktuelles Design'
    }
  };

  // Built-in themes. 'light', 'dark' and 'hc' map to the stylesheet's own themes; 'sepia' is a
  // custom-variable theme so it shows the variable path works end to end.
  var BUILTIN = [
    { id: 'light', labelKey: 'themeDefault' },
    { id: 'dark', labelKey: 'themeDark' },
    { id: 'hc', labelKey: 'themeHC' },
    { id: 'sepia', labelKey: 'themeSepia', vars: {
      '--aurora-bg': '#fbf4e4', '--aurora-fg': '#4a3b26', '--aurora-muted': '#7d6a4c',
      '--aurora-border': '#dccfb0', '--aurora-tb-bg': '#f3e9d2', '--aurora-status-bg': '#efe4c8'
    } }
  ];

  AuroraDocs.registerPlugin({
    name: 'theme-select',
    displayName: 'Theme',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ themes: null, current: null, onChange: null }, opts || {});
      var themes = (cfg.themes || BUILTIN).map(function (t) {
        return { id: t.id, label: t.label || (t.labelKey ? ed.t(t.labelKey) : t.id), vars: t.vars || null };
      });
      var byId = {};
      themes.forEach(function (t) { byId[t.id] = t; });

      var currentId = cfg.current || ed.options.theme || 'light';

      // Apply a theme. A theme with vars sets them on the root; the stylesheet's own
      // light/dark themes are selected by class, with any vars cleared.
      function apply(id) {
        var t = byId[id];
        if (!t) return false;
        var root = ed.root;
        // Clear variables set by a previous custom theme so themes never leak into each other.
        Array.prototype.slice.call(root.style).forEach(function (prop) {
          if (prop.indexOf('--aurora-') === 0) root.style.removeProperty(prop);
        });
        var base = t.vars ? 'custom' : (id === 'dark' ? 'dark' : id === 'hc' ? 'hc' : 'light');
        ed.setTheme(base, t.vars || null);
        currentId = id;
        ed.root.setAttribute('data-theme-name', id);
        ed.emit('themechange', { id: id, label: t.label });
        if (typeof cfg.onChange === 'function') cfg.onChange.call(ed, id, t);
        return true;
      }

      ed.addCommand({
        name: 'theme-select', group: 'view', type: 'font', label: 'themeLabel', icon: 'theme-select',
        text: 'themeDefault',
        popover: function () {
          var wrap = AuroraDocs.make('div', { class: 'aurora-palette-title-wrap' });
          var list = ed._listPopover(themes.map(function (t) {
            return { label: t.label, value: t.id, checked: t.id === currentId };
          }), function (id) { apply(id); refreshLabel(); });
          wrap.appendChild(list);
          return wrap;
        }
      });

      function refreshLabel() {
        var el = ed.root.querySelector('button[data-cmd="theme-select"] .aurora-btn-text');
        var btn = ed.root.querySelector('button[data-cmd="theme-select"]');
        var t = byId[currentId];
        if (el && t) el.textContent = t.label;
        // The editor's theme can be 'auto' or a custom theme that is not in this list. Keep the
        // visible label in the accessible name so label-in-name checks still pass.
        if (btn) {
          var label = t ? t.label : (el && el.textContent ? el.textContent : ed.t('themeDefault'));
          btn.setAttribute('aria-label', ed.t('themeLabel') + ': ' + label);
        }
      }

      ed.on('ready', function () {
        // Re-apply the starting theme once the toolbar exists, so the label matches.
        apply(currentId);
        refreshLabel();
      });

      return {
        themes: function () { return themes.map(function (t) { return { id: t.id, label: t.label }; }); },
        current: function () { return currentId; },
        set: function (id) { var ok = apply(id); if (ok) refreshLabel(); return ok; }
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);
