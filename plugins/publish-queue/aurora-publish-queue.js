/* Plugin: publish queue. Lists the scheduled documents a host's job acts on, shows which are due,
 * and can tell one endpoint about them. It never publishes or changes the document.
 *
 * Index: [{ id, title, publishAt, status?, url?, publishedAt? }]. `publishAt` is an ISO date-time with a zone
 * (`Z` or `+hh:mm`); a value with no zone is read in the reader's own zone, so two operators would
 * disagree on what is due, and such a row is dropped. A day that does not exist, such as
 * 2026-02-30, is dropped too: the browser would quietly move it to March. An entry with a bad id,
 * title, date or URL, or a duplicate id, is also dropped. Unknown statuses are treated as scheduled.
 *
 * Options (pluginOptions.publishQueue): `index`, `endpoint`, `timeZone` (an IANA name for the
 * times the dialog shows), `refreshMs` (re-read the index while the dialog is open; 0 is off),
 * `confirmMs` (how long the second click waits), `notifyMs` (how long a notice may take),
 * `staleMs` (when the dialog calls its read old) and `maxRows` (rows per group; 1000 by
 * default). A due entry more than a day past its time is marked overdue.
 * Published entries are hidden until the dialog's filter asks for them.
 *
 * The notice carries no secret. A page and its script are public, so a bearer token in the
 * options is readable by anyone. A host that needs one must authenticate the browser with a
 * session cookie and add the token on its own server. A cross-origin endpoint receives no cookie;
 * the dialog says so. Each notice adds a `noticeId` built from the endpoint and the due list, so a
 * retry after a timeout carries the same id and the host can ignore it. Above 200 due entries the
 * POST carries `{ ids, total, compact: true }` instead of the full rows. The page will not send
 * the same due list twice until it changes, also after a reload in the same tab.
 *
 * The dialog shows the index it read and when, warns when the browser clock differs from the
 * server's `Date` header, names an invalid time zone, names the rows the index dropped, and keeps
 * its due count current while it stays open. The badge warns when the index cannot be read and
 * names the next due time as a fixed local time, so the text does not age. A failed later read
 * keeps the count but marks it old, so a stale number is not mistaken for a fresh one. The filter
 * can show the overdue rows on their own.
 *
 * API (editor.getPlugin('publish-queue')): list(), due(now?), refresh(), notify(). A failed read
 * resolves `null`, not an empty list, so a host can tell it apart from "nothing is due".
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
      publishQueueSearchPlaceholder: 'Search by title, id or address',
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
      publishQueueSkippedTitle: 'Skipped rows',
      publishQueueReasonId: 'unsafe or missing id',
      publishQueueReasonDuplicate: 'duplicate id',
      publishQueueReasonTitle: 'missing title',
      publishQueueReasonDate: 'missing date or time zone',
      publishQueueReasonUrl: 'unsafe address',
      publishQueueHiddenOne: '1 published entry is hidden.',
      publishQueueHidden: '{count} published entries are hidden.',
      publishQueueCapped: 'Showing the first {shown} of {total} entries. Use search to narrow the list.',
      publishQueueZone: 'Times are in {zone}.',
      publishQueueNoZone: 'Times use the browser time zone.',
      publishQueueSource: 'Read from {index} at {time}.',
      publishQueueSourceOld: 'The list may be out of date.',
      publishQueueClockBehind: 'The browser clock is {minutes} minutes behind the server. Times may be wrong.',
      publishQueueClockAhead: 'The browser clock is {minutes} minutes ahead of the server. Times may be wrong.',
      publishQueueCrossOrigin: 'The endpoint is on another site, so the notice carries no session cookie.',
      publishQueueOverdueBadge: 'Overdue',
      publishQueueOverdueCount: '{count} overdue',
      publishQueueNextDue: 'Next: {time}',
      publishQueueWentOut: 'went out {time}',
      publishQueueZoneBad: 'The time zone "{zone}" is not valid, so times use the browser time zone.'
    },
    de: {
      publishQueueBtn: 'Veröffentlichungsliste',
      publishQueueTitle: 'Veröffentlichungsliste',
      publishQueueDue: '{count} jetzt fällig',
      publishQueueSearch: 'Liste durchsuchen',
      publishQueueSearchPlaceholder: 'Nach Titel, ID oder Adresse suchen',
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
      publishQueueSkippedTitle: 'Übersprungene Zeilen',
      publishQueueReasonId: 'ungültige oder fehlende ID',
      publishQueueReasonDuplicate: 'doppelte ID',
      publishQueueReasonTitle: 'fehlender Titel',
      publishQueueReasonDate: 'fehlendes Datum oder fehlende Zeitzone',
      publishQueueReasonUrl: 'unsichere Adresse',
      publishQueueHiddenOne: '1 veröffentlichter Eintrag ist ausgeblendet.',
      publishQueueHidden: '{count} veröffentlichte Einträge sind ausgeblendet.',
      publishQueueCapped: 'Die ersten {shown} von {total} Einträgen werden angezeigt. Nutzen Sie die Suche.',
      publishQueueZone: 'Zeiten in {zone}.',
      publishQueueNoZone: 'Zeiten nutzen die Zeitzone des Browsers.',
      publishQueueSource: 'Gelesen aus {index} um {time}.',
      publishQueueSourceOld: 'Die Liste ist möglicherweise veraltet.',
      publishQueueClockBehind: 'Die Uhr des Browsers ist {minutes} Minuten hinter dem Server. Zeiten können falsch sein.',
      publishQueueClockAhead: 'Die Uhr des Browsers ist {minutes} Minuten vor dem Server. Zeiten können falsch sein.',
      publishQueueCrossOrigin: 'Der Endpunkt liegt auf einer anderen Website. Die Meldung enthält kein Sitzungs-Cookie.',
      publishQueueOverdueBadge: 'Überfällig',
      publishQueueOverdueCount: '{count} überfällig',
      publishQueueNextDue: 'Nächste: {time}',
      publishQueueWentOut: 'veröffentlicht {time}',
      publishQueueZoneBad: 'Die Zeitzone "{zone}" ist ungültig, daher gelten die Zeiten des Browsers.'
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
  var REASON_LABEL = {
    id: 'publishQueueReasonId',
    duplicate: 'publishQueueReasonDuplicate',
    title: 'publishQueueReasonTitle',
    date: 'publishQueueReasonDate',
    url: 'publishQueueReasonUrl'
  };
  // A date-time without a zone would be read in the reader's zone, so two operators would see
  // different due sets. Such a row is dropped like any other bad row.
  var ZONE = /(?:[zZ]|[+-]\d{2}:\d{2})$/;
  var MAX_ROWS = 1000;
  var STALE_MS = 15 * 60 * 1000;
  var OVERDUE_MS = 24 * 60 * 60 * 1000;
  var CLOCK_MS = 60 * 1000;
  // Above this many due entries, a notice sends their ids instead of every field.
  var NOTICE_IDS_AT = 200;

  function make(tag, attrs) { return AuroraContentIndex.make(tag, attrs); }
  function text(value, max) { return AuroraContentIndex.text(value, max); }

  function safeId(value) { return AuroraContentIndex.id(value); }
  function safeUrl(value) { return AuroraContentIndex.sitePath(value, true); }

  function hasZone(value) { return typeof value === 'string' && ZONE.test(value.trim()); }

  /**
   * The ms of a date-time, or NaN when its calendar day does not exist. Date.parse moves
   * 2026-02-30 to March, so the day is checked against the month before the value is trusted.
   */
  function realTime(value) {
    if (typeof value !== 'string') return NaN;
    var at = Date.parse(value.trim());
    if (isNaN(at)) return NaN;
    var match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
    if (match) {
      var year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
      var leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
      var days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
      if (!days || day < 1 || day > days) return NaN;
    }
    return at;
  }

  /** The rows, their sort, and the rows the index had to drop with the reason. */
  function normalise(data) {
    var rows = AuroraContentIndex.rows(data, 'items');
    var seen = Object.create(null);
    var drops = [];
    var items = [];
    function drop(row, reason) {
      var id = row && typeof row === 'object' && row.id !== undefined && row.id !== null
        ? text(row.id, 64) : '';
      drops.push({ id: id, reason: reason });
    }
    rows.forEach(function (row) {
      if (!row || typeof row !== 'object') { drop(row, 'id'); return; }
      if (!safeId(row.id)) { drop(row, 'id'); return; }
      if (seen[String(row.id).toLowerCase()]) { drop(row, 'duplicate'); return; }
      if (typeof row.title !== 'string' || !row.title.trim()) { drop(row, 'title'); return; }
      var when = realTime(row.publishAt);
      if (!hasZone(row.publishAt) || isNaN(when)) { drop(row, 'date'); return; }
      if (!safeUrl(row.url)) { drop(row, 'url'); return; }
      seen[String(row.id).toLowerCase()] = true;
      var entry = {
        id: String(row.id),
        title: text(row.title, 120),
        publishAt: new Date(when).toISOString(),
        status: STATUSES.indexOf(row.status) >= 0 ? row.status : 'scheduled'
      };
      if (row.url) entry.url = String(row.url).trim();
      var wentOut = realTime(row.publishedAt);
      if (hasZone(row.publishedAt) && !isNaN(wentOut)) {
        entry.publishedAt = new Date(wentOut).toISOString();
      }
      items.push(entry);
    });
    items.sort(function (a, b) { return Date.parse(a.publishAt) - Date.parse(b.publishAt); });
    return { items: items, droppedRows: drops };
  }

  function itemsOf(queue) { return queue && queue.items ? queue.items : []; }

  function isDue(item, at) {
    return item.status === 'scheduled' && Date.parse(item.publishAt) <= at;
  }

  function isOverdue(item, at) {
    return isDue(item, at) && at - Date.parse(item.publishAt) >= OVERDUE_MS;
  }

  function dueFrom(items, at) {
    return items.filter(function (item) { return isDue(item, at); });
  }

  /** The earliest scheduled time after `at`, or 0 when there is none. */
  function nextDue(items, at) {
    var next = 0;
    items.forEach(function (item) {
      if (item.status !== 'scheduled') return;
      var when = Date.parse(item.publishAt);
      if (when > at && (!next || when < next)) next = when;
    });
    return next;
  }

  /** Which due entries a notice carries, so the same list is not sent twice. */
  function signature(items) {
    return items.map(function (item) { return item.id + '@' + item.publishAt; }).join('|');
  }

  /**
   * A notice id that depends on the endpoint and the due list, not on the clock. A retry after a
   * timeout therefore carries the same id, and the host can ignore a repeat. Two 32-bit hashes
   * make an accidental match between two different lists very unlikely.
   */
  function noticeIdFor(endpoint, sig) {
    var value = endpoint + '\n' + sig;
    var a = 2166136261, b = 5381;
    for (var i = 0; i < value.length; i++) {
      var code = value.charCodeAt(i);
      a = Math.imul(a ^ code, 16777619);
      b = ((b << 5) + b + code) | 0;
    }
    return 'pq-' + (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36);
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
        index: DEFAULT_INDEX, endpoint: '', timeZone: '', refreshMs: 0,
        staleMs: STALE_MS, maxRows: MAX_ROWS
      }, configured, opts || {});
      var t = function (key, vars) { return ed.t(key, vars); };
      var queue = null;
      // A failed read after a good one leaves the old count in place, but it must not look current.
      var stale = false;
      var lastSent = cfg.endpoint ? storedSent(cfg.endpoint) : '';
      var lastNotifyError = '';
      var notifyMs = Math.max(250, Number(cfg.notifyMs) || 10000);
      var staleMs = Math.max(60000, Number(cfg.staleMs) || STALE_MS);
      var maxRows = Math.max(50, Number(cfg.maxRows) || MAX_ROWS);
      // The server's Date header moves "due" away from a wrong browser clock.
      var clockOffset = 0;
      function now() { return Date.now() + clockOffset; }

      function endpointOrigin() {
        if (!cfg.endpoint) return '';
        try { return new URL(cfg.endpoint, window.location.href).origin; } catch (e) { return ''; }
      }
      var origin = endpointOrigin();
      var crossOrigin = !!cfg.endpoint && !!origin && origin !== window.location.origin;

      var index = AuroraContentIndex.source(function () { return AuroraContentIndex.read(cfg.index); }, function (data) {
        queue = normalise(data);
        stale = false;
        var at = index.at(), serverAt = index.serverAt();
        clockOffset = at && serverAt ? serverAt - at : 0;
        paintBadge();
        return queue;
      }, true);

      function label(status) { return t(STATUS_LABEL[status] || 'publishQueueScheduled'); }
      function reasonLabel(reason) { return t(REASON_LABEL[reason] || 'publishQueueReasonId'); }

      function refresh() {
        return index.refresh().then(function (value) { return value ? itemsOf(value).slice() : null; });
      }

      function due(nowAt) {
        return index.load().then(function (value) {
          if (!value) return null;
          return dueFrom(itemsOf(value), nowAt === undefined ? now() : nowAt);
        });
      }

      function notify() {
        if (!cfg.endpoint) return Promise.resolve(false);
        // Read again before a notice: a cache left open for hours may list a cancelled entry.
        return index.refresh().then(function (value) {
          if (!value) {
            lastNotifyError = t('publishQueueLoadError');
            return false;
          }
          var dueItems = dueFrom(itemsOf(value), now());
          if (!dueItems.length) return false;
          var sig = signature(dueItems);
          if (sig === lastSent) return false;
          var noticeId = noticeIdFor(cfg.endpoint, sig);
          lastNotifyError = '';
          // An endpoint that never answers must not leave the button sending for ever.
          var ctl = typeof AbortController === 'function' ? new AbortController() : null;
          var limit = setTimeout(function () { if (ctl) ctl.abort(); }, notifyMs);
          var body = dueItems.length > NOTICE_IDS_AT
            ? { noticeId: noticeId, ids: dueItems.map(function (item) { return item.id; }),
              total: dueItems.length, compact: true }
            : { due: dueItems, noticeId: noticeId };
          return AuroraDocs.request(cfg.endpoint, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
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
      var lastFocusRead = 0;
      var badge = make('span', {
        class: 'aurora-pq-badge', 'aria-live': 'polite', hidden: true,
        style: { fontSize: '12px', padding: '0 .35rem', borderRadius: '999px', border: '1px solid currentColor' }
      });
      if (ed.statusExtra) ed.statusExtra.appendChild(badge);

      /** The due count, or a warning when there is no list at all. */
      function paintBadge() {
        if (badgeGone) return;
        if (!queue) {
          badge.textContent = '!';
          badge.hidden = false;
          badge.title = t('publishQueueLoadError');
          badge.setAttribute('aria-label', t('publishQueueLoadError'));
          badge.style.color = 'var(--aurora-dirty, #9a5200)';
          return;
        }
        var at = now(), items = itemsOf(queue);
        var count = dueFrom(items, at).length;
        var overdue = items.filter(function (item) { return isOverdue(item, at); }).length;
        var next = nextDue(items, at);
        var title = t('publishQueueDue', { count: count });
        if (overdue) title += ' · ' + t('publishQueueOverdueCount', { count: overdue });
        // A fixed time does not go stale while the badge waits for the entry, unlike 'in 2 hours'.
        if (next) title += ' · ' + t('publishQueueNextDue', { time: when(next) });
        if (stale) title = t('publishQueueSourceOld') + ' ' + title;
        badge.textContent = String(count);
        badge.hidden = count === 0;
        badge.title = title;
        badge.setAttribute('aria-label', title);
        badge.style.color = stale ? 'var(--aurora-dirty, #9a5200)' : '';
        scheduleBadge(next);
      }

      /** Paints the badge again when the next scheduled entry falls due, with no dialog open. */
      function scheduleBadge(next) {
        if (badgeTimer) { clearTimeout(badgeTimer); badgeTimer = null; }
        var at = now();
        // A browser timer stops after about 24.8 days, so a distant entry waits in steps.
        if (next) badgeTimer = setTimeout(paintBadge, Math.min(next - at + 1000, 2147483647));
      }

      /**
       * A tab that comes back may be behind: the host can publish or cancel while it is hidden.
       * Read again, unless a dialog is open (its own read owns the rows) or the last check was
       * less than a second ago (focus and visibilitychange fire together).
       */
      function checkForChanges() {
        if (badgeGone) return;
        if (document.querySelector('.aurora-pq-due')) return;
        var at = Date.now();
        if (at - lastFocusRead < 1000) return;
        lastFocusRead = at;
        index.refresh().then(function (value) {
          if (value) return;
          // Keep the last count, but say it may be out of date until a read succeeds.
          stale = true;
          paintBadge();
        });
      }
      function onVisible() { if (!document.hidden) checkForChanges(); }
      window.addEventListener('focus', checkForChanges);
      document.addEventListener('visibilitychange', onVisible);

      // The badge is the only due count when no dialog is open, so read the index at once.
      index.load().then(function (value) { if (!value) paintBadge(); });
      // A destroyed editor must not keep a timer or a listener, and a late read must not paint.
      ed.on('destroy', function () {
        badgeGone = true;
        if (badgeTimer) { clearTimeout(badgeTimer); badgeTimer = null; }
        window.removeEventListener('focus', checkForChanges);
        document.removeEventListener('visibilitychange', onVisible);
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
      var zoneBad = !!cfg.timeZone && !zone;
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
        var diff = Date.parse(value) - now();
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

      ed.registerModal('publish-queue', function (api) {
        var confirmSend = false;
        var confirmTimer = null;
        var confirmMs = Math.max(1000, Number(cfg.confirmMs) || 10000);
        var timer = null;
        var ticket = 0;
        var heartbeat = null;
        var dueTimer = null;
        var relCells = [];
        var lastDueCount = -1;

        var toolbar = make('div', {
          class: 'aurora-pq-toolbar',
          style: { display: 'flex', flexWrap: 'wrap', gap: '.5rem', alignItems: 'center', margin: '0 0 .5rem' }
        });
        var filter = make('select', {
          class: 'aurora-pq-filter', 'aria-label': t('publishQueueFilter'),
          style: { font: 'inherit', padding: '.25rem .4rem', minWidth: '0' }
        });
        [['all', 'publishQueueAll'], ['due', 'publishQueueDueGroup'],
          ['overdue', 'publishQueueOverdueBadge'], ['draft', 'publishQueueDraft'],
          ['in-review', 'publishQueueInReview'], ['scheduled', 'publishQueueScheduled'],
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
        var droppedBox = make('details', {
          class: 'aurora-pq-dropped', hidden: true,
          style: { margin: '.25rem 0 0', fontSize: '12px', color: 'var(--aurora-muted)' }
        });
        var droppedTitle = make('summary', { text: t('publishQueueSkippedTitle') });
        var droppedList = make('ul', { style: { margin: '.25rem 0 0', paddingLeft: '1.1rem' } });
        droppedBox.appendChild(droppedTitle);
        droppedBox.appendChild(droppedList);
        var zoneLine = make('p', {
          class: 'aurora-pq-zone',
          text: zoneBad ? t('publishQueueZoneBad', { zone: String(cfg.timeZone) })
            : zoneName() ? t('publishQueueZone', { zone: zoneName() }) : t('publishQueueNoZone'),
          style: { margin: '.25rem 0 0', fontSize: '12px',
            color: zoneBad ? 'var(--aurora-dirty, #9a5200)' : 'var(--aurora-muted)' }
        });
        var sourceLine = make('p', {
          class: 'aurora-pq-source', hidden: true,
          style: { margin: '.15rem 0 0', fontSize: '12px', color: 'var(--aurora-muted)', overflowWrap: 'anywhere' }
        });
        var clockLine = make('p', {
          class: 'aurora-pq-clock', hidden: true,
          style: { margin: '.15rem 0 0', fontSize: '12px', color: 'var(--aurora-dirty, #9a5200)' }
        });
        var crossLine = make('p', {
          class: 'aurora-pq-cross', hidden: true,
          style: { margin: '.15rem 0 0', fontSize: '12px', color: 'var(--aurora-dirty, #9a5200)' }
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
        api.body.appendChild(droppedBox);
        api.body.appendChild(zoneLine);
        api.body.appendChild(sourceLine);
        api.body.appendChild(clockLine);
        api.body.appendChild(crossLine);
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
          if (isDue(item, dueAt)) head.appendChild(make('span', { class: 'aurora-pq-flag',
            text: t(isOverdue(item, dueAt) ? 'publishQueueOverdueBadge' : 'publishQueueDueBadge'),
            style: { flex: '0 0 auto', marginLeft: 'auto', whiteSpace: 'nowrap', fontSize: '11px', fontWeight: '600',
              color: 'var(--aurora-dirty, #9a5200)', border: '1px solid currentColor', borderRadius: '999px',
              padding: '0 .4rem', lineHeight: '1.6' } }));
          row.appendChild(head);
          var meta = make('span', {
            style: { display: 'block', fontSize: '12px', color: 'var(--aurora-muted)' }
          });
          meta.appendChild(document.createTextNode(label(item.status) + ' · ' + when(item.publishAt)));
          if (item.status === 'published' && item.publishedAt) {
            meta.appendChild(document.createTextNode(' · ' + t('publishQueueWentOut', { time: when(item.publishedAt) })));
          }
          var distance = relative(item.publishAt);
          var rel = make('span', { class: 'aurora-pq-rel', text: distance ? ' · ' + distance : '' });
          meta.appendChild(rel);
          relCells.push({ node: rel, at: item.publishAt });
          row.appendChild(meta);
          return row;
        }

        function evaluate() {
          var at = now();
          var dueItems = dueFrom(itemsOf(queue), at);
          var count = dueItems.length;
          var overdue = dueItems.filter(function (item) { return isOverdue(item, at); }).length;
          dueLine.textContent = t('publishQueueDue', { count: count })
            + (overdue ? ' ' + t('publishQueueOverdueCount', { count: overdue }) : '');
          var sent = count > 0 && signature(dueItems) === lastSent;
          notifyBtn.disabled = !cfg.endpoint || count === 0 || sent;
          if (!cfg.endpoint) notifyBtn.title = t('publishQueueNotifyOff');
          else if (sent) notifyBtn.title = t('publishQueueAlreadySent');
          else if (crossOrigin) notifyBtn.title = t('publishQueueCrossOrigin');
          else notifyBtn.title = '';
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

        function matches(item, query) {
          if (!query) return true;
          return item.id.toLowerCase().indexOf(query) >= 0
            || item.title.toLowerCase().indexOf(query) >= 0
            || (item.url ? item.url.toLowerCase().indexOf(query) >= 0 : false);
        }

        /** Fills one group, up to maxRows; returns how many of how many matching rows it drew. */
        function fill(head, list, items, dueAt, query) {
          list.textContent = '';
          var matching = items.filter(function (item) { return matches(item, query); });
          var shownItems = matching.slice(0, maxRows);
          shownItems.forEach(function (item) { list.appendChild(rowFor(item, dueAt)); });
          head.hidden = shownItems.length === 0;
          list.hidden = shownItems.length === 0;
          return { shown: shownItems.length, total: matching.length };
        }

        /** The index, its age, a clock warning and the cross-origin warning, when each applies. */
        function updateMeta() {
          var at = index.at();
          if (at) {
            // Elapsed time is local to local: the server offset must not age a fresh read.
            sourceLine.textContent = t('publishQueueSource', { index: cfg.index, time: when(at) })
              + (Date.now() - at > staleMs ? ' ' + t('publishQueueSourceOld') : '');
            sourceLine.hidden = false;
          } else {
            sourceLine.hidden = true;
          }
          if (Math.abs(clockOffset) >= CLOCK_MS) {
            clockLine.textContent = t(clockOffset > 0 ? 'publishQueueClockBehind' : 'publishQueueClockAhead',
              { minutes: Math.round(Math.abs(clockOffset) / 60000) });
            clockLine.hidden = false;
          } else {
            clockLine.hidden = true;
          }
          crossLine.hidden = !crossOrigin;
          crossLine.textContent = crossOrigin ? t('publishQueueCrossOrigin') : '';
        }

        function render() {
          // A redraw follows new data or a new view, so a half-finished notice starts again.
          confirmSend = false;
          if (confirmTimer) { clearTimeout(confirmTimer); confirmTimer = null; }
          // The rows are rebuilt, so keep each list where the operator left it.
          var scroll = [dueList.scrollTop, laterList.scrollTop];
          relCells = [];
          var query = search.value.trim().toLowerCase();
          var dueAt = now();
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
            if (wanted === 'overdue' && !isOverdue(item, dueAt)) return;
            if (wanted === 'draft' && item.status !== 'draft') return;
            if (wanted === 'in-review' && item.status !== 'in-review') return;
            if (wanted === 'scheduled' && item.status !== 'scheduled') return;
            if (wanted === 'published' && item.status !== 'published') return;
            (isDueNow ? dueItems : later).push(item);
          });
          var duePart = fill(dueHead, dueList, dueItems, dueAt, query);
          var laterPart = fill(laterHead, laterList, later, dueAt, query);
          var shown = duePart.shown + laterPart.shown;
          var total = duePart.total + laterPart.total;
          var drops = queue && queue.droppedRows ? queue.droppedRows : [];
          var parts = [];
          if (drops.length) {
            parts.push(drops.length === 1 ? t('publishQueueSkippedOne') : t('publishQueueSkipped', { count: drops.length }));
          }
          if (hidden) parts.push(hidden === 1 ? t('publishQueueHiddenOne') : t('publishQueueHidden', { count: hidden }));
          if (total > shown) parts.push(t('publishQueueCapped', { shown: shown, total: total }));
          note.textContent = parts.join(' ');
          droppedBox.hidden = drops.length === 0;
          droppedList.textContent = '';
          if (drops.length) {
            droppedTitle.textContent = t('publishQueueSkippedTitle') + ' (' + drops.length + ')';
            drops.forEach(function (row) {
              droppedList.appendChild(make('li', { text: (row.id || '?') + ' — ' + reasonLabel(row.reason) }));
            });
          }
          retryBtn.hidden = true;
          if (!all.length) msg.textContent = t('publishQueueEmpty');
          else if (!shown) msg.textContent = t('publishQueueNoResults');
          else msg.textContent = '';
          evaluate();
          updateMeta();
          fitLists();
          dueList.scrollTop = scroll[0];
          laterList.scrollTop = scroll[1];
          lastDueCount = dueItems.length;
          scheduleDue();
        }

        /** Updates the relative times in place, without rebuilding the rows or moving focus. */
        function refreshTimes() {
          relCells.forEach(function (cell) {
            var distance = relative(cell.at);
            cell.node.textContent = distance ? ' · ' + distance : '';
          });
        }

        /** Repaints when the next entry falls due, so the groups never freeze at open time. */
        function scheduleDue() {
          if (dueTimer) { clearTimeout(dueTimer); dueTimer = null; }
          var at = now(), next = nextDue(itemsOf(queue), at);
          if (!next) return;
          dueTimer = setTimeout(function () {
            dueTimer = null;
            if (!document.body.contains(api.body)) { stopHeartbeat(); return; }
            // A half-sent notice is a decision in progress: leave its prompt alone.
            if (confirmSend) return;
            render();
          }, Math.min(next - at + 1000, 2147483647));
        }

        function stopHeartbeat() {
          if (heartbeat) { clearInterval(heartbeat); heartbeat = null; }
          if (dueTimer) { clearTimeout(dueTimer); dueTimer = null; }
        }

        /** Keeps the count and the relative times right while the dialog stays open. */
        function startHeartbeat() {
          stopHeartbeat();
          heartbeat = setInterval(function () {
            if (!document.body.contains(api.body)) { stopHeartbeat(); return; }
            if (confirmSend) return;
            refreshTimes();
            if (dueFrom(itemsOf(queue), now()).length !== lastDueCount) render();
          }, 30000);
          scheduleDue();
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
              updateMeta();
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
          var body = dueFrom(itemsOf(queue), now()).map(function (item) {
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
            // notify() re-read the index, so show what it actually sent or found.
            render();
            if (sent) {
              msg.textContent = t('publishQueueNotified');
              ed.notify(t('publishQueueNotified'), 'ok');
            } else if (dueFrom(itemsOf(queue), now()).length) {
              msg.textContent = t('publishQueueNotifyError') + ' ' + (lastNotifyError || t('publishQueueRetryHint'));
            }
          });
        });

        window.addEventListener('resize', onResize);
        load(false);
        startTimer();
        startHeartbeat();
      });

      return {
        list: function () {
          return index.load().then(function (value) { return value ? itemsOf(value).slice() : null; });
        },
        due: due,
        refresh: refresh,
        notify: notify
      };
    }
  });
})(window.AuroraDocs);
