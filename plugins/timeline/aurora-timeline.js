/* Plugin: timeline. Inserts a vertical timeline from a list of dated events.
 *
 * Saved markup:
 *   <ol class="ad-timeline">
 *     <li class="ad-timeline-heading">
 *       <h3 class="ad-timeline-title">Title</h3>
 *     </li>
 *     <li class="ad-timeline-item">
 *       <p class="ad-timeline-date">2024</p>
 *       <p class="ad-timeline-event-title">Event title</p>
 *       <p class="ad-timeline-text">Description</p>
 *     </li>
 *   </ol>
 *
 * Styles come from classes: css/auroradocs.css carries the editor copy scoped to .aurora-editable,
 * and plugins/timeline/aurora-timeline.css is the copy a published page loads. The ordered list
 * gives the events real list structure.
 *
 * Options: none. A variant ('vertical', 'horizontal' or 'milestone') can be set per timeline in the
 * dialog or in insert() options. Each event may carry a safe link (http, https, mailto, tel or a
 * relative path) as a fourth line field or as { link } in the API.
 *
 * Public API (editor.getPlugin('timeline')):
 *   parse(text)          "Date | Title | Description | Link" lines as event objects
 *   insert(events, opts?) inserts a timeline; events is an array of { date, title, body, link }
 *                        or strings in that line format; opts: { heading, sort, variant }
 *   edit(target?)        opens an existing .ad-timeline in the dialog; the one at the caret by default
 */
(function (AuroraDocs) {
  'use strict';

  var MAX_EVENTS = 50;
  var D = AuroraDocs.dialog;

  var strings = {
    en: {
      timeline: 'Timeline',
      timelineTitle: 'Insert timeline',
      timelineEdit: 'Edit timeline',
      timelineHeading: 'Timeline title (optional)',
      timelineEvents: 'Events',
      timelineEventsHint: 'One event per line: Date | Title | Description. The description is optional.',
      timelineSort: 'Sort by date',
      timelineEvent: '2024 | First event | What happened.',
      timelineInsert: 'Insert timeline',
      timelineInserted: 'Timeline inserted',
      timelineUpdate: 'Save changes',
      timelineUpdated: 'Timeline updated',
      timelineEmpty: 'Enter at least one event.',
      timelineNotFound: 'There is no timeline here to edit.',
      timelineSample: '2024 | Milestone | The first release.',
      timelineSampleTwo: '2025 | Next step | The second release.',
      timelineVariant: 'Timeline style',
      timelineVertical: 'Vertical',
      timelineHorizontal: 'Horizontal',
      timelineMilestone: 'Milestone',
      timelineLinkHint: 'Optional fourth field: an http(s), mailto, tel or relative address.'
    },
    de: {
      timeline: 'Zeitleiste',
      timelineTitle: 'Zeitleiste einfügen',
      timelineEdit: 'Zeitleiste bearbeiten',
      timelineHeading: 'Titel der Zeitleiste (optional)',
      timelineEvents: 'Ereignisse',
      timelineEventsHint: 'Ein Ereignis pro Zeile: Datum | Titel | Beschreibung. Die Beschreibung ist optional.',
      timelineSort: 'Nach Datum sortieren',
      timelineEvent: '2024 | Erstes Ereignis | Was passiert ist.',
      timelineInsert: 'Zeitleiste einfügen',
      timelineInserted: 'Zeitleiste eingefügt',
      timelineUpdate: 'Änderungen speichern',
      timelineUpdated: 'Zeitleiste aktualisiert',
      timelineEmpty: 'Bitte mindestens ein Ereignis eingeben.',
      timelineNotFound: 'Hier gibt es keine Zeitleiste zum Bearbeiten.',
      timelineSample: '2024 | Meilenstein | Die erste Version.',
      timelineSampleTwo: '2025 | Nächster Schritt | Die zweite Version.',
      timelineVariant: 'Zeitleistenstil',
      timelineVertical: 'Vertikal',
      timelineHorizontal: 'Horizontal',
      timelineMilestone: 'Meilenstein',
      timelineLinkHint: 'Optionales viertes Feld: eine http(s)-, mailto-, tel- oder relative Adresse.'
    }
  };

  /** Keeps only safe event links: http(s), mailto, tel, a root/relative path or a local file. */
  function safeLink(value) {
    var s = D.trim(value);
    if (!s || s.length > 500 || /[\u0000-\u001F\u007F\s"'<>]/.test(s)) return '';
    if (/^(https?:|mailto:|tel:)/i.test(s)) return s;
    if (/^[a-z][a-z0-9+.-]*:/i.test(s) || /^\/\//.test(s)) return '';
    if (/^(?:\/|\.{1,2}\/|#)/.test(s)) return s;
    if (/^[A-Za-z0-9._~-]+(?:\/[A-Za-z0-9._~-]+)*\.(?:html?|xhtml|php|pdf|png|jpe?g|gif|webp|svg|txt|md)$/i.test(s)) return s;
    return '';
  }

  function parseLine(line) {
    var parts = D.text(line).split('|').map(function (p) {
      return D.clean(p, 500) || '';
    });
    if (!D.trim(parts.join(''))) return null;
    var link = '';
    if (parts.length >= 4) {
      var candidate = safeLink(parts[parts.length - 1]);
      if (candidate) {
        link = candidate;
        parts = parts.slice(0, -1);
      }
    }
    var event = { date: parts[0] || '', title: parts[1] || '', body: parts.slice(2).join(' | ') };
    if (link) event.link = link;
    return event;
  }

  function parse(text) {
    var out = [];
    D.lines(text).forEach(function (line) {
      if (out.length >= MAX_EVENTS) return;
      if (/^\s*\|/.test(line)) {
        if (!out.length) return;
        var extra = D.clean(line.replace(/^\s*\|[ \t]?/, ''), 300) || '';
        if (!extra) return;
        var last = out[out.length - 1];
        last.body = last.body ? last.body + '\n' + extra : extra;
        return;
      }
      var item = parseLine(line);
      if (item) out.push(item);
    });
    return out;
  }

  function normalise(events) {
    var list = Array.isArray(events) ? events.slice() : D.lines(events);
    var out = [];
    list.forEach(function (item) {
      if (out.length >= MAX_EVENTS) return;
      var row = typeof item === 'string' ? parseLine(item) : item && typeof item === 'object'
        ? { date: D.clean(item.date, 80), title: D.clean(item.title, 200), body: D.trim(item.body).slice(0, 2000) }
        : null;
      if (row && typeof item === 'object' && item.link) {
        var link = safeLink(item.link);
        if (link) row.link = link;
      }
      if (row && (row.date || row.title || row.body)) out.push(row);
    });
    return out;
  }

  function validDate(year, month, day) {
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    var time = Date.UTC(year, month - 1, day);
    var date = new Date(time);
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return time;
  }

  function dateRank(value) {
    var text = D.trim(value);
    if (!text) return null;
    var iso = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?/.exec(text);
    if (iso) return validDate(Number(iso[1]), iso[2] ? Number(iso[2]) : 1, iso[3] ? Number(iso[3]) : 1);
    var de = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text);
    if (de) return validDate(Number(de[3]), Number(de[2]), Number(de[1]));
    var parsed = Date.parse(text);
    return isNaN(parsed) ? null : parsed;
  }

  function sortByDate(events) {
    return events.map(function (item, index) {
      return { item: item, index: index, rank: dateRank(item.date) };
    }).sort(function (a, b) {
      if (a.rank === null) return b.rank === null ? a.index - b.index : 1;
      if (b.rank === null) return -1;
      return (a.rank - b.rank) || (a.index - b.index);
    }).map(function (entry) { return entry.item; });
  }

  function textParagraph(className, value) {
    var p = document.createElement('p');
    if (className) p.className = className;
    p.textContent = value;
    return p;
  }

  function eventsText(list) {
    var lines = [];
    list.forEach(function (event) {
      var parts = [event.date || '', event.title || ''];
      var bodyLines = D.lines(event.body)
        .map(function (line) { return D.trim(line); })
        .filter(function (line) { return !!line; });
      if (!bodyLines.length) {
        lines.push(event.link ? parts.join(' | ') + ' |  | ' + event.link
          : parts.join(' | ').replace(/\s+\|\s*$/, ''));
        return;
      }
      lines.push(parts.join(' | ') + ' | ' + bodyLines[0] + (event.link ? ' | ' + event.link : ''));
      for (var i = 1; i < bodyLines.length; i++) lines.push('| ' + bodyLines[i]);
    });
    return lines.join('\n');
  }

  AuroraDocs.registerPlugin({
    name: 'timeline',
    displayName: 'Timeline',
    strings: strings,

    init: function (ed) {
      var t = ed.t.bind(ed);
      var kit = D;

      function variantOf(value) {
        return value === 'horizontal' || value === 'milestone' ? value : 'vertical';
      }

      function build(events, options) {
        var opts = options && typeof options === 'object' ? options : {};
        var variant = variantOf(opts.variant);
        var box = document.createElement('ol');
        box.classList.add('ad-timeline');
        if (variant !== 'vertical') box.classList.add('ad-timeline-' + variant);
        var heading = D.clean(opts.heading, 120);
        if (heading) {
          var headItem = document.createElement('li');
          headItem.className = 'ad-timeline-heading';
          var h = document.createElement('h3');
          h.className = 'ad-timeline-title';
          h.textContent = heading;
          headItem.appendChild(h);
          box.appendChild(headItem);
        }
        for (var i = 0; i < events.length; i++) {
          var event = events[i];
          var item = document.createElement('li');
          item.className = 'ad-timeline-item';
          if (variant === 'milestone') {
            var marker = document.createElement('span');
            marker.className = 'ad-timeline-marker';
            marker.setAttribute('aria-hidden', 'true');
            item.appendChild(marker);
          }
          if (event.date) {
            item.appendChild(textParagraph('ad-timeline-date', event.date));
          }
          if (event.title) {
            var link = safeLink(event.link);
            if (link) {
              var anchor = document.createElement('a');
              anchor.className = 'ad-timeline-event-title ad-timeline-link';
              anchor.setAttribute('href', link);
              if (/^https?:/i.test(link)) {
                anchor.setAttribute('target', '_blank');
                anchor.setAttribute('rel', 'noopener noreferrer');
              }
              anchor.textContent = event.title;
              item.appendChild(anchor);
            } else {
              item.appendChild(textParagraph('ad-timeline-event-title', event.title));
            }
          }
          D.lines(event.body).forEach(function (line) {
            var value = D.trim(line);
            if (value) item.appendChild(textParagraph('ad-timeline-text', value));
          });
          box.appendChild(item);
        }
        return box;
      }

      function insert(events, options) {
        var list = normalise(events);
        if (!list.length) {
          ed.notify(t('timelineEmpty'), 'error');
          return null;
        }
        var opts = options && typeof options === 'object' ? options : {};
        if (opts.sort) list = sortByDate(list);
        var box = build(list, opts);
        if (ed._restoreRange) ed._restoreRange();
        ed.insertNode(box);
        ed.notify(t('timelineInserted'), 'ok', 1500);
        return box;
      }

      function dataOf(box) {
        if (!box || !box.matches || !box.matches('.ad-timeline')) return null;
        var headingEl = box.querySelector('.ad-timeline-title');
        var list = [];
        var items = box.querySelectorAll('.ad-timeline-item');
        Array.prototype.forEach.call(items, function (item) {
          var dateEl = item.querySelector('.ad-timeline-date');
          var titleEl = item.querySelector('.ad-timeline-event-title');
          var lines = [];
          for (var child = item.firstChild; child; child = child.nextSibling) {
            if (child === dateEl || child === titleEl) continue;
            if (child.nodeType !== 1 && child.nodeType !== 3) continue;
            D.lines(child.textContent).forEach(function (line) {
              var value = D.trim(line);
              if (value) lines.push(value);
            });
          }
          var linkEl = item.querySelector('a.ad-timeline-link');
          var event = {
            date: dateEl ? D.trim(dateEl.textContent) : '',
            title: titleEl ? D.trim(titleEl.textContent) : '',
            body: lines.join('\n')
          };
          if (linkEl) {
            var href = safeLink(linkEl.getAttribute('href'));
            if (href) event.link = href;
          }
          list.push(event);
        });
        return {
          heading: headingEl ? D.trim(headingEl.textContent) : '',
          variant: box.classList.contains('ad-timeline-horizontal') ? 'horizontal'
            : box.classList.contains('ad-timeline-milestone') ? 'milestone' : 'vertical',
          events: list
        };
      }

      function timelineAt(node) {
        return D.at(ed.editable, '.ad-timeline', node);
      }

      function timelineAtCaret(editor) {
        return D.atCaret(editor || ed, '.ad-timeline');
      }

      function replace(target, list, options) {
        if (!target || !target.parentNode || timelineAt(target) !== target) return insert(list, options);
        var box = build(list, options);
        if (ed._pushHistory) ed._pushHistory();
        target.parentNode.replaceChild(box, target);
        ed.afterEdit();
        ed.notify(t('timelineUpdated'), 'ok', 1500);
        return box;
      }

      function openDialog(target) {
        if (target) ed.openModal('timeline', { title: 'timelineEdit', target: target });
        else ed.openModal('timeline', { title: 'timelineTitle' });
      }

      function edit(target) {
        var box = target ? timelineAt(target) : timelineAtCaret(ed);
        if (!box || !ed.editable.contains(box)) return D.fail(ed, t('timelineNotFound'));
        openDialog(box);
        return true;
      }

      ed.registerModal('timeline', function (api, opts) {
        var target = opts && opts.target ? timelineAt(opts.target) : null;
        var initial = target ? dataOf(target) : null;
        var heading = kit.input('text', initial ? initial.heading : undefined, { 'aria-label': t('timelineHeading') });
        var events = document.createElement('textarea');
        events.setAttribute('rows', '7');
        events.placeholder = t('timelineEvent');
        events.setAttribute('aria-label', t('timelineEvents'));
        events.value = initial
          ? eventsText(initial.events)
          : t('timelineSample') + '\n' + t('timelineSampleTwo');
        var variant = kit.select([
          ['vertical', t('timelineVertical')], ['horizontal', t('timelineHorizontal')],
          ['milestone', t('timelineMilestone')]
        ], { 'aria-label': t('timelineVariant') }, initial ? initial.variant : 'vertical');
        var hint = kit.hint(t('timelineEventsHint') + ' ' + t('timelineLinkHint'));
        var sortBox = kit.checkbox(t('timelineSort'), false);
        api.body.appendChild(kit.field(t('timelineHeading'), heading));
        api.body.appendChild(kit.field(t('timelineVariant'), variant));
        api.body.appendChild(kit.field(t('timelineEvents'), events));
        api.body.appendChild(hint);
        api.body.appendChild(sortBox.el);
        kit.foot(api, target ? t('timelineUpdate') : t('timelineInsert'), function () {
          var list = parse(events.value);
          if (!list.length) { ed.notify(t('timelineEmpty'), 'error'); events.focus(); return; }
          var options = { heading: heading.value, sort: sortBox.input.checked, variant: variant.value };
          if (options.sort) list = sortByDate(list);
          api.close();
          if (target && timelineAt(target) === target) replace(target, list, options);
          else insert(list, options);
        });
        kit.focus(events);
      });

      D.dblclick(ed, '.ad-timeline', openDialog);

      ed.addCommand({
        name: 'timeline', group: 'insert', type: 'button', label: 'timeline', icon: 'toc',
        run: function (editor) {
          var target = timelineAtCaret(editor || ed);
          if (target) openDialog(target);
          else openDialog(null);
        }
      });

      return { parse: parse, insert: insert, edit: edit };
    }
  });
})(window.AuroraDocs);
