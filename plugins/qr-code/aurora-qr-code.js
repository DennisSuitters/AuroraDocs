/* Plugin: QR code. Turns a link or short text into a QR code picture and inserts it at the caret.
 * The code is made in the browser from a built-in encoder, so no service or network is used.
 *
 * Saved markup:
 *   <figure class="ad-qr" data-ad-qr="https://example.com" data-ad-qr-level="L" style="text-align:center">
 *     <img class="ad-qr-img" src="data:image/svg+xml;base64,…" alt="QR code for https://example.com"
 *          width="220" height="220">
 *     <figcaption>Scan the code</figcaption>
 *   </figure>
 *
 * The picture is a data URL, so it survives saving, sanitising and offline reading. Error
 * correction levels L, M, Q and H are supported and versions 1 to 12 are used (up to 367 bytes
 * of ASCII text at level L, or 366 bytes when the text needs the UTF-8 ECI marker). The best of
 * the eight QR masks is picked by the standard penalty rules, and the SVG path writes each
 * horizontal dark run as one subpath.
 *
 * The saved source and level are kept in data-ad-qr and data-ad-qr-level, so the QR command
 * (or a double-click on the picture) edits an existing code in place.
 *
 * Public API (editor.getPlugin('qr-code')):
 *   matrix(text, opts?)        the module grid as rows of booleans; opts: { level }; throws when too long
 *   svg(text, opts?)           an SVG string; opts: { margin: 4, level: 'L' }
 *   dataUrl(text, opts?)       the SVG as a data:image/svg+xml;base64 URL; opts: { level }
 *   insert(text, opts?)        inserts the code at the caret; opts: { caption, size, level }; returns figure
 *   edit(target?)              opens an existing code for editing; target or the code at the caret
 *   maxBytes                   367 (ASCII bytes at level L)
 *   maxBytesFor(level)         ASCII byte capacity for level L, M, Q or H
 */
(function (AuroraDocs) {
  'use strict';

  var MAX_BYTES = 367;
  var BLOCKS = {
    1: {
      L: [{ c: 1, d: 19, e: 7 }],
      M: [{ c: 1, d: 16, e: 10 }],
      Q: [{ c: 1, d: 13, e: 13 }],
      H: [{ c: 1, d: 9, e: 17 }]
    },
    2: {
      L: [{ c: 1, d: 34, e: 10 }],
      M: [{ c: 1, d: 28, e: 16 }],
      Q: [{ c: 1, d: 22, e: 22 }],
      H: [{ c: 1, d: 16, e: 28 }]
    },
    3: {
      L: [{ c: 1, d: 55, e: 15 }],
      M: [{ c: 1, d: 44, e: 26 }],
      Q: [{ c: 2, d: 17, e: 18 }],
      H: [{ c: 2, d: 13, e: 22 }]
    },
    4: {
      L: [{ c: 1, d: 80, e: 20 }],
      M: [{ c: 2, d: 32, e: 18 }],
      Q: [{ c: 2, d: 24, e: 26 }],
      H: [{ c: 4, d: 9, e: 16 }]
    },
    5: {
      L: [{ c: 1, d: 108, e: 26 }],
      M: [{ c: 2, d: 43, e: 24 }],
      Q: [{ c: 2, d: 15, e: 18 }, { c: 2, d: 16, e: 18 }],
      H: [{ c: 2, d: 11, e: 22 }, { c: 2, d: 12, e: 22 }]
    },
    6: {
      L: [{ c: 2, d: 68, e: 18 }],
      M: [{ c: 4, d: 27, e: 16 }],
      Q: [{ c: 4, d: 19, e: 24 }],
      H: [{ c: 4, d: 15, e: 28 }]
    },
    7: {
      L: [{ c: 2, d: 78, e: 20 }],
      M: [{ c: 4, d: 31, e: 18 }],
      Q: [{ c: 2, d: 14, e: 18 }, { c: 4, d: 15, e: 18 }],
      H: [{ c: 4, d: 13, e: 26 }, { c: 1, d: 14, e: 26 }]
    },
    8: {
      L: [{ c: 2, d: 97, e: 24 }],
      M: [{ c: 2, d: 38, e: 22 }, { c: 2, d: 39, e: 22 }],
      Q: [{ c: 4, d: 18, e: 22 }, { c: 2, d: 19, e: 22 }],
      H: [{ c: 4, d: 14, e: 26 }, { c: 2, d: 15, e: 26 }]
    },
    9: {
      L: [{ c: 2, d: 116, e: 30 }],
      M: [{ c: 3, d: 36, e: 22 }, { c: 2, d: 37, e: 22 }],
      Q: [{ c: 4, d: 16, e: 20 }, { c: 4, d: 17, e: 20 }],
      H: [{ c: 4, d: 12, e: 24 }, { c: 4, d: 13, e: 24 }]
    },
    10: {
      L: [{ c: 2, d: 68, e: 18 }, { c: 2, d: 69, e: 18 }],
      M: [{ c: 4, d: 43, e: 26 }, { c: 1, d: 44, e: 26 }],
      Q: [{ c: 6, d: 19, e: 24 }, { c: 2, d: 20, e: 24 }],
      H: [{ c: 6, d: 15, e: 28 }, { c: 2, d: 16, e: 28 }]
    },
    11: {
      L: [{ c: 4, d: 81, e: 20 }],
      M: [{ c: 1, d: 50, e: 30 }, { c: 4, d: 51, e: 30 }],
      Q: [{ c: 4, d: 22, e: 28 }, { c: 4, d: 23, e: 28 }],
      H: [{ c: 3, d: 12, e: 24 }, { c: 8, d: 13, e: 24 }]
    },
    12: {
      L: [{ c: 2, d: 92, e: 24 }, { c: 2, d: 93, e: 24 }],
      M: [{ c: 6, d: 36, e: 22 }, { c: 2, d: 37, e: 22 }],
      Q: [{ c: 4, d: 20, e: 26 }, { c: 6, d: 21, e: 26 }],
      H: [{ c: 7, d: 14, e: 28 }, { c: 4, d: 15, e: 28 }]
    }
  };
  var ALIGN = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34],
    7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
    11: [6, 30, 54], 12: [6, 32, 58]
  };
  var FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };

  var strings = {
    en: {
      qrCode: 'QR code',
      qrTitle: 'Insert QR code',
      qrTitleEdit: 'Edit QR code',
      qrData: 'Link or text',
      qrDataHint: 'Up to {bytes} bytes. A link is the usual choice.',
      qrLevel: 'Error correction',
      qrLevelLow: 'Low',
      qrLevelMedium: 'Medium',
      qrLevelQuartile: 'Quartile',
      qrLevelHigh: 'High',
      qrCaption: 'Caption (optional)',
      qrSize: 'Size',
      qrSizeSmall: 'Small (160 px)',
      qrSizeMedium: 'Medium (220 px)',
      qrSizeLarge: 'Large (320 px)',
      qrInsert: 'Insert QR code',
      qrUpdate: 'Save changes',
      qrInserted: 'QR code inserted',
      qrUpdated: 'QR code updated',
      qrEmpty: 'Enter a link or some text first.',
      qrTooLong: 'This text is too long for a QR code.',
      qrNoQr: 'Put the caret on a QR code.',
      qrAlt: 'QR code for {text}',
      qrDefaultCaption: 'Scan the code'
    },
    de: {
      qrCode: 'QR-Code',
      qrTitle: 'QR-Code einfügen',
      qrTitleEdit: 'QR-Code bearbeiten',
      qrData: 'Link oder Text',
      qrDataHint: 'Bis zu {bytes} Byte. Ein Link ist die übliche Wahl.',
      qrLevel: 'Fehlerkorrektur',
      qrLevelLow: 'Niedrig',
      qrLevelMedium: 'Mittel',
      qrLevelQuartile: 'Quartil',
      qrLevelHigh: 'Hoch',
      qrCaption: 'Beschriftung (optional)',
      qrSize: 'Größe',
      qrSizeSmall: 'Klein (160 px)',
      qrSizeMedium: 'Mittel (220 px)',
      qrSizeLarge: 'Groß (320 px)',
      qrInsert: 'QR-Code einfügen',
      qrUpdate: 'Änderungen speichern',
      qrInserted: 'QR-Code eingefügt',
      qrUpdated: 'QR-Code aktualisiert',
      qrEmpty: 'Bitte zuerst einen Link oder Text eingeben.',
      qrTooLong: 'Dieser Text ist zu lang für einen QR-Code.',
      qrNoQr: 'Setzen Sie den Cursor auf einen QR-Code.',
      qrAlt: 'QR-Code für {text}',
      qrDefaultCaption: 'Code scannen'
    }
  };

  /* ---------- QR encoder (byte mode, levels L/M/Q/H, best mask) ---------- */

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

  function normaliseLevel(level) {
    var value = String(level == null ? 'L' : level).toUpperCase();
    return FORMAT_BITS.hasOwnProperty(value) ? value : 'L';
  }

  function levelFromOptions(options) {
    if (typeof options === 'string') return normaliseLevel(options);
    return normaliseLevel(options && options.level);
  }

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

  function dataCodewords(version, level) {
    return BLOCKS[version][level].reduce(function (sum, b) { return sum + b.c * b.d; }, 0);
  }

  function versionFor(length, hasEci, level) {
    for (var v = 1; v <= 12; v++) {
      var countBits = v < 10 ? 8 : 16;
      var needed = (hasEci ? 12 : 0) + 4 + countBits + length * 8;
      if (needed <= dataCodewords(v, level) * 8) return v;
    }
    return 0;
  }

  function maxLengthFor(level, nonAscii) {
    var bits = dataCodewords(12, level) * 8 - (nonAscii ? 12 : 0) - 4 - 16;
    return Math.floor(bits / 8);
  }

  function maxBytesFor(level) {
    return maxLengthFor(normaliseLevel(level), false);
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

  function makeCodewords(bytes, version, level, hasEci) {
    var bits = [];
    var push = function (value, length) {
      for (var i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
    };
    if (hasEci) {
      push(7, 4);
      push(26, 8);
    }
    push(4, 4);
    push(bytes.length, version < 10 ? 8 : 16);
    bytes.forEach(function (b) { push(b, 8); });
    var total = dataCodewords(version, level) * 8;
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
    while (words.length < dataCodewords(version, level)) words.push(pads[p++ % 2]);

    var spec = BLOCKS[version][level];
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

  function rawMatrix(bytes, version, level, hasEci) {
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

    // Function modules keep their fixed colour when a data mask is applied.
    var fixed = m.map(function (line) {
      return line.map(function (cell) { return cell !== null; });
    });

    var bits = makeCodewords(bytes, version, level, hasEci);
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

    if (version >= 7) {
      var vbits = versionBits(version);
      for (var bit = 0; bit < 18; bit++) {
        var on = ((vbits >> bit) & 1) === 1;
        m[Math.floor(bit / 3)][size - 11 + (bit % 3)] = on;
        m[size - 11 + (bit % 3)][Math.floor(bit / 3)] = on;
      }
    }
    return { size: size, m: m, fixed: fixed };
  }

  function maskBit(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
      case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
      case 7: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
      default: return false;
    }
  }

  function maskedMatrix(raw, level, mask) {
    var size = raw.size;
    var m = raw.m.map(function (line) { return line.slice(); });
    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        if (!raw.fixed[r][c] && maskBit(mask, r, c)) m[r][c] = !m[r][c];
      }
    }
    var fbits = formatBits((FORMAT_BITS[level] << 3) | mask);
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
    return m.map(function (line) { return line.map(Boolean); });
  }

  function penalty(m) {
    var size = m.length;
    var score = 0;
    var r, c, run, last, color, dark = 0;

    // Rule 1: runs of five or more same-coloured modules in a row or column.
    for (r = 0; r < size; r++) {
      run = 1;
      last = m[r][0];
      if (last) dark++;
      for (c = 1; c < size; c++) {
        color = m[r][c];
        if (color) dark++;
        if (color === last) {
          run++;
        } else {
          if (run >= 5) score += run - 2;
          last = color;
          run = 1;
        }
      }
      if (run >= 5) score += run - 2;
    }
    for (c = 0; c < size; c++) {
      run = 1;
      last = m[0][c];
      for (r = 1; r < size; r++) {
        color = m[r][c];
        if (color === last) {
          run++;
        } else {
          if (run >= 5) score += run - 2;
          last = color;
          run = 1;
        }
      }
      if (run >= 5) score += run - 2;
    }

    // Rule 2: 2 by 2 blocks of the same colour.
    for (r = 0; r < size - 1; r++) {
      for (c = 0; c < size - 1; c++) {
        color = m[r][c];
        if (color === m[r][c + 1] && color === m[r + 1][c] && color === m[r + 1][c + 1]) score += 3;
      }
    }

    // Rule 3: finder-like 1:1:3:1:1 patterns with four light modules beside them.
    var p1 = [true, false, true, true, true, false, true, false, false, false, false];
    var p2 = [false, false, false, false, true, false, true, true, true, false, true];
    var matches = function (get) {
      for (var start = 0; start <= size - 11; start++) {
        var ok1 = true;
        var ok2 = true;
        for (var i = 0; i < 11; i++) {
          var bit = get(start + i);
          if (bit !== p1[i]) ok1 = false;
          if (bit !== p2[i]) ok2 = false;
          if (!ok1 && !ok2) break;
        }
        if (ok1) score += 40;
        if (ok2) score += 40;
      }
    };
    for (r = 0; r < size; r++) {
      matches(function (col) { return m[r][col]; });
    }
    for (c = 0; c < size; c++) {
      matches(function (row) { return m[row][c]; });
    }

    // Rule 4: departure from a 50 percent dark balance, in steps of 5 percent.
    var percent = dark * 100 / (size * size);
    score += Math.floor(Math.abs(percent - 50) / 5) * 10;
    return score;
  }

  function matrix(text, options) {
    var value = String(text == null ? '' : text);
    if (!value) throw new Error('empty QR text');
    var level = levelFromOptions(options);
    var bytes = utf8(value);
    var hasEci = false;
    for (var i = 0; i < bytes.length; i++) {
      if (bytes[i] > 127) { hasEci = true; break; }
    }
    var version = versionFor(bytes.length, hasEci, level);
    if (!version) throw new Error('QR text is too long');
    var raw = rawMatrix(bytes, version, level, hasEci);
    var best = null;
    var bestScore = Infinity;
    for (var mask = 0; mask < 8; mask++) {
      var candidate = maskedMatrix(raw, level, mask);
      var score = penalty(candidate);
      if (score < bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    return best;
  }

  function svg(text, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var margin = Math.max(0, Math.min(16, Math.floor(Number(opts.margin == null ? 4 : opts.margin))));
    if (!isFinite(margin)) margin = 4;
    var level = levelFromOptions(opts);
    var m = matrix(text, { level: level });
    var count = m.length;
    var dim = count + margin * 2;
    var path = '';
    for (var r = 0; r < count; r++) {
      for (var c = 0; c < count;) {
        if (!m[r][c]) { c++; continue; }
        var start = c;
        while (c < count && m[r][c]) c++;
        var len = c - start;
        path += 'M' + (start + margin) + ' ' + (r + margin) + 'h' + len + 'v1h-' + len + 'z';
      }
    }
    return '<svg viewBox="0 0 ' + dim + ' ' + dim + '" xmlns="http://www.w3.org/2000/svg"' +
      ' shape-rendering="crispEdges"><rect width="' + dim + '" height="' + dim +
      '" fill="#fff"/><path d="' + path + '" fill="#000"/></svg>';
  }

  function dataUrl(text, options) {
    return 'data:image/svg+xml;base64,' + btoa(svg(text, options));
  }

  AuroraDocs.registerPlugin({
    name: 'qr-code',
    displayName: 'QR code',
    strings: strings,

    init: function (ed) {
      var t = ed.t.bind(ed);

      function buildFigure(value, options) {
        var opts = options && typeof options === 'object' ? options : {};
        var level = normaliseLevel(opts.level);
        var markup = svg(value, { level: level });
        var size = Math.max(64, Math.min(640, Math.floor(Number(opts.size)) || 220));
        var figure = document.createElement('figure');
        figure.className = 'ad-qr';
        figure.setAttribute('data-ad-qr', value);
        figure.setAttribute('data-ad-qr-level', level);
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
        return figure;
      }

      function insert(text, options) {
        var value = String(text == null ? '' : text).trim();
        if (!value) return null;
        var opts = options && typeof options === 'object' ? options : {};
        var level = normaliseLevel(opts.level);
        var bytes = utf8(value);
        var nonAscii = false;
        for (var i = 0; i < bytes.length; i++) if (bytes[i] > 127) { nonAscii = true; break; }
        if (bytes.length > maxLengthFor(level, nonAscii)) return null;
        var figure = buildFigure(value, opts);
        if (ed._restoreRange) ed._restoreRange();
        ed.insertHTML(figure.outerHTML);
        ed.notify(t('qrInserted'), 'ok', 1500);
        return figure;
      }

      function findFigure(node) {
        var el = node;
        if (el && el.nodeType !== 1) el = el.parentElement;
        if (!el || !el.closest) return null;
        var fig = el.closest('.ad-qr');
        return fig && ed.editable.contains(fig) ? fig : null;
      }

      function figureAtCaret() {
        var range = ed._currentRange ? ed._currentRange() : null;
        if (range && range.startContainer) {
          var found = findFigure(range.startContainer);
          if (found) return found;
        }
        var sel = window.getSelection && window.getSelection();
        if (sel && sel.rangeCount && ed.editable.contains(sel.anchorNode)) {
          return findFigure(sel.anchorNode);
        }
        return null;
      }

      function readFigure(fig) {
        var img = fig.querySelector('img.ad-qr-img') || fig.querySelector('img');
        var text = fig.getAttribute('data-ad-qr');
        if (text == null && img) text = img.getAttribute('data-ad-qr');
        var level = fig.getAttribute('data-ad-qr-level');
        if (!level && img) level = img.getAttribute('data-ad-qr-level');
        var cap = fig.querySelector('figcaption');
        var width = img ? parseInt(img.getAttribute('width'), 10) : 220;
        return {
          text: String(text == null ? '' : text),
          level: normaliseLevel(level),
          caption: cap ? String(cap.textContent || '') : '',
          size: isFinite(width) && width > 0 ? width : 220
        };
      }

      function replaceFigure(oldFigure, figure) {
        if (ed._pushHistory) ed._pushHistory();
        oldFigure.parentNode.replaceChild(figure, oldFigure);
        ed.afterEdit();
        ed.notify(t('qrUpdated'), 'ok', 1500);
        return figure;
      }

      function edit(target) {
        var fig = target ? findFigure(target) : figureAtCaret();
        if (!fig) {
          ed.notify(t('qrNoQr'), 'error');
          return false;
        }
        ed.openModal('qr-code', { title: 'qrTitleEdit', figure: fig });
        return true;
      }

      ed.registerModal('qr-code', function (api, opts) {
        var kit = AuroraDocs.dialog;
        var oldFigure = opts && opts.figure && opts.figure.parentNode && ed.editable.contains(opts.figure)
          ? opts.figure : null;
        var initial = oldFigure ? readFigure(oldFigure) : null;
        var selected = window.getSelection && window.getSelection();
        var picked = !initial && selected && !selected.isCollapsed && ed.editable.contains(selected.anchorNode)
          ? selected.toString().trim() : '';
        var data = kit.input('text', initial ? initial.text : picked,
          { 'aria-label': t('qrData'), placeholder: 'https://…' });
        var caption = kit.input('text', initial ? initial.caption : '', { 'aria-label': t('qrCaption') });
        var level = kit.select([
          ['L', t('qrLevelLow')], ['M', t('qrLevelMedium')],
          ['Q', t('qrLevelQuartile')], ['H', t('qrLevelHigh')]
        ], { 'aria-label': t('qrLevel') }, initial ? initial.level : 'L');
        var sizeChoices = [
          [String(160), t('qrSizeSmall')], [String(220), t('qrSizeMedium')], [String(320), t('qrSizeLarge')]
        ];
        if (initial && !sizeChoices.some(function (item) { return item[0] === String(initial.size); })) {
          sizeChoices.push([String(initial.size), initial.size + ' px']);
        }
        var size = kit.select(sizeChoices, { 'aria-label': t('qrSize') }, initial ? String(initial.size) : '220');
        var hint = kit.hint(t('qrDataHint', { bytes: maxBytesFor(initial ? initial.level : 'L') }));
        function updateHint() {
          hint.textContent = t('qrDataHint', { bytes: maxBytesFor(level.value) });
        }
        level.addEventListener('change', updateHint);
        api.body.appendChild(kit.field(t('qrData'), data));
        api.body.appendChild(hint);
        api.body.appendChild(kit.field(t('qrLevel'), level));
        api.body.appendChild(kit.field(t('qrCaption'), caption));
        api.body.appendChild(kit.field(t('qrSize'), size));
        kit.foot(api, oldFigure ? t('qrUpdate') : t('qrInsert'), function () {
          var value = data.value.trim();
          if (!value) { ed.notify(t('qrEmpty'), 'error'); data.focus(); return; }
          var bytes = utf8(value);
          var nonAscii = false;
          for (var i = 0; i < bytes.length; i++) if (bytes[i] > 127) { nonAscii = true; break; }
          var chosen = normaliseLevel(level.value);
          if (bytes.length > maxLengthFor(chosen, nonAscii)) {
            ed.notify(t('qrTooLong'), 'error');
            data.focus();
            return;
          }
          api.close();
          var figure = buildFigure(value, {
            caption: caption.value, size: Number(size.value), level: chosen
          });
          if (oldFigure) replaceFigure(oldFigure, figure);
          else insert(value, { caption: caption.value, size: Number(size.value), level: chosen });
        });
        kit.focus(data);
      });

      function onDoubleClick(event) {
        var fig = findFigure(event.target);
        if (!fig) return;
        event.preventDefault();
        edit(fig);
      }
      ed.editable.addEventListener('dblclick', onDoubleClick);
      ed.on('destroy', function () {
        ed.editable.removeEventListener('dblclick', onDoubleClick);
      });

      ed.addCommand({
        name: 'qrCode', group: 'insert', type: 'button', label: 'qrCode', icon: 'link',
        run: function () {
          if (figureAtCaret()) edit();
          else ed.openModal('qr-code', { title: 'qrTitle' });
        }
      });

      return {
        matrix: matrix,
        svg: svg,
        dataUrl: dataUrl,
        insert: insert,
        edit: edit,
        maxBytes: MAX_BYTES,
        maxBytesFor: maxBytesFor
      };
    }
  });
})(window.AuroraDocs);
