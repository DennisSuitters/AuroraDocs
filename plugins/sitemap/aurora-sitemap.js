/* Plugin: sitemap and feed. Builds sitemap.xml and an RSS 2.0 feed from a page index.
 *
 * Index: [ { "path": "/about/", "lastmod": "2026-02-03", "changefreq": "monthly",
 *            "priority": 0.5, "title": "About us" } ]
 * Unsafe rows are dropped. Options (pluginOptions.sitemap): siteUrl, index, title.
 * API (editor.getPlugin('sitemap')): pages(), xml(siteUrl?), rss(siteUrl?), refresh().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      sitemapBtn: 'Sitemap',
      sitemapTitle: 'Sitemap and feed',
      sitemapSiteUrl: 'Site URL',
      sitemapInvalidUrl: 'Enter a full http:// or https:// URL, or leave the field empty.',
      sitemapPreview: 'Sitemap preview',
      sitemapNote: 'Relative paths are prefixed with the site URL. An empty site URL writes relative links.',
      sitemapCopy: 'Copy',
      sitemapDownload: 'Download sitemap.xml',
      sitemapClose: 'Close',
      sitemapCopied: 'Sitemap copied.',
      sitemapCopyFailed: 'Could not copy the sitemap.',
      sitemapLoadError: 'Could not load the page list.',
      sitemapEmpty: 'No page is available.'
    },
    de: {
      sitemapBtn: 'Sitemap',
      sitemapTitle: 'Sitemap und Feed',
      sitemapSiteUrl: 'Website-Adresse',
      sitemapInvalidUrl: 'Geben Sie eine vollständige http://- oder https://-URL ein, oder lassen Sie das Feld leer.',
      sitemapPreview: 'Sitemap-Vorschau',
      sitemapNote: 'Relative Pfade werden mit der Website-Adresse ergänzt. Eine leere Adresse schreibt relative Verweise.',
      sitemapCopy: 'Kopieren',
      sitemapDownload: 'sitemap.xml herunterladen',
      sitemapClose: 'Schließen',
      sitemapCopied: 'Sitemap kopiert.',
      sitemapCopyFailed: 'Die Sitemap konnte nicht kopiert werden.',
      sitemapLoadError: 'Die Seitenliste konnte nicht geladen werden.',
      sitemapEmpty: 'Es ist keine Seite verfügbar.'
    }
  };

  var DEFAULT_INDEX = 'plugins/sitemap/content/index.json';
  var CHANGEFREQ = ['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never'];

  function make(tag, attrs, text) { return AuroraContentIndex.make(tag, attrs, text); }

  function xmlEscape(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c];
    });
  }

  function isSiteUrl(value) { return AuroraContentIndex.siteUrl(value); }

  /** One leading slash, no parent segment, query or fragment. */
  function safePath(value) {
    return AuroraContentIndex.sitePath(value, false) && !/[?#]/.test(value);
  }

  function realDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    var date = new Date(value + 'T00:00:00Z');
    return !isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }

  AuroraDocs.registerPlugin({
    name: 'sitemap',
    displayName: 'Sitemap and feed',
    strings: strings,
    init: function (ed, opts) {
      var all = (ed.options && ed.options.pluginOptions) || {};
      var cfg = Object.assign({ siteUrl: '', index: DEFAULT_INDEX, title: 'Sitemap' },
        all.sitemap || {}, opts || {});
      var t = function (key) { return ed.t(key); };
      var state = { list: null, loading: null };

      function load() {
        if (state.list) return Promise.resolve(state.list);
        if (state.loading) return state.loading;
        state.loading = AuroraContentIndex.load(cfg.index).then(function (data) {
          if (data === null) { state.loading = null; return null; }
          state.list = normalise(data);
          return state.list;
        });
        return state.loading;
      }

      function normalise(data) {
        var rows = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : []);
        var seen = Object.create(null);
        return rows.filter(function (row) {
          if (!row || typeof row !== 'object' || !safePath(row.path) || seen[row.path]) return false;
          if (row.lastmod && !realDate(row.lastmod)) return false;
          if (row.changefreq !== undefined && CHANGEFREQ.indexOf(row.changefreq) < 0) return false;
          if (row.priority !== undefined && row.priority !== null) {
            var priority = Number(row.priority);
            if (!isFinite(priority) || priority < 0 || priority > 1) return false;
          }
          seen[row.path] = true;
          return true;
        }).map(function (row) {
          var item = { path: row.path.trim() };
          if (row.lastmod) item.lastmod = row.lastmod;
          if (row.changefreq) item.changefreq = row.changefreq;
          if (row.priority !== undefined && row.priority !== null) {
            item.priority = Math.round(Number(row.priority) * 10) / 10;
          }
          if (typeof row.title === 'string' && row.title.trim()) item.title = row.title.trim().slice(0, 120);
          return item;
        });
      }

      function locOf(path, siteUrl) {
        return String(siteUrl == null ? '' : siteUrl).trim().replace(/\/+$/, '') + path;
      }

      function xmlFor(rows, siteUrl) {
        var out = ['<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'];
        rows.forEach(function (row) {
          out.push('  <url>', '    <loc>' + xmlEscape(locOf(row.path, siteUrl)) + '</loc>');
          if (row.lastmod) out.push('    <lastmod>' + row.lastmod + '</lastmod>');
          if (row.changefreq) out.push('    <changefreq>' + row.changefreq + '</changefreq>');
          if (row.priority !== undefined) out.push('    <priority>' + row.priority.toFixed(1) + '</priority>');
          out.push('  </url>');
        });
        out.push('</urlset>');
        return out.join('\n');
      }

      function rssFor(rows, siteUrl, title) {
        var out = ['<?xml version="1.0" encoding="UTF-8"?>', '<rss version="2.0">', '  <channel>',
          '    <title>' + xmlEscape(title) + '</title>',
          '    <link>' + xmlEscape(locOf('/', siteUrl)) + '</link>',
          '    <description>' + xmlEscape(title) + '</description>'];
        rows.forEach(function (row) {
          var loc = locOf(row.path, siteUrl);
          out.push('    <item>',
            '      <title>' + xmlEscape(row.title || row.path) + '</title>',
            '      <link>' + xmlEscape(loc) + '</link>',
            '      <guid>' + xmlEscape(loc) + '</guid>');
          if (row.lastmod) {
            out.push('      <pubDate>' + new Date(row.lastmod + 'T00:00:00Z').toUTCString() + '</pubDate>');
          }
          out.push('    </item>');
        });
        out.push('  </channel>', '</rss>');
        return out.join('\n');
      }

      function refresh() {
        state.list = null;
        state.loading = null;
        return load();
      }

      ed.addCommand({
        name: 'sitemap',
        group: 'plugin',
        type: 'button',
        label: 'sitemapBtn',
        icon: 'map',
        run: function (editor) { editor.openModal('sitemap', { title: 'sitemapTitle' }); }
      });

      ed.registerModal('sitemap', function (api) {
        var saved = isSiteUrl(cfg.siteUrl) ? String(cfg.siteUrl).trim() : '';
        var lastValid = saved;
        var site = make('input', { type: 'url', id: 'aurora-sm-site', class: 'aurora-sm-site',
          'aria-label': t('sitemapSiteUrl'), placeholder: 'https://' });
        site.value = saved;
        var error = make('p', { class: 'aurora-sm-error', role: 'alert', hidden: true });
        var msg = make('p', { class: 'aurora-sm-msg', role: 'status' });
        var pre = make('pre', { class: 'aurora-sm-preview', 'aria-label': t('sitemapPreview'), tabindex: '0' });
        pre.style.cssText = 'max-height:14rem;overflow:auto;white-space:pre-wrap;font-size:12px;' +
          'background:#f6f7f9;padding:.5rem;border:1px solid #d0d5dd;border-radius:4px';
        var copy = make('button', { type: 'button', class: 'aurora-secondary aurora-sm-copy', text: t('sitemapCopy') });
        var download = make('button', { type: 'button', class: 'aurora-primary aurora-sm-download', text: t('sitemapDownload') });
        var close = make('button', { type: 'button', class: 'aurora-secondary aurora-sm-close', text: t('sitemapClose') });
        var field = make('div', { class: 'aurora-field' });
        field.appendChild(make('label', { for: 'aurora-sm-site', text: t('sitemapSiteUrl') }));
        field.appendChild(site);
        field.appendChild(error);
        api.body.appendChild(field);
        api.body.appendChild(make('p', { class: 'aurora-sm-note', text: t('sitemapNote') }));
        api.body.appendChild(make('h3', { class: 'aurora-sm-title', text: t('sitemapPreview') }));
        api.body.appendChild(pre);
        api.body.appendChild(msg);
        api.foot.appendChild(close);
        api.foot.appendChild(copy);
        api.foot.appendChild(download);

        function render() {
          var value = site.value.trim();
          var valid = isSiteUrl(value);
          error.hidden = valid;
          error.textContent = valid ? '' : t('sitemapInvalidUrl');
          site.setAttribute('aria-invalid', valid ? 'false' : 'true');
          if (valid) lastValid = value;
          pre.textContent = xmlFor(state.list || [], lastValid);
          copy.disabled = !valid;
          download.disabled = !valid;
        }

        site.addEventListener('input', render);
        close.addEventListener('click', api.close);
        copy.addEventListener('click', function () {
          var text = pre.textContent;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(function () {
              ed.notify(t('sitemapCopied'), 'ok');
            }, function () { ed.notify(t('sitemapCopyFailed'), 'warn'); });
          } else {
            ed.notify(t('sitemapCopyFailed'), 'warn');
          }
        });
        download.addEventListener('click', function () {
          var url = URL.createObjectURL(new Blob([pre.textContent], { type: 'application/xml' }));
          var link = document.createElement('a');
          link.href = url;
          link.download = 'sitemap.xml';
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 0);
        });

        render();
        msg.textContent = t('sitemapEmpty');
        copy.disabled = true;
        download.disabled = true;
        load().then(function (rows) {
          msg.textContent = !rows ? t('sitemapLoadError') : (rows.length ? '' : t('sitemapEmpty'));
          render();
        });
        setTimeout(function () { site.focus(); }, 0);
      });

      return {
        pages: function () {
          return load().then(function (rows) { return rows ? rows.slice() : []; });
        },
        xml: function (siteUrl) { return xmlFor(state.list || [], siteUrl === undefined ? cfg.siteUrl : siteUrl); },
        rss: function (siteUrl) {
          return rssFor(state.list || [], siteUrl === undefined ? cfg.siteUrl : siteUrl, cfg.title);
        },
        refresh: refresh
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);
