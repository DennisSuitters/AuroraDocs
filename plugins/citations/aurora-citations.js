/* Plugin: citations. Insert a numbered citation at the caret and build a reference list
 * from the sources that are cited. The source text is stored on the citation itself, so
 * the numbers and the list survive saving, reloading and sanitising.
 *
 * Saved markup (only standard, sanitised elements and attributes):
 *   in the text:   <sup class="ad-cite"><a href="#ad-ref-1" title="SOURCE">1</a></sup>
 *   with a place:  <sup class="ad-cite"><a href="#ad-ref-1" title="SOURCE">1</a><span class="ad-cite-loc">, p. 12</span></sup>
 *   at the end:    <div class="ad-refs"><h2>References</h2><ol><li id="ad-ref-1">SOURCE</li></ol></div>
 *
 * A source is the link's title, which the sanitiser keeps. A repeated source keeps the
 * number of its first citation. Numbers follow document order, so moving a citation
 * renumbers the rest.
 *
 * A locator (a page, a chapter, a section) sits in a span after the link, so the citation
 * reads "1, p. 12" or "(Lovelace 1843, p. 12)". It is read back from that span on every
 * rebuild, so it survives saving and renumbering, and it is not part of the source text.
 *
 * The dialog also takes a paste: a DOI, a URL or one BibTeX entry, read by `parse()` and
 * put in the source field for the author to edit. A BibTeX entry with a `date` field but no
 * `year` takes the year of the date. Bulk import reads several BibTeX entries, RIS records or
 * one DOI or URL per line through `parseMany()`, `importMany()` and `citeMany()`. Export writes
 * the cited sources as BibTeX or RIS that `parseMany()` reads back.
 *
 * In the author-date style, three or more names in front of the year read as "Author et al."
 * so the citation stays short; two names keep the first family name.
 *
 * Options:
 *   heading: null           heading above the list (default: the translated "References")
 *   maxLength: 500          longest source accepted
 *   style: 'numbered'       'numbered' numbers every source. 'author-date' writes
 *                           "(Author Year)" and sorts the list by author, then year. The
 *                           author is the family name before a comma that comes before the
 *                           year in brackets, so "Notes on the Engine (1843)" is not read
 *                           as "(Engine 1843)" and keeps its number. A BibTeX entry is
 *                           written in that shape, so a pasted entry always has an author.
 *
 * Public API (editor.getPlugin('citations')):
 *   parse(text)              a DOI, a URL or one BibTeX entry as { source }, else { error: true }
 *   parseBibTeX(text)        all BibTeX entries as source strings
 *   parseRIS(text)           all RIS records as source strings
 *   parseMany(text)          BibTeX, RIS or one DOI/URL per line as { sources }, else { error: true }
 *   sources()                returns [{ n, text }] in the order of first citation
 *   cite(source, locator)    cites a source at the caret, with an optional locator
 *   citeMany(list, locator)  cites several sources at the caret, separated by commas
 *   importMany(text, locator) parses and cites all sources; returns the count
 *   exportBibTeX()           the cited sources as BibTeX text
 *   exportRIS()              the cited sources as RIS text
 *   rebuild()                rebuilds numbering and the reference list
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
      citationDateLabel: '{author} {year}',
      citationLocator: 'Locator (optional)',
      citationLocatorHint: 'For example p. 12 or chapter 3',
      citationImportAll: 'Import all sources',
      citationImportFile: 'Import a BibTeX or RIS file',
      citationImportHint: 'Paste several BibTeX or RIS entries, or put a DOI or web address on each line.',
      citationBulkFailed: 'No BibTeX or RIS sources were found.',
      citationBulkAdded: 'Sources imported: {n}',
      citationExportBib: 'Copy BibTeX',
      citationExportRis: 'Copy RIS',
      citationCopiedBib: 'BibTeX copied.',
      citationCopiedRis: 'RIS copied.',
      citationNoSources: 'There are no sources to export yet.',
      citationCopyFailed: 'Could not copy the sources.'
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
      citationDateLabel: '{author} {year}',
      citationLocator: 'Fundstelle (optional)',
      citationLocatorHint: 'Zum Beispiel S. 12 oder Kapitel 3',
      citationImportAll: 'Alle Quellen importieren',
      citationImportFile: 'BibTeX- oder RIS-Datei importieren',
      citationImportHint: 'Mehrere BibTeX- oder RIS-Einträge einfügen oder je Zeile eine DOI oder Webadresse angeben.',
      citationBulkFailed: 'Keine BibTeX- oder RIS-Quellen gefunden.',
      citationBulkAdded: 'Quellen importiert: {n}',
      citationExportBib: 'BibTeX kopieren',
      citationExportRis: 'RIS kopieren',
      citationCopiedBib: 'BibTeX kopiert.',
      citationCopiedRis: 'RIS kopiert.',
      citationNoSources: 'Es gibt noch keine Quellen zum Exportieren.',
      citationCopyFailed: 'Die Quellen konnten nicht kopiert werden.'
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

      /**
       * "Ada Lovelace and Babbage, Charles" as "Lovelace, Ada and Babbage, Charles". The
       * family name comes first, so the source has the comma that author-date needs and no
       * name has to be guessed from the words in front of the year.
       */
      function bibAuthors(value) {
        var list = plain(value).split(/\s+and\s+/i);
        var out = [];
        for (var i = 0; i < list.length; i++) {
          var name = list[i].replace(/\s+/g, ' ').trim();
          if (!name) continue;
          if (name.indexOf(',') < 0) {
            var at = name.lastIndexOf(' ');
            if (at > 0) name = name.slice(at + 1) + ', ' + name.slice(0, at);
          }
          out.push(name);
        }
        return out.join(' and ');
      }

      /** The year at the start of a BibTeX `date`, such as "1843-05" or "1843", or "". */
      function yearOfDate(value) {
        var m = /^(\d{4})(?:-|\/|$)/.exec(plain(value));
        return m ? m[1] : '';
      }

      /** A DOI, a web address or one BibTeX entry as a source string. */
      function parse(text) {
        var raw = String(text || '').trim();
        if (!raw) return { error: true };
        if (raw.charAt(0) === '@') {
          var entries = parseBibTeX(raw);
          return entries.length ? { source: entries[0] } : { error: true };
        }
        var doi = /^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)?(10\.\d{4,9}\/\S+)$/i.exec(raw);
        if (doi) return { source: clean('https://doi.org/' + doi[1]) };
        if (/^https?:\/\/\S+$/i.test(raw)) return { source: clean(raw) };
        return { error: true };
      }

      /** Builds the stored source shape from its author, year and title parts. */
      function shapedSource(author, year, title) {
        author = clean(author || '');
        year = clean(year || '');
        title = clean(title || '');
        if (!author && !year && !title) return '';
        var source = author;
        if (year) source += (source ? ' ' : '') + '(' + year + ')';
        if (title) source += (source ? '. ' : '') + title;
        return clean(source);
      }

      /** The inside of every balanced `@type{...}` or `@type(...)` entry in text. */
      function bibEntryBodies(text) {
        var raw = String(text || '');
        var bodies = [];
        var at = 0;
        while (at < raw.length) {
          var start = raw.indexOf('@', at);
          if (start < 0) break;
          var brace = raw.indexOf('{', start + 1);
          var paren = raw.indexOf('(', start + 1);
          var openAt = -1, open = '';
          if (brace >= 0 && (paren < 0 || brace < paren)) { openAt = brace; open = '{'; }
          else if (paren >= 0) { openAt = paren; open = '('; }
          if (openAt < 0) break;
          var type = raw.slice(start + 1, openAt).trim();
          if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(type)) { at = start + 1; continue; }
          var close = open === '{' ? '}' : ')';
          var depth = 0, end = -1;
          for (var i = openAt; i < raw.length; i++) {
            var ch = raw.charAt(i);
            if (ch === '\\') { i++; continue; }
            if (ch === open) depth++;
            else if (ch === close) {
              depth--;
              if (!depth) { end = i; break; }
            }
          }
          if (end < 0) break;
          bodies.push(raw.slice(openAt + 1, end));
          at = end + 1;
        }
        return bodies;
      }

      /** Every valid BibTeX entry as a source string. */
      function parseBibTeX(text) {
        var out = [];
        var bodies = bibEntryBodies(text);
        for (var i = 0; i < bodies.length; i++) {
          var body = bodies[i];
          var author = bibAuthors(bibField(body, 'author'));
          var year = bibField(body, 'year') || yearOfDate(bibField(body, 'date'));
          var title = bibField(body, 'title');
          var source = shapedSource(author, year, title);
          if (source) out.push(source);
        }
        return out;
      }

      /** Every valid RIS record as a source string. */
      function parseRIS(text) {
        var out = [];
        var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
        var rec = null;
        function flush() {
          if (!rec) return;
          var author = bibAuthors(rec.authors.join(' and '));
          var year = yearOfDate(rec.year) || (/^(\d{4})/.exec(plain(rec.year)) || [])[1] || '';
          var source = shapedSource(author, year, rec.title);
          if (source) out.push(source);
          rec = null;
        }
        for (var i = 0; i < lines.length; i++) {
          var line = lines[i];
          if (/^\s*TY\s{2}-/.test(line)) { flush(); rec = { authors: [], year: '', title: '' }; continue; }
          if (/^\s*ER\s{2}-/.test(line)) { flush(); continue; }
          if (!rec) continue;
          var m = /^\s*([A-Z][A-Z0-9])\s{2}-\s?(.*)$/.exec(line);
          if (!m) continue;
          var tag = m[1];
          var value = plain(m[2]);
          if (!value) continue;
          if (tag === 'AU' || tag === 'A1' || tag === 'A2') rec.authors.push(value);
          else if ((tag === 'PY' || tag === 'Y1' || tag === 'DA') && !rec.year) rec.year = value;
          else if ((tag === 'TI' || tag === 'T1') && !rec.title) rec.title = value;
        }
        flush();
        return out;
      }

      /** Multiple BibTeX entries, RIS records or one DOI/URL per line. */
      function parseMany(text) {
        var raw = String(text || '').trim();
        if (!raw) return { error: true };
        var sources = [];
        if (raw.charAt(0) === '@') {
          sources = parseBibTeX(raw);
          return sources.length ? { sources: sources } : { error: true };
        }
        if (/^\s*TY\s{2}-/.test(raw)) {
          sources = parseRIS(raw);
          return sources.length ? { sources: sources } : { error: true };
        }
        var lines = raw.split(/\r\n?|\n/);
        for (var i = 0; i < lines.length; i++) {
          var line = lines[i].trim();
          if (!line) continue;
          var one = parse(line);
          if (one.error) return { error: true };
          sources.push(one.source);
        }
        return sources.length ? { sources: sources } : { error: true };
      }

      /** Splits a stored source into author, year and title when it has the author-date shape. */
      function sourceParts(text) {
        var value = clean(text);
        var m = /^(.+?)\s+\((\d{4})\)(?:\.\s*)?([\s\S]*)$/.exec(value);
        if (m && m[1].indexOf(',') >= 0) {
          return { author: m[1].trim(), year: m[2], title: (m[3] || '').trim() };
        }
        return { author: '', year: '', title: value };
      }

      function bibValue(value) { return clean(value).replace(/[{}]/g, ''); }

      /** The cited sources as BibTeX entries that parseMany() reads back. */
      function exportBibTeX() {
        var items = sources();
        var out = [];
        for (var i = 0; i < items.length; i++) {
          var p = sourceParts(items[i].text);
          var fields = [];
          if (p.author) fields.push('author = {' + bibValue(p.author) + '}');
          if (p.year) fields.push('year = {' + p.year + '}');
          if (p.title) fields.push('title = {' + bibValue(p.title) + '}');
          if (!fields.length) fields.push('title = {' + bibValue(items[i].text) + '}');
          out.push('@misc{ref' + items[i].n + ',\n  ' + fields.join(',\n  ') + '\n}');
        }
        return out.length ? out.join('\n\n') + '\n' : '';
      }

      /** The cited sources as RIS records that parseMany() reads back. */
      function exportRIS() {
        var items = sources();
        var out = [];
        for (var i = 0; i < items.length; i++) {
          var p = sourceParts(items[i].text);
          var lines = ['TY  - GEN'];
          if (p.author) {
            var names = p.author.split(/\s+and\s+/i);
            for (var k = 0; k < names.length; k++) {
              if (clean(names[k])) lines.push('AU  - ' + bibValue(names[k]));
            }
          }
          if (p.year) lines.push('PY  - ' + p.year);
          if (p.title) lines.push('TI  - ' + bibValue(p.title));
          if (!p.author && !p.year && !p.title) lines.push('TI  - ' + bibValue(items[i].text));
          lines.push('ER  - ');
          out.push(lines.join('\n'));
        }
        return out.length ? out.join('\n\n') + '\n' : '';
      }

      /** The first four-digit year in the source, or an empty string. */
      function yearOf(text) {
        var m = /\b(1[0-9]{3}|20[0-9]{2})\b/.exec(text);
        return m ? m[1] : '';
      }

      /**
       * The family name in front of the year, when the source has the shape a list writes:
       * "Lovelace, Ada (1843). …". The comma must come before the year in brackets, so
       * "Notes on the Engine (1843)" and "Notes, 1843" have no author and keep their number.
       * A BibTeX entry is built with that comma, so a pasted entry has one.
       *
       * Three or more names in front of the year read as "Lovelace et al.", so a citation
       * with many authors stays short. Two names keep the first family name.
       */
      function authorOf(text) {
        var year = yearOf(text);
        if (!year) return '';
        var mark = text.indexOf('(' + year + ')');
        if (mark < 0) return '';
        var at = text.indexOf(',');
        if (at < 0 || at > mark) return '';
        var head = text.slice(0, at).replace(/\s+/g, ' ').trim();
        if (!head) return '';
        var words = head.split(' ');
        var name = (words[words.length - 1] || '').replace(/[^A-Za-z\u00C0-\u024F'’.\-]/g, '').slice(0, 40);
        if (!name) return '';
        var names = text.slice(0, mark).split(/\s+and\s+/i).length;
        return names > 2 ? name + ' et al.' : name;
      }

      /** The text of the locator span, without the leading comma and the closing bracket. */
      function locatorOf(span, dated) {
        if (!span) return '';
        var text = String(span.textContent || '').replace(/^,\s*/, '').trim();
        if (dated && text.charAt(text.length - 1) === ')') text = text.slice(0, -1).trim();
        return text;
      }

      /** The locator span of one citation, or null. */
      function locatorSpan(a) {
        var sup = a && a.parentNode;
        if (!sup || sup.nodeName !== 'SUP') return null;
        for (var node = sup.firstChild; node; node = node.nextSibling) {
          if (node.nodeType === 1 && /(^|\s)ad-cite-loc(\s|$)/.test(String(node.className || ''))) return node;
        }
        return null;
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
          // The locator lives in its own span, after the link; in author-date the link carries
          // the opening bracket and the span closes it, so the place sits inside the brackets.
          var span = locatorSpan(a);
          var loc = locatorOf(span, !!dated);
          a.textContent = dated
            ? '(' + entry.author + ' ' + entry.year + (loc ? '' : ')')
            : String(n);
          if (span) {
            if (!loc) span.parentNode.removeChild(span);
            else span.textContent = dated ? ', ' + loc + ')' : ', ' + loc;
          }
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

      /** A locator as shown after the citation: no leading comma, no line breaks, 40 characters. */
      function cleanLocator(value) {
        return String(value || '').replace(/^[,;\s]+/, '').replace(/\s+/g, ' ').trim().slice(0, 40);
      }

      /** Builds one citation sup for a source and optional locator. */
      function citationNode(text, place) {
        var sup = document.createElement('sup');
        sup.className = 'ad-cite';
        var a = document.createElement('a');
        a.setAttribute('title', text);
        a.textContent = '0';
        sup.appendChild(a);
        if (place) {
          var span = document.createElement('span');
          span.className = 'ad-cite-loc';
          span.textContent = ', ' + place;
          sup.appendChild(span);
        }
        return sup;
      }

      /** Inserts one or several citations at the caret in one change. */
      function insertCitations(list, locator, single) {
        var items = [];
        var sourceList = list || [];
        for (var i = 0; i < sourceList.length; i++) {
          var text = clean(sourceList[i]);
          if (text) items.push(text);
        }
        if (!items.length) {
          ed.notify(t('citationEmpty'), 'error');
          return 0;
        }
        ed._restoreRange();
        var r = ed._currentRange();
        if (!r) {
          ed.notify(t('citationEmpty'), 'error');
          return 0;
        }
        var place = cleanLocator(locator);
        var frag = document.createDocumentFragment();
        var last = null;
        for (var j = 0; j < items.length; j++) {
          if (j) frag.appendChild(document.createTextNode(', '));
          var sup = citationNode(items[j], place);
          frag.appendChild(sup);
          last = sup;
        }
        r.collapse(false);
        if (ed._pushHistory) ed._pushHistory();
        r.insertNode(frag);
        var after = document.createRange();
        after.setStartAfter(last);
        after.collapse(true);
        ed._setSelectionRange(after);
        rebuild();
        ed.afterEdit();
        if (single) ed.notify(t('citationAdded'), 'info');
        else ed.notify(t('citationBulkAdded', { n: items.length }), 'info');
        return items.length;
      }

      /** Inserts a citation at the caret and puts the caret after it. */
      function cite(source, locator) {
        return insertCitations([source], locator, true) > 0;
      }

      /** Cites several sources at the caret, separated by commas. */
      function citeMany(list, locator) {
        return insertCitations(list, locator, false);
      }

      /** Parses and cites every source in a bulk paste or file. */
      function importMany(text, locator) {
        var found = parseMany(text);
        if (found.error) {
          ed.notify(t('citationBulkFailed'), 'error');
          return 0;
        }
        return insertCitations(found.sources, locator, false);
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

        // The place inside the source. It stays visible for an existing source too, which has no
        // text in the field above.
        var locator = kit.input('text', '', { placeholder: t('citationLocatorHint') });
        dlg.body.appendChild(kit.field(t('citationLocator'), locator));

        // Bulk import and export. The single-source paste button above stays first in the body.
        var bulk = document.createElement('div');
        bulk.className = 'ad-citation-bulk';
        bulk.appendChild(kit.hint(t('citationImportHint')));
        var bulkRow = document.createElement('div');
        bulkRow.className = 'aurora-field-row';
        bulkRow.setAttribute('style', 'flex-wrap:wrap;');
        var importAll = kit.button('secondary', t('citationImportAll'));
        var copyBib = kit.button('secondary', t('citationExportBib'));
        var copyRis = kit.button('secondary', t('citationExportRis'));
        bulkRow.appendChild(importAll);
        bulkRow.appendChild(copyBib);
        bulkRow.appendChild(copyRis);
        bulk.appendChild(bulkRow);
        var file = document.createElement('input');
        file.type = 'file';
        file.accept = '.bib,.ris,.txt,text/plain';
        bulk.appendChild(kit.field(t('citationImportFile'), file));
        var bulkNote = document.createElement('p');
        bulkNote.className = 'aurora-hint';
        bulkNote.setAttribute('role', 'status');
        bulk.appendChild(bulkNote);
        dlg.body.appendChild(bulk);

        function importBulk(text) {
          var count = importMany(text, locator.value);
          if (count) {
            paste.removeAttribute('aria-invalid');
            bulkNote.textContent = '';
            dlg.close();
            return true;
          }
          paste.setAttribute('aria-invalid', 'true');
          bulkNote.textContent = t('citationBulkFailed');
          return false;
        }

        importAll.addEventListener('click', function () {
          if (!importBulk(paste.value)) paste.focus();
        });

        function copySources(format) {
          var text = format === 'bib' ? exportBibTeX() : exportRIS();
          if (!text) { ed.notify(t('citationNoSources'), 'error'); return false; }
          var okKey = format === 'bib' ? 'citationCopiedBib' : 'citationCopiedRis';
          if (typeof navigator !== 'undefined' && navigator.clipboard
            && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(text).then(function () {
              ed.notify(t(okKey), 'ok', 1500);
            }, function () {
              ed.notify(t('citationCopyFailed'), 'error');
            });
            return true;
          }
          ed.notify(t('citationCopyFailed'), 'error');
          return false;
        }

        copyBib.addEventListener('click', function () { copySources('bib'); });
        copyRis.addEventListener('click', function () { copySources('ris'); });

        file.addEventListener('change', function () {
          var chosen = file.files && file.files[0];
          if (!chosen) return;
          chosen.text().then(function (text) {
            importBulk(String(text || ''));
          }, function () {
            bulkNote.textContent = t('citationBulkFailed');
          });
        });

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
              cite(item.text, locator.value);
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
          cite(text, locator.value);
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
        parseBibTeX: parseBibTeX,
        parseRIS: parseRIS,
        parseMany: parseMany,
        sources: sources,
        cite: cite,
        citeMany: citeMany,
        importMany: importMany,
        exportBibTeX: exportBibTeX,
        exportRIS: exportRIS,
        rebuild: rebuild
      };
    }
  });
})(window.AuroraDocs);
