/* Plugin: slug history and redirects. It watches the content-meta plugin and records every slug
 * change, so a host can write a redirect from the old address to the new one.
 *
 * Nothing is sent anywhere and nothing is written into the document. The record lives in the
 * editor's data store under `cms.slugHistory`:
 *   { current: 'new-page', entries: [{ from: 'old-page', to: 'new-page', at: '2026-01-01T…' }] }
 *
 * Options (pluginOptions.slugHistory):
 *   prefix: '/'   put before each slug in redirects()
 *   max: 100      history entries kept; the oldest is dropped first
 *
 * Public API (editor.getPlugin('slug-history')):
 *   current()     the slug in force now
 *   history()     the entries, newest first
 *   redirects()   [{ from: '/old-page', to: '/new-page' }] with the configured prefix
 *   reset()       clears the history, keeps the current slug
 *
 * Events: `slughistory:change` with the new record.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      slugHistoryBtn: 'Slug history',
      slugHistoryTitle: 'Slug history and redirects',
      slugHistoryCurrent: 'Current slug: {slug}',
      slugHistoryNoSlug: 'No slug is set yet.',
      slugHistoryEmpty: 'No slug has changed yet.',
      slugHistoryAt: 'Changed {when}',
      slugHistoryClear: 'Clear history',
      slugHistoryCleared: 'Slug history cleared.',
      slugHistoryClose: 'Close'
    },
    de: {
      slugHistoryBtn: 'Slug-Verlauf',
      slugHistoryTitle: 'Slug-Verlauf und Weiterleitungen',
      slugHistoryCurrent: 'Aktueller Slug: {slug}',
      slugHistoryNoSlug: 'Es ist noch kein Slug gesetzt.',
      slugHistoryEmpty: 'Der Slug wurde noch nicht geändert.',
      slugHistoryAt: 'Geändert {when}',
      slugHistoryClear: 'Verlauf löschen',
      slugHistoryCleared: 'Slug-Verlauf gelöscht.',
      slugHistoryClose: 'Schließen'
    }
  };

  var KEY = 'cms.slugHistory';
  var SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

  function make(tag, attrs, text) { return AuroraContentIndex.make(tag, attrs, text); }

  function number(value, fallback, min, max) {
    var n = Number(value);
    if (!isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  AuroraDocs.registerPlugin({
    name: 'slug-history',
    displayName: 'Slug history',
    version: '1.0.0',
    strings: strings,
    init: function (ed, opts) {
      var all = (ed.options && ed.options.pluginOptions) || {};
      var cfg = Object.assign({ prefix: '/', max: 100 }, all.slugHistory || {}, all['slug-history'] || {}, opts || {});
      cfg.max = number(cfg.max, 100, 1, 500);
      cfg.prefix = String(cfg.prefix == null ? '/' : cfg.prefix);
      var t = function (key, vars) { return ed.t(key, vars); };
      var state = read();
      var seed = metaSlug();
      if (seed) state.current = seed;

      function read() {
        var saved = ed.getData(KEY);
        var out = { current: '', entries: [] };
        if (!saved || typeof saved !== 'object') return out;
        if (typeof saved.current === 'string' && SLUG.test(saved.current)) out.current = saved.current;
        if (Array.isArray(saved.entries)) {
          saved.entries.forEach(function (row) {
            if (out.entries.length >= cfg.max) return;
            if (!row || typeof row !== 'object') return;
            if (typeof row.from !== 'string' || !SLUG.test(row.from)) return;
            if (typeof row.to !== 'string' || !SLUG.test(row.to)) return;
            out.entries.push({
              from: row.from,
              to: row.to,
              at: typeof row.at === 'string' ? row.at : ''
            });
          });
        }
        return out;
      }

      /** The slug content-meta holds, whether or not its plugin is loaded. */
      function metaSlug() {
        try {
          var plugin = typeof ed.getPlugin === 'function' ? ed.getPlugin('content-meta') : null;
          if (plugin && typeof plugin.get === 'function') {
            var value = plugin.get();
            if (value && typeof value.slug === 'string') return value.slug;
          }
        } catch (e) { /* no content-meta in this editor */ }
        var meta = ed.getData('cms.meta');
        return meta && typeof meta === 'object' && typeof meta.slug === 'string' ? meta.slug : '';
      }

      function copy() {
        return {
          current: state.current,
          entries: state.entries.map(function (row) { return { from: row.from, to: row.to, at: row.at }; })
        };
      }

      function save() {
        ed.setData(KEY, copy());
        ed.emit('slughistory:change', copy());
      }

      function apply(next) {
        next = String(next == null ? '' : next).trim();
        if (next === state.current) return;
        var previous = state.current;
        // Clearing the slug removes the address; it is not a redirect to the site root.
        if (previous && next) {
          state.entries.unshift({ from: previous, to: next, at: new Date().toISOString() });
          state.entries = state.entries.slice(0, cfg.max);
        }
        state.current = next;
        save();
      }

      function onChange(meta) {
        apply(meta && typeof meta.slug === 'string' ? meta.slug : '');
      }

      ed.on('contentmeta:change', onChange);
      // destroy() runs outside init, so the listener is kept on the editor for it to remove.
      ed._slugHistoryOnChange = onChange;

      function redirects() {
        return state.entries.map(function (row) {
          return { from: cfg.prefix + row.from, to: cfg.prefix + row.to };
        });
      }

      function reset() {
        if (!state.entries.length) return;
        state.entries = [];
        save();
      }

      ed.addCommand({
        name: 'slugHistory',
        group: 'plugin',
        type: 'button',
        label: 'slugHistoryBtn',
        icon: 'revisions',
        run: function (editor) { editor.openModal('slug-history', { title: 'slugHistoryTitle' }); }
      });

      ed.registerModal('slug-history', function (api) {
        var current = state.current
          ? t('slugHistoryCurrent', { slug: state.current })
          : t('slugHistoryNoSlug');
        api.body.appendChild(make('p', { class: 'aurora-sh-current', role: 'status', text: current }));

        if (!state.entries.length) {
          api.body.appendChild(make('p', { class: 'aurora-sh-empty', text: t('slugHistoryEmpty') }));
        } else {
          var list = make('ul', { class: 'aurora-sh-list', 'aria-label': t('slugHistoryTitle') });
          state.entries.forEach(function (row) {
            var item = make('li', { class: 'aurora-sh-row' });
            item.appendChild(make('span', { class: 'aurora-sh-from', text: cfg.prefix + row.from }));
            item.appendChild(make('span', { class: 'aurora-sh-arrow', text: ' → ' }));
            item.appendChild(make('span', { class: 'aurora-sh-to', text: cfg.prefix + row.to }));
            if (row.at) {
              var when = new Date(row.at);
              if (!isNaN(when.getTime())) {
                item.appendChild(make('span', {
                  class: 'aurora-sh-at',
                  text: ' · ' + t('slugHistoryAt', { when: when.toLocaleString() })
                }));
              }
            }
            list.appendChild(item);
          });
          list.style.maxHeight = '14rem';
          list.style.overflow = 'auto';
          api.body.appendChild(list);
        }

        var clear = make('button', {
          type: 'button', class: 'aurora-sh-clear aurora-secondary', text: t('slugHistoryClear')
        });
        var close = make('button', { type: 'button', class: 'aurora-primary', text: t('slugHistoryClose') });
        clear.disabled = !state.entries.length;
        clear.addEventListener('click', function () {
          reset();
          ed.notify(t('slugHistoryCleared'), 'ok');
          api.close();
        });
        close.addEventListener('click', api.close);
        api.foot.appendChild(clear);
        api.foot.appendChild(close);
      });

      return {
        current: function () { return state.current; },
        history: function () { return copy().entries; },
        redirects: redirects,
        reset: reset
      };
    },
    destroy: function (ed) {
      if (ed && typeof ed.off === 'function' && ed._slugHistoryOnChange) {
        ed.off('contentmeta:change', ed._slugHistoryOnChange);
      }
    }
  });
})(window.AuroraDocs);
