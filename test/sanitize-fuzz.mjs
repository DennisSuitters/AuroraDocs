// Sanitiser parity, fuzzed.
//
// test/sanitize-corpus.mjs proves that a curated list of attacks is handled the same way by both
// engines. This check attacks the other invariant: for generated markup, js/aurora-sanitize.js and
// sanitizer/sanitize.php must produce the SAME document, not merely the same verdict. Deployments
// mix the two (the browser on save, PHP on the server), so a divergence is how one side silently
// becomes weaker than the other.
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
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jsdom from 'jsdom';

const { JSDOM } = jsdom;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = fs.readFileSync(path.join(ROOT, 'js/aurora-sanitize.js'), 'utf8');
const CASES = Number(process.env.AURORA_FUZZ_COUNT || 300);
const ONLY = process.env.AURORA_FUZZ_CASE ? Number(process.env.AURORA_FUZZ_CASE) : null;

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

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

/** One document's body, so both engines' output is read by the same parser. */
function parse(html) {
  return new JSDOM('<!doctype html><body>' + html).window.document.body;
}

/** What a parsed output must never contain: handlers, forbidden elements, script URLs. */
function structural(body) {
  const bad = [];
  for (const el of body.querySelectorAll('*')) {
    for (const attr of el.attributes) if (/^on/i.test(attr.name)) bad.push(el.nodeName + '@' + attr.name);
  }
  if (body.querySelector('script,style,object,embed,noscript,form,input,button,svg,math,link,meta,base')) bad.push('forbidden element');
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
];
const TEXT = ['hello', 'a < b', '&amp;', '&#x3c;script&#x3e;', 'Süß & Straße', ''];


function attrFor(rnd, tag) {
  if (rnd() < 0.55) {
    const pick = ATTRS[Math.floor(rnd() * ATTRS.length)];
    return ' ' + pick[0] + '="' + pick[1].replace(/"/g, '&quot;') + '"';
  }
  return ' ' + (tag === 'a' ? 'href' : 'src') + '="' + URLS[Math.floor(rnd() * URLS.length)] + '"';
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

function makeCases(count) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const rnd = mulberry32(0xA11CE + i * 7919);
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
  return list.map((c) => ({ ...c, hostile: false }));
}

/** Parser-hostile fragments: verdicts only. */
function makeHostileCases(count) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const rnd = mulberry32(0xBEEF + i * 104729);
    const part = HOSTILE[Math.floor(rnd() * HOSTILE.length)];
    const text = TEXT[Math.floor(rnd() * TEXT.length)];
    list.push({ html: part + '<p>' + text + '</p>' + part, custom: null, hostile: true });
  }
  return list;
}

const all = makeCases(CASES).concat(makeHostileCases(100));
const cases = ONLY === null ? all : [all[ONLY % all.length]];
const phpResults = phpSanitize(cases);

const documentProblems = [];
const verdictProblems = [];
const structuralProblems = [];
let overrideLeak = null;

cases.forEach((c, i) => {
  const index = ONLY === null ? i : ONLY % all.length;
  const jsBody = parse(jsSanitize(c.html, c.custom));
  const phpBody = parse(phpResults[i]);
  const a = jsBody.innerHTML;
  const b = phpBody.innerHTML;
  if (!c.hostile && a !== b) documentProblems.push({ index, html: c.html, custom: c.custom, js: a, php: b });
  if (c.hostile) {
    const va = verdicts(a), vb = verdicts(b);
    if (JSON.stringify(va) !== JSON.stringify(vb)) verdictProblems.push({ index, html: c.html, js: JSON.stringify(va), php: JSON.stringify(vb) });
  }
  // The override cases are in the main run: reuse their output instead of sanitising them again.
  if (c.custom && c.custom.removeTags && c.custom.removeTags.includes('iframe') && /<iframe/i.test(a + b)) {
    overrideLeak = { index, js: a, php: b };
  }

  for (const [label, body] of [['js', jsBody], ['php', phpBody]]) {
    const bad = structural(body);
    if (bad.length) structuralProblems.push({ index, label, bad: bad.slice(0, 4), html: c.html });
  }
});

function verdicts(s) {
  return {
    script: /<script/i.test(s), iframe: /<iframe/i.test(s), handler: /\son[a-z]+\s*=/i.test(s),
    jsUrl: /javascript:/i.test(s), svg: /<svg/i.test(s), math: /<math/i.test(s),
  };
}

check('the engines produce the same document for well-formed input', documentProblems.length === 0,
  documentProblems.slice(0, 3).map((p) => 'case ' + p.index + ' ' + p.html.slice(0, 80) + '\n      js  ' + p.js.slice(0, 100) + '\n      php ' + p.php.slice(0, 100)).join('\n'));
check('the engines reach the same verdicts for parser-hostile input', verdictProblems.length === 0,
  verdictProblems.slice(0, 3).map((p) => 'case ' + p.index + ' ' + p.html.slice(0, 80) + '\n      js  ' + p.js + '\n      php ' + p.php).join('\n'));
check('no generated output keeps a handler, forbidden element or script URL', structuralProblems.length === 0,
  structuralProblems.slice(0, 3).map((p) => 'case ' + p.index + ' [' + p.label + '] ' + p.bad.join(', ')).join(' | '));
check('removeTags: [iframe] removes embeds in both engines', overrideLeak === null,
  overrideLeak ? 'case ' + overrideLeak.index + '\n      js  ' + overrideLeak.js + '\n      php ' + overrideLeak.php : '');

console.log(ok + '/' + total + ' fuzzed sanitiser parity checks pass (' + cases.length + ' generated cases: ' +
  all.filter((c) => !c.hostile).length + ' well-formed, ' + all.filter((c) => c.hostile).length + ' parser-hostile)');
process.exit(ok === total ? 0 : 1);
