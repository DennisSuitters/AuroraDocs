// The sanitiser corpus: every payload that has ever mattered to this project, run through
// both implementations — js/aurora-sanitize.js (browser) and sanitizer/sanitize.php (server).
// A payload passes when the output has none of the "absent" patterns and all of the "present"
// ones, in both engines. The two engines must also agree on the same verdicts, so a change to
// one cannot quietly weaken it.
//
// Add a case here whenever a bypass or a regression is found.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jsdom from 'jsdom';

const { JSDOM } = jsdom;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = fs.readFileSync(path.join(ROOT, 'js/aurora-sanitize.js'), 'utf8');

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

// --- the browser sanitiser, in jsdom -------------------------------------------------------
const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
dom.window.AuroraDocs = {};
dom.window.eval(SRC);
const jsSanitize = (html, custom) => dom.window.AuroraDocs.sanitize(html, custom);

// --- the server sanitiser, through its CLI -------------------------------------------------
function phpSanitize(cases) {
  const payload = JSON.stringify({ cases });
  const out = execFileSync('php', [path.join(ROOT, 'sanitizer/sanitize.php')], {
    input: payload, maxBuffer: 16 * 1024 * 1024,
  }).toString();
  return JSON.parse(out).results.map(r => r.html);
}

const CASES = [
  // scripts and active content
  { name: 'script element is removed', html: '<p>a</p><script>alert(1)</script>', absent: [/<script/i, /alert/], present: [/^<p>a<\/p>$/] },
  { name: 'style element is removed', html: '<style>body{background:url(x)}</style><p>x</p>', absent: [/<style/i, /url\(/], present: [/<p>x<\/p>/] },
  { name: 'iframe from another host is removed', html: '<iframe src="https://evil.example/x"></iframe>', absent: [/<iframe/i] },
  { name: 'iframe srcdoc is removed', html: '<iframe srcdoc="&lt;script&gt;alert(1)&lt;/script&gt;"></iframe>', absent: [/<iframe/i, /srcdoc/i] },
  { name: 'youtube embed is kept', html: '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"></iframe>', present: [/youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/, /loading="lazy"/, /referrerpolicy/] },
  { name: 'youtube embed keeps no srcdoc', html: '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" srcdoc="<script>x</script>"></iframe>', absent: [/srcdoc/i], present: [/youtube-nocookie/] },
  { name: 'youtube embed drops fallback children', html: '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"><img src=x onerror=alert(1)><script>alert(1)</script></iframe>', absent: [/<img/i, /<script/i, /onerror/i, /alert/], present: [/youtube-nocookie/] },
  { name: 'svg element is removed with its content', html: '<svg onload="alert(1)"><circle/></svg><p>after</p>', absent: [/<svg/i, /onload/i, /<circle/i], present: [/<p>after<\/p>/] },
  { name: 'template content is removed', html: '<template><script>alert(1)</script></template><p>x</p>', absent: [/<template/i, /<script/i] },
  { name: 'form controls stay while handlers go', html: '<form action="/x"><input value="1" onfocus="alert(1)"><button>b</button></form>', absent: [/onfocus/i], present: [/<form/, /<input/, /<button/] },
  { name: 'html comments are removed', html: '<!--<script>alert(1)</script>--><p>x</p>', absent: [/<!--/, /<script/i] },

  // event handlers, in every spelling the audit found
  { name: 'onerror is removed', html: '<img src="x" onerror="alert(1)">', absent: [/onerror/i] },
  // Browsers read this as src="x/onerror=alert(1)" (a relative URL, no handler); libxml drops the
  // attribute. Either way it must keep an <img> and never a handler, so the structural check
  // below (no on* attribute anywhere, no script URL) is what proves this case is harmless.
  { name: 'slash-separated onerror is not a handler', html: '<img/src=x/onerror=alert(1)>', present: [/<img/] },
  { name: 'onclick is removed', html: '<p onclick="alert(1)">x</p>', absent: [/onclick/i] },
  { name: 'onmouseover on a link is removed', html: '<a href="https://example.com" onmouseover="alert(1)">x</a>', absent: [/onmouseover/i] },

  // javascript: URLs, in every spelling the audit found
  { name: 'quoted javascript URL is removed', html: '<a href="javascript:alert(1)">x</a>', absent: [/javascript:/i] },
  { name: 'unquoted javascript URL is removed', html: '<a href=javascript:alert(1)>x</a>', absent: [/javascript:/i] },
  { name: 'leading space javascript URL is removed', html: '<a href=" javascript:alert(1)">x</a>', absent: [/javascript:/i] },
  { name: 'tab entity javascript URL is removed', html: '<a href="jav&#x09;ascript:alert(1)">x</a>', absent: [/javascript:/i] },
  { name: 'vbscript URL is removed', html: '<a href="vbscript:msgbox(1)">x</a>', absent: [/vbscript:/i] },

  // data: URLs
  { name: 'data:text/html on a link is removed', html: '<a href="data:text/html,<script>alert(1)</script>">x</a>', absent: [/data:text\/html/i] },
  { name: 'svg data URL on a link is removed', html: '<a href="data:image/svg+xml,<svg/>">x</a>', absent: [/data:image\/svg/i] },
  { name: 'svg data URL on an img is kept', html: '<img src="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27/%3E" alt="logo">', present: [/data:image\/svg\+xml/, /alt="logo"/] },
  { name: 'png data URL on an img is kept', html: '<img src="data:image/png;base64,AAAA">', present: [/data:image\/png/] },
  { name: 'data URL on a video poster is removed', html: '<video src="https://x.example/a.mp4" poster="data:text/html,<script>"></video>', absent: [/data:text\/html/i], present: [/<video/] },

  // CSS
  { name: 'url() in a style is dropped', html: '<p style="color:red;background:url(javascript:alert(1))">x</p>', absent: [/url\(/i], present: [/color:\s*red/] },
  { name: 'image-set() in a style is dropped', html: '<p style="color:red;list-style:image-set(\'https://evil.example/a.png\' 1x)">x</p>', absent: [/image-set/i], present: [/color:\s*red/] },
  { name: 'expression() in a style is dropped', html: '<p style="color:red;width:expression(alert(1))">x</p>', absent: [/expression/i], present: [/color:\s*red/] },
  { name: 'rotation is kept, other transforms are dropped', html: '<p style="transform: rotate(45deg)">x</p><p style="transform: translateX(10px)">y</p>', present: [/rotate\(45deg\)/], absent: [/translateX/i] },

  // attributes and links
  { name: 'class names with the aurora- prefix are dropped', html: '<div class="ok aurora-secret">x</div>', present: [/class="ok"/], absent: [/aurora-secret/] },
  { name: 'target=_blank gains rel', html: '<a href="https://example.com" target="_blank">x</a>', present: [/rel="noopener noreferrer"/] },
  { name: 'mailto, tel and SMS URLs are kept', html: '<a href="mailto:a@b.example">m</a><a href="tel:+123">t</a><a href="sms:+123?body=Hi">s</a>', present: [/mailto:/, /tel:/, /sms:/] },
  { name: 'https image and alt are kept', html: '<img src="https://example.com/a.png" alt="a">', present: [/src="https:\/\/example.com\/a.png"/, /alt="a"/] },
  { name: 'unknown wrappers keep their text', html: '<blink>kept text</blink>', absent: [/<blink/i], present: [/kept text/] },
  { name: 'allowed structure survives', html: '<h1>T</h1><ul><li>a</li></ul><table><tr><td>c</td></tr></table>', present: [/<h1>T<\/h1>/, /<ul>/, /<td>c<\/td>/] },
  { name: 'dir and lang attributes survive', html: '<p dir="rtl" lang="ar">x</p>', present: [/dir="rtl"/, /lang="ar"/] },

  // authoring plugin markup: save and render keep the blocks the plugins write
  { name: 'authoring plugin markup survives',
    html: '<div class="ad-tabs"><div class="ad-tab"><input type="radio" name="ad-tabs-1" id="ad-tabs-1-1" checked><label for="ad-tabs-1-1">One</label><div class="ad-tab-panel"><p>Alpha</p></div></div></div>'
      + '<figure class="ad-gallery"><div class="ad-gallery-grid"><figure class="ad-gallery-item"><a href="/x.svg" target="_blank" rel="noopener noreferrer"><img src="/x.svg" alt="Alt" loading="lazy" width="320" height="200"></a><figcaption>Cap</figcaption></figure></div><figcaption class="ad-gallery-caption">Overall</figcaption></figure>'
      + '<h2 id="intro">Intro</h2><span id="new-section" class="ad-anchor" title="Anchor: new-section"></span><p><a href="#intro">Jump</a></p>'
      + '<p>A <span class="ad-index-term" id="ad-idx-1">Aurora</span>.</p><div class="ad-document-index"><h2>Index</h2><ul><li><strong>Aurora</strong> <a href="#ad-idx-1">1</a></li></ul></div>'
      + '<div class="ad-figures-list"><div class="ad-figures"><h2>Figures</h2><ul><li><a href="#ad-fig-1">Figure 1 — Logo</a></li></ul></div></div>',
    present: [/class="ad-tabs"/, /type="radio"/, /name="ad-tabs-1"/, /id="ad-tabs-1-1"/, /<label for="ad-tabs-1-1">One<\/label>/, /Alpha/,
      /class="ad-gallery"/, /class="ad-gallery-item"/, /alt="Alt"/, /target="_blank"/, /rel="noopener noreferrer"/, /Overall/,
      /id="intro"/, /class="ad-anchor"/, /id="new-section"/, /href="#intro"/, /Jump/,
      /class="ad-index-term"/, /id="ad-idx-1"/, /class="ad-document-index"/, /href="#ad-idx-1"/,
      /class="ad-figures-list"/, /href="#ad-fig-1"/, /Figure 1 — Logo/] },

  // options.sanitize overrides
  { name: 'addTags extends the allowlist for one call', html: '<mark>hi</mark>', custom: { addTags: ['mark'] }, present: [/<mark>hi<\/mark>/] },
  { name: 'removeTags narrows the allowlist for one call', html: '<h1>T</h1>', custom: { removeTags: ['h1'] }, absent: [/<h1/i], present: [/T/] },
];

const phpResults = phpSanitize(CASES.map(c => ({ html: c.html, custom: c.custom || null })));

// The property that matters, independent of spelling: no handler attribute, no element that must
// never survive, and no script URL on anything navigable. Run over every case's output.
function structural(html) {
  const body = new JSDOM('<!doctype html><body>' + html).window.document.body;
  const bad = [];
  for (const el of body.querySelectorAll('*')) {
    for (const a of el.attributes) if (/^on/i.test(a.name)) bad.push(el.nodeName + '@' + a.name);
  }
  if (body.querySelector('script,style,object,embed,noscript,svg,math,link,meta,base')) bad.push('forbidden element');
  for (const el of body.querySelectorAll('[href],[src],[poster]')) {
    const v = (el.getAttribute('href') || el.getAttribute('src') || el.getAttribute('poster') || '')
      .replace(/[\s\u0000-\u001F]/g, '').toLowerCase();
    if (/^(javascript|vbscript|livescript):/.test(v) || /^data:text\/html/.test(v)) bad.push('bad url ' + v.slice(0, 24));
  }
  return bad;
}

const verdicts = s => ({
  script: /<script/i.test(s), iframe: /<iframe/i.test(s), handler: /\son[a-z]+\s*=/i.test(s),
  jsUrl: /javascript:/i.test(s), svg: /<svg/i.test(s), style: /style="/i.test(s),
});
let parity = true;

CASES.forEach((c, i) => {
  const js = jsSanitize(c.html, c.custom);
  const php = phpResults[i];
  const missing = (c.present || []).filter(re => !re.test(js));
  const leaking = (c.absent || []).filter(re => re.test(js));
  check('[js] ' + c.name, !missing.length && !leaking.length,
    [!missing.length ? '' : 'missing ' + missing.join(','), !leaking.length ? '' : 'leaked ' + leaking.join(',')].filter(Boolean).join(' '));

  const phpMissing = (c.present || []).filter(re => !re.test(php));
  const phpLeaking = (c.absent || []).filter(re => re.test(php));
  check('[php] ' + c.name, !phpMissing.length && !phpLeaking.length,
    [!phpMissing.length ? '' : 'missing ' + phpMissing.join(','), !phpLeaking.length ? '' : 'leaked ' + phpLeaking.join(',')].filter(Boolean).join(' '));

  const a = verdicts(js), b = verdicts(php);
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    parity = false;
    console.log('FAIL  engines disagree on "' + c.name + '"\n      js  ' + JSON.stringify(a) + '\n      php ' + JSON.stringify(b));
  }
});

// Whole-corpus structural check: one line per engine, listing every offending case.
for (const [label, results] of [['js', CASES.map((c) => jsSanitize(c.html, c.custom))], ['php', phpResults]]) {
  const bad = [];
  results.forEach((out, i) => {
    const problems = structural(out);
    if (problems.length) bad.push(CASES[i].name + ' (' + problems.join(', ') + ')');
  });
  check('[' + label + '] no output contains a handler, forbidden element or script URL', bad.length === 0, bad.slice(0, 4).join(' | '));
}

check('the two engines agree on every case', parity);
console.log(ok + '/' + total + ' sanitiser corpus checks pass');
process.exit(ok === total ? 0 : 1);
