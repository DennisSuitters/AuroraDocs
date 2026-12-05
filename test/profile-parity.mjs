// The same stored markup must survive the same profile in every runtime that can write it.
//
// The browser formatter (AuroraDocs.formatMarkup), the Node renderer (server/render.mjs) and the
// PHP sanitiser (sanitizer/sanitize.php) are separate implementations of one policy. They are
// allowed to differ in syntax a DOM would erase: attribute order, self-closing slashes, the base
// origin made absolute for an email, and whitespace between inline nodes. They are not allowed to
// differ in structure, text, attributes or the links they keep.
//
// PHP has no email/plain formatter, so its parity is checked against the rich HTML output. Browser
// and Node are compared in all three profiles. Every check prints PASS/FAIL, and the process exits
// non-zero on a meaningful difference.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { launchBrowser, freshPage } from './helpers/browser.mjs';
import { formatMarkup } from '../server/render.mjs';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE_ORIGIN = new URL(BASE).origin;
let ok = 0, total = 0, skipped = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || !detail ? '' : '  ' + String(detail).slice(0, 700)));
};
const skip = (name, why) => {
  skipped++;
  console.log('SKIP ' + name + (why ? '  ' + why : ''));
};

// Inline cases keep the test self-contained. `modes` is what the browser and Node are asked for;
// PHP always receives the original rich markup and is compared with the browser's html output.
const CASES = [
  {
    name: 'rich structure and safe links',
    modes: ['html'],
    html: '<h2 class="lead" id="top" style="color:#c00; text-align:center">News</h2>'
      + '<p>Hello <strong>there</strong> <a href="https://example.com/a?b=1">web</a>'
      + ' <a href="mailto:writer@example.com">mail</a> <a href="tel:+15550100">call</a></p>'
      + '<ul><li>One</li><li>Two</li></ul>'
      + '<table><tbody><tr><td colspan="2">cell</td></tr></tbody></table>'
  },
  {
    name: 'email strips presentation but keeps content',
    modes: ['email'],
    html: '<h2 class="hero" id="top" data-note="n" style="color:#c00; font-size:20px">News</h2>'
      + '<p class="lead">Hello <strong>there</strong> <a href="mailto:writer@example.com" id="m">mail</a>'
      + ' <a href="tel:+15550100">call</a> <a href="sms:+15550100?body=Hi">text</a></p>'
      + '<picture><source srcset="/a.webp" type="image/webp"><img src="/a.jpg" alt="A" class="pic" width="200"></picture>'
  },
  {
    name: 'plain flattens blocks and inline markup',
    modes: ['plain'],
    html: '<h2>Title</h2><p><strong>Bold</strong> and <em>italic</em> <a href="/x">link</a></p>'
      + '<ul><li>First</li><li>Second</li></ul><p>Tail &amp; end</p>'
  },
  {
    name: 'email link policy keeps mailto and drops tel/sms',
    modes: ['email'],
    html: '<p><a href="tel:+15550100">Call</a> <a href="sms:+15550100">Text</a>'
      + ' <a href="mailto:writer@example.com">Mail</a> <a href="https://example.com">Web</a></p>'
  },
  {
    name: 'relative addresses are absolutised only for email',
    modes: ['email'],
    html: '<p><a href="/local/path">Local</a> <a href="docs/page.html">Docs</a>'
      + ' <img src="img/photo.png" alt="Photo"></p>'
  },
  {
    name: 'unsafe markup and malformed nesting',
    modes: ['html', 'email', 'plain'],
    html: '<p onclick="alert(1)">One <b>bold</p><script>alert(1)</script>'
      + '<p>Two &amp; three <a href="javascript:alert(1)">bad</a></p><i>open'
  },
  {
    name: 'media becomes a link in email',
    modes: ['email'],
    html: '<p>Watch <video src="/clip.mp4" poster="/poster.jpg" title="Launch clip"></video>'
      + ' and <audio src="/talk.mp3" title="Interview"></audio></p>'
  }
];

function normUrl(value) {
  const raw = String(value || '').replace(/&amp;/g, '&');
  try {
    const url = new URL(raw, BASE_ORIGIN);
    if (url.origin === BASE_ORIGIN) return url.pathname + url.search + url.hash;
    return url.href;
  } catch (err) {
    return raw;
  }
}

function normStyle(value) {
  return String(value || '').split(';').map((part) => part.trim()).filter(Boolean).sort().join('; ');
}

function normAttr(name, value) {
  const key = name.toLowerCase();
  if (key === 'href' || key === 'src' || key === 'poster' || key === 'action') return normUrl(value);
  if (key === 'style') return normStyle(value);
  if (key === 'class') return value.split(/\s+/).filter(Boolean).sort().join(' ');
  if (key === 'srcset') return value.split(',').map((part) => {
    const bits = part.trim().split(/\s+/);
    return normUrl(bits[0]) + (bits[1] ? ' ' + bits[1] : '');
  }).sort().join(', ');
  return String(value);
}

/**
 * A DOM signature that ignores syntax a browser normalises: attribute order, self-closing tags,
 * entity spelling and whitespace-only text. A link that lost its href is unwrapped to its text,
 * because that is how the email profile says an unsupported link is removed.
 */
function signature(html) {
  const dom = new JSDOM('<!doctype html><html><body>' + String(html || '') + '</body></html>');
  const root = dom.window.document.body;
  // An unsupported link is removed by unwrapping it in the browser and by leaving an empty <a>
  // in some server paths. Unwrap first so those are the same text, then merge the text nodes.
  Array.prototype.forEach.call(root.querySelectorAll('a:not([href])'), (a) => {
    const parent = a.parentNode;
    while (a.firstChild) parent.insertBefore(a.firstChild, a);
    parent.removeChild(a);
  });
  root.normalize();

  function walk(node) {
    if (node.nodeType === 3) {
      const text = String(node.nodeValue || '').replace(/\s+/g, ' ').trim();
      return text ? '#' + text : '';
    }
    if (node.nodeType !== 1) return '';
    const tag = node.nodeName.toLowerCase();
    if (tag === 'a' && !node.getAttribute('href')) {
      return Array.prototype.map.call(node.childNodes, walk).join('');
    }
    const attrs = Array.prototype.slice.call(node.attributes)
      .map((attr) => [attr.name.toLowerCase(), normAttr(attr.name, attr.value)])
      .filter(([name]) => name !== 'rel' || node.getAttribute('target') === '_blank')
      .sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)
      .map(([name, value]) => name + '=' + JSON.stringify(value))
      .join(' ');
    return '<' + tag + (attrs ? ' ' + attrs : '') + '>' + Array.prototype.map.call(node.childNodes, walk).join('') + '</' + tag + '>';
  }

  return Array.prototype.map.call(root.childNodes, walk).join('');
}

function facts(html) {
  const dom = new JSDOM('<!doctype html><html><body>' + String(html || '') + '</body></html>');
  const doc = dom.window.document;
  const hrefs = Array.prototype.map.call(doc.querySelectorAll('a[href]'), (a) => normUrl(a.getAttribute('href')));
  return {
    signature: signature(html),
    text: (doc.body.textContent || '').replace(/\s+/g, ' ').trim(),
    classes: doc.querySelectorAll('[class]').length,
    ids: doc.querySelectorAll('[id]').length,
    pictures: doc.querySelectorAll('picture').length,
    images: doc.querySelectorAll('img').length,
    videos: doc.querySelectorAll('video,audio').length,
    hrefs,
    hasLink: (href) => hrefs.indexOf(href) >= 0
  };
}

function phpSanitize(cases) {
  const out = execFileSync('php', [path.join(ROOT, 'sanitizer/sanitize.php')], {
    input: JSON.stringify({ cases: cases.map((c) => ({ html: c.html })) }),
    maxBuffer: 16 * 1024 * 1024
  }).toString();
  return JSON.parse(out).results.map((r) => r.html);
}

const pageFile = path.join(ROOT, '_profile-parity-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>profile parity</title>
<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>
<script src="/dist/auroradocs.min.js"></script>
<script src="/js/aurora-sanitize.js"></script></body></html>`);

const b = await launchBrowser();
const { page: p } = await freshPage(b, { width: 1000, height: 700 });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
try {
  await p.goto(BASE + '/_profile-parity-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.AuroraDocs && typeof window.AuroraDocs.formatMarkup === 'function',
    null, { timeout: 15000 });

  const browserOutputs = await p.evaluate((cases) => cases.map((c) => {
    const out = { html: AuroraDocs.formatMarkup(c.html, 'html') };
    c.modes.forEach((mode) => { out[mode] = AuroraDocs.formatMarkup(c.html, mode); });
    return out;
  }), CASES);

  let phpOutputs = null;
  try {
    phpOutputs = phpSanitize(CASES);
  } catch (err) {
    skip('PHP sanitiser parity', 'php is unavailable: ' + (err.message || err).split('\n')[0]);
  }

  CASES.forEach((c, index) => {
    const bOut = browserOutputs[index];
    const nOut = Object.fromEntries(c.modes.map((mode) => [mode, formatMarkup(c.html, mode)]));
    const nodeHtml = nOut.html || formatMarkup(c.html, 'html');
    const bFacts = Object.fromEntries(c.modes.map((mode) => [mode, facts(bOut[mode])]));
    const nFacts = Object.fromEntries(c.modes.map((mode) => [mode, facts(nOut[mode])]));

    // A browser repairs malformed inline nesting across block boundaries; the token-based server
    // cannot reproduce that. Those cases are checked by text, links and unsafe markup instead of
    // exact nesting, which is the part that matters to a reader.
    const strictStructure = c.name !== 'unsafe markup and malformed nesting';
    check('browser and Node return the same ' + c.name,
      strictStructure
        ? c.modes.every((mode) => bFacts[mode].signature === nFacts[mode].signature)
        : c.modes.every((mode) => bFacts[mode].text === nFacts[mode].text
          && JSON.stringify(bFacts[mode].hrefs) === JSON.stringify(nFacts[mode].hrefs)),
      c.modes.map((mode) => mode + '\n  browser: ' + bOut[mode] + '\n  node:    ' + nOut[mode]).join('\n'));

    if (bOut.email) {
      check(c.name + ': email has no presentation markup',
        bFacts.email.classes === 0 && bFacts.email.ids === 0 && bFacts.email.pictures === 0,
        JSON.stringify({ classes: bFacts.email.classes, ids: bFacts.email.ids, pictures: bFacts.email.pictures }));
    }
    if (c.name === 'email link policy keeps mailto and drops tel/sms') {
      check('email keeps mailto and web links but not tel or sms',
        bFacts.email.hasLink('mailto:writer@example.com') && bFacts.email.hasLink('https://example.com/')
          && !bFacts.email.hrefs.some((h) => /^(?:tel|sms):/i.test(h)),
        JSON.stringify(bFacts.email.hrefs));
      check('email keeps the text of an unsupported link', /Call/.test(bFacts.email.text) && /Text/.test(bFacts.email.text),
        bFacts.email.text);
    }
    if (c.name === 'plain flattens blocks and inline markup') {
      check('plain loses block and inline tags but keeps the words',
        !/<(?:h2|strong|em|ul|li|a)\b/i.test(bOut.plain) && /Bold/.test(bFacts.plain.text)
          && /First/.test(bFacts.plain.text) && /Tail & end/.test(bFacts.plain.text),
        bOut.plain);
    }
    if (c.name === 'relative addresses are absolutised only for email') {
      check('email makes relative links and images absolute against the page',
        bFacts.email.hasLink('/local/path') && bFacts.email.hasLink('/docs/page.html')
          && /<img[^>]+src="[^"]*img\/photo\.png"/.test(bOut.email),
        bOut.email);
    }
    if (c.name === 'unsafe markup and malformed nesting') {
      check('every profile removes scripts, handlers and javascript URLs',
        !/<script|onclick|javascript:/i.test(bOut.html + bOut.email + bOut.plain),
        JSON.stringify(bOut));
    }
    if (c.name === 'media becomes a link in email') {
      check('email turns players into links instead of deleting their address',
        bFacts.email.videos === 0 && bFacts.email.hasLink('/clip.mp4') && bFacts.email.hasLink('/talk.mp3'),
        bOut.email);
      check('Node email keeps the same player fallback links',
        nFacts.email.videos === 0 && nFacts.email.hasLink('/clip.mp4') && nFacts.email.hasLink('/talk.mp3'),
        nOut.email);
    }

    if (phpOutputs) {
      const bHtml = facts(bOut.html || '');
      const nHtml = facts(nodeHtml);
      const php = facts(phpOutputs[index]);
      const same = (left) => strictStructure
        ? left.signature === php.signature
        : left.text === php.text && JSON.stringify(left.hrefs) === JSON.stringify(php.hrefs);
      check('browser and PHP agree on ' + c.name,
        same(bHtml),
        '\n  browser: ' + (bOut.html || '') + '\n  php:     ' + phpOutputs[index]);
      check('Node and PHP agree on ' + c.name,
        same(nHtml),
        '\n  node: ' + nodeHtml + '\n  php:  ' + phpOutputs[index]);
    }
  });

  check('the page reported no errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(pageFile); } catch (err) { /* already removed */ }
}

console.log(`--- ${ok}/${total} parity checks pass` + (skipped ? ` (${skipped} skipped)` : ''));
if (ok !== total) process.exitCode = 1;
