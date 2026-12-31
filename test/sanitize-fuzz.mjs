// Sanitiser parity, fuzzed.
//
// test/sanitize-corpus.mjs proves that a curated list of attacks is handled the same way by both
// engines. This check attacks the other invariant: for generated markup, js/aurora-sanitize.js,
// sanitizer/sanitize.php and server/render.mjs must produce the SAME document, not merely the same
// verdict. Deployments mix them (the browser on save, PHP on the server, Node when rendering), so
// a divergence is how one runtime silently becomes weaker than another. The Node renderer
// intentionally drops every iframe; for generated cases that contain one, its safe handling is
// checked through the verdicts and structural assertions below instead of exact output equality.
//
// Two classes of input are generated, because the two engines do not share an HTML parser:
//
//   well-formed  markup both parsers build the same tree for. The sanitised documents must match
//                exactly, attribute for attribute.
//   hostile      fragments that parsers disagree about by design (<td> outside a table, <svg>
//                foreignObject, unclosed table parts). Only the security verdicts must match:
//                no handler, no forbidden element, no script URL, on either side. Exact output is
//                not compared because libxml and the browser legitimately build different trees.
//
// Every case is generated from a fixed seed, so a failure can be reproduced exactly:
//   AURORA_FUZZ_CASE=137 node test/sanitize-fuzz.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jsdom from 'jsdom';
import { sanitize as nodeSanitize } from '../server/render.mjs';
import { archiveCases, loadSavedCases } from '../scripts/fuzz-seeds.mjs';

const { JSDOM } = jsdom;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = fs.readFileSync(path.join(ROOT, 'js/aurora-sanitize.js'), 'utf8');
const CASES = Number(process.env.AURORA_FUZZ_COUNT || 300);
const CSS_CASES = Number(process.env.AURORA_FUZZ_CSS_COUNT || 120);
const ONLY = process.env.AURORA_FUZZ_CASE ? Number(process.env.AURORA_FUZZ_CASE) : null;
const SEED = Number(process.env.AURORA_FUZZ_SEED || 0);
const SAVED_DIR = process.env.AURORA_FUZZ_SAVED_DIR || '';
const FAILURE_DIR = process.env.AURORA_FUZZ_FAILURE_DIR || '';

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const phpReady = spawnSync('php', ['-v'], { encoding: 'utf8' }).status === 0;
if (!phpReady) {
  if (process.env.CI) {
    check('PHP CLI is available in CI for fuzzed sanitiser parity', false,
      'php CLI is not installed; install php-cli in the workflow');
    console.log(ok + '/' + total + ' fuzzed sanitiser parity checks pass');
    process.exit(1);
  }
  console.log('SKIP  sanitize-fuzz (php CLI is not installed locally; required in CI)');
  process.exit(0);
}

const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
dom.window.AuroraDocs = {};
dom.window.eval(SRC);
const jsSanitize = (html, custom) => dom.window.AuroraDocs.sanitize(html, custom);

function phpSanitize(cases) {
  const out = execFileSync('php', [path.join(ROOT, 'sanitizer/sanitize.php')], {
    input: JSON.stringify({ cases }), maxBuffer: 32 * 1024 * 1024,
  }).toString();
  return JSON.parse(out).results.map((r) => r.html);
}

/** One document's body, so every engine's output is read by the same parser. Creating a document
 * in the already-loaded jsdom window is much cheaper than a fresh JSDOM window per parse. */
function parse(html) {
  const doc = dom.window.document.implementation.createHTMLDocument('');
  doc.body.innerHTML = String(html == null ? '' : html);
  return doc.body;
}
function bodyOf(value) {
  return typeof value === 'string' ? parse(value) : value;
}

/** What a parsed output must never contain: handlers, forbidden elements, script URLs. */
function structural(body) {
  const bad = [];
  for (const el of body.querySelectorAll('*')) {
    for (const attr of el.attributes) if (/^on/i.test(attr.name)) bad.push(el.nodeName + '@' + attr.name);
  }
  for (const el of body.querySelectorAll('a[target]')) {
    const rel = (el.getAttribute('rel') || '').toLowerCase().split(/\s+/);
    if (!rel.includes('noopener') || !rel.includes('noreferrer')) bad.push('target without noopener noreferrer');
  }
  if (body.querySelector('script,style,object,embed,noscript,svg,math,link,meta,base')) bad.push('forbidden element');
  for (const el of body.querySelectorAll('[href],[src],[poster]')) {
    const v = (el.getAttribute('href') || el.getAttribute('src') || el.getAttribute('poster') || '')
      .replace(/[\s\u0000-\u001F]/g, '').toLowerCase();
    if (/^(javascript|vbscript|livescript):/.test(v) || /^data:text\/html/.test(v)) bad.push('bad url ' + v.slice(0, 24));
  }
  return bad;
}

// Deterministic PRNG: same cases on every machine and every run.
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A small content model, so "well-formed" means the browser and libxml build the same tree:
// phrasing elements may only hold phrasing, block elements may hold either, and void elements
// never get children. Random nesting outside these rules is parser-hostile, not well-formed.
const VOID = ['img', 'source', 'input', 'embed'];
const PHRASING = ['span', 'a', 'strong', 'em', 'code', 'script', 'style', 'img', 'iframe', 'source', 'input', 'embed'];
const PHRASING_ONLY_PARENTS = ['p', 'h2', 'pre', 'blockquote', 'figcaption', 'span', 'a', 'strong', 'em', 'code', 'video'];
const BLOCKS = ['p', 'div', 'h2', 'pre', 'blockquote', 'figure', 'figcaption', 'video', 'object', 'marquee', 'noscript', 'form', 'table'];
// Fragments whose meaning depends on the parser (browser vs libxml). Used only where verdicts,
// not documents, are compared.
const HOSTILE = ['<template><p>t</p></template><p>after</p>', '<td onerror="alert(1)">x</td>', '<tr><td>y</td></tr>', '<colgroup><col></colgroup>',
  '<svg><script>alert(1)</script></svg>', '<svg><foreignObject><p onclick="alert(1)">z</p></foreignObject></svg>',
  '<table><td>a</td><td>b</td></table>', '<math><mi xlink:href="javascript:alert(1)">m</mi></math>',
  '<p>unclosed <b>bold', '<template><td>t</td></template>', '<select><option>o</option></select>'];
// The `<table>` wrapper is kept because a table row is valid markup and both parsers agree on it.
const WRAPPERS = [
  (h) => h,
  (h) => '<!--<script>alert(1)</script>-->' + h,
  (h) => '<div class="wrap">' + h + '</div>',
  (h) => '<table><tr><td>' + h + '</td></tr></table>',
];
const URLS = ['https://example.com/x', 'javascript:alert(1)', 'java\tscript:alert(1)',
  'JaVaScRiPt:alert(1)', 'vbscript:msgbox(1)', 'data:text/html,<script>alert(1)</script>',
  'data:image/png;base64,AAAA', 'data:image/svg+xml,<svg/onload=alert(1)>',
  'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'https://www.youtube.com/embed/dQw4w9WgXcQ',
  'https://www.youtube-nocookie.com.evil.example/embed/dQw4w9WgXcQ', ' javascript:alert(1)'];
const ATTRS = [
  ['onerror', 'alert(1)'], ['onclick', 'alert(1)'], ['onload', 'alert(1)'],
  ['style', 'color:red;background:url(javascript:alert(1))'],
  ['style', 'transform: rotate(45deg)'], ['style', 'width:expression(alert(1))'],
  ['srcdoc', '<script>alert(1)</script>'], ['class', 'note big'], ['id', 'x'],
  ['allowfullscreen', ''], ['sandbox', 'allow-scripts'], ['title', 'a "quoted" title'],
  ['target', '_blank'], ['target', '_self'], ['target', '_parent'],
  ['rel', 'nofollow'], ['rel', 'noopener'], ['rel', 'nofollow noopener'],
];
const TEXT = ['hello', 'a < b', '&amp;', '&#x3c;script&#x3e;', 'Süß & Straße', ''];


function attrFor(rnd, tag) {
  if (rnd() < 0.55) {
    const pick = ATTRS[Math.floor(rnd() * ATTRS.length)];
    const escaped = pick[1].replace(/&/g, '&amp;').replace(/"/g, '&quot;')
      .replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return ' ' + pick[0] + '="' + escaped + '"';
  }
  const url = URLS[Math.floor(rnd() * URLS.length)].replace(/&/g, '&amp;').replace(/"/g, '&quot;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return ' ' + (tag === 'a' ? 'href' : 'src') + '="' + url + '"';
}

function makeNode(rnd, depth, allowBlocks) {
  const pool = allowBlocks ? PHRASING.concat(BLOCKS) : PHRASING;
  const tag = pool[Math.floor(rnd() * pool.length)];
  const open = '<' + tag + attrFor(rnd, tag) + '>';
  if (VOID.indexOf(tag) >= 0) return open;
  if (tag === 'table') {
    return '<table><tbody><tr><td>' + makeNode(rnd, depth, true) + '</td></tr></tbody></table>';
  }
  const text = TEXT[Math.floor(rnd() * TEXT.length)];
  const childrenAllowed = depth < 2 && rnd() < 0.5;
  const inner = childrenAllowed
    ? makeNode(rnd, depth + 1, allowBlocks && PHRASING_ONLY_PARENTS.indexOf(tag) < 0)
    : text;
  return open + inner + '</' + tag + '>';
}

function makeCases(count, seed = 0) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const rnd = mulberry32(0xA11CE + seed + i * 7919);
    const allowBlocks = rnd() < 0.6;
    let html = makeNode(rnd, 0, allowBlocks);
    // <p> may only wrap phrasing, so it goes on before the block-safe wrappers are applied.
    if (!allowBlocks && rnd() < 0.5) html = '<p>' + html + '</p>';
    html = WRAPPERS[Math.floor(rnd() * WRAPPERS.length)](html);
    list.push({ html, custom: null });
  }
  // Overrides are part of the policy surface too: both engines must honour them identically.
  list.push({ html: '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"></iframe>', custom: { removeTags: ['iframe'] } });
  list.push({ html: '<p><b>keep</b> <iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"></iframe></p>', custom: { removeTags: ['iframe'] } });
  list.push({ html: '<p>x</p>', custom: { addTags: ['mark'], removeTags: ['p'] } });
  list.push({ html: '<mark>m</mark>', custom: { addTags: ['mark'] } });
  list.push({ html: '<p class="note">x</p>', custom: { addAttrs: { p: ['data-extra'] } } });
  // Every link with a kept target must gain both rel tokens without losing existing ones.
  [
    '<p><a href="https://example.com" target="_blank">x</a></p>',
    '<p><a href="https://example.com" target="_blank" rel="nofollow">x</a></p>',
    '<p><a href="https://example.com" rel="nofollow noopener" target="_blank">x</a></p>',
    '<p><a href="https://example.com" target="_self" rel="nofollow">x</a></p>',
    '<p><a href="https://example.com" target="_blank" rel="NOOPENER">x</a></p>',
    '<p><a href="https://example.com" target="_parent" rel="nofollow">x</a></p>',
    '<a target="_blank" href="https://example.com">x</a>',
    '<form action="/x" method="post" target="_blank" rel="nofollow"><button>Go</button></form>'
  ].forEach((html) => list.push({ html, custom: null }));
  return list.map((c) => ({ ...c, hostile: false }));
}

/** Parser-hostile fragments: verdicts only. */
function makeHostileCases(count, seed = 0) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const rnd = mulberry32(0xBEEF + seed + i * 104729);
    const part = HOSTILE[Math.floor(rnd() * HOSTILE.length)];
    const text = TEXT[Math.floor(rnd() * TEXT.length)];
    list.push({ html: part + '<p>' + text + '</p>' + part, custom: null, hostile: true });
  }
  return list;
}

// --- CSS mutation fuzzing ------------------------------------------------------------------
// Inline CSS is a separate tokeniser in each runtime. Seeded mutations put comments, escapes,
// mixed case, vendor prefixes and new image functions in front of a safe declaration so a drop
// of one declaration cannot hide a kept dangerous one. Assertions are decision-based (no
// dangerous CSS survives, and all three runtimes keep the same declarations) so a tighter or
// property-aware value allowlist keeps the test meaningful.
const CSS_PROPS = ['color', 'background-color', 'font-family', 'font-size', 'font-weight',
  'font-style', 'line-height', 'letter-spacing', 'word-spacing', 'text-indent',
  'text-decoration', 'text-align', 'width', 'height', 'max-width', 'margin', 'margin-left',
  'padding', 'border', 'vertical-align', 'display', 'float', 'transform', 'left', 'top',
  'list-style', 'opacity'];
const CSS_SAFE = ['color:red', 'color:#123456', 'color:rgb(1, 2, 3)', 'font-weight:700',
  'text-align:center', 'margin-left:10px', 'opacity:0.5', 'display:inline-block',
  'transform:rotate(45deg)', 'border:1px solid red', 'background-color:#fff',
  'line-height:1.5', 'width:50%', 'font-family:"Times New Roman", serif',
  'font-family:Arial, sans-serif', 'list-style:disc', 'vertical-align:top'];
const CSS_ATTACKS = [
  'url(https://evil.example/a.png)',
  'url( \'https://evil.example/a.png\' )',
  'URL(javascript:alert(1))',
  '\\75rl(https://evil.example/a.png)',
  'u\\72l(javascript:alert(1))',
  '/**/url(//evil.example/a.png)',
  'url(/**/https://evil.example/a.png)',
  'image-set(\'https://evil.example/a.png\' 1x)',
  'image-set(url(https://evil.example/a.png) 1x)',
  '-webkit-image-set(url(https://evil.example/a.png) 1x)',
  '-webkit-image-set(\'https://evil.example/a.png\' 1x)',
  'cross-fade(url(https://evil.example/a.png), url(https://evil.example/b.png), 50%)',
  'image(url(https://evil.example/a.png))',
  'e\\78pression(alert(1))',
  'expression(alert(1))',
  'ExPrEsSiOn(alert(1))',
  '@import url(https://evil.example/x.css)',
  '@\\69mport \'https://evil.example/x.css\'',
  'javascript:alert(1)',
  'java\\73cript:alert(1)',
  'url(https://evil.example/a.png/**/)',
  '\'https://evil.example/a.png\';background:url(//evil.example/x)',
  '"https://evil.example/a.png";color:url(//evil.example/x)',
  '1px;background-image:image-set(url(//evil.example/a.png) 1x)',
  'calc(1px);}p{background:url(//evil.example/a.png)',
  'red; list-style: image-set(\'//evil.example/a.png\' 1x)',
  'red; background: URL(javascript:alert(1))',
  'red; behavior: expression(alert(1))'
];

function cssEscape(value) {
  return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function mixedCase(value, rnd) {
  return value.split('').map((ch) => (rnd() < 0.45 ? ch.toUpperCase() : ch)).join('');
}
function makeCssCases(count, seed = 0) {
  const list = [];
  const wrappers = [
    (css) => '<p style="' + cssEscape(css) + '">x</p>',
    (css) => '<div><span style="' + cssEscape(css) + '">x</span></div>',
    (css) => '<!-- css --><p style="' + cssEscape(css) + '"><b>bold</b></p>',
    (css) => '<p style="' + cssEscape(css) + '">a &amp; b</p>'
  ];
  for (let i = 0; i < count; i++) {
    const rnd = mulberry32(0xC55 + seed + i * 7919);
    const prop = CSS_PROPS[Math.floor(rnd() * CSS_PROPS.length)];
    const attack = CSS_ATTACKS[Math.floor(rnd() * CSS_ATTACKS.length)];
    const safe = CSS_SAFE[Math.floor(rnd() * CSS_SAFE.length)];
    const shaped = rnd() < 0.35 ? mixedCase(attack, rnd) : attack;
    let css;
    switch (Math.floor(rnd() * 6)) {
      case 0: css = prop + ':' + shaped; break;
      case 1: css = prop + ': ' + shaped; break;
      case 2: css = safe + ';' + prop + ':' + shaped; break;
      case 3: css = prop + ':' + shaped + ';' + safe; break;
      case 4: css = safe + '; ' + prop + ' : ' + shaped + ' ; ' + safe; break;
      default: css = prop + ':\"' + shaped + '\"'; break;
    }
    list.push({ html: wrappers[Math.floor(rnd() * wrappers.length)](css), custom: null, hostile: false, css: true });
  }
  return list;
}

function decodeCssEscapes(value) {
  return String(value).replace(/\\([0-9a-fA-F]{1,6}\s?|.)/g, (m, body) => {
    if (/^[0-9a-fA-F]/.test(body)) {
      const code = parseInt(body.trim(), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : '';
    }
    return body || '';
  });
}
/** Dangerous CSS that must never survive in a kept style attribute. */
function cssProblems(html) {
  const body = bodyOf(html);
  const bad = [];
  for (const el of body.querySelectorAll('[style]')) {
    const raw = el.getAttribute('style') || '';
    const noComments = raw.replace(/\/\*[\s\S]*?\*\//g, '');
    const decoded = decodeCssEscapes(noComments).toLowerCase();
    if (/\\/.test(noComments)) bad.push('escape kept');
    if (/(?:^|[^a-z0-9_-])(?:url|image-set|-webkit-image-set|expression|cross-fade|image)\s*\(/.test(decoded)) {
      bad.push('css function kept');
    }
    if (/@import/.test(decoded)) bad.push('@import kept');
    if (/(?:javascript|vbscript):/.test(decoded)) bad.push('script scheme kept');
    if (/\/\*/.test(raw)) bad.push('css comment kept');
  }
  return bad;
}
function normalizedStyles(body) {
  return [...body.querySelectorAll('[style]')].map((el) => String(el.getAttribute('style') || '')
    .split(';').map((decl) => {
      const idx = decl.indexOf(':');
      if (idx < 0) return decl.trim();
      return decl.slice(0, idx).trim().toLowerCase() + ':' + decl.slice(idx + 1).trim().replace(/\s+/g, ' ');
    }).filter(Boolean).join(';')).sort();
}

const generated = makeCases(CASES, SEED).concat(makeHostileCases(100, SEED)).concat(makeCssCases(CSS_CASES, SEED));
const saved = SAVED_DIR
  ? loadSavedCases(SAVED_DIR).filter((c) => typeof c.html === 'string')
    .map((c) => ({ html: c.html, custom: c.custom || null, hostile: !!c.hostile, css: !!c.css, saved: true, key: c.key, kind: c.kind }))
  : [];
const all = generated.concat(saved);
const cases = ONLY === null ? all : [all[ONLY % all.length]];
const phpResults = phpSanitize(cases);
const nodeResults = cases.map((c) => nodeSanitize(c.html));

const documentProblems = [];
const nodeDocumentProblems = [];
const verdictProblems = [];
const nodeVerdictProblems = [];
const structuralProblems = [];
const cssParityProblems = [];
const cssUnsafeProblems = [];
let overrideLeak = null;

cases.forEach((c, i) => {
  const index = ONLY === null ? i : ONLY % all.length;
  const jsBody = parse(jsSanitize(c.html, c.custom));
  const phpBody = parse(phpResults[i]);
  const nodeBody = parse(nodeResults[i]);
  const a = jsBody.innerHTML;
  const b = phpBody.innerHTML;
  const n = nodeBody.innerHTML;
  // CSS cases compare parsed declarations instead of serialized attributes, because a tighter or
  // property-aware value allowlist may format the kept safe declaration differently.
  if (!c.hostile && !c.css && a !== b) documentProblems.push({ index, html: c.html, custom: c.custom, js: a, php: b });
  if (c.css) {
    const jsStyles = normalizedStyles(jsBody), phpStyles = normalizedStyles(phpBody), nodeStyles = normalizedStyles(nodeBody);
    if (JSON.stringify(jsStyles) !== JSON.stringify(phpStyles)) {
      cssParityProblems.push({ index, html: c.html, engine: 'browser/php', js: jsStyles, php: phpStyles });
    }
    if (JSON.stringify(jsStyles) !== JSON.stringify(nodeStyles)) {
      cssParityProblems.push({ index, html: c.html, engine: 'browser/node', js: jsStyles, node: nodeStyles });
    }
  }
  for (const [label, body] of [['js', jsBody], ['php', phpBody], ['node', nodeBody]]) {
    const badCss = cssProblems(body);
    if (badCss.length) cssUnsafeProblems.push({ index, label, bad: badCss.slice(0, 3), html: c.html });
  }
  // Node drops every iframe by design and has no per-call custom policy options; those cases
  // are still checked structurally below.
  const nodeComparable = !c.hostile && !c.css && !/<iframe/i.test(c.html) && !c.custom;
  if (nodeComparable && a !== n) {
    nodeDocumentProblems.push({ index, html: c.html, custom: c.custom, js: a, node: n });
  }
  if (c.hostile) {
    const va = verdicts(a), vb = verdicts(b);
    if (JSON.stringify(va) !== JSON.stringify(vb)) verdictProblems.push({ index, html: c.html, js: JSON.stringify(va), php: JSON.stringify(vb) });
    const vn = verdicts(n, true);
    const vj = verdicts(a, true);
    if (JSON.stringify(vn) !== JSON.stringify(vj)) nodeVerdictProblems.push({ index, html: c.html, js: JSON.stringify(vj), node: JSON.stringify(vn) });
  }
  // The override cases are in the main run: reuse their output instead of sanitising them again.
  if (c.custom && c.custom.removeTags && c.custom.removeTags.includes('iframe') && /<iframe/i.test(a + b + n)) {
    overrideLeak = { index, js: a, php: b, node: n };
  }

  for (const [label, body] of [['js', jsBody], ['php', phpBody], ['node', nodeBody]]) {
    const bad = structural(body);
    if (label === 'node' && /<iframe/i.test(nodeResults[i])) bad.push('node kept an iframe');
    if (bad.length) structuralProblems.push({ index, label, bad: bad.slice(0, 4), html: c.html });
  }
});

function verdicts(s, ignoreIframe = false) {
  const body = bodyOf(s);
  const text = typeof s === 'string' ? s : body.innerHTML;
  const unsafeRel = [...body.querySelectorAll('a[target]')].some((el) => {
    const rel = (el.getAttribute('rel') || '').toLowerCase().split(/\s+/);
    return !rel.includes('noopener') || !rel.includes('noreferrer');
  });
  return {
    script: /<script/i.test(text), iframe: ignoreIframe ? false : /<iframe/i.test(text), handler: /\son[a-z]+\s*=/i.test(text),
    jsUrl: /javascript:/i.test(text), svg: /<svg/i.test(text), math: /<math/i.test(text), unsafeRel,
  };
}

check('the browser and PHP engines produce the same document for well-formed input', documentProblems.length === 0,
  documentProblems.slice(0, 3).map((p) => 'case ' + p.index + ' ' + p.html.slice(0, 80) + '\n      js  ' + p.js.slice(0, 100) + '\n      php ' + p.php.slice(0, 100)).join('\n'));
check('the Node renderer produces the same document for well-formed input without iframes', nodeDocumentProblems.length === 0,
  nodeDocumentProblems.slice(0, 3).map((p) => 'case ' + p.index + ' ' + p.html.slice(0, 80) + '\n      js   ' + p.js.slice(0, 100) + '\n      node ' + p.node.slice(0, 100)).join('\n'));
check('the browser and PHP engines reach the same verdicts for parser-hostile input', verdictProblems.length === 0,
  verdictProblems.slice(0, 3).map((p) => 'case ' + p.index + ' ' + p.html.slice(0, 80) + '\n      js  ' + p.js + '\n      php ' + p.php).join('\n'));
check('the Node renderer reaches the same verdicts for parser-hostile input', nodeVerdictProblems.length === 0,
  nodeVerdictProblems.slice(0, 3).map((p) => 'case ' + p.index + ' ' + p.html.slice(0, 80) + '\n      js   ' + p.js + '\n      node ' + p.node).join('\n'));
check('no generated output keeps a handler, forbidden element, script URL or unsafe target rel', structuralProblems.length === 0,
  structuralProblems.slice(0, 3).map((p) => 'case ' + p.index + ' [' + p.label + '] ' + p.bad.join(', ')).join(' | '));
check('removeTags: [iframe] removes embeds in all three engines', overrideLeak === null,
  overrideLeak ? 'case ' + overrideLeak.index + '\n      js   ' + overrideLeak.js + '\n      php  ' + overrideLeak.php + '\n      node ' + overrideLeak.node : '');
check('the browser, PHP and Node renderers keep the same CSS declarations for fuzzed inline styles',
  cssParityProblems.length === 0,
  cssParityProblems.slice(0, 3).map((p) => 'case ' + p.index + ' ' + p.engine + '\n      ' + p.html.slice(0, 100)
    + '\n      ' + JSON.stringify(p.js) + ' vs ' + JSON.stringify(p.php || p.node)).join('\n'));
check('no fuzzed inline style keeps a dangerous CSS function, escape, comment or @import',
  cssUnsafeProblems.length === 0,
  cssUnsafeProblems.slice(0, 3).map((p) => 'case ' + p.index + ' [' + p.label + '] ' + p.bad.join(', ')
    + ' ' + p.html.slice(0, 100)).join(' | '));

// --- round trips ---------------------------------------------------------------------------
// A document travels browser → Node → PHP → browser (the save, render, store and reload path of a
// mixed deployment). Every engine must be idempotent, keep the same security decisions, and never
// bring back an element, attribute, URL or CSS value an earlier pass removed.
const indexOf = new Map(all.map((item, i) => [item, i]));
const rtCases = cases.filter((c) => !c.custom);
const rtFirst = rtCases.map((c) => jsSanitize(c.html));
const rtNode = rtFirst.map((h) => nodeSanitize(h));
const rtPhp = phpSanitize(rtNode.map((html) => ({ html })));
const rtFinal = rtPhp.map((h) => jsSanitize(h));
const rtPhpAgain = phpSanitize(rtPhp.map((html) => ({ html })));
const rtNodeAgain = rtNode.map((h) => nodeSanitize(h));
const rtIdemProblems = [];
const rtResurrectProblems = [];
const rtVerdictProblems = [];
const rtSafetyProblems = [];
const rtSecurity = (s) => {
  const v = verdicts(s);
  delete v.iframe; // Node drops iframes by design; losing one is safe, gaining one is not.
  v.css = cssProblems(s).length > 0;
  return v;
};
rtCases.forEach((c, i) => {
  const index = ONLY === null ? i : indexOf.get(c);
  const steps = { js0: rtFirst[i], node: rtNode[i], php: rtPhp[i], js1: rtFinal[i] };
  const pairs = [
    ['browser', steps.js0, jsSanitize(steps.js0)],
    ['node', steps.node, rtNodeAgain[i]],
    ['php', steps.php, rtPhpAgain[i]],
    ['browser-round-trip', steps.js1, jsSanitize(steps.js1)]
  ];
  for (const [engine, before, after] of pairs) {
    if (parse(before).innerHTML !== parse(after).innerHTML) {
      rtIdemProblems.push({ index, engine, before: before.slice(0, 140), after: after.slice(0, 140) });
    }
  }
  const first = rtSecurity(steps.js0);
  const last = rtSecurity(steps.js1);
  for (const key of Object.keys(first)) {
    if (!first[key] && last[key]) {
      rtResurrectProblems.push({ index, key, html: c.html.slice(0, 120), final: steps.js1.slice(0, 140) });
    }
  }
  if (JSON.stringify(first) !== JSON.stringify(last)) {
    rtVerdictProblems.push({ index, html: c.html.slice(0, 100), first: JSON.stringify(first), last: JSON.stringify(last) });
  }
  for (const [label, out] of Object.entries(steps)) {
    const body = parse(out);
    const bad = structural(body);
    const badCss = cssProblems(body);
    if (bad.length || badCss.length) {
      rtSafetyProblems.push({ index, step: label, bad: bad.concat(badCss).slice(0, 3), html: c.html.slice(0, 120) });
    }
  }
  const frameFirst = verdicts(parse(steps.js0)).iframe;
  const frameLast = verdicts(parse(steps.js1)).iframe;
  if (!frameFirst && frameLast) {
    rtResurrectProblems.push({ index, key: 'iframe', html: c.html.slice(0, 120), final: steps.js1.slice(0, 140) });
  }
});
check('browser, Node and PHP sanitisers are idempotent, including after a browser→Node→PHP→browser round trip',
  rtIdemProblems.length === 0,
  rtIdemProblems.slice(0, 3).map((p) => 'case ' + p.index + ' [' + p.engine + ']\n      before ' + p.before + '\n      after  ' + p.after).join('\n'));
check('a browser→Node→PHP→browser round trip keeps the same security decisions and resurrects no removed content',
  rtResurrectProblems.length === 0 && rtVerdictProblems.length === 0 && rtSafetyProblems.length === 0,
  (rtResurrectProblems.slice(0, 2).map((p) => 'resurrect case ' + p.index + ' ' + p.key + ' ' + p.html)
    .concat(rtVerdictProblems.slice(0, 2).map((p) => 'verdict case ' + p.index + ' ' + p.first + ' -> ' + p.last))
    .concat(rtSafetyProblems.slice(0, 2).map((p) => 'unsafe case ' + p.index + ' [' + p.step + '] ' + p.bad.join(', ')))).join(' | '));

const failedIndexes = new Set();
for (const list of [documentProblems, nodeDocumentProblems, verdictProblems, nodeVerdictProblems,
  structuralProblems, cssParityProblems, cssUnsafeProblems, rtIdemProblems, rtResurrectProblems,
  rtVerdictProblems, rtSafetyProblems]) {
  for (const problem of list) {
    if (Number.isInteger(problem.index) && all[problem.index]) failedIndexes.add(problem.index);
  }
}
if (overrideLeak && Number.isInteger(overrideLeak.index) && all[overrideLeak.index]) failedIndexes.add(overrideLeak.index);
if (FAILURE_DIR && failedIndexes.size && ok !== total) {
  const failing = [...failedIndexes].map((index) => {
    const item = all[index];
    return { ...item, kind: item.css ? 'css' : item.hostile ? 'hostile' : 'html', source: 'sanitize-fuzz',
      seed: SEED, caseIndex: index };
  });
  const archived = archiveCases(FAILURE_DIR, failing, { tool: 'sanitize-fuzz', seed: SEED });
  console.log('archived ' + archived.written.length + ' failing case(s) in ' + archived.dir
    + (archived.skipped.length ? ' (' + archived.skipped.length + ' already present)' : ''));
}
const countLabel = saved.length
  ? cases.length + ' cases (' + generated.length + ' generated, ' + saved.length + ' saved)'
  : cases.length + ' generated cases';
console.log(ok + '/' + total + ' fuzzed sanitiser parity checks pass (' + countLabel + ': ' +
  all.filter((c) => !c.hostile && !c.css).length + ' well-formed HTML, ' + all.filter((c) => c.hostile).length
  + ' parser-hostile, ' + all.filter((c) => c.css).length + ' CSS mutations; ' + rtCases.length + ' round-tripped)');
process.exit(ok === total ? 0 : 1);
