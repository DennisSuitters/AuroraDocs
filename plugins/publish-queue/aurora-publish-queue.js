/* Plugin: publish queue. Lists the scheduled documents a host's job acts on, shows which are due,
 * and can tell one endpoint about them. It never publishes or changes the document.
 *
 * Index: [{ id, title, publishAt, status?, url? }]. `publishAt` is an ISO date-time with a zone
 * (`Z` or `+hh:mm`); a value with no zone is read in the reader's own zone, so two operators would
 * disagree on what is due, and such a row is dropped. An entry with a bad id, title, date or URL,
 * or a duplicate id, is also dropped. Unknown statuses are treated as scheduled.
 *
 * Options (pluginOptions.publishQueue): `index`, `endpoint`, `timeZone` (an IANA name for the
 * times the dialog shows), `refreshMs` (re-read the index while the dialog is open; 0 is off),
 * `confirmMs` (how long the second click waits) and `notifyMs` (how long a notice may take).
 * Published entries are hidden until the dialog's filter asks for them.
 *
 * The notice carries no secret. A page and its script are public, so a bearer token in the
 * options is readable by anyone. A host that needs one must authenticate the browser with a
 * session cookie and add the token on its own server. Each notice adds a `noticeId` so a host can
 * spot a repeat, and the page will not send the same due list twice until it changes, also after
 * a reload in the same tab.
 *
 * API (editor.getPlugin('publish-queue')): list(), due(now?), refresh(), notify().
 * Event: publish-queue:notify ({ due, noticeId }).
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      publishQueueBtn: 'Publish queue',
      publishQueueTitle: 'Publish queue',
      publishQueueDue: '{count} due now',
      publishQueueSearch: 'Search the queue',
      publishQueueSearchPlaceholder: 'Search by title',
      publishQueueLoading: 'Loading the queue…',
      publishQueueEmpty: 'Nothing is scheduled. The host runs the publishing job; add entries to the queue index to see them here.',
      publishQueueNoResults: 'No entry matches your search.',
      publishQueueLoadError: 'Could not load the publish queue.',
      publishQueueRefresh: 'Refresh',
      publishQueueRefreshed: 'The queue is up to date.',
      publishQueueRetry: 'Retry',
      publishQueueRetryHint: 'Click the button to try again.',
      publishQueueNotify: 'Notify next step',
      publishQueueNotifyOff: 'Set pluginOptions.publishQueue.endpoint to send a notice.',
      publishQueueNotified: 'The endpoint accepted the notice.',
      publishQueueNotifyError: 'The notice failed:',
      publishQueueNotifyTimeout: 'The notice did not finish in time. Try again.',
      publishQueueConfirmText: 'Click again to send the notice.',
      publishQueueSend: 'Send notice',
      publishQueueSending: 'Sending the notice…',
      publishQueueAlreadySent: 'The endpoint already has this notice. Refresh to check for new entries.',
      publishQueueCopy: 'Copy due list',
      publishQueueCopied: 'The due list is on the clipboard.',
      publishQueueCopyError: 'Could not copy the list.',
      publishQueueOpenPage: 'Open the page',
      publishQueueDueBadge: 'Due',
      publishQueueDueGroup: 'Due now',
      publishQueueLaterGroup: 'Later',
      publishQueueFilter: 'Show entries',
      publishQueueAll: 'All',
      publishQueueDraft: 'Draft',
      publishQueueInReview: 'In review',
      publishQueueScheduled: 'Scheduled',
      publishQueuePublished: 'Published',
      publishQueueSkippedOne: '1 entry was skipped: each needs a safe id, a title, a date with a time zone and a safe URL.',
      publishQueueSkipped: '{count} entries were skipped: each needs a safe id, a title, a date with a time zone and a safe URL.',
      publishQueueHiddenOne: '1 published entry is hidden.',
      publishQueueHidden: '{count} published entries are hidden.',
      publishQueueZone: 'Times are in {zone}.',
      publishQueueNoZone: 'Times use the browser time zone.'
    },
    de: {
      publishQueueBtn: 'Veröffentlichungsliste',
      publishQueueTitle: 'Veröffentlichungsliste',
      publishQueueDue: '{count} jetzt fällig',
      publishQueueSearch: 'Liste durchsuchen',
      publishQueueSearchPlaceholder: 'Nach Titel suchen',
      publishQueueLoading: 'Liste wird geladen…',
      publishQueueEmpty: 'Nichts ist geplant. Der Host führt den Job aus; Einträge stehen in der Indexdatei.',
      publishQueueNoResults: 'Kein Eintrag passt zur Suche.',
      publishQueueLoadError: 'Die Liste konnte nicht geladen werden.',
      publishQueueRefresh: 'Aktualisieren',
      publishQueueRefreshed: 'Die Liste ist aktuell.',
      publishQueueRetry: 'Erneut versuchen',
      publishQueueRetryHint: 'Klicken Sie erneut auf die Schaltfläche.',
      publishQueueNotify: 'Nächsten Schritt melden',
      publishQueueNotifyOff: 'Setzen Sie pluginOptions.publishQueue.endpoint, um eine Meldung zu senden.',
      publishQueueNotified: 'Der Endpunkt hat die Meldung angenommen.',
      publishQueueNotifyError: 'Die Meldung ist fehlgeschlagen:',
      publishQueueNotifyTimeout: 'Die Meldung wurde nicht rechtzeitig beendet. Versuchen Sie es erneut.',
      publishQueueConfirmText: 'Noch einmal klicken, um die Meldung zu senden.',
      publishQueueSend: 'Meldung senden',
      publishQueueSending: 'Meldung wird gesendet…',
      publishQueueAlreadySent: 'Der Endpunkt hat diese Meldung bereits. Aktualisieren Sie die Liste.',
      publishQueueCopy: 'Fällige Liste kopieren',
      publishQueueCopied: 'Die fällige Liste ist in der Zwischenablage.',
      publishQueueCopyError: 'Die Liste konnte nicht kopiert werden.',
      publishQueueOpenPage: 'Seite öffnen',
      publishQueueDueBadge: 'Fällig',
      publishQueueDueGroup: 'Jetzt fällig',
      publishQueueLaterGroup: 'Später',
      publishQueueFilter: 'Einträge anzeigen',
      publishQueueAll: 'Alle',
      publishQueueDraft: 'Entwurf',
      publishQueueInReview: 'In Prüfung',
      publishQueueScheduled: 'Geplant',
      publishQueuePublished: 'Veröffentlicht',
      publishQueueSkippedOne: '1 Eintrag wurde übersprungen: nötig sind eine sichere ID, ein Titel, ein Datum mit Zeitzone und eine sichere URL.',
      publishQueueSkipped: '{count} Einträge wurden übersprungen: nötig sind eine sichere ID, ein Titel, ein Datum mit Zeitzone und eine sichere URL.',
      publishQueueHiddenOne: '1 veröffentlichter Eintrag ist ausgeblendet.',
      publishQueueHidden: '{count} veröffentlichte Einträge sind ausgeblendet.',
      publishQueueZone: 'Zeiten in {zone}.',
      publishQueueNoZone: 'Zeiten nutzen die Zeitzone des Browsers.'
    }
  };

  var DEFAULT_INDEX = 'plugins/publish-queue/content/index.json';
  var STATUSES = ['draft', 'in-review', 'scheduled', 'published'];
  var STATUS_LABEL = {
    draft: 'publishQueueDraft',
    'in-review': 'publishQueueInReview',
    scheduled: 'publishQueueScheduled',
    published: 'publishQueuePublished'
  };
  // A date-time without a zone would be read in the reader's zone, so two operators would see
  // different due sets. Such a row is dropped like any other bad row.
  var ZONE = /(?:[zZ]|[+-]\d{2}:\d{2})$/;

  function make(tag, attrs) { return AuroraContentIndex.make(tag, attrs); }
  function text(value, max) { return AuroraContentIndex.text(value, max); }

  function safeId(value) { return AuroraContentIndex.id(value); }
  function safeUrl(value) { return AuroraContentIndex.sitePath(value, true); }

  function hasZone(value) { return typeof value === 'string' && ZONE.test(value.trim()); }

  /** The rows, their sort, and how many rows the index had to drop. */
  function normalise(data) {
    var rows = AuroraContentIndex.rows(data, 'items');
    var seen = Object.create(null);
    var items = rows.filter(function (row) {
      if (!row || typeof row !== 'object') return false;
      if (!safeId(row.id) || seen[String(row.id).toLowerCase()]) return false;
      if (typeof row.title !== 'string' || !row.title.trim()) return false;
      if (!hasZone(row.publishAt) || isNaN(Date.parse(row.publishAt))) return false;
      if (!safeUrl(row.url)) return false;
      seen[String(row.id).toLowerCase()] = true;
      return true;
    }).map(function (row) {
      var entry = {
        id: String(row.id),
        title: text(row.title, 120),
        publishAt: new Date(Date.parse(row.publishAt)).toISOString(),
        status: STATUSES.indexOf(row.status) >= 0 ? row.status : 'scheduled'
      };
      if (row.url) entry.url = String(row.url).trim();
      return entry;
    }).sort(function (a, b) { return Date.parse(a.publishAt) - Date.parse(b.publishAt); });
    return { items: items, dropped: rows.length - items.length };
  }

  function itemsOf(queue) { return queue && queue.items ? queue.items : []; }

  function dueFrom(items, now) {
    var at = now === undefined ? Date.now() : Number(now);
    return items.filter(function (item) {
      return item.status === 'scheduled' && Date.parse(item.publishAt) <= at;
    });
  }

  /** Which due entries a notice carries, so the same list is not sent twice. */
  function signature(items) {
    return items.map(function (item) { return item.id + '@' + item.publishAt; }).join('|');
  }

  // The sent list is remembered per endpoint in this tab, so a reload does not send it again.
  function storedSent(endpoint) {
    try { return window.sessionStorage.getItem('aurora-pq-sent:' + endpoint) || ''; } catch (e) { return ''; }
  }
  function rememberSent(endpoint, sig) {
    try { window.sessionStorage.setItem('aurora-pq-sent:' + endpoint, sig); } catch (e) { /* private mode or full */ }
  }

  AuroraDocs.registerPlugin({
    name: 'publish-queue',
    displayName: 'Publish queue',
    strings: strings,
    init: function (ed, opts) {
      var configured = (ed.options.pluginOptions && ed.options.pluginOptions.publishQueue) || {};
      var cfg = Object.assign({
        index: DEFAULT_INDEX, endpoint: '', timeZone: '', refreshMs: 0
      }, configured, opts || {});
      var t = function (key, vars) { return ed.t(key, vars); };
      var queue = null;
      var lastSent = cfg.endpoint ? storedSent(cfg.endpoint) : '';
      var lastNotifyError = '';
      var notifyMs = Math.max(250, Number(cfg.notifyMs) || 10000);
      var noticeSeq = 0;
      var index = AuroraContentIndex.source(function () { return AuroraContentIndex.load(cfg.index); }, function (data) {
        queue = normalise(data);
        paintBadge();
        return queue;
      });

      function label(status) { return t(STATUS_LABEL[status] || 'publishQueueScheduled'); }

      function refresh() {
        return index.refresh().then(function (value) { return itemsOf(value).slice(); });
      }

      function due(now) {
        return index.load().then(function (value) { return dueFrom(itemsOf(value), now); });
      }

      function notify() {
        if (!cfg.endpoint) return Promise.resolve(false);
        return index.load().then(function (value) {
          var dueItems = dueFrom(itemsOf(value));
          if (!dueItems.length) return false;
          var sig = signature(dueItems);
          if (sig === lastSent) return false;
          var noticeId = 'pq-' + Date.now().toString(36) + '-' + (++noticeSeq);
          lastNotifyError = '';
          // An endpoint that never answers must not leave the button sending for ever.
          var ctl = typeof AbortController === 'function' ? new AbortController() : null;
          var limit = setTimeout(function () { if (ctl) ctl.abort(); }, notifyMs);
          return fetch(cfg.endpoint, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ due: dueItems, noticeId: noticeId }),
            signal: ctl ? ctl.signal : undefined
          }).then(function (response) {
            clearTimeout(limit);
            if (!response.ok) throw new Error('HTTP ' + response.status);
            lastSent = sig;
            rememberSent(cfg.endpoint, sig);
            ed.emit('publish-queue:notify', { due: dueItems, noticeId: noticeId });
            return true;
          }).catch(function (error) {
            clearTimeout(limit);
            lastNotifyError = error && error.name === 'AbortError'
              ? t('publishQueueNotifyTimeout')
              : (error && error.message ? error.message : '');
            ed.notify(t('publishQueueNotifyError') + ' ' + lastNotifyError, 'error');
            return false;
          });
        });
      }

      var badgeTimer = null;
      var badgeGone = false;
      var badge = make('span', {
        class: 'aurora-pq-badge', 'aria-live': 'polite', hidden: true,
        style: { fontSize: '12px', padding: '0 .35rem', borderRadius: '999px', border: '1px solid currentColor' }
      });
      if (ed.statusExtra) ed.statusExtra.appendChild(badge);

      function paintBadge() {
        if (badgeGone) return;
        var count = dueFrom(itemsOf(queue)).length;
        badge.textContent = String(count);
        badge.hidden = count === 0;
        badge.title = t('publishQueueDue', { count: count });
        badge.setAttribute('aria-label', t('publishQueueDue', { count: count }));
        scheduleBadge();
      }

      /** Paints the badge again when the next scheduled entry falls due, with no dialog open. */
      function scheduleBadge() {
        if (badgeTimer) { clearTimeout(badgeTimer); badgeTimer = null; }
        var now = Date.now(), next = 0;
        itemsOf(queue).forEach(function (item) {
          if (item.status !== 'scheduled') return;
          var at = Date.parse(item.publishAt);
          if (at > now && (!next || at < next)) next = at;
        });
        // A browser timer stops after about 24.8 days, so a distant entry waits in steps.
        if (next) badgeTimer = setTimeout(paintBadge, Math.min(next - now + 1000, 2147483647));
      }

      // The badge is the only due count when no dialog is open, so read the index at once.
      index.load();
      // A destroyed editor must not keep a timer, and a late read must not start one.
      ed.on('destroy', function () {
        badgeGone = true;
        if (badgeTimer) { clearTimeout(badgeTimer); badgeTimer = null; }
      });

      ed.addCommand({
        name: 'publishQueue',
        group: 'plugin',
        type: 'button',
        label: 'publishQueueBtn',
        icon: 'revisions',
        run: function (editor) { editor.openModal('publish-queue', { title: 'publishQueueTitle' }); }
      });

      /** The configured zone when it is a valid IANA name, otherwise ''. */
      var zone = '';
      if (cfg.timeZone) {
        try {
          zone = new Intl.DateTimeFormat(undefined, { timeZone: cfg.timeZone }).resolvedOptions().timeZone;
        } catch (e) { zone = ''; }
      }
      function zoneName() {
        if (zone) return zone;
        try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; }
      }

      /** A local date and time without seconds: '1 Dec 2026, 09:00'. */
      function when(value) {
        var date = new Date(value);
        var options = { dateStyle: 'medium', timeStyle: 'short' };
        if (zone) options.timeZone = zone;
        try {
          return date.toLocaleString(undefined, options);
        } catch (e) {
          return date.toLocaleString();
        }
      }

      /** How far the time is from now, in words: 'in 4 hours', '3 weeks ago', 'now'. */
      function relative(value) {
        var diff = Date.parse(value) - Date.now();
        var abs = Math.abs(diff);
        var units = [
          ['year', 31536e6], ['month', 2592000000], ['week', 604800000],
          ['day', 86400000], ['hour', 3600000], ['minute', 60000], ['second', 1000]
        ];
        var name = 'second', size = 1000;
        for (var i = 0; i < units.length; i++) {
          if (abs >= units[i][1]) { name = units[i][0]; size = units[i][1]; break; }
        }
        try {
          return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(Math.round(diff / size), name);
        } catch (e) { return ''; }
      }

      function isDue(item, dueAt) {
        return item.status === 'scheduled' && Date.parse(item.publishAt) <= dueAt;
      }

      ed.registerModal('publish-queue', function (api) {
        var confirmSend = false;
        var confirmTimer = null;
        var confirmMs = Math.max(1000, Number(cfg.confirmMs) || 10000);
        var timer = null;
        var ticket = 0;

        var toolbar = make('div', {
          class: 'aurora-pq-toolbar',
          style: { display: 'flex', flexWrap: 'wrap', gap: '.5rem', alignItems: 'center', margin: '0 0 .5rem' }
        });
        var filter = make('select', {
          class: 'aurora-pq-filter', 'aria-label': t('publishQueueFilter'),
          style: { font: 'inherit', padding: '.25rem .4rem', minWidth: '0' }
        });
        [['all', 'publishQueueAll'], ['due', 'publishQueueDueGroup'], ['scheduled', 'publishQueueScheduled'],
          ['published', 'publishQueuePublished']].forEach(function (option) {
          filter.appendChild(make('option', { value: option[0], text: t(option[1]) }));
        });
        var refreshBtn = make('button', {
          type: 'button', class: 'aurora-secondary aurora-pq-refresh', text: t('publishQueueRefresh'),
          style: { whiteSpace: 'nowrap' }
        });
        toolbar.appendChild(filter);
        toolbar.appendChild(refreshBtn);

        var dueLine = make('p', {
          class: 'aurora-pq-due', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true',
          text: t('publishQueueDue', { count: 0 }), style: { margin: '0' }
        });
        // Copy belongs beside the due count it copies, so the footer keeps two buttons that fit
        // one line at phone width instead of three that break their labels in half.
        var copyBtn = make('button', {
          type: 'button', class: 'aurora-secondary aurora-pq-copy', text: t('publishQueueCopy'),
          style: { whiteSpace: 'nowrap' }
        });
        var countRow = make('div', {
          class: 'aurora-pq-count',
          style: { display: 'flex', flexWrap: 'wrap', gap: '.5rem', alignItems: 'center',
            justifyContent: 'space-between', margin: '0 0 .5rem' }
        });
        countRow.appendChild(dueLine);
        countRow.appendChild(copyBtn);
        var search = make('input', {
          type: 'search', class: 'aurora-pq-search',
          'aria-label': t('publishQueueSearch'),
          placeholder: t('publishQueueSearchPlaceholder'),
          style: { boxSizing: 'border-box', width: '100%', margin: '0 0 .5rem' }
        });
        var groupStyle = {
          fontSize: '12px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '.04em',
          color: 'var(--aurora-muted)', margin: '.5rem 0 .25rem'
        };
        // fitLists() sets the height of the two lists; each one scrolls and the body must not.
        var listStyle = { listStyle: 'none', margin: '0', padding: '0', overflow: 'auto' };
        var dueHead = make('h3', { class: 'aurora-pq-group', text: t('publishQueueDueGroup'), hidden: true, style: groupStyle });
        var dueList = make('ul', { class: 'aurora-pq-list', 'aria-label': t('publishQueueDueGroup'), tabindex: '0', hidden: true, style: listStyle });
        var laterHead = make('h3', { class: 'aurora-pq-group', text: t('publishQueueLaterGroup'), hidden: true, style: groupStyle });
        var laterList = make('ul', { class: 'aurora-pq-list', 'aria-label': t('publishQueueLaterGroup'), tabindex: '0', hidden: true, style: listStyle });
        var note = make('p', {
          class: 'aurora-pq-note',
          style: { margin: '.5rem 0 0', fontSize: '12px', color: 'var(--aurora-muted)' }
        });
        var zoneLine = make('p', {
          class: 'aurora-pq-zone',
          text: zoneName() ? t('publishQueueZone', { zone: zoneName() }) : t('publishQueueNoZone'),
          style: { margin: '.25rem 0 0', fontSize: '12px', color: 'var(--aurora-muted)' }
        });
        var msg = make('p', { class: 'aurora-pq-msg', role: 'status', 'aria-live': 'polite' });
        var retryBtn = make('button', {
          type: 'button', class: 'aurora-secondary aurora-pq-retry', text: t('publishQueueRetry'), hidden: true
        });
        var close = make('button', { type: 'button', class: 'aurora-secondary', text: t('cancel'), style: { whiteSpace: 'nowrap' } });
        var notifyBtn = make('button', { type: 'button', class: 'aurora-primary', text: t('publishQueueNotify'),
          style: { whiteSpace: 'nowrap' } });
        notifyBtn.disabled = true;

        api.body.appendChild(toolbar);
        api.body.appendChild(countRow);
        api.body.appendChild(search);
        api.body.appendChild(dueHead);
        api.body.appendChild(dueList);
        api.body.appendChild(laterHead);
        api.body.appendChild(laterList);
        api.body.appendChild(note);
        api.body.appendChild(zoneLine);
        api.body.appendChild(msg);
        api.body.appendChild(retryBtn);
        api.foot.appendChild(close);
        api.foot.appendChild(notifyBtn);
        close.addEventListener('click', api.close);

        function rowFor(item, dueAt) {
          var row = make('li', { class: 'aurora-pq-row', 'data-id': item.id,
            style: { padding: '.4rem 0', borderBottom: '1px solid var(--aurora-border)' } });
          // The title and the Due badge share one line. At phone width a long title wraps under
          // itself and the badge stays at the right edge, on the first line or on its own.
          var head = make('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline',
            columnGap: '.5rem', rowGap: '.15rem' } });
          var titleStyle = { flex: '1 1 8rem', minWidth: '0', overflowWrap: 'anywhere' };
          // The operator has to open the page to act on it, so the title is the way there.
          if (item.url) head.appendChild(make('a', { href: item.url, text: item.title, title: t('publishQueueOpenPage'), style: titleStyle }));
          else head.appendChild(make('strong', { text: item.title, style: titleStyle }));
          if (isDue(item, dueAt)) head.appendChild(make('span', { class: 'aurora-pq-flag', text: t('publishQueueDueBadge'),
            style: { flex: '0 0 auto', marginLeft: 'auto', whiteSpace: 'nowrap', fontSize: '11px', fontWeight: '600',
              color: 'var(--aurora-dirty, #9a5200)', border: '1px solid currentColor', borderRadius: '999px',
              padding: '0 .4rem', lineHeight: '1.6' } }));
          row.appendChild(head);
          var meta = label(item.status) + ' · ' + when(item.publishAt);
          var distance = relative(item.publishAt);
          if (distance) meta += ' · ' + distance;
          row.appendChild(make('span', {
            text: meta,
            style: { display: 'block', fontSize: '12px', color: 'var(--aurora-muted)' }
          }));
          return row;
        }

        function evaluate() {
          var dueItems = dueFrom(itemsOf(queue));
          var count = dueItems.length;
          dueLine.textContent = t('publishQueueDue', { count: count });
          var sent = count > 0 && signature(dueItems) === lastSent;
          notifyBtn.disabled = !cfg.endpoint || count === 0 || sent;
          notifyBtn.title = !cfg.endpoint ? t('publishQueueNotifyOff') : (sent ? t('publishQueueAlreadySent') : '');
          copyBtn.disabled = count === 0;
          if (!confirmSend) notifyBtn.textContent = t('publishQueueNotify');
        }

        /**
         * Keeps the scrolling inside the two lists. A large index makes the body scroll as well, so
         * the later list ends up half below the fold; the lists give up height until the body fits.
         * A short list cannot give height back, so the room is measured again after each step.
         */
        function fitLists() {
          var lists = [dueList, laterList];
          var limit = Math.round(window.innerHeight * 0.3);
          lists.forEach(function (list) { list.style.maxHeight = limit + 'px'; });
          for (var pass = 0; pass < 4; pass++) {
            var over = api.body.scrollHeight - api.body.clientHeight;
            if (over <= 0) break;
            limit = Math.max(72, limit - Math.ceil(over / 2) - 2);
            lists.forEach(function (list) { list.style.maxHeight = limit + 'px'; });
          }
        }

        /** Fills one group; returns how many rows the search left visible. */
        function fill(head, list, items, dueAt, query) {
          list.textContent = '';
          var shown = 0;
          items.forEach(function (item) {
            var row = rowFor(item, dueAt);
            if (query && item.title.toLowerCase().indexOf(query) < 0) row.hidden = true;
            else shown++;
            list.appendChild(row);
          });
          head.hidden = shown === 0;
          list.hidden = shown === 0;
          return shown;
        }

        function notes(hidden) {
          var parts = [];
          if (queue && queue.dropped) {
            parts.push(queue.dropped === 1 ? t('publishQueueSkippedOne') : t('publishQueueSkipped', { count: queue.dropped }));
          }
          if (hidden) parts.push(hidden === 1 ? t('publishQueueHiddenOne') : t('publishQueueHidden', { count: hidden }));
          return parts.join(' ');
        }

        function render() {
          // A redraw follows new data or a new view, so a half-finished notice starts again.
          confirmSend = false;
          if (confirmTimer) { clearTimeout(confirmTimer); confirmTimer = null; }
          // The rows are rebuilt, so keep each list where the operator left it.
          var scroll = [dueList.scrollTop, laterList.scrollTop];
          var query = search.value.trim().toLowerCase();
          var dueAt = Date.now();
          var all = itemsOf(queue);
          var wanted = filter.value;
          var keepPublished = wanted === 'published';
          // Due entries come first, so the operator sees the work that needs attention. Each group
          // keeps the plugin's earliest-first order.
          var dueItems = [], later = [], hidden = 0;
          all.forEach(function (item) {
            var isDueNow = isDue(item, dueAt);
            if (item.status === 'published' && !keepPublished) { hidden++; return; }
            if (wanted === 'due' && !isDueNow) return;
            if (wanted === 'scheduled' && item.status !== 'scheduled') return;
            if (wanted === 'published' && item.status !== 'published') return;
            (isDueNow ? dueItems : later).push(item);
          });
          var shown = fill(dueHead, dueList, dueItems, dueAt, query);
          shown += fill(laterHead, laterList, later, dueAt, query);
          note.textContent = notes(hidden);
          retryBtn.hidden = true;
          if (!all.length) msg.textContent = t('publishQueueEmpty');
          else if (!shown) msg.textContent = t('publishQueueNoResults');
          else msg.textContent = '';
          evaluate();
          fitLists();
          dueList.scrollTop = scroll[0];
          laterList.scrollTop = scroll[1];
        }

        function stopTimer() {
          if (timer) { clearInterval(timer); timer = null; }
        }

        /** Reads the index again; `manual` keeps the rows on screen and says the list is fresh. */
        function load(manual) {
          var mine = ++ticket;
          refreshBtn.disabled = true;
          filter.disabled = true;
          if (!manual) {
            search.disabled = true;
            msg.textContent = t('publishQueueLoading');
          }
          return index.refresh().then(function (value) {
            refreshBtn.disabled = false;
            filter.disabled = false;
            search.disabled = false;
            // A newer read already owns the dialog, so its rows and message stay.
            if (mine !== ticket) return;
            retryBtn.hidden = true;
            if (!value) {
              msg.textContent = t('publishQueueLoadError');
              retryBtn.hidden = false;
              return;
            }
            render();
            if (manual) msg.textContent = t('publishQueueRefreshed');
          });
        }

        /** The lists follow the window height, so a resize measures them again while open. */
        function onResize() {
          if (!document.body.contains(api.body)) { window.removeEventListener('resize', onResize); return; }
          fitLists();
        }

        function startTimer() {
          stopTimer();
          var ms = Number(cfg.refreshMs);
          if (!isFinite(ms) || ms < 1000) return;
          // The dialog can be closed by Esc or a backdrop click, so each tick checks that its
          // body is still on the page and stops when it is not.
          timer = setInterval(function () {
            if (!document.body.contains(api.body)) { stopTimer(); return; }
            // A hidden tab does not need the index; a visible one catches up on its next tick.
            if (document.hidden) return;
            // A half-sent notice is a decision in progress: leave its prompt alone.
            if (confirmSend) return;
            var mine = ++ticket;
            index.refresh().then(function (value) {
              if (mine !== ticket) return;
              if (value && document.body.contains(api.body)) render();
            });
          }, ms);
        }

        search.addEventListener('input', render);
        filter.addEventListener('change', render);
        refreshBtn.addEventListener('click', function () { load(true); });
        retryBtn.addEventListener('click', function () { load(false); });

        /** The page as a full address, so pasting the list into a ticket gives a link. */
        function pageAddress(url) {
          if (!url) return '';
          try { return new URL(url, window.location.href).href; } catch (e) { return url; }
        }

        copyBtn.addEventListener('click', function () {
          var body = dueFrom(itemsOf(queue)).map(function (item) {
            return item.title + ' — ' + item.publishAt + (item.url ? ' — ' + pageAddress(item.url) : '');
          }).join('\n');
          // The Clipboard API needs a secure page; a plain http host gets the message instead.
          if (!navigator.clipboard) {
            msg.textContent = t('publishQueueCopyError');
            return;
          }
          navigator.clipboard.writeText(body).then(function () {
            msg.textContent = t('publishQueueCopied');
          }, function () {
            msg.textContent = t('publishQueueCopyError');
          });
        });

        notifyBtn.addEventListener('click', function () {
          if (!cfg.endpoint) { msg.textContent = t('publishQueueNotifyOff'); return; }
          // The notice changes a server, so one click asks and the second sends it.
          if (!confirmSend) {
            confirmSend = true;
            notifyBtn.textContent = t('publishQueueSend');
            msg.textContent = t('publishQueueConfirmText');
            // A prompt nobody answers must not stay armed for ever.
            if (confirmTimer) clearTimeout(confirmTimer);
            confirmTimer = setTimeout(function () {
              confirmTimer = null;
              if (!confirmSend) return;
              confirmSend = false;
              notifyBtn.textContent = t('publishQueueNotify');
              if (msg.textContent === t('publishQueueConfirmText')) msg.textContent = '';
            }, confirmMs);
            return;
          }
          if (confirmTimer) { clearTimeout(confirmTimer); confirmTimer = null; }
          confirmSend = false;
          notifyBtn.disabled = true;
          msg.textContent = t('publishQueueSending');
          notify().then(function (sent) {
            if (sent) {
              msg.textContent = t('publishQueueNotified');
              ed.notify(t('publishQueueNotified'), 'ok');
            } else if (dueFrom(itemsOf(queue)).length) {
              msg.textContent = t('publishQueueNotifyError') + ' ' + (lastNotifyError || t('publishQueueRetryHint'));
            }
            evaluate();
          });
        });

        window.addEventListener('resize', onResize);
        load(false);
        startTimer();
      });

      return {
        list: function () { return index.load().then(function (value) { return itemsOf(value).slice(); }); },
        due: due,
        refresh: refresh,
        notify: notify
      };
    }
  });
})(window.AuroraDocs);
