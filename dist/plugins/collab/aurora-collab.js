/* Plugin: optional real-time collaboration.
 *
 * Transport: a WebSocket endpoint that relays JSON messages to everyone in a room, or a
 * BroadcastChannel for same-origin tabs when no URL is given. The server contract is deliberately
 * small: every message is JSON; broadcast it unchanged to every other socket in the same room.
 *
 *   { type: 'hello', room, client, user, markup }
 *   { type: 'presence', client, user, offset, from?, to? }
 *   { type: 'patch', client, baseRev, rev, start, remove, insert, markup }
 *   { type: 'request', client }
 *   { type: 'snapshot', client, rev, html, markup }
 *
 * `markup` is the editor's profile ('html', 'plain' or 'email'). A patch or snapshot from a peer
 * in another profile is not applied, because converting it here would flatten it silently; the
 * mismatch is reported through the 'collab-markup' event and a notification instead.
 *
 * Patches are one splice against the previous revision. A client that cannot apply a patch asks
 * for a snapshot; the newest snapshot wins. This is intentionally a small adapter, not a CRDT:
 * simultaneous edits converge after resync, and the plugin reports the resync instead of silently
 * losing a change. Store the authoritative document on the server as well as in the editor.
 *
 * Presence sends the caret `offset` plus the full selection range `from`/`to` when one exists.
 * Older peers can omit `from`/`to` and keep using `offset`. Set `observer: true` for a read-only
 * viewer: it sends hello, presence and requests, but never patches, snapshots or markup.
 *
 * API: editor.getPlugin('collab') => { connected(), peers(), observer(), close() }
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { collabSynced: 'Document synced', collabConflict: 'Document changed elsewhere; your changes were kept on top', collabPeers: 'People editing',       collabOffline: 'Offline; changes will sync when the connection returns',
      collabMarkupMismatch: 'Another editor is using {remote} markup while this one is {local}; its changes were not applied.',
      collabMarkupMatch: 'Both editors use {markup} markup again; changes are applied.',
        collabMarkupKept: 'Kept {markup} markup; the other profile was not adopted.' },
    de: { collabSynced: 'Dokument abgeglichen', collabConflict: 'Dokument wurde anderswo geändert; Ihre Änderungen wurden darübergelegt', collabPeers: 'Personen bearbeiten', collabOffline: 'Offline; Änderungen werden bei Verbindung abgeglichen',
      collabMarkupMismatch: 'Ein anderes Fenster verwendet {remote}-Markup, dieses {local}; seine Änderungen wurden nicht übernommen.',
      collabMarkupMatch: 'Beide Fenster verwenden wieder {markup}-Markup; Änderungen werden übernommen.',
        collabMarkupKept: '{markup}-Markup beibehalten; das andere Profil wurde nicht übernommen.' }
  };

  var MAX_HTML_LENGTH = 2 * 1024 * 1024;
  var MAX_CLIENT_ID = 128;
  var MAX_PEER_NAME = 80;
  var MARKUP_MODES = ['html', 'plain', 'email'];

  function id() {
    return 'c-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }

  function isPlainObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value)
      && Object.prototype.toString.call(value) === '[object Object]';
  }

  function isNonNegInt(value) {
    return typeof value === 'number' && isFinite(value) && Math.floor(value) === value
      && value >= 0 && value <= 9007199254740991;
  }

  function isMarkupMode(value) {
    return MARKUP_MODES.indexOf(value) >= 0;
  }

  // An absent profile is accepted for older peers; a present one must be a known profile.
  function validMarkup(value) {
    return value === undefined || value === null || value === '' || isMarkupMode(value);
  }

  function cleanClient(value) {
    return typeof value === 'string' && value.length > 0 && value.length <= MAX_CLIENT_ID ? value : null;
  }

  function cleanUser(value) {
    var user = isPlainObject(value) ? value : {};
    var name = typeof user.name === 'string' ? user.name.slice(0, MAX_PEER_NAME) : '';
    var color = typeof user.color === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(user.color)
      ? user.color : '#4f46e5';
    var out = { name: name || 'Guest', color: color };
    if (typeof user.id === 'string') out.id = user.id.slice(0, MAX_CLIENT_ID);
    return out;
  }

  function base64Url(value) {
    var text = String(value);
    var binary = '';
    if (typeof TextEncoder === 'function') {
      var bytes = new TextEncoder().encode(text);
      for (var i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    } else {
      binary = unescape(encodeURIComponent(text));
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function offsetOf(root, node, offset) {
    if (!root.contains(node)) return 0;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var count = 0, n;
    while ((n = walker.nextNode())) {
      if (n === node) return count + Math.min(offset, n.nodeValue.length);
      count += n.nodeValue.length;
    }
    return count;
  }

  function rangeAtOffset(root, offset) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var count = 0, n;
    while ((n = walker.nextNode())) {
      var len = n.nodeValue.length;
      if (count + len >= offset) {
        var r = document.createRange();
        r.setStart(n, Math.max(0, Math.min(len, offset - count)));
        r.collapse(true);
        return r;
      }
      count += len;
    }
    return null;
  }

  function rangeBetweenOffsets(root, from, to) {
    var start = rangeAtOffset(root, from);
    var end = rangeAtOffset(root, to);
    if (!start || !end) return null;
    var r = document.createRange();
    r.setStart(start.startContainer, start.startOffset);
    r.setEnd(end.startContainer, end.startOffset);
    return r.collapsed ? null : r;
  }

  function diff(a, b) {
    var start = 0, endA = a.length, endB = b.length;
    while (start < endA && start < endB && a.charAt(start) === b.charAt(start)) start++;
    while (endA > start && endB > start && a.charAt(endA - 1) === b.charAt(endB - 1)) { endA--; endB--; }
    return { start: start, remove: endA - start, insert: b.slice(start, endB) };
  }

  function createTransport(cfg, onMessage, onStatus) {
    var closed = false, socket = null, channel = null, retry = null;
    function send(msg) {
      var text = JSON.stringify(msg);
            if (socket && socket.readyState === 1) socket.send(text);
      else if (channel) channel.postMessage(msg);
    }
    if (cfg.url && typeof WebSocket === 'function') {
      var connect = function () {
        if (closed) return;
        var url = cfg.url;
        if (!/[?&]room=/.test(url)) {
          url += (url.indexOf('?') >= 0 ? '&' : '?') + 'room=' + encodeURIComponent(cfg.room || 'default');
        }
        // Tokens stay out of the URL (and proxy logs) by default. Legacy servers that only read
        // ?token= can still opt in with tokenInQuery.
        if (cfg.token && cfg.tokenInQuery) {
          url += (url.indexOf('?') >= 0 ? '&' : '?') + 'token=' + encodeURIComponent(cfg.token);
        }
        // Only offer subprotocols when a token needs one, so relays that do not select a
        // subprotocol keep accepting connections.
        if (cfg.token && !cfg.tokenInQuery) {
          socket = new WebSocket(url, ['aurora-collab', 'aurora-token.' + base64Url(cfg.token)]);
        } else {
          socket = new WebSocket(url);
        }
        socket.onopen = function () { onStatus(true); };
        socket.onmessage = function (e) {
          if (typeof e.data !== 'string' || e.data.length > MAX_HTML_LENGTH * 2) return;
          try { onMessage(JSON.parse(e.data)); } catch (err) { /* ignore malformed relays */ }
        };
        socket.onclose = function () {
          onStatus(false);
          if (!closed) retry = setTimeout(connect, Math.min(30000, (retry && retry.delay || 1000) * 2));
        };
        socket.onerror = function () { try { socket.close(); } catch (e) { /* already closed */ } };
      };
      connect();
    } else if (typeof BroadcastChannel === 'function') {
      channel = new BroadcastChannel('aurora-collab:' + cfg.room);
      channel.onmessage = function (e) { onMessage(e.data); };
      setTimeout(function () { onStatus(true); }, 0);
    }
    return {
      send: send,
      close: function () {
        closed = true;
        clearTimeout(retry);
        if (socket) { try { socket.close(); } catch (e) { /* ignore */ } }
        if (channel) { try { channel.close(); } catch (e) { /* ignore */ } }
      }
    };
  }

  // A peer's colour comes from the host, so nothing may assume a dark background. The name gets
  // whichever ink reads better on it: white above the WCAG luminance where the two cross, the
  // theme's near-black below it. A colour that is not a hex triplet keeps the CSS fallback.
  function ink(color) {
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(color || ''));
    if (!m) return '#fff';
    var hex = m[1];
    if (hex.length === 3) hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
    var lum = function (start) {
      var v = parseInt(hex.slice(start, start + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    var l = 0.2126 * lum(0) + 0.7152 * lum(2) + 0.0722 * lum(4);
    return l > 0.179 ? '#111827' : '#fff';
  }

  AuroraDocs.registerPlugin({
    name: 'collab',
    displayName: 'Collaboration',
    strings: strings,
    init: function (ed, options) {
      var opts = Object.assign({
        room: 'default', url: null, name: 'Guest', client: id(), color: null, observer: false,
        debounce: 180, endpoint: null, token: null, csrf: null, tokenInQuery: false, saveDebounce: 1000, onStatus: null,
        // A peer that switched profile while this client also switched can be resolved by the host.
        // Return 'remote' to follow that peer (through requestMarkup, so a lossy switch still asks)
        // or 'local' to keep this document's profile. The default keeps the local profile and reports
        // the conflict, so a remote peer can never silently rewrite the document contract.
        resolveMarkupConflict: null
      }, options || {});
      var tokenValue = typeof opts.token === 'function' ? opts.token({ room: opts.room }) : opts.token;
      var observer = opts.observer === true;
      opts.user = { id: opts.client, name: opts.name, color: opts.color || '#4f46e5' };
      if (observer && typeof ed.setReadOnly === 'function') ed.setReadOnly(true);
      var rev = 0, lastHtml = ed.getHTML(), suppress = false, timer = null, connected = false;
      var peers = Object.create(null);
      // Local patches that a snapshot has not confirmed yet. They are replayed on top of any
      // newer snapshot instead of being dropped, which is what stops a resync losing an edit.
      var journal = [];
      var conflictOpen = false;
      // Peers can be in different markup profiles. Applying their HTML here would run it through
      // this editor's profile and flatten it, so mismatched peers are reported and not applied.
      var markupPeers = {};
      var resolvingMarkup = false;
      var remoteAttempts = Object.create(null);
      function sameMarkup(msg) {
        if (!msg.markup || msg.markup === ed.markup) {
          // A peer that switched back (or whose host reloaded with the same profile) can be applied
          // again; say so once instead of leaving the room looking permanently blocked.
          var blockedKey = String(msg.client) + '!blocked';
          if (markupPeers[blockedKey]) {
            delete markupPeers[blockedKey];
            ed.emit('collab-markup', { client: msg.client, local: ed.markup, remote: msg.markup, blocked: false });
            ed.notify(ed.t('collabMarkupMatch', { markup: ed.markup }), 'ok', 3000);
          }
          return true;
        }
        var key = String(msg.client) + ':' + String(msg.markup);
        if (!markupPeers[key]) {
          markupPeers[key] = true;
          markupPeers[String(msg.client) + '!blocked'] = true;
          var detail = { client: msg.client, local: ed.markup, remote: msg.markup, blocked: true, resolved: false };
          ed.emit('collab-markup', detail);
          ed.emit('collab-markup-conflict', detail);
          ed.notify(ed.t('collabMarkupMismatch', { remote: msg.markup, local: ed.markup }), 'error', 5000);
          // A host can decide which profile wins. The switch goes through requestMarkup(), so a
          // switch that would lose formatting still asks or calls onMarkupChange first.
          var attemptKey = String(msg.client) + ':' + String(msg.markup);
          if (resolvingMarkup || remoteAttempts[attemptKey]) return false;
          var choice = typeof opts.resolveMarkupConflict === 'function'
            ? opts.resolveMarkupConflict.call(ed, detail, ed) : 'local';
          if (choice === 'remote' && typeof ed.requestMarkup === 'function') {
            resolvingMarkup = true;
            remoteAttempts[attemptKey] = true;
            ed.requestMarkup(msg.markup).then(function (ok) {
              resolvingMarkup = false;
              detail.resolved = !!ok;
              ed.emit('collab-markup-resolved', detail);
              if (!ok) {
                // Keep the conflict reported, but do not retry in a loop if the writer declined.
                ed.notify(ed.t('collabMarkupKept', { markup: ed.markup }), 'info', 4000);
                return;
              }
              transport.send({ type: 'markup', client: opts.client, markup: ed.markup });
              // The peer's last patch was ignored while the profiles differed; ask for a fresh
              // snapshot now that both sides can accept one.
              transport.send({ type: 'request', client: opts.client });
              setTimeout(function () { delete remoteAttempts[attemptKey]; }, 10000);
            }, function () {
              resolvingMarkup = false;
              delete remoteAttempts[attemptKey];
              ed.emit('collab-markup-resolved', detail);
            });
          }
        }
        return false;
      }
      var layer = document.createElement('div');
      layer.className = 'aurora-collab-layer';
      layer.setAttribute('aria-hidden', 'true');
      ed.root.appendChild(layer);
      var status = document.createElement('div');
      status.className = 'aurora-collab-peers';
      status.setAttribute('role', 'group');
      status.setAttribute('aria-label', ed.t('collabPeers'));
      ed.root.appendChild(status);

      function caretOffset() {
        var sel = window.getSelection();
        if (!sel || !sel.rangeCount || !ed.editable.contains(sel.getRangeAt(0).startContainer)) return 0;
        return offsetOf(ed.editable, sel.getRangeAt(0).startContainer, sel.getRangeAt(0).startOffset);
      }

      function selectionInfo() {
        var sel = window.getSelection();
        if (!sel || !sel.rangeCount) return { from: 0, to: 0 };
        var range = sel.getRangeAt(0);
        if (!ed.editable.contains(range.startContainer) || !ed.editable.contains(range.endContainer)) {
          return { from: 0, to: 0 };
        }
        var from = offsetOf(ed.editable, range.startContainer, range.startOffset);
        var to = range.collapsed ? from : offsetOf(ed.editable, range.endContainer, range.endOffset);
        if (to < from) { var swap = from; from = to; to = swap; }
        return { from: from, to: to };
      }

      function presencePayload() {
        var info = selectionInfo();
        return {
          type: 'presence', client: opts.client, user: opts.user,
          offset: info.from, from: info.from, to: info.to
        };
      }

      function renderPresence() {
        layer.textContent = '';
        status.textContent = '';
        var list = Object.keys(peers).map(function (k) { return peers[k]; });
        var box = ed.editable.getBoundingClientRect();
        list.forEach(function (peer) {
          var user = peer.user && typeof peer.user === 'object' ? peer.user : {};
          var color = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(user.color || '')) ? String(user.color) : '#4f46e5';
          var name = user.name || 'Guest';
          var chip = document.createElement('span');
          chip.className = 'aurora-collab-chip';
          chip.style.background = color;
          chip.style.color = ink(color);
          chip.textContent = name;
          status.appendChild(chip);
          if (isNonNegInt(peer.from) && isNonNegInt(peer.to) && peer.to > peer.from) {
            var selected = rangeBetweenOffsets(ed.editable, peer.from, peer.to);
            if (selected && selected.getClientRects) {
              Array.prototype.forEach.call(selected.getClientRects(), function (rect) {
                if (!rect || (!rect.width && !rect.height)) return;
                var highlight = document.createElement('span');
                highlight.className = 'aurora-collab-selection';
                highlight.style.position = 'absolute';
                highlight.style.left = (rect.left - box.left + ed.editable.scrollLeft) + 'px';
                highlight.style.top = (rect.top - box.top + ed.editable.scrollTop) + 'px';
                highlight.style.width = rect.width + 'px';
                highlight.style.height = rect.height + 'px';
                highlight.style.background = color;
                highlight.style.opacity = '0.22';
                highlight.style.borderRadius = '2px';
                highlight.style.pointerEvents = 'none';
                layer.appendChild(highlight);
              });
            }
          }
          if (typeof peer.offset !== 'number' || !isFinite(peer.offset)) return;
          var r = rangeAtOffset(ed.editable, peer.offset);
          if (!r) return;
          var rect = r.getBoundingClientRect();
          if (!rect || (!rect.width && !rect.height)) return;
          var caret = document.createElement('span');
          caret.className = 'aurora-collab-caret';
          caret.style.left = (rect.left - box.left + ed.editable.scrollLeft) + 'px';
          caret.style.top = (rect.top - box.top + ed.editable.scrollTop) + 'px';
          caret.style.background = color;
          var label = document.createElement('span');
          label.className = 'aurora-collab-caret-label';
          label.textContent = name;
          label.style.background = color;
          label.style.color = ink(color);
          caret.appendChild(label);
          layer.appendChild(caret);
        });
        status.hidden = !list.length;
      }

      function applyRemote(html, selection, meta) {
        if (html === lastHtml) return true;
        if (meta && !sameMarkup(meta)) return false;
        suppress = true;
        var focus = document.activeElement === ed.editable;
        var offset = focus ? caretOffset() : null;
        try {
          ed._setEditableHTML(html);
          if (focus && offset != null) {
            var r = rangeAtOffset(ed.editable, offset);
            if (r) ed._setSelectionRange(r);
          }
          lastHtml = ed.getHTML();
          if (!observer && ed._setDirty) ed._setDirty(true);
          if (ed._scheduleStateUpdate) ed._scheduleStateUpdate();
        } finally {
          suppress = false;
        }
        return true;
      }

      var transport, persistTimer = null;
      function endpointUrl() {
        if (!opts.endpoint) return null;
        var base = String(opts.endpoint).replace(/\/$/, '');
        return base + (base.indexOf('?') >= 0 ? '&' : '?') + 'room=' + encodeURIComponent(opts.room);
      }
      function headers() {
        var h = { 'Content-Type': 'application/json' };
        if (tokenValue) h.Authorization = 'Bearer ' + tokenValue;
        // A cookie session needs the CSRF token from /login or /session on snapshot writes.
        var csrf = typeof opts.csrf === 'function' ? opts.csrf() : opts.csrf;
        if (csrf) h['X-Aurora-CSRF'] = String(csrf);
        return h;
      }
      /** Applies recorded local splices to a snapshot, so neither side's text disappears. */
      function replay(baseHtml, entries) {
        var html = baseHtml;
        entries.forEach(function (e) {
          var start = Math.max(0, Math.min(html.length, e.start));
          var remove = Math.max(0, Math.min(html.length - start, e.remove));
          html = html.slice(0, start) + e.insert + html.slice(start + remove);
        });
        return html;
      }

      /** Returns the snapshot with journal entries it lacks replayed on top, without mutating state. */
      function mergeWithJournal(remoteHtml, remoteRev) {
        var pending = journal.filter(function (e) { return e.rev > remoteRev; });
        return { html: pending.length ? replay(remoteHtml, pending) : remoteHtml, pending: pending };
      }

      function noteConflict(kept, serverHtml) {
        conflictOpen = true;
        var detail = { kept: kept, server: serverHtml, local: lastHtml, rev: rev };
        ed.emit('collab-conflict', detail);
        if (typeof opts.onConflict === 'function') opts.onConflict(detail);
        ed.notify(ed.t('collabConflict'), 'error', 2600);
      }

      function loadSnapshot() {
        var url = endpointUrl();
        if (!url || typeof fetch !== 'function') return Promise.resolve();
        return AuroraDocs.request(url, { credentials: 'same-origin', headers: headers(), ok: false })
          .then(function (r) {
            if (r.status === 404) return null;
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return AuroraDocs.readResponse(r, { as: 'json', maxBytes: 4 * 1024 * 1024 });
          }).then(function (data) {
          if (!data || typeof data.html !== 'string' || data.html === lastHtml) return;
          if (data.html.length > MAX_HTML_LENGTH || !isNonNegInt(data.rev) || data.rev < rev) return;
          var merge = mergeWithJournal(data.html, data.rev);
          if (merge.html.length > MAX_HTML_LENGTH) return;
          var merged = merge.html;
          var hadLocal = merged !== data.html;
          if (!applyRemote(merged, null, { client: 'server', markup: data.markup })) return;
          rev = data.rev;
          journal = [];
          if (hadLocal) {
            var change = diff(data.html, merged);
            var next = rev + 1;
            transport.send({ type: 'patch', client: opts.client, baseRev: rev, rev: next, start: change.start, remove: change.remove, insert: change.insert, markup: ed.markup });
            journal.push({ rev: next, start: change.start, remove: change.remove, insert: change.insert, markup: ed.markup });
            rev = next;
            noteConflict('local', data.html);
          }
        }).catch(function () { /* the relay remains usable without durable snapshots */ });
      }
      function postSnapshot(url, baseRev, html, nextRev) {
        return AuroraDocs.request(url, {
          method: 'POST', credentials: 'same-origin', headers: headers(), ok: false,
          body: JSON.stringify({ room: opts.room, rev: nextRev, baseRev: baseRev, html: html, markup: ed.markup, client: opts.client })
        });
      }
      function persistSnapshot() {
        if (!opts.endpoint || typeof fetch !== 'function' || observer) return;
        var url = endpointUrl();
        clearTimeout(persistTimer);
        persistTimer = setTimeout(function () {
          postSnapshot(url, rev - 1, lastHtml, rev).then(function (r) {
            if (r.status !== 409) return null;
            // The server has a newer revision: keep both sides by replaying local patches on
            // top of the server copy, then write that merged document with a fresh base revision.
            return AuroraDocs.readResponse(r, { as: 'json', maxBytes: 4 * 1024 * 1024 })
              .catch(function () { return null; }).then(function (data) {
              if (!data || typeof data.html !== 'string' || data.html.length > MAX_HTML_LENGTH) return null;
              // The server rejected the write, so every journalled local splice is still
              // unsaved. Replaying them keeps the writer's text; the server copy that was
              // replaced is reported to onConflict. Server revisions are not comparable to
              // this client's counter, so they are not used to filter the journal here.
              var serverRev = isNonNegInt(data.rev) ? data.rev : rev;
              var merged = journal.length ? replay(data.html, journal) : data.html;
              if (merged.length > MAX_HTML_LENGTH) return null;
              var change = diff(data.html, merged);
              var next = serverRev + (merged === data.html ? 0 : 1);
              if (!applyRemote(merged, null, { client: 'server', markup: data.markup })) return null;
              if (merged === data.html) return null;
              rev = next;
              journal = [];
              journal.push({ rev: next, start: change.start, remove: change.remove, insert: change.insert, markup: ed.markup });
              noteConflict('local', data.html);
              return postSnapshot(url, serverRev, merged, next);
            });
          }).catch(function () { /* retry on the next edit or reconnect */ });
        }, opts.saveDebounce);
      }
      function onSubmit() {
        if (suppress || observer) return;
        var html = ed.getHTML();
        if (html === lastHtml) return;
        var change = diff(lastHtml, html);
        var next = rev + 1;
        transport.send({ type: 'patch', client: opts.client, baseRev: rev, rev: next, start: change.start, remove: change.remove, insert: change.insert, markup: ed.markup });
        journal.push({ rev: next, start: change.start, remove: change.remove, insert: change.insert, markup: ed.markup });
        rev = next;
        lastHtml = html;
        persistSnapshot();
      }

      // Relay peers are not trusted: every field is checked before it can reach the document, the
      // peer list or the journal. Invalid messages are ignored instead of throwing.
      function onMessage(msg) {
        if (!isPlainObject(msg)) return;
        var client = cleanClient(msg.client);
        if (!client || client === opts.client) return;
        if (typeof msg.type !== 'string' || !validMarkup(msg.markup)) return;
        if (msg.type === 'hello') {
          transport.send(presencePayload());
          // A brand-new blank peer must not overwrite an established document. A peer with
          // changes offers its snapshot; a peer that joins later asks for one when it edits.
          if (rev > 0 && !observer) transport.send({ type: 'snapshot', client: opts.client, rev: rev, html: lastHtml, markup: ed.markup });
        } else if (msg.type === 'markup') {
          if (!isMarkupMode(msg.markup)) return;
          // A profile switch is announced at once, before the next patch, so a peer can show the
          // mismatch (or the recovery) without waiting for an edit that would be ignored.
          sameMarkup(msg);
        } else if (msg.type === 'presence') {
          var hasRange = msg.from !== undefined || msg.to !== undefined;
          var offset = msg.offset;
          var from, to;
          if (hasRange) {
            if (!isNonNegInt(msg.from) || !isNonNegInt(msg.to) || msg.from > msg.to
                || msg.to > MAX_HTML_LENGTH) return;
            from = msg.from; to = msg.to;
            if (offset === undefined) offset = from;
            else if (!isNonNegInt(offset) || offset < from || offset > to) return;
          } else {
            if (!isNonNegInt(offset) || offset > MAX_HTML_LENGTH) return;
            from = offset; to = offset;
          }
          peers[client] = { user: cleanUser(msg.user), offset: offset, from: from, to: to };
          renderPresence();
        } else if (msg.type === 'patch') {
          if (!isNonNegInt(msg.baseRev) || !isNonNegInt(msg.rev) || !isNonNegInt(msg.start)
              || !isNonNegInt(msg.remove) || typeof msg.insert !== 'string') return;
          if (msg.insert.length > MAX_HTML_LENGTH || msg.start > lastHtml.length
              || msg.remove > lastHtml.length - msg.start) return;
          if (msg.baseRev !== rev) {
            // A patch based on an older revision cannot be applied here. Ask for the snapshot;
            // the answer merges any local changes still waiting on top of it.
            transport.send({ type: 'request', client: opts.client });
            return;
          }
          if (msg.rev !== rev + 1) return;
          var html = lastHtml.slice(0, msg.start) + msg.insert + lastHtml.slice(msg.start + msg.remove);
          if (html.length > MAX_HTML_LENGTH) return;
          // A profile mismatch leaves lastHtml at the previous revision, so do not advance rev either.
          if (!applyRemote(html, null, { client: client, markup: msg.markup })) return;
          rev = msg.rev;
          persistSnapshot();
        } else if (msg.type === 'request') {
          if (!observer) transport.send({ type: 'snapshot', client: opts.client, rev: rev, html: lastHtml, markup: ed.markup });
        } else if (msg.type === 'snapshot') {
          if (!isNonNegInt(msg.rev) || typeof msg.html !== 'string' || msg.html.length > MAX_HTML_LENGTH) return;
          if (msg.rev < rev) return;
          var merge = mergeWithJournal(msg.html, msg.rev);
          if (merge.html.length > MAX_HTML_LENGTH) return;
          var merged = merge.html;
          var kept = merged !== msg.html;
          if (merged !== lastHtml
              && !applyRemote(merged, null, { client: client, markup: msg.markup })) return;
          journal = [];
          rev = msg.rev;
          if (kept && !observer) {
            var change = diff(msg.html, merged);
            var next = rev + 1;
            transport.send({ type: 'patch', client: opts.client, baseRev: rev, rev: next, start: change.start, remove: change.remove, insert: change.insert, markup: ed.markup });
            journal.push({ rev: next, start: change.start, remove: change.remove, insert: change.insert, markup: ed.markup });
            rev = next;
            noteConflict('local', msg.html);
          } else {
            ed.notify(ed.t('collabSynced'), 'ok', 1400);
          }
          persistSnapshot();
        }
      }

      transport = createTransport({ room: opts.room, url: opts.url, client: opts.client, user: opts.user, token: tokenValue, tokenInQuery: opts.tokenInQuery === true }, onMessage, function (on) {
        connected = on;
        if (!on && rev > 0) ed.notify(ed.t('collabOffline'), 'error', 2600);
        if (on) {
          transport.send({ type: 'hello', room: opts.room, client: opts.client, user: opts.user, markup: ed.markup });
          transport.send(presencePayload());
          transport.send({ type: 'request', client: opts.client });
          loadSnapshot();
        }
        if (typeof opts.onStatus === 'function') opts.onStatus(on, { room: opts.room, client: opts.client });
      });

      var onChange = function () {
        if (suppress || observer) return;
        clearTimeout(timer);
        timer = setTimeout(onSubmit, opts.debounce);
      };
      var onSelection = function () {
        clearTimeout(ed._collabPresenceTimer);
        ed._collabPresenceTimer = setTimeout(function () {
          transport.send(presencePayload());
        }, 80);
      };
      var onScroll = function () { renderPresence(); };
      var onMarkup = function () {
        if (observer) return;
        // The local profile is part of the room's contract. Tell peers now; patches carry the
        // profile too, so an older peer still gets the mismatch. The blocked flags stay, so a
        // switch back to a peer's profile can report the recovery instead of staying silent.
        transport.send({ type: 'markup', client: opts.client, markup: ed.markup });
        // Ask for a fresh snapshot after a profile switch; the peer's document was held back
        // while the profiles differed, so the next patch from it would be based on other HTML.
        transport.send({ type: 'request', client: opts.client });
      };
      ed.on('change', onChange);
      ed.on('markup', onMarkup);
      ed.editable.addEventListener('keyup', onSelection);
      ed.editable.addEventListener('mouseup', onSelection);
      ed.editable.addEventListener('scroll', onScroll);
      window.addEventListener('resize', onScroll);
      transport.send({ type: 'hello', room: opts.room, client: opts.client, user: opts.user, markup: ed.markup });
      ed.on('destroy', function () {
        clearTimeout(timer);
        clearTimeout(persistTimer);
        clearTimeout(ed._collabPresenceTimer);
        transport.close();
        window.removeEventListener('resize', onScroll);
        ed.editable.removeEventListener('scroll', onScroll);
        layer.remove(); status.remove();
      });

      return {
        connected: function () { return connected; },
        observer: function () { return observer; },
        peers: function () { return Object.keys(peers).map(function (k) { return peers[k]; }); },
        snapshot: function () { return { rev: rev, html: lastHtml, markup: ed.markup }; },
        rev: function () { return rev; },
        pending: function () { return journal.length; },
        conflict: function () { return conflictOpen; },
        /** Clears the conflict flag after the merged document is written. */
        resolve: function () { conflictOpen = false; persistSnapshot(); return true; },
        /** 'connected' | 'offline' | 'conflict'. */
        status: function () { return !connected ? 'offline' : (conflictOpen ? 'conflict' : 'connected'); },
        close: function () { clearTimeout(persistTimer); transport.close(); }
      };
    }
  });
})(window.AuroraDocs);
