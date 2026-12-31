/* Plugin: EPUB and ODT export.
 *
 * Writes an EPUB 3 book or an OpenDocument text file from the document, with its headings,
 * lists, tables, links and pictures. Both packages are ZIP archives written here, so the plugin
 * has no dependency; pictures are fetched from the page, decoded and added to the archive.
 *
 * The properties table of the `document-properties` plugin, when it is loaded, fills the title
 * and the author and adds the date and the version to both packages. An option wins over the
 * table, so a host can still name the book itself.
 *
 * Options:
 *   title: null             book title; the properties table, the first heading or the page
 *                           title is the fallback
 *   author: ''              the creator; the properties table is the fallback
 *   lang: 'en'              the book language
 *   styles: ''              extra CSS for the EPUB
 *   cover: null             a cover picture, as a web address or a data: URL. It becomes
 *                           OEBPS/cover.xhtml, a manifest item with properties="cover-image"
 *                           and the first spine entry. A cover that cannot be read is left out
 *                           and the export says so; it never stops the file.
 *   description: null       book description; Content metadata excerpt is the fallback
 *   identifier: null        EPUB identifier; Content metadata canonical URL or a UUID is the fallback
 *   subjects: null          list of subject tags; Content metadata tags are the fallback
 *   chapterLevel: 1         heading level 1-6 that starts a new EPUB chapter
 *   tocDepth: 1             heading depth 1-6 listed in the EPUB navigation document
 *
 * The Content metadata plugin (`cms.meta`) supplies the description, identifier, subjects and a
 * cover fallback from the social image when no cover is set. The chapter and navigation options
 * apply to EPUB; the Content metadata fields also go into the ODT meta document.
 *
 * Public API (editor.getPlugin('ebook-export')):
 *   buildEpub()             resolves with the EPUB bytes (Uint8Array)
 *   buildOdt()              resolves with the ODT bytes (Uint8Array)
 *   download(kind)          builds and saves 'epub' or 'odt'
 *   qa()                    [{ kind, text, message }] to fix before an export
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      ebookEpub: 'Export EPUB', ebookOdt: 'Export ODT',
      ebookWorking: 'Building the file…', ebookDone: 'File saved',
      ebookFailed: 'The file could not be built: {message}',
      ebookNoContent: 'The document is empty.',
      ebookImagesSkipped: '{count} picture(s) were left out because they could not be read.',
      ebookCheck: 'Check before export', ebookQaClean: 'The document is ready to export.',
      ebookQaAlt: 'Picture {n} has no alt text.', ebookQaSrc: 'Picture {n} has no address.',
      ebookQaHeading: 'A heading level is skipped here: {from}, then {to}.',
      ebookQaLink: 'This link does not point at a web page, an email address or a phone number.',
      ebookContinueEpub: 'Continue to EPUB', ebookContinueOdt: 'Continue to ODT',
      ebookCover: 'Cover',
      ebookCoverSkipped: 'The cover picture could not be read and was left out.'
    },
    de: {
      ebookEpub: 'EPUB exportieren', ebookOdt: 'ODT exportieren',
      ebookWorking: 'Datei wird erstellt…', ebookDone: 'Datei gespeichert',
      ebookFailed: 'Die Datei konnte nicht erstellt werden: {message}',
      ebookNoContent: 'Das Dokument ist leer.',
      ebookImagesSkipped: '{count} Bild(er) wurden ausgelassen, weil sie nicht gelesen werden konnten.',
      ebookCheck: 'Vor dem Export prüfen',
      ebookQaClean: 'Das Dokument ist zum Export bereit.',
      ebookQaAlt: 'Bild {n} hat keinen Alternativtext.', ebookQaSrc: 'Bild {n} hat keine Adresse.',
      ebookQaHeading: 'Hier fehlt eine Überschriftenebene: {from}, dann {to}.',
      ebookQaLink: 'Dieser Link zeigt nicht auf eine Webseite, eine E-Mail-Adresse oder eine Telefonnummer.',
      ebookContinueEpub: 'Weiter zu EPUB', ebookContinueOdt: 'Weiter zu ODT',
      ebookCover: 'Umschlag',
      ebookCoverSkipped: 'Das Umschlagbild konnte nicht gelesen werden und wurde ausgelassen.'
    }
  };

  /* ---------- ZIP (store, no compression) ---------- */

  var CRC_TABLE = (function () {
    var table = [], n, k, c;
    for (n = 0; n < 256; n++) {
      c = n;
      for (k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    var crc = 0xFFFFFFFF, i;
    for (i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function utf8(text) { return new TextEncoder().encode(String(text)); }

  function push16(out, value) { out.push(value & 0xFF, (value >>> 8) & 0xFF); }
  function push32(out, value) {
    out.push(value & 0xFF, (value >>> 8) & 0xFF, (value >>> 16) & 0xFF, (value >>> 24) & 0xFF);
  }
  function toBytes(array) {
    var out = new Uint8Array(array.length), i;
    for (i = 0; i < array.length; i++) out[i] = array[i] & 0xFF;
    return out;
  }

  /** files: [{ name, data: Uint8Array }] in archive order. The first file is stored first. */
  function zipStore(files) {
    var locals = [], centrals = [], offset = 0, i;
    for (i = 0; i < files.length; i++) {
      var name = utf8(files[i].name);
      var data = files[i].data;
      var crc = crc32(data);
      var local = [];
      push32(local, 0x04034b50);
      push16(local, 20);              // version needed
      push16(local, 0x0800);          // UTF-8 names
      push16(local, 0);               // store
      push16(local, 0);               // time
      push16(local, 0x21);            // 1980-01-01
      push32(local, crc);
      push32(local, data.length);
      push32(local, data.length);
      push16(local, name.length);
      push16(local, 0);
      locals.push(toBytes(local.concat(Array.prototype.slice.call(name), Array.prototype.slice.call(data))));

      var central = [];
      push32(central, 0x02014b50);
      push16(central, 20);            // version made by
      push16(central, 20);            // version needed
      push16(central, 0x0800);
      push16(central, 0);             // store
      push16(central, 0);
      push16(central, 0x21);
      push32(central, crc);
      push32(central, data.length);
      push32(central, data.length);
      push16(central, name.length);
      push16(central, 0);             // extra
      push16(central, 0);             // comment
      push16(central, 0);             // disk
      push16(central, 0);             // internal attributes
      push32(central, 0);             // external attributes
      push32(central, offset);
      centrals.push(toBytes(central.concat(Array.prototype.slice.call(name))));

      offset += 30 + name.length + data.length;
    }

    var centralSize = 0;
    for (i = 0; i < centrals.length; i++) centralSize += centrals[i].length;

    var end = [];
    push32(end, 0x06054b50);
    push16(end, 0);
    push16(end, 0);
    push16(end, files.length);
    push16(end, files.length);
    push32(end, centralSize);
    push32(end, offset);
    push16(end, 0);

    var parts = [].concat(locals, centrals, [toBytes(end)]);
    var total = 0;
    for (i = 0; i < parts.length; i++) total += parts[i].length;
    var out = new Uint8Array(total), at = 0;
    for (i = 0; i < parts.length; i++) { out.set(parts[i], at); at += parts[i].length; }
    return out;
  }

  /* ---------- text and XML ---------- */

  // The core's escaping helper, which escapes the same five characters. It writes the apostrophe
  // as &#39;, a numeric reference that XML reads as &apos;.
  function esc(value) {
    return AuroraDocs.dialog.escape(value);
  }

  function cleanXml(value) {
    return String(value == null ? '' : value)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  }

  function textOf(node) { return String(node && node.textContent || '').replace(/\s+/g, ' ').trim(); }

  function slug(value) {
    var out = String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return out || 'document';
  }

  function langTag(value) {
    var tag = String(value || '').trim();
    return /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(tag) ? tag : 'en';
  }

  function uuid() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  var XHTML_TAGS = {
    p: 1, h1: 1, h2: 1, h3: 1, h4: 1, h5: 1, h6: 1, ul: 1, ol: 1, li: 1, blockquote: 1,
    pre: 1, code: 1, table: 1, caption: 1, thead: 1, tbody: 1, tfoot: 1, tr: 1, td: 1,
    th: 1, figure: 1, figcaption: 1, div: 1, span: 1, strong: 1, b: 1, em: 1, i: 1,
    u: 1, s: 1, sup: 1, sub: 1, a: 1, img: 1, br: 1, hr: 1, details: 1, summary: 1
  };

  var MIME_EXT = {
    'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp',
    'image/svg+xml': 'svg', 'image/bmp': 'bmp'
  };

  function xhtmlAttrs(node) {
    var out = '', name, value;
    if (node.getAttribute('href')) out += ' href="' + esc(node.getAttribute('href')) + '"';
    if (node.getAttribute('src')) out += ' src="' + esc(node.getAttribute('src')) + '"';
    if (node.getAttribute('alt')) out += ' alt="' + esc(node.getAttribute('alt')) + '"';
    if (node.getAttribute('title')) out += ' title="' + esc(node.getAttribute('title')) + '"';
    if (node.getAttribute('id')) out += ' id="' + esc(node.getAttribute('id')) + '"';
    if (node.getAttribute('class')) out += ' class="' + esc(node.getAttribute('class')) + '"';
    if (node.getAttribute('dir')) out += ' dir="' + esc(node.getAttribute('dir')) + '"';
    if (node.getAttribute('lang')) out += ' xml:lang="' + esc(node.getAttribute('lang')) + '"';
    name = node.getAttribute('width');
    if (name && /^\d+$/.test(name)) out += ' width="' + name + '"';
    name = node.getAttribute('height');
    if (name && /^\d+$/.test(name)) out += ' height="' + name + '"';
    name = node.getAttribute('scope');
    if (name && /^(?:row|col|rowgroup|colgroup)$/.test(name)) out += ' scope="' + name + '"';
    name = node.getAttribute('colspan');
    if (name && /^\d+$/.test(name)) out += ' colspan="' + name + '"';
    name = node.getAttribute('rowspan');
    if (name && /^\d+$/.test(name)) out += ' rowspan="' + name + '"';
    return out;
  }

  function xhtmlNode(node) {
    if (node.nodeType === 3) return esc(cleanXml(node.nodeValue));
    if (node.nodeType !== 1) return '';
    var tag = node.nodeName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'input'
      || tag === 'textarea' || tag === 'select' || tag === 'button' || tag === 'form'
      || tag === 'video' || tag === 'audio') {
      return tag === 'video' || tag === 'audio' ? esc(textOf(node)) : '';
    }
    if (!XHTML_TAGS[tag]) return xhtmlChildren(node);
    if (tag === 'img') {
      if (!node.getAttribute('src')) return '';
      return '<img' + xhtmlAttrs(node) + '/>';
    }
    if (tag === 'br' || tag === 'hr') return '<' + tag + xhtmlAttrs(node) + '/>';
    return '<' + tag + xhtmlAttrs(node) + '>' + xhtmlChildren(node) + '</' + tag + '>';
  }

  function xhtmlChildren(node) {
    var out = '', child;
    for (child = node.firstChild; child; child = child.nextSibling) out += xhtmlNode(child);
    return out;
  }

  var odtImageSeq = 0;

  function odtSpan(style, node) {
    return '<text:span text:style-name="' + style + '">' + odtInlineChildren(node) + '</text:span>';
  }

  function odtInline(node) {
    if (node.nodeType === 3) return esc(cleanXml(node.nodeValue)).replace(/\n+/g, ' ');
    if (node.nodeType !== 1) return '';
    var tag = node.nodeName.toLowerCase();
    if (tag === 'br') return '<text:line-break/>';
    if (tag === 'img') {
      if (!node.getAttribute('src')) return '';
      return '<draw:frame draw:name="Image' + (++odtImageSeq) +
        '" text:anchor-type="as-char" svg:width="10cm" svg:height="6cm">' +
        '<draw:image xlink:href="' + esc(node.getAttribute('src')) +
        '" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>';
    }
    if (tag === 'a') {
      return '<text:a xlink:type="simple" xlink:href="' + esc(node.getAttribute('href') || '') + '">' +
        odtInlineChildren(node) + '</text:a>';
    }
    if (tag === 'strong' || tag === 'b') return odtSpan('Strong', node);
    if (tag === 'em' || tag === 'i') return odtSpan('Emphasis', node);
    if (tag === 'u') return odtSpan('Underline', node);
    if (tag === 's' || tag === 'strike' || tag === 'del') return odtSpan('Strike', node);
    if (tag === 'code') return odtSpan('Code', node);
    if (tag === 'sup') return odtSpan('Superscript', node);
    if (tag === 'sub') return odtSpan('Subscript', node);
    if (tag === 'button' || tag === 'input' || tag === 'select' || tag === 'textarea' || tag === 'form') return '';
    return odtInlineChildren(node);
  }

  function odtInlineChildren(node) {
    var out = '', child;
    for (child = node.firstChild; child; child = child.nextSibling) out += odtInline(child);
    return out;
  }

  function odtBlock(node) {
    if (node.nodeType === 3) {
      var text = cleanXml(node.nodeValue).trim();
      return text ? '<text:p text:style-name="Standard">' + esc(text) + '</text:p>' : '';
    }
    if (node.nodeType !== 1) return '';
    var tag = node.nodeName.toLowerCase();
    if (/^h[1-6]$/.test(tag)) {
      return '<text:h text:outline-level="' + tag.charAt(1) + '" text:style-name="Heading_20_' +
        tag.charAt(1) + '">' + odtInlineChildren(node) + '</text:h>';
    }
    if (tag === 'p') return '<text:p text:style-name="Standard">' + odtInlineChildren(node) + '</text:p>';
    if (tag === 'pre') {
      var code = cleanXml(node.textContent).replace(/\n/g, '<text:line-break/>');
      return '<text:p text:style-name="Preformatted">' + esc(code).replace(/&lt;text:line-break\/&gt;/g, '<text:line-break/>') + '</text:p>';
    }
    if (tag === 'blockquote') {
      return '<text:p text:style-name="Quote">' + odtInlineChildren(node) + '</text:p>';
    }
    if (tag === 'ul' || tag === 'ol') {
      var items = '', child;
      for (child = node.firstChild; child; child = child.nextSibling) {
        if (child.nodeType === 1 && child.nodeName.toLowerCase() === 'li') {
          items += '<text:list-item>' + odtBlocks(child.childNodes) + '</text:list-item>';
        }
      }
      return '<text:list>' + items + '</text:list>';
    }
    if (tag === 'table') {
      var rows = '', row, cell, cellCount = 0, firstRow = node.querySelector('tr');
      if (firstRow) {
        for (cell = firstRow.firstChild; cell; cell = cell.nextSibling) {
          if (cell.nodeType === 1 && /^(td|th)$/i.test(cell.nodeName)) cellCount++;
        }
      }
      if (!cellCount) cellCount = 1;
      var columns = '';
      for (var c = 0; c < cellCount; c++) columns += '<table:table-column/>';
      var allRows = node.querySelectorAll('tr');
      for (var r = 0; r < allRows.length; r++) {
        row = allRows[r];
        var cells = '';
        for (cell = row.firstChild; cell; cell = cell.nextSibling) {
          if (cell.nodeType !== 1 || !/^(td|th)$/i.test(cell.nodeName)) continue;
          cells += '<table:table-cell office:value-type="string">' +
            '<text:p text:style-name="Standard">' + odtInlineChildren(cell) + '</text:p></table:table-cell>';
        }
        rows += '<table:table-row>' + cells + '</table:table-row>';
      }
      return '<table:table table:name="Table' + (Math.random() * 1000 | 0) + '">' + columns + rows + '</table:table>';
    }
    if (tag === 'figure') return odtBlocks(node.childNodes);
    if (tag === 'hr') return '<text:p text:style-name="Horizontal_20_Line"/>';
    if (tag === 'img') return '<text:p>' + odtInline(node) + '</text:p>';
    if (tag === 'div' || tag === 'details' || tag === 'summary' || tag === 'section') return odtBlocks(node.childNodes);
    if (tag === 'script' || tag === 'style') return '';
    return '<text:p text:style-name="Standard">' + odtInlineChildren(node) + '</text:p>';
  }

  function odtBlocks(nodes) {
    var out = '', i;
    for (i = 0; i < nodes.length; i++) out += odtBlock(nodes[i]);
    return out;
  }

  /* ---------- pictures ---------- */

  function bytesFromBase64(text) {
    var binary = atob(text), out = new Uint8Array(binary.length), i;
    for (i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  }

  var IMAGE_MIME = /^image\/(png|jpe?g|gif|webp|bmp|svg\+xml)$/;
  var MAX_IMAGE_BYTES = 8 * 1024 * 1024;

  function readImage(src) {
    var data = /^data:([^;,]+)?(;base64)?,([\s\S]*)$/i.exec(src);
    if (data) {
      if (!data[2]) return Promise.resolve(null);
      var mime = String(data[1] || '').trim().toLowerCase();
      if (!IMAGE_MIME.test(mime)) return Promise.resolve(null);
      if (data[3].length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) return Promise.resolve(null);
      try {
        var bytes = bytesFromBase64(data[3]);
        if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) return Promise.resolve(null);
        return Promise.resolve({ bytes: bytes, mime: mime });
      } catch (err) { return Promise.resolve(null); }
    }
    // Any relative path resolves against the page; only a non-http scheme is refused here.
    if (/^[a-z][a-z0-9+.-]*:/i.test(src) && !/^https?:/i.test(src)) {
      return Promise.resolve(null);
    }
    var base = (document.baseURI || window.location.href);
    var url;
    try { url = new URL(src, base).href; } catch (err) { return Promise.resolve(null); }
    return AuroraDocs.fetchImage(url, { maxBytes: MAX_IMAGE_BYTES }).catch(function () { return null; });
  }

  function extFor(mime, src) {
    if (MIME_EXT[mime]) return MIME_EXT[mime];
    var found = /\.([A-Za-z0-9]+)(?:[?#]|$)/.exec(src || '');
    return found && /^(png|jpe?g|gif|webp|svg|bmp)$/i.test(found[1]) ? found[1].toLowerCase() : 'png';
  }

  /** Fetches every picture, stores it in `images`, and rewrites the src to `prefix + name`. */
  function prepareImages(root, prefix, images, state) {
    var list = Array.prototype.slice.call(root.querySelectorAll('img'));
    var jobs = list.map(function (img) {
      var src = img.getAttribute('src') || '';
      if (!src) {
        if (img.parentNode) img.parentNode.removeChild(img);
        return Promise.resolve();
      }
      return readImage(src).then(function (found) {
        if (!found) {
          state.skipped++;
          var alt = img.getAttribute('alt') || '';
          var replacement = document.createElement('span');
          replacement.textContent = alt ? '[' + alt + ']' : '';
          if (img.parentNode) img.parentNode.replaceChild(replacement, img);
          return;
        }
        var name = 'img' + (images.length + 1) + '.' + extFor(found.mime, src);
        images.push({ name: name, data: found.bytes, mime: found.mime });
        img.setAttribute('src', prefix + name);
      });
    });
    return Promise.all(jobs);
  }

  /* ---------- document model ---------- */

  function parseRoot(html) {
    var root = document.createElement('div');
    AuroraDocs.setHTML(root, html == null ? '' : String(html));
    return root;
  }

  function hasContent(root) {
    return !!root.textContent.replace(/\s+/g, '') || !!root.querySelector('img');
  }

  function firstHeading(root) {
    var heading = root.querySelector('h1, h2, h3');
    return heading ? textOf(heading) : '';
  }

  function headingLevel(node) {
    return node && node.nodeType === 1 && /^H[1-6]$/.test(node.nodeName) ? Number(node.nodeName.charAt(1)) : 0;
  }

  function clampLevel(value, fallback) {
    var n = parseInt(value, 10);
    return isFinite(n) ? Math.max(1, Math.min(6, n)) : fallback;
  }

  function chaptersOf(root, fallbackTitle, chapterLevel) {
    var limit = clampLevel(chapterLevel, 1);
    var chapters = [], current = null, child;
    function start(title) {
      current = { title: title || fallbackTitle, nodes: [], hasBody: false };
      chapters.push(current);
    }
    start(fallbackTitle);
    for (child = root.firstChild; child; child = child.nextSibling) {
      var level = headingLevel(child);
      var isChapter = level > 0 && level <= limit;
      if (isChapter && current.hasBody) start(textOf(child));
      if (isChapter && !current.nodes.length && !current.hasBody) current.title = textOf(child) || current.title;
      if (!isChapter && child.nodeType === 1) current.hasBody = true;
      current.nodes.push(child);
    }
    return chapters.filter(function (chapter) { return chapter.nodes.length > 0; });
  }

  /** Heading entries below the chapter level, with stable ids added to the chapter headings. */
  function tocEntriesOf(chapter, chapterLevel, tocDepth, usedIds, prefix) {
    var entries = [];
    if (tocDepth <= chapterLevel) return entries;
    function walk(node) {
      if (!node || node.nodeType !== 1) return;
      var level = headingLevel(node);
      if (level > chapterLevel && level <= tocDepth) {
        var title = textOf(node);
        if (title) {
          var id = node.getAttribute('id');
          if (!id) {
            var n = entries.length + 1;
            id = 'ad-toc-' + prefix + '-' + n;
            while (usedIds[id]) { n++; id = 'ad-toc-' + prefix + '-' + n; }
            node.setAttribute('id', id);
            usedIds[id] = true;
          }
          entries.push({ level: level, title: title, id: id });
        }
      }
      Array.prototype.forEach.call(node.childNodes, walk);
    }
    chapter.nodes.forEach(walk);
    return entries;
  }

  var EPUB_STYLE = 'body{font-family:serif;line-height:1.5;margin:5%}h1,h2,h3,h4,h5,h6{font-family:sans-serif;line-height:1.25}' +
    'h1{page-break-before:always}h1:first-child{page-break-before:auto}img{max-width:100%;height:auto}' +
    'pre{white-space:pre-wrap;font-family:monospace;font-size:.9em}code{font-family:monospace}' +
    'table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:.3em;text-align:left}' +
    'blockquote{border-left:1px solid #999;margin-left:0;padding-left:1em;color:#444}' +
    'figcaption{font-size:.9em;color:#444}.ad-callout{border:1px solid #999;padding:.6em}' +
    'body.cover{margin:0;text-align:center}body.cover img{max-width:100%;max-height:100%}' +
    '.ad-term{text-decoration:underline dotted}';

  /* ---------- EPUB ---------- */

  function buildEpub(meta, root, t) {
    var images = [], state = { skipped: 0 };
    var chapterLevel = clampLevel(meta.chapterLevel, 1);
    var tocDepth = clampLevel(meta.tocDepth, 1);
    var usedIds = {};
    Array.prototype.forEach.call(root.querySelectorAll('[id]'), function (el) { usedIds[el.getAttribute('id')] = true; });
    // The cover is fetched alongside the document pictures, so a slow address delays neither.
    var coverJob = meta.cover ? readImage(meta.cover) : Promise.resolve(null);
    return prepareImages(root, 'images/', images, state).then(function () {
      return coverJob;
    }).then(function (found) {
      var cover = null;
      if (meta.cover && found) {
        cover = { name: 'cover.' + extFor(found.mime, meta.cover), mime: found.mime, bytes: found.bytes };
      }
      lastCoverSkipped = !!(meta.cover && !found);
      var chapters = chaptersOf(root, meta.title, chapterLevel);
      if (!chapters.length) chapters = [{ title: meta.title, nodes: [root] }];
      var files = [], manifest = [], spine = [], nav = '', i;
      files.push({ name: 'mimetype', data: utf8('application/epub+zip') });
      files.push({
        name: 'META-INF/container.xml',
        data: utf8('<?xml version="1.0" encoding="UTF-8"?>' +
          '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">' +
          '<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>' +
          '</rootfiles></container>')
      });
      if (cover) {
        files.push({
          name: 'OEBPS/cover.xhtml',
          data: utf8('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n' +
            '<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="' + esc(meta.lang) + '">' +
            '<head><title>' + esc(t('ebookCover')) + '</title>' +
            '<link rel="stylesheet" type="text/css" href="style.css"/></head>' +
            '<body class="cover"><img src="images/' + esc(cover.name) + '" alt="' + esc(meta.title) + '"/></body></html>')
        });
        files.push({ name: 'OEBPS/images/' + cover.name, data: cover.bytes });
        manifest.push('<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>' +
          '<item id="cover-image" href="images/' + cover.name + '" media-type="' + esc(cover.mime) +
          '" properties="cover-image"/>');
      }
      for (i = 0; i < chapters.length; i++) {
        var chapter = chapters[i];
        var href = 'chapter-' + (i + 1) + '.xhtml';
        var body = '';
        var at;
        var firstLevel = headingLevel(chapter.nodes[0]);
        var hasTitle = firstLevel > 0 && firstLevel <= chapterLevel;
        var subEntries = tocEntriesOf(chapter, chapterLevel, tocDepth, usedIds, i + 1);
        for (at = 0; at < chapter.nodes.length; at++) body += xhtmlNode(chapter.nodes[at]);
        files.push({
          name: 'OEBPS/' + href,
          data: utf8('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n' +
            '<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="' + esc(meta.lang) + '">' +
            '<head><title>' + esc(chapter.title) + '</title>' +
            '<link rel="stylesheet" type="text/css" href="style.css"/></head>' +
            '<body>' + (hasTitle ? '' : '<h1>' + esc(chapter.title) + '</h1>') + body + '</body></html>')
        });
        manifest.push('<item id="ch' + (i + 1) + '" href="' + href + '" media-type="application/xhtml+xml"/>');
        spine.push('<itemref idref="ch' + (i + 1) + '"/>');
        nav += '<li><a href="' + href + '">' + esc(chapter.title) + '</a>';
        if (subEntries.length) {
          nav += '<ol>' + subEntries.map(function (entry) {
            return '<li><a href="' + href + '#' + esc(entry.id) + '">' + esc(entry.title) + '</a></li>';
          }).join('') + '</ol>';
        }
        nav += '</li>';
      }
      // The cover page opens the book, so it is first in the reading order and the contents.
      if (cover) {
        spine.unshift('<itemref idref="cover" linear="yes"/>');
        nav = '<li><a href="cover.xhtml">' + esc(t('ebookCover')) + '</a></li>' + nav;
      }
      for (i = 0; i < images.length; i++) {
        files.push({ name: 'OEBPS/images/' + images[i].name, data: images[i].data });
        manifest.push('<item id="img' + (i + 1) + '" href="images/' + images[i].name +
          '" media-type="' + esc(images[i].mime) + '"/>');
      }
      files.push({ name: 'OEBPS/style.css', data: utf8(EPUB_STYLE + (meta.styles || '')) });
      files.push({
        name: 'OEBPS/nav.xhtml',
        data: utf8('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n' +
          '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="' +
          esc(meta.lang) + '"><head><title>' + esc(meta.title) + '</title></head><body>' +
          '<nav epub:type="toc" id="toc"><h1>' + esc(meta.title) + '</h1><ol>' + nav + '</ol></nav></body></html>')
      });
      var identifier = meta.identifier ? meta.identifier : ('urn:uuid:' + uuid());
      var metadata = '<dc:identifier id="pub-id">' + esc(identifier) + '</dc:identifier>' +
        '<dc:title>' + esc(meta.title) + '</dc:title>' +
        (meta.author ? '<dc:creator>' + esc(meta.author) + '</dc:creator>' : '') +
        '<dc:language>' + esc(meta.lang) + '</dc:language>' +
        (meta.description ? '<dc:description>' + esc(meta.description) + '</dc:description>' : '') +
        (meta.subjects || []).map(function (subject) { return '<dc:subject>' + esc(subject) + '</dc:subject>'; }).join('') +
        (meta.date ? '<dc:date>' + esc(meta.date) + '</dc:date>' : '') +
        (meta.version ? '<meta property="schema:version" content="' + esc(meta.version) + '"/>' : '') +
        (cover ? '<meta name="cover" content="cover-image"/>' : '') +
        '<meta property="dcterms:modified">' + new Date().toISOString().replace(/\.\d+Z$/, 'Z') + '</meta>';
      files.push({
        name: 'OEBPS/content.opf',
        data: utf8('<?xml version="1.0" encoding="UTF-8"?>' +
          '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id" xml:lang="' +
          esc(meta.lang) + '"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/">' + metadata + '</metadata>' +
          '<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>' +
          '<item id="css" href="style.css" media-type="text/css"/>' + manifest.join('') + '</manifest>' +
          '<spine>' + spine.join('') + '</spine></package>')
      });
      lastSkipped = state.skipped;
      return zipStore(files);
    });
  }

  /* ---------- ODT ---------- */

  function odtContent(meta, root) {
    odtImageSeq = 0;
    return '<?xml version="1.0" encoding="UTF-8"?>' +
      '<office:document-content ' +
      'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" ' +
      'xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" ' +
      'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" ' +
      'xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" ' +
      'xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" ' +
      'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" ' +
      'xmlns:xlink="http://www.w3.org/1999/xlink" ' +
      'xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" ' +
      'office:version="1.2"><office:body><office:text>' +
      odtBlocks(root.childNodes) +
      '</office:text></office:body></office:document-content>';
  }

  function odtStyles() {
    return '<?xml version="1.0" encoding="UTF-8"?>' +
      '<office:document-styles ' +
      'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" ' +
      'xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" ' +
      'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" ' +
      'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" ' +
      'office:version="1.2"><office:styles>' +
      '<style:style style:name="Standard" style:family="paragraph" style:class="text"/>' +
      '<style:style style:name="Quote" style:family="paragraph" style:parent-style-name="Standard">' +
      '<style:paragraph-properties fo:margin-left="0.5cm" fo:margin-right="0.5cm"/></style:style>' +
      '<style:style style:name="Preformatted" style:family="paragraph" style:parent-style-name="Standard">' +
      '<style:text-properties style:font-name="monospace" fo:font-family="monospace"/></style:style>' +
      '<style:style style:name="Heading_20_1" style:family="paragraph"><style:text-properties fo:font-size="160%" fo:font-weight="bold"/></style:style>' +
      '<style:style style:name="Heading_20_2" style:family="paragraph"><style:text-properties fo:font-size="140%" fo:font-weight="bold"/></style:style>' +
      '<style:style style:name="Heading_20_3" style:family="paragraph"><style:text-properties fo:font-size="120%" fo:font-weight="bold"/></style:style>' +
      '<style:style style:name="Heading_20_4" style:family="paragraph"><style:text-properties fo:font-weight="bold"/></style:style>' +
      '<style:style style:name="Heading_20_5" style:family="paragraph"><style:text-properties fo:font-weight="bold"/></style:style>' +
      '<style:style style:name="Heading_20_6" style:family="paragraph"><style:text-properties fo:font-weight="bold"/></style:style>' +
      '<style:style style:name="Strong" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>' +
      '<style:style style:name="Emphasis" style:family="text"><style:text-properties fo:font-style="italic"/></style:style>' +
      '<style:style style:name="Underline" style:family="text"><style:text-properties style:text-underline-style="solid"/></style:style>' +
      '<style:style style:name="Strike" style:family="text"><style:text-properties style:text-line-through-style="solid"/></style:style>' +
      '<style:style style:name="Code" style:family="text"><style:text-properties style:font-name="monospace"/></style:style>' +
      '<style:style style:name="Superscript" style:family="text"><style:text-properties style:text-position="super 58%"/></style:style>' +
      '<style:style style:name="Subscript" style:family="text"><style:text-properties style:text-position="sub 58%"/></style:style>' +
      '</office:styles></office:document-styles>';
  }

  function odtMeta(meta) {
    return '<?xml version="1.0" encoding="UTF-8"?>' +
      '<office:document-meta ' +
      'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" ' +
      'xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" ' +
      'xmlns:dc="http://purl.org/dc/elements/1.1/" office:version="1.2"><office:meta>' +
      '<dc:title>' + esc(meta.title) + '</dc:title>' +
      (meta.author ? '<meta:initial-creator>' + esc(meta.author) + '</meta:initial-creator>' : '') +
      (meta.description ? '<dc:description>' + esc(meta.description) + '</dc:description>' : '') +
      (meta.subjects || []).map(function (subject) { return '<dc:subject>' + esc(subject) + '</dc:subject>'; }).join('') +
      (meta.subjects || []).map(function (subject) { return '<meta:keyword>' + esc(subject) + '</meta:keyword>'; }).join('') +
      (meta.identifier ? '<meta:user-defined meta:name="Identifier">' + esc(meta.identifier) +
        '</meta:user-defined>' : '') +
      '<dc:date>' + esc(meta.date || new Date().toISOString()) + '</dc:date>' +
      (meta.version ? '<meta:user-defined meta:name="Version">' + esc(meta.version) +
        '</meta:user-defined>' : '') +
      '</office:meta></office:document-meta>';
  }

  function odtManifest(images) {
    var out = '<?xml version="1.0" encoding="UTF-8"?>' +
      '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">' +
      '<manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/>' +
      '<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>' +
      '<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>' +
      '<manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>';
    var i;
    for (i = 0; i < images.length; i++) {
      out += '<manifest:file-entry manifest:full-path="Pictures/' + images[i].name +
        '" manifest:media-type="' + esc(images[i].mime) + '"/>';
    }
    return out + '</manifest:manifest>';
  }

  /* ---------- the plugin ---------- */

  var lastSkipped = 0, lastCoverSkipped = false;

  AuroraDocs.registerPlugin({
    name: 'ebook-export',
    displayName: 'EPUB / ODT export',
    strings: strings,

    init: function (ed, options) {
      var opts = Object.assign({
        title: null, author: '', lang: 'en', styles: '', cover: null,
        description: null, identifier: null, subjects: null, chapterLevel: 1, tocDepth: 1
      }, options || {});
      var t = function (key, vars) { return ed.t(key, vars); };

      /** The stored properties table, or an empty object when that plugin is absent or empty. */
      function properties() {
        var api = ed.getPlugin && ed.getPlugin('document-properties');
        var values = api && typeof api.values === 'function' ? api.values() : null;
        return values && typeof values === 'object' ? values : {};
      }

      function contentMeta() {
        var raw = ed.getData ? ed.getData('cms.meta') : null;
        if (!raw || typeof raw !== 'object') return {};
        function text(value, max) { return String(value == null ? '' : value).trim().slice(0, max); }
        function httpUrl(value) {
          var url = text(value, 500);
          if (!url) return '';
          try {
            var parsed = new URL(url);
            return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? url : '';
          } catch (err) { return ''; }
        }
        function imageUrl(value) {
          var url = text(value, 500);
          if (!url) return '';
          if (/^data:image\/(?:png|jpe?g|gif|webp);base64,/i.test(url)) return url;
          return httpUrl(url);
        }
        return {
          slug: text(raw.slug, 200).toLowerCase(), excerpt: text(raw.excerpt, 500),
          canonical: httpUrl(raw.canonical), socialImage: imageUrl(raw.socialImage), tags: subjectList(raw.tags)
        };
      }

      function subjectList(value) {
        var list = Array.isArray(value) ? value : String(value == null ? '' : value).split(',');
        var out = [], seen = {};
        list.forEach(function (item) {
          var text = String(item == null ? '' : item).trim().slice(0, 64);
          var key = text.toLowerCase();
          if (text && !seen[key] && out.length < 50) { seen[key] = true; out.push(text); }
        });
        return out;
      }

      function metadata() {
        var root = parseRoot(ed.getHTML());
        var props = properties();
        var cms = contentMeta();
        var title = String(opts.title || '').trim() || String(props.title || '').trim() ||
          firstHeading(root) || String(document.title || '').trim() || cms.slug || 'Document';
        var lang = langTag(opts.lang || ed.options.lang || document.documentElement.getAttribute('lang'));
        var subjects = opts.subjects != null ? subjectList(opts.subjects) : subjectList(cms.tags);
        return {
          title: title,
          author: String(opts.author || '').trim() || String(props.author || '').trim(),
          date: String(props.date || '').trim(),
          version: String(props.version || '').trim(),
          lang: lang,
          styles: String(opts.styles || ''),
          cover: String(props.cover || '').trim() || String(opts.cover || '').trim() || cms.socialImage,
          description: String(opts.description == null ? '' : opts.description).trim().slice(0, 1000) || cms.excerpt,
          identifier: String(opts.identifier == null ? '' : opts.identifier).trim().slice(0, 500) || cms.canonical,
          subjects: subjects,
          chapterLevel: clampLevel(opts.chapterLevel, 1),
          tocDepth: clampLevel(opts.tocDepth, 1)
        };
      }

      function build(kind, meta) {
        meta = meta || metadata();
        var root = parseRoot(ed.getHTML());
        if (!hasContent(root)) return Promise.reject(new Error(t('ebookNoContent')));
        lastSkipped = 0;
        lastCoverSkipped = false;
        if (kind === 'odt') {
          var images = [], state = { skipped: 0 };
          return prepareImages(root, 'Pictures/', images, state).then(function () {
            var files = [
              { name: 'mimetype', data: utf8('application/vnd.oasis.opendocument.text') },
              { name: 'META-INF/manifest.xml', data: utf8(odtManifest(images)) },
              { name: 'content.xml', data: utf8(odtContent(meta, root)) },
              { name: 'styles.xml', data: utf8(odtStyles()) },
              { name: 'meta.xml', data: utf8(odtMeta(meta)) }
            ];
            var i;
            for (i = 0; i < images.length; i++) {
              files.push({ name: 'Pictures/' + images[i].name, data: images[i].data });
            }
            lastSkipped = state.skipped;
            return zipStore(files);
          });
        }
        return buildEpub(meta, root, t);
      }

      function save(kind) {
        if (kind !== 'odt') kind = 'epub';
        var meta = metadata();
        ed.notify(t('ebookWorking'), 'info', 1500);
        return build(kind, meta).then(function (bytes) {
          var mime = kind === 'odt'
            ? 'application/vnd.oasis.opendocument.text'
            : 'application/epub+zip';
          var name = slug(meta.title) + '.' + (kind === 'odt' ? 'odt' : 'epub');
          var url = URL.createObjectURL(new Blob([bytes], { type: mime }));
          var link = document.createElement('a');
          link.href = url;
          link.download = name;
          document.body.appendChild(link);
          link.click();
          if (link.parentNode) link.parentNode.removeChild(link);
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          ed.notify(t('ebookDone'), 'ok', 2000);
          if (lastSkipped) ed.notify(t('ebookImagesSkipped', { count: lastSkipped }), 'info', 5000);
          if (lastCoverSkipped) ed.notify(t('ebookCoverSkipped'), 'info', 5000);
          return bytes;
        }).catch(function (err) {
          ed.notify(t('ebookFailed', { message: err && err.message || String(err) }), 'error', 6000);
          return null;
        });
      }

      /**
       * What a reader would trip over: a picture with no words, a broken picture, a skipped
       * heading level and a link that is not a web page, an email address or a phone number.
       * Each item names the place, so the author can fix it before the file leaves the page.
       */
      function qa() {
        var root = parseRoot(ed.getHTML());
        var out = [];
        if (!hasContent(root)) {
          out.push({ kind: 'empty', text: '', message: t('ebookNoContent') });
          return out;
        }
        var images = root.querySelectorAll('img'), i;
        for (i = 0; i < images.length; i++) {
          var alt = String(images[i].getAttribute('alt') || '').trim();
          if (!images[i].getAttribute('src')) {
            out.push({ kind: 'src', text: '', message: t('ebookQaSrc', { n: i + 1 }) });
          } else if (!alt) {
            out.push({ kind: 'alt', text: '', message: t('ebookQaAlt', { n: i + 1 }) });
          }
        }
        var blocks = Array.prototype.slice.call(root.querySelectorAll('h1, h2, h3, h4, h5, h6'));
        var last = 0;
        for (i = 0; i < blocks.length; i++) {
          var level = Number(blocks[i].nodeName.charAt(1));
          if (last && level > last + 1) {
            out.push({
              kind: 'heading', text: textOf(blocks[i]),
              message: t('ebookQaHeading', { from: 'h' + last, to: 'h' + level })
            });
          }
          last = level;
        }
        var links = root.querySelectorAll('a');
        for (i = 0; i < links.length; i++) {
          var href = String(links[i].getAttribute('href') || '').trim();
          if (!href || /^(?:https?:|mailto:|tel:|#)/i.test(href)) continue;
          out.push({ kind: 'link', text: textOf(links[i]), message: t('ebookQaLink') });
        }
        return out;
      }

      ed.registerModal('ebook-qa', function (dlg) {
        var kit = AuroraDocs.dialog;
        var list = qa();
        if (!list.length) {
          dlg.body.appendChild(AuroraDocs.make('p', { text: t('ebookQaClean') }));
        } else {
          var ul = document.createElement('ul');
          ul.className = 'ad-ebook-qa';
          list.forEach(function (item) {
            var li = document.createElement('li');
            li.textContent = item.message + (item.text ? ' (' + item.text + ')' : '');
            ul.appendChild(li);
          });
          dlg.body.appendChild(ul);
        }
        var epub = kit.button('primary', t('ebookContinueEpub'));
        epub.addEventListener('click', function () { dlg.close(); save('epub'); });
        dlg.foot.appendChild(epub);
        var odt = kit.button('secondary', t('ebookContinueOdt'));
        odt.addEventListener('click', function () { dlg.close(); save('odt'); });
        dlg.foot.appendChild(odt);
        var cancel = kit.button('secondary', t('cancel'));
        cancel.addEventListener('click', dlg.close);
        dlg.foot.appendChild(cancel);
      });

      ed.addCommand({
        name: 'exportCheck', group: 'file', type: 'button', label: 'ebookCheck', icon: 'ebook-export',
        run: function () { ed.openModal('ebook-qa', { title: 'ebookCheck' }); }
      });

      ed.addCommand({
        name: 'exportEpub', group: 'file', type: 'button', label: 'ebookEpub', icon: 'ebook-export',
        run: function () { save('epub'); }
      });
      ed.addCommand({
        name: 'exportOdt', group: 'file', type: 'button', label: 'ebookOdt', icon: 'ebook-export',
        run: function () { save('odt'); }
      });

      return {
        buildEpub: function () { return build('epub'); },
        buildOdt: function () { return build('odt'); },
        download: save,
        qa: qa
      };
    },

    destroy: function () { /* no page-level listeners */ }
  });
})(window.AuroraDocs);
