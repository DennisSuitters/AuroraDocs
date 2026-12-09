/* Module: shared helpers for the CMS page-index plugins.
 *
 * The plugins that read a page index repeat the same small steps: fetch JSON, keep only safe
 * entries, search them, and build dialog elements. This module holds those steps once. It is not a
 * plugin: it registers no command and returns no per-editor API. A plugin declares it in
 * `requires` and calls the global:
 *
 *   AuroraContentIndex.load(url)        Promise of parsed JSON, or null on any failure
 *   AuroraContentIndex.text(v, max)     trimmed string, capped at max characters
 *   AuroraContentIndex.id(v)            true for a simple id: a-z, 0-9, _ and -
 *   AuroraContentIndex.sitePath(v, okEmpty)  a /path or an absolute http(s) URL
 *   AuroraContentIndex.siteUrl(v)       an empty string or an absolute http(s) URL
 *   AuroraContentIndex.assetSrc(v)      a relative path under the index folder
 *   AuroraContentIndex.folderOf(url)    the folder part of a URL, with a trailing slash
 *   AuroraContentIndex.make(tag, attrs, text)  an element; attrs may carry `text` and `hidden`
 *   AuroraContentIndex.escapeHtml(v)    & < > " escaped for an attribute or text node
 *   AuroraContentIndex.picker(api, opts)  a single-select list dialog: search, list, arrows, pick
 */
(function (AuroraDocs) {
  'use strict';

  var ID = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

  function make(tag, attrs, text) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      if (key === 'text') el.textContent = attrs[key];
      else if (key === 'hidden') { if (attrs[key]) el.hidden = true; }
      else if (key === 'style' && attrs[key] && typeof attrs[key] === 'object') {
        Object.keys(attrs[key]).forEach(function (name) { el.style[name] = attrs[key][name]; });
      } else el.setAttribute(key, attrs[key]);
    });
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function text(value, max) {
    return String(value == null ? '' : value).trim().slice(0, max);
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

  function escapeHtml(value) {
    return String(value).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /** Reads one same-origin JSON file; a network, status or parse failure resolves to null. */
  function load(url) {
    return fetch(url, { credentials: 'same-origin', cache: 'no-cache' })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (data) { return data; }, function () { return null; });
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
    var list = make('div', { class: opts.listClass, role: 'list' });
    if (opts.listStyle) list.style.cssText = opts.listStyle;
    var cancel = make('button', { type: 'button', class: 'aurora-secondary', text: t(opts.cancelKey) });
    var primary = make('button', { type: 'button', class: 'aurora-primary', text: t(opts.primaryKey) });
    var selected = null;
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

    function filter() {
      var query = search.value.trim().toLowerCase(), shown = 0;
      Array.prototype.forEach.call(list.children, function (button) {
        var match = !query || opts.textOf(button._item).toLowerCase().indexOf(query) >= 0;
        button.hidden = !match;
        if (match) shown++;
      });
      if (list.children.length && !shown) state(opts.noResultsKey);
      else if (list.children.length) state('');
    }

    function render(items) {
      list.textContent = '';
      if (!items.length) { state(opts.emptyKey); return; }
      state('');
      items.forEach(function (item) {
        var button = opts.row(item, select);
        button._item = item;
        list.appendChild(button);
      });
      search.focus();
    }

    function loadInto() {
      search.disabled = true;
      primary.disabled = true;
      state(opts.loadingKey);
      opts.load().then(function (items) {
        search.disabled = false;
        if (!items) { state(opts.loadErrorKey); return; }
        render(items);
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
    id: id,
    assetSrc: assetSrc,
    sitePath: sitePath,
    siteUrl: siteUrl,
    folderOf: folderOf,
    escapeHtml: escapeHtml,
    load: load,
    picker: picker
  };
})(window.AuroraDocs);
