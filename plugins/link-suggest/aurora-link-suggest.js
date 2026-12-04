/* Plugin: internal-link suggestions. Adds a "Find a page" search box to the link
 * dialog. Typing filters an index of your site's pages; picking one fills the URL and,
 * if the link text is empty, the page title.
 *
 * Options:
 *   pages:    [{ title, url }]        a static index (used when no endpoint is set)
 *   endpoint: 'api/pages.php'         optional: GET ?q=<text> returns a JSON array of { title, url }
 *   max:      8                       suggestions shown at once
 *   minChars: 1                       characters needed before the list appears
 *
 * Public API (editor.getPlugin('link-suggest')):
 *   setPages(pages)   replace the static index
 *   search(text)      returns a Promise resolving to matching pages
 *
 * With an endpoint, each keystroke is sent as a GET request, so the server decides what
 * matches. The results are used only as data: titles are shown as text, and only http(s)
 * or site-relative URLs are accepted, so a bad entry cannot insert a script link.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { linkSuggestLabel: 'Find a page', linkSuggestNone: 'No pages found', linkSuggestHint: 'Type to search your pages' },
    de: { linkSuggestLabel: 'Seite suchen', linkSuggestNone: 'Keine Seiten gefunden', linkSuggestHint: 'Zum Suchen Text eingeben' }
  };

  /** Only http(s) and site-relative addresses are accepted from the index. */
  function safePage(p) {
    if (!p || typeof p.url !== 'string' || typeof p.title !== 'string') return null;
    var u = p.url.trim();
    if (!/^(https?:\/\/|\/(?!\/)|#|\.\.?\/)/i.test(u)) return null;
    if (/^(javascript|data|vbscript):/i.test(u)) return null;
    return { title: p.title.trim().slice(0, 200), url: u };
  }

  AuroraDocs.registerPlugin({
    name: 'link-suggest',
    displayName: 'Link suggestions',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ pages: [], endpoint: null, max: 8, minChars: 1 }, opts || {});
      var pages = (cfg.pages || []).map(safePage).filter(Boolean);
      var t = function (k) { return ed.t(k); };
      var seq = 0;

      /** Searches the static index, or asks the endpoint. Always resolves to a list. */
      function search(text) {
        var q = String(text || '').trim().toLowerCase();
        if (!cfg.endpoint) {
          return Promise.resolve(pages.filter(function (p) {
            return !q || p.title.toLowerCase().indexOf(q) >= 0 || p.url.toLowerCase().indexOf(q) >= 0;
          }).slice(0, cfg.max));
        }
        var url = cfg.endpoint + (cfg.endpoint.indexOf('?') < 0 ? '?' : '&') + 'q=' + encodeURIComponent(q);
        return fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (list) { return (Array.isArray(list) ? list : []).map(safePage).filter(Boolean).slice(0, cfg.max); })
          .catch(function () { return []; });
      }

      // Wrap the built-in link dialog: run the original builder, then add the search box.
      var original = ed.getModalBuilder('link');
      if (typeof original === 'function') {
        ed.registerModal('link', function (api, opts) {
          original.call(this, api, opts);
          addSearch(this, api);
        });
      }

      function addSearch(editor, api) {
        var wrap = document.createElement('div');
        wrap.className = 'aurora-field aurora-link-suggest';
        var label = document.createElement('label');
        label.textContent = t('linkSuggestLabel');
        label.htmlFor = 'aurora-link-suggest-input-' + (seq + 1);
        var input = document.createElement('input');
        input.type = 'search';
        input.id = 'aurora-link-suggest-input-' + (seq + 1);
        input.setAttribute('aria-label', t('linkSuggestLabel'));
        input.placeholder = t('linkSuggestHint');
        var list = document.createElement('ul');
        list.className = 'aurora-link-suggest-list';
        list.setAttribute('role', 'listbox');
        list.hidden = true;
        var id = 'aurora-link-suggest-' + (++seq);
        list.id = id;
        input.setAttribute('aria-controls', id);
        input.setAttribute('aria-autocomplete', 'list');
        wrap.appendChild(label);
        var holder = document.createElement('div');
        holder.className = 'aurora-link-suggest-box';
        holder.appendChild(input);
        holder.appendChild(list);
        wrap.appendChild(holder);

        var urlField = api.body.querySelector('input[type="url"]');
        var textField = api.body.querySelector('input[type="text"]');

        function choose(page) {
          if (urlField) urlField.value = page.url;
          if (textField && !textField.value.trim()) textField.value = page.title;
          list.hidden = true;
          input.value = '';
          if (urlField) urlField.focus();
        }

        function render(items) {
          list.textContent = '';
          if (!items.length) {
            var none = document.createElement('li');
            none.className = 'aurora-link-suggest-none';
            none.textContent = t('linkSuggestNone');
            list.appendChild(none);
          } else {
            items.forEach(function (page) {
              var li = document.createElement('li');
              li.setAttribute('role', 'option');
              li.tabIndex = -1;
              li.className = 'aurora-link-suggest-item';
              var title = document.createElement('strong');
              title.textContent = page.title || page.url;
              var where = document.createElement('span');
              where.textContent = ' ' + page.url;
              li.appendChild(title);
              li.appendChild(where);
              li.addEventListener('click', function () { choose(page); });
              li.addEventListener('keydown', function (e) {
                if (e.key === 'Enter') { e.preventDefault(); choose(page); }
              });
              list.appendChild(li);
            });
          }
          list.hidden = false;
        }

        var timer = null, latest = 0;
        input.addEventListener('input', function () {
          clearTimeout(timer);
          var text = input.value;
          if (text.trim().length < cfg.minChars) { list.hidden = true; return; }
          timer = setTimeout(function () {
            var mine = ++latest;
            search(text).then(function (items) { if (mine === latest) render(items); });
          }, cfg.endpoint ? 200 : 0);
        });
        input.addEventListener('keydown', function (e) {
          if (e.key === 'Escape') { list.hidden = true; }
          if (e.key === 'ArrowDown') { var first = list.querySelector('[role="option"]'); if (first) { e.preventDefault(); first.focus(); } }
        });

        // Put the search box before the URL field, where a person looks first.
        var firstField = api.body.firstChild;
        api.body.insertBefore(wrap, firstField);
      }

      return {
        search: search,
        setPages: function (list) { pages = (list || []).map(safePage).filter(Boolean); return this; }
      };
    }
  });
})(window.AuroraDocs);
