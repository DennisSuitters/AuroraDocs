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
 * the cited sources as BibTeX or RIS that `parseMany()` reads back, including the entry type,
 * authors, journal, DOI, URL, year, a bounded set of extra bibliographic fields (volume, number,
 * pages, publisher, edition, address, note) and common LaTeX accent escapes when they were
 * imported from BibTeX or RIS. Unknown BibTeX entry types and unknown RIS type codes are kept
 * and written back on export.
 *
 * In the author-date style, three or more names in front of the year read as "Author et al."
 * so the citation stays short; two names keep the first family name.
 *
 * Named reference styles: apa, mla, chicago and vancouver format both the citation and the
 * reference list from the stored metadata (authors, year, title, journal, volume, number,
 * pages, DOI, URL), and fall back to the source text when no metadata was imported. Authors
 * with three or more names read as "Family et al." in the text; two names read as
 * "Family & Family" in APA and "Family and Family" in MLA and Chicago. In APA and Chicago,
 * sources with the same full author list and year get suffixes a, b, ... in title order.
 * A citation with no author falls back to its number so it still links to its list entry and
 * never loses its source; Chicago prints n.d. when a source has no year.
 *   apa:       (Lovelace, 1843) and (Lovelace, 1843, p. 12); list sorted by author then year.
 *   mla:       (Lovelace) or (Lovelace 12) for a page locator; list sorted by author.
 *   chicago:   (Lovelace 1843) and (Lovelace 1843, p. 12); list sorted by author then year.
 *   vancouver: numbered in citation order, with a journal-style reference list.
 *
 * Imported metadata is kept in localStorage under `auroradocs:citations:<document key>`
 * (the editor id when set, else the page path) in the versioned shape `{ v: 1, entries: ... }`.
 * The earlier flat object shape still loads. Loaded data is validated and capped, unknown versions
 * are ignored, and storage failures (including a full quota) are ignored, so a reload still
 * exports full metadata without breaking editing. The dialog's **Clear saved metadata** button
 * and `clearSavedMetadata()` remove that localStorage key and the in-memory metadata, so exports
 * fall back to parsing the cited source text. The citations in the document stay unchanged.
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
 *                           'apa', 'mla', 'chicago' and 'vancouver' format citations and
 *                           references in those styles from the imported metadata, or from
 *                           the source text when no metadata exists. See `styles()`.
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
 *   clearSavedMetadata()     removes saved and in-memory metadata; returns the entry count cleared
 *   styles()                 the supported style names: numbered, author-date, apa, mla,
 *                            chicago, vancouver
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
      citationAuthorLabel: '{author}',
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
      citationCopyFailed: 'Could not copy the sources.',
      citationClearSaved: 'Clear saved metadata',
      citationClearConfirm: 'Clear saved metadata? Citations stay in the document.',
      citationClearYes: 'Clear metadata',
      citationClearCancel: 'Cancel',
      citationClearSavedDone: 'Saved citation metadata cleared.',
      citationClearFailed: 'Saved citation metadata could not be cleared.'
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
      citationAuthorLabel: '{author}',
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
      citationCopyFailed: 'Die Quellen konnten nicht kopiert werden.',
      citationClearSaved: 'Gespeicherte Metadaten löschen',
      citationClearConfirm: 'Gespeicherte Metadaten löschen? Die Quellenangaben bleiben im Dokument.',
      citationClearYes: 'Metadaten löschen',
      citationClearCancel: 'Abbrechen',
      citationClearSavedDone: 'Gespeicherte Quellenmetadaten gelöscht.',
      citationClearFailed: 'Gespeicherte Quellenmetadaten konnten nicht gelöscht werden.'
    }
  };

  var RIS_TO_BIB = {
    JOUR: 'article', BOOK: 'book', CONF: 'inproceedings', CHAP: 'incollection',
    THES: 'phdthesis', RPRT: 'techreport', DATA: 'dataset', GEN: 'misc'
  };
  var BIB_TO_RIS = {
    article: 'JOUR', book: 'BOOK', inproceedings: 'CONF', incollection: 'CHAP',
    phdthesis: 'THES', techreport: 'RPRT', dataset: 'DATA', misc: 'GEN'
  };
  // Extra metadata fields kept in a small bounded list, so an imported record can export
  // the same useful fields without turning localStorage into an unbounded document store.
  var EXTRA_FIELDS = ['volume', 'number', 'pages', 'publisher', 'edition', 'address', 'note'];
  var CITATION_STYLES = ['numbered', 'author-date', 'apa', 'mla', 'chicago', 'vancouver'];



  AuroraDocs.registerPlugin({
    name: 'citations',
    displayName: 'Citations',
    strings: strings,
    init: function (ed, options) {
      var cfg = Object.assign({ heading: null, maxLength: 500, style: 'numbered' }, options || {});
      var t = function (k, vars) { return ed.t(k, vars); };
      var heading = cfg.heading || t('citationList');
      var STORAGE_MAX_ENTRIES = 200;
      var STORAGE_MAX_CHARS = 100000;
      var STORAGE_MAX_FIELD = 2000;

      function storageKey() {
        var id = (ed.options && ed.options.id) || (ed.root && ed.root.id) || '';
        if (!id) id = (window.location.pathname || '') + (window.location.search || '');
        return 'auroradocs:citations:' + (String(id).slice(0, 300) || 'default');
      }

      function storedText(value) {
        return typeof value === 'string' ? value.slice(0, STORAGE_MAX_FIELD) : '';
      }

      /** Loads saved source metadata and drops malformed entries. The old flat shape still loads. */
      function loadMeta() {
        var out = {};
        try {
          var raw = window.localStorage && window.localStorage.getItem(storageKey());
          if (!raw || raw.length > STORAGE_MAX_CHARS) return out;
          var data = JSON.parse(raw);
          if (!data || typeof data !== 'object' || Array.isArray(data)) return out;
          var sourceMap = data;
          if (Object.prototype.hasOwnProperty.call(data, 'v')) {
            if (data.v !== 1 || !data.entries || typeof data.entries !== 'object' || Array.isArray(data.entries)) return out;
            sourceMap = data.entries;
          }
          var keys = Object.keys(sourceMap);
          if (keys.length > STORAGE_MAX_ENTRIES) keys = keys.slice(keys.length - STORAGE_MAX_ENTRIES);
          for (var i = 0; i < keys.length; i++) {
            var source = keys[i];
            var rec = sourceMap[source];
            if (typeof source !== 'string' || !source || source.length > STORAGE_MAX_FIELD) continue;
            if (!rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
            var authors = Array.isArray(rec.authors) ? rec.authors.slice(0, 50) : [];
            for (var j = 0; j < authors.length; j++) authors[j] = storedText(authors[j]);
            var extras = {};
            if (rec.extras && typeof rec.extras === 'object' && !Array.isArray(rec.extras)) {
              EXTRA_FIELDS.forEach(function (name) {
                var value = storedText(rec.extras[name]);
                if (value) extras[name] = value;
              });
            }
            var risType = storedText(rec.risType).toUpperCase();
            if (!/^[A-Z0-9]{2,10}$/.test(risType)) risType = '';
            out[source] = {
              type: storedText(rec.type).toLowerCase() || 'misc', authors: authors,
              year: storedText(rec.year), title: storedText(rec.title),
              journal: storedText(rec.journal), doi: storedText(rec.doi), url: storedText(rec.url),
              risType: risType, extras: extras
            };
          }
        } catch (e) { return out; }
        return out;
      }

      /** Saves the newest metadata entries in a versioned shape, capped in count and size. */
      function saveMeta() {
        try {
          if (!window.localStorage) return;
          var keys = Object.keys(metaBySource).slice(-STORAGE_MAX_ENTRIES);
          var entries;
          var raw;
          while (true) {
            entries = {};
            for (var i = 0; i < keys.length; i++) entries[keys[i]] = metaBySource[keys[i]];
            raw = JSON.stringify({ v: 1, entries: entries });
            if (raw.length <= STORAGE_MAX_CHARS || !keys.length) break;
            keys.shift();
          }
          metaBySource = entries;
          window.localStorage.setItem(storageKey(), raw);
        } catch (e) { /* storage is optional; a full or blocked store must not stop editing */ }
      }

      var metaBySource = loadMeta();

      /** True when this document has a saved metadata value, including one loadMeta() ignored. */
      function hasSavedMetadata() {
        try {
          return !!(window.localStorage && window.localStorage.getItem(storageKey()));
        } catch (e) {
          return false;
        }
      }

      /** Removes the saved metadata key and drops the in-memory map; citations themselves stay. */
      function clearSavedMetadata() {
        var count = Object.keys(metaBySource).length;
        metaBySource = {};
        try {
          if (window.localStorage) window.localStorage.removeItem(storageKey());
        } catch (e) { /* storage is optional; clearing memory still works */ }
        return count;
      }

      function remember(source, record) {
        if (source) {
          metaBySource[source] = record;
          saveMeta();
        }
        return source;
      }

      function authorsFromBib(value) {
        var author = bibAuthors(value);
        return author ? author.split(/\s+and\s+/i).map(clean).filter(Boolean) : [];
      }

      /** Every citation link in the editable, in document order. */
      function refs() {
        return Array.prototype.slice.call(ed.editable.querySelectorAll('sup.ad-cite > a'));
      }

      function clean(text) {
        return String(text || '').replace(/\s+/g, ' ').trim().slice(0, cfg.maxLength);
      }

      /** Drops BibTeX braces and commands, decodes common accents, and trims punctuation. */
      function plain(value) {
        return String(value || '')
          .replace(/\\ss(?![A-Za-z])/g, 'ss')
          .replace(/\\['"`^~=.]\s*\{?\s*([A-Za-z])\s*\}?/g, '$1')
          .replace(/\\[a-zA-Z]+/g, '')
          .replace(/[{}]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .replace(/[.,;:]+$/, '')
          .trim();
      }

      /** A bounded object of the extra bibliographic fields found in a record. */
      function readExtras(read) {
        var out = {};
        EXTRA_FIELDS.forEach(function (name) {
          var value = read(name);
          if (value) out[name] = value;
        });
        return out;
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

      /** Every balanced `@type{...}` or `@type(...)` entry in text, with its type and body. */
      function bibEntries(text) {
        var raw = String(text || '');
        var entries = [];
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
          entries.push({ type: type.toLowerCase(), body: raw.slice(openAt + 1, end) });
          at = end + 1;
        }
        return entries;
      }

      /** Every valid BibTeX entry as a source string; its metadata is kept for export. */
      function parseBibTeX(text) {
        var out = [];
        var entries = bibEntries(text);
        for (var i = 0; i < entries.length; i++) {
          var body = entries[i].body;
          var authors = authorsFromBib(bibField(body, 'author'));
          var author = authors.join(' and ');
          var year = bibField(body, 'year') || yearOfDate(bibField(body, 'date'));
          var title = bibField(body, 'title');
          var journal = bibField(body, 'journal') || bibField(body, 'booktitle') || bibField(body, 'journaltitle');
          var doi = bibField(body, 'doi');
          var url = bibField(body, 'url');
          var extras = readExtras(function (name) { return bibField(body, name); });
          var source = shapedSource(author, year, title);
          if (source) {
            out.push(remember(source, { type: entries[i].type, authors: authors, year: year,
              title: title, journal: journal, doi: doi, url: url, risType: '', extras: extras }));
          }
        }
        return out;
      }

      /** Every valid RIS record as a source string; its metadata is kept for export. */
      function parseRIS(text) {
        var out = [];
        var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
        var rec = null;
        function flush() {
          if (!rec) return;
          var authors = authorsFromBib(rec.authors.join(' and '));
          var author = authors.join(' and ');
          var year = yearOfDate(rec.year);
          var source = shapedSource(author, year, rec.title);
          if (source) {
            var extras = {};
            EXTRA_FIELDS.forEach(function (name) { if (rec.extra[name]) extras[name] = clean(rec.extra[name]); });
            out.push(remember(source, { type: rec.type, authors: authors, year: year,
              title: clean(rec.title), journal: clean(rec.journal), doi: clean(rec.doi), url: clean(rec.url),
              risType: rec.risType, extras: extras }));
          }
          rec = null;
        }
        for (var i = 0; i < lines.length; i++) {
          var line = lines[i];
          if (/^\s*TY\s{2}-/.test(line)) {
            flush();
            var ty = /^\s*TY\s{2}-\s?(.*)$/.exec(line);
            var risType = String(ty ? ty[1] : '').trim().toUpperCase();
            if (!/^[A-Z0-9]{2,10}$/.test(risType)) risType = '';
            rec = { type: RIS_TO_BIB[risType] || 'misc', risType: risType, authors: [], year: '', title: '',
              journal: '', doi: '', url: '', extra: {} };
            continue;
          }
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
          else if ((tag === 'JO' || tag === 'JF' || tag === 'T2') && !rec.journal) rec.journal = value;
          else if (tag === 'DO' && !rec.doi) rec.doi = value;
          else if (tag === 'UR' && !rec.url) rec.url = value;
          else if (tag === 'VL' && !rec.extra.volume) rec.extra.volume = value;
          else if (tag === 'IS' && !rec.extra.number) rec.extra.number = value;
          else if (tag === 'PB' && !rec.extra.publisher) rec.extra.publisher = value;
          else if (tag === 'ET' && !rec.extra.edition) rec.extra.edition = value;
          else if (tag === 'CY' && !rec.extra.address) rec.extra.address = value;
          else if (tag === 'N1' && !rec.extra.note) rec.extra.note = value;
          else if (tag === 'SP' && !rec.extra.pages) rec.extra.pages = value;
          else if (tag === 'EP' && rec.extra.pages && rec.extra.pages.indexOf('-') < 0) rec.extra.pages += '-' + value;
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

      /** The first four-digit year outside a URL or DOI, or an empty string. */
      function yearOutsideLinks(text) {
        var stripped = String(text || '')
          .replace(/https?:\/\/\S+/gi, ' ')
          .replace(/\b10\.\d{4,9}\/\S+/gi, ' ');
        var m = /\b(1[0-9]{3}|20[0-9]{2})\b/.exec(stripped);
        return m ? m[1] : '';
      }

      /**
       * One parser for a stored source: its author(s), year and title in the author-date shape
       * "Family, Given and Other, Given (YYYY). Title". The comma must come before the year in
       * brackets, so "Notes on the Engine (1843)" has no author and no year. A year inside a URL
       * or DOI is not read as the source year.
       */
      function parseSource(text) {
        var value = clean(text);
        var year = yearOutsideLinks(value);
        var mark = year ? value.indexOf('(' + year + ')') : -1;
        var at = value.indexOf(',');
        if (year && mark >= 0 && at >= 0 && at < mark) {
          var author = value.slice(0, mark).trim();
          var names = author.split(/\s+and\s+/i).map(clean).filter(Boolean);
          var title = value.slice(mark + year.length + 2).replace(/^\s*\.?\s*/, '').trim();
          return { author: author, names: names, year: year, title: title };
        }
        return { author: '', names: [], year: '', title: value };
      }

      /** The short author shown in an author-date citation, such as "Lovelace et al.". */
      function textShortAuthor(parsed) {
        var head = String((parsed && parsed.author) || '').split(',')[0].replace(/\s+/g, ' ').trim();
        var words = head.split(' ');
        var name = (words[words.length - 1] || '').replace(/[^A-Za-z\u00C0-\u024F'’.\-]/g, '').slice(0, 40);
        if (!name) return '';
        return parsed.names.length > 2 ? name + ' et al.' : name;
      }

      function bibValue(value) { return clean(value).replace(/[{}]/g, ''); }

      /** Full metadata for a cited source, or the parts of its displayed text. */
      function recordOf(item) {
        var text = clean(item.text);
        if (Object.prototype.hasOwnProperty.call(metaBySource, text)) {
          var known = metaBySource[text];
          return {
            type: known.type || 'misc',
            authors: (known.authors || []).slice(),
            year: known.year || '',
            title: known.title || '',
            journal: known.journal || '',
            doi: known.doi || '',
            url: known.url || '',
            risType: known.risType || '',
            extras: known.extras && typeof known.extras === 'object' ? known.extras : {}
          };
        }
        var p = item.parsed || parseSource(text);
        return {
          type: 'misc',
          authors: p.names.slice(),
          year: p.year,
          title: p.title,
          journal: '',
          doi: '',
          url: '',
          risType: '',
          extras: {}
        };
      }

      /** The cited sources as BibTeX entries that parseMany() reads back. */
      function exportBibTeX() {
        var items = sources();
        var out = [];
        for (var i = 0; i < items.length; i++) {
          var rec = recordOf(items[i]);
          var type = /^[a-z][a-z0-9_-]*$/.test(rec.type) ? rec.type : 'misc';
          var fields = [];
          if (rec.authors.length) fields.push('author = {' + bibValue(rec.authors.join(' and ')) + '}');
          if (rec.year) fields.push('year = {' + bibValue(rec.year) + '}');
          if (rec.title) fields.push('title = {' + bibValue(rec.title) + '}');
          if (rec.journal) fields.push('journal = {' + bibValue(rec.journal) + '}');
          if (rec.doi) fields.push('doi = {' + bibValue(rec.doi) + '}');
          if (rec.url) fields.push('url = {' + bibValue(rec.url) + '}');
          EXTRA_FIELDS.forEach(function (name) {
            if (rec.extras && rec.extras[name]) fields.push(name + ' = {' + bibValue(rec.extras[name]) + '}');
          });
          if (!fields.length) fields.push('title = {' + bibValue(items[i].text) + '}');
          out.push('@' + type + '{ref' + items[i].n + ',\n  ' + fields.join(',\n  ') + '\n}');
        }
        return out.length ? out.join('\n\n') + '\n' : '';
      }

      /** The cited sources as RIS records that parseMany() reads back. */
      function exportRIS() {
        var items = sources();
        var out = [];
        for (var i = 0; i < items.length; i++) {
          var rec = recordOf(items[i]);
          var risType = /^[A-Z0-9]{2,10}$/.test(rec.risType || '') ? rec.risType
            : (BIB_TO_RIS[String(rec.type || '').trim().toLowerCase()] || 'GEN');
          var lines = ['TY  - ' + risType];
          for (var k = 0; k < rec.authors.length; k++) {
            if (clean(rec.authors[k])) lines.push('AU  - ' + bibValue(rec.authors[k]));
          }
          if (rec.year) lines.push('PY  - ' + bibValue(rec.year));
          if (rec.title) lines.push('TI  - ' + bibValue(rec.title));
          if (rec.journal) lines.push('JO  - ' + bibValue(rec.journal));
          if (rec.doi) lines.push('DO  - ' + bibValue(rec.doi));
          if (rec.url) lines.push('UR  - ' + bibValue(rec.url));
          var extras = rec.extras || {};
          if (extras.volume) lines.push('VL  - ' + bibValue(extras.volume));
          if (extras.number) lines.push('IS  - ' + bibValue(extras.number));
          if (extras.pages) {
            var range = /^(.+?)-{1,2}(.+)$/.exec(extras.pages);
            if (range) {
              lines.push('SP  - ' + bibValue(range[1]));
              lines.push('EP  - ' + bibValue(range[2]));
            } else lines.push('SP  - ' + bibValue(extras.pages));
          }
          if (extras.publisher) lines.push('PB  - ' + bibValue(extras.publisher));
          if (extras.edition) lines.push('ET  - ' + bibValue(extras.edition));
          if (extras.address) lines.push('CY  - ' + bibValue(extras.address));
          if (extras.note) lines.push('N1  - ' + bibValue(extras.note));
          if (lines.length === 1) lines.push('TI  - ' + bibValue(items[i].text));
          lines.push('ER  - ');
          out.push(lines.join('\n'));
        }
        return out.length ? out.join('\n\n') + '\n' : '';
      }


      /** The text of the locator span, without the leading comma and a closing bracket left by a bracketed style. */
      function locatorOf(span, bracketed) {
        if (!span) return '';
        var text = String(span.textContent || '').replace(/^,\s*/, '').trim();
        if (bracketed && text.charAt(text.length - 1) === ')') text = text.slice(0, -1).trim();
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

      /** The configured style, or 'numbered' for an unknown name. */
      function styleName() {
        return CITATION_STYLES.indexOf(cfg.style) >= 0 ? cfg.style : 'numbered';
      }

      /** "Family, Given" or "Given Family" as { family, given }, or null for an empty value. */
      function splitName(raw) {
        var s = clean(raw).replace(/[{}]/g, '');
        if (!s) return null;
        var at = s.indexOf(',');
        if (at >= 0) {
          var family = s.slice(0, at).trim();
          var given = s.slice(at + 1).trim();
          return family ? { family: family, given: given } : null;
        }
        var words = s.split(/\s+/);
        if (words.length === 1) return { family: words[0], given: '' };
        return { family: words[words.length - 1], given: words.slice(0, -1).join(' ') };
      }

      /** The names behind a source: stored metadata first, then the source text itself. */
      function entryAuthors(entry, rec, parts) {
        var list = [];
        (rec && rec.authors ? rec.authors : []).forEach(function (name) {
          var person = splitName(name);
          if (person) list.push(person);
        });
        if (!list.length && parts && parts.names && parts.names.length) {
          parts.names.forEach(function (name) {
            var person = splitName(name);
            if (person) list.push(person);
          });
        }
        if (!list.length) {
          var family = String(entry.author || '').replace(/\s+et al\.$/i, '').trim();
          if (family) list.push({ family: family, given: '' });
        }
        return list;
      }

      /** Initials of a given name: "Ada Augusta" -> "A. A." or "AA". */
      function initials(given, compact) {
        var letters = String(given || '').split(/[\s.\-]+/).filter(Boolean).map(function (part) {
          return part.charAt(0).toUpperCase();
        });
        return compact ? letters.join('') : letters.map(function (c) { return c + '.'; }).join(' ');
      }

      /** APA author list: "Lovelace, A., & Babbage, C." */
      function apaAuthors(authors) {
        var names = authors.map(function (person) {
          return person.family + (person.given ? ', ' + initials(person.given) : '');
        });
        if (names.length < 2) return names[0] || '';
        if (names.length === 2) return names[0] + ', & ' + names[1];
        return names.slice(0, -1).join(', ') + ', & ' + names[names.length - 1];
      }

      /** MLA and Chicago author list: first name family-first, the rest given-first. */
      function firstLastAuthors(authors) {
        var names = authors.map(function (person, i) {
          var givenFirst = person.given ? person.given + ' ' + person.family : person.family;
          var familyFirst = person.given ? person.family + ', ' + person.given : person.family;
          return i === 0 ? familyFirst : givenFirst;
        });
        if (names.length < 2) return names[0] || '';
        if (names.length === 2) return names[0] + ', and ' + names[1];
        return names.slice(0, -1).join(', ') + ', and ' + names[names.length - 1];
      }

      /** Vancouver author list: "Lovelace A, Babbage C". */
      function vancouverAuthors(authors) {
        return authors.map(function (person) {
          return person.family + (person.given ? ' ' + initials(person.given, true) : '');
        }).join(', ');
      }

      /** The short author shown inside a named-style citation. */
      function shortAuthor(authors, style) {
        if (!authors.length) return '';
        if (authors.length === 1) return authors[0].family;
        if (authors.length === 2) {
          return authors[0].family + (style === 'apa' ? ' & ' : ' and ') + authors[1].family;
        }
        return authors[0].family + ' et al.';
      }

      /** Identical full author lists share one key, so their years can take a, b, ... suffixes. */
      function authorListKey(authors) {
        return authors.map(function (person) {
          return (person.family + '\u0001' + (person.given || '')).toLowerCase();
        }).join('\u0002');
      }

      /** One or more suffixes in sequence: a, b, ..., z, aa, ab, ... */
      function titleSuffix(index) {
        var n = index + 1;
        var out = '';
        while (n > 0) {
          n -= 1;
          out = String.fromCharCode(97 + (n % 26)) + out;
          n = Math.floor(n / 26);
        }
        return out;
      }

      /** The year as displayed in APA and Chicago, with its a/b suffix when one applies. */
      function displayYear(info) {
        if (!info.year) return 'n.d.';
        return info.year + (info.suffix || '');
      }

      function endSentence(value) {
        var s = String(value || '').trim();
        if (!s) return '';
        return /[.!?]$/.test(s) ? s : s + '.';
      }

      function quotedTitle(value) {
        var s = String(value || '').trim();
        if (!s) return '';
        return '“' + (/[.!?]$/.test(s) ? s : s + '.') + '”';
      }

      function sourceLink(info) {
        if (info.doi) return /^https?:\/\//i.test(info.doi) ? info.doi : 'https://doi.org/' + info.doi;
        return info.url || '';
      }

      /** Full metadata for a cited source, as the named reference styles need it. */
      function entryInfo(entry) {
        var rec = recordOf(entry);
        var parts = entry.parsed || parseSource(entry.text);
        var extras = rec.extras && typeof rec.extras === 'object' ? rec.extras : {};
        return {
          source: entry.text,
          authors: entryAuthors(entry, rec, parts),
          year: rec.year || entry.year || '',
          title: rec.title || parts.title || entry.text,
          journal: rec.journal || '',
          doi: rec.doi || '',
          url: rec.url || '',
          extras: extras
        };
      }

      function apaReference(info) {
        var out = '';
        var authors = apaAuthors(info.authors);
        if (authors) out += endSentence(authors) + ' ';
        out += '(' + displayYear(info) + ').';
        if (info.title) out += ' ' + endSentence(info.title);
        if (info.journal) {
          var journal = info.journal;
          if (info.extras.volume) journal += ', ' + info.extras.volume;
          if (info.extras.number) journal += '(' + info.extras.number + ')';
          if (info.extras.pages) journal += ', ' + info.extras.pages;
          out += ' ' + endSentence(journal);
        } else if (info.extras.publisher) {
          out += ' ' + endSentence(info.extras.publisher);
        }
        var link = sourceLink(info);
        if (link) out += ' ' + link;
        return out.trim();
      }

      function mlaReference(info) {
        var out = '';
        var authors = firstLastAuthors(info.authors);
        if (authors) out += endSentence(authors);
        if (info.title) out += (out ? ' ' : '') + quotedTitle(info.title);
        var tail = [];
        if (info.journal) tail.push(info.journal);
        if (info.extras.volume) tail.push('vol. ' + info.extras.volume);
        if (info.extras.number) tail.push('no. ' + info.extras.number);
        if (info.year) tail.push(info.year);
        if (info.extras.pages) tail.push((/-/.test(info.extras.pages) ? 'pp. ' : 'p. ') + info.extras.pages);
        if (tail.length) out += ' ' + endSentence(tail.join(', '));
        var link = sourceLink(info);
        if (link) out += ' ' + link;
        return out.trim();
      }

      function chicagoReference(info) {
        var out = '';
        var authors = firstLastAuthors(info.authors);
        if (authors) out += endSentence(authors);
        var year = displayYear(info);
        out += (out ? ' ' : '') + year + (/\.$/.test(year) ? '' : '.');
        if (info.title) out += ' ' + quotedTitle(info.title);
        if (info.journal) {
          var journal = info.journal;
          if (info.extras.volume) journal += ' ' + info.extras.volume;
          if (info.extras.number) journal += ' (' + info.extras.number + ')';
          if (info.extras.pages) journal += ': ' + info.extras.pages;
          out += ' ' + endSentence(journal);
        }
        var link = sourceLink(info);
        if (link) out += ' ' + link;
        return out.trim();
      }

      function vancouverReference(info) {
        var out = '';
        var authors = vancouverAuthors(info.authors);
        if (authors) out += endSentence(authors);
        if (info.title) out += (out ? ' ' : '') + endSentence(info.title);
        if (info.journal) {
          var journal = endSentence(info.journal);
          var detail = info.year || '';
          if (info.extras.volume) detail += (detail ? ';' : '') + info.extras.volume;
          if (info.extras.number) detail += '(' + info.extras.number + ')';
          if (info.extras.pages) detail += ':' + info.extras.pages;
          if (detail) journal += ' ' + detail + '.';
          out += ' ' + journal;
        } else if (info.year) {
          out += ' ' + info.year + '.';
        }
        var link = sourceLink(info);
        if (link) out += ' ' + link;
        return out.trim();
      }

      /** The text of one list entry: the source itself for the two original styles. */
      function referenceText(entry, style, info) {
        if (style === 'apa') return apaReference(info);
        if (style === 'mla') return mlaReference(info);
        if (style === 'chicago') return chicagoReference(info);
        if (style === 'vancouver') return vancouverReference(info);
        return entry.text;
      }

      /** Renumbers the citations and rebuilds the reference list from them. */
      function rebuild() {
        var list = refs();
        var byText = {};
        var entries = [];
        var style = styleName();
        list.forEach(function (a) {
          var text = clean(a.getAttribute('title'));
          if (!text) text = t('citationSource');
          a.setAttribute('title', text);
          if (!Object.prototype.hasOwnProperty.call(byText, text)) {
            byText[text] = entries.length;
            var parsed = parseSource(text);
            entries.push({ text: text, parsed: parsed, author: textShortAuthor(parsed), year: parsed.year });
          }
        });
        // Metadata is only needed by the four named styles; numbered and author-date keep the
        // exact list text and order they always had.
        var named = style !== 'numbered' && style !== 'author-date';
        if (named) {
          entries.forEach(function (entry) { entry.info = entryInfo(entry); });
          if (style === 'apa' || style === 'chicago') {
            // Same full author list and year: suffix years in title order, so each in-text
            // citation and list entry points at one source.
            var groups = Object.create(null);
            entries.forEach(function (entry) {
              var info = entry.info;
              if (!info.authors.length || !info.year) return;
              var key = authorListKey(info.authors) + '\u0003' + info.year;
              (groups[key] = groups[key] || []).push(entry);
            });
            Object.keys(groups).forEach(function (key) {
              var group = groups[key];
              if (group.length < 2) return;
              group.slice().sort(function (a, b) {
                var at = String(a.info.title || a.text).toLowerCase();
                var bt = String(b.info.title || b.text).toLowerCase();
                if (at !== bt) return at < bt ? -1 : 1;
                return entries.indexOf(a) - entries.indexOf(b);
              }).forEach(function (entry, i) {
                entry.info.suffix = titleSuffix(i);
              });
            });
          }
        }
        // The list order: first citation, double style author/year, or a named style's order. A
        // source without an author keeps its place at the end.
        var order = entries.map(function (entry, i) { return i; });
        var authorDate = style === 'author-date';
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
        } else if (style === 'apa' || style === 'mla' || style === 'chicago') {
          order.sort(function (i, j) {
            var a = entries[i], b = entries[j];
            var an = a.info.authors.length > 0, bn = b.info.authors.length > 0;
            if (an !== bn) return an ? -1 : 1;
            var ak = an ? a.info.authors[0].family.toLowerCase() : String(a.info.title || a.text).toLowerCase();
            var bk = bn ? b.info.authors[0].family.toLowerCase() : String(b.info.title || b.text).toLowerCase();
            if (ak !== bk) return ak < bk ? -1 : 1;
            var asig = an ? authorListKey(a.info.authors) : '';
            var bsig = bn ? authorListKey(b.info.authors) : '';
            if (asig !== bsig) return asig < bsig ? -1 : 1;
            var ay = a.info.year || '', by = b.info.year || '';
            if (ay !== by) return ay < by ? -1 : 1;
            var as = a.info.suffix || '', bs = b.info.suffix || '';
            if (as !== bs) return as < bs ? -1 : 1;
            return i - j;
          });
        }
        var idOf = {};
        order.forEach(function (idx, pos) { idOf[entries[idx].text] = pos + 1; });
        list.forEach(function (a) {
          var text = a.getAttribute('title') || t('citationSource');
          var entry = entries[byText[text]];
          var n = idOf[text] || (byText[text] + 1);
          // The locator lives in its own span, after the link; a bracketed style leaves the
          // closing bracket to the span, so the place sits inside the brackets. A saved citation
          // from a bracketed style keeps that bracket until this pass removes it.
          var span = locatorSpan(a);
          var bracketed = /^\(/.test(String(a.textContent || '').trim());
          var linkText = String(n);
          var spanText = '';
          var label = t('citationLabel', { n: n });
          var loc;
          if (style === 'numbered' || style === 'vancouver') {
            loc = locatorOf(span, bracketed);
            if (loc) spanText = ', ' + loc;
          } else if (style === 'author-date') {
            var dated = !!(entry && entry.author && entry.year);
            loc = locatorOf(span, bracketed);
            if (dated) {
              linkText = '(' + entry.author + ' ' + entry.year + (loc ? '' : ')');
              if (loc) spanText = ', ' + loc + ')';
              label = t('citationDateLabel', { author: entry.author, year: entry.year });
            } else if (loc) spanText = ', ' + loc;
          } else {
            var info = entry.info;
            var short = shortAuthor(info.authors, style);
            loc = locatorOf(span, bracketed);
            if (style === 'apa') {
              if (short && info.year) {
                var apaYear = displayYear(info);
                linkText = '(' + short + ', ' + apaYear + (loc ? '' : ')');
                if (loc) spanText = ', ' + loc + ')';
                label = t('citationDateLabel', { author: short, year: apaYear });
              } else {
                linkText = String(n);
                if (loc) spanText = ', ' + loc;
              }
            } else if (style === 'mla') {
              if (short) {
                if (loc) {
                  var page = /^(?:pp?\.?\s*)?(\d+(?:\s*[-–]\s*\d+)?)$/i.exec(loc);
                  linkText = '(' + short;
                  spanText = page ? ' ' + page[1] + ')' : ', ' + loc + ')';
                } else {
                  linkText = '(' + short + ')';
                }
                label = info.year
                  ? t('citationDateLabel', { author: short, year: info.year })
                  : t('citationAuthorLabel', { author: short });
              } else {
                linkText = String(n);
                if (loc) spanText = ', ' + loc;
              }
            } else {
              // chicago: author-date in the text, with the place after the year.
              if (short) {
                var year = displayYear(info);
                linkText = '(' + short + ' ' + year + (loc ? '' : ')');
                if (loc) spanText = ', ' + loc + ')';
                label = t('citationDateLabel', { author: short, year: year });
              } else {
                linkText = String(n);
                if (loc) spanText = ', ' + loc;
              }
            }
          }
          a.textContent = linkText;
          if (span) {
            if (!spanText) span.parentNode.removeChild(span);
            else span.textContent = spanText;
          }
          a.setAttribute('href', '#ad-ref-' + n);
          a.setAttribute('aria-label', label);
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
          var entry = entries[idx];
          var li = document.createElement('li');
          li.id = 'ad-ref-' + (pos + 1);
          li.textContent = referenceText(entry, style, entry.info);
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
        var clearSaved = null;
        var clearNote = null;
        if (hasSavedMetadata() || Object.keys(metaBySource).length) {
          var metaRow = document.createElement('div');
          metaRow.className = 'aurora-field-row ad-citation-meta';
          metaRow.setAttribute('style', 'flex-wrap:wrap;align-items:center;');
          clearSaved = kit.button('secondary', t('citationClearSaved'));
          clearNote = document.createElement('p');
          clearNote.className = 'aurora-hint';
          clearNote.setAttribute('role', 'status');
          // Clearing throws the imported metadata away, so a second click asks first.
          var confirmRow = document.createElement('div');
          confirmRow.className = 'aurora-field-row ad-citation-confirm';
          confirmRow.setAttribute('style', 'flex-wrap:wrap;align-items:center;display:none;');
          var confirmText = kit.hint(t('citationClearConfirm'));
          var clearYes = kit.button('secondary', t('citationClearYes'));
          var clearCancel = kit.button('secondary', t('citationClearCancel'));
          confirmRow.appendChild(confirmText);
          confirmRow.appendChild(clearYes);
          confirmRow.appendChild(clearCancel);
          metaRow.appendChild(clearSaved);
          metaRow.appendChild(clearNote);
          metaRow.appendChild(confirmRow);
          bulk.appendChild(metaRow);
          function closeConfirm(refocus) {
            confirmRow.style.display = 'none';
            clearSaved.hidden = false;
            clearSaved.disabled = false;
            if (refocus) clearSaved.focus();
          }
          clearSaved.addEventListener('click', function () {
            clearNote.textContent = '';
            clearSaved.hidden = true;
            clearSaved.disabled = true;
            confirmRow.style.display = 'flex';
            clearYes.focus();
          });
          clearCancel.addEventListener('click', function () { closeConfirm(true); });
          clearYes.addEventListener('click', function () {
            clearSavedMetadata();
            var stillSaved = false;
            try {
              stillSaved = !!(window.localStorage && window.localStorage.getItem(storageKey()));
            } catch (e) {
              stillSaved = true;
            }
            if (stillSaved) {
              closeConfirm(false);
              clearNote.textContent = t('citationClearFailed');
              clearSaved.focus();
            } else {
              confirmRow.style.display = 'none';
              clearNote.textContent = t('citationClearSavedDone');
              clearSaved.disabled = true;
              clearSaved.hidden = true;
              field.focus();
            }
          });
        }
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
                      AuroraDocs.dialog.readTextFile(chosen).then(function (text) {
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
        clearSavedMetadata: clearSavedMetadata,
        styles: function () { return CITATION_STYLES.slice(); },
        rebuild: rebuild
      };
    }
  });
})(window.AuroraDocs);
