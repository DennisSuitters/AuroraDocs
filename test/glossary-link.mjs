// The glossary can link the first plain-text use of every known term. That is a content change
// made by a plugin, so the first use must be the one marked, a second pass must change nothing,
// and a term inside a link, a heading or the glossary itself must be left alone.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const probeFile = path.join(ROOT, '_glossary-auto-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>glossary link</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/dist/plugins/glossary/aurora-glossary.min.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host"), { plugins: ["glossary"] })' +
  '.then(function (ed) { window.ed = ed; });</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_glossary-auto-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 10000 });

  await p.evaluate(async () => {
    const ed = window.ed;
    // The marked term sits at the end: the first plain use comes before it, and the link and
    // the heading hold earlier occurrences that must not be marked.
    ed.setHTML(
      '<p id="linked"><a href="#x">AuroraDocs</a> inside a link.</p>' +
      '<h2 id="head">AuroraDocs</h2>' +
      '<p id="plain">The AuroraDocs editor is small. Use AuroraDocs twice.</p>' +
      '<p id="lower">auroradocs in lower case.</p>' +
      '<p id="first"><span class="ad-term" title="A plain JavaScript editor.">AuroraDocs</span> is an editor.</p>');
    await new Promise((r) => setTimeout(r, 150));
  });

  const first = await p.evaluate(() => {
    const ed = window.ed;
    const count = ed.getPlugin('glossary').linkAll();
    const spans = [...ed.editable.querySelectorAll('span.ad-term')];
    const plain = document.querySelector('#plain');
    const linked = [...plain.querySelectorAll('span.ad-term')];
    return {
      count: count,
      spans: spans.map((s) => ({ text: s.textContent, title: s.getAttribute('title'),
        parent: s.parentNode && s.parentNode.id })),
      plainCount: linked.length,
      lower: document.querySelector('#lower').textContent,
      heading: document.querySelector('#head').querySelectorAll('.ad-term').length,
      link: document.querySelector('#linked').querySelectorAll('.ad-term').length,
      html: ed.getHTML()
    };
  });

  check('the first pass links one term', first.count === 1, JSON.stringify(first.count));
  check('the document holds the original mark and one new one', first.spans.length === 2,
    JSON.stringify(first.spans));
  const added = (first.spans || []).filter((s) => s.parent === 'plain');
  check('the new term is the first plain use of the term', added.length === 1 &&
    added[0].text === 'AuroraDocs', JSON.stringify(first.spans));
  check('only one use in a paragraph is linked', first.plainCount === 1, String(first.plainCount));
  check('the new term carries the definition of the marked one',
    added.length === 1 && added[0].title === 'A plain JavaScript editor.', JSON.stringify(added));
  check('a term in a link is not linked', first.link === 0, String(first.link));
  check('a term in a heading is not linked', first.heading === 0, String(first.heading));
  check('the lower-case use after the first one is left alone', first.lower === 'auroradocs in lower case.',
    first.lower);

  const second = await p.evaluate(() => {
    const ed = window.ed;
    const before = ed.getHTML();
    const count = ed.getPlugin('glossary').linkAll();
    return { count: count, same: before === ed.getHTML() };
  });
  check('a second pass finds nothing new', second.count === 0, JSON.stringify(second));
  check('a second pass changes no saved markup', second.same === true, JSON.stringify(second));

  const saved = await p.evaluate(() => window.ed.getHTML());
  check('the new term survives getHTML() with its class and title',
    /<span class="ad-term" title="A plain JavaScript editor\.">AuroraDocs<\/span>/.test(saved),
    saved.slice(0, 400));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' glossary link checks pass');
process.exit(ok === total ? 0 : 1);
