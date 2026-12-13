/* Plugin: citations. Insert a numbered citation at the caret and build a reference list
 * from the sources that are cited. The source text is stored on the citation itself, so
 * the numbers and the list survive saving, reloading and sanitising.
 *
 * Saved markup (only standard, sanitised elements and attributes):
 *   in the text:   <sup class="ad-cite"><a href="#ad-ref-1" title="SOURCE">1</a></sup>
 *   at the end:    <div class="ad-refs"><h2>References</h2><ol><li id="ad-ref-1">SOURCE</li></ol></div>
 *
 * A source is the link's title, which the sanitiser keeps. A repeated source keeps the
 * number of its first citation. Numbers follow document order, so moving a citation
 * renumbers the rest.
 *
 * The dialog also takes a paste: a DOI, a URL or one BibTeX entry, read by `parse()` and
 * put in the source field for the author to edit.
 *
 * Options:
 *   heading: null           heading above the list (default: the translated "References")
 *   maxLength: 500          longest source accepted
 *   style: 'numbered'       'numbered' numbers every source. 'author-date' writes
 *                           "(Author Year)" and sorts the list by author, then year; the
 *                           author and the year are read from the source text, and a source
 *                           without either keeps its number.
 *
 * Public API (editor.getPlugin('citations')):
 *   parse(text)             a DOI, a URL or one BibTeX entry as { source }, else { error: true }
 *   sources()               returns [{ n, text }] in the order of first citation
 *   cite(source)            cites a source at the caret
 *   rebuild()               rebuilds numbering and the reference list
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      citations: 'Citation', citationsTitle: 'Citations',
      citationSource: 'Source',
      citationSourceLabel: 'Source text',
      citationAdd: 'Insert citation',
      citationList: 'References',
      citationExisting: 'Cite an existing source',
      citationCite: 'Cite',
      citationLabel: 'Citation {n}',
      citationEmpty: 'Type a source first',
      citationAdded: 'Citation added',
      citationHint: 'For example: Ada Lovelace, Notes on the Analytical Engine (1843).',
      citationPasteLabel: 'Paste a source',
      citationPasteHint: 'A DOI (10.1000/xyz), a web address, or one BibTeX entry',
      citationPasteUse: 'Use this source',
      citationParseFailed: 'This is not a DOI, a web address or one BibTeX entry.',
      citationDateLabel: '{author} {year}'
    },
    de: {
      citations: 'Quellenangabe', citationsTitle: 'Quellenangaben',
      citationSource: 'Quelle',
      citationSourceLabel: 'Quellentext',
      citationAdd: 'Quellenangabe einfügen',
      citationList: 'Literatur',
      citationExisting: 'Vorhandene Quelle zitieren',
      citationCite: 'Zitieren',
      citationLabel: 'Quelle {n}',
      citationEmpty: 'Bitte zuerst eine Quelle eingeben',
      citationAdded: 'Quellenangabe eingefügt',
      citationHint: 'Zum Beispiel: Ada Lovelace, Notes on the Analytical Engine (1843).',
      citationPasteLabel: 'Quelle einfügen',
      citationPasteHint: 'Eine DOI (10.1000/xyz), eine Webadresse oder ein BibTeX-Eintrag',
      citationPasteUse: 'Diese Quelle übernehmen',
      citationParseFailed: 'Das ist keine DOI, keine Webadresse und kein BibTeX-Eintrag.',
      citationDateLabel: '{author} {year}'
    }
  };

  AuroraDocs.registerPlugin({
    name: 'citations',
    displayName: 'Citations',
    strings: strings,
    init: function (ed, options) {
      var cfg = Object.assign({ heading: null, maxLength: 500, style: 'numbered' }, options || {});
      var t = function (k, vars) { return ed.t(k, vars); };
      var heading = cfg.heading || t('citationList');

      /** Every citation link in the editable, in document order. */
      function refs() {
        return Array.prototype.slice.call(ed.editable.querySelectorAll('sup.ad-cite > a'));
      }

      function clean(text) {
        return String(text || '').replace(/\s+/g, ' ').trim().slice(0, cfg.maxLength);
      }

      /** Drops BibTeX braces and commands, and trailing punctuation. */
      function plain(value) {
        return String(value || '')
          .replace(/\\[a-zA-Z]+/g, '')
          .replace(/[{}]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .replace(/[.,;:]+$/, '')
          .trim();
      }

      /** One field value from the body of a BibTeX entry, or an empty string. */
      function bibField(body, name) {
        var re = new RegExp('(?:^|[,{])\\s*' + name + '\\s*=\\s*', 'i');
        var m = re.exec(body);
        if (!m) return '';
        var at = m.index + m[0].length;
        var open = body.charAt(at);
        var value = '';
        if (open === '{' || open === '"') {
          var close = open === '{' ? '}' : '"';
          var depth = 0;
          for (var i = at; i < body.length; i++) {
            var ch = body.charAt(i);
            if (ch === open) depth++;
            else if (ch === close) {
              depth--;
              if (!depth) { value = body.slice(at + 1, i); break; }
            }
          }
        } else {
          var end = body.indexOf(',', at);
          value = body.slice(at, end < 0 ? body.length : end);
        }
        return plain(value);
      }

      /** "Lovelace, Ada and Babbage, Charles" as "Ada Lovelace, Charles Babbage". */
      function bibAuthors(value) {
        var list = plain(value).split(/\s+and\s+/i);
        var out = [];
        for (var i = 0; i < list.length; i++) {
          var name = list[i].trim();
          if (!name) continue;
          if (name.indexOf(',') >= 0) {
            var parts = name.split(',');
            name = (parts[1] || '').trim() + ' ' + parts[0].trim();
          }
          out.push(name.replace(/\s+/g, ' ').trim());
        }
        return out.join(', ');
      }

      /** A DOI, a web address or one BibTeX entry as a source string. */
      function parse(text) {
        var raw = String(text || '').trim();
        if (!raw) return { error: true };
        if (raw.charAt(0) === '@') {
          var brace = raw.indexOf('{');
          if (brace < 0) return { error: true };
          var body = raw.slice(brace + 1);
          var author = bibAuthors(bibField(body, 'author'));
          var year = bibField(body, 'year');
          var title = bibField(body, 'title');
          if (!author && !year && !title) return { error: true };
          var source = author || '';
          if (year) source += (source ? ' ' : '') + '(' + year + ')';
          if (title) source += (source ? '. ' : '') + title;
          source = clean(source);
          return source ? { source: source } : { error: true };
        }
        var doi = /^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)?(10\.\d{4,9}\/\S+)$/i.exec(raw);
        if (doi) return { source: clean('https://doi.org/' + doi[1]) };
        if (/^https?:\/\/\S+$/i.test(raw)) return { source: clean(raw) };
        return { error: true };
      }

      /** The first four-digit year in the source, or an empty string. */
      function yearOf(text) {
        var m = /\b(1[0-9]{3}|20[0-9]{2})\b/.exec(text);
        return m ? m[1] : '';
      }

      /** The family name in front of the year, or an empty string when there is none. */
      function authorOf(text) {
        var year = yearOf(text);
        if (!year) return '';
        var head = text.slice(0, text.indexOf(year)).replace(/[\(\[{,;.\s]+$/, '').trim();
        if (!head) return '';
        if (head.indexOf(',') >= 0) head = head.split(',')[0];
        var words = head.replace(/\s+/g, ' ').trim().split(' ');
        return (words[words.length - 1] || '').replace(/[^A-Za-z\u00C0-\u024F'’.\-]/g, '').slice(0, 40);
      }

      /** The unique sources, numbered by their first citation. */
      function sources() {
        var byText = {};
        var list = [];
        refs().forEach(function (a) {
          var text = a.getAttribute('title') || '';
          if (!text) return;
          if (!Object.prototype.hasOwnProperty.call(byText, text)) {
            byText[text] = list.length + 1;
            list.push({ n: list.length + 1, text: text });
          }
        });
        return list;
      }

      /** Renumbers the citations and rebuilds the reference list from them. */
      function rebuild() {
        var list = refs();
        var byText = {};
        var entries = [];
        list.forEach(function (a) {
          var text = clean(a.getAttribute('title'));
          if (!text) text = t('citationSource');
          a.setAttribute('title', text);
          if (!Object.prototype.hasOwnProperty.call(byText, text)) {
            byText[text] = entries.length;
            entries.push({ text: text, author: authorOf(text), year: yearOf(text) });
          }
        });
        // The list order: first citation, or author then year in the author-date style. A
        // source without an author or a year keeps its place at the end.
        var order = entries.map(function (entry, i) { return i; });
        var authorDate = cfg.style === 'author-date';
        if (authorDate) {
          order.sort(function (i, j) {
            var a = entries[i], b = entries[j];
            var ad = !!(a.author && a.year), bd = !!(b.author && b.year);
            if (ad !== bd) return ad ? -1 : 1;
            if (!ad) return i - j;
            var an = a.author.toLowerCase(), bn = b.author.toLowerCase();
            if (an !== bn) return an < bn ? -1 : 1;
            if (a.year !== b.year) return a.year < b.year ? -1 : 1;
            return i - j;
          });
        }
        var idOf = {};
        order.forEach(function (idx, pos) { idOf[entries[idx].text] = pos + 1; });
        list.forEach(function (a) {
          var text = a.getAttribute('title') || t('citationSource');
          var entry = entries[byText[text]];
          var n = idOf[text] || (byText[text] + 1);
          var dated = authorDate && entry && entry.author && entry.year;
          a.textContent = dated ? '(' + entry.author + ' ' + entry.year + ')' : String(n);
          a.setAttribute('href', '#ad-ref-' + n);
          a.setAttribute('aria-label', dated
            ? t('citationDateLabel', { author: entry.author, year: entry.year })
            : t('citationLabel', { n: n }));
        });
        var old = ed.editable.querySelector('div.ad-refs');
        if (old) old.parentNode.removeChild(old);
        if (!entries.length) return;
        var box = document.createElement('div');
        box.className = 'ad-refs';
        var h = document.createElement('h2');
        h.textContent = heading;
        var ol = document.createElement('ol');
        order.forEach(function (idx, pos) {
          var li = document.createElement('li');
          li.id = 'ad-ref-' + (pos + 1);
          li.textContent = entries[idx].text;
          ol.appendChild(li);
        });
        box.appendChild(h);
        box.appendChild(ol);
        ed.editable.appendChild(box);
      }

      /** Inserts a citation at the caret and puts the caret after it. */
      function cite(source) {
        var text = clean(source);
        if (!text) { ed.notify(t('citationEmpty'), 'error'); return false; }
        ed._restoreRange();
        var r = ed._currentRange();
        if (!r) {
          ed.notify(t('citationEmpty'), 'error');
          return false;
        }
        var sup = document.createElement('sup');
        sup.className = 'ad-cite';
        var a = document.createElement('a');
        a.setAttribute('title', text);
        a.textContent = '0';
        sup.appendChild(a);
        r.collapse(false);
        r.insertNode(sup);
        var after = document.createRange();
        after.setStartAfter(sup);
        after.collapse(true);
        ed._setSelectionRange(after);
        rebuild();
        ed.afterEdit();
        ed.notify(t('citationAdded'), 'info');
        return true;
      }

      ed.registerModal('citations', function (dlg) {
        var kit = AuroraDocs.dialog;
        var paste = document.createElement('textarea');
        paste.rows = 2;
        paste.setAttribute('placeholder', t('citationPasteHint'));
        var pasteRow = document.createElement('div');
        pasteRow.className = 'aurora-field-row';
        var usePaste = kit.button('secondary', t('citationPasteUse'));
        pasteRow.appendChild(usePaste);
        var pasteNote = document.createElement('p');
        pasteNote.className = 'aurora-hint';
        pasteNote.setAttribute('role', 'status');
        dlg.body.appendChild(kit.field(t('citationPasteLabel'), paste));
        dlg.body.appendChild(pasteRow);
        dlg.body.appendChild(pasteNote);

        var field = document.createElement('textarea');
        field.rows = 3;
        field.setAttribute('placeholder', t('citationHint'));
        dlg.body.appendChild(kit.field(t('citationSourceLabel'), field));

        usePaste.addEventListener('click', function () {
          var found = parse(paste.value);
          if (found.error) {
            pasteNote.textContent = t('citationParseFailed');
            paste.setAttribute('aria-invalid', 'true');
            paste.focus();
            return;
          }
          paste.removeAttribute('aria-invalid');
          pasteNote.textContent = '';
          field.value = found.source;
          field.focus();
        });

        var existing = sources();
        if (existing.length) {
          var title = document.createElement('p');
          title.textContent = t('citationExisting');
          dlg.body.appendChild(title);
          var list = document.createElement('div');
          list.className = 'ad-citation-sources';
          existing.forEach(function (item) {
            var row = document.createElement('p');
            var shortText = item.text.length > 70 ? item.text.slice(0, 67) + '…' : item.text;
            var button = kit.button('secondary', item.n + '. ' + shortText);
            button.setAttribute('aria-label', t('citationCite') + ': ' + item.text);
            button.addEventListener('click', function () {
              dlg.close();
              cite(item.text);
            });
            row.appendChild(button);
            list.appendChild(row);
          });
          dlg.body.appendChild(list);
        }

        kit.foot(dlg, t('citationAdd'), function () {
          var text = field.value.trim();
          if (!text) { field.focus(); return; }
          dlg.close();
          cite(text);
        });
        setTimeout(function () { field.focus(); }, 0);
      });

      ed.addCommand({
        name: 'citations',
        group: 'insert',
        type: 'button',
        label: 'citations',
        icon: 'citation',
        run: function () {
          ed.openModal('citations', { title: 'citationsTitle' });
        }
      });

      // Keep the numbering right after any edit, including one made elsewhere in the text.
      var pending = false;
      ed.on('change', function () {
        if (pending) return;
        pending = true;
        setTimeout(function () { pending = false; rebuild(); }, 0);
      });

      return {
        parse: parse,
        sources: sources,
        cite: cite,
        rebuild: rebuild
      };
    }
  });
})(window.AuroraDocs);
