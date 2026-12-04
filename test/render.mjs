// Read-only rendering: AuroraDocs.render() sanitises stored HTML, puts it in the page with the
// reading stylesheet and no editor chrome, and refuses active content exactly as the editor does.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 180) : ''));
};

const pageFile = path.join(ROOT, '_render-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>render</title>
<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>
<div id="out"></div><div id="out2"></div>
<script src="/js/auroradocs.js"></script>
<script src="/js/aurora-sanitize.js"></script>
<script>
window.run = function (html, options) {
  return AuroraDocs.render('#out', html, options);
};
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_render-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => typeof window.AuroraDocs?.render === 'function', null, { timeout: 15000 });

  const result = await p.evaluate(() => {
    const el = window.run('<h2 onclick="alert(1)">Title</h2><p>Hello <strong>world</strong></p>' +
      '<script>bad()</script><a href="javascript:alert(1)">x</a>');
    return {
      count: document.querySelectorAll('[data-aurora-render]').length,
      tag: el.tagName, cls: el.className,
      html: el.innerHTML, text: el.textContent,
      toolbar: el.querySelectorAll('.aurora-toolbar, .aurora-status').length
    };
  });
  check('render() returns the element it made', result.tag === 'DIV' && result.cls === 'aurora-render');
  check('render() appends exactly one element to the target', result.count === 1);
  check('ordinary markup is kept', /<h2>Title<\/h2>/.test(result.html) && /<strong>world<\/strong>/.test(result.html), result.html);
  check('scripts, handlers and script URLs are removed', !/script|onclick|javascript:/i.test(result.html), result.html);
  check('no editor chrome is built', result.toolbar === 0);

  const custom = await p.evaluate(() => {
    const el = AuroraDocs.render(document.getElementById('out2'), '<p class="x">Custom</p>', { className: 'prose', id: 'post' });
    return { cls: el.className, id: el.id, parent: el.parentNode.id };
  });
  check('a custom class and id are applied', custom.cls === 'aurora-render prose' && custom.id === 'post', JSON.stringify(custom));
  check('an element target works as well as a selector', custom.parent === 'out2');

  const iframe = await p.evaluate(() => {
    const html = '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"></iframe>';
    const kept = AuroraDocs.render('#out2', html).innerHTML;
    const stripped = AuroraDocs.render('#out2', html, { sanitize: { removeTags: ['iframe'] } }).innerHTML;
    return { kept, stripped };
  });
  check('a YouTube embed survives by default', /youtube-nocookie/.test(iframe.kept), iframe.kept);
  check('a sanitize override can remove embeds too', !/iframe/i.test(iframe.stripped), iframe.stripped);

  const missing = await p.evaluate(() => {
    try { AuroraDocs.render('#nope', '<p>x</p>'); return 'no error'; }
    catch (e) { return e.message; }
  });
  check('a missing target throws a clear error', /target not found/.test(missing), missing);

  const noSanitizer = await p.evaluate(() => {
    const original = AuroraDocs.sanitize;
    AuroraDocs.sanitize = undefined;
    try { AuroraDocs.render('#out2', '<p>x</p>'); return 'no error'; }
    catch (e) { return e.message; }
    finally { AuroraDocs.sanitize = original; }
  });
  check('a missing sanitiser is explained', /load js\/aurora-sanitize\.js first/.test(noSanitizer), noSanitizer);

  const empty = await p.evaluate(() => AuroraDocs.render('#out2', null).innerHTML);
  check('null content renders as nothing', empty === '', JSON.stringify(empty));

  check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
} finally {
  try { fs.unlinkSync(pageFile); } catch (e) {}
}

console.log(ok + '/' + total + ' render checks pass');
await b.close();
process.exit(ok === total ? 0 : 1);
