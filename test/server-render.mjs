// The server-side sanitiser and renderer (server/render.mjs): no DOM, Node and Workers alike.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as server from '../server/render.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'sanitizer', 'rules.json'), 'utf8'));

/* ---------- policy parity ---------- */

const browserTags = rules.tags.slice().sort();
const serverTags = server.ALLOWED_TAGS.slice().sort();
const missingTags = browserTags.filter((t) => !serverTags.includes(t));
const extraTags = serverTags.filter((t) => !browserTags.includes(t));
check('the server tag allowlist matches sanitizer/rules.json (iframe excepted)',
  missingTags.length === 0 && extraTags.length === 0, JSON.stringify({ missingTags, extraTags }));

const attrDrift = [];
for (const tag of Object.keys(rules.attrs)) {
  const a = rules.attrs[tag].slice().sort();
  const b = (server.ALLOWED_ATTRS[tag] || []).slice().sort();
  if (JSON.stringify(a) !== JSON.stringify(b)) attrDrift.push({ tag, browser: a, server: b });
}
check('the server attribute allowlist matches the browser policy', attrDrift.length === 0, JSON.stringify(attrDrift));
check('the server style allowlist matches the browser policy',
  JSON.stringify(rules.styles.slice().sort()) === JSON.stringify(server.ALLOWED_STYLES.slice().sort()));
check('the server CSS value allowlists match sanitizer/rules.json',
  JSON.stringify(server.STYLE_VALUE_SOURCES) === JSON.stringify(rules.styleValues),
  JSON.stringify(Object.keys(server.STYLE_VALUE_SOURCES || {})));
check('the server URL policy matches the browser and PHP corpus rules',
  server.isSafeUrl('https://example.com/a') === true
    && server.isSafeUrl('javascript:alert(1)') === false
    && server.isSafeUrl('data:image/png;base64,AAAA') === false
    && server.isSafeUrl('data:image/png;base64,AAAA', { allowData: true }) === true
    && server.isSafeUrl('mailto:a@b.example', { allowContact: false }) === false);

/* ---------- hostile input ---------- */

const hostile = server.sanitize('<p onclick="alert(1)">Hi<script>alert(2)</script></p>' +
  '<style>body{background:url(javascript:alert(3))}</style>' +
  '<iframe src="https://evil.example/"></iframe>' +
  '<a href="javascript:alert(4)" target="_blank">link</a>' +
  '<img src="data:text/html,<script>alert(5)</script>" alt="x">' +
  '<form><input name="q"></form><svg><circle r="4"/></svg>');
check('scripts, style blocks and their content are removed', !/<script|<style|background:url/i.test(hostile), hostile);
check('event handlers are removed', !/onclick/i.test(hostile), hostile);
check('iframes and inline SVG are removed', !/<iframe|<svg/i.test(hostile), hostile);
check('form controls survive server rendering', /<form>/.test(hostile) && /<input name="q">/.test(hostile), hostile);
const safeForm = server.render(`<form action="/contact" method="post" target="_top"><label for="mail">Email</label><input id="mail" name="email" type="email" required></form>`, { markup: 'html' }).html;
check('a safe form keeps its action, method, target and labelled control', /<form[^>]*action="\/contact"/.test(safeForm) && /method="post"/i.test(safeForm) && /target="_top"/.test(safeForm) && /<label for="mail">Email<\/label>/.test(safeForm) && /type="email"/.test(safeForm), safeForm);
const unsafeForm = server.render(`<form action="javascript:alert(1)" method="trace"><input name="x" type="file"></form>`, { markup: 'html' }).html;
check('an unsafe form action and method are refused', !/javascript:/i.test(unsafeForm) && !/method="trace"/i.test(unsafeForm), unsafeForm);
check('javascript: URLs are removed', !/javascript:/i.test(hostile), hostile);
check('data: text/html images are removed', !/data:text\/html/i.test(hostile), hostile);
check('allowed markup is kept', /<p>Hi<\/p>/.test(hostile) && /<a [^>]*target="_blank"[^>]*>link<\/a>/.test(hostile) && /rel="noopener noreferrer"/.test(hostile), hostile);

const youtubeSource = '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" title="Video" onload="alert(1)" srcdoc="<script>x</script>">'
  + '<img src=x onerror="alert(2)"><script>alert(3)</script></iframe><p>After</p>';
const youtube = server.sanitize(youtubeSource, { allowYouTube: true });
check('allowYouTube keeps only a bare YouTube embed and drops its children',
  /<iframe src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ"/.test(youtube)
    && /title="Video"/.test(youtube) && /loading="lazy"/.test(youtube)
    && /referrerpolicy="strict-origin-when-cross-origin"/.test(youtube)
    && /allowfullscreen=""/.test(youtube) && /<p>After<\/p>/.test(youtube)
    && !/<img|<script|onload|srcdoc|onerror|alert/i.test(youtube), youtube);
check('allowYouTube refuses other hosts and malformed YouTube URLs',
  !/<iframe/i.test(server.sanitize('<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>', { allowYouTube: true }))
    && !/<iframe/i.test(server.sanitize('<iframe src="https://www.youtube-nocookie.com/embed/abc?autoplay=1"></iframe>', { allowYouTube: true })), 'unsafe embed kept');
check('default sanitize and email rendering still drop YouTube embeds',
  !/<iframe/i.test(server.sanitize(youtubeSource))
    && !/<iframe/i.test(server.render(youtubeSource, { markup: 'email', allowYouTube: true }).html)
    && !/<iframe/i.test(server.render(youtubeSource, { markup: 'plain', allowYouTube: true }).html)
    && /<iframe/i.test(server.render(youtubeSource, { markup: 'html', allowYouTube: true }).html),
  server.render(youtubeSource, { markup: 'email', allowYouTube: true }).html);

/* ---------- editor markup ---------- */

const doc = server.sanitize('<h1 class="title">Report</h1><p style="color:#b00;background:url(x)">Red</p>' +
  '<span class="math" title="\\frac{a}{b}"><span class="math-frac"><span class="math-num">a</span></span></span>' +
  '<sup class="footnote-ref"><a href="#fn-1" data-note="Note">1</a></sup>' +
  '<span class="docx-comment" title="Check">marked</span>' +
  '<table><thead><tr><th scope="col">A</th></tr></thead><tbody><tr><td colspan="2">B</td></tr></tbody></table>' +
  '<div class="docx-header"><p>Header</p></div>');
check('headings, classes and safe styles survive', /<h1 class="title">Report<\/h1>/.test(doc) && /color: #b00/.test(doc), doc);
check('CSS with url() is dropped but the other declarations stay', !/url\(/.test(doc), doc);
const styleSet = server.sanitize('<p style="color:red;list-style:image-set(\'https://evil.example/a.png\' 1x)">x</p>');
check('CSS image-set() is dropped but the other declarations stay',
  !/image-set/i.test(styleSet) && /color:\s*red/.test(styleSet), styleSet);
const styleProperty = server.sanitize('<p style="color:image-set(x 1x);width:expression(alert(1));display:flex;padding:8px 12px">x</p>');
check('CSS values are checked per property',
  !/image-set|expression/i.test(styleProperty) && /display: flex/.test(styleProperty)
    && /padding: 8px 12px/.test(styleProperty), styleProperty);
check('equations and footnotes survive', /class="math"/.test(doc) && /data-note="Note"/.test(doc), doc);
check('tables keep their structure and attributes', /<th scope="col">A<\/th>/.test(doc) && /<td colspan="2">B<\/td>/.test(doc), doc);

const watermark = server.sanitize('<div class="ad-watermark" contenteditable="false" aria-hidden="true" style="color:#111111;opacity:0.14">'
  + '<span class="ad-watermark-text" style="font-size:72px;transform:rotate(-30deg)">DRAFT</span></div>');
check('watermark attributes survive server sanitizing',
  /class="ad-watermark"/.test(watermark) && /contenteditable="false"/.test(watermark)
    && /aria-hidden="true"/.test(watermark), watermark);
const unsafeMarker = server.sanitize('<div class="ad-watermark" contenteditable="true" aria-hidden="maybe">x</div>');
check('unsafe contenteditable and aria-hidden values are removed',
  !/contenteditable/i.test(unsafeMarker) && !/aria-hidden/i.test(unsafeMarker), unsafeMarker);

// A published TODO list is stored HTML: a host that renders it on the server must keep the label,
// the box and its tick, or the page shows a plain sentence where the task list was.
const checklist = server.render('<ul class="ad-checklist"><li class="ad-checklist-item">' +
  '<label><input type="checkbox" checked> Publish the page</label></li></ul>', { markup: 'html' }).html;
check('a stored checklist keeps its label, box and tick',
  /ad-checklist/.test(checklist) && /<label>/.test(checklist)
    && /type="checkbox"/.test(checklist) && /\bchecked\b/.test(checklist), checklist);

/* ---------- structure, depth, escaping ---------- */

const balanced = server.sanitize('<p>one<div>two<ul><li>three');
const opened = (balanced.match(/<(p|div|ul|li)\b/g) || []).length;
const closed = (balanced.match(/<\/(p|div|ul|li)>/g) || []).length;
check('unclosed tags are closed in the output', opened === closed, balanced);

const deep = '<div>'.repeat(260) + 'x' + '</div>'.repeat(260);
const deepIssues = [];
const deepOut = server.sanitize(deep, { issues: deepIssues });
check('excessive nesting is refused', deepOut.length < deep.length && deepIssues.some((i) => i.level === 'error'), String(deepOut.length));

const quoteAttack = server.sanitize('<span title=\'x" onmouseover="alert(1)\'>t</span>');
// The tag has exactly one attribute: the injected text stayed inside its escaped value.
check('attribute values cannot break out of their quotes', /^<span title="[^"]*">t<\/span>$/.test(quoteAttack) && /&quot;/.test(quoteAttack), quoteAttack);

const text = server.toText('<h1>Title</h1><p>One &amp; two</p><ul><li>Item</li></ul>');
check('toText returns readable plain text', /Title\n+One & two/.test(text) && /Item/.test(text), JSON.stringify(text));

const rendered = server.render('<p>Hello</p>', { lang: 'de', dir: 'rtl', className: 'prose' });
check('render wraps the content with language and direction', /<article class="aurora-render prose" data-markup="html" lang="de" dir="rtl">/.test(rendered.html), rendered.html);
const reported = server.render('<p onclick="x">y</p>');
check('render reports what it removed', reported.issues.length > 0, JSON.stringify(reported.issues));

/* ---------- responsive images ---------- */

const responsive = server.sanitize('<picture><source srcset="/a-2x.jpg 2x" media="(min-width: 600px)">'
  + '<img src="/a.jpg" srcset="/a-1x.jpg 1x, https://cdn.example/a-2x.jpg 2x" sizes="100vw" loading="lazy" decoding="async" alt="A"></picture>');
check('responsive picture markup survives', /<picture>/.test(responsive) && /srcset=/.test(responsive)
  && /loading="lazy"/.test(responsive) && /media=/.test(responsive), responsive);

const badSets = ['javascript:alert(1) 1x', 'data:image/png;base64,AA 1x', '/ok.jpg 1x, javascript:alert(1) 2x'];
const leaked = badSets.filter((s) => /srcset=/.test(server.sanitize('<img src="/a.jpg" srcset="' + s + '">')));
check('an unsafe srcset candidate drops the attribute', leaked.length === 0, JSON.stringify(leaked));

const badDescriptors = ['/a.jpg 0w', '/a.jpg 2q', '/a.jpg 1x, /b.jpg 1x', '/a.jpg 1x 2x',
  '/a.jpg 1x, /b.jpg 2x, /c.jpg 3x, /d.jpg 4x, /e.jpg 5x, /f.jpg 6x, /g.jpg 7x, /h.jpg 8x, /i.jpg 9x, /j.jpg 10x, /k.jpg 11x, /l.jpg 12x, /m.jpg 13x'];
const keptBad = badDescriptors.filter((s) => /srcset=/.test(server.sanitize('<img src="/a.jpg" srcset="' + s + '">')));
check('a bad or duplicate srcset descriptor drops the attribute', keptBad.length === 0, JSON.stringify(keptBad));
const goodSet = server.sanitize('<img src="/a.jpg" srcset="/a-15.jpg 1.5x, https://cdn.example/a-800.jpg 800w">');
check('valid width and density descriptors survive', /srcset=/.test(goodSet), goodSet);

console.log(`${ok}/${total} server render checks pass`);
process.exit(ok === total ? 0 : 1);
