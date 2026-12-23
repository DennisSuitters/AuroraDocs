/* Plugin: revision history. Keeps named snapshots of the document and lets the
 * user restore one. Snapshots live in memory by default. Pass a storage adapter to
 * persist them in the page, or a server to keep them in a database.
 *
 * Options:
 *   max: 20                    snapshots kept (oldest dropped first)
 *   autoSnapshotMs: 0          take a snapshot automatically every N ms when the document changed (0 = off)
 *   storage: null              {load(docId) -> [], save(docId, list)} adapter (synchronous, page-only)
 *   docId: 'default'           key for the storage adapter
 *   server: null               database-backed revisions. Set when the page loads:
 *                                { url, id, table, column, token?, headers? }
 *                              url: the PHP endpoint (revisions/index.php)
 *                              id: the row id in the content table
 *                              table, column: the content table and column (must be in the endpoint's allowlist)
 *                              token: sent as X-Revisions-Token when the endpoint requires one
 *                              headers: extra request headers
 *
 * A snapshot also keeps the CMS data beside the HTML: every editor data key that starts with
 * 'cms.' (page metadata, workflow, slug history, translations, relations). Restoring a snapshot
 * puts that data back and clears CMS keys the snapshot did not have, so an old body cannot end
 * up with a newer slug, tags or workflow state. Other data keys are never touched. A revision
 * saved before this change has no data and restores the HTML only.
 *
 * Server requests are POSTs with these fields: id (row id), t (table), c (column),
 * da (for save: the revision HTML; for get and remove: the revision's id) and a, the action:
 * list, get, save or remove. A save also sends dd: the CMS data as a JSON object. Get returns
 * dd when the row has it; an old row without dd restores the HTML only.
 *
 * Also exposes api.snapshot(label), api.list(), api.restore(id), api.remove(id),
 * api.refresh() (server mode: reload the list) and api.ready (a Promise, resolved once the
 * list has loaded; resolved at once without a server).
 *
 * api.compare(aId, bId) compares two revisions (either can be 'current'). It returns the word
 * diff `{ segments, added, removed }` plus `structure`: `{ blocks: [...], formatting: [...] }`
 * with only the changed tags as `{ tag, before, after }`. A formatting-only change therefore
 * still names the changed formatting tag when the word diff has the same text. The comparison
 * panel shows the word diff, the structure summary and a read-only side-by-side view of the
 * sanitised HTML of both versions.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { revisions: 'Revision history', revSnap: 'Save revision', revRestore: 'Restore', revRemove: 'Delete',
          revEmpty: 'No revisions yet.', revLabel: 'Revision', revRestored: 'Revision restored.',
          revLoading: 'Loading revisions...', revServerFail: 'Revision server error',
          revBadServer: 'Revisions need id, table and column in the server option',
          revCompare: 'Compare', revAdded: 'Added', revRemoved: 'Removed', revNoDiff: 'The two versions have the same text.',
          revStructure: 'Block and formatting changes', revNoStructure: 'No block or formatting changes.',
          revBefore: 'Before', revAfter: 'After' },
    de: {
      revisions: 'Versionsverlauf',
      revSnap: 'Version speichern',
      revRestore: 'Wiederherstellen',
      revRemove: 'Löschen',
      revCompare: 'Vergleichen',
      revAdded: 'Hinzugefügt',
      revRemoved: 'Entfernt',
      revStructure: 'Block- und Formatierungsänderungen',
      revNoStructure: 'Keine Block- oder Formatierungsänderungen.',
      revBefore: 'Vorher',
      revAfter: 'Nachher',
      revNoDiff: 'Die beiden Versionen haben den gleichen Text.',
      revEmpty: 'Noch keine Versionen.',
      revLabel: 'Version',
      revRestored: 'Version wiederhergestellt.',
      revLoading: 'Versionen werden geladen…',
      revServerFail: 'Fehler beim Versionsserver',
      revBadServer: 'Der Server benötigt id, table und column in der Option server'
    }
  };

  function nowLabel() {
    var d = new Date();
    return d.toISOString().replace('T', ' ').slice(0, 16);
  }

  /**
   * Checks the server option and returns a complete config, or throws an Error that names
   * what is missing. Called once, when the plugin starts, so a bad page fails at load.
   */
  function serverConfig(server) {
    if (!server) return null;
    if (typeof server !== 'object' || !server.url) {
      throw new Error('revisions.server needs a url');
    }
    var missing = ['id', 'table', 'column'].filter(function (k) {
      return server[k] === undefined || server[k] === null || String(server[k]) === '';
    });
    if (missing.length) throw new Error('revisions.server is missing: ' + missing.join(', '));
    return {
      url: String(server.url),
      id: String(server.id),
      table: String(server.table),
      column: String(server.column),
      token: server.token || '',
      headers: server.headers || {}
    };
  }

  AuroraDocs.registerPlugin({
    name: 'revisions',
    displayName: 'Revisions',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ max: 20, autoSnapshotMs: 0, storage: null, docId: 'default', server: null }, opts || {});
      var srv;
      try {
        srv = serverConfig(cfg.server);
      } catch (err) {
        // A misconfigured page should not stop the editor from starting. Show the problem instead.
        ed.notify(err.message, 'error');
        srv = null;
      }
      var list = [];
      var lastSaved = null;
      var seq = 0;
      var loading = false;

      function setList(items) {
        list = items;
        seq = list.reduce(function (m, r) { return Math.max(m, r.id); }, seq);
      }

      /** Deep copy of the editor data keys a snapshot should carry: the CMS keys only. */
      function cmsData() {
        var out = {};
        var all = {};
        try { all = ed.getData() || {}; } catch (e) { return out; }
        Object.keys(all).forEach(function (key) {
          if (key.indexOf('cms.') !== 0) return;
          try { out[key] = JSON.parse(JSON.stringify(all[key])); } catch (e) { /* skip a value JSON cannot hold */ }
        });
        return out;
      }

      /**
       * Puts snapshot CMS data back. A CMS key the snapshot did not have is set to null, so data
       * added after the snapshot does not survive the restore. Non-CMS keys are left alone.
       */
      function applyData(data) {
        if (!data || typeof data !== 'object') return;
        try {
          var current = ed.getData() || {};
          Object.keys(current).forEach(function (key) {
            if (key.indexOf('cms.') === 0 && !Object.prototype.hasOwnProperty.call(data, key)) ed.setData(key, null);
          });
          Object.keys(data).forEach(function (key) {
            if (key.indexOf('cms.') !== 0) return;
            var value;
            try { value = JSON.parse(JSON.stringify(data[key])); } catch (e) { return; }
            ed.setData(key, value);
          });
        } catch (e) { /* a host data setter must not break the restore */ }
      }

      // Posts id, t, c, da, dd and the action a to the server. Resolves with the parsed JSON, or rejects.
      // da is the revision HTML for save, the revision id for get and remove, and empty for list.
      function call(action, da, dd) {
        var body = new FormData();
        body.append('id', srv.id);
        body.append('t', srv.table);
        body.append('c', srv.column);
        body.append('da', da === undefined || da === null ? '' : String(da));
        if (dd !== undefined) body.append('dd', dd);
        body.append('a', action);
        var headers = Object.assign({}, srv.headers);
        if (srv.token) headers['X-Revisions-Token'] = srv.token;
        return fetch(srv.url, { method: 'POST', body: body, credentials: 'same-origin', headers: headers })
          .then(function (r) {
            return r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; })
              .then(function (data) {
                if (!r.ok || !data.ok) throw new Error(data.error || ('HTTP ' + r.status));
                return data;
              });
          });
      }

      function failed(err) {
        ed.notify(ed.t('revServerFail') + ': ' + err.message, 'error');
        return null;
      }

      // Server mode: reload the list. Local mode: read the storage adapter.
      function refresh() {
        if (!srv) return Promise.resolve(list);
        loading = true;
        return call('list', '').then(function (data) {
          loading = false;
          setList(data.revisions || []);
          return list;
        }, function (err) { loading = false; failed(err); return list; });
      }

      function persist() {
        if (cfg.storage && typeof cfg.storage.save === 'function') cfg.storage.save(cfg.docId, list.slice());
      }

      if (!srv && cfg.storage && typeof cfg.storage.load === 'function') {
        setList(cfg.storage.load(cfg.docId) || []);
      }

      function snapshot(label) {
        var html = ed.getHTML();
        if (lastSaved === html && !label) return null;
        var text = label || nowLabel();
        if (srv) {
          // The server sets the label from the save time and applies the revision limit.
          // Reload the list after saving so the page shows what the database holds.
          call('save', html, JSON.stringify(cmsData())).then(function (data) {
            lastSaved = html;
            setList(data.revisions || list);
            ed.emit('revision', { id: data.id, label: data.label });
          }).catch(failed);
          return { id: null, label: text, pending: true };
        }
        var rev = { id: ++seq, label: text, at: Date.now(), html: html, data: cmsData() };
        list.unshift(rev);
        if (list.length > cfg.max) list.length = cfg.max;
        lastSaved = html;
        persist();
        ed.emit('revision', { id: rev.id, label: rev.label });
        return rev;
      }

      /** The HTML of a revision, or of the current content when id is 'current'. Works in local and server mode. */
      function htmlOf(id) {
        if (id === 'current') return Promise.resolve(ed.getHTML());
        if (srv) return call('get', id).then(function (data) { return data.da || ''; });
        var rev = list.filter(function (r) { return r.id === id; })[0];
        return Promise.resolve(rev ? rev.html : '');
      }

      var BLOCK_TAGS = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'ul', 'ol', 'li',
        'table', 'caption', 'tr', 'td', 'th', 'figure', 'figcaption', 'hr', 'details', 'summary', 'div'];
      var FORMAT_TAGS = ['strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del', 'ins', 'a', 'code', 'sub', 'sup'];

      /** Sanitised HTML parsed into an inert document, so reading it never runs content. */
      function cleanBody(html) {
        var doc = document.implementation.createHTMLDocument('');
        AuroraDocs.setHTML(doc.body, ed.sanitize(String(html || '')));
        return doc.body;
      }

      /** Changed block and formatting tag counts between two HTML versions. */
      function structureOf(beforeHTML, afterHTML) {
        var before = cleanBody(beforeHTML);
        var after = cleanBody(afterHTML);
        function changes(tags) {
          var out = [];
          tags.forEach(function (tag) {
            var a = before.querySelectorAll(tag).length;
            var b = after.querySelectorAll(tag).length;
            if (a !== b) out.push({ tag: tag, before: a, after: b });
          });
          return out;
        }
        return { blocks: changes(BLOCK_TAGS), formatting: changes(FORMAT_TAGS) };
      }

      /** Compares two revisions (or a revision and 'current'). Shows the result in a panel. */
      function compare(aId, bId) {
        return Promise.all([htmlOf(aId), htmlOf(bId)]).then(function (pair) {
          if (!AuroraDocs.diffHTML) throw new Error('diff module not loaded');
          var d = AuroraDocs.diffHTML(pair[0], pair[1]);
          d.structure = structureOf(pair[0], pair[1]);
          showDiff(d, pair);
          return d;
        }).catch(failed);
      }

      /** Adds a read-only sanitised copy of an HTML revision to a side-by-side column. */
      function fillPreview(column, html) {
        var body = cleanBody(html);
        while (body.firstChild) {
          var node = body.firstChild;
          body.removeChild(node);
          column.appendChild(document.importNode(node, true));
        }
        // The preview is inert: links, buttons and forms cannot navigate or submit the page.
        Array.prototype.forEach.call(column.querySelectorAll('a,button,input,select,textarea'), function (el) {
          el.setAttribute('tabindex', '-1');
          if (/^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) el.setAttribute('disabled', '');
        });
        if ('inert' in column) column.inert = true;
        column.addEventListener('click', function (e) { e.preventDefault(); });
        column.addEventListener('submit', function (e) { e.preventDefault(); });
      }

      /** Renders the text diff and the sanitised side-by-side view. */
      function showDiff(d, pair) {
        var old = document.querySelector('.aurora-rev-diff');
        if (old) old.parentNode.removeChild(old);
        var box = AuroraDocs.make('div', { class: 'aurora-rev-diff', role: 'dialog', 'aria-label': ed.t('revCompare') });
        var head = AuroraDocs.make('div', { class: 'aurora-rev-diff-head', text: ed.t('revCompare') + ': +' + d.added + ' / -' + d.removed });
        var body = AuroraDocs.make('div', { class: 'aurora-rev-diff-body' });
        d.segments.forEach(function (seg) {
          var el = document.createElement(seg.type === 'same' ? 'span' : seg.type === 'add' ? 'ins' : 'del');
          if (seg.type !== 'same') el.setAttribute('aria-label', (seg.type === 'add' ? ed.t('revAdded') : ed.t('revRemoved')) + ': ');
          el.textContent = seg.text + ' ';
          body.appendChild(el);
        });
        if (!d.segments.length) body.textContent = ed.t('revNoDiff');

        var struct = d.structure || { blocks: [], formatting: [] };
        var changes = struct.blocks.concat(struct.formatting);
        var summary = changes.map(function (c) { return c.tag + ' ' + c.before + '\u2192' + c.after; }).join(', ');
        var structure = AuroraDocs.make('div', {
          class: 'aurora-rev-struct',
          text: changes.length ? ed.t('revStructure') + ': ' + summary : ed.t('revNoStructure')
        });

        var side = AuroraDocs.make('div', { class: 'aurora-rev-side' });
        side.setAttribute('style', 'display:flex;gap:10px;overflow:auto;align-items:stretch;');
        [
          [ed.t('revBefore'), pair[0]],
          [ed.t('revAfter'), pair[1]]
        ].forEach(function (item) {
          var col = AuroraDocs.make('div', { class: 'aurora-rev-side-col' });
          col.setAttribute('style', 'flex:1 1 0;min-width:0;border:1px solid #d0d5dd;border-radius:6px;background-color:#ffffff;color:#111111;padding:8px;overflow:auto;max-height:220px;');
          col.appendChild(AuroraDocs.make('div', {
            class: 'aurora-rev-side-title',
            text: item[0]
          })).setAttribute('style', 'font-weight:600;margin-bottom:6px;');
          var content = AuroraDocs.make('div', { class: 'aurora-rev-side-body' });
          content.setAttribute('style', 'line-height:1.5;overflow-wrap:anywhere;');
          fillPreview(content, item[1]);
          col.appendChild(content);
          side.appendChild(col);
        });

        var close = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('close') });
        close.addEventListener('click', function () { box.parentNode.removeChild(box); });
        box.appendChild(head); box.appendChild(body); box.appendChild(structure); box.appendChild(side); box.appendChild(close);
        ed.root.appendChild(box);
        close.focus();
      }

      function restore(id) {
        if (srv) {
          return call('get', id).then(function (data) {
            ed._pushHistory();
            ed.setHTML(data.da || '');
            ed.afterEdit();
            if (data.dd) {
              try { applyData(typeof data.dd === 'string' ? JSON.parse(data.dd) : data.dd); }
              catch (e) { /* an old or broken row restores the HTML only */ }
            }
            ed.notify(ed.t('revRestored'), 'info');
            return true;
          }).catch(function (err) { failed(err); return false; });
        }
        var rev = list.filter(function (r) { return r.id === id; })[0];
        if (!rev) return false;
        ed._pushHistory();
        ed.setHTML(rev.html);
        ed.afterEdit();
        applyData(rev.data);
        ed.notify(ed.t('revRestored'), 'info');
        return true;
      }

      function remove(id) {
        if (srv) {
          return call('remove', id).then(function (data) {
            setList(data.revisions || []);
            return !!data.removed;
          }).catch(function (err) { failed(err); return false; });
        }
        var i = list.findIndex(function (r) { return r.id === id; });
        if (i < 0) return false;
        list.splice(i, 1);
        persist();
        return true;
      }

      function openPanel() {
        var wrap = AuroraDocs.make('div', { class: 'aurora-revisions aurora-palette-title-wrap' });
        var save = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('revSnap') });
        save.addEventListener('mousedown', function (e) { e.preventDefault(); });
        save.addEventListener('click', function () {
          ed._closePopover();
          var rev = snapshot(null);
          ed.notify(rev ? ed.t('revSnap') + ': ' + rev.label : ed.t('revSnap'), 'info');
        });
        wrap.appendChild(save);
        if (loading) {
          wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-cm-title', text: ed.t('revLoading') }));
          return wrap;
        }
        if (!list.length) {
          wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-cm-title', text: ed.t('revEmpty') }));
          return wrap;
        }
        list.forEach(function (r) {
          var row = AuroraDocs.make('div', { class: 'aurora-rev-row' });
          var when = AuroraDocs.make('span', { class: 'aurora-rev-label', text: r.label });
          var rs = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('revRestore') });
          var rm = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('revRemove') });
          rs.addEventListener('mousedown', function (e) { e.preventDefault(); });
          rm.addEventListener('mousedown', function (e) { e.preventDefault(); });
          rs.addEventListener('click', function () { ed._closePopover(); restore(r.id); });
          rm.addEventListener('click', function () { remove(r.id); ed._closePopover(); });
          var cmp = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('revCompare') });
          cmp.addEventListener('mousedown', function (e) { e.preventDefault(); });
          cmp.addEventListener('click', function () { ed._closePopover(); compare(r.id, 'current'); });
          row.appendChild(when); row.appendChild(cmp); row.appendChild(rs); row.appendChild(rm);
          wrap.appendChild(row);
        });
        return wrap;
      }

      ed.addCommand({
        name: 'revisions', group: 'view', type: 'popover', label: 'revisions', panelRole: 'group',
        popover: function () {
          // Server mode: refresh the list each time the panel opens, so other editors' saves show up.
          if (srv) refresh();
          return openPanel();
        }
      });

      if (cfg.autoSnapshotMs > 0) {
        var timer = setInterval(function () { if (ed.isDirty && ed.isDirty()) snapshot(null); }, cfg.autoSnapshotMs);
        ed.on('destroy', function () { clearInterval(timer); });
      }

      var ready = srv ? refresh() : Promise.resolve(list);

      return {
        snapshot: snapshot,
        list: function () { return list.map(function (r) { return { id: r.id, label: r.label, at: r.at }; }); },
        restore: restore,
        compare: compare,
        remove: remove,
        refresh: refresh,
        ready: ready
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);
