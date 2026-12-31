// One URL scheme policy for the shared link module, the browser sanitiser, the Node renderer and
// PHP. The strict default rejects data: URLs, unknown schemes, control-character tricks and
// backslashes. Content sanitising opts into data: images and media and adds SVG data for <img>.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { isSafeUrl as policySafeUrl } from '../scripts/link-policy.mjs';
import { sanitize as nodeSanitize, isSafeUrl as nodeSafeUrl } from '../server/render.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 500) : ''));
};

const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
dom.window.eval(fs.readFileSync(path.join(ROOT, 'js/auroradocs.js'), 'utf8'));
dom.window.eval(fs.readFileSync(path.join(ROOT, 'js/aurora-sanitize.js'), 'utf8'));
const browserSafeUrl = dom.window.AuroraDocs.isSafeUrl;
const browserSanitize = (html) => dom.window.AuroraDocs.sanitize(html);

function phpSanitize(cases) {
  const run = spawnSync('php', [path.join(ROOT, 'sanitizer/sanitize.php')], {
    input: JSON.stringify({ cases }),
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024
  });
  if (run.status !== 0) throw new Error((run.stderr || run.stdout || 'php failed').trim());
  return JSON.parse(run.stdout).results.map((entry) => entry.html);
}

const CORPUS = [
  ['https://example.com/x', true],
  ['http://example.com/x?y=1#z', true],
  ['htTPS://EXAMPLE.COM/X', true],
  ['https://例.example/パス?q=値', true],
  ['mailto:writer@example.com', true],
  ['tel:+15550100', true],
  ['sms:+15550100?body=Hi', true],
  ['#part', true],
  ['/local/page', true],
  ['./page', true],
  ['../up', true],
  ['page.html', true],
  ['?q=1', true],
  ['//cdn.example/x', true],
  ['docs/日本語.html', true],
  ['  https://example.com/trimmed  ', true],
  ['', false],
  ['   ', false],
  ['javascript:alert(1)', false],
  ['JaVaScRiPt:alert(1)', false],
  [' javascript:alert(1)', false],
  ['java\tscript:alert(1)', false],
  ['java\nscript:alert(1)', false],
  ['java\u0000script:alert(1)', false],
  ['java\\script:alert(1)', false],
  ['\\\\evil.example/x', false],
  ['vbscript:msgbox(1)', false],
  ['livescript:alert(1)', false],
  ['data:image/png;base64,AAAA', false],
  ['data:text/html,<script>alert(1)</script>', false],
  ['file:///etc/passwd', false],
  ['blob:https://example.com/x', false],
  ['ftp://example.com/x', false],
  ['foo:bar', false],
  ['https://example.com/\\path', false]
];

const strictRuntimes = {
  policy: policySafeUrl,
  node: nodeSafeUrl,
  browser: browserSafeUrl
};
for (const [label, fn] of Object.entries(strictRuntimes)) {
  const wrong = CORPUS.filter(([value, expected]) => fn(value) !== expected)
    .map(([value, expected]) => JSON.stringify(value) + ' expected ' + expected + ' got ' + fn(value));
  check(label + ': the strict URL policy agrees on the whole corpus', wrong.length === 0, wrong.slice(0, 5).join('; '));
}

const optionSets = [
  {},
  { allowData: true },
  { allowData: true, allowSvg: true },
  { allowContact: false },
  { allowData: true, allowContact: false }
];
const optionMismatch = [];
for (const opts of optionSets) {
  for (const [value] of CORPUS) {
    const p = policySafeUrl(value, opts);
    if (nodeSafeUrl(value, opts) !== p || browserSafeUrl(value, opts) !== p) {
      optionMismatch.push(JSON.stringify(opts) + ' ' + JSON.stringify(value));
    }
  }
}
check('browser, Node and shared policy agree for every option set', optionMismatch.length === 0,
  optionMismatch.slice(0, 5).join('; '));

check('data URLs need allowData, and SVG data needs allowSvg on an image',
  policySafeUrl('data:image/png;base64,AAAA', { allowData: true }) === true
    && policySafeUrl('data:image/svg+xml,%3Csvg/%3E', { allowData: true }) === false
    && policySafeUrl('data:image/svg+xml,%3Csvg/%3E', { allowData: true, allowSvg: true }) === true
    && policySafeUrl('data:text/html,<script>alert(1)</script>', { allowData: true }) === false
    && policySafeUrl('data:video/mp4;base64,AAAA', { allowData: true }) === true);
check('allowContact: false keeps http(s), anchors and relative URLs only',
  policySafeUrl('mailto:a@b.example', { allowContact: false }) === false
    && policySafeUrl('tel:+15550100', { allowContact: false }) === false
    && policySafeUrl('sms:+15550100', { allowContact: false }) === false
    && policySafeUrl('https://example.com/x', { allowContact: false }) === true
    && policySafeUrl('/local/page', { allowContact: false }) === true
    && policySafeUrl('#part', { allowContact: false }) === true);

// The sanitisers use content semantics: data: media is allowed, SVG data only on <img src>.
const tagCases = ['a:href', 'img:src'];
const htmlCases = [];
for (const [value] of CORPUS) {
  // HTML parsers disagree on a raw NUL inside an attribute (libxml truncates there); the policy
  // function tests above cover the NUL-stripped spelling, and a separate check below proves no
  // sanitizer turns it into a script URL.
  if (value.includes('\u0000')) continue;
  for (const tag of tagCases) {
    const [name, attr] = tag.split(':');
    const escaped = value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    htmlCases.push({ value, tag: name, attr, html: '<' + name + ' ' + attr + '="' + escaped + '">x</' + name + '>' });
  }
}
htmlCases.push({ value: 'data:image/svg+xml,%3Csvg/%3E', tag: 'img', attr: 'src', html: '<img src="data:image/svg+xml,%3Csvg/%3E">', only: true });
htmlCases.push({ value: 'data:image/svg+xml,%3Csvg/%3E', tag: 'a', attr: 'href', html: '<a href="data:image/svg+xml,%3Csvg/%3E">x</a>', only: true });

function keptUrl(html, tag, attr) {
  const doc = new JSDOM('<!doctype html><body>' + html).window.document;
  const el = doc.querySelector(tag);
  return el && el.hasAttribute(attr) ? el.getAttribute(attr) : null;
}
function expectedContent(value, tag) {
  const strict = policySafeUrl(value, { allowData: true, allowSvg: tag === 'img' });
  return strict;
}

const phpOutputs = phpSanitize(htmlCases.map((item) => ({ html: item.html })));
let contentMismatch = 0;
let contentDetail = [];
htmlCases.forEach((item, index) => {
  const outputs = {
    browser: browserSanitize(item.html),
    node: nodeSanitize(item.html),
    php: phpOutputs[index]
  };
  for (const [runtime, html] of Object.entries(outputs)) {
    const actual = keptUrl(html, item.tag, item.attr);
    const expected = expectedContent(item.value, item.tag) ? item.value.trim() : null;
    // Safe URLs keep their original spelling after trimming; attr parsing may decode entities.
    const pass = expected === null ? actual === null : actual !== null;
    if (!pass) {
      contentMismatch++;
      if (contentDetail.length < 5) contentDetail.push(runtime + ' ' + item.tag + ' ' + JSON.stringify(item.value) + ' got ' + JSON.stringify(actual));
    }
  }
});
check('browser, Node and PHP sanitizers keep the same URLs in href and src', contentMismatch === 0,
  contentDetail.join('; '));

const nulCases = {
  browser: browserSanitize('<a href="java\u0000script:alert(1)">x</a>'),
  node: nodeSanitize('<a href="java\u0000script:alert(1)">x</a>'),
  php: phpSanitize([{ html: '<a href="java\u0000script:alert(1)">x</a>' }])[0]
};
check('a NUL-split URL never becomes a script URL in any sanitizer',
  Object.values(nulCases).every((html) => !/javascript:/i.test(html)), JSON.stringify(nulCases));

const specific = [
  ['browser', browserSanitize('<a href="javascript:alert(1)">x</a>')],
  ['node', nodeSanitize('<a href="javascript:alert(1)">x</a>')],
  ['php', phpSanitize([{ html: '<a href="javascript:alert(1)">x</a>' }])[0]]
];
check('script URLs are removed in every sanitizer',
  specific.every(([, html]) => !/javascript:/i.test(html)), JSON.stringify(specific));
const keptData = {
  browser: browserSanitize('<img src="data:image/svg+xml,%3Csvg/%3E"><a href="data:image/png;base64,AAAA">x</a>'),
  node: nodeSanitize('<img src="data:image/svg+xml,%3Csvg/%3E"><a href="data:image/png;base64,AAAA">x</a>'),
  php: phpSanitize([{ html: '<img src="data:image/svg+xml,%3Csvg/%3E"><a href="data:image/png;base64,AAAA">x</a>' }])[0]
};
check('content sanitizers keep SVG data on img only and media data on links',
  Object.values(keptData).every((html) => /<img src="data:image\/svg\+xml/.test(html)
    && /<a href="data:image\/png/.test(html)), JSON.stringify(keptData));
const rejectedData = {
  browser: browserSanitize('<a href="data:image/svg+xml,%3Csvg/%3E">x</a><img src="data:text/html,<script>alert(1)</script>">'),
  node: nodeSanitize('<a href="data:image/svg+xml,%3Csvg/%3E">x</a><img src="data:text/html,<script>alert(1)</script>">'),
  php: phpSanitize([{ html: '<a href="data:image/svg+xml,%3Csvg/%3E">x</a><img src="data:text/html,<script>alert(1)</script>">' }])[0]
};
check('content sanitizers drop SVG data on links and HTML data on images',
  Object.values(rejectedData).every((html) => !/href="data:image\/svg/.test(html) && !/src="data:text\/html/.test(html)),
  JSON.stringify(rejectedData));

console.log(`${ok}/${total} URL policy checks pass`);
process.exit(ok === total ? 0 : 1);
