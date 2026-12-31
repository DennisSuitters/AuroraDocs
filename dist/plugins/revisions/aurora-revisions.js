/* Plugin: revision history. Keeps named snapshots of the document and lets the
 * user restore one. Snapshots live in memory by default. Pass a storage adapter to
 * persist them in the page, or a server to keep them in a database.
 *
 * Options:
 *   max: 20                    snapshots kept (oldest dropped first)
 *   autoSnapshotMs: 0          take a snapshot automatically every N ms when the document changed (0 = off)
 *   storage: null              {load(docId) -> [], save(docId, list)} adapter (synchronous, page-only)
 *   docId: 'default'           key for the storage adapter
 *   author: ''                 optional author name stored with local and server snapshots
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
 * da (for save: the revision HTML; for get and remove: the revision's id), a (the action: list,
 * get, save or remove), and on save optional label (plain text, max 200) and author (max 120).
 * A save also sends dd: the CMS data as a JSON object. Get returns dd when the row has it and
 * list/get return label and author; an old row without dd restores the HTML only.
 *
 * Also exposes api.snapshot(label), api.list(), api.restore(id), api.remove(id),
 * api.refresh() (server mode: reload the list) and api.ready (a Promise, resolved once the
 * list has loaded; resolved at once without a server).
 *
 * api.compare(aId, bId) compares two revisions (either can be 'current'). It returns the word
 * diff `{ segments, added, removed }` plus `structure`: `{ blocks, formatting, attributes }`.
 * Changed tags are `{ tag, before, after }`; attribute changes are `{ tag, attribute, before, after }`
 * for attributes such as image alt text and link addresses. Elements are aligned by id or a stable
 * identity attribute (image source, link address, audio/video source or time date) in document
 * order, so an insertion or deletion does not shift later elements. Attributes of an inserted or
 * deleted element have null on the missing side. A formatting-only change therefore still names the
 * changed formatting tag when the word diff has the same text. The comparison panel shows the word
 * diff, the structure summary and a read-only side-by-side view of the sanitised HTML of both
 * versions, with changed words marked as ins and del. Panel colours use the editor's theme
 * variables with light fallbacks. Each editor owns its own panel; Escape or the
 * Close button removes it and returns focus to the button that opened it.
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

  var diffSeq = 0;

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
      var cfg = Object.assign({ max: 20, autoSnapshotMs: 0, storage: null, docId: 'default', author: '', server: null }, opts || {});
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
        list = (Array.isArray(items) ? items : []).map(function (r) {
          return Object.assign({}, r, { author: r && r.author != null ? String(r.author) : '' });
        });
        seq = list.reduce(function (m, r) { return Math.max(m, r.id); }, seq);
      }

      /** Cuts a string at a UTF-8 byte limit without splitting a character. */
      function clipBytes(text, maxBytes) {
        var out = '', bytes = 0;
        for (var i = 0; i < text.length; i++) {
          var code = text.charCodeAt(i);
          if (code >= 0xD800 && code <= 0xDBFF && i + 1 < text.length) {
            if (bytes + 4 > maxBytes) break;
            out += text.slice(i, i + 2); bytes += 4; i++;
          } else {
            var size = code < 0x80 ? 1 : code < 0x800 ? 2 : 3;
            if (bytes + size > maxBytes) break;
            out += text.charAt(i); bytes += size;
          }
        }
        return out;
      }

      /** One-line text that matches the server's control-character and byte limits. */
      function cleanText(value, maxBytes) {
        var text = String(value == null ? '' : value).replace(/[\x00-\x1F\x7F]+/g, ' ').trim();
        return clipBytes(text, maxBytes).trim();
      }

      function authorName() { return cleanText(cfg.author, 120); }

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

      // Posts id, t, c, da, dd, extra fields and the action a to the server. Resolves with the parsed JSON, or rejects.
      // da is the revision HTML for save, the revision id for get and remove, and empty for list.
      function call(action, da, dd, extra) {
        var body = new FormData();
        body.append('id', srv.id);
        body.append('t', srv.table);
        body.append('c', srv.column);
        body.append('da', da === undefined || da === null ? '' : String(da));
        if (dd !== undefined) body.append('dd', dd);
        if (extra && typeof extra === 'object') {
          Object.keys(extra).forEach(function (key) {
            if (extra[key] !== undefined && extra[key] !== null) body.append(key, String(extra[key]));
          });
        }
        body.append('a', action);
        var headers = Object.assign({}, srv.headers);
        if (srv.token) headers['X-Revisions-Token'] = srv.token;
        return AuroraDocs.request(srv.url, {
          method: 'POST', body: body, credentials: 'same-origin', headers: headers, ok: false
        })
          .then(function (r) {
            return AuroraDocs.readResponse(r, { as: 'json', maxBytes: 8 * 1024 * 1024 })
              .catch(function () { return { ok: false, error: 'HTTP ' + r.status }; })
              .then(function (data) {
                if (!data) data = { ok: false, error: 'HTTP ' + r.status };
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
        var text = cleanText(label, 200) || nowLabel();
        var writer = authorName();
        if (srv) {
          // The server uses the supplied label or the save time and applies the revision limit.
          // Reload the list after saving so the page shows what the database holds.
          call('save', html, JSON.stringify(cmsData()), { label: text, author: writer }).then(function (data) {
            lastSaved = html;
            setList(data.revisions || list);
            ed.emit('revision', { id: data.id, label: data.label || text, author: data.author != null ? data.author : writer });
          }).catch(failed);
          return { id: null, label: text, author: writer, pending: true };
        }
        var rev = { id: ++seq, label: text, author: writer, at: Date.now(), html: html, data: cmsData() };
        list.unshift(rev);
        if (list.length > cfg.max) list.length = cfg.max;
        lastSaved = html;
        persist();
        ed.emit('revision', { id: rev.id, label: rev.label, author: rev.author });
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

      var ATTRS = {
        img: ['src', 'alt', 'title'],
        a: ['href', 'title'],
        audio: ['src'],
        video: ['src', 'poster'],
        time: ['datetime']
      };

      function shortAttr(value) {
        if (value == null) return null;
        return value.length > 80 ? value.slice(0, 77) + '\u2026' : value;
      }

      var IDENTITY = { img: 'src', a: 'href', audio: 'src', video: 'src', time: 'datetime' };

      /** A stable key for element alignment: id first, then the tag's identity attribute. */
      function stableKey(el, tag) {
        var id = el.getAttribute('id');
        if (id) return 'id:' + id;
        var name = IDENTITY[tag];
        var value = name ? el.getAttribute(name) : null;
        return value == null ? '~' : name + ':' + value;
      }

      /** Order-preserving matches between two element lists, using their stable keys. */
      function alignElements(a, b, tag) {
        var n = a.length;
        var m = b.length;
        if (!n || !m) return [];
        var keysA = [];
        var keysB = [];
        var i;
        var j;
        for (i = 0; i < n; i++) keysA.push(stableKey(a[i], tag));
        for (j = 0; j < m; j++) keysB.push(stableKey(b[j], tag));
        var dp = [];
        for (i = 0; i <= n; i++) {
          dp.push([]);
          for (j = 0; j <= m; j++) dp[i].push(0);
        }
        for (i = n - 1; i >= 0; i--) {
          for (j = m - 1; j >= 0; j--) {
            dp[i][j] = keysA[i] === keysB[j]
              ? dp[i + 1][j + 1] + 1
              : Math.max(dp[i + 1][j], dp[i][j + 1]);
          }
        }
        var anchors = [];
        i = 0;
        j = 0;
        while (i < n && j < m) {
          if (keysA[i] === keysB[j] && dp[i][j] === dp[i + 1][j + 1] + 1) {
            anchors.push([i, j]);
            i++;
            j++;
          } else if (dp[i + 1][j] >= dp[i][j + 1]) {
            i++;
          } else {
            j++;
          }
        }
        return anchors;
      }

      function diffAttrs(out, tag, attrs, beforeEl, afterEl) {
        attrs.forEach(function (name) {
          var av = beforeEl ? beforeEl.getAttribute(name) : null;
          var bv = afterEl ? afterEl.getAttribute(name) : null;
          if (av === bv) return;
          out.push({ tag: tag, attribute: name, before: shortAttr(av), after: shortAttr(bv) });
        });
      }

      /** Pairs equal-sized gaps by order; otherwise reports all old and new elements as removed and added. */
      function diffGap(out, tag, attrs, a, b, aStart, aEnd, bStart, bEnd) {
        var an = aEnd - aStart;
        var bn = bEnd - bStart;
        if (an === bn) {
          for (var k = 0; k < an; k++) diffAttrs(out, tag, attrs, a[aStart + k], b[bStart + k]);
          return;
        }
        for (var i = aStart; i < aEnd; i++) diffAttrs(out, tag, attrs, a[i], null);
        for (var j = bStart; j < bEnd; j++) diffAttrs(out, tag, attrs, null, b[j]);
      }

      /** Attribute changes on aligned elements of the same tag, with null sides for inserted/deleted attributes. */
      function attributeChanges(before, after) {
        var out = [];
        Object.keys(ATTRS).forEach(function (tag) {
          var attrs = ATTRS[tag];
          var a = before.querySelectorAll(tag);
          var b = after.querySelectorAll(tag);
          var prevA = -1;
          var prevB = -1;
          alignElements(a, b, tag).forEach(function (pair) {
            diffGap(out, tag, attrs, a, b, prevA + 1, pair[0], prevB + 1, pair[1]);
            diffAttrs(out, tag, attrs, a[pair[0]], b[pair[1]]);
            prevA = pair[0];
            prevB = pair[1];
          });
          diffGap(out, tag, attrs, a, b, prevA + 1, a.length, prevB + 1, b.length);
        });
        return out;
      }

      /** Changed block and formatting tag counts and attribute values between two HTML versions. */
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
        return {
          blocks: changes(BLOCK_TAGS),
          formatting: changes(FORMAT_TAGS),
          attributes: attributeChanges(before, after)
        };
      }

      /** Compares two revisions (or a revision and 'current'). Shows the result in a panel. */
      function compare(aId, bId, trigger) {
        return Promise.all([htmlOf(aId), htmlOf(bId)]).then(function (pair) {
          if (!AuroraDocs.diffHTML) throw new Error('diff module not loaded');
          var d = AuroraDocs.diffHTML(pair[0], pair[1]);
          d.structure = structureOf(pair[0], pair[1]);
          showDiff(d, pair, trigger || null);
          return d;
        }).catch(failed);
      }

      /** Maps diff segments to one mark per word on each side. */
      function diffFlags(segments) {
        var before = [], after = [];
        (segments || []).forEach(function (seg) {
          var words = seg.text.split(' ').filter(Boolean);
          for (var k = 0; k < words.length; k++) {
            if (seg.type === 'same') { before.push(''); after.push(''); }
            else if (seg.type === 'del') before.push('del');
            else if (seg.type === 'add') after.push('add');
          }
        });
        return { before: before, after: after };
      }

      /** Wraps changed words in inert ins/del elements inside a side-by-side column. */
      function highlightText(column, flags) {
        if (!flags || !flags.length) return;
        var tokens = [];
        var walker = document.createTreeWalker(column, NodeFilter.SHOW_TEXT, null, false);
        var node;
        while ((node = walker.nextNode())) {
          var value = node.nodeValue || '';
          var re = /\S+/g;
          var m;
          while ((m = re.exec(value))) {
            tokens.push({ node: node, start: m.index, end: m.index + m[0].length, word: m[0], flag: flags[tokens.length] });
          }
        }
        if (tokens.length !== flags.length) return;
        var groups = [];
        tokens.forEach(function (tok) {
          var g = groups[groups.length - 1];
          if (!g || g.node !== tok.node) { g = { node: tok.node, tokens: [] }; groups.push(g); }
          g.tokens.push(tok);
        });
        groups.forEach(function (g) {
          var marked = g.tokens.some(function (tok) { return tok.flag === 'add' || tok.flag === 'del'; });
          if (!marked) return;
          var text = g.node.nodeValue;
          var frag = document.createDocumentFragment();
          var pos = 0;
          g.tokens.forEach(function (tok) {
            if (tok.start > pos) frag.appendChild(document.createTextNode(text.slice(pos, tok.start)));
            if (tok.flag === 'add' || tok.flag === 'del') {
              var mark = document.createElement(tok.flag === 'add' ? 'ins' : 'del');
              mark.setAttribute('style', tok.flag === 'add'
                ? 'background-color:var(--aurora-diff-add-bg, #dcfce7);color:var(--aurora-diff-add-fg, #14532d);text-decoration:none;'
                : 'background-color:var(--aurora-diff-del-bg, #fee2e2);color:var(--aurora-diff-del-fg, #7f1d1d);text-decoration:line-through;');
              mark.textContent = tok.word;
              frag.appendChild(mark);
            } else {
              frag.appendChild(document.createTextNode(tok.word));
            }
            pos = tok.end;
          });
          if (pos < text.length) frag.appendChild(document.createTextNode(text.slice(pos)));
          g.node.parentNode.replaceChild(frag, g.node);
        });
      }

      /** Adds a read-only sanitised copy of an HTML revision to a side-by-side column. */
      function fillPreview(column, html, flags) {
        var body = cleanBody(html);
        while (body.firstChild) {
          var node = body.firstChild;
          body.removeChild(node);
          column.appendChild(document.importNode(node, true));
        }
        highlightText(column, flags);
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
      function showDiff(d, pair, trigger) {
        var old = ed.root.querySelector('.aurora-rev-diff');
        if (old) old.parentNode.removeChild(old);
        var headId = 'aurora-rev-diff-head-' + (++diffSeq);
        var box = AuroraDocs.make('div', {
          class: 'aurora-rev-diff', role: 'dialog', 'aria-labelledby': headId
        });
        var head = AuroraDocs.make('div', { class: 'aurora-rev-diff-head', id: headId, text: ed.t('revCompare') + ': +' + d.added + ' / -' + d.removed });
        var body = AuroraDocs.make('div', { class: 'aurora-rev-diff-body' });
        d.segments.forEach(function (seg) {
          var el = document.createElement(seg.type === 'same' ? 'span' : seg.type === 'add' ? 'ins' : 'del');
          if (seg.type !== 'same') el.setAttribute('aria-label', (seg.type === 'add' ? ed.t('revAdded') : ed.t('revRemoved')) + ': ');
          el.textContent = seg.text + ' ';
          body.appendChild(el);
        });
        if (!d.segments.length) body.textContent = ed.t('revNoDiff');

        var struct = d.structure || { blocks: [], formatting: [], attributes: [] };
        var changes = struct.blocks.concat(struct.formatting);
        var summaryParts = changes.map(function (c) { return c.tag + ' ' + c.before + '\u2192' + c.after; });
        (struct.attributes || []).forEach(function (a) {
          if (a.before == null) {
            summaryParts.push(a.tag + ' ' + a.attribute + ' ' + ed.t('revAdded') + ' ' + a.after);
          } else if (a.after == null) {
            summaryParts.push(a.tag + ' ' + a.attribute + ' ' + ed.t('revRemoved') + ' ' + a.before);
          } else {
            summaryParts.push(a.tag + ' ' + a.attribute + ' ' + a.before + '\u2192' + a.after);
          }
        });
        var summary = summaryParts.join(', ');
        var structure = AuroraDocs.make('div', {
          class: 'aurora-rev-struct',
          text: summaryParts.length ? ed.t('revStructure') + ': ' + summary : ed.t('revNoStructure')
        });

        var marks = diffFlags(d.segments);
        var side = AuroraDocs.make('div', { class: 'aurora-rev-side' });
        side.setAttribute('style', 'display:flex;gap:10px;overflow:auto;align-items:stretch;');
        [
          [ed.t('revBefore'), pair[0], marks.before],
          [ed.t('revAfter'), pair[1], marks.after]
        ].forEach(function (item) {
          var col = AuroraDocs.make('div', { class: 'aurora-rev-side-col' });
          col.setAttribute('style', 'flex:1 1 0;min-width:0;border:1px solid var(--aurora-border, #d0d5dd);border-radius:6px;background-color:var(--aurora-bg, #ffffff);color:var(--aurora-fg, #111111);padding:8px;overflow:auto;max-height:220px;');
          col.appendChild(AuroraDocs.make('div', {
            class: 'aurora-rev-side-title',
            text: item[0]
          })).setAttribute('style', 'font-weight:600;margin-bottom:6px;');
          var content = AuroraDocs.make('div', { class: 'aurora-rev-side-body' });
          content.setAttribute('style', 'line-height:1.5;overflow-wrap:anywhere;');
          fillPreview(content, item[1], item[2]);
          col.appendChild(content);
          side.appendChild(col);
        });

        var close = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('close') });
        function closeDiff() {
          if (box.parentNode) box.parentNode.removeChild(box);
          var back = trigger && trigger.isConnected ? trigger : ed.root.querySelector('[data-cmd="revisions"]');
          if (back && typeof back.focus === 'function') {
            try { back.focus(); } catch (e) { /* the trigger can be gone with its panel */ }
          }
        }
        close.addEventListener('click', closeDiff);
        box.addEventListener('keydown', function (e) {
          if (e.key !== 'Escape') return;
          e.preventDefault();
          e.stopPropagation();
          closeDiff();
        });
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
          var when = AuroraDocs.make('span', { class: 'aurora-rev-label', text: r.label + (r.author ? ' · ' + r.author : '') });
          var rs = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('revRestore') });
          var rm = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('revRemove') });
          rs.addEventListener('mousedown', function (e) { e.preventDefault(); });
          rm.addEventListener('mousedown', function (e) { e.preventDefault(); });
          rs.addEventListener('click', function () { ed._closePopover(); restore(r.id); });
          rm.addEventListener('click', function () { remove(r.id); ed._closePopover(); });
          var cmp = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('revCompare') });
          cmp.addEventListener('mousedown', function (e) { e.preventDefault(); });
          cmp.addEventListener('click', function () { ed._closePopover(); compare(r.id, 'current', cmp); });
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
        list: function () { return list.map(function (r) { return { id: r.id, label: r.label, author: r.author || '', at: r.at }; }); },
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
