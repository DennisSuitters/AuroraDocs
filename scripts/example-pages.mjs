// Reading the example pages.
//
// The demos are documentation, and three things read them: the example test (do the setup
// blocks still say what the page runs?), the docs generator (show each card's setup source and
// what it loads) and, for reference, the option tables. They used to carry three slightly
// different regexes for "a setup block", which is how a snippet can drift from the code one
// reader compares it with. This module is the single reader.
//
// Nothing here executes page code. The parsers are deliberately small and literal-minded: they
// skip strings and comments, walk object literals, and report a spread or an expression as
// "unknown" instead of guessing. That is enough for the demo pages, whose setup is a call with
// an options object.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

/* ---------- entities and blocks ---------- */

/** HTML entities used inside the demo code blocks. */
export function decodeHtml(text) {
  return String(text)
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}

/** The inverse, for writing a block back into a page. */
export function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** The decoded code of every `<pre><code>` block, in page order. */
export function setupBlocks(html) {
  return [...String(html).matchAll(/<pre[^>]*>\s*<code[^>]*>([\s\S]*?)<\/code><\/pre>/g)]
    .map((match) => decodeHtml(match[1]));
}

const CALL = /(?:AuroraDocs\.(createAll|create|render)|AuroraFM\.(open|mount)|new\s+AuroraDocs)\s*\(/g;
const SETUP = /(?:AuroraDocs\.(?:createAll|create|render)|AuroraFM\.(?:open|mount))[^;]*\(|(?:&lt;|<)aurora-docs\b/;

/** Whether a block shows setup code (a call or the element's markup) rather than an API sample. */
export function isSetupBlock(code) {
  return /(?:AuroraDocs\.(?:createAll|create|render)|AuroraFM\.(?:open|mount))\s*\(/.test(code) ||
    /<aurora-docs\b/.test(decodeHtml(code));
}

/**
 * The block the gallery should show: the first one that configures the editor or the file
 * manager, or shows the element's markup. `text` is decoded; `null` when a page has none.
 */
export function setupSource(html) {
  return setupBlocks(html).find((code) => SETUP.test(code)) || null;
}

/** The script and stylesheet URLs a page loads, as written (for a "Loads" line). */
export function loadedAssets(html) {
  const scripts = [...String(html).matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
  const styles = [...String(html).matchAll(/<link[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"/g)].map((m) => m[1]);
  return { scripts: [...new Set(scripts)], styles: [...new Set(styles)] };
}

/**
 * The page's inline scripts plus the same-folder `.js` files it loads (`csp-demo.js`), joined
 * the way the checks have always read them. Synchronous, because the test is synchronous.
 */
export function scriptsForFile(file) {
  const html = fs.readFileSync(file, 'utf8');
  const dir = path.dirname(path.resolve(file));
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  for (const match of html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)) {
    const src = match[1];
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(src) || !src.endsWith('.js')) continue;
    const target = path.resolve(dir, src);
    if (target.startsWith(dir + path.sep) && fs.existsSync(target)) {
      scripts.push(fs.readFileSync(target, 'utf8'));
    }
  }
  return scripts.join('\n;\n');
}

/* ---------- scanning JavaScript ---------- */

/** Skips a string, template literal or comment; returns the index after it. */
function skipLiteral(src, start) {
  const quote = src[start];
  if (quote === '/' && src[start + 1] === '/') {
    let i = start + 2;
    while (i < src.length && src[i] !== '\n') i++;
    return i;
  }
  if (quote === '/' && src[start + 1] === '*') {
    let i = start + 2;
    while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
    return Math.min(i + 2, src.length);
  }
  let i = start + 1;
  while (i < src.length) {
    if (src[i] === '\\') { i += 2; continue; }
    if (quote === '`' && src[i] === '$' && src[i + 1] === '{') {
      let depth = 0;
      i += 2;
      while (i < src.length) {
        if (src[i] === '\\') { i += 2; continue; }
        if (src[i] === '"' || src[i] === "'" || src[i] === '`') { i = skipLiteral(src, i); continue; }
        if (src[i] === '{') depth++;
        else if (src[i] === '}') {
          if (depth === 0) { i++; break; }
          depth--;
        }
        i++;
      }
      continue;
    }
    if (src[i] === quote) return i + 1;
    i++;
  }
  return i;
}

const isTrivia = (src, i) => /[\s]/.test(src[i]) ||
  (src[i] === '/' && (src[i + 1] === '/' || src[i + 1] === '*'));

/** The next index that is not whitespace or a comment. */
function skipTrivia(src, start) {
  let i = start;
  while (i < src.length && isTrivia(src, i)) {
    if (src[i] === '/' && (src[i + 1] === '/' || src[i + 1] === '*')) i = skipLiteral(src, i);
    else i++;
  }
  return i;
}

/**
 * The top-level entries of the object literal at `open` (the index of its `{`).
 *
 * Each entry records where it starts (after the previous comma or the brace), where its key and
 * value start, where its value ends, and whether it is a spread. `close` is the matching `}`.
 * Spreads are reported, not expanded: `{...base, x: 1}` has unknown keys, and pretending
 * otherwise would let a block look complete when it is not.
 */
export function objectEntries(src, open) {
  const entries = [];
  let i = open + 1;
  let segmentStart = i;
  while (i < src.length) {
    const at = skipTrivia(src, i);
    if (src[at] === '}') return { entries, close: at };
    if (at >= src.length) break;
    i = at;
    if (src.startsWith('...', i)) {
      const end = scanValueEnd(src, i);
      entries.push({ spread: true, start: segmentStart, keyStart: i, valueStart: i, valueEnd: end });
      i = skipTrivia(src, end);
      if (src[i] === ',') { i++; segmentStart = i; continue; }
      if (src[i] === '}') return { entries, close: i };
      i = end;
      continue;
    }
    let key = null;
    let keyEnd = i;
    if (src[i] === '"' || src[i] === "'") {
      keyEnd = skipLiteral(src, i);
      key = src.slice(i + 1, keyEnd - 1);
    } else if (/[A-Za-z_$]/.test(src[i] || '')) {
      let j = i;
      while (j < src.length && /[\w$]/.test(src[j])) j++;
      key = src.slice(i, j);
      keyEnd = j;
    } else {
      // A token this reader does not model (a computed key, say): skip the entry, but keep
      // walking so one odd entry does not hide the rest.
      const end = scanValueEnd(src, i);
      i = skipTrivia(src, end);
      if (src[i] === ',') { i++; segmentStart = i; continue; }
      if (src[i] === '}') return { entries, close: i };
      i = Math.max(end, i + 1);
      continue;
    }
    const colon = skipTrivia(src, keyEnd);
    if (src[colon] !== ':') {
      // Shorthand property (`{ a, b }`): a key with no value to compare.
      const end = scanValueEnd(src, colon);
      entries.push({ key, keyStart: i, valueStart: colon, valueEnd: end, shorthand: true, start: segmentStart });
      i = skipTrivia(src, end);
      if (src[i] === ',') { i++; segmentStart = i; continue; }
      if (src[i] === '}') return { entries, close: i };
      i = Math.max(end, i + 1);
      continue;
    }
    const valueStart = colon + 1;
    const valueEnd = scanValueEnd(src, valueStart);
    entries.push({ key, keyStart: i, valueStart, valueEnd, start: segmentStart });
    i = skipTrivia(src, valueEnd);
    if (src[i] === ',') { i++; segmentStart = i; continue; }
    if (src[i] === '}') return { entries, close: i };
    // Malformed object: stop at the end of what was readable rather than run on.
    if (i >= src.length) break;
    i++;
  }
  return { entries, close: src.length };
}

/** The index of the top-level comma or closing brace that ends the value at `start`. */
function scanValueEnd(src, start) {
  let depth = 0;
  let i = start;
  while (i < src.length) {
    const char = src[i];
    if (char === '"' || char === "'" || char === '`') { i = skipLiteral(src, i); continue; }
    if (char === '/' && (src[i + 1] === '/' || src[i + 1] === '*')) { i = skipLiteral(src, i); continue; }
    if (char === '{' || char === '(' || char === '[') depth++;
    else if (char === '}' || char === ')' || char === ']') {
      if (depth === 0) return i; // the object's own closing brace
      depth--;
    } else if (char === ',' && depth === 0) return i;
    i++;
  }
  return i;
}

/** The properties of an object literal as `{key, valueStart}`, spreads omitted. */
export function objectProperties(src, open) {
  return objectEntries(src, open).entries
    .filter((entry) => !entry.spread && entry.key !== null && !entry.shorthand)
    .map((entry) => ({ key: entry.key, valueStart: entry.valueStart }));
}

/** Splits the arguments of the call whose `(` is at `open`. */
function callArgs(src, open) {
  const args = [];
  let start = open + 1;
  let depth = 0;
  let i = open + 1;
  while (i < src.length) {
    const char = src[i];
    if (char === '"' || char === "'" || char === '`') { i = skipLiteral(src, i); continue; }
    if (char === '/' && (src[i + 1] === '/' || src[i + 1] === '*')) { i = skipLiteral(src, i); continue; }
    if (char === '{' || char === '(' || char === '[') depth++;
    else if (char === '}' || char === ')' || char === ']') {
      if (depth === 0 && char === ')') {
        if (src.slice(start, i).trim()) args.push({ start, end: i });
        return args;
      }
      depth--;
    } else if (char === ',' && depth === 0) {
      args.push({ start, end: i });
      start = i + 1;
    }
    i++;
  }
  return args;
}

/* ---------- literal values ---------- */

/** Decodes a quoted string literal, or returns null when it is not one. */
function parseString(raw) {
  const quote = raw[0];
  if ((quote !== '"' && quote !== "'" && quote !== '`') || raw[raw.length - 1] !== quote) return null;
  const body = raw.slice(1, -1);
  if (quote === '`' && body.includes('${')) return null;
  let out = '';
  for (let i = 0; i < body.length; i++) {
    const char = body[i];
    if (char !== '\\') { out += char; continue; }
    const next = body[++i];
    if (next === undefined) return null;
    const simple = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' };
    if (next in simple) { out += simple[next]; continue; }
    if (next === '\n') continue; // line continuation
    if (next === 'u') {
      if (body[i + 1] === '{') {
        const close = body.indexOf('}', i + 2);
        if (close < 0) return null;
        out += String.fromCodePoint(parseInt(body.slice(i + 2, close), 16));
        i = close;
      } else {
        out += String.fromCharCode(parseInt(body.slice(i + 1, i + 5), 16));
        i += 4;
      }
      continue;
    }
    if (next === 'x') {
      out += String.fromCharCode(parseInt(body.slice(i + 1, i + 3), 16));
      i += 2;
      continue;
    }
    out += next;
  }
  return out;
}

/** A literal value (string, number, boolean, null, flat array of those), or null. */
export function parseLiteral(text) {
  const raw = String(text).trim();
  if (!raw) return null;
  if (/^'(?:[^'\\]|\\[\s\S])*'$/.test(raw) || /^"(?:[^"\\]|\\[\s\S])*"$/.test(raw) ||
    /^`(?:[^`\\$]|\\[\s\S]|\$(?!\{))*`$/.test(raw)) {
    const value = parseString(raw);
    return value === null ? null : { value };
  }
  if (raw === 'true') return { value: true };
  if (raw === 'false') return { value: false };
  if (raw === 'null') return { value: null };
  if (/^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(raw)) return { value: Number(raw) };
  if (raw[0] === '[' && raw[raw.length - 1] === ']') {
    const inner = raw.slice(1, -1).trim();
    if (!inner) return { value: [] };
    const parts = splitTopLevel(inner);
    if (!parts) return null;
    const values = [];
    for (const part of parts) {
      const literal = parseLiteral(part);
      if (!literal) return null;
      values.push(literal.value);
    }
    return { value: values };
  }
  return null;
}

/** Splits `a, b, [c, d]` at top-level commas; null when the nesting does not balance. */
function splitTopLevel(text) {
  const parts = [];
  let start = 0;
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"' || char === "'" || char === '`') { i = skipLiteral(text, i) - 1; continue; }
    if (char === '{' || char === '(' || char === '[') depth++;
    else if (char === '}' || char === ')' || char === ']') {
      depth--;
      if (depth < 0) return null;
    } else if (char === ',' && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  if (depth !== 0) return null;
  parts.push(text.slice(start));
  return parts;
}

/* ---------- calls and their options ---------- */

/**
 * Every editor/file-manager call in a snippet, with the option paths and literal values it
 * sets. `kind` is `create`, `createAll`, `render`, `fm-open` or `fm-mount`; `selector` is the
 * first argument when it is a string; `open` says the options object contains a spread, so its
 * key set is incomplete.
 */
export function configuredCalls(code) {
  const src = String(code);
  const calls = [];
  CALL.lastIndex = 0;
  let match;
  while ((match = CALL.exec(src))) {
    const name = match[1] ? 'AuroraDocs.' + match[1] : match[2] ? 'AuroraFM.' + match[2] : 'new AuroraDocs';
    const kind = match[1] === 'createAll' ? 'createAll'
      : match[1] === 'create' ? 'create'
        : match[1] === 'render' ? 'render'
          : match[2] === 'open' ? 'fm-open'
            : match[2] === 'mount' ? 'fm-mount'
              : 'create';
    const open = match.index + match[0].length - 1;
    const args = callArgs(src, open);
    const optionsIndex = kind === 'create' || kind === 'createAll' ? 1
      : kind === 'render' ? 2
        : kind === 'fm-open' ? 0 : 1;
    const arg = args[optionsIndex];
    const first = args[0] ? decodeHtml(src.slice(args[0].start, args[0].end).trim()) : '';
    const selector = parseLiteral(first) ? parseLiteral(first).value : null;
    const result = { name, kind, selector, paths: [], values: new Map(), open: false, arg };
    if (!arg) { calls.push(result); continue; }

    let objectOpen = -1;
    let text = src.slice(arg.start, arg.end).trim();
    const leading = text.search(/\S/);
    const base = arg.start + (leading < 0 ? 0 : leading);
    if (text.startsWith('{')) {
      objectOpen = src.indexOf('{', base);
    } else if (/^[A-Za-z_$][\w$]*$/.test(text)) {
      // A shared `var opts = {...}` is still the page's configuration; read the literal.
      const declaration = new RegExp('(?:var|let|const)\\s+' + text + '\\s*=\\s*\\{');
      const found = declaration.exec(src);
      if (found) objectOpen = src.indexOf('{', found.index);
    } else if (kind === 'createAll' || text.startsWith('function') || text.includes('=>')) {
      // createAll(element, function (el, i) { return {...}; }) and arrow callbacks.
      const returned = /\breturn\s*\{/.exec(text) || /=>\s*\(?\s*\{/.exec(text);
      if (returned) objectOpen = base + returned[0].lastIndexOf('{');
    } else if (/^Object\.assign\s*\(/.test(text)) {
      // The first literal argument is all that can be read; the rest may add keys.
      const firstBrace = text.indexOf('{');
      if (firstBrace >= 0) objectOpen = base + firstBrace;
      result.open = true;
    }
    if (objectOpen >= 0) {
      collectOptions(src, objectOpen, '', result);
    } else if (result.paths.length === 0) {
      // No readable literal: an opaque configuration. `open` says so rather than pretending
      // the call sets no options.
      result.open = true;
    }
    calls.push(result);
  }
  return calls;
}

function collectOptions(src, open, prefix, result) {
  const { entries } = objectEntries(src, open);
  for (const entry of entries) {
    if (entry.spread) { result.open = true; continue; }
    if (entry.key === null || entry.shorthand) continue;
    const full = prefix ? prefix + '.' + entry.key : entry.key;
    result.paths.push(full);
    const value = src.slice(entry.valueStart, entry.valueEnd);
    result.values.set(full, parseLiteral(value));
    const nested = skipTrivia(src, entry.valueStart);
    if (src[nested] === '{') collectOptions(src, nested, full, result);
  }
}

/**
 * Every option path the editor-creating calls set (`create`, `createAll`, `new AuroraDocs`).
 * The options tables use this; AuroraFM and render() have their own sets and are not mixed in.
 */
export function configuredPaths(code) {
  return configuredCalls(code)
    .filter((call) => call.kind === 'create' || call.kind === 'createAll')
    .flatMap((call) => call.paths);
}

/** A single literal per path, when every call agrees and the value is literal; else absent. */
export function optionValues(code) {
  const values = new Map();
  for (const call of configuredCalls(code)) {
    for (const [key, literal] of call.values) {
      if (!literal) { values.delete(key); continue; }
      const encoded = JSON.stringify(literal.value);
      if (values.has(key) && values.get(key) !== encoded) values.set(key, null);
      else if (!values.has(key)) values.set(key, encoded);
    }
  }
  return values;
}

/* ---------- the custom element ---------- */

/**
 * `<aurora-docs>` tags in a fragment, decoded, with their attributes. `framework` marks a tag
 * written in another framework's syntax (`:content`, `@aurora-change`, `[attr.content]`), whose
 * names are not attributes of the element and must not be compared with the page's own tag.
 */
export function elementAttributes(fragment) {
  const text = decodeHtml(fragment);
  const tags = [];
  let cursor = 0;
  while (cursor < text.length) {
    const start = text.indexOf('<aurora-docs', cursor);
    if (start < 0) break;
    const after = start + '<aurora-docs'.length;
    if (!/[\s/>]/.test(text[after] || '')) { cursor = after; continue; }
    // The tag end is the first `>` outside quotes: `content="<p>x</p>"` holds `>` characters
    // that are part of the attribute value, not the end of the tag.
    let end = after;
    let quote = null;
    while (end < text.length) {
      const char = text[end];
      if (quote) {
        if (char === '\\') { end += 2; continue; }
        if (char === quote) quote = null;
      } else if (char === '"' || char === "'") {
        quote = char;
      } else if (char === '>') {
        break;
      }
      end++;
    }
    const attrsText = text.slice(after, end);
    const attrs = new Map();
    let framework = false;
    for (const attr of attrsText.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
      const name = attr[1];
      if (/^[:@[(]/.test(name) || /\b(?:html|event|onChange)\b/.test(attr[2] || attr[3] || attr[4] || '')) {
        framework = true;
        continue;
      }
      attrs.set(name, attr[2] ?? attr[3] ?? attr[4] ?? '');
    }
    tags.push({ attrs, framework });
    cursor = end + 1;
  }
  return tags;
}

/* ---------- repairing a block (write mode) ---------- */

const quote = (value) => typeof value === 'string'
  ? "'" + value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n') + "'"
  : String(value);
const pathSetOf = (call) => [...new Set(call.paths)].sort().join('\n');

const literalText = (literal) => {
  if (!literal) return null;
  const { value } = literal;
  if (Array.isArray(value)) return '[' + value.map(quote).join(', ') + ']';
  if (value === null) return 'null';
  return quote(value);
};

/** Indentation of the line that holds `index`, when everything before the token is space. */
function indentAt(src, index) {
  const lineStart = src.lastIndexOf('\n', index - 1) + 1;
  const prefix = src.slice(lineStart, index);
  return /^[ \t]*$/.test(prefix) ? prefix : null;
}

/**
 * Rewrites the object literal at `open` in `src` so its keys match `target` (a call with the
 * same kind), returning the new object text. Only literal values are inserted; anything that
 * cannot be repaired is reported instead of guessed. Comments after a value are kept, and
 * nested objects are repaired recursively.
 */
function syncObject(src, open, target, parentIndent = '') {
  const problems = [];
  const { entries } = objectEntries(src, open);
  const wanted = new Set(target.paths);
  const targetValues = target.values;
  let changed = false;
  const indent = indentAt(src, entries[0] ? entries[0].keyStart : open + 1) || parentIndent + '  ';
  const rendered = new Map();
  const spreads = [];
  const items = [];

  for (const entry of entries) {
    if (entry.spread) {
      problems.push('the block uses a spread, so its keys cannot be known');
      spreads.push({ lead: '', code: src.slice(entry.keyStart, entry.valueEnd).trim(), tail: '' });
      continue;
    }
    if (entry.key === null || entry.shorthand) continue;
    if (!wanted.has(entry.key)) { changed = true; continue; } // invented: drop it
    // A comment after the previous value on the same line belongs to that value; keep it with
    // it rather than moving it to this key.
    const lineEnd = src.indexOf('\n', entry.valueEnd) < 0 ? src.length : src.indexOf('\n', entry.valueEnd);
    const afterValue = src.slice(entry.valueEnd, lineEnd);
    const tail = afterValue.startsWith(',') ? afterValue.replace(/^[,\s]*/, '').trim() : '';
    const safeTail = tail.startsWith('//') || tail.startsWith('/*') ? tail : '';
    const keyPart = src.slice(entry.keyStart, entry.valueStart).trimEnd();
    const nested = skipTrivia(src, entry.valueStart);
    let valueText;
    if (src[nested] === '{' && targetValues.has(entry.key)) {
      // The script's value is an object only if the path has children; otherwise leave the
      // block's object as it is (a literal object value is not compared as one).
      const childPaths = target.paths.filter((key) => key.startsWith(entry.key + '.'));
      if (childPaths.length) {
        const innerTarget = {
          paths: childPaths.map((key) => key.slice(entry.key.length + 1)),
          values: new Map([...targetValues].filter(([key]) => key.startsWith(entry.key + '.'))
            .map(([key, value]) => [key.slice(entry.key.length + 1), value])),
        };
        const inner = syncObject(src, nested, innerTarget, indent);
        problems.push(...inner.problems);
        if (inner.changed) changed = true;
        valueText = inner.text;
      }
    }
    if (valueText === undefined) {
      valueText = src.slice(entry.valueStart, entry.valueEnd).trim();
    }
    // Standalone comment lines before the key are kept. A comment after the previous comma on
    // the same line is not one of them: the previous value already kept it.
    const leadRaw = src.slice(entry.start, entry.keyStart);
    const newline = leadRaw.indexOf('\n');
    const lead = newline < 0 ? [] : leadRaw.slice(newline + 1)
      .split('\n').slice(0, -1)
      .map((line) => line.trim())
      .filter((line) => line.startsWith('//') || line.startsWith('*') || line.startsWith('/*'));
    rendered.set(entry.key, {
      lead: lead.join('\n' + indent),
      code: keyPart + ' ' + valueText,
      tail: safeTail,
    });
  }

  // Keys the script sets that the block does not, inserted in the page's order.
  for (const key of target.paths) {
    if (key.includes('.')) continue; // nested additions are handled by the recursion
    if (rendered.has(key)) continue;
    const value = targetValues.get(key);
    const literal = value ? literalText(value) : null;
    if (literal === null) {
      problems.push('the page sets "' + key + '" to an expression, which cannot be copied');
      continue;
    }
    rendered.set(key, { lead: '', code: key + ': ' + literal, tail: '' });
    changed = true;
  }

  const ordered = [];
  for (const key of target.paths) {
    if (!key.includes('.') && rendered.has(key)) {
      ordered.push(rendered.get(key));
      rendered.delete(key);
    }
  }
  // A local `var opts` or a comment made the reader miss something; never drop it silently.
  ordered.push(...rendered.values());
  ordered.push(...spreads);
  ordered.forEach((item, index) => {
    const comma = index < ordered.length - 1 ? ',' : '';
    items.push((item.lead ? indent + item.lead + '\n' : '') +
      indent + item.code + comma + (item.tail ? ' ' + item.tail : ''));
  });
  return { text: '{\n' + items.join('\n') + '\n' + parentIndent + '}', problems, changed };
}

/**
 * The setup block in `html` rewritten to set the same option keys as `script`. Returns
 * `{html, changed, problems}` and never throws; a page the reader cannot repair is reported
 * with the reason instead of half-edited. Used by `test/example-options.mjs --write`.
 */
export function syncSetupBlock(html, script) {
  const problems = [];
  const rawBlocks = [...String(html).matchAll(/<pre[^>]*>\s*<code[^>]*>([\s\S]*?)<\/code><\/pre>/g)];
  const candidates = rawBlocks
    .map((match) => ({ match, code: decodeHtml(match[1]) }))
    .filter((entry) => /(?:AuroraDocs\.create\b|new\s+AuroraDocs)\s*\(/.test(entry.code));
  if (candidates.length !== 1) {
    return { html, changed: false, problems: ['expected one editor setup block, found ' + candidates.length] };
  }
  const { match, code } = candidates[0];
  const blockCalls = configuredCalls(code).filter((call) => call.kind === 'create' || call.kind === 'createAll');
  const scriptCalls = configuredCalls(script).filter((call) => call.kind === 'create' || call.kind === 'createAll');
  if (blockCalls.length !== 1) {
    return { html, changed: false, problems: ['the block makes ' + blockCalls.length + ' editor calls'] };
  }
  if (!scriptCalls.length) {
    return { html, changed: false, problems: ['the page has no editor call to compare with'] };
  }
  const blockCall = blockCalls[0];
  const target = scriptCalls.find((call) => call.selector === blockCall.selector) ||
    (scriptCalls.length === 1 ? scriptCalls[0] : null);
  if (!target) {
    return { html, changed: false, problems: ['no page call matches selector ' + (blockCall.selector ?? '(none)')] };
  }
  if (blockCall.open || target.open) {
    return { html, changed: false, problems: ['the block or the page builds its options with a spread or an expression'] };
  }
  if (!target.paths.length) {
    return { html, changed: false, problems: ['the page\'s options are not a literal this reader can copy'] };
  }
  const arg = blockCall.arg;
  if (!arg || !code.slice(arg.start, arg.end).trim().startsWith('{')) {
    return { html, changed: false, problems: ['the block does not pass an options object literal'] };
  }
  const open = code.indexOf('{', arg.start);
  const synced = syncObject(code, open, target);
  problems.push(...synced.problems);
  // Never write a half repair: a spread or an expression it could not copy leaves the block
  // unchanged, with the reason, for a person to fix.
  if (problems.length || !synced.changed) return { html, changed: false, problems };
  const newCode = code.slice(0, open) + synced.text + code.slice(objectEntries(code, open).close + 1);
  try {
    new vm.Script(newCode);
  } catch (error) {
    return { html, changed: false, problems: ['the repaired block does not compile: ' + error.message] };
  }
  const repaired = configuredCalls(newCode).find((call) => call.kind === blockCall.kind);
  if (!repaired || pathSetOf(repaired) !== pathSetOf(target)) {
    return { html, changed: false, problems: ['the repaired block does not set the page\'s option keys'] };
  }
  const replacement = '<pre><code>' + escapeHtml(newCode) + '</code></pre>';
  return { html: html.slice(0, match.index) + replacement + html.slice(match.index + match[0].length), changed: true, problems };
}
