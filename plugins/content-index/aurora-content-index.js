/* Module: shared helpers for the CMS page-index plugins.
 *
 * The plugins that read a page index repeat the same small steps: fetch JSON, keep only safe
 * entries, search them, and build dialog elements. This module holds those steps once. It is not a
 * plugin: it registers no command and returns no per-editor API. A plugin declares it in
 * `requires` and calls the global:
 *
 *   AuroraContentIndex.load(url)        Promise of parsed JSON, or null on any failure
 *   AuroraContentIndex.read(url)        Promise of { data, at, serverAt }, or null; `serverAt` is
 *                                       the reply's Date header, 0 when it is absent or unreadable
 *   AuroraContentIndex.rows(data, key)  the array in an index reply: data itself, or data[key]
 *   AuroraContentIndex.source(read, parse, meta)  one cached index read; a failed read is not
 *                                       cached, and a late reply resolves like the newer read.
 *                                       With `meta`, `read` returns the shape `read(url)` does, and
 *                                       `at()`/`serverAt()` report the last successful read.
 *   AuroraContentIndex.text(v, max)     trimmed string, capped at max characters
 *   AuroraContentIndex.id(v)            true for a simple id: a-z, 0-9, _ and -
 *   AuroraContentIndex.sitePath(v, okEmpty)  a /path or an absolute http(s) URL
 *   AuroraContentIndex.siteUrl(v)       an empty string or an absolute http(s) URL
 *   AuroraContentIndex.assetSrc(v)      a relative path under the index folder
 *   AuroraContentIndex.folderOf(url)    the folder part of a URL, with a trailing slash
 *   AuroraContentIndex.make(tag, attrs, text)  an element; attrs may carry `text` and `hidden`
 *   AuroraContentIndex.escapeHtml(v)    & < > " escaped for an attribute or text node
 *   AuroraContentIndex.picker(api, opts)  a single-select list dialog: search, list, arrows, pick
 *
 * picker() options include `searchUrl`: a string with a {q} placeholder, or a function(q) that
 * returns a URL. When set and the query has two or more characters, the dialog asks that URL for
 * { items: [...] } and shows the reply. A failed request keeps the local rows. A reply is not
 * trusted: a row that is not an object with a non-empty string id, or whose row builder throws,
 * is skipped so one bad entry cannot break the dialog.
 */
(function (AuroraDocs) {
  'use strict';

  var ID = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
  var JSON_TYPE = /^(?:application|text)\/(?:[\w.+-]+\+)?json$/i;
  var MAX_JSON_BYTES = 4 * 1024 * 1024;
  var MAX_SEARCH_BYTES = 2 * 1024 * 1024;

  // The editor loads this module with the core's shared helpers. A standalone test that only
  // stubs AuroraDocs.make/escapeText keeps working through these small fallbacks.
  function requestShared(url, opts) {
    if (typeof AuroraDocs.request === 'function') return AuroraDocs.request(url, opts);
    return fetch(url, opts).then(function (r) {
      if (opts && opts.ok !== false && !r.ok) throw new Error('HTTP ' + r.status);
      return r;
    });
  }
  function readShared(response, opts) {
    if (typeof AuroraDocs.readResponse === 'function') return AuroraDocs.readResponse(response, opts);
    if (opts && opts.as === 'json') return response.json();
    if (opts && opts.as === 'text') return response.text();
    return response.arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }

  /** The core's element builder, with the third text argument the CMS plugins pass. */
  function make(tag, attrs, text) {
    var el = AuroraDocs.make(tag, attrs);
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function text(value, max) {
    return String(value == null ? '' : value).trim().slice(0, max);
  }

  /** An index reply is either the row array or an object with the rows under one key. */
  function rows(data, key) {
    if (Array.isArray(data)) return data;
    return data && Array.isArray(data[key]) ? data[key] : [];
  }

  function id(value) {
    return typeof value === 'string' && ID.test(value);
  }

  /** A relative path under the index folder: no scheme, root, protocol-relative path or parent. */
  function assetSrc(src) {
    if (typeof src !== 'string') return false;
    var value = src.trim();
    if (!value || /^[a-z][a-z0-9+.-]*:/i.test(value) || /^\/\//.test(value) || /^\//.test(value)) return false;
    if (/(^|[\\/])\.\.([\\/]|$)/.test(value)) return false;
    return /^[^\s"'<>]+$/.test(value);
  }

  function sitePath(value, allowEmpty) {
    if (value === undefined || value === null || value === '') return !!allowEmpty;
    if (typeof value !== 'string') return false;
    var path = value.trim();
    if (!path) return !!allowEmpty;
    if (/[\s\\"'<>]/.test(path)) return false;
    if (path.indexOf('..') >= 0) return false;
    if (path.slice(0, 2) === '//') return false;
    if (path.charAt(0) === '/') return true;
    return /^https?:\/\/[^/\s]+/i.test(path);
  }

  /** Empty means relative links; otherwise the value must be an absolute http(s) URL. */
  function siteUrl(value) {
    var valueText = String(value == null ? '' : value).trim();
    if (!valueText) return true;
    try {
      var url = new URL(valueText);
      return (url.protocol === 'http:' || url.protocol === 'https:') && !!url.host;
    } catch (e) {
      return false;
    }
  }

  function folderOf(url) {
    var clean = String(url || '').split('#')[0].split('?')[0];
    var at = clean.lastIndexOf('/');
    return at < 0 ? '' : clean.slice(0, at + 1);
  }

  /** The editor's one escaping helper; `escapeHtml` stays the name the CMS plugins call. */
  function escapeHtml(value) {
    return AuroraDocs.escapeText(value);
  }

  /**
   * Reads one same-origin JSON file and keeps when it was read. A network, status or parse
   * failure resolves to null. `serverAt` comes from the reply's Date header, so a caller can tell
   * a wrong browser clock from the server's time; it is 0 when the header is missing.
   */
  function read(url) {
    return requestShared(url, { credentials: 'same-origin', cache: 'no-cache', types: JSON_TYPE, ok: false })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        var at = Date.now();
        var header = response.headers && typeof response.headers.get === 'function'
          ? response.headers.get('date') : '';
        var serverAt = header ? Date.parse(header) : NaN;
        return readShared(response, { as: 'json', maxBytes: MAX_JSON_BYTES }).then(function (data) {
          return { data: data, at: at, serverAt: isNaN(serverAt) ? 0 : serverAt };
        });
      })
      .catch(function () { return null; });
  }

  /** Reads one same-origin JSON file; a network, status or parse failure resolves to null. */
  function load(url) {
    return read(url).then(function (reply) { return reply ? reply.data : null; });
  }

  /**
   * One cached read of an index. `read` resolves the reply and `parse` turns it into rows; a
   * failed read (`null`) is not cached, so the next open tries again. With `meta`, `read` returns
   * `{ data, at, serverAt }` instead of the data itself, and the last successful times are kept.
   */
  function source(read, parse, meta) {
    var list = null, loading = null, seq = 0, readAt = 0, serverAt = 0;
    function load() {
      if (list) return Promise.resolve(list);
      if (loading) return loading;
      var mine = ++seq;
      loading = read().then(function (reply) {
        // A later read owns the cache: an old reply cannot replace its list or its result.
        if (mine !== seq) return loading;
        var data = meta && reply ? reply.data : reply;
        if (data === null || data === undefined) { loading = null; return null; }
        if (meta && reply) {
          readAt = reply.at || readAt;
          serverAt = reply.serverAt || 0;
        } else {
          readAt = Date.now();
          serverAt = 0;
        }
        list = parse(data);
        return list;
      });
      return loading;
    }
    return {
      load: load,
      rows: function () { return list; },
      at: function () { return readAt; },
      serverAt: function () { return serverAt; },
      refresh: function () { list = null; loading = null; return load(); }
    };
  }

  /**
   * A single-select list dialog. The plugin supplies the row, its text and what a pick does; the
   * search box, status line, list box, filtering, arrow keys and Insert button are shared.
   */
  function picker(api, opts) {
    var t = opts.t;
    var search = make('input', {
      type: 'search', class: opts.searchClass,
      placeholder: t(opts.placeholderKey), 'aria-label': t(opts.searchKey)
    });
    var msg = make('p', { class: opts.msgClass, role: 'status' });
    var list = make('div', { class: opts.listClass });
    var cancel = make('button', { type: 'button', class: 'aurora-secondary', text: t(opts.cancelKey) });
    var primary = make('button', { type: 'button', class: 'aurora-primary', text: t(opts.primaryKey) });
    var selected = null;
    var baseItems = [];
    var timer = null;
    var ticket = 0;
    var remoteCtl = null;
    primary.disabled = true;
    api.body.appendChild(search);
    api.body.appendChild(msg);
    api.body.appendChild(list);
    api.foot.appendChild(cancel);
    api.foot.appendChild(primary);
    cancel.addEventListener('click', api.close);

    function state(key) { msg.textContent = key ? t(key) : ''; }

    function select(item) {
      selected = item;
      Array.prototype.forEach.call(list.children, function (button) {
        button.setAttribute('aria-pressed', button.getAttribute('data-id') === item.id ? 'true' : 'false');
      });
      primary.disabled = false;
    }

    /** The URL for a query, or '' when remote search is not configured. */
    function urlFor(query) {
      if (typeof opts.searchUrl === 'function') return opts.searchUrl(query) || '';
      if (typeof opts.searchUrl === 'string' && opts.searchUrl) {
        if (opts.searchUrl.indexOf('{q}') >= 0) return opts.searchUrl.replace('{q}', encodeURIComponent(query));
        return opts.searchUrl + (opts.searchUrl.indexOf('?') >= 0 ? '&q=' : '?q=') + encodeURIComponent(query);
      }
      return '';
    }

    /** A row the dialog can show: an object with a non-empty string id. */
    function usable(item) {
      return !!item && typeof item === 'object' && typeof item.id === 'string' && item.id.length > 0;
    }

    /** Builds the rows without reading the box, so a filter can reuse them. A bad row is skipped. */
    function fill(items) {
      selected = null;
      primary.disabled = true;
      list.textContent = '';
      var rows = (items || []).filter(usable);
      if (!rows.length) { state(opts.emptyKey); return; }
      state('');
      rows.forEach(function (item) {
        var button = null;
        // A host's search reply is not trusted: a row builder that throws drops that row only.
        try { button = opts.row(item, select); } catch (error) { return; }
        if (!button) return;
        button._item = item;
        list.appendChild(button);
      });
    }

    function render(items) {
      baseItems = items;
      fill(items);
      search.focus();
    }

    /** Hides the rows that do not match the current query. */
    function applyLocal() {
      var query = search.value.trim().toLowerCase(), shown = 0;
      Array.prototype.forEach.call(list.children, function (button) {
        var match = !query || opts.textOf(button._item).toLowerCase().indexOf(query) >= 0;
        button.hidden = !match;
        if (match) shown++;
      });
      if (list.children.length && !shown) state(opts.noResultsKey);
      else if (list.children.length) state('');
    }

    /** Shows rows from the server; a stale reply or a bad shape leaves the local rows in place. */
    function remote(url) {
      var mine = ++ticket;
      if (remoteCtl) remoteCtl.abort();
      remoteCtl = typeof AbortController === 'function' ? new AbortController() : null;
      if (opts.searchingKey) state(opts.searchingKey);
      requestShared(url, {
        credentials: 'same-origin', cache: 'no-store',
        signal: remoteCtl ? remoteCtl.signal : undefined, types: JSON_TYPE, ok: false
      })
        .then(function (response) {
          if (!response.ok) throw new Error('HTTP ' + response.status);
          return readShared(response, { as: 'json', maxBytes: MAX_SEARCH_BYTES });
        })
        .then(function (data) {
          if (mine !== ticket) return;
          if (!data || !Array.isArray(data.items)) {
            if (opts.searchErrorKey) state(opts.searchErrorKey);
            return;
          }
          if (!data.items.length) { list.textContent = ''; state(opts.noResultsKey); return; }
          fill(data.items);
        }, function (error) {
          if (mine !== ticket || (error && error.name === 'AbortError')) return;
          if (opts.searchErrorKey) state(opts.searchErrorKey);
        });
    }

    function filter() {
      var query = search.value.trim();
      fill(baseItems);
      applyLocal();
      if (timer) clearTimeout(timer);
      ticket++;
      if (remoteCtl) { remoteCtl.abort(); remoteCtl = null; }
      var url = query.length >= 2 ? urlFor(query) : '';
      if (!url) return;
      timer = setTimeout(function () { remote(url); }, 250);
    }

    function loadInto() {
      search.disabled = true;
      primary.disabled = true;
      state(opts.loadingKey);
      opts.load().then(function (rows) {
        search.disabled = false;
        if (!rows) { state(opts.loadErrorKey); return; }
        render(rows);
      });
    }

    search.addEventListener('input', filter);
    list.addEventListener('keydown', function (event) {
      var rows = Array.prototype.filter.call(list.children, function (button) { return !button.hidden; });
      var at = rows.indexOf(document.activeElement), next = null;
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = rows[Math.min(at + 1, rows.length - 1)];
      if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = rows[Math.max(at - 1, 0)];
      if (next) { event.preventDefault(); next.focus(); }
    });
    primary.addEventListener('click', function () {
      if (selected) opts.pick(selected, api);
    });
    loadInto();
  }

  window.AuroraContentIndex = {
    make: make,
    text: text,
    rows: rows,
    id: id,
    assetSrc: assetSrc,
    sitePath: sitePath,
    siteUrl: siteUrl,
    folderOf: folderOf,
    escapeHtml: escapeHtml,
    load: load,
    read: read,
    source: source,
    picker: picker
  };
})(window.AuroraDocs);
