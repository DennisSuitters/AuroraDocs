/* Plugin: publish queue. Lists the scheduled documents a host's job acts on, shows which are due,
 * and can tell one endpoint about them. It never publishes or changes the document.
 *
 * Index: [{ id, title, publishAt, status?, url? }]. `publishAt` is an ISO date-time; an entry
 * with a bad id, title, date or URL, or a duplicate id, is dropped. Unknown statuses are treated
 * as scheduled. Options (pluginOptions.publishQueue): `index`, `endpoint`.
 *
 * The notice carries no secret. A page and its script are public, so a bearer token in the
 * options is readable by anyone. A host that needs one must authenticate the browser with a
 * session cookie and add the token on its own server.
 *
 * API (editor.getPlugin('publish-queue')): list(), due(now?), refresh(), notify().
 * Event: publish-queue:notify.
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
      publishQueueNotify: 'Notify next step',
      publishQueueNotifyOff: 'Set pluginOptions.publishQueue.endpoint to send a notice.',
      publishQueueNotified: 'The endpoint accepted the notice.',
      publishQueueNotifyError: 'The notice failed:',
      publishQueueDueBadge: 'Due',
      publishQueueDraft: 'Draft',
      publishQueueInReview: 'In review',
      publishQueueScheduled: 'Scheduled',
      publishQueuePublished: 'Published'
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
      publishQueueNotify: 'Nächsten Schritt melden',
      publishQueueNotifyOff: 'Setzen Sie pluginOptions.publishQueue.endpoint, um eine Meldung zu senden.',
      publishQueueNotified: 'Der Endpunkt hat die Meldung angenommen.',
      publishQueueNotifyError: 'Die Meldung ist fehlgeschlagen:',
      publishQueueDueBadge: 'Fällig',
      publishQueueDraft: 'Entwurf',
      publishQueueInReview: 'In Prüfung',
      publishQueueScheduled: 'Geplant',
      publishQueuePublished: 'Veröffentlicht'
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

  function make(tag, attrs) { return AuroraContentIndex.make(tag, attrs); }
  function text(value, max) { return AuroraContentIndex.text(value, max); }

  function safeId(value) { return AuroraContentIndex.id(value); }
  function safeUrl(value) { return AuroraContentIndex.sitePath(value, true); }

  function normalise(data) {
    var rows = AuroraContentIndex.rows(data, 'items');
    var seen = Object.create(null);
    return rows.filter(function (row) {
      if (!row || typeof row !== 'object') return false;
      if (!safeId(row.id) || seen[String(row.id).toLowerCase()]) return false;
      if (typeof row.title !== 'string' || !row.title.trim()) return false;
      if (typeof row.publishAt !== 'string' || isNaN(Date.parse(row.publishAt))) return false;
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
  }

  function dueFrom(items, now) {
    var at = now === undefined ? Date.now() : Number(now);
    return items.filter(function (item) {
      return item.status === 'scheduled' && Date.parse(item.publishAt) <= at;
    });
  }

  AuroraDocs.registerPlugin({
    name: 'publish-queue',
    displayName: 'Publish queue',
    strings: strings,
    init: function (ed, opts) {
      var configured = (ed.options.pluginOptions && ed.options.pluginOptions.publishQueue) || {};
      var cfg = Object.assign({ index: DEFAULT_INDEX, endpoint: '' }, configured, opts || {});
      var t = function (key, vars) { return ed.t(key, vars); };
      var list = null;
      var index = AuroraContentIndex.source(function () { return AuroraContentIndex.load(cfg.index); }, function (data) {
        list = normalise(data);
        paintBadge();
        return list;
      });

      function label(status) { return t(STATUS_LABEL[status] || 'publishQueueScheduled'); }

      function refresh() {
        list = null;
        return index.refresh().then(function (items) { return items || []; });
      }

      function due(now) {
        return index.load().then(function (items) { return items ? dueFrom(items, now) : []; });
      }

      function notify() {
        if (!cfg.endpoint) return Promise.resolve(false);
        return index.load().then(function (items) {
          var dueItems = items ? dueFrom(items) : [];
          if (!dueItems.length) return false;
          return fetch(cfg.endpoint, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ due: dueItems })
          }).then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            ed.emit('publish-queue:notify', { due: dueItems });
            return true;
          }).catch(function (error) {
            ed.notify(t('publishQueueNotifyError') + ' ' + (error && error.message ? error.message : ''), 'error');
            return false;
          });
        });
      }

      var badge = make('span', {
        class: 'aurora-pq-badge', 'aria-live': 'polite', hidden: true,
        style: { fontSize: '12px', padding: '0 .35rem', borderRadius: '999px', border: '1px solid currentColor' }
      });
      if (ed.statusExtra) ed.statusExtra.appendChild(badge);

      function paintBadge() {
        var count = list ? dueFrom(list).length : 0;
        badge.textContent = String(count);
        badge.hidden = count === 0;
        badge.title = t('publishQueueDue', { count: count });
        badge.setAttribute('aria-label', t('publishQueueDue', { count: count }));
      }

      ed.addCommand({
        name: 'publishQueue',
        group: 'plugin',
        type: 'button',
        label: 'publishQueueBtn',
        icon: 'revisions',
        run: function (editor) { editor.openModal('publish-queue', { title: 'publishQueueTitle' }); }
      });

      /** A local date and time without seconds: '1 Dec 2026, 09:00'. */
      function when(value) {
        var date = new Date(value);
        try {
          return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
        } catch (e) {
          return date.toLocaleString();
        }
      }

      ed.registerModal('publish-queue', function (api) {
        var dueLine = make('p', { class: 'aurora-pq-due', role: 'status',
          style: { margin: '0 0 .5rem' } });
        var search = make('input', {
          type: 'search', class: 'aurora-pq-search',
          'aria-label': t('publishQueueSearch'),
          placeholder: t('publishQueueSearchPlaceholder'),
          style: { boxSizing: 'border-box', width: '100%', margin: '0 0 .5rem' }
        });
        var rows = make('ul', { class: 'aurora-pq-list', 'aria-label': t('publishQueueTitle'),
          style: { listStyle: 'none', margin: '0', padding: '0', maxHeight: '18rem', overflow: 'auto' } });
        var msg = make('p', { class: 'aurora-pq-msg', role: 'status' });
        var close = make('button', { type: 'button', class: 'aurora-secondary', text: t('cancel') });
        var notifyBtn = make('button', { type: 'button', class: 'aurora-primary', text: t('publishQueueNotify') });
        notifyBtn.disabled = true;
        if (!cfg.endpoint) notifyBtn.title = t('publishQueueNotifyOff');

        api.body.appendChild(dueLine);
        api.body.appendChild(search);
        api.body.appendChild(rows);
        api.body.appendChild(msg);
        api.foot.appendChild(close);
        api.foot.appendChild(notifyBtn);
        close.addEventListener('click', api.close);

        function rowFor(item, isDue) {
          var row = make('li', { class: 'aurora-pq-row', 'data-id': item.id,
            style: { padding: '.4rem 0', borderBottom: '1px solid var(--aurora-border)' } });
          // The title and the Due badge share one line. At phone width a long title wraps under
          // itself and the badge stays at the right edge, on the first line or on its own.
          var head = make('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline',
            columnGap: '.5rem', rowGap: '.15rem' } });
          head.appendChild(make('strong', { text: item.title,
            style: { flex: '1 1 8rem', minWidth: '0', overflowWrap: 'anywhere' } }));
          if (isDue) head.appendChild(make('span', { class: 'aurora-pq-flag', text: t('publishQueueDueBadge'),
            style: { flex: '0 0 auto', marginLeft: 'auto', whiteSpace: 'nowrap', fontSize: '11px', fontWeight: '600',
              color: 'var(--aurora-dirty, #9a5200)', border: '1px solid currentColor', borderRadius: '999px',
              padding: '0 .4rem', lineHeight: '1.6' } }));
          row.appendChild(head);
          row.appendChild(make('span', {
            text: label(item.status) + ' · ' + when(item.publishAt),
            style: { display: 'block', fontSize: '12px', color: 'var(--aurora-muted)' }
          }));
          return row;
        }

        function evaluate() {
          var total = list ? dueFrom(list).length : 0;
          dueLine.textContent = t('publishQueueDue', { count: total });
          notifyBtn.disabled = !cfg.endpoint || total === 0;
        }

        function isDue(item, dueAt) {
          return item.status === 'scheduled' && Date.parse(item.publishAt) <= dueAt;
        }

        function render() {
          var query = search.value.trim().toLowerCase();
          var dueAt = Date.now();
          // Due entries come first, so the operator sees the work that needs attention. Each group
          // keeps the plugin's earliest-first order.
          var dueItems = [], later = [];
          (list || []).forEach(function (item) { (isDue(item, dueAt) ? dueItems : later).push(item); });
          var items = dueItems.concat(later);
          rows.textContent = '';
          msg.textContent = '';
          if (!items.length) {
            msg.textContent = t('publishQueueEmpty');
            evaluate();
            return;
          }
          var shown = 0;
          items.forEach(function (item) {
            var row = rowFor(item, isDue(item, dueAt));
            if (query && item.title.toLowerCase().indexOf(query) < 0) row.hidden = true;
            else shown++;
            rows.appendChild(row);
          });
          if (!shown) msg.textContent = t('publishQueueNoResults');
          evaluate();
        }

        search.addEventListener('input', render);
        notifyBtn.addEventListener('click', function () {
          if (!cfg.endpoint) { msg.textContent = t('publishQueueNotifyOff'); return; }
          notifyBtn.disabled = true;
          notify().then(function (sent) {
            if (sent) {
              msg.textContent = t('publishQueueNotified');
              ed.notify(t('publishQueueNotified'), 'ok');
            }
            evaluate();
          });
        });

        search.disabled = true;
        msg.textContent = t('publishQueueLoading');
        index.load().then(function (items) {
          search.disabled = false;
          if (!items) { msg.textContent = t('publishQueueLoadError'); return; }
          render();
        });
      });

      return {
        list: function () { return index.load().then(function (items) { return items ? items.slice() : []; }); },
        due: due,
        refresh: refresh,
        notify: notify
      };
    }
  });
})(window.AuroraDocs);
