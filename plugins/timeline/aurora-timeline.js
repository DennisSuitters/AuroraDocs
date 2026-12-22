/* Plugin: timeline. Inserts a vertical timeline from a list of dated events.
 *
 * Saved markup:
 *   <ol class="ad-timeline" style="list-style:none;margin:16px 0;padding:8px;border:1px solid #d0d5dd;background-color:#fff;">
 *     <li class="ad-timeline-heading" style="list-style:none;margin:0;padding:0;">
 *       <h3 class="ad-timeline-title" style="…">Title</h3>
 *     </li>
 *     <li class="ad-timeline-item" style="list-style:none;display:block;margin:8px;padding:10px 12px;border:1px solid #e3e6ea;background-color:#ffffff;">
 *       <p class="ad-timeline-date" style="…">2024</p>
 *       <p class="ad-timeline-event-title" style="…">Event title</p>
 *       <p style="…">Description</p>
 *     </li>
 *   </ol>
 *
 * Styles are inline and use only declarations the sanitiser keeps, so the timeline stands alone
 * in saved HTML and in email output. The ordered list gives the events real list structure.
 *
 * Options: none.
 *
 * Public API (editor.getPlugin('timeline')):
 *   parse(text)          "Date | Title | Description" lines as event objects
 *   insert(events, opts?) inserts a timeline; events is an array of { date, title, body } or
 *                        strings in that line format; opts: { heading, sort }; returns the element
 *   edit(target?)        opens an existing .ad-timeline in the dialog; the one at the caret by default
 */
(function (AuroraDocs) {
  'use strict';

  var MAX_EVENTS = 50;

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
      timelineSampleTwo: '2025 | Next step | The second release.'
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
      timelineSampleTwo: '2025 | Nächster Schritt | Die zweite Version.'
    }
  };

  function parseLine(line) {
    var parts = String(line == null ? '' : line).split('|').map(function (p) {
      return AuroraDocs.dialog.clean(p, 300) || '';
    });
    if (!parts.join('').trim()) return null;
    return { date: parts[0] || '', title: parts[1] || '', body: parts.slice(2).join(' | ') };
  }

  function parse(text) {
    var out = [];
    String(text == null ? '' : text).replace(/\r/g, '').split('\n').forEach(function (line) {
      if (out.length >= MAX_EVENTS) return;
      var item = parseLine(line);
      if (item) out.push(item);
    });
    return out;
  }

  function normalise(events) {
    var list = Array.isArray(events) ? events.slice() : String(events == null ? '' : events).replace(/\r/g, '').split('\n');
    var out = [];
    list.forEach(function (item) {
      if (out.length >= MAX_EVENTS) return;
      var row = typeof item === 'string' ? parseLine(item) : item && typeof item === 'object'
        ? { date: AuroraDocs.dialog.clean(item.date, 80), title: AuroraDocs.dialog.clean(item.title, 200), body: String(item.body == null ? '' : item.body).trim().slice(0, 2000) }
        : null;
      if (row && (row.date || row.title || row.body)) out.push(row);
    });
    return out;
  }

  function dateRank(value) {
    var text = String(value == null ? '' : value).trim();
    if (!text) return null;
    var iso = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?/.exec(text);
    if (iso) return Date.UTC(Number(iso[1]), iso[2] ? Number(iso[2]) - 1 : 0, iso[3] ? Number(iso[3]) : 1);
    var de = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text);
    if (de) return Date.UTC(Number(de[3]), Number(de[2]) - 1, Number(de[1]));
    var parsed = Date.parse(text);
    return isNaN(parsed) ? null : parsed;
  }

  function sortByDate(events) {
    return events.map(function (item, index) {
      return { item: item, index: index, rank: dateRank(item.date) };
    }).sort(function (a, b) {
      if (a.rank === null && b.rank === null) return a.index - b.index;
      if (a.rank === null) return 1;
      if (b.rank === null) return -1;
      if (a.rank !== b.rank) return a.rank - b.rank;
      return a.index - b.index;
    }).map(function (entry) { return entry.item; });
  }

  function textParagraph(className, style, value) {
    var p = document.createElement('p');
    if (className) p.className = className;
    p.setAttribute('style', style);
    p.textContent = value;
    return p;
  }

  function eventsText(list) {
    return list.map(function (event) {
      var parts = [event.date || '', event.title || ''];
      var body = String(event.body || '').replace(/\s*\n\s*/g, ' ').trim();
      if (body) parts.push(body);
      return parts.join(' | ').replace(/\s+\|\s*$/, '');
    }).join('\n');
  }

  AuroraDocs.registerPlugin({
    name: 'timeline',
    displayName: 'Timeline',
    strings: strings,

    init: function (ed) {
      var t = ed.t.bind(ed);

      function build(events, options) {
        var opts = options && typeof options === 'object' ? options : {};
        var box = document.createElement('ol');
        box.classList.add('ad-timeline');
        box.setAttribute('style', 'list-style:none;margin:16px 0;padding:8px;border:1px solid #d0d5dd;background-color:#fff;');
        var heading = AuroraDocs.dialog.clean(opts.heading, 120);
        if (heading) {
          var headItem = document.createElement('li');
          headItem.className = 'ad-timeline-heading';
          headItem.setAttribute('style', 'list-style:none;margin:0;padding:0;');
          var h = document.createElement('h3');
          h.className = 'ad-timeline-title';
          h.setAttribute('style', 'margin:0 0 8px;padding:0 6px;font-size:18px;');
          h.textContent = heading;
          headItem.appendChild(h);
          box.appendChild(headItem);
        }
        for (var i = 0; i < events.length; i++) {
          var event = events[i];
          var item = document.createElement('li');
          item.className = 'ad-timeline-item';
          item.setAttribute('style', 'list-style:none;display:block;margin:8px;padding:10px 12px;border:1px solid #e3e6ea;background-color:#ffffff;');
          if (event.date) {
            item.appendChild(textParagraph('ad-timeline-date',
              'margin:0 0 3px;font-size:13px;font-weight:700;color:#4f46e5;', event.date));
          }
          if (event.title) {
            item.appendChild(textParagraph('ad-timeline-event-title',
              'margin:0 0 3px;font-weight:700;', event.title));
          }
          String(event.body || '').replace(/\r/g, '').split('\n').forEach(function (line) {
            if (!line.trim()) return;
            item.appendChild(textParagraph('', 'margin:0 0 3px;', line.trim()));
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
        ed.insertHTML(box.outerHTML);
        ed.notify(t('timelineInserted'), 'ok', 1500);
        return box;
      }

      function dataOf(box) {
        if (!box || !box.classList || !box.classList.contains('ad-timeline')) return null;
        var headingEl = box.querySelector('.ad-timeline-title');
        var list = [];
        Array.prototype.forEach.call(box.querySelectorAll('.ad-timeline-item'), function (item) {
          var dateEl = item.querySelector('.ad-timeline-date');
          var titleEl = item.querySelector('.ad-timeline-event-title');
          var lines = [];
          for (var child = item.firstChild; child; child = child.nextSibling) {
            if (child.nodeType !== 1 || child === dateEl || child === titleEl) continue;
            var value = String(child.textContent || '').trim();
            if (value) lines.push(value);
          }
          list.push({
            date: dateEl ? String(dateEl.textContent || '').trim() : '',
            title: titleEl ? String(titleEl.textContent || '').trim() : '',
            body: lines.join('\n')
          });
        });
        return {
          heading: headingEl ? String(headingEl.textContent || '').trim() : '',
          events: list
        };
      }

      function timelineAt(node) {
        if (!node) return null;
        if (node.nodeType === 3) node = node.parentNode;
        var box = node && node.closest ? node.closest('.ad-timeline') : null;
        return box && ed.editable.contains(box) ? box : null;
      }

      function timelineAtCaret(editor) {
        var target = editor || ed;
        var range = target._currentRange ? target._currentRange() : null;
        if (!range) return null;
        var found = timelineAt(range.startContainer) || timelineAt(range.endContainer);
        if (found) return found;
        if (range.collapsed) return null;
        var common = range.commonAncestorContainer;
        if (common && common.nodeType === 3) common = common.parentNode;
        var inside = common && common.nodeType === 1 && common.querySelector
          ? common.querySelector('.ad-timeline') : null;
        return inside && ed.editable.contains(inside) ? inside : null;
      }

      function replace(target, list, options) {
        var box = build(list, options);
        if (ed._pushHistory) ed._pushHistory();
        if (target && target.parentNode && ed.editable.contains(target)) {
          target.parentNode.replaceChild(box, target);
        } else {
          if (ed._restoreRange) ed._restoreRange();
          ed.insertHTML(box.outerHTML);
          ed.notify(t('timelineInserted'), 'ok', 1500);
          return box;
        }
        ed.afterEdit();
        ed.notify(t('timelineUpdated'), 'ok', 1500);
        return box;
      }

      function openDialog(target) {
        if (target) ed.openModal('timeline', { title: 'timelineEdit', target: target });
        else ed.openModal('timeline', { title: 'timelineTitle' });
      }

      function edit(target) {
        var box = target || timelineAtCaret(ed);
        if (!box || !ed.editable.contains(box)) {
          ed.notify(t('timelineNotFound'), 'error');
          return false;
        }
        openDialog(box);
        return true;
      }

      ed.registerModal('timeline', function (api, opts) {
        var kit = AuroraDocs.dialog;
        var target = opts && opts.target && ed.editable.contains(opts.target) ? opts.target : null;
        var initial = target ? dataOf(target) : null;
        var heading = kit.input('text', initial ? initial.heading : undefined, { 'aria-label': t('timelineHeading') });
        var events = document.createElement('textarea');
        events.setAttribute('rows', '7');
        events.placeholder = t('timelineEvent');
        events.setAttribute('aria-label', t('timelineEvents'));
        events.value = initial
          ? eventsText(initial.events)
          : t('timelineSample') + '\n' + t('timelineSampleTwo');
        var hint = kit.hint(t('timelineEventsHint'));
        var sortBox = kit.checkbox(t('timelineSort'), false);
        api.body.appendChild(kit.field(t('timelineHeading'), heading));
        api.body.appendChild(kit.field(t('timelineEvents'), events));
        api.body.appendChild(hint);
        api.body.appendChild(sortBox.el);
        kit.foot(api, target ? t('timelineUpdate') : t('timelineInsert'), function () {
          var list = parse(events.value);
          if (!list.length) { ed.notify(t('timelineEmpty'), 'error'); events.focus(); return; }
          var options = { heading: heading.value, sort: sortBox.input.checked };
          if (options.sort) list = sortByDate(list);
          api.close();
          if (target && ed.editable.contains(target)) replace(target, list, options);
          else insert(list, options);
        });
        kit.focus(events);
      });

      function onDblClick(event) {
        var box = timelineAt(event.target);
        if (!box) return;
        event.preventDefault();
        openDialog(box);
      }
      ed.editable.addEventListener('dblclick', onDblClick);
      ed.on('destroy', function () {
        ed.editable.removeEventListener('dblclick', onDblClick);
      });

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
