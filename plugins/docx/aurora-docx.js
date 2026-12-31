/* Plugin: Word .docx import and export.
 *
 * Reads the Open Packaging Convention ZIP directly and converts the WordprocessingML
 * document to sanitised editor HTML. Export writes a small but valid OOXML package with
 * headings, lists, tables, links and embedded images. No external library is used.
 *
 * API (editor.getPlugin('docx')):
 *   importBuffer(arrayBuffer)  replaces the document with the .docx content
 *   importFile(file)           reads and imports a File
 *   exportBuffer()             resolves with a Uint8Array .docx package
 *   exportFile(name)           downloads the current document as .docx
 *
 * Export page setup follows the `printLayout` editor data written by the print-layout plugin,
 * or the core `print` option when no layout is stored. A4, Letter, Legal, A5, landscape and CSS
 * dimension pairs become Word page size; margin strings/objects become Word margins. An optional
 * `exportBuffer({ pageSetup })` object can add mirror margins or a gutter. Header and footer
 * blocks from an imported .docx win for the default page; the layout's running header/footer and
 * first/even overrides fill in when those blocks are absent.
 */
(function (AuroraDocs) {
  'use strict';

  var W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  var R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

  var strings = {
    en: {
      docx: 'Word document', docxImport: 'Import .docx…', docxExport: 'Export .docx', docxPdf: 'Print preview',
      docxImportFailed: 'Could not read that Word document', docxExportFailed: 'Could not export the Word document',
      docxReplace: 'Importing replaces the current document.', docxImported: 'Word document imported',
      docxA11yBlocked: 'Export stopped: fix these accessibility problems first',
      docxA11yIssues: 'The document has accessibility problems', docxExportAnyway: 'Export anyway'
    },
    de: {
      docx: 'Word-Dokument', docxImport: '.docx importieren…', docxExport: '.docx exportieren', docxPdf: 'Druckvorschau',
      docxImportFailed: 'Das Word-Dokument konnte nicht gelesen werden', docxExportFailed: 'Das Word-Dokument konnte nicht exportiert werden',
      docxReplace: 'Der Import ersetzt das aktuelle Dokument.', docxImported: 'Word-Dokument importiert',
      docxA11yBlocked: 'Export gestoppt: Beheben Sie zuerst diese Barrierefreiheitsprobleme',
      docxA11yIssues: 'Das Dokument hat Barrierefreiheitsprobleme', docxExportAnyway: 'Trotzdem exportieren'
    }
  };

  var enc = new TextEncoder();
  var dec = new TextDecoder('utf-8');
  // A .docx is an untrusted archive. These caps stop a tiny upload from expanding into a
  // memory or CPU denial of service before any XML is parsed.
  var LIMITS = { files: 512, entry: 32 * 1024 * 1024, total: 64 * 1024 * 1024, ratio: 1000 };

  function bytes(text) { return enc.encode(text); }
  function textOf(b) { return dec.decode(b); }
  function escapeHtml(s) { return AuroraDocs.escapeText(s); }
  function escapeXml(s) { return AuroraDocs.escapeText(s); }

  /* ---------- ZIP (stored write, stored/deflate read) ---------- */

  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(data) {
    var c = 0xffffffff;
    for (var i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function dosTime() {
    var d = new Date();
    var time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    var date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    return { time: time, date: date };
  }

  function zip(files) {
    var chunks = [], central = [], offset = 0, stamp = dosTime();
    files.forEach(function (file) {
      var name = bytes(file.name), data = file.data instanceof Uint8Array ? file.data : bytes(file.data);
      var crc = crc32(data);
      var local = new Uint8Array(30 + name.length);
      var lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true); lv.setUint16(10, stamp.time, true); lv.setUint16(12, stamp.date, true);
      lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true);
      lv.setUint16(26, name.length, true); lv.setUint16(28, 0, true);
      local.set(name, 30);
      chunks.push(local, data);
      var cen = new Uint8Array(46 + name.length);
      var cv = new DataView(cen.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true); cv.setUint16(12, stamp.time, true); cv.setUint16(14, stamp.date, true);
      cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true); cv.setUint16(30, 0, true); cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true); cv.setUint16(36, 0, true); cv.setUint32(38, 0, true); cv.setUint32(42, offset, true);
      cen.set(name, 46);
      central.push(cen);
      offset += local.length + data.length;
    });
    var centralSize = central.reduce(function (n, c) { return n + c.length; }, 0);
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true);
    var total = offset + centralSize + 22;
    var out = new Uint8Array(total);
    var at = 0;
    chunks.forEach(function (c) { out.set(c, at); at += c.length; });
    central.forEach(function (c) { out.set(c, at); at += c.length; });
    out.set(end, at);
    return out;
  }

  function inflateRaw(data) {
    if (typeof DecompressionStream !== 'function') return Promise.reject(new Error('This browser cannot decompress .docx files'));
    return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()
      .then(function (b) { return new Uint8Array(b); });
  }

  function unzip(buffer) {
    var data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    var view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    var eocd = -1;
    for (var i = data.length - 22; i >= Math.max(0, data.length - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) return Promise.reject(new Error('Not a .docx zip package'));
    var count = view.getUint16(eocd + 10, true), cd = view.getUint32(eocd + 16, true);
    if (count > LIMITS.files) return Promise.reject(new Error('The .docx has too many files'));
    var files = {}, pending = [], expanded = 0;
    for (var n = 0; n < count; n++) {
      if (view.getUint32(cd, true) !== 0x02014b50) break;
      var method = view.getUint16(cd + 10, true);
      var compSize = view.getUint32(cd + 20, true);
      var rawSize = view.getUint32(cd + 24, true);
      var nameLen = view.getUint16(cd + 28, true), extraLen = view.getUint16(cd + 30, true), commentLen = view.getUint16(cd + 32, true);
      var local = view.getUint32(cd + 42, true);
      var name = textOf(data.slice(cd + 46, cd + 46 + nameLen));
      if (!name || name.charAt(0) === '/' || /(^|\/)\.\.(\/|$)/.test(name)) return Promise.reject(new Error('The .docx contains an unsafe path'));
      expanded += rawSize;
      if (rawSize > LIMITS.entry || expanded > LIMITS.total || (compSize && rawSize / compSize > LIMITS.ratio)) {
        return Promise.reject(new Error('The .docx expands beyond the safe import limit'));
      }
      var localName = view.getUint16(local + 26, true), localExtra = view.getUint16(local + 28, true);
      var start = local + 30 + localName + localExtra;
      var payload = data.slice(start, start + compSize);
      if (method === 0) files[name] = payload;
      else if (method === 8) pending.push(inflateRaw(payload).then(function (nm) { return function (raw) { files[nm] = raw; }; }(name)));
      else return Promise.reject(new Error('Unsupported .docx compression'));
      cd += 46 + nameLen + extraLen + commentLen;
    }
    return Promise.all(pending).then(function () { return files; });
  }

  /* ---------- XML helpers ---------- */

  function parseXml(text) {
    var doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('Invalid XML in .docx');
    return doc;
  }

  function kids(node, name) {
    var out = [];
    if (!node) return out;
    Array.prototype.forEach.call(node.childNodes, function (n) {
      if (n.nodeType === 1 && n.localName === name) out.push(n);
    });
    return out;
  }

  function first(node, name) { return kids(node, name)[0] || null; }

  function all(node, name) {
    return node ? Array.prototype.slice.call(node.getElementsByTagNameNS('*', name)) : [];
  }

  function attr(node, name) {
    if (!node) return null;
    for (var i = 0; i < node.attributes.length; i++) if (node.attributes[i].localName === name) return node.attributes[i].value;
    return null;
  }

  function relsOf(files, path) {
    var raw = files[path];
    var map = {};
    if (!raw) return map;
    var doc;
    try { doc = parseXml(textOf(raw)); } catch (e) { return map; }
    all(doc, 'Relationship').forEach(function (rel) {
      map[attr(rel, 'Id')] = { target: attr(rel, 'Target'), type: attr(rel, 'Type'), external: attr(rel, 'TargetMode') === 'External' };
    });
    return map;
  }

  function resolvePath(base, target) {
    if (!target) return '';
    if (target.charAt(0) === '/') return target.slice(1);
    var parts = (base + '/' + target).split('/'), out = [];
    parts.forEach(function (p) {
      if (!p || p === '.') return;
      if (p === '..') out.pop(); else out.push(p);
    });
    return out.join('/');
  }

  function mimeFor(path) {
    var ext = String(path).split('.').pop().toLowerCase();
    return { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' }[ext] || 'application/octet-stream';
  }

  function toBase64(bytesIn) {
    var s = '';
    for (var i = 0; i < bytesIn.length; i += 0x8000) s += String.fromCharCode.apply(null, bytesIn.subarray(i, i + 0x8000));
    return btoa(s);
  }

  function dataUrl(bytesIn, mime) { return 'data:' + mime + ';base64,' + toBase64(bytesIn); }

  function fromDataUrl(url) {
    var m = /^data:([^;,]+)?(;base64)?,(.*)$/i.exec(url || '');
    if (!m) return null;
    var mime = m[1] || 'application/octet-stream';
    var binary = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
    var out = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return { bytes: out, mime: mime };
  }

  /* ---------- numbering ---------- */

  function numberingMap(files) {
    var out = { types: {} };
    var raw = files['word/numbering.xml'];
    if (!raw) return out;
    var doc;
    try { doc = parseXml(textOf(raw)); } catch (e) { return out; }
    var abstracts = {};
    all(doc, 'abstractNum').forEach(function (a) {
      var id = attr(a, 'abstractNumId'), levels = {};
      kids(a, 'lvl').forEach(function (l) {
        var ilvl = attr(l, 'ilvl') || '0';
        var fmt = first(l, 'numFmt'), start = first(l, 'start');
        levels[ilvl] = {
          fmt: fmt ? attr(fmt, 'val') : 'decimal',
          start: start ? parseInt(attr(start, 'val'), 10) || 1 : 1
        };
      });
      abstracts[id] = levels;
    });
    all(doc, 'num').forEach(function (n) {
      var id = attr(n, 'numId'), a = first(n, 'abstractNumId');
      if (!a) return;
      var levels = abstracts[attr(a, 'val')] || {};
      // A numbering instance may override the start of any level.
      kids(n, 'lvlOverride').forEach(function (o) {
        var ilvl = attr(o, 'ilvl') || '0', st = first(o, 'startOverride');
        if (st) {
          levels[ilvl] = Object.assign({ fmt: 'decimal', start: 1 }, levels[ilvl] || {}, { start: parseInt(attr(st, 'val'), 10) || 1 });
        }
      });
      out.types[id] = levels;
    });
    return out;
  }

  /* ---------- comments and footnotes ---------- */

  var NOTE_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

  /** Plain text of a note part, in document order, keyed by its w:id. */
  function noteTextMap(files, part, tag) {
    var out = {};
    var raw = files[part];
    if (!raw) return out;
    var doc;
    try { doc = parseXml(textOf(raw)); } catch (e) { return out; }
    all(doc, tag).forEach(function (note) {
      var id = attr(note, 'id');
      if (!id || id === '-1' || id === '0') return;
      var pieces = [];
      all(note, 't').forEach(function (t) { pieces.push(t.textContent); });
      all(note, 'delText').forEach(function (t) { pieces.push(t.textContent); });
      var text = pieces.join(' ').replace(/\s+/g, ' ').trim();
      if (text) out[id] = { text: text, author: attr(note, 'author') || '' };
    });
    return out;
  }

  /* ---------- DOCX to HTML ---------- */

  function headingTag(style) {
    var s = String(style || '');
    var m = /^Heading\s*([1-6])$/i.exec(s) || /^Heading([1-6])$/i.exec(s);
    if (m) return 'h' + m[1];
    if (/^Title$/i.test(s)) return 'h1';
    if (/^Subtitle$/i.test(s)) return 'h2';
    return 'p';
  }

  function has(rPr, name) {
    var el = first(rPr, name);
    if (!el) return false;
    var v = attr(el, 'val');
    return v !== '0' && v !== 'false';
  }

  function runHtml(run, ctx) {
    var rPr = first(run, 'rPr');
    var out = '';
    kids(run, 't').forEach(function (t) { out += escapeHtml(t.textContent); });
    kids(run, 'delText').forEach(function (t) { out += escapeHtml(t.textContent); });
    kids(run, 'tab').forEach(function () { out += '\t'; });
    kids(run, 'br').forEach(function (b) { if (attr(b, 'type') !== 'page') out += '<br>'; });
    kids(run, 'footnoteReference').forEach(function (ref) {
      var id = attr(ref, 'id');
      var note = id && ctx.footnotes ? ctx.footnotes[id] : null;
      var n = ctx.noteOrder.length + 1;
      ctx.noteOrder.push({ id: id, n: n, text: note ? note.text : '' });
      if (ctx.report) ctx.report.footnotes += 1;
      out += '<sup class="footnote-ref"><a href="#fn-' + n + '" id="fnref-' + n + '" data-note="' +
        escapeHtml(note ? note.text : '') + '">' + n + '</a></sup>';
    });
    kids(run, 'cr').forEach(function () { out += '<br>'; });
    kids(run, 'drawing').forEach(function (d) { out += imageHtml(d, ctx); });
    kids(run, 'pict').forEach(function (d) { out += imageHtml(d, ctx); });
    kids(run, 'oMath').forEach(function (m) { out += mathHtml(m, ctx); });
    if (!out) return '';
    if (has(rPr, 'b')) out = '<strong>' + out + '</strong>';
    if (has(rPr, 'i')) out = '<em>' + out + '</em>';
    if (has(rPr, 'u')) out = '<u>' + out + '</u>';
    if (has(rPr, 'strike') || has(rPr, 'dstrike')) out = '<s>' + out + '</s>';
    var vert = first(rPr, 'vertAlign');
    if (vert && attr(vert, 'val') === 'superscript') out = '<sup>' + out + '</sup>';
    if (vert && attr(vert, 'val') === 'subscript') out = '<sub>' + out + '</sub>';
    var colour = first(rPr, 'color'), size = first(rPr, 'sz'), fonts = first(rPr, 'rFonts');
    var style = '';
    if (colour && attr(colour, 'val') && attr(colour, 'val') !== 'auto') style += 'color:#' + attr(colour, 'val') + ';';
    if (size && attr(size, 'val')) style += 'font-size:' + (parseInt(attr(size, 'val'), 10) / 2) + 'pt;';
    if (fonts && attr(fonts, 'ascii')) style += 'font-family:' + attr(fonts, 'ascii') + ';';
    if (style) out = '<span style="' + style + '">' + out + '</span>';
    return out;
  }

  function imageHtml(node, ctx) {
    if (ctx.report) ctx.report.images += 1;
    var blip = all(node, 'blip')[0];
    if (!blip) return '';
    var id = attr(blip, 'embed') || attr(blip, 'link');
    var rel = ctx.rels[id];
    if (!rel) return '';
    var path = rel.external ? null : resolvePath('word', rel.target);
    var raw = path && ctx.files[path];
    var src = raw ? dataUrl(raw, mimeFor(path)) : rel.target;
    var extent = all(node, 'extent')[0];
    var w = extent ? Math.max(1, Math.round(parseInt(attr(extent, 'cx'), 10) / 9525)) : 0;
    var h = extent ? Math.max(1, Math.round(parseInt(attr(extent, 'cy'), 10) / 9525)) : 0;
    var docPr = all(node, 'docPr')[0];
    var alt = docPr ? attr(docPr, 'descr') || attr(docPr, 'title') || '' : '';
    return '<img src="' + escapeHtml(src) + '" alt="' + escapeHtml(alt) + '"' + (w ? ' width="' + w + '"' : '') + (h ? ' height="' + h + '"' : '') + '>';
  }

  /** Word equation → editable maths, through the maths plugin when it is loaded. */
  function mathHtml(node, ctx) {
    var maths = window.AuroraDocs && window.AuroraDocs.math;
    var tex = maths ? maths.fromOmml(node) : all(node, 't').map(function (x) { return x.textContent; }).join('');
    if (!tex) return '';
    if (ctx.report) ctx.report.equations = (ctx.report.equations || 0) + 1;
    return '<span class="math" title="' + escapeHtml(tex) + '">' + (maths ? maths.render(tex) : escapeHtml(tex)) + '</span>';
  }

  function inlineHtml(node, ctx) {
    var out = '';
    Array.prototype.forEach.call(node.childNodes, function (n) {
      if (n.nodeType !== 1) return;
      if (n.localName === 'r') out += runHtml(n, ctx);
      else if (n.localName === 'hyperlink') {
        var rel = ctx.rels[attr(n, 'id')];
        var link = rel ? '<a href="' + escapeHtml(rel.target) + '">' + inlineHtml(n, ctx) + '</a>' : inlineHtml(n, ctx);
        out += link;
      } else if (n.localName === 'oMath' || n.localName === 'oMathPara') {
        // In OOXML an equation is a child of the paragraph, not of a run.
        out += mathHtml(n, ctx);
      } else if (n.localName === 'commentRangeStart') {
        var note = ctx.comments ? ctx.comments[attr(n, 'id')] : null;
        if (ctx.report) ctx.report.comments += 1;
        out += '<span class="docx-comment" title="' + escapeHtml(note ? note.text : '') + '">';
      } else if (n.localName === 'commentRangeEnd') {
        out += '</span>';
      } else if (n.localName === 'ins') {
        var insAuthor = attr(n, 'author');
        out += '<ins class="docx-ins"' + (insAuthor ? ' title="' + escapeHtml(insAuthor) + '"' : '') + '>' + inlineHtml(n, ctx) + '</ins>';
      } else if (n.localName === 'del') {
        var delAuthor = attr(n, 'author');
        out += '<del class="docx-del"' + (delAuthor ? ' title="' + escapeHtml(delAuthor) + '"' : '') + '>' + inlineHtml(n, ctx) + '</del>';
      } else if (n.localName === 'smartTag' || n.localName === 'sdt' || n.localName === 'sdtContent') {
        out += inlineHtml(n, ctx);
      }
    });
    return out;
  }

  function paragraphInfo(p, ctx) {
    var pPr = first(p, 'pPr');
    var style = first(pPr, 'pStyle');
    var numPr = first(pPr, 'numPr');
    var numId = numPr && first(numPr, 'numId') ? attr(first(numPr, 'numId'), 'val') : null;
    var ilvl = numPr && first(numPr, 'ilvl') ? parseInt(attr(first(numPr, 'ilvl'), 'val'), 10) || 0 : 0;
    var align = first(pPr, 'jc');
    var levels = ctx.numbering.types[numId] || {};
    var levelInfo = levels[String(ilvl)] || levels['0'] || { fmt: 'decimal', start: 1 };
    var pageBreak = all(p, 'br').some(function (b) { return attr(b, 'type') === 'page'; });
    return {
      tag: headingTag(style ? attr(style, 'val') : ''),
      html: inlineHtml(p, ctx),
      numId: numId,
      level: ilvl,
      fmt: levelInfo.fmt,
      start: levelInfo.start,
      pageBreak: pageBreak,
      align: align ? attr(align, 'val') : null
    };
  }

  function listTagFor(fmt) { return /bullet/i.test(fmt) ? 'ul' : 'ol'; }

  /** OOXML number formats that have an HTML list equivalent. */
  var LIST_TYPES = { lowerLetter: 'a', upperLetter: 'A', lowerRoman: 'i', upperRoman: 'I' };

  function blocksHtml(elements, ctx) {
    var host = document.createElement('div');
    var stack = []; // { el, li, level, numId }
    function closeLists() { stack = []; }
    function newList(numId, level, info) {
      var parent = host;
      if (stack.length) {
        var top = stack[stack.length - 1];
        if (!top.li) { top.li = document.createElement('li'); top.el.appendChild(top.li); }
        parent = top.li;
      }
      var list = document.createElement(listTagFor(info.fmt));
      if (info.start > 1) list.setAttribute('start', String(info.start));
      if (LIST_TYPES[info.fmt]) list.setAttribute('type', LIST_TYPES[info.fmt]);
      parent.appendChild(list);
      stack.push({ el: list, li: null, level: level, numId: numId });
    }
    elements.forEach(function (el) {
      if (el.localName === 'sdt') { el = first(el, 'sdtContent') || el; }
      if (el.localName === 'p') {
        var info = paragraphInfo(el, ctx);
        if (info.numId) {
          if (ctx.report) ctx.report.lists += 1;
          var level = Math.max(0, Math.min(8, info.level));
          while (stack.length && stack.length - 1 > level) stack.pop();
          if (!stack.length || (level === 0 && stack[0].numId !== info.numId)) { closeLists(); newList(info.numId, 0, info); }
          while (stack.length <= level) newList(info.numId, stack.length, info);
          while (stack.length - 1 > level) stack.pop();
          var li = document.createElement('li');
          AuroraDocs.setHTML(li, info.html || '<br>');
          stack[level].li = li;
          stack[level].el.appendChild(li);
        } else {
          closeLists();
          if (ctx.report) { if (/^h[1-6]$/.test(info.tag)) ctx.report.headings += 1; else ctx.report.paragraphs += 1; }
          var p = document.createElement(info.tag);
          if (info.align) p.style.textAlign = info.align;
          AuroraDocs.setHTML(p, info.html || '<br>');
          host.appendChild(p);
        }
        if (info.pageBreak) {
          closeLists();
          host.appendChild(document.createElement('hr')).className = 'page-break';
        }
      } else if (el.localName === 'tbl') {
        closeLists();
        host.appendChild(tableHtml(el, ctx));
      }
    });
    return host.innerHTML;
  }

  function tableHtml(tbl, ctx) {
    if (ctx.report) ctx.report.tables += 1;
    var table = document.createElement('table');
    var body = document.createElement('tbody');
    table.appendChild(body);
    kids(tbl, 'tr').forEach(function (tr) {
      var row = document.createElement('tr');
      var header = !!first(first(tr, 'trPr'), 'tblHeader');
      kids(tr, 'tc').forEach(function (tc) {
        var cell = document.createElement(header ? 'th' : 'td');
        var span = first(first(tc, 'tcPr'), 'gridSpan');
        if (span) cell.colSpan = parseInt(attr(span, 'val'), 10) || 1;
        var blocks = [];
        Array.prototype.forEach.call(tc.childNodes, function (n) {
          if (n.nodeType === 1 && (n.localName === 'p' || n.localName === 'tbl')) blocks.push(n);
        });
        AuroraDocs.setHTML(cell, blocks.length ? blocksHtml(blocks, ctx) : '<br>');
        row.appendChild(cell);
      });
      body.appendChild(row);
    });
    return table;
  }

  /** Imports header (or footer) parts as a labelled, editable block before or after the body. */
  function pagePartHtml(ctx, kind) {
    var rels = ctx.rels || {}, html = '', seen = 0;
    Object.keys(rels).forEach(function (id) {
      var rel = rels[id];
      if (!rel || !rel.type || rel.type.indexOf('/' + kind) !== rel.type.length - kind.length - 1) return;
      var path = rel.target && resolvePath('word', rel.target);
      var raw = path && ctx.files[path];
      if (!raw) return;
      var doc;
      try { doc = parseXml(textOf(raw)); } catch (e) { return; }
      // The part's root element is w:hdr / w:ftr, not w:header / w:footer.
      var root = all(doc, kind === 'header' ? 'hdr' : 'ftr')[0];
      if (!root) return;
      var blocks = [];
      Array.prototype.forEach.call(root.childNodes, function (n) {
        if (n.nodeType === 1 && (n.localName === 'p' || n.localName === 'tbl')) blocks.push(n);
      });
      if (!blocks.length) return;
      seen += 1;
      if (ctx.report) ctx.report[kind === 'header' ? 'headers' : 'footers'] = seen;
      html += '<div class="docx-' + kind + '">' + blocksHtml(blocks, ctx) + '</div>';
    });
    return { html: html, count: seen };
  }

  function docxToHtml(buffer) {
    return unzip(buffer).then(function (files) {
      var main = files['word/document.xml'];
      if (!main) throw new Error('The .docx has no document.xml');
      var doc = parseXml(textOf(main));
      var body = all(doc, 'body')[0];
      if (!body) throw new Error('The .docx has no body');
      var report = { headings: 0, paragraphs: 0, lists: 0, tables: 0, images: 0, footnotes: 0, comments: 0, headers: 0, footers: 0, dropped: [] };
      var ctx = {
        files: files,
        rels: relsOf(files, 'word/_rels/document.xml.rels'),
        numbering: numberingMap(files),
        footnotes: noteTextMap(files, 'word/footnotes.xml', 'footnote'),
        comments: noteTextMap(files, 'word/comments.xml', 'comment'),
        noteOrder: [],
        report: report
      };
      var elements = [];
      Array.prototype.forEach.call(body.childNodes, function (n) {
        if (n.nodeType === 1 && n.localName !== 'sectPr') elements.push(n);
      });
      // Headers and footers are page furniture, not body content: they import as a labelled block
      // at the start and end of the document, which is what a round trip can preserve and a writer
      // can edit. Other parts that cannot be represented are still reported as dropped.
      var parts = pagePartHtml(ctx, 'header');
      var foots = pagePartHtml(ctx, 'footer');
      var html = parts.html + blocksHtml(elements, ctx) + foots.html;
      if (ctx.noteOrder.length) {
        // The same section the footnotes plugin writes, so the plugin renumbers it in place and
        // the sanitiser keeps it for server render and saved HTML.
        html += '<section class="footnotes"><h2>' + escapeHtml('Notes') + '</h2><ol>' + ctx.noteOrder.map(function (note) {
          return '<li id="fn-' + note.n + '">' + escapeHtml(note.text) + '</li>';
        }).join('') + '</ol></section>';
      }
      if (files['word/endnotes.xml'] && !report.dropped.length) report.dropped.push('endnotes');
      return { html: html, report: report };
    });
  }

  /* ---------- HTML to DOCX ---------- */

  function propXml(style) {
    var x = '';
    if (style.bold) x += '<w:b/>';
    if (style.italic) x += '<w:i/>';
    if (style.underline) x += '<w:u w:val="single"/>';
    if (style.strike) x += '<w:strike/>';
    if (style.sub) x += '<w:vertAlign w:val="subscript"/>';
    if (style.sup) x += '<w:vertAlign w:val="superscript"/>';
    if (style.color) x += '<w:color w:val="' + style.color.replace('#', '') + '"/>';
    if (style.font) x += '<w:rFonts w:ascii="' + escapeXml(style.font) + '" w:hAnsi="' + escapeXml(style.font) + '"/>';
    if (style.size) x += '<w:sz w:val="' + Math.round(style.size * 2) + '"/><w:szCs w:val="' + Math.round(style.size * 2) + '"/>';
    return x ? '<w:rPr>' + x + '</w:rPr>' : '';
  }

  function runXml(text, style) {
    if (!text) return '';
    return '<w:r>' + propXml(style) + '<w:t xml:space="preserve">' + escapeXml(text) + '</w:t></w:r>';
  }

  function parseStyle(css) {
    var out = {};
    String(css || '').split(';').forEach(function (p) {
      var i = p.indexOf(':');
      if (i < 0) return;
      var k = p.slice(0, i).trim().toLowerCase(), v = p.slice(i + 1).trim();
      if (!v) return;
      if (k === 'color') out.color = v;
      else if (k === 'font-weight' && (v === 'bold' || parseInt(v, 10) >= 600)) out.bold = true;
      else if (k === 'font-style' && v === 'italic') out.italic = true;
      else if (k === 'text-decoration' && /underline/.test(v)) out.underline = true;
      else if (k === 'font-family') out.font = v.split(',')[0].replace(/["']/g, '').trim();
      else if (k === 'font-size') {
        var n = parseFloat(v);
        if (!isNaN(n)) out.size = /pt$/.test(v) ? n : n * 0.75;
      }
    });
    return out;
  }

  function mergeStyle(a, b) {
    var out = {};
    Object.keys(a || {}).forEach(function (k) { out[k] = a[k]; });
    Object.keys(b || {}).forEach(function (k) { out[k] = b[k]; });
    return out;
  }

  function inlineXml(node, ctx, style) {
    var out = '';
    Array.prototype.forEach.call(node.childNodes, function (n) {
      if (n.nodeType === 3) { out += runXml(n.nodeValue, style); return; }
      if (n.nodeType !== 1) return;
      var tag = n.nodeName;
      if (tag === 'BR') { out += '<w:r><w:br/></w:r>'; return; }
      if (tag === 'IMG') { out += imageXml(n, ctx); return; }
      if (tag === 'A') {
        var id = ctx.addLink(n.getAttribute('href') || '');
        out += '<w:hyperlink r:id="' + id + '">' + inlineXml(n, ctx, style) + '</w:hyperlink>';
        return;
      }
      // Footnote references become a real Word footnote, and its text travels in footnotes.xml.
      if (tag === 'SUP' && n.classList && n.classList.contains('footnote-ref')) {
        var ref = n.querySelector('a[data-note]');
        var noteText = ref ? (ref.getAttribute('data-note') || '') : n.textContent;
        var noteId = ctx.footnotes.length + 1;
        ctx.footnotes.push({ id: noteId, text: noteText });
        out += '<w:r><w:footnoteReference w:id="' + noteId + '"/></w:r>';
        return;
      }
      // An equation becomes real OMML, so Word shows an editable equation, not a picture.
      if (tag === 'SPAN' && n.classList && n.classList.contains('math')) {
        var tex = n.getAttribute('title') || n.textContent || '';
        var maths = window.AuroraDocs && window.AuroraDocs.math;
        out += maths ? maths.toOmml(tex) : '<m:oMath><m:r><m:t xml:space="preserve">' + escapeXml(tex) + '</m:t></m:r></m:oMath>';
        return;
      }
      // A comment anchor keeps its text, so Word opens the same note after a round trip.
      if (tag === 'SPAN' && n.classList && n.classList.contains('docx-comment')) {
        var cid = ++ctx.commentSeq;
        ctx.comments.push({ id: cid, text: n.getAttribute('title') || '' });
        out += '<w:commentRangeStart w:id="' + cid + '"/>' + inlineXml(n, ctx, style) +
          '<w:commentRangeEnd w:id="' + cid + '"/><w:r><w:commentReference w:id="' + cid + '"/></w:r>';
        return;
      }
      // Tracked changes keep their ins/del element and author.
      if (tag === 'INS' && n.classList && n.classList.contains('docx-ins')) {
        var insAuthor = n.getAttribute('title') || 'AuroraDocs';
        out += '<w:ins w:id="' + (++ctx.changeSeq) + '" w:author="' + escapeXml(insAuthor) + '" w:date="' + new Date().toISOString() + '">' + inlineXml(n, ctx, style) + '</w:ins>';
        return;
      }
      if (tag === 'DEL' && n.classList && n.classList.contains('docx-del')) {
        var delAuthor = n.getAttribute('title') || 'AuroraDocs';
        var inner = inlineXml(n, ctx, style).replace(/<w:t /g, '<w:delText ').replace(/<\/w:t>/g, '</w:delText>');
        out += '<w:del w:id="' + (++ctx.changeSeq) + '" w:author="' + escapeXml(delAuthor) + '" w:date="' + new Date().toISOString() + '">' + inner + '</w:del>';
        return;
      }
      var next = style;
      if (tag === 'STRONG' || tag === 'B') next = mergeStyle(style, { bold: true });
      else if (tag === 'EM' || tag === 'I') next = mergeStyle(style, { italic: true });
      else if (tag === 'U') next = mergeStyle(style, { underline: true });
      else if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') next = mergeStyle(style, { strike: true });
      else if (tag === 'SUB') next = mergeStyle(style, { sub: true });
      else if (tag === 'SUP') next = mergeStyle(style, { sup: true });
      else if (tag === 'UL' || tag === 'OL') return; // handled by the block walker
      else if (n.getAttribute('style')) next = mergeStyle(style, parseStyle(n.getAttribute('style')));
      out += inlineXml(n, ctx, next);
    });
    return out;
  }

  function alignXml(el) {
    var a = (el.style && el.style.textAlign) || el.getAttribute('align') || '';
    return a ? '<w:jc w:val="' + ({ left: 'left', right: 'right', center: 'center', justify: 'both' }[a] || a) + '"/>' : '';
  }

  function paragraphXml(el, ctx, style, numId, level) {
    var pPr = '<w:pPr>';
    if (style) pPr += '<w:pStyle w:val="' + style + '"/>';
    if (numId) pPr += '<w:numPr><w:ilvl w:val="' + Math.min(8, level || 0) + '"/><w:numId w:val="' + numId + '"/></w:numPr>';
    var jc = alignXml(el);
    if (jc) pPr += jc;
    pPr += '</w:pPr>';
    return '<w:p>' + pPr + inlineXml(el, ctx, {}) + '</w:p>';
  }

  function listFormat(list) {
    if (list.nodeName === 'UL') return 'bullet';
    var type = list.getAttribute('type') || '';
    return { a: 'lowerLetter', A: 'upperLetter', i: 'lowerRoman', I: 'upperRoman' }[type] || 'decimal';
  }

  /** One numbering instance per list kind and start value, so <ol start>/type survive Word. */
  function numberingId(list, ctx) {
    var fmt = listFormat(list);
    var start = parseInt(list.getAttribute('start') || '', 10) || 1;
    var key = fmt + ':' + start;
    if (!ctx.numberingIds[key]) {
      var id = ++ctx.numberingSeq;
      ctx.numberingIds[key] = id;
      ctx.numberingDefs.push({ id: id, fmt: fmt, start: start });
    }
    return ctx.numberingIds[key];
  }

  function listXml(list, ctx, level) {
    var numId = numberingId(list, ctx), out = '';
    Array.prototype.forEach.call(list.children, function (li) {
      if (li.nodeName !== 'LI') return;
      out += paragraphXml(li, ctx, null, numId, level || 0);
      Array.prototype.forEach.call(li.children, function (child) {
        if (child.nodeName === 'UL' || child.nodeName === 'OL') out += listXml(child, ctx, (level || 0) + 1);
      });
    });
    return out;
  }

  function tableXml(table, ctx) {
    var border = '<w:tblBorders><w:top w:val="single" w:sz="4" w:color="BFBFBF"/><w:left w:val="single" w:sz="4" w:color="BFBFBF"/><w:bottom w:val="single" w:sz="4" w:color="BFBFBF"/><w:right w:val="single" w:sz="4" w:color="BFBFBF"/><w:insideH w:val="single" w:sz="4" w:color="BFBFBF"/><w:insideV w:val="single" w:sz="4" w:color="BFBFBF"/></w:tblBorders>';
    var out = '<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/>' + border + '</w:tblPr>';
    Array.prototype.forEach.call(table.rows, function (row) {
      var header = row.parentNode && row.parentNode.nodeName === 'THEAD';
      out += '<w:tr>' + (header ? '<w:trPr><w:tblHeader/></w:trPr>' : '');
      Array.prototype.forEach.call(row.cells, function (cell) {
        out += '<w:tc><w:tcPr>';
        if (cell.colSpan > 1) out += '<w:gridSpan w:val="' + cell.colSpan + '"/>';
        out += '</w:tcPr>';
        var blocks = Array.prototype.filter.call(cell.children, function (c) { return /^(P|H[1-6]|UL|OL|BLOCKQUOTE|PRE|TABLE)$/.test(c.nodeName); });
        if (!blocks.length) out += paragraphXml(cell, ctx);
        else blocks.forEach(function (b) { out += blockXml(b, ctx); });
        out += '</w:tc>';
      });
      out += '</w:tr>';
    });
    return out + '</w:tbl>';
  }

  function blockXml(el, ctx) {
    if (el.nodeName === 'UL' || el.nodeName === 'OL') return listXml(el, ctx, 0);
    if (el.nodeName === 'TABLE') return tableXml(el, ctx);
    // A picture is one drawing in a paragraph; a figure adds its caption as its own paragraph so
    // Word does not run the two together, and the caption keeps the Caption style on a round trip.
    if (el.nodeName === 'PICTURE') return '<w:p>' + inlineXml(el, ctx, {}) + '</w:p>';
    if (el.nodeName === 'FIGURE') {
      var out = '';
      Array.prototype.forEach.call(el.children, function (child) {
        if (child.nodeName === 'FIGCAPTION') { out += paragraphXml(child, ctx, 'Caption'); return; }
        if (child.nodeName === 'IMG') { out += '<w:p>' + imageXml(child, ctx) + '</w:p>'; return; }
        if (child.nodeName === 'PICTURE') { out += '<w:p>' + inlineXml(child, ctx, {}) + '</w:p>'; return; }
        out += blockXml(child, ctx) || (child.textContent.trim() ? '<w:p>' + inlineXml(child, ctx, {}) + '</w:p>' : '');
      });
      return out;
    }
    if (el.nodeName === 'HR') {
      if (el.classList && el.classList.contains('page-break')) return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
      return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="auto"/></w:pBdr></w:pPr></w:p>';
    }
    if (/^(P|H[1-6]|BLOCKQUOTE|PRE|DIV|LI)$/.test(el.nodeName)) {
      var tag = el.nodeName;
      var style = null;
      if (/^H[1-6]$/.test(tag)) style = 'Heading' + tag.slice(1);
      else if (tag === 'BLOCKQUOTE') style = 'Quote';
      return paragraphXml(el, ctx, style);
    }
    return '';
  }

  function bodyXml(root, ctx) {
    var out = '';
    Array.prototype.forEach.call(root.childNodes, function (node) {
      if (node.nodeType === 3) { if (node.nodeValue.trim()) out += paragraphXml({ childNodes: [node], style: {}, getAttribute: function () { return null; } }, ctx, null); return; }
      if (node.nodeType !== 1) return;
      // Page furniture and the notes section are written to their own package parts.
      if (node.classList && (node.classList.contains('docx-header') || node.classList.contains('docx-footer') || node.classList.contains('footnotes'))) return;
      if (/^(UL|OL|TABLE|P|H[1-6]|BLOCKQUOTE|PRE|DIV|SECTION|ARTICLE|HEADER|FOOTER|HR|FIGURE|PICTURE)$/.test(node.nodeName)) out += blockXml(node, ctx);
      else if (node.textContent.trim()) out += '<w:p>' + inlineXml(node, ctx, {}) + '</w:p>';
    });
    return out;
  }

  var IMAGE_MIME_EXT = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg' };
  var MAX_IMAGE_BYTES = 8 * 1024 * 1024;
  function imageExt(mime) {
    return IMAGE_MIME_EXT[mime] || 'png';
  }
  function imageMime(value) {
    var mime = String(value || '').split(';')[0].trim().toLowerCase();
    return IMAGE_MIME_EXT[mime] ? mime : '';
  }

  function imageXml(img, ctx) {
    var item = ctx.imageMap[img.getAttribute('src') || ''];
    if (!item) return runXml(img.getAttribute('alt') || '', {});
    var w = parseInt(img.getAttribute('width') || '', 10) || 240;
    var h = parseInt(img.getAttribute('height') || '', 10) || 160;
    var cx = Math.round(w * 9525), cy = Math.round(h * 9525);
    // alt text goes into docPr/@descr, which is where Word stores the description screen
    // readers and PDF export use. Without it an exported document fails WCAG 1.1.1.
    var alt = img.getAttribute('alt') || '';
    var descr = alt ? ' descr="' + escapeXml(alt) + '"' : '';
    return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:docPr id="' + item.id + '" name="Picture ' + item.id + '"' + descr + '/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="' + item.id + '" name="' + escapeXml(item.name) + '"' + descr + '/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="' + item.rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  }

  function imageBytes(src) {
    if (!src) return Promise.resolve(null);
    if (/^data:/i.test(src)) {
      var inline;
      try { inline = fromDataUrl(src); } catch (e) { return Promise.resolve(null); }
      var inlineMime = inline ? imageMime(inline.mime) : '';
      if (!inlineMime || !inline.bytes.length || inline.bytes.length > MAX_IMAGE_BYTES) return Promise.resolve(null);
      return Promise.resolve({ bytes: inline.bytes, mime: inlineMime });
    }
    // Public image URLs only: no cookies, a known image type and a size cap. This stops an
    // exported document from copying a same-origin response into the package.
    return AuroraDocs.fetchImage(src, { maxBytes: MAX_IMAGE_BYTES }).then(function (found) {
      if (!found) throw new Error('image too large');
      return found;
    });
  }

  /** Accessibility problems an exported document would carry. Mirrors the a11y-check plugin. */
  function exportIssues(root) {
    var issues = [], prev = 0;
    Array.prototype.forEach.call(root.querySelectorAll('img'), function (img) {
      if (img.getAttribute('role') === 'presentation' || img.getAttribute('data-decorative') === 'true') return;
      var alt = (img.getAttribute('alt') || '').trim();
      if (!alt) issues.push({ level: 'error', where: 'img', message: 'Image has no alt text' });
      else if (/^[^\s\\/]+\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(alt)) issues.push({ level: 'warning', where: 'img', message: 'Alt text is only a file name' });
    });
    Array.prototype.forEach.call(root.querySelectorAll('h1,h2,h3,h4,h5,h6'), function (h) {
      var level = +h.tagName.charAt(1);
      if (!h.textContent.trim() && !h.querySelector('img')) issues.push({ level: 'warning', where: h.tagName.toLowerCase(), message: 'Empty heading' });
      if (prev && level > prev + 1) issues.push({ level: 'warning', where: h.tagName.toLowerCase(), message: 'Heading level skips from H' + prev + ' to H' + level });
      prev = level;
    });
    Array.prototype.forEach.call(root.querySelectorAll('table'), function (tbl) {
      if (!tbl.querySelector('th')) issues.push({ level: 'warning', where: 'table', message: 'Table has no header cells' });
    });
    Array.prototype.forEach.call(root.querySelectorAll('a[href]'), function (a) {
      var named = a.textContent.trim() || a.getAttribute('aria-label') || a.getAttribute('title') || a.querySelector('img[alt]:not([alt=""])');
      if (!named) issues.push({ level: 'error', where: 'a', message: 'Link has no accessible name' });
    });
    return issues;
  }

  /** A styles part whose language matches the editor's, so screen readers and spell check agree. */
  function languageTag(lang) {
    return ({ en: 'en-GB', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', it: 'it-IT', pt: 'pt-PT', nl: 'nl-NL', pl: 'pl-PL' })[String(lang || '').toLowerCase()] || 'en-GB';
  }

  function numberingXml(defs) {
    var abstracts = '', nums = '';
    defs.forEach(function (d, i) {
      var levels = '';
      for (var l = 0; l < 9; l++) {
        var text = d.fmt === 'bullet' ? '•' : '%' + (l + 1) + '.';
        levels += '<w:lvl w:ilvl="' + l + '"><w:start w:val="' + (l === 0 ? d.start : 1) + '"/><w:numFmt w:val="' + d.fmt + '"/><w:lvlText w:val="' + text + '"/>' +
          '<w:pPr><w:ind w:left="' + (720 + l * 360) + '" w:hanging="360"/></w:pPr></w:lvl>';
      }
      abstracts += '<w:abstractNum w:abstractNumId="' + i + '">' + levels + '</w:abstractNum>';
      nums += '<w:num w:numId="' + d.id + '"><w:abstractNumId w:val="' + i + '"/></w:num>';
    });
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="' + W + '">' + abstracts + nums + '</w:numbering>';
  }

  var PAGE_SIZES = {
    a4: [11906, 16838], letter: [12240, 15840], legal: [12240, 20160], a5: [8391, 11906],
    a3: [16838, 23811], b4: [14173, 20013], b5: [9978, 14173]
  };
  var TWIPS = { mm: 1440 / 25.4, cm: 1440 / 2.54, in: 1440, pt: 20, pc: 240, px: 15 };
  var DEFAULT_MARGIN = { top: 1134, right: 1134, bottom: 1134, left: 1134 };

  /** One CSS length in twips, or fallback when the value is empty or not a length. */
  function twipsOf(value, fallback) {
    var text = String(value == null ? '' : value).trim().toLowerCase();
    if (!text) return fallback;
    var m = /^(-?\d+(?:\.\d+)?)\s*(mm|cm|in|pt|pc|px)?$/.exec(text);
    if (!m) return fallback;
    var n = parseFloat(m[1]);
    if (!isFinite(n) || n < 0) return fallback;
    if (!m[2]) return n === 0 ? 0 : fallback;
    return Math.max(0, Math.min(31680, Math.round(n * TWIPS[m[2]])));
  }

  /** CSS margin shorthand or {top,right,bottom,left}; missing or bad sides keep the fallback. */
  function marginOf(value) {
    var out = { top: DEFAULT_MARGIN.top, right: DEFAULT_MARGIN.right, bottom: DEFAULT_MARGIN.bottom, left: DEFAULT_MARGIN.left };
    if (typeof value === 'string') {
      var tokens = value.trim().split(/\s+/).filter(Boolean);
      if (!tokens.length) return out;
      var sides = ['top', 'right', 'bottom', 'left'];
      var map = tokens.length === 1 ? [0, 0, 0, 0]
        : tokens.length === 2 ? [0, 1, 0, 1]
        : tokens.length === 3 ? [0, 1, 2, 1]
        : tokens.slice(0, 4).map(function (_, i) { return i; });
      for (var i = 0; i < 4; i++) out[sides[i]] = twipsOf(tokens[map[i]], out[sides[i]]);
      return out;
    }
    if (value && typeof value === 'object') {
      ['top', 'right', 'bottom', 'left'].forEach(function (side) {
        out[side] = twipsOf(value[side], out[side]);
      });
    }
    return out;
  }

  /** Normalises the print settings stored by the print-layout plugin or the core print option. */
  function pageSetupOf(source) {
    var src = source && typeof source === 'object' ? source : {};
    var out = {
      width: PAGE_SIZES.a4[0], height: PAGE_SIZES.a4[1], landscape: false,
      margin: marginOf(src.margin), gutter: twipsOf(src.gutter, 0),
      mirror: src.mirrorMargins === true || src.mirror === true,
      header: src.header == null ? '' : src.header, footer: src.footer == null ? '' : src.footer,
      firstPage: src.firstPage && typeof src.firstPage === 'object' ? src.firstPage : null,
      evenPage: src.evenPage && typeof src.evenPage === 'object' ? src.evenPage : null,
      author: src.author == null ? '' : String(src.author).trim().slice(0, 200),
      titleInHeader: false
    };
    var raw = String(src.pageSize == null ? '' : src.pageSize).trim().toLowerCase();
    if (raw && raw !== 'auto') {
      var wantsLandscape = /\blandscape\b/.test(raw);
      var wantsPortrait = /\bportrait\b/.test(raw);
      var key = raw.replace(/\b(?:portrait|landscape)\b/g, '').trim();
      var pair = PAGE_SIZES[key] || null;
      if (!pair) {
        var parts = key.split(/\s+/).filter(Boolean);
        if (parts.length === 1) {
          var one = twipsOf(parts[0], 0);
          if (one > 0) pair = [one, PAGE_SIZES.a4[1]];
        } else if (parts.length === 2) {
          var w = twipsOf(parts[0], 0), h = twipsOf(parts[1], 0);
          if (w > 0 && h > 0) pair = [w, h];
        }
      }
      if (pair) {
        var pw = pair[0], ph = pair[1];
        if ((wantsLandscape && pw < ph) || (wantsPortrait && pw > ph)) { var swap = pw; pw = ph; ph = swap; }
        out.width = pw; out.height = ph; out.landscape = pw > ph;
      }
    }
    return out;
  }

  /** The page setup to use for an export: printLayout data, core print options, then an override. */
  function exportPageSetup(ed, eo) {
    var layout = ed.getData ? ed.getData('printLayout') : null;
    var hasLayout = !!(layout && typeof layout === 'object');
    var print = ed.options && ed.options.print && typeof ed.options.print === 'object' ? ed.options.print : null;
    var override = eo && (eo.pageSetup || eo.page);
    var hasSource = hasLayout || !!print;
    var base = hasLayout ? layout : print;
    if (override && typeof override === 'object') base = Object.assign({}, base || {}, override);
    var page = pageSetupOf(base);
    // A stored layout or core print option uses its `title` setting (on by default); a bare
    // pageSetup override must ask for the title header.
    page.titleInHeader = hasSource ? base.title !== false
      : !!(override && typeof override === 'object' && override.title === true);
    return page;
  }

  function runningText(value, meta) {
    if (!value) return '';
    var text = typeof value === 'object'
      ? [value.left, value.center, value.right].filter(Boolean).join('  ')
      : String(value);
    text = String(text).trim();
    if (!text) return '';
    return text.replace(/\{(title|date|url|author)\}/gi, function (all, key) {
      var k = key.toLowerCase();
      return meta && meta[k] != null ? String(meta[k]) : all;
    });
  }

  function headerFooterXml(text) {
    return String(text || '').split(/\r?\n/).map(function (line) {
      return '<w:p><w:r><w:t xml:space="preserve">' + escapeXml(line) + '</w:t></w:r></w:p>';
    }).join('');
  }

  function buildDocx(html, options) {
    var o = options || {};
    var root = document.createElement('div');
    AuroraDocs.setHTML(root, html || '<p></p>');
    var page = o.pageSetup || pageSetupOf(null);
    var pageMeta = o.meta && typeof o.meta === 'object' ? o.meta : {};
    var ctx = {
      linkMap: {}, links: [], images: [], imageMap: {}, nextRid: 3,
      footnotes: [], comments: [], commentSeq: 0, changeSeq: 0,
      numberingIds: {}, numberingSeq: 0, numberingDefs: [],
      addLink: function (href) {
        if (!href) return '';
        if (this.linkMap[href]) return this.linkMap[href];
        var id = 'rId' + this.nextRid++;
        this.linkMap[href] = id;
        this.links.push({ id: id, href: href });
        return id;
      }
    };
    var imgs = Array.prototype.slice.call(root.querySelectorAll('img'));
    return Promise.all(imgs.map(function (img) {
      return imageBytes(img.getAttribute('src')).then(function (data) {
        if (!data) return null;
        ctx.imageSeq = (ctx.imageSeq || 0) + 1;
        var name = 'image' + ctx.imageSeq + '.' + imageExt(data.mime);
        var rid = 'rId' + ctx.nextRid++;
        var item = { id: ctx.imageSeq, name: name, rid: rid, bytes: data.bytes, mime: data.mime };
        ctx.images.push(item);
        ctx.imageMap[img.getAttribute('src')] = item;
        return item;
      }).catch(function () { return null; });
    })).then(function () {
      var headers = Array.prototype.slice.call(root.querySelectorAll('.docx-header'));
      var footers = Array.prototype.slice.call(root.querySelectorAll('.docx-footer'));
      var headerBody = headers.map(function (n) { return bodyXml(n, ctx); }).join('');
      var footerBody = footers.map(function (n) { return bodyXml(n, ctx); }).join('');
      var body = bodyXml(root, ctx);
      var partFiles = [], partRels = '', partTypes = '', sectRefs = '';
      var headerSeq = 0, footerSeq = 0;
      function addHeaderFooter(kind, type, bodyXmlPart) {
        if (!bodyXmlPart) return;
        var isHeader = kind === 'header';
        var n = isHeader ? ++headerSeq : ++footerSeq;
        var file = 'word/' + kind + n + '.xml';
        var rid = 'rId' + (isHeader ? 'Header' : 'Footer') + n;
        var rootTag = isHeader ? 'w:hdr' : 'w:ftr';
        partFiles.push({
          name: file,
          data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><' + rootTag + ' xmlns:w="' + W + '">' + bodyXmlPart + '</' + rootTag + '>'
        });
        partRels += '<Relationship Id="' + rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/' + kind + '" Target="' + kind + n + '.xml"/>';
        partTypes += '<Override PartName="/' + file + '" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.' + kind + '+xml"/>';
        sectRefs += '<w:' + kind + 'Reference w:type="' + type + '" r:id="' + rid + '"/>';
      }
      var layoutHeader = runningText(page.header, pageMeta);
      if (!layoutHeader && page.titleInHeader && pageMeta.title) layoutHeader = String(pageMeta.title);
      var layoutFooter = runningText(page.footer, pageMeta);
      addHeaderFooter('header', 'default', headerBody || (layoutHeader ? headerFooterXml(layoutHeader) : ''));
      addHeaderFooter('footer', 'default', footerBody || (layoutFooter ? headerFooterXml(layoutFooter) : ''));
      var firstHeader = page.firstPage ? runningText(page.firstPage.header, pageMeta) : '';
      var firstFooter = page.firstPage ? runningText(page.firstPage.footer, pageMeta) : '';
      var evenHeader = page.evenPage ? runningText(page.evenPage.header, pageMeta) : '';
      var evenFooter = page.evenPage ? runningText(page.evenPage.footer, pageMeta) : '';
      addHeaderFooter('header', 'first', firstHeader ? headerFooterXml(firstHeader) : '');
      addHeaderFooter('footer', 'first', firstFooter ? headerFooterXml(firstFooter) : '');
      addHeaderFooter('header', 'even', evenHeader ? headerFooterXml(evenHeader) : '');
      addHeaderFooter('footer', 'even', evenFooter ? headerFooterXml(evenFooter) : '');
      var useFirst = !!(firstHeader || firstFooter);
      var useEven = !!(evenHeader || evenFooter);
      if (useFirst || useEven || page.mirror) {
        var settings = '<w:settings xmlns:w="' + W + '">' + (page.mirror ? '<w:mirrorMargins/>' : '') +
          (useEven ? '<w:evenAndOddHeaders/>' : '') + '</w:settings>';
        partFiles.push({ name: 'word/settings.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + settings });
        partRels += '<Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>';
        partTypes += '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>';
      }
      if (ctx.footnotes.length) {
        var fn = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:footnotes xmlns:w="' + W + '">' +
          '<w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote>' +
          '<w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>' +
          ctx.footnotes.map(function (note) {
            return '<w:footnote w:id="' + note.id + '"><w:p><w:r><w:footnoteRef/><w:t xml:space="preserve"> ' + escapeXml(note.text) + '</w:t></w:r></w:p></w:footnote>';
          }).join('') + '</w:footnotes>';
        partFiles.push({ name: 'word/footnotes.xml', data: fn });
        partRels += '<Relationship Id="rIdFootnotes" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes" Target="footnotes.xml"/>';
        partTypes += '<Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/>';
      }
      if (ctx.comments.length) {
        var cm = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:comments xmlns:w="' + W + '">' +
          ctx.comments.map(function (c) {
            return '<w:comment w:id="' + c.id + '" w:author="AuroraDocs" w:date="' + new Date().toISOString() + '"><w:p><w:r><w:t xml:space="preserve">' + escapeXml(c.text) + '</w:t></w:r></w:p></w:comment>';
          }).join('') + '</w:comments>';
        partFiles.push({ name: 'word/comments.xml', data: cm });
        partRels += '<Relationship Id="rIdComments" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/>';
        partTypes += '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>';
      }
      var sect = '<w:sectPr>' + sectRefs +
        '<w:pgSz w:w="' + page.width + '" w:h="' + page.height + '"' + (page.landscape ? ' w:orient="landscape"' : '') + '/>' +
        '<w:pgMar w:top="' + page.margin.top + '" w:right="' + page.margin.right + '" w:bottom="' + page.margin.bottom +
        '" w:left="' + page.margin.left + '" w:header="708" w:footer="708" w:gutter="' + page.gutter + '"/>' +
        (useFirst ? '<w:titlePg/>' : '') + '</w:sectPr>';
      var documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:document xmlns:w="' + W + '" xmlns:r="' + R + '" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
        '<w:body>' + body + sect + '</w:body></w:document>';
      var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:styles xmlns:w="' + W + '"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Aptos" w:hAnsi="Aptos"/><w:sz w:val="22"/><w:lang w:val="' + languageTag(o.lang) + '"/></w:rPr></w:rPrDefault></w:docDefaults>' +
        '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
        '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style>' +
        '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="200" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style>' +
        '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="160" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>' +
        '<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="720"/></w:pPr><w:rPr><w:i/><w:color w:val="595959"/></w:rPr></w:style>' +
        '<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="120"/></w:pPr><w:rPr><w:i/><w:sz w:val="18"/><w:color w:val="595959"/></w:rPr></w:style>' +
        '<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/></w:style></w:styles>';
      var numbering = numberingXml(ctx.numberingDefs);
      var documentRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>' +
        partRels +
        ctx.links.map(function (l) { return '<Relationship Id="' + l.id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="' + escapeXml(l.href) + '" TargetMode="External"/>'; }).join('') +
        ctx.images.map(function (im) { return '<Relationship Id="' + im.rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + im.name + '"/>'; }).join('') +
        '</Relationships>';
      var rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
      var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Default Extension="webp" ContentType="image/webp"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' + partTypes + '</Types>';
      var coreTitle = String(pageMeta.title || '').trim() || 'AuroraDocs document';
      var coreAuthor = String(pageMeta.author || '').trim() || 'AuroraDocs';
      var core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>' + escapeXml(coreTitle) + '</dc:title><dc:creator>' + escapeXml(coreAuthor) + '</dc:creator></cp:coreProperties>';
      var files = [
        { name: '[Content_Types].xml', data: contentTypes },
        { name: '_rels/.rels', data: rootRels },
        { name: 'docProps/core.xml', data: core },
        { name: 'word/document.xml', data: documentXml },
        { name: 'word/styles.xml', data: styles },
        { name: 'word/numbering.xml', data: numbering },
        { name: 'word/_rels/document.xml.rels', data: documentRels }
      ].concat(partFiles);
      ctx.images.forEach(function (im) { files.push({ name: 'word/media/' + im.name, data: im.bytes }); });
      return zip(files);
    });
  }

  /* ---------- plugin ---------- */

  AuroraDocs.registerPlugin({
    name: 'docx',
    displayName: 'Word documents',
    strings: strings,
    init: function (ed, options) {
      var opts = Object.assign({ mode: 'replace', filename: 'document.docx', a11yGate: 'warn' }, options || {});
      var lastReport = null;
      function importBuffer(buffer) {
        return docxToHtml(buffer).then(function (result) {
          lastReport = result.report;
          ed.setHTML(result.html);
          ed.notify(ed.t('docxImported'), 'ok', 1800);
          return result.html;
        }).catch(function (err) {
          ed.notify(ed.t('docxImportFailed') + ': ' + (err && err.message || err), 'error');
          throw err;
        });
      }
      function importFile(file) {
        return file.arrayBuffer().then(importBuffer);
      }
      /** Issues an export would carry. Empty when the document passes the basic checks. */
      function exportReport(html) {
        var probe = document.createElement('div');
        AuroraDocs.setHTML(probe, html == null ? ed.getHTML() : String(html));
        return { lang: languageTag(ed.options.lang), issues: exportIssues(probe) };
      }
      /** gate: 'off' | 'warn' (default) | 'block'. A block refuses to write an inaccessible file. */
      function exportBuffer(exportOpts) {
        var eo = exportOpts || {};
        var gate = eo.gate || opts.a11yGate;
        var html = ed.getHTML();
        var report = exportReport(html);
        var errors = report.issues.filter(function (i) { return i.level === 'error'; });
        if (gate === 'block' && errors.length) {
          ed.notify(ed.t('docxA11yBlocked') + ': ' + errors[0].message, 'error', 6000);
          return Promise.reject(new Error(ed.t('docxA11yBlocked') + ': ' + errors[0].message));
        }
        if (gate === 'warn' && errors.length) {
          ed.notify(ed.t('docxA11yIssues') + ': ' + errors[0].message, 'error', 5000);
        }
        var page = exportPageSetup(ed, eo);
        var meta = {
          title: String(ed.options.title || document.title || '').trim(),
          author: page.author,
          date: new Date().toISOString().slice(0, 10),
          url: typeof location !== 'undefined' ? location.href : ''
        };
        return buildDocx(html, { lang: ed.options.lang, pageSetup: page, meta: meta });
      }
      function exportFile(name) {
        return exportBuffer().then(function (data) {
          var url = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
          var a = document.createElement('a');
          a.href = url; a.download = name || opts.filename;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          return data;
        }).catch(function (err) {
          ed.notify(ed.t('docxExportFailed') + ': ' + (err && err.message || err), 'error');
          throw err;
        });
      }
      ed.addCommand({
        name: 'docx', group: 'file', type: 'popover', label: 'docx', icon: 'save', panelRole: 'group',
        popover: function () {
          var wrap = AuroraDocs.make('div', { class: 'aurora-docx-menu' });
          var file = AuroraDocs.make('input', { type: 'file', accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document', style: { display: 'none' } });
          file.addEventListener('change', function () {
            if (!file.files[0]) return;
            ed._closePopover();
            importFile(file.files[0]).catch(function () {});
          });
          var imp = AuroraDocs.make('button', { type: 'button', text: ed.t('docxImport') });
          imp.addEventListener('click', function () { file.click(); });
          var exp = AuroraDocs.make('button', { type: 'button', text: ed.t('docxExport') });
          exp.addEventListener('click', function () { ed._closePopover(); exportFile().catch(function () {}); });
          var pdf = AuroraDocs.make('button', { type: 'button', text: ed.t('docxPdf') });
          pdf.addEventListener('click', function () { ed._closePopover(); ed.printPreview(); });
          wrap.appendChild(file); wrap.appendChild(imp); wrap.appendChild(exp); wrap.appendChild(pdf);
          wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-docx-hint', text: ed.t('docxReplace') }));
          return wrap;
        }
      });
      return {
        importBuffer: importBuffer, importFile: importFile,
        exportBuffer: exportBuffer, exportFile: exportFile,
        importReport: function () { return lastReport; },
        exportReport: exportReport
      };
    }
  });
})(window.AuroraDocs);
