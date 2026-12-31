// URL policy and sanitizer fuzzing.
//
// The shared policy in scripts/link-policy.mjs is copied into the browser helper, the Node
// renderer and the PHP sanitizer. This check generates URL inputs across schemes, control and
// Unicode characters, backslashes, credentials, data URIs, relative paths, encoded separators,
// IPv6 hosts and very long strings, then compares:
//   - the shared policy, browser helper and Node helper for every option set;
//   - the PHP URL predicate with the content policy;
//   - the browser, Node and PHP sanitizers for kept href and src values.
// Failures can be archived as replayable cases with AURORA_FUZZ_FAILURE_DIR, and saved cases are
// loaded from AURORA_FUZZ_SAVED_DIR.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { isSafeUrl as policySafeUrl } from '../scripts/link-policy.mjs';
import { isSafeUrl as nodeSafeUrl, sanitize as nodeSanitize } from '../server/render.mjs';
import { archiveCases, loadSavedCases, summarizeCorpus } from '../scripts/fuzz-seeds.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL_COUNT = Number(process.env.AURORA_FUZZ_URL_COUNT || 220);
const SEED = Number(process.env.AURORA_FUZZ_SEED || 0);
const SAVED_DIR = process.env.AURORA_FUZZ_SAVED_DIR || '';
const FAILURE_DIR = process.env.AURORA_FUZZ_FAILURE_DIR || '';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (!pass && detail ? '  ' + String(detail).slice(0, 600) : ''));
};

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
dom.window.eval(fs.readFileSync(path.join(ROOT, 'js/auroradocs.js'), 'utf8'));
dom.window.eval(fs.readFileSync(path.join(ROOT, 'js/aurora-sanitize.js'), 'utf8'));
const browserSafeUrl = dom.window.AuroraDocs.isSafeUrl;
const browserSanitize = (html) => dom.window.AuroraDocs.sanitize(html);

const FIXED = [
  ['https://example.com/x', 'web'], ['http://example.com/x?y=1#z', 'web'],
  ['htTPS://EXAMPLE.COM/X', 'web'], ['https://example.com:8443/a/b?q=1', 'web'],
  ['mailto:writer@example.com', 'contact'], ['tel:+15550100', 'contact'],
  ['sms:+15550100?body=Hi', 'contact'],
  ['#part', 'relative'], ['/local/page', 'relative'], ['./page', 'relative'],
  ['../up', 'relative'], ['page.html', 'relative'], ['?q=1', 'relative'],
  ['//cdn.example/x', 'relative'], ['docs/日本語.html', 'unicode'],
  ['  https://example.com/trimmed  ', 'whitespace'], ['', 'empty'], ['   ', 'empty'],
  ['javascript:alert(1)', 'script'], ['JaVaScRiPt:alert(1)', 'script'],
  [' javascript:alert(1)', 'script'], ['\tjavascript:alert(1)', 'script'],
  ['java\tscript:alert(1)', 'control'], ['java\nscript:alert(1)', 'control'],
  ['java\rscript:alert(1)', 'control'], ['java\0script:alert(1)', 'control'],
  ['java\fscript:alert(1)', 'control'], ['java\u000bscript:alert(1)', 'control'],
  ['java\\script:alert(1)', 'backslash'], ['\\\\evil.example/x', 'backslash'],
  ['https://example.com/\\path', 'backslash'], ['/\\evil.example/x', 'backslash'],
  ['vbscript:msgbox(1)', 'script'], ['livescript:alert(1)', 'script'],
  ['data:image/png;base64,AAAA', 'data'], ['data:image/jpeg;base64,AAAA', 'data'],
  ['data:image/gif;base64,AAAA', 'data'], ['data:image/webp;base64,AAAA', 'data'],
  ['data:image/bmp;base64,AAAA', 'data'], ['data:image/svg+xml,%3Csvg/%3E', 'data-svg'],
  ['data:image/svg+xml;base64,PHN2Zy8+', 'data-svg'], ['data:video/mp4;base64,AAAA', 'data-media'],
  ['data:audio/mpeg;base64,AAAA', 'data-media'],
  ['data:text/html,<script>alert(1)</script>', 'data-html'],
  ['data:application/pdf;base64,AAAA', 'data-html'], ['data:,', 'data-html'],
  ['DATA:IMAGE/PNG;BASE64,AAAA', 'data'],
  ['file:///etc/passwd', 'blocked'], ['blob:https://example.com/x', 'blocked'],
  ['ftp://example.com/x', 'blocked'], ['ws://example.com/socket', 'blocked'],
  ['wss://example.com/socket', 'blocked'], ['foo:bar', 'blocked'],
  ['https://user:pass@example.com/x', 'credentials'], ['https://user@example.com/x', 'credentials'],
  ['https://@example.com', 'credentials'], ['mailto:user:pass@example.com', 'credentials'],
  ['%6a%61vascript:alert(1)', 'encoded'], ['javascript%3Aalert(1)', 'encoded'],
  ['https:%2f%2fexample.com/x', 'encoded'], ['%2f%2fevil.example', 'encoded'],
  ['https://example.com/%2e%2e/x', 'encoded'], ['https://example.com/a%5cpath', 'encoded'],
  ['http://[::1]/', 'ipv6'], ['https://[2001:db8::1]:8443/x', 'ipv6'],
  ['https://[::ffff:127.0.0.1]/', 'ipv6'], ['http://[::1', 'ipv6'],
  ['http://例.example/パス', 'unicode'], ['https://example.com/路径?q=值#片', 'unicode'],
  ['javascript：alert(1)', 'unicode'], ['java\u200bscript:alert(1)', 'unicode'],
  ['https://example.com/\u00a0path', 'unicode'], ['https://example.com/😀/x', 'unicode'],
  ['a/'.repeat(1000), 'long'], ['https://example.com/' + 'a'.repeat(3000), 'long'],
  ['javascript:' + 'a'.repeat(2000), 'long'], ['x'.repeat(5000), 'long'],
  ['/'.repeat(2000), 'long'], ['?q=' + 'x'.repeat(2000), 'long'],
  ['data:image/png;base64,' + 'A'.repeat(4000), 'long']
];

const BASES = [
  'https://example.com/x', 'http://example.com/a?b=1', 'mailto:a@example.com',
  'tel:+15550100', 'sms:+15550100', 'javascript:alert(1)', 'vbscript:msgbox(1)',
  'data:image/png;base64,AAAA', 'data:image/svg+xml,%3Csvg/%3E', 'file:///etc/passwd',
  'ftp://example.com/x', 'foo:bar', '/local/page', '../up', './page', '#part'
];
const PREFIXES = [' ', '\t', '\n', '\r', '\f', '\0', '\u000b', '  '];
const INSERTS = ['\t', '\n', '\r', '\f', '\0', '\u000b'];
const SUFFIXES = ['', '#x', '?q=1', '/a/../b', '\t', '\n', '/%2e%2e/x', '/\\path', '?a=\u00a0b'];

function makeUrlCases() {
  const list = FIXED.map(([value, category]) => ({ value, category }));
  for (let i = 0; i < URL_COUNT; i++) {
    const rnd = mulberry32(0xD00D + SEED + i * 2654435);
    const base = BASES[Math.floor(rnd() * BASES.length)];
    let value;
    switch (Math.floor(rnd() * 10)) {
      case 0:
        value = PREFIXES[Math.floor(rnd() * PREFIXES.length)] + base;
        break;
      case 1: {
        const at = Math.floor(rnd() * (base.length + 1));
        value = base.slice(0, at) + INSERTS[Math.floor(rnd() * INSERTS.length)] + base.slice(at);
        break;
      }
      case 2:
        value = base.split('').map((ch) => (rnd() < 0.45 ? ch.toUpperCase() : ch)).join('');
        break;
      case 3:
        value = base + SUFFIXES[Math.floor(rnd() * SUFFIXES.length)];
        break;
      case 4:
        value = base + '/路径/' + '😀'.repeat(Math.floor(rnd() * 3) + 1) + '?q=值';
        break;
      case 5:
        value = (rnd() < 0.5 ? './' : '/') + base;
        break;
      case 6:
        value = base.slice(0, Math.floor(rnd() * base.length + 1)) + '/\\' + base.slice(1);
        break;
      case 7:
        value = base.replace(/:/g, rnd() < 0.5 ? '%3A' : '：');
        break;
      case 8:
        value = (/^https?:/i.test(base) ? base : 'https://example.com/') + 'a'.repeat(Math.floor(rnd() * 400) + 1);
        break;
      default:
        value = base + '%5c' + 'b'.repeat(Math.floor(rnd() * 30));
        break;
    }
    list.push({ value, category: 'generated' });
  }
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const id = item.category + '\0' + item.value;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(item);
  }
  if (SAVED_DIR) {
    for (const saved of loadSavedCases(SAVED_DIR)) {
      if (typeof saved.url !== 'string') continue;
      const id = 'saved\0' + saved.url;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ value: saved.url, category: saved.category || 'saved', saved: true });
    }
  }
  return out;
}

function phpUrlDecisions(items) {
  const code = [
    'require $argv[1];',
    '$items = json_decode(stream_get_contents(STDIN), true);',
    '$out = [];',
    'foreach ($items as $item) { $out[] = aurora_sanitize_url((string)$item["value"], !empty($item["svg"])); }',
    'echo json_encode($out);'
  ].join('\n');
  const run = spawnSync('php', ['-r', code, path.join(ROOT, 'sanitizer/sanitize.php')], {
    input: JSON.stringify(items), encoding: 'utf8', maxBuffer: 32 * 1024 * 1024
  });
  if (run.status !== 0) throw new Error((run.stderr || run.stdout || 'php failed').trim());
  return JSON.parse(run.stdout);
}

function phpSanitize(cases) {
  const run = spawnSync('php', [path.join(ROOT, 'sanitizer/sanitize.php')], {
    input: JSON.stringify({ cases }),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024
  });
  if (run.status !== 0) throw new Error((run.stderr || run.stdout || 'php failed').trim());
  return JSON.parse(run.stdout).results.map((entry) => entry.html);
}

const badCases = new Map();
function recordBad(entry, detail) {
  const key = entry.category + '\0' + entry.value;
  if (!badCases.has(key)) badCases.set(key, { ...entry, detail: String(detail).slice(0, 300) });
}

const corpus = makeUrlCases();
const values = corpus.map((item) => item.value);
const optionSets = [
  {},
  { allowData: true },
  { allowData: true, allowSvg: true },
  { allowContact: false },
  { allowData: true, allowContact: false }
];

let strictMismatch = 0;
const strictDetail = [];
for (const opts of optionSets) {
  for (const item of corpus) {
    const expected = policySafeUrl(item.value, opts);
    const node = nodeSafeUrl(item.value, opts);
    const browser = browserSafeUrl(item.value, opts);
    if (node !== expected || browser !== expected) {
      strictMismatch++;
      if (strictDetail.length < 5) {
        strictDetail.push(JSON.stringify(opts) + ' ' + JSON.stringify(item.value.slice(0, 80))
          + ' policy=' + expected + ' node=' + node + ' browser=' + browser);
      }
      recordBad(item, 'helper mismatch ' + JSON.stringify(opts));
    }
  }
}
check('shared URL policy, browser helper and Node helper agree for every generated URL and option set',
  strictMismatch === 0, strictDetail.join('; '));

const phpUrl = phpUrlDecisions(corpus.map((item) => ({ value: item.value, svg: false })));
const phpImgUrl = phpUrlDecisions(corpus.map((item) => ({ value: item.value, svg: true })));
let phpMismatch = 0;
const phpDetail = [];
corpus.forEach((item, i) => {
  const hrefExpected = policySafeUrl(item.value, { allowData: true });
  const imgExpected = policySafeUrl(item.value, { allowData: true, allowSvg: true });
  if (phpUrl[i] !== hrefExpected || phpImgUrl[i] !== imgExpected) {
    phpMismatch++;
    if (phpDetail.length < 5) {
      phpDetail.push(JSON.stringify(item.value.slice(0, 80)) + ' policy=' + hrefExpected + '/' + imgExpected
        + ' php=' + phpUrl[i] + '/' + phpImgUrl[i]);
    }
    recordBad(item, 'php URL decision mismatch');
  }
});
check('PHP URL predicate agrees with the shared content policy for href and image contexts',
  phpMismatch === 0, phpDetail.join('; '));

const invariantProblems = [];
for (const item of corpus) {
  const compact = item.value.replace(/[\u0000-\u0020\u007F]+/g, '');
  const dangerous = /^(?:javascript|vbscript|livescript):/i.test(compact);
  const backslash = item.value.includes('\\');
  for (const opts of optionSets) {
    if ((dangerous || backslash) && policySafeUrl(item.value, opts)) {
      invariantProblems.push(JSON.stringify(item.value.slice(0, 80)) + ' allowed under ' + JSON.stringify(opts));
      recordBad(item, 'unsafe URL allowed by policy');
    }
  }
}
check('dangerous schemes and backslash URLs stay blocked under every option set',
  invariantProblems.length === 0, invariantProblems.slice(0, 5).join('; '));

const dataProblems = [];
for (const item of corpus) {
  const compact = item.value.replace(/[\u0000-\u0020\u007F]+/g, '').toLowerCase();
  if (!compact.startsWith('data:image/svg+xml')) continue;
  if (policySafeUrl(item.value, { allowData: true }) !== false) dataProblems.push('href allowed ' + item.value.slice(0, 50));
  if (policySafeUrl(item.value, { allowData: true, allowSvg: true }) !== true) dataProblems.push('img refused ' + item.value.slice(0, 50));
}
check('SVG data URLs are refused on links and kept only for images', dataProblems.length === 0, dataProblems.join('; '));

// The sanitizers use the content policy: data: media is allowed, SVG data only on img src.
// Raw NUL characters are skipped in markup because HTML parsers truncate attributes at them;
// the policy and PHP predicate checks above cover the NUL spelling directly.
const htmlCases = [];
for (const item of corpus) {
  if (item.value.includes('\u0000')) continue;
  const escaped = item.value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  htmlCases.push({ item, tag: 'a', attr: 'href', html: '<a href="' + escaped + '">x</a>',
    expected: policySafeUrl(item.value, { allowData: true }) });
  htmlCases.push({ item, tag: 'img', attr: 'src', html: '<img src="' + escaped + '" alt="x">',
    expected: policySafeUrl(item.value, { allowData: true, allowSvg: true }) });
}
const phpHtml = phpSanitize(htmlCases.map((entry) => ({ html: entry.html })));
const parseDoc = dom.window.document.implementation.createHTMLDocument('');
function keptAttribute(html, tag, attr) {
  parseDoc.body.innerHTML = String(html || '');
  const el = parseDoc.body.querySelector(tag);
  return el ? el.hasAttribute(attr) : false;
}
const sanitizerProblems = { browser: [], node: [], php: [] };
htmlCases.forEach((entry, i) => {
  const outputs = {
    browser: browserSanitize(entry.html),
    node: nodeSanitize(entry.html),
    php: phpHtml[i]
  };
  for (const [runtime, html] of Object.entries(outputs)) {
    const kept = keptAttribute(html, entry.tag, entry.attr);
    if (kept !== entry.expected) {
      sanitizerProblems[runtime].push(runtime + ' ' + entry.tag + ' ' + JSON.stringify(entry.item.value.slice(0, 80))
        + ' expected ' + entry.expected + ' got ' + kept);
      recordBad(entry.item, runtime + ' sanitizer decision mismatch');
    }
  }
});
for (const runtime of ['browser', 'node', 'php']) {
  check(runtime + ' sanitizer keeps or drops every generated URL exactly as the shared policy decides',
    sanitizerProblems[runtime].length === 0, sanitizerProblems[runtime].slice(0, 5).join('; '));
}

// Seed archive and load helper checks, plus a small saved-case run of the sanitize fuzzer.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-fuzz-seeds-'));
try {
  const first = archiveCases(tmp, [
    { html: '<p>saved</p>', kind: 'html' },
    { url: 'javascript:alert(1)', kind: 'url', category: 'script' }
  ], { tool: 'url-fuzz-test' });
  const second = archiveCases(tmp, [
    { html: '<p>saved</p>', kind: 'html' },
    { url: 'javascript:alert(1)', kind: 'url', category: 'script' }
  ]);
  const loaded = loadSavedCases(tmp);
  const summary = summarizeCorpus(loaded);
  check('seed archive writes deterministic files and skips duplicates',
    first.written.length === 2 && second.written.length === 0 && second.skipped.length === 2
      && loaded.length === 2 && summary.total === 2 && summary.html === 1 && summary.url === 1,
    JSON.stringify({ first, second, summary }));
  const cli = spawnSync(process.execPath, [path.join(ROOT, 'scripts/fuzz-seeds.mjs'), '--list', tmp], { encoding: 'utf8' });
  let cliSummary = null;
  try { cliSummary = JSON.parse(cli.stdout); } catch (err) { /* checked below */ }
  check('seed CLI lists the saved corpus', cli.status === 0 && cliSummary && cliSummary.total === 2,
    (cli.stderr || cli.stdout || '').slice(0, 300));

  const savedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-fuzz-saved-'));
  try {
    archiveCases(savedDir, [{ html: '<p>saved corpus case</p>', kind: 'html' }]);
    const run = spawnSync(process.execPath, [path.join(ROOT, 'test/sanitize-fuzz.mjs')], {
      cwd: ROOT,
      env: { ...process.env, AURORA_FUZZ_COUNT: '2', AURORA_FUZZ_CSS_COUNT: '1', AURORA_FUZZ_SAVED_DIR: savedDir },
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024
    });
    check('sanitize fuzzer loads and reports saved cases', run.status === 0
      && /fuzzed sanitiser parity checks pass/.test(run.stdout || '') && /\b1 saved\b/.test(run.stdout || ''),
      ((run.stdout || '') + (run.stderr || '')).slice(-400));
  } finally {
    fs.rmSync(savedDir, { recursive: true, force: true });
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

if (FAILURE_DIR && badCases.size && ok !== total) {
  const archived = archiveCases(FAILURE_DIR, [...badCases.values()], { tool: 'url-fuzz', seed: SEED });
  console.log('archived ' + archived.written.length + ' failing URL case(s) in ' + archived.dir
    + (archived.skipped.length ? ' (' + archived.skipped.length + ' already present)' : ''));
}

console.log(ok + '/' + total + ' URL fuzz checks pass (' + corpus.length + ' URLs, ' + htmlCases.length
  + ' sanitizer cases, ' + optionSets.length + ' option sets)');
process.exit(ok === total ? 0 : 1);
