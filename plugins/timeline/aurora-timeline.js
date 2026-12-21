/* Plugin: timeline. Inserts a vertical timeline from a list of dated events.
 *
 * Saved markup:
 *   <div class="ad-timeline" style="margin:16px 0;padding:8px;border:1px solid #d0d5dd">
 *     <h3 class="ad-timeline-title">Title</h3>
 *     <div class="ad-timeline-item" style="margin:8px;padding:10px 12px;border:1px solid #e3e6ea">
 *       <p class="ad-timeline-date" style="…">2024</p>
 *       <p class="ad-timeline-event-title" style="…">Event title</p>
 *       <p style="…">Description</p>
 *     </div>
 *   </div>
 *
 * Styles are inline and use only declarations the sanitiser keeps, so the timeline stands alone
 * in saved HTML and in email output.
 *
 * Options: none.
 *
 * Public API (editor.getPlugin('timeline')):
 *   parse(text)          "Date | Title | Description" lines as event objects
 *   insert(events, opts?) inserts a timeline; events is an array of { date, title, body } or
 *                        strings in that line format; opts: { heading }; returns the element
 */
(function (AuroraDocs) {
  'use strict';

  var MAX_EVENTS = 50;

  var strings = {
    en: {
      timeline: 'Timeline',
      timelineTitle: 'Insert timeline',
      timelineHeading: 'Timeline title (optional)',
      timelineEvents: 'Events',
      timelineEventsHint: 'One event per line: Date | Title | Description. The description is optional.',
      timelineEvent: '2024 | First event | What happened.',
      timelineInsert: 'Insert timeline',
      timelineInserted: 'Timeline inserted',
      timelineEmpty: 'Enter at least one event.',
      timelineSample: '2024 | Milestone | The first release.',
      timelineSampleTwo: '2025 | Next step | The second release.'
    },
    de: {
      timeline: 'Zeitleiste',
      timelineTitle: 'Zeitleiste einfügen',
      timelineHeading: 'Titel der Zeitleiste (optional)',
      timelineEvents: 'Ereignisse',
      timelineEventsHint: 'Ein Ereignis pro Zeile: Datum | Titel | Beschreibung. Die Beschreibung ist optional.',
      timelineEvent: '2024 | Erstes Ereignis | Was passiert ist.',
      timelineInsert: 'Zeitleiste einfügen',
      timelineInserted: 'Zeitleiste eingefügt',
      timelineEmpty: 'Bitte mindestens ein Ereignis eingeben.',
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

  function textParagraph(className, style, value) {
    var p = document.createElement('p');
    if (className) p.className = className;
    p.setAttribute('style', style);
    p.textContent = value;
    return p;
  }

  AuroraDocs.registerPlugin({
    name: 'timeline',
    displayName: 'Timeline',
    strings: strings,

    init: function (ed) {
      var t = ed.t.bind(ed);

      function build(events, options) {
        var opts = options && typeof options === 'object' ? options : {};
        var         box = document.createElement('div');
        box.classList.add('ad-timeline');

        box.setAttribute('style', 'margin:16px 0;padding:8px;border:1px solid #d0d5dd;background-color:#fff;');
        var heading = AuroraDocs.dialog.clean(opts.heading, 120);
        if (heading) {
          var h = document.createElement('h3');
          h.className = 'ad-timeline-title';
          h.setAttribute('style', 'margin:0 0 8px;padding:0 6px;font-size:18px;');
          h.textContent = heading;
          box.appendChild(h);
        }
        for (var i = 0; i < events.length; i++) {
          var event = events[i];
          var item = document.createElement('div');
          item.className = 'ad-timeline-item';
          item.setAttribute('style', 'margin:8px;padding:10px 12px;border:1px solid #e3e6ea;background-color:#ffffff;');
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
        var box = build(list, options);
        if (ed._restoreRange) ed._restoreRange();
        ed.insertHTML(box.outerHTML);
        ed.notify(t('timelineInserted'), 'ok', 1500);
        return box;
      }

      ed.registerModal('timeline', function (api) {
        var kit = AuroraDocs.dialog;
        var heading = kit.input('text', undefined, { 'aria-label': t('timelineHeading') });
        var events = document.createElement('textarea');
        events.setAttribute('rows', '7');
        events.placeholder = t('timelineEvent');
        events.setAttribute('aria-label', t('timelineEvents'));
        events.value = t('timelineSample') + '\n' + t('timelineSampleTwo');
        var hint = kit.hint(t('timelineEventsHint'));
        api.body.appendChild(kit.field(t('timelineHeading'), heading));
        api.body.appendChild(kit.field(t('timelineEvents'), events));
        api.body.appendChild(hint);
        kit.foot(api, t('timelineInsert'), function () {
          var list = parse(events.value);
          if (!list.length) { ed.notify(t('timelineEmpty'), 'error'); events.focus(); return; }
          api.close();
          insert(list, { heading: heading.value });
        });
        kit.focus(events);
      });

      ed.addCommand({
        name: 'timeline', group: 'insert', type: 'button', label: 'timeline', icon: 'toc',
        run: function () { ed.openModal('timeline', { title: 'timelineTitle' }); }
      });

      return { parse: parse, insert: insert };
    }
  });
})(window.AuroraDocs);
