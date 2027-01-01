/* AuroraDocs server-side export.
 *
 * The browser plugins build Word (.docx), EPUB, OpenDocument (.odt) and email HTML in the page.
 * A publishing job runs with no DOM, so this module builds the same shapes in Node 22 with only
 * built-ins: a small HTML tree over the sanitised markup, a deterministic ZIP writer and an XML
 * serialiser for each package.
 *
 *   import { toDocx, toEpub, toOdt, toEmailHtml, toEmailText } from './server/export.mjs';
 *   const docx = await toDocx(html, { title: 'Report', author: 'Ada' });
 *
 * Every function sanitises the input with server/render.mjs first, so a script, an event handler
 * or a javascript: URL never enters an export. Pictures are embedded from data: URLs or an
 * `assets` map by default; `allowFetch: true` with `allowedHosts` uses server/safe-fetch.mjs for
 * remote pictures. Output is deterministic: the same input and options give identical bytes,
 * with a fixed date unless `date` is set.
 */
import { deflateRawSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { sanitize, emailMarkup, toText } from './render.mjs';
import { fetchSafe } from './safe-fetch.mjs';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const EPUB_MIME = 'application/epub+zip';
const ODT_MIME = 'application/vnd.oasis.opendocument.text';
const FIXED_DATE = '1980-01-01T00:00:00Z';
const FIXED_ISO = '1980-01-01T00:00:00.000Z';
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MIME_EXT = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp',
  'image/svg+xml': 'svg', 'image/bmp': 'bmp'
};
const EXT_MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp'
};

/* ---------- small utilities ---------- */

function escapeXml(value) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function sha256(text) {
  return createHash('sha256').update(String(text)).digest();
}

/** A stable UUID-shaped identifier derived from the inputs, so exports are reproducible. */
function stableUuid(text) {
  const bytes = sha256(text);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.subarray(0, 16).toString('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

function isoDate(options) {
  const raw = options && options.date;
  if (raw instanceof Date && Number.isFinite(raw.getTime())) return raw.toISOString();
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  }
  return FIXED_ISO;
}

function langTag(value) {
  const tag = String(value == null ? '' : value).trim();
  return /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(tag) ? tag : 'en';
}

function slug(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function baseOptions(options) {
  const o = options && typeof options === 'object' ? options : {};
  const title = String(o.title == null ? '' : o.title).trim() || 'Document';
  const author = String(o.author == null ? '' : o.author).trim();
  return {
    title,
    author,
    subject: String(o.subject == null ? '' : o.subject).trim(),
    description: String(o.description == null ? '' : o.description).trim().slice(0, 1000),
    date: isoDate(o),
    lang: langTag(o.lang),
    version: String(o.version == null ? '' : o.version).trim(),
    identifier: String(o.identifier == null ? '' : o.identifier).trim(),
    assets: o.assets,
    allowFetch: o.allowFetch === true,
    allowedHosts: o.allowedHosts || [],
    maxImageBytes: Number(o.maxImageBytes) > 0 ? Number(o.maxImageBytes) : MAX_IMAGE_BYTES,
    chapterLevel: clampLevel(o.chapterLevel, 1),
    tocDepth: clampLevel(o.tocDepth, 1),
    compress: o.compress !== false
  };
}

function clampLevel(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(6, Math.floor(n)));
}

/* ---------- deterministic ZIP writer (stored + deflated) ---------- */

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function dosTime(options) {
  let d = new Date(options.date);
  if (!Number.isFinite(d.getTime()) || d.getUTCFullYear() < 1980) d = new Date(FIXED_DATE);
  const year = Math.min(2107, d.getUTCFullYear());
  const date = ((year - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
  const time = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1);
  return { date, time };
}

function shouldDeflate(name, data) {
  if (/\.(png|jpe?g|gif|webp|bmp|zip)$/i.test(name)) return false;
  return data.length > 64;
}

/** Files: [{ name, data: Buffer|string, store?: boolean }]. Bucket order is kept. */
function makeZip(files, options = {}) {
  const { date, time } = dosTime(options);
  const compress = options.compress !== false;
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(String(file.name), 'utf8');
    const data = Buffer.isBuffer(file.data) ? file.data
      : file.data instanceof Uint8Array ? Buffer.from(file.data)
        : Buffer.from(String(file.data == null ? '' : file.data), 'utf8');
    const crc = crc32(data);
    let method = 0;
    let payload = data;
    if (compress && file.store !== true && shouldDeflate(file.name, data)) {
      const deflated = deflateRawSync(data, { level: 9 });
      if (deflated.length < data.length) { method = 8; payload = deflated; }
    }
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, payload);
    centrals.push({ name, method, crc, csize: payload.length, usize: data.length, offset });
    offset += local.length + name.length + payload.length;
  }
  const centralParts = [];
  let centralSize = 0;
  for (const entry of centrals) {
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(20, 6);
    head.writeUInt16LE(0x0800, 8);
    head.writeUInt16LE(entry.method, 10);
    head.writeUInt16LE(time, 12);
    head.writeUInt16LE(date, 14);
    head.writeUInt32LE(entry.crc, 16);
    head.writeUInt32LE(entry.csize, 20);
    head.writeUInt32LE(entry.usize, 24);
    head.writeUInt16LE(entry.name.length, 28);
    head.writeUInt16LE(0, 30);
    head.writeUInt16LE(0, 32);
    head.writeUInt16LE(0, 34);
    head.writeUInt16LE(0, 36);
    head.writeUInt32LE(0, 38);
    head.writeUInt32LE(entry.offset, 42);
    centralParts.push(head, entry.name);
    centralSize += head.length + entry.name.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(centrals.length, 8);
  end.writeUInt16LE(centrals.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...locals, ...centralParts, end]);
}

/* ---------- HTML tree over sanitised markup ---------- */

const VOID = new Set(['br', 'hr', 'img', 'col', 'source', 'input']);
const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00A0', colon: ':',
  sol: '/', period: '.', percnt: '%', lpar: '(', rpar: ')', excl: '!', tab: '\t', newline: '\n'
};

function decodeEntities(value) {
  return String(value == null ? '' : value).replace(/&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([a-zA-Z][a-zA-Z0-9]+));/g,
    (match, dec, hex, name) => {
      if (dec !== undefined || hex !== undefined) {
        const code = dec !== undefined ? Number(dec) : parseInt(hex, 16);
        if (Number.isFinite(code) && code > 0 && code <= 0x10FFFF) return String.fromCodePoint(code);
        return match;
      }
      const key = String(name).toLowerCase();
      return Object.prototype.hasOwnProperty.call(NAMED, key) ? NAMED[key] : match;
    });
}

function parseAttrs(body) {
  const attrs = {};
  const re = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m;
  while ((m = re.exec(body || ''))) {
    if (!m[1]) continue;
    const raw = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : '';
    attrs[m[1].toLowerCase()] = decodeEntities(raw);
  }
  return attrs;
}

function parseTree(html) {
  const clean = sanitize(html == null ? '' : html, { allowYouTube: false });
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  const appendText = (text) => {
    if (!text) return;
    const parent = stack[stack.length - 1];
    parent.children.push({ tag: '#text', text: decodeEntities(text) });
  };
  let i = 0;
  while (i < clean.length) {
    const lt = clean.indexOf('<', i);
    if (lt < 0) { appendText(clean.slice(i)); break; }
    if (lt > i) appendText(clean.slice(i, lt));
    if (clean.startsWith('<!--', lt)) {
      const end = clean.indexOf('-->', lt + 4);
      i = end < 0 ? clean.length : end + 3;
      continue;
    }
    if (clean.charAt(lt + 1) === '/') {
      const end = clean.indexOf('>', lt);
      if (end < 0) break;
      const name = clean.slice(lt + 2, end).trim().toLowerCase();
      for (let s = stack.length - 1; s > 0; s--) {
        if (stack[s].tag === name) { stack.length = s; break; }
      }
      i = end + 1;
      continue;
    }
    let j = lt + 1;
    let quote = null;
    while (j < clean.length) {
      const ch = clean.charAt(j);
      if (quote) { if (ch === quote) quote = null; }
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '>') break;
      j++;
    }
    if (j >= clean.length) { appendText(clean.slice(lt)); break; }
    const raw = clean.slice(lt + 1, j).trim();
    const selfClose = /\/\s*$/.test(raw);
    const body = selfClose ? raw.replace(/\/\s*$/, '') : raw;
    const m = /^([a-zA-Z][a-zA-Z0-9:-]*)/.exec(body);
    if (m) {
      const tag = m[1].toLowerCase();
      const node = { tag, attrs: parseAttrs(body.slice(m[0].length)), children: [] };
      stack[stack.length - 1].children.push(node);
      if (!VOID.has(tag) && !selfClose) stack.push(node);
    }
    i = j + 1;
  }
  return root;
}

function isElement(node, tag) {
  return node && node.tag !== '#text' && (!tag || node.tag === tag);
}

function textContent(node) {
  if (!node) return '';
  if (node.tag === '#text') return node.text || '';
  return (node.children || []).map(textContent).join('');
}

function findAll(node, tag, out = []) {
  for (const child of node.children || []) {
    if (child.tag === '#text') continue;
    if (!tag || child.tag === tag) out.push(child);
    findAll(child, tag, out);
  }
  return out;
}

function hasClass(node, name) {
  const cls = String((node.attrs && node.attrs.class) || '');
  return cls.split(/\s+/).includes(name);
}

function styleMap(node) {
  const out = {};
  const text = String((node.attrs && node.attrs.style) || '');
  for (const decl of text.split(';')) {
    const at = decl.indexOf(':');
    if (at < 0) continue;
    out[decl.slice(0, at).trim().toLowerCase()] = decl.slice(at + 1).trim();
  }
  return out;
}

/* ---------- pictures ---------- */

function normalizeMime(value, src) {
  const mime = String(value == null ? '' : value).split(';', 1)[0].trim().toLowerCase();
  if (MIME_EXT[mime]) return mime === 'image/jpg' ? 'image/jpeg' : mime;
  const fromSrc = /\.([a-z0-9]+)(?:[?#].*)?$/i.exec(String(src || ''));
  if (fromSrc && EXT_MIME[fromSrc[1].toLowerCase()]) return EXT_MIME[fromSrc[1].toLowerCase()];
  return '';
}

function sniffMime(bytes) {
  if (!bytes || bytes.length < 4) return '';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return 'image/png';
  if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return 'image/jpeg';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
  if (bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (bytes.subarray(0, 2).toString('latin1') === 'BM') return 'image/bmp';
  const head = bytes.subarray(0, 256).toString('utf8').trimStart();
  if (/^<svg[\s>]/i.test(head) || (/^<\?xml/i.test(head) && /<svg[\s>]/i.test(bytes.subarray(0, 1024).toString('utf8')))) return 'image/svg+xml';
  return '';
}

function decodeDataUrl(src) {
  const match = /^data:([^;,]*)(;base64)?,([\s\S]*)$/i.exec(String(src || ''));
  if (!match) return null;
  const mime = match[1] || '';
  if (match[2]) return { bytes: Buffer.from(match[3].replace(/\s+/g, ''), 'base64'), mime };
  try { return { bytes: Buffer.from(decodeURIComponent(match[3]), 'utf8'), mime }; }
  catch (err) { return { bytes: Buffer.from(match[3], 'utf8'), mime }; }
}

function assetFrom(options, src) {
  const assets = options.assets;
  if (!assets) return null;
  let value;
  if (assets instanceof Map) value = assets.get(src);
  else if (typeof assets === 'object' && Object.prototype.hasOwnProperty.call(assets, src)) value = assets[src];
  else if (typeof assets === 'function') value = assets(src);
  if (value == null) return null;
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
    const bytes = Buffer.from(value);
    return { bytes, mime: sniffMime(bytes) || normalizeMime('', src) };
  }
  if (typeof value === 'string') {
    const bytes = Buffer.from(value.replace(/^data:[^,]*,/, ''), /^data:.*;base64,/i.test(value) ? 'base64' : 'utf8');
    return { bytes, mime: sniffMime(bytes) || normalizeMime((/^data:([^;,]+)/i.exec(value) || [])[1], src) };
  }
  if (typeof value === 'object' && value.bytes != null) {
    const bytes = Buffer.isBuffer(value.bytes) ? value.bytes : Buffer.from(value.bytes);
    return { bytes, mime: value.mime || value.type || sniffMime(bytes) || '' };
  }
  return null;
}

async function resolveImages(root, options) {
  const map = new Map();
  const list = [];
  for (const node of findAll(root, 'img')) {
    const src = String((node.attrs && node.attrs.src) || '').trim();
    if (!src) continue;
    let found = null;
    if (/^data:/i.test(src)) found = decodeDataUrl(src);
    if (!found) found = assetFrom(options, src);
    if (!found && options.allowFetch && /^https?:\/\//i.test(src)) {
      try {
        const result = await fetchSafe(src, {
          allowedHosts: options.allowedHosts,
          allowedMimeTypes: ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml', 'image/bmp'],
          maxBytes: options.maxImageBytes
        });
        if (result && result.status >= 200 && result.status < 300 && result.body && result.body.length) {
          found = { bytes: result.body, mime: result.contentType };
        }
      } catch (err) { /* an unreachable picture is skipped, not a failed export */ }
    }
    if (!found || !found.bytes || !found.bytes.length) continue;
    const mime = normalizeMime(found.mime, src) || sniffMime(found.bytes);
    if (!mime || !MIME_EXT[mime]) continue;
    const item = {
      node,
      mime,
      bytes: Buffer.from(found.bytes),
      name: 'image' + (list.length + 1) + '.' + MIME_EXT[mime]
    };
    map.set(node, item);
    list.push(item);
  }
  return { map, list };
}

/* ---------- DOCX ---------- */

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const DOCX_NS = 'xmlns:w="' + W_NS + '" xmlns:r="' + R_NS + '" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

function docxRun(text, style) {
  if (!text) return '';
  const props = [];
  if (style.href) props.push('<w:rStyle w:val="Hyperlink"/>');
  if (style.bold) props.push('<w:b/>');
  if (style.italic) props.push('<w:i/>');
  if (style.underline) props.push('<w:u w:val="single"/>');
  if (style.strike) props.push('<w:strike/>');
  if (style.sub) props.push('<w:vertAlign w:val="subscript"/>');
  if (style.sup) props.push('<w:vertAlign w:val="superscript"/>');
  if (style.code) props.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>');
  if (style.color && /^[0-9a-f]{6}$/i.test(style.color)) props.push('<w:color w:val="' + style.color.toUpperCase() + '"/>');
  const rPr = props.length ? '<w:rPr>' + props.join('') + '</w:rPr>' : '';
  const parts = String(text).split(/\r?\n/);
  return parts.map((part, i) => (i ? '<w:r><w:br/></w:r>' : '') + '<w:r>' + rPr
    + '<w:t xml:space="preserve">' + escapeXml(part) + '</w:t></w:r>').join('');
}

function docxColor(value) {
  const raw = String(value || '').trim().toLowerCase();
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(raw);
  if (!m) return '';
  let hex = m[1];
  if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  return hex;
}

function docxContext(options) {
  return {
    options, links: new Map(), linkList: [], images: [], nextRid: 3,
    numbering: new Map(), numberingDefs: [], imageCounter: 0, drawingId: 100
  };
}

function docxLink(ctx, href) {
  if (!href) return '';
  if (ctx.links.has(href)) return ctx.links.get(href);
  const id = 'rId' + ctx.nextRid++;
  ctx.links.set(href, id);
  ctx.linkList.push({ id, href });
  return id;
}

function docxNumbering(list, ctx) {
  let fmt = 'bullet';
  if (list.tag === 'ol') {
    fmt = ({ a: 'lowerLetter', A: 'upperLetter', i: 'lowerRoman', I: 'upperRoman' })[String(list.attrs.type || '')] || 'decimal';
  }
  const start = Math.max(1, parseInt(list.attrs.start || '', 10) || 1);
  const key = fmt + ':' + start;
  if (ctx.numbering.has(key)) return ctx.numbering.get(key).numId;
  const index = ctx.numberingDefs.length;
  const numId = index + 1;
  ctx.numberingDefs.push({ abstractId: index, numId, fmt, start });
  ctx.numbering.set(key, { numId, index });
  return numId;
}

function docxTableWidth(node) {
  const cols = [];
  for (const row of node.children.filter((c) => c.tag === 'tr')) {
    let count = 0;
    for (const cell of row.children.filter((c) => c.tag === 'td' || c.tag === 'th')) {
      count += Math.max(1, parseInt(cell.attrs.colspan || '1', 10) || 1);
    }
    cols.push(count);
  }
  return Math.max(1, ...cols);
}

function docxInline(nodes, ctx, style) {
  let out = '';
  for (const node of nodes || []) {
    if (node.tag === '#text') { out += docxRun(node.text, style); continue; }
    const tag = node.tag;
    if (tag === 'br') { out += '<w:r><w:br/></w:r>'; continue; }
    if (tag === 'img') {
      const item = ctx.imageMap && ctx.imageMap.get(node);
      if (!item) continue;
      const wPx = Math.max(1, parseInt(node.attrs.width || '', 10) || 100);
      const hPx = Math.max(1, parseInt(node.attrs.height || '', 10) || Math.round(wPx * 0.75));
      const cx = Math.round(wPx * 9525);
      const cy = Math.round(hPx * 9525);
      const rid = 'rId' + ctx.nextRid++;
      item.rid = rid;
      const id = ++ctx.drawingId;
      const alt = node.attrs.alt || '';
      out += '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">'
        + '<wp:extent cx="' + cx + '" cy="' + cy + '"/>'
        + '<wp:docPr id="' + id + '" name="Picture ' + id + '" descr="' + escapeXml(alt) + '"/>'
        + '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
        + '<pic:pic><pic:nvPicPr><pic:cNvPr id="' + id + '" name="' + escapeXml(item.name) + '"/>'
        + '<pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="' + rid + '"/>'
        + '<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr>'
        + '<a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>'
        + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>'
        + '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
      continue;
    }
    if (tag === 'a') {
      const href = String(node.attrs.href || '');
      if (!href) { out += docxInline(node.children, ctx, style); continue; }
      if (href.startsWith('#')) {
        out += '<w:hyperlink w:anchor="' + escapeXml(href.slice(1)) + '">'
          + docxInline(node.children, ctx, { ...style, href }) + '</w:hyperlink>';
      } else {
        const id = docxLink(ctx, href);
        out += '<w:hyperlink r:id="' + id + '" w:history="1">'
          + docxInline(node.children, ctx, { ...style, href }) + '</w:hyperlink>';
      }
      continue;
    }
    const next = { ...style };
    if (tag === 'strong' || tag === 'b') next.bold = true;
    else if (tag === 'em' || tag === 'i') next.italic = true;
    else if (tag === 'u') next.underline = true;
    else if (tag === 's' || tag === 'strike' || tag === 'del') next.strike = true;
    else if (tag === 'sub') next.sub = true;
    else if (tag === 'sup') next.sup = true;
    else if (tag === 'code') next.code = true;
    const inlineStyle = styleMap(node);
    if (inlineStyle.color) next.color = docxColor(inlineStyle.color);
    if (inlineStyle['font-weight'] && /^(bold|[6-9]00)$/i.test(inlineStyle['font-weight'])) next.bold = true;
    if (inlineStyle['font-style'] === 'italic') next.italic = true;
    if (inlineStyle['text-decoration'] && /underline/.test(inlineStyle['text-decoration'])) next.underline = true;
    out += docxInline(node.children, ctx, next);
  }
  return out;
}

function docxParagraph(node, ctx, style, numId, level) {
  const pPr = [];
  if (style) pPr.push('<w:pStyle w:val="' + style + '"/>');
  if (numId) pPr.push('<w:numPr><w:ilvl w:val="' + Math.min(8, level || 0) + '"/><w:numId w:val="' + numId + '"/></w:numPr>');
  const sm = styleMap(node);
  const jc = ({ left: 'left', right: 'right', center: 'center', justify: 'both' })[String(sm['text-align'] || node.attrs.align || '').toLowerCase()];
  if (jc) pPr.push('<w:jc w:val="' + jc + '"/>');
  return '<w:p>' + (pPr.length ? '<w:pPr>' + pPr.join('') + '</w:pPr>' : '') + docxInline(node.children, ctx, {}) + '</w:p>';
}

function docxBlocks(nodes, ctx, level = 0) {
  let out = '';
  for (const node of nodes || []) {
    if (node.tag === '#text') {
      if (String(node.text || '').trim()) out += docxParagraph({ tag: 'p', attrs: {}, children: [node] }, ctx, null, 0, 0);
      continue;
    }
    const tag = node.tag;
    if (/^h[1-6]$/.test(tag)) {
      out += docxParagraph(node, ctx, 'Heading' + tag.charAt(1), 0, 0);
    } else if (tag === 'p') {
      const sm = styleMap(node);
      if (/(?:^|;)\s*page-break-(?:before|after)\s*:\s*always/i.test(node.attrs.style || '')
          || sm['page-break-before'] === 'always' || sm['page-break-after'] === 'always') {
        out += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
      }
      out += docxParagraph(node, ctx, null, 0, 0);
    } else if (tag === 'ul' || tag === 'ol') {
      const numId = docxNumbering(node, ctx);
      for (const item of node.children) {
        if (item.tag !== 'li') { out += docxBlocks([item], ctx, level); continue; }
        const inline = [];
        const nested = [];
        for (const child of item.children) {
          if (child.tag === 'ul' || child.tag === 'ol') nested.push(child);
          else inline.push(child);
        }
        out += docxParagraph({ tag: 'p', attrs: {}, children: inline }, ctx, 'ListParagraph', numId, level);
        out += docxBlocks(nested, ctx, Math.min(8, level + 1));
      }
    } else if (tag === 'table') {
      out += docxTable(node, ctx);
    } else if (tag === 'blockquote') {
      for (const child of node.children || []) {
        if (child.tag === '#text') { if (String(child.text || '').trim()) out += docxParagraph({ tag: 'p', attrs: {}, children: [child] }, ctx, 'Quote', 0, 0); }
        else if (child.tag === 'p' || /^h[1-6]$/.test(child.tag)) out += docxParagraph(child, ctx, 'Quote', 0, 0);
        else out += docxBlocks([child], ctx, level);
      }
    } else if (tag === 'pre') {
      const text = textContent(node).replace(/\r\n?/g, '\n');
      for (const line of text.split('\n')) {
        out += '<w:p><w:pPr><w:pStyle w:val="Preformatted"/></w:pPr>'
          + (line ? '<w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/></w:rPr><w:t xml:space="preserve">' + escapeXml(line) + '</w:t></w:r>' : '') + '</w:p>';
      }
    } else if (tag === 'img') {
      out += docxParagraph({ tag: 'p', attrs: {}, children: [node] }, ctx, null, 0, 0);
    } else if (tag === 'figure') {
      out += docxBlocks(node.children, ctx, level);
    } else if (tag === 'figcaption') {
      out += docxParagraph(node, ctx, 'Caption', 0, 0);
    } else if (tag === 'hr') {
      if (hasClass(node, 'page-break')) out += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
      else out += '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="auto"/></w:pBdr></w:pPr></w:p>';
    } else if (tag === 'div' || tag === 'section' || tag === 'details' || node.children.some((c) => isBlockTag(c))) {
      if (node.children.some((c) => isBlockTag(c))) out += docxBlocks(node.children, ctx, level);
      else out += docxParagraph(node, ctx, null, 0, 0);
    } else if (node.children.length) {
      out += docxParagraph(node, ctx, null, 0, 0);
    }
  }
  return out;
}

function isBlockTag(node) {
  if (!node || node.tag === '#text') return false;
  return ['p', 'div', 'section', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'table',
    'blockquote', 'pre', 'hr', 'figure', 'figcaption', 'details', 'form', 'fieldset'].includes(node.tag);
}

function docxTable(node, ctx) {
  const rows = findAll(node, 'tr');
  const cols = docxTableWidth(node);
  let out = '<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/>'
    + '<w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/>'
    + '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/>'
    + '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr><w:tblGrid>';
  for (let i = 0; i < cols; i++) out += '<w:gridCol w:w="' + Math.round(9000 / cols) + '"/>';
  out += '</w:tblGrid>';
  for (const row of rows) {
    const cells = row.children.filter((c) => c.tag === 'td' || c.tag === 'th');
    const hasHeader = cells.some((c) => c.tag === 'th');
    out += '<w:tr>' + (hasHeader ? '<w:trPr><w:tblHeader/></w:trPr>' : '');
    for (const cell of cells) {
      const span = Math.max(1, parseInt(cell.attrs.colspan || '1', 10) || 1);
      const inner = [];
      const blocks = cell.children.filter((c) => isBlockTag(c) || c.tag === 'ul' || c.tag === 'ol');
      if (blocks.length) {
        inner.push(docxBlocks(cell.children, ctx, 0));
      } else {
        const header = cell.tag === 'th';
        inner.push('<w:p>' + docxInline(cell.children, ctx, header ? { bold: true } : {}) + '</w:p>');
      }
      out += '<w:tc><w:tcPr>' + (span > 1 ? '<w:gridSpan w:val="' + span + '"/>' : '')
        + (cell.tag === 'th' ? '<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/>' : '') + '</w:tcPr>'
        + inner.join('') + '</w:tc>';
    }
    out += '</w:tr>';
  }
  return out + '</w:tbl>';
}

function docxNumberingXml(defs) {
  if (!defs.length) defs = [{ abstractId: 0, numId: 1, fmt: 'bullet', start: 1 }];
  const abstracts = defs.map((def) => {
    let levels = '';
    for (let lvl = 0; lvl < 9; lvl++) {
      const numFmt = def.fmt === 'bullet' ? 'bullet' : def.fmt;
      const text = def.fmt === 'bullet' ? '•' : '%' + (lvl + 1) + '.';
      levels += '<w:lvl w:ilvl="' + lvl + '"><w:start w:val="' + (lvl === 0 ? def.start : 1) + '"/>'
        + '<w:numFmt w:val="' + numFmt + '"/><w:lvlText w:val="' + text + '"/><w:lvlJc w:val="left"/>'
        + '<w:pPr><w:ind w:left="' + (720 + lvl * 360) + '" w:hanging="360"/></w:pPr></w:lvl>';
    }
    return '<w:abstractNum w:abstractNumId="' + def.abstractId + '">' + levels + '</w:abstractNum>';
  }).join('');
  const nums = defs.map((def) => '<w:num w:numId="' + def.numId + '"><w:abstractNumId w:val="' + def.abstractId + '"/>'
    + (def.start > 1 ? '<w:lvlOverride w:ilvl="0"><w:startOverride w:val="' + def.start + '"/></w:lvlOverride>' : '')
    + '</w:num>').join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="' + W_NS + '">' + abstracts + nums + '</w:numbering>';
}

/**
 * Builds a Word .docx package. Headings, paragraphs, inline formatting, links, lists, tables,
 * pictures, figures, captions, block quotes, code blocks and page breaks are mapped to
 * WordprocessingML. Returns Promise<Buffer>.
 */
export async function toDocx(html, options = {}) {
  const meta = baseOptions(options);
  const root = parseTree(html);
  const ctx = docxContext(meta);
  const images = await resolveImages(root, meta);
  ctx.imageMap = images.map;
  ctx.images = images.list;
  const body = docxBlocks(root.children, ctx, 0) || '<w:p/>';
  const header = String(meta.title);
  const core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '
    + 'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" '
    + 'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
    + '<dc:title>' + escapeXml(meta.title) + '</dc:title>'
    + '<dc:creator>' + escapeXml(meta.author || 'AuroraDocs') + '</dc:creator>'
    + (meta.subject ? '<dc:subject>' + escapeXml(meta.subject) + '</dc:subject>' : '')
    + (meta.description ? '<dc:description>' + escapeXml(meta.description) + '</dc:description>' : '')
    + '<dcterms:created xsi:type="dcterms:W3CDTF">' + escapeXml(meta.date) + '</dcterms:created>'
    + '<dcterms:modified xsi:type="dcterms:W3CDTF">' + escapeXml(meta.date) + '</dcterms:modified>'
    + '</cp:coreProperties>';
  const app = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">'
    + '<Application>AuroraDocs</Application></Properties>';
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<w:styles xmlns:w="' + W_NS + '"><w:docDefaults><w:rPrDefault><w:rPr>'
    + '<w:rFonts w:ascii="Aptos" w:hAnsi="Aptos"/><w:sz w:val="22"/><w:lang w:val="' + escapeXml(meta.lang) + '"/>'
    + '</w:rPr></w:rPrDefault></w:docDefaults>'
    + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="200" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="160" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Heading4"><w:name w:val="heading 4"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="3"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Heading5"><w:name w:val="heading 5"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="4"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Heading6"><w:name w:val="heading 6"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="5"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="720"/></w:pPr><w:rPr><w:i/><w:color w:val="595959"/></w:rPr></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="120"/></w:pPr><w:rPr><w:i/><w:sz w:val="18"/><w:color w:val="595959"/></w:rPr></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Preformatted"><w:name w:val="Preformatted"/><w:basedOn w:val="Normal"/><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/></w:rPr></w:style>'
    + '<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/></w:style>'
    + '<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>'
    + '<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/></w:style></w:styles>';
  const documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<w:document ' + DOCX_NS + '><w:body>' + body
    + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>'
    + '</w:body></w:document>';
  const numbering = docxNumberingXml(ctx.numberingDefs);
  const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
    + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>'
    + ctx.linkList.map((link) => '<Relationship Id="' + link.id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="' + escapeXml(link.href) + '" TargetMode="External"/>').join('')
    + ctx.images.map((image) => '<Relationship Id="' + image.rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + image.name + '"/>').join('')
    + '</Relationships>';
  const rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
    + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
    + '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>'
    + '</Relationships>';
  const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>'
    + '<Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/>'
    + '<Default Extension="webp" ContentType="image/webp"/><Default Extension="svg" ContentType="image/svg+xml"/>'
    + '<Default Extension="bmp" ContentType="image/bmp"/>'
    + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    + '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
    + '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>'
    + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
    + '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>'
    + '</Types>';
  const files = [
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'docProps/core.xml', data: core },
    { name: 'docProps/app.xml', data: app },
    { name: 'word/document.xml', data: documentXml },
    { name: 'word/styles.xml', data: styles },
    { name: 'word/numbering.xml', data: numbering },
    { name: 'word/_rels/document.xml.rels', data: rels }
  ];
  for (const image of ctx.images) files.push({ name: 'word/media/' + image.name, data: image.bytes, store: true });
  return makeZip(files, { date: meta.date, compress: meta.compress });
}

/* ---------- XHTML for EPUB ---------- */

const XHTML_ATTRS = {
  a: ['href', 'title'], img: ['src', 'alt', 'title', 'width', 'height'],
  td: ['colspan', 'rowspan', 'scope'], th: ['colspan', 'rowspan', 'scope'],
  ol: ['start', 'type'], li: ['value'], time: ['datetime'], '*': ['id', 'title', 'lang', 'dir', 'style']
};

function xhtmlAttrs(node, prefix) {
  const out = [];
  const allowed = (XHTML_ATTRS['*'] || []).concat(XHTML_ATTRS[node.tag] || []);
  const attrs = node.attrs || {};
  for (const name of Object.keys(attrs)) {
    if (!allowed.includes(name)) continue;
    let value = String(attrs[name] == null ? '' : attrs[name]);
    if (node.tag === 'img' && name === 'src' && prefix) value = attrs._exportSrc || value;
    out.push(' ' + name + '="' + escapeXml(value) + '"');
  }
  return out.join('');
}

function xhtmlNode(node, prefix, ctx) {
  if (node.tag === '#text') return escapeXml(node.text);
  if (node.tag === 'img') {
    const item = ctx.imageMap.get(node);
    if (!item) return '';
    return '<img src="' + escapeXml(prefix + item.name) + '" alt="' + escapeXml(node.attrs.alt || '')
      + '"' + (node.attrs.width ? ' width="' + escapeXml(node.attrs.width) + '"' : '')
      + (node.attrs.height ? ' height="' + escapeXml(node.attrs.height) + '"' : '') + '/>';
  }
  if (node.tag === 'br') return '<br/>';
  if (node.tag === 'hr') return '<hr/>';
  const tag = node.tag === 'figcaption' ? 'figcaption' : node.tag;
  const inner = (node.children || []).map((c) => xhtmlNode(c, prefix, ctx)).join('');
  return '<' + tag + xhtmlAttrs(node, prefix) + '>' + inner + '</' + tag + '>';
}

function headingLevel(node) {
  const m = /^h([1-6])$/.exec(node.tag || '');
  return m ? Number(m[1]) : 0;
}

function chunkChapters(root, meta) {
  const startLevels = [];
  for (const node of root.children) {
    const level = headingLevel(node);
    if (level && level <= meta.chapterLevel) startLevels.push(node);
  }
  const chapters = [];
  if (!startLevels.length) {
    const nodes = root.children.filter((n) => n.tag !== '#text' || String(n.text || '').trim());
    const content = nodes.slice();
    const firstHeading = content.find((n) => headingLevel(n));
    return { chapters: [{ title: headingLevel(firstHeading) ? textContent(firstHeading).trim() || meta.title : meta.title, nodes: content, needsTitle: !headingLevel(firstHeading) }] };
  }
  let current = null;
  for (const node of root.children) {
    const level = headingLevel(node);
    if (level && level <= meta.chapterLevel) {
      if (current) chapters.push(current);
      current = { title: textContent(node).trim() || meta.title, nodes: [node], needsTitle: false };
    } else if (current) {
      current.nodes.push(node);
    }
  }
  if (current) chapters.push(current);
  return { chapters };
}

function chapterToc(chapter, meta, usedIds, index) {
  const entries = [];
  for (const node of chapter.nodes) {
    const level = headingLevel(node);
    if (!level || level > meta.tocDepth || level > meta.chapterLevel) continue;
    if (node === chapter.nodes[0] && level <= meta.chapterLevel) continue;
    let id = node.attrs.id || '';
    if (!id || usedIds.has(id)) {
      id = slug(textContent(node)) || ('section-' + index + '-' + (entries.length + 1));
      let unique = id, n = 1;
      while (usedIds.has(unique)) unique = id + '-' + (++n);
      id = unique;
      node.attrs.id = id;
    }
    usedIds.add(id);
    entries.push({ id, title: textContent(node).trim() });
  }
  return entries;
}

const EPUB_STYLE = 'body{font-family:serif;line-height:1.5;margin:5%}h1,h2,h3,h4,h5,h6{font-family:sans-serif;line-height:1.25}'
  + 'h1{page-break-before:always}h1:first-child{page-break-before:auto}img{max-width:100%;height:auto}'
  + 'pre{white-space:pre-wrap;font-family:monospace;font-size:.9em}code{font-family:monospace}'
  + 'table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:.3em;text-align:left}'
  + 'blockquote{border-left:1px solid #999;margin-left:0;padding-left:1em;color:#444}'
  + 'figcaption{font-size:.9em;color:#444}';

/**
 * Builds an EPUB 3 package. Chapters split at the configured heading level, pictures are
 * embedded, navigation and package metadata follow the EPUB 3 shape. Returns Promise<Buffer>.
 */
export async function toEpub(html, options = {}) {
  const meta = baseOptions(options);
  const root = parseTree(html);
  const { chapters } = chunkChapters(root, meta);
  const images = await resolveImages(root, meta);
  const ctx = { imageMap: images.map };
  const usedIds = new Set();
  const files = [
    { name: 'mimetype', data: EPUB_MIME, store: true },
    { name: 'META-INF/container.xml', data: '<?xml version="1.0" encoding="UTF-8"?>'
      + '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">'
      + '<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>' }
  ];
  const manifest = [];
  const spine = [];
  let navItems = '';
  const includedImages = new Set();
  chapters.forEach((chapter, i) => {
    const href = 'chapter-' + (i + 1) + '.xhtml';
    const toc = chapterToc(chapter, meta, usedIds, i + 1);
    const body = chapter.nodes.map((n) => xhtmlNode(n, 'images/', ctx)).join('');
    files.push({
      name: 'OEBPS/' + href,
      data: '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n'
        + '<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="' + escapeXml(meta.lang) + '">'
        + '<head><title>' + escapeXml(chapter.title) + '</title>'
        + '<link rel="stylesheet" type="text/css" href="style.css"/></head>'
        + '<body>' + (chapter.needsTitle ? '<h1>' + escapeXml(chapter.title) + '</h1>' : '') + body + '</body></html>'
    });
    manifest.push('<item id="ch' + (i + 1) + '" href="' + href + '" media-type="application/xhtml+xml"/>');
    spine.push('<itemref idref="ch' + (i + 1) + '"/>');
    navItems += '<li><a href="' + href + '">' + escapeXml(chapter.title) + '</a>';
    if (toc.length) navItems += '<ol>' + toc.map((entry) =>
      '<li><a href="' + href + '#' + escapeXml(entry.id) + '">' + escapeXml(entry.title) + '</a></li>').join('') + '</ol>';
    navItems += '</li>';
  });
  for (const image of images.list) {
    if (includedImages.has(image.name)) continue;
    includedImages.add(image.name);
    files.push({ name: 'OEBPS/images/' + image.name, data: image.bytes, store: true });
    manifest.push('<item id="img' + includedImages.size + '" href="images/' + image.name + '" media-type="' + escapeXml(image.mime) + '"/>');
  }
  files.push({ name: 'OEBPS/style.css', data: EPUB_STYLE });
  files.push({
    name: 'OEBPS/nav.xhtml',
    data: '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n'
      + '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="' + escapeXml(meta.lang) + '">'
      + '<head><title>' + escapeXml(meta.title) + '</title></head><body>'
      + '<nav epub:type="toc" id="toc"><h1>' + escapeXml(meta.title) + '</h1><ol>' + navItems + '</ol></nav></body></html>'
  });
  const identifier = meta.identifier || ('urn:uuid:' + stableUuid(meta.title + '|' + meta.author + '|' + textContent(root)));
  const modified = meta.date.replace(/\.\d+Z$/, 'Z');
  const opf = '<?xml version="1.0" encoding="UTF-8"?>'
    + '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id" xml:lang="' + escapeXml(meta.lang) + '">'
    + '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">'
    + '<dc:identifier id="pub-id">' + escapeXml(identifier) + '</dc:identifier>'
    + '<dc:title>' + escapeXml(meta.title) + '</dc:title>'
    + (meta.author ? '<dc:creator>' + escapeXml(meta.author) + '</dc:creator>' : '')
    + '<dc:language>' + escapeXml(meta.lang) + '</dc:language>'
    + '<dc:date>' + escapeXml(meta.date) + '</dc:date>'
    + (meta.description ? '<dc:description>' + escapeXml(meta.description) + '</dc:description>' : '')
    + (meta.subject ? '<dc:subject>' + escapeXml(meta.subject) + '</dc:subject>' : '')
    + (meta.version ? '<meta property="schema:version">' + escapeXml(meta.version) + '</meta>' : '')
    + '<meta property="dcterms:modified">' + escapeXml(modified) + '</meta>'
    + '</metadata><manifest>'
    + '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>'
    + '<item id="css" href="style.css" media-type="text/css"/>'
    + manifest.join('') + '</manifest><spine>' + spine.join('') + '</spine></package>';
  files.push({ name: 'OEBPS/content.opf', data: opf });
  return makeZip(files, { date: meta.date, compress: meta.compress });
}

/* ---------- ODT ---------- */

const ODF_NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" '
  + 'xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" '
  + 'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" '
  + 'xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" '
  + 'xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" '
  + 'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" '
  + 'xmlns:xlink="http://www.w3.org/1999/xlink" '
  + 'xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"';

function odtInline(nodes, ctx, styles) {
  let out = '';
  for (const node of nodes || []) {
    if (node.tag === '#text') { out += escapeXml(node.text); continue; }
    const tag = node.tag;
    if (tag === 'br') { out += '<text:line-break/>'; continue; }
    if (tag === 'img') {
      const item = ctx.imageMap.get(node);
      if (!item) continue;
      const w = Math.max(1, parseInt(node.attrs.width || '', 10) || 240);
      const h = Math.max(1, parseInt(node.attrs.height || '', 10) || Math.round(w * 0.75));
      out += '<draw:frame draw:name="' + escapeXml(item.name) + '" text:anchor-type="as-char" '
        + 'svg:width="' + (w / 37.795).toFixed(2) + 'cm" svg:height="' + (h / 37.795).toFixed(2) + 'cm">'
        + '<draw:image xlink:href="Pictures/' + escapeXml(item.name) + '" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>';
      continue;
    }
    if (tag === 'a') {
      const href = String(node.attrs.href || '');
      if (!href) { out += odtInline(node.children, ctx, styles); continue; }
      out += '<text:a xlink:type="simple" xlink:href="' + escapeXml(href) + '">'
        + odtInline(node.children, ctx, styles) + '</text:a>';
      continue;
    }
    let name = '';
    if (tag === 'strong' || tag === 'b') name = 'Strong';
    else if (tag === 'em' || tag === 'i') name = 'Emphasis';
    else if (tag === 'u') name = 'Underline';
    else if (tag === 's' || tag === 'strike' || tag === 'del') name = 'Strike';
    else if (tag === 'code') name = 'Code';
    else if (tag === 'sub') name = 'Subscript';
    else if (tag === 'sup') name = 'Superscript';
    const inner = odtInline(node.children, ctx, styles);
    out += name ? '<text:span text:style-name="' + name + '">' + inner + '</text:span>' : inner;
  }
  return out;
}

function odtBlocks(nodes, ctx, state) {
  let out = '';
  for (const node of nodes || []) {
    if (node.tag === '#text') {
      if (String(node.text || '').trim()) out += '<text:p text:style-name="Standard">' + escapeXml(node.text) + '</text:p>';
      continue;
    }
    const tag = node.tag;
    if (/^h[1-6]$/.test(tag)) {
      const level = Number(tag.charAt(1));
      out += '<text:h text:style-name="Heading_20_' + level + '" text:outline-level="' + level + '">'
        + odtInline(node.children, ctx, state) + '</text:h>';
    } else if (tag === 'p') {
      const sm = styleMap(node);
      const style = (sm['page-break-before'] === 'always' || sm['page-break-after'] === 'always')
        ? 'Standard' : 'Standard';
      let prefix = '';
      if (sm['page-break-before'] === 'always' || sm['page-break-after'] === 'always') {
        prefix = '';
      }
      const align = sm['text-align'];
      const extra = align && ['left', 'right', 'center', 'justify'].includes(align)
        ? ' fo:text-align="' + align + '"' : '';
      out += '<text:p text:style-name="' + style + '"' + extra + '>' + prefix + odtInline(node.children, ctx, state) + '</text:p>';
      if (sm['page-break-after'] === 'always') out += '<text:p text:style-name="Standard" fo:break-after="page"><text:line-break/></text:p>';
    } else if (tag === 'ul' || tag === 'ol') {
      const listStyle = tag === 'ol' ? 'NumberList' : 'BulletList';
      out += '<text:list text:style-name="' + listStyle + '">';
      for (const item of node.children) {
        if (item.tag !== 'li') { out += odtBlocks([item], ctx, state); continue; }
        const blocks = item.children.some((c) => isBlockTag(c) || c.tag === 'ul' || c.tag === 'ol' || c.tag === 'table');
        out += '<text:list-item>' + (blocks ? odtBlocks(item.children, ctx, state)
          : '<text:p text:style-name="Standard">' + odtInline(item.children, ctx, state) + '</text:p>') + '</text:list-item>';
      }
      out += '</text:list>';
    } else if (tag === 'table') {
      state.tableSeq++;
      out += '<table:table table:name="Table' + state.tableSeq + '">';
      const rows = findAll(node, 'tr');
      for (const row of rows) {
        const cells = row.children.filter((c) => c.tag === 'td' || c.tag === 'th');
        const header = cells.some((c) => c.tag === 'th');
        if (header && row === rows[0]) out += '<table:table-header-rows>';
        out += '<table:table-row>';
        for (const cell of cells) {
          const span = Math.max(1, parseInt(cell.attrs.colspan || '1', 10) || 1);
          const blocks = cell.children.some((c) => isBlockTag(c) || c.tag === 'ul' || c.tag === 'ol');
          const inner = blocks ? odtBlocks(cell.children, ctx, state)
            : '<text:p text:style-name="' + (cell.tag === 'th' ? 'Table_20_Heading' : 'Standard') + '">'
              + odtInline(cell.children, ctx, state) + '</text:p>';
          out += '<table:table-cell office:value-type="string"' + (span > 1 ? ' table:number-columns-spanned="' + span + '"' : '') + '>' + inner + '</table:table-cell>';
        }
        out += '</table:table-row>';
        if (header && row === rows[0]) out += '</table:table-header-rows>';
      }
      out += '</table:table>';
    } else if (tag === 'blockquote') {
      out += '<text:p text:style-name="Quote">' + odtInline(node.children, ctx, state) + '</text:p>';
    } else if (tag === 'pre') {
      out += '<text:p text:style-name="Preformatted">' + escapeXml(textContent(node)).replace(/\n/g, '<text:line-break/>') + '</text:p>';
    } else if (tag === 'img') {
      out += '<text:p text:style-name="Standard">' + odtInline([node], ctx, state) + '</text:p>';
    } else if (tag === 'figure') {
      out += odtBlocks(node.children, ctx, state);
    } else if (tag === 'figcaption') {
      out += '<text:p text:style-name="Caption">' + odtInline(node.children, ctx, state) + '</text:p>';
    } else if (tag === 'hr') {
      out += '<text:p text:style-name="Horizontal_20_Line"/>';
    } else if (node.children.some((c) => isBlockTag(c) || c.tag === 'ul' || c.tag === 'ol' || c.tag === 'table')) {
      out += odtBlocks(node.children, ctx, state);
    } else if (node.children.length) {
      out += '<text:p text:style-name="Standard">' + odtInline(node.children, ctx, state) + '</text:p>';
    }
  }
  return out;
}

function odtStyles() {
  return '<?xml version="1.0" encoding="UTF-8"?>'
    + '<office:document-styles ' + ODF_NS + ' office:version="1.2"><office:styles>'
    + '<style:style style:name="Standard" style:family="paragraph" style:class="text"/>'
    + '<style:style style:name="Quote" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:margin-left="0.5cm" fo:margin-right="0.5cm"/></style:style>'
    + '<style:style style:name="Preformatted" style:family="paragraph" style:parent-style-name="Standard"><style:text-properties style:font-name="monospace" fo:font-family="monospace"/></style:style>'
    + '<style:style style:name="Caption" style:family="paragraph" style:parent-style-name="Standard"><style:text-properties fo:font-style="italic" fo:font-size="90%"/></style:style>'
    + '<style:style style:name="Table_20_Heading" style:family="paragraph" style:parent-style-name="Standard"><style:text-properties fo:font-weight="bold"/></style:style>'
    + '<style:style style:name="Horizontal_20_Line" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:border-bottom="0.02cm solid #000000"/></style:style>'
    + [1, 2, 3, 4, 5, 6].map((n) => '<style:style style:name="Heading_20_' + n + '" style:family="paragraph" style:parent-style-name="Standard"><style:text-properties fo:font-size="'
      + ({ 1: '160%', 2: '140%', 3: '120%', 4: '100%', 5: '100%', 6: '100%' })[n] + '" fo:font-weight="bold"/></style:style>').join('')
    + '<style:style style:name="Strong" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>'
    + '<style:style style:name="Emphasis" style:family="text"><style:text-properties fo:font-style="italic"/></style:style>'
    + '<style:style style:name="Underline" style:family="text"><style:text-properties style:text-underline-style="solid"/></style:style>'
    + '<style:style style:name="Strike" style:family="text"><style:text-properties style:text-line-through-style="solid"/></style:style>'
    + '<style:style style:name="Code" style:family="text"><style:text-properties style:font-name="monospace" fo:font-family="monospace"/></style:style>'
    + '<style:style style:name="Superscript" style:family="text"><style:text-properties style:text-position="super 58%"/></style:style>'
    + '<style:style style:name="Subscript" style:family="text"><style:text-properties style:text-position="sub 58%"/></style:style>'
    + '<text:list-style style:name="BulletList">'
    + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => '<text:list-level-style-bullet text:level="' + n + '" text:bullet-char="•"/>').join('')
    + '</text:list-style>'
    + '<text:list-style style:name="NumberList">'
    + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => '<text:list-level-style-number text:level="' + n + '" style:num-suffix="." style:num-format="1"/>').join('')
    + '</text:list-style>'
    + '</office:styles></office:document-styles>';
}

function odtMeta(meta) {
  return '<?xml version="1.0" encoding="UTF-8"?>'
    + '<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" '
    + 'xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" office:version="1.2">'
    + '<office:meta><dc:title>' + escapeXml(meta.title) + '</dc:title>'
    + (meta.author ? '<meta:initial-creator>' + escapeXml(meta.author) + '</meta:initial-creator>' : '')
    + (meta.description ? '<dc:description>' + escapeXml(meta.description) + '</dc:description>' : '')
    + (meta.subject ? '<dc:subject>' + escapeXml(meta.subject) + '</dc:subject><meta:keyword>' + escapeXml(meta.subject) + '</meta:keyword>' : '')
    + (meta.identifier ? '<meta:user-defined meta:name="Identifier">' + escapeXml(meta.identifier) + '</meta:user-defined>' : '')
    + '<dc:date>' + escapeXml(meta.date) + '</dc:date>'
    + (meta.version ? '<meta:user-defined meta:name="Version">' + escapeXml(meta.version) + '</meta:user-defined>' : '')
    + '</office:meta></office:document-meta>';
}

function odtManifest(images) {
  return '<?xml version="1.0" encoding="UTF-8"?>'
    + '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">'
    + '<manifest:file-entry manifest:full-path="/" manifest:media-type="' + ODT_MIME + '"/>'
    + '<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>'
    + '<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>'
    + '<manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>'
    + images.map((image) => '<manifest:file-entry manifest:full-path="Pictures/' + escapeXml(image.name)
      + '" manifest:media-type="' + escapeXml(image.mime) + '"/>').join('')
    + '</manifest:manifest>';
}

/**
 * Builds an OpenDocument text package. Headings, paragraphs, inline styles, links, lists, tables,
 * pictures and metadata are mapped to ODF. Returns Promise<Buffer>.
 */
export async function toOdt(html, options = {}) {
  const meta = baseOptions(options);
  const root = parseTree(html);
  const images = await resolveImages(root, meta);
  const ctx = { imageMap: images.map };
  const state = { tableSeq: 0 };
  const content = '<?xml version="1.0" encoding="UTF-8"?>'
    + '<office:document-content ' + ODF_NS + ' office:version="1.2">'
    + '<office:font-face-decls><style:font-face style:name="monospace" svg:font-family="monospace"/></office:font-face-decls>'
    + '<office:automatic-styles/>'
    + '<office:body><office:text>' + odtBlocks(root.children, ctx, state) + '</office:text></office:body>'
    + '</office:document-content>';
  const files = [
    { name: 'mimetype', data: ODT_MIME, store: true },
    { name: 'META-INF/manifest.xml', data: odtManifest(images.list) },
    { name: 'content.xml', data: content },
    { name: 'styles.xml', data: odtStyles() },
    { name: 'meta.xml', data: odtMeta(meta) }
  ];
  for (const image of images.list) files.push({ name: 'Pictures/' + image.name, data: image.bytes, store: true });
  return makeZip(files, { date: meta.date, compress: meta.compress });
}

/* ---------- email HTML ---------- */

function hexToRgb(hex) {
  let h = String(hex || '').trim().replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

function luminance(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const channel = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

function contrastInk(hex) {
  return luminance(hex) > 0.179 ? '#111827' : '#ffffff';
}

function emailPalette(dark, brandColor) {
  const light = {
    body: '#f4f5f7', shell: '#ffffff', card: '#ffffff', text: '#1b1f24', muted: '#5b646e',
    line: '#e3e6ea', accent: '#4f46e5', ctaFg: '#ffffff', code: '#f3f4f6', footer: '#5b646e'
  };
  const darkPal = {
    body: '#14171b', shell: '#1d2228', card: '#1d2228', text: '#e8ebef', muted: '#9aa4b0',
    line: '#2a3037', accent: '#a5b4fc', ctaFg: '#111827', code: '#262c33', footer: '#9aa4b0'
  };
  const palette = Object.assign({}, dark ? darkPal : light);
  const brand = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(brandColor || '')) ? String(brandColor) : '';
  if (brand) {
    palette.accent = brand;
    palette.ctaFg = contrastInk(brand);
  }
  return palette;
}

function emailCSS(palette, withDark) {
  let css = '@media (max-width:600px){'
    + '.ad-email-grid>tbody>tr>td,.ad-email-columns>tbody>tr>td,.ad-email-media{display:block!important;width:100%!important;box-sizing:border-box!important;}'
    + '.ad-email-grid{border-spacing:0!important;}.ad-email-grid>tbody>tr>td{padding:12px 0!important;}'
    + '.ad-email-columns>tbody>tr>td{padding:0 0 12px!important;}'
    + '.ad-email-media{padding:16px 16px 0!important;}}';
  if (withDark) {
    const d = emailPalette(true);
    css += '@media (prefers-color-scheme:dark){body{background-color:' + d.body + '!important;color:' + d.text + '!important;}'
      + 'table,td{background-color:' + d.shell + '!important;border-color:' + d.line + '!important;color:' + d.text + '!important;}'
      + 'a{color:' + d.accent + '!important;}}';
  }
  return css;
}

function resolveEmailUrl(value, baseUrl) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw || raw.startsWith('#') || /^data:/i.test(raw) || /^mailto:|^tel:/i.test(raw)) return raw;
  if (!baseUrl) return raw;
  try { return new URL(raw, baseUrl).href; } catch (err) { return raw; }
}

function emailElementStyle(node, palette) {
  const declarations = {};
  const assign = (map) => { for (const key of Object.keys(map || {})) declarations[key] = map[key]; };
  const cls = String(node.attrs.class || '').split(/\s+/);
  const has = (name) => cls.includes(name);
  const tag = node.tag;
  const text = { 'color': palette.text, 'font-family': '-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif' };
  if (has('ad-email')) assign({ 'background-color': palette.shell, 'color': palette.text, 'font-family': text['font-family'], 'font-size': '16px', 'line-height': '1.5' });
  if (has('ad-email-card')) assign({ 'background-color': palette.card, 'border': '1px solid ' + palette.line, 'border-radius': '8px', 'padding': '16px' });
  if (has('ad-email-footer')) assign({ 'color': palette.muted, 'font-size': '13px' });
  if (has('ad-email-media')) assign({ 'padding': '16px 16px 0' });
  if (tag === 'h1' || tag === 'h2' || tag === 'h3') assign({ 'color': palette.text, 'font-family': text['font-family'], 'line-height': '1.25' });
  if (tag === 'p' || tag === 'li' || tag === 'td' || tag === 'th' || tag === 'figcaption') assign({ 'color': palette.text, 'font-family': text['font-family'] });
  if (tag === 'figcaption') assign({ 'font-size': '13px', 'color': palette.muted });
  if (tag === 'a') assign({ 'color': palette.accent, 'text-decoration': 'underline' });
  if (tag === 'pre' || tag === 'code') assign({ 'font-family': 'Consolas,monospace', 'background-color': palette.code });
  if (tag === 'blockquote') assign({ 'border-left': '2px solid ' + palette.line, 'margin-left': '0', 'padding-left': '12px', 'color': palette.muted });
  if (has('ad-email-details') && tag === 'table') assign({ 'border-collapse': 'collapse', 'width': '100%' });
  if (tag === 'th' || tag === 'td') {
    if (node.parent && node.parent.tag === 'tr' && node.parent.parent && node.parent.parent.tag === 'table') {
      const table = node.parent.parent;
      if (hasClass(table, 'ad-email-details')) assign({ 'border-bottom': '1px solid ' + palette.line, 'padding': '8px 12px 8px 0', 'text-align': 'left' });
    }
  }
  return declarations;
}

function serializeStyle(declarations) {
  return Object.keys(declarations).filter((k) => declarations[k]).map((k) => k + ':' + declarations[k]).join(';');
}

function serializeXhtmlTree(node, decorate) {
  if (node.tag === '#text') return escapeXmlForHtml(node.text);
  if (node.tag === '#root') return (node.children || []).map((c) => serializeXhtmlTree(c, decorate)).join('');
  if (decorate) decorate(node);
  const attrs = Object.keys(node.attrs || {}).filter((name) => !/^_/.test(name))
    .map((name) => ' ' + name + '="' + escapeHtmlAttr(node.attrs[name]) + '"').join('');
  if (VOID.has(node.tag)) return '<' + node.tag + attrs + '>';
  return '<' + node.tag + attrs + '>' + (node.children || []).map((c) => serializeXhtmlTree(c, decorate)).join('') + '</' + node.tag + '>';
}

function escapeXmlForHtml(value) {
  return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeHtmlAttr(value) {
  return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function postProcessEmail(root, options) {
  // A paragraph that holds only a call-to-action link becomes a button table cell.
  const palette = emailPalette(options.dark === true, options.brandColor);
  for (const p of findAll(root, 'p')) {
    const elements = p.children.filter((c) => c.tag !== '#text' || String(c.text || '').trim());
    if (elements.length !== 1 || elements[0].tag !== 'a') continue;
    const link = elements[0];
    const href = link.attrs.href || '';
    if (!href) continue;
    link.attrs.class = (link.attrs.class ? link.attrs.class + ' ' : '') + 'ad-email-cta';
    link.attrs.style = serializeStyle({ 'background-color': palette.accent, color: palette.ctaFg, display: 'inline-block', padding: '12px 20px', 'border-radius': '6px', 'text-decoration': 'none', 'font-weight': '600' });
    link.children = [{ tag: '#text', text: textContent(link).trim() || href }];
  }
}

/** Plain-text version of an email export, for the text/plain part of a message. */
export function toEmailText(html, options = {}) {
  const meta = baseOptions(options);
  const clean = emailMarkup(sanitize(html == null ? '' : html));
  const text = toText(clean).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return text || String(meta.title || '');
}

/**
 * Builds a complete email HTML document: a 640 px shell table, inline presentation styles,
 * responsive and optional dark CSS, a hidden preheader and sanitised links and images.
 * Returns a string.
 */
export function toEmailHtml(html, options = {}) {
  const o = options && typeof options === 'object' ? options : {};
  const name = String(o.name == null ? '' : o.name).trim() || String(baseOptions(o).title);
  const subject = String(o.subject == null ? '' : o.subject).trim() || name || 'Email';
  const lang = langTag(o.lang);
  const palette = emailPalette(o.dark === true, o.brandColor);
  const root = parseTree(html);
  postProcessEmail(root, o);
  const bodyCss = 'background-color:' + palette.body + ';margin:0;padding:0;';
  const shell = {
    tag: 'table', attrs: {
      role: 'presentation', width: '100%', cellpadding: '0', cellspacing: '0', border: '0',
      style: 'background-color:' + palette.body + ';width:100%;border-collapse:collapse;'
    },
    children: [{
      tag: 'tbody', attrs: {}, children: [{
        tag: 'tr', attrs: {}, children: [{
          tag: 'td', attrs: { align: 'center', style: 'padding:24px 12px;' }, children: [{
            tag: 'table', attrs: {
              role: 'presentation', width: '640', cellpadding: '0', cellspacing: '0', border: '0',
              style: 'width:640px;max-width:100%;background-color:' + palette.shell + ';border-collapse:collapse;'
            },
            children: [{
              tag: 'tbody', attrs: {}, children: [{
                tag: 'tr', attrs: {}, children: [{
                  tag: 'td', attrs: { style: 'padding:24px;background-color:' + palette.shell + ';color:' + palette.text + ';font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5;' },
                  children: root.children
                }]
              }]
            }]
          }]
        }]
      }]
    }]
  };
  // Inline the styles of the body content before wrapping it in the shell.
  const contentRoot = { tag: '#root', attrs: {}, children: root.children };
  const nodes = [];
  (function collect(node, parent) {
    for (const child of node.children || []) {
      if (child.tag === '#text') continue;
      child.parent = parent;
      nodes.push(child);
      collect(child, child);
    }
  })(contentRoot, contentRoot);
  for (const node of nodes) {
    if (node.tag === 'a' && node.attrs.href) node.attrs.href = resolveEmailUrl(node.attrs.href, o.baseUrl);
    if (node.tag === 'img' && node.attrs.src) node.attrs.src = resolveEmailUrl(node.attrs.src, o.baseUrl);
    const merged = Object.assign({}, emailElementStyle(node, palette), styleMap(node));
    if (node.tag === 'table') {
      node.attrs.cellpadding = '0'; node.attrs.cellspacing = '0'; node.attrs.border = '0';
      if (!hasClass(node, 'ad-email-details')) node.attrs.role = 'presentation';
    }
    if (node.tag === 'img') {
      node.attrs.border = '0';
      if (!node.attrs.width && node.parent && hasClass(node.parent, 'ad-email-media')) node.attrs.width = '220';
    }
    const serialized = serializeStyle(merged);
    if (serialized) node.attrs.style = serialized;
    const hooks = String(node.attrs.class || '').split(/\s+/).filter((c) => /^ad-email(?:-.+)?$/.test(c));
    if (hooks.length) node.attrs.class = hooks.join(' ');
    else delete node.attrs.class;
    for (const name of ['id', 'contenteditable', 'aria-hidden', 'data-ad-name', 'data-ad-subject', 'data-ad-preheader', 'data-ad-lang']) delete node.attrs[name];
    for (const name of Object.keys(node.attrs)) if (/^data-/.test(name)) delete node.attrs[name];
  }
  const preheader = o.preheader
    ? '<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">'
      + escapeXmlForHtml(String(o.preheader)) + '&#8203;&nbsp;'.repeat(60) + '</div>\n'
    : '';
  return '<!doctype html>\n<html lang="' + escapeHtmlAttr(lang) + '">\n<head>\n'
    + '<meta charset="utf-8">\n'
    + '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
    + '<meta name="color-scheme" content="light dark">\n'
    + '<meta name="supported-color-schemes" content="light dark">\n'
    + '<meta name="x-apple-disable-message-reformatting">\n'
    + '<title>' + escapeXmlForHtml(subject) + '</title>\n'
    + '<style>\n' + emailCSS(palette, o.dark === true) + '\n</style>\n'
    + '</head>\n<body class="body" style="' + bodyCss + '">\n'
    + preheader + serializeXhtmlTree(shell) + '\n</body>\n</html>\n';
}

/* ---------- unified entry ---------- */

/**
 * Builds an export by format name: 'docx', 'epub', 'odt' resolve to a Buffer; 'email' resolves to
 * the email HTML string. Unknown formats reject with a clear error.
 */
export async function exportBuffer(format, html, options = {}) {
  const kind = String(format == null ? '' : format).trim().toLowerCase().replace(/^\./, '');
  if (kind === 'docx' || kind === 'word') return toDocx(html, options);
  if (kind === 'epub') return toEpub(html, options);
  if (kind === 'odt') return toOdt(html, options);
  if (kind === 'email' || kind === 'html') return toEmailHtml(html, options);
  throw new Error('Unsupported export format: ' + format + ' (use docx, epub, odt or email)');
}

export { DOCX_MIME, EPUB_MIME, ODT_MIME };
