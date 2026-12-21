/* Plugin: QR code. Turns a link or short text into a QR code picture and inserts it at the caret.
 * The code is made in the browser from a built-in encoder, so no service or network is used.
 *
 * Saved markup:
 *   <figure class="ad-qr" style="text-align:center">
 *     <img class="ad-qr-img" src="data:image/svg+xml;base64,…" alt="QR code for https://example.com"
 *          width="220" height="220">
 *     <figcaption>Scan the code</figcaption>
 *   </figure>
 *
 * The picture is a data URL, so it survives saving, sanitising and offline reading. Error
 * correction level L is used and versions 1 to 12 are supported (up to 367 bytes of UTF-8 text).
 *
 * Public API (editor.getPlugin('qr-code')):
 *   matrix(text)        the module grid as an array of rows of booleans; throws when text is too long
 *   svg(text, options)  an SVG string; options: { margin: 4 }
 *   dataUrl(text)       the SVG as a data:image/svg+xml;base64 URL
 *   insert(text, opts)  inserts the code at the caret; opts: { caption, size }; returns the figure
 */
(function (AuroraDocs) {
  'use strict';

  var MAX_BYTES = 367;
  var BLOCKS = {
    1: [{ c: 1, d: 19, e: 7 }],
    2: [{ c: 1, d: 34, e: 10 }],
    3: [{ c: 1, d: 55, e: 15 }],
    4: [{ c: 1, d: 80, e: 20 }],
    5: [{ c: 1, d: 108, e: 26 }],
    6: [{ c: 2, d: 68, e: 18 }],
    7: [{ c: 2, d: 78, e: 20 }],
    8: [{ c: 2, d: 97, e: 24 }],
    9: [{ c: 2, d: 116, e: 30 }],
    10: [{ c: 2, d: 68, e: 18 }, { c: 2, d: 69, e: 18 }],
    11: [{ c: 4, d: 81, e: 20 }],
    12: [{ c: 2, d: 92, e: 24 }, { c: 2, d: 93, e: 24 }]
  };
  var ALIGN = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34],
    7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
    11: [6, 30, 54], 12: [6, 32, 58]
  };

  var strings = {
    en: {
      qrCode: 'QR code',
      qrTitle: 'Insert QR code',
      qrData: 'Link or text',
      qrDataHint: 'Up to 367 bytes. A link is the usual choice.',
      qrCaption: 'Caption (optional)',
      qrSize: 'Size',
      qrSizeSmall: 'Small (160 px)',
      qrSizeMedium: 'Medium (220 px)',
      qrSizeLarge: 'Large (320 px)',
      qrInsert: 'Insert QR code',
      qrInserted: 'QR code inserted',
      qrEmpty: 'Enter a link or some text first.',
      qrTooLong: 'This text is too long for a QR code.',
      qrAlt: 'QR code for {text}',
      qrDefaultCaption: 'Scan the code'
    },
    de: {
      qrCode: 'QR-Code',
      qrTitle: 'QR-Code einfügen',
      qrData: 'Link oder Text',
      qrDataHint: 'Bis zu 367 Byte. Ein Link ist die übliche Wahl.',
      qrCaption: 'Beschriftung (optional)',
      qrSize: 'Größe',
      qrSizeSmall: 'Klein (160 px)',
      qrSizeMedium: 'Mittel (220 px)',
      qrSizeLarge: 'Groß (320 px)',
      qrInsert: 'QR-Code einfügen',
      qrInserted: 'QR-Code eingefügt',
      qrEmpty: 'Bitte zuerst einen Link oder Text eingeben.',
      qrTooLong: 'Dieser Text ist zu lang für einen QR-Code.',
      qrAlt: 'QR-Code für {text}',
      qrDefaultCaption: 'Code scannen'
    }
  };

  /* ---------- QR encoder (byte mode, error correction L, fixed mask 0) ---------- */

  var EXP = new Array(512);
  var LOG = new Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();

  function gfMul(a, b) {
    if (!a || !b) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function generator(degree) {
    var poly = [1];
    for (var i = 0; i < degree; i++) {
      var next = new Array(poly.length + 1);
      for (var k = 0; k < next.length; k++) next[k] = 0;
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function ecc(data, degree) {
    var gen = generator(degree);
    var rem = data.slice();
    for (var i = 0; i < degree; i++) rem.push(0);
    for (var p = 0; p < data.length; p++) {
      var factor = rem[p];
      if (!factor) continue;
      for (var j = 0; j < gen.length; j++) rem[p + j] ^= gfMul(gen[j], factor);
    }
    return rem.slice(data.length);
  }

  function utf8(text) {
    if (typeof TextEncoder !== 'undefined') return Array.prototype.slice.call(new TextEncoder().encode(text));
    var encoded = unescape(encodeURIComponent(text));
    var out = [];
    for (var i = 0; i < encoded.length; i++) out.push(encoded.charCodeAt(i));
    return out;
  }

  function dataCodewords(version) {
    return BLOCKS[version].reduce(function (sum, b) { return sum + b.c * b.d; }, 0);
  }

  function versionFor(length) {
    for (var v = 1; v <= 12; v++) {
      var countBits = v < 10 ? 8 : 16;
      if (4 + countBits + length * 8 <= dataCodewords(v) * 8) return v;
    }
    return 0;
  }

  function bitLength(value) {
    var n = 0;
    while (value) { n++; value >>>= 1; }
    return n;
  }

  function remainder(value, generator) {
    while (bitLength(value) >= bitLength(generator)) {
      value ^= generator << (bitLength(value) - bitLength(generator));
    }
    return value;
  }

  function formatBits(data) {
    return ((data << 10) | remainder(data << 10, 0x537)) ^ 0x5412;
  }

  function versionBits(version) {
    return (version << 12) | remainder(version << 12, 0x1f25);
  }

  function makeCodewords(bytes, version) {
    var bits = [];
    var push = function (value, length) {
      for (var i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
    };
    push(4, 4);
    push(bytes.length, version < 10 ? 8 : 16);
    bytes.forEach(function (b) { push(b, 8); });
    var total = dataCodewords(version) * 8;
    var term = Math.min(4, total - bits.length);
    for (var t = 0; t < term; t++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    var words = [];
    for (var i = 0; i < bits.length; i += 8) {
      var v = 0;
      for (var j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
      words.push(v);
    }
    var pads = [0xec, 0x11];
    var p = 0;
    while (words.length < dataCodewords(version)) words.push(pads[p++ % 2]);

    var spec = BLOCKS[version];
    var blocks = [];
    var at = 0;
    spec.forEach(function (group) {
      for (var c = 0; c < group.c; c++) {
        var part = words.slice(at, at + group.d);
        at += group.d;
        blocks.push({ data: part, ec: ecc(part, group.e) });
      }
    });
    var out = [];
    var maxData = Math.max.apply(null, blocks.map(function (b) { return b.data.length; }));
    for (var d = 0; d < maxData; d++) {
      blocks.forEach(function (b) { if (d < b.data.length) out.push(b.data[d]); });
    }
    var maxEc = blocks[0].ec.length;
    for (var e = 0; e < maxEc; e++) blocks.forEach(function (b) { out.push(b.ec[e]); });
    return out;
  }

  function matrix(text) {
    var value = String(text == null ? '' : text);
    if (!value) throw new Error('empty QR text');
    var bytes = utf8(value);
    var version = versionFor(bytes.length);
    if (!version) throw new Error('QR text is too long');
    var size = 21 + 4 * (version - 1);
    var m = [];
    for (var r = 0; r < size; r++) {
      m.push(new Array(size).fill(null));
    }
    var set = function (row, col, dark) {
      if (row >= 0 && row < size && col >= 0 && col < size) m[row][col] = dark;
    };
    var finder = function (top, left) {
      for (var r = -1; r <= 7; r++) {
        for (var c = -1; c <= 7; c++) {
          var inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          var dark = inside && (r === 0 || r === 6 || c === 0 || c === 6 ||
            (r >= 2 && r <= 4 && c >= 2 && c <= 4));
          set(top + r, left + c, dark);
        }
      }
    };
    finder(0, 0);
    finder(0, size - 7);
    finder(size - 7, 0);

    for (var i = 8; i < size - 8; i++) {
      if (m[6][i] === null) m[6][i] = i % 2 === 0;
      if (m[i][6] === null) m[i][6] = i % 2 === 0;
    }

    var centers = ALIGN[version];
    centers.forEach(function (row) {
      centers.forEach(function (col) {
        var skip = (row === 6 && col === 6) || (row === 6 && col === size - 7) ||
          (row === size - 7 && col === 6);
        if (skip) return;
        for (var dr = -2; dr <= 2; dr++) {
          for (var dc = -2; dc <= 2; dc++) {
            var edge = Math.max(Math.abs(dr), Math.abs(dc));
            m[row + dr][col + dc] = edge === 2 || (dr === 0 && dc === 0);
          }
        }
      });
    });

    // Reserve the format strips, the dark module and the version blocks before data placement.
    for (var f = 0; f < 9; f++) {
      if (f === 6) continue;
      set(8, f, false);
      set(f, 8, false);
    }
    for (var f2 = 0; f2 < 8; f2++) {
      set(8, size - 1 - f2, false);
      set(size - 1 - f2, 8, false);
    }
    set(size - 8, 8, true);
    if (version >= 7) {
      for (var v1 = 0; v1 < 6; v1++) {
        for (var v2 = 0; v2 < 3; v2++) {
          set(v1, size - 11 + v2, false);
          set(size - 11 + v2, v1, false);
        }
      }
    }

    var bits = makeCodewords(bytes, version);
    var row = size - 1;
    var dir = -1;
    var bitIndex = 7;
    var byteIndex = 0;
    for (var col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      var loop = true;
      while (loop) {
        for (var pair = 0; pair < 2; pair++) {
          var cc = col - pair;
          if (m[row][cc] === null) {
            var bit = false;
            if (byteIndex < bits.length) bit = ((bits[byteIndex] >>> bitIndex) & 1) === 1;
            if ((row + cc) % 2 === 0) bit = !bit;
            m[row][cc] = bit;
            bitIndex--;
            if (bitIndex === -1) {
              byteIndex++;
              bitIndex = 7;
            }
          }
        }
        row += dir;
        if (row < 0 || row >= size) {
          row -= dir;
          dir = -dir;
          loop = false;
        }
      }
    }

    // Format information: error correction L is 01, mask pattern is 0.
    var fbits = formatBits((1 << 3) | 0);
    for (var k = 0; k < 15; k++) {
      var mod = ((fbits >> k) & 1) === 1;
      if (k < 6) m[k][8] = mod;
      else if (k < 8) m[k + 1][8] = mod;
      else m[size - 15 + k][8] = mod;
      if (k < 8) m[8][size - k - 1] = mod;
      else if (k < 9) m[8][7] = mod;
      else m[8][14 - k] = mod;
    }
    m[size - 8][8] = true;

    if (version >= 7) {
      var vbits = versionBits(version);
      for (var bit = 0; bit < 18; bit++) {
        var on = ((vbits >> bit) & 1) === 1;
        m[Math.floor(bit / 3)][size - 11 + (bit % 3)] = on;
        m[size - 11 + (bit % 3)][Math.floor(bit / 3)] = on;
      }
    }
    return m.map(function (line) { return line.map(Boolean); });
  }

  function svg(text, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var margin = Math.max(0, Math.min(16, Math.floor(Number(opts.margin == null ? 4 : opts.margin))));
    if (!isFinite(margin)) margin = 4;
    var m = matrix(text);
    var count = m.length;
    var dim = count + margin * 2;
    var path = '';
    for (var r = 0; r < count; r++) {
      for (var c = 0; c < count; c++) {
        if (m[r][c]) path += 'M' + (c + margin) + ' ' + (r + margin) + 'h1v1h-1z';
      }
    }
    return '<svg viewBox="0 0 ' + dim + ' ' + dim + '" xmlns="http://www.w3.org/2000/svg"' +
      ' shape-rendering="crispEdges"><rect width="' + dim + '" height="' + dim +
      '" fill="#fff"/><path d="' + path + '" fill="#000"/></svg>';
  }

  function dataUrl(text) {
    return 'data:image/svg+xml;base64,' + btoa(svg(text));
  }

  AuroraDocs.registerPlugin({
    name: 'qr-code',
    displayName: 'QR code',
    strings: strings,

    init: function (ed) {
      var t = ed.t.bind(ed);

      function insert(text, options) {
        var value = String(text == null ? '' : text).trim();
        if (!value) return null;
        var markup;
        try { markup = svg(value); } catch (e) { return null; }
        var opts = options && typeof options === 'object' ? options : {};
        var size = Math.max(64, Math.min(640, Math.floor(Number(opts.size)) || 220));
        var figure = document.createElement('figure');
        figure.className = 'ad-qr';
        figure.style.textAlign = 'center';
        figure.style.margin = '12px 0';
        var img = document.createElement('img');
        img.className = 'ad-qr-img';
        img.src = 'data:image/svg+xml;base64,' + btoa(markup);
        img.alt = t('qrAlt', { text: value.length > 80 ? value.slice(0, 77) + '…' : value });
        img.setAttribute('width', String(size));
        img.setAttribute('height', String(size));
        img.setAttribute('style', 'width:' + size + 'px;height:' + size + 'px;max-width:100%;');
        img.setAttribute('loading', 'lazy');
        img.setAttribute('decoding', 'async');
        figure.appendChild(img);
        var caption = opts.caption === undefined ? '' : String(opts.caption).trim().slice(0, 200);
        if (caption) {
          var cap = document.createElement('figcaption');
          cap.textContent = caption;
          figure.appendChild(cap);
        }
        if (ed._restoreRange) ed._restoreRange();
        ed.insertHTML(figure.outerHTML);
        ed.notify(t('qrInserted'), 'ok', 1500);
        return figure;
      }

      ed.registerModal('qr-code', function (api) {
        var kit = AuroraDocs.dialog;
        var selected = window.getSelection && window.getSelection();
        var initial = selected && !selected.isCollapsed && ed.editable.contains(selected.anchorNode)
          ? selected.toString().trim() : '';
        var data = kit.input('text', initial, { 'aria-label': t('qrData'), placeholder: 'https://…' });
        var caption = kit.input('text', null, { 'aria-label': t('qrCaption') });
        var sizeOptions = [
          [String(160), t('qrSizeSmall')], [String(220), t('qrSizeMedium')], [String(320), t('qrSizeLarge')]
        ];
        var size = kit.select(sizeOptions, { 'aria-label': t('qrSize') }, '220');
        var hint = kit.hint(t('qrDataHint'));
        api.body.appendChild(kit.field(t('qrData'), data));
        api.body.appendChild(hint);
        api.body.appendChild(kit.field(t('qrCaption'), caption));
        api.body.appendChild(kit.field(t('qrSize'), size));
        kit.foot(api, t('qrInsert'), function () {
          var value = data.value.trim();
          if (!value) { ed.notify(t('qrEmpty'), 'error'); data.focus(); return; }
          if (utf8(value).length > MAX_BYTES) { ed.notify(t('qrTooLong'), 'error'); data.focus(); return; }
          api.close();
          insert(value, { caption: caption.value, size: Number(size.value) });
        });
        kit.focus(data);
      });

      ed.addCommand({
        name: 'qrCode', group: 'insert', type: 'button', label: 'qrCode', icon: 'link',
        run: function () { ed.openModal('qr-code', { title: 'qrTitle' }); }
      });

      return { matrix: matrix, svg: svg, dataUrl: dataUrl, insert: insert, maxBytes: MAX_BYTES };
    }
  });
})(window.AuroraDocs);
