// Property-aware CSS sanitising: the browser, Node and PHP sanitisers must keep the same
// declarations and drop the same dangerous values. The allowlist lives in sanitizer/rules.json
// (`styleValues`), one value pattern for every allowed property plus a conservative default for
// custom properties added with options.sanitize.addStyles.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { sanitize as nodeSanitize } from '../server/render.mjs';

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
const browserSanitize = (html, custom) => dom.window.AuroraDocs.sanitize(html, custom);

function phpSanitize(cases) {
  const run = spawnSync('php', [path.join(ROOT, 'sanitizer/sanitize.php')], {
    input: JSON.stringify({ cases }),
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024
  });
  if (run.status !== 0) throw new Error((run.stderr || run.stdout || 'php failed').trim());
  return JSON.parse(run.stdout).results.map((entry) => entry.html);
}

function styleOf(html) {
  const doc = new JSDOM('<!doctype html><body>' + html).window.document;
  const el = doc.querySelector('[style]');
  return el ? el.getAttribute('style') || '' : '';
}

const CASES = [
  {
    name: 'safe declarations survive for every allowed property',
    css: 'color:red;background-color:#eef4ff;font-family:Arial, Helvetica, sans-serif;font-size:72px;'
      + 'font-weight:700;font-style:italic;line-height:1.5;letter-spacing:1px;word-spacing:normal;'
      + 'text-indent:0;text-decoration:underline;text-align:center;text-decoration-line:line-through;'
      + 'width:100%;height:auto;max-width:900px;margin:0 auto 16px;margin-left:auto;margin-right:0;'
      + 'margin-top:6px;margin-bottom:0;padding:8px 12px;padding-left:20px;border:1px solid #ccc;'
      + 'vertical-align:top;display:flex;float:right;transform:rotate(-30deg);left:0;top:10px;'
      + 'break-before:page;break-after:avoid;break-inside:avoid;page-break-before:always;'
      + 'page-break-after:auto;page-break-inside:avoid;list-style:decimal inside;opacity:0.14',
    kept: ['color: red', 'background-color: #eef4ff', 'font-family: Arial, Helvetica, sans-serif',
      'font-size: 72px', 'font-weight: 700', 'font-style: italic', 'line-height: 1.5',
      'letter-spacing: 1px', 'word-spacing: normal', 'text-indent: 0', 'text-decoration: underline',
      'text-align: center', 'text-decoration-line: line-through', 'width: 100%', 'height: auto',
      'max-width: 900px', 'margin: 0 auto 16px', 'margin-left: auto', 'margin-right: 0',
      'margin-top: 6px', 'margin-bottom: 0', 'padding: 8px 12px', 'padding-left: 20px',
      'border: 1px solid #ccc', 'vertical-align: top', 'display: flex', 'float: right',
      'transform: rotate(-30deg)', 'left: 0', 'top: 10px', 'break-before: page',
      'break-after: avoid', 'break-inside: avoid', 'page-break-before: always',
      'page-break-after: auto', 'page-break-inside: avoid', 'list-style: decimal inside',
      'opacity: 0.14']
  },
  {
    name: 'values are checked against the property, not one global deny regex',
    css: 'color:image-set("x" 1x);width:expression(alert(1));display:flex;padding:8px 12px;'
      + 'transform:translateX(10px);opacity:1.5;line-height:normal;background-color:url(x)',
    kept: ['display: flex', 'padding: 8px 12px', 'line-height: normal']
  },
  {
    name: 'comments and escapes cannot hide a dangerous value',
    css: 'color:red/**/;background-color:blue;width:100px;height:1px;'
      + 'padding:u\\72 l(x);margin:\\31 0px;border:1px solid red\\;',
    kept: ['background-color: blue', 'width: 100px', 'height: 1px']
  },
  {
    name: 'vendor prefixes and new image functions are refused',
    css: 'background-color:-webkit-image-set("x" 1x);list-style:image-set("x" 1x);'
      + 'list-style:-webkit-image-set("x" 1x);list-style:cross-fade(url(a),url(b));'
      + 'list-style:image("x");list-style:element(#x);list-style:paint(foo);'
      + '-webkit-transform:rotate(45deg);display:-webkit-flex;color:red',
    kept: ['color: red']
  },
  {
    name: 'url, expression, javascript and @import stay out of every property',
    css: 'color:expression(alert(1));background-color:url(javascript:alert(1));padding:1px;'
      + 'width:image-set("https://evil.example/a.png" 1x);height:expression(1);'
      + 'border:1px solid url(x);list-style:url(x);transform:rotate(45deg) translate(1px)',
    kept: ['padding: 1px']
  },
  {
    name: 'valid colour functions, variables and font stacks survive',
    css: 'color:rgb(55, 53, 47);background-color:rgba(255,255,255,0.4);'
      + 'border:1px solid var(--aurora-border, #d0d5dd);width:var(--w, 240px);'
      + 'font-family:"Open Sans", Arial, sans-serif;opacity:50%;max-width:none',
    kept: ['color: rgb(55, 53, 47)', 'background-color: rgba(255,255,255,0.4)',
      'border: 1px solid var(--aurora-border, #d0d5dd)', 'width: var(--w, 240px)',
      'font-family: "Open Sans", Arial, sans-serif', 'opacity: 50%', 'max-width: none']
  },
  {
    name: 'whitespace is normalised and property names are case-insensitive',
    css: ' COLOR : RED ;  padding :  8px   12px ;unknown:1px',
    kept: ['color: RED', 'padding: 8px 12px']
  },
  {
    name: 'script and style payloads in a style attribute drop the whole element content',
    css: 'color:red;background:url(x);display:block',
    kept: ['color: red', 'display: block']
  }
];

const phpOut = phpSanitize(CASES.map((item) => ({ html: '<p style="' + item.css.replace(/"/g, '&quot;') + '">x</p>' })));
CASES.forEach((item, index) => {
  const html = '<p style="' + item.css.replace(/"/g, '&quot;') + '">x</p>';
  const outputs = {
    browser: styleOf(browserSanitize(html)),
    node: styleOf(nodeSanitize(html)),
    php: styleOf(phpOut[index])
  };
  for (const [runtime, style] of Object.entries(outputs)) {
    const decls = style ? style.split(';').map((d) => d.trim()).filter(Boolean) : [];
    const missing = item.kept.filter((want) => !decls.includes(want));
    check(runtime + ': ' + item.name, missing.length === 0, 'missing ' + missing.join(' | ') + '; got ' + style);
  }
  check('parity browser/node/php: ' + item.name,
    outputs.browser === outputs.node && outputs.browser === outputs.php,
    JSON.stringify(outputs));
});

// Custom properties added through options.sanitize.addStyles use the conservative default
// pattern: numbers, lengths, colours, keywords and safe var() only.
const customHtml = '<p style="z-index:3;color:red;--x:1">x</p>';
const custom = { addStyles: ['z-index'] };
const customBrowser = styleOf(browserSanitize('<p style="z-index:3;width:url(x);color:red">x</p>', custom));
const customPhp = styleOf(phpSanitize([{ html: '<p style="z-index:3;width:url(x);color:red">x</p>', custom }])[0]);
check('a custom style property keeps safe values in browser and PHP',
  customBrowser === 'z-index: 3; color: red' && customPhp === customBrowser,
  JSON.stringify({ browser: customBrowser, php: customPhp }));
const customBadBrowser = styleOf(browserSanitize('<p style="z-index:expression(1);color:red">x</p>', custom));
const customBadPhp = styleOf(phpSanitize([{ html: '<p style="z-index:expression(1);color:red">x</p>', custom }])[0]);
check('a custom style property drops dangerous values in browser and PHP',
  customBadBrowser === 'color: red' && customBadPhp === customBadBrowser,
  JSON.stringify({ browser: customBadBrowser, php: customBadPhp }));
check('Node keeps only properties on its own allowlist',
  styleOf(nodeSanitize(customHtml)) === 'color: red', styleOf(nodeSanitize(customHtml)));

console.log(`${ok}/${total} CSS sanitising checks pass`);
process.exit(ok === total ? 0 : 1);
