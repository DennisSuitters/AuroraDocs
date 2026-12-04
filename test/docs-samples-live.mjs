// Documentation samples, executed.
//
// `test/docs-samples.mjs` parses every JavaScript block: it proves a sample is valid source, not
// that it works. A sample that pairs a complete page with the call that mounts it can be run, and
// this check runs those: the HTML block becomes the page body, the JavaScript block is evaluated as
// written, and the check is that it mounts an editor without an exception or a page error.
//
// A section qualifies when it has an HTML block and a JavaScript block that calls
// `AuroraDocs.create(`, and every `#id` the JavaScript selects exists in the HTML block. That
// condition is what makes the pair a page rather than two fragments: a snippet that assumes an
// editor the page never shows is documentation of an API, not a runnable example.
//
//   node test/docs-samples-live.mjs        (with AD_BASE from test/run-all.sh)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

/* ---------- find the runnable pairs ---------- */

const files = ['README.md', ...fs.readdirSync(path.join(ROOT, 'docs'))
  .filter((name) => name.endsWith('.md')).sort().map((name) => 'docs/' + name)];

/** `{ heading, level, blocks: [{ lang, code }] }` for every section that has a heading. */
function sections(file) {
  const lines = fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n');
  const out = [];
  let current = { heading: '', level: 0, blocks: [] };
  for (let i = 0; i < lines.length; i++) {
    const heading = /^(#{1,4}) (.+)$/.exec(lines[i]);
    if (heading) {
      if (current.blocks.length) out.push(current);
      current = { heading: heading[2], level: heading[1].length, blocks: [] };
      continue;
    }
    const fence = /^```(\w*)\s*$/.exec(lines[i]);
    if (!fence) continue;
    const body = [];
    i++;
    while (i < lines.length && !/^```\s*$/.test(lines[i])) body.push(lines[i++]);
    current.blocks.push({ lang: fence[1], code: body.join('\n') });
  }
  if (current.blocks.length) out.push(current);
  return out;
}

const samples = [];
for (const file of files) {
  for (const section of sections(file)) {
    const js = section.blocks.find((block) => block.lang === 'js'
      && /AuroraDocs\.(?:create|createAll)\s*\(|new AuroraDocs\s*\(/.test(block.code));
    if (!js) continue;
    const ids = [...js.code.matchAll(/['"]#([\w-]+)['"]/g)].map((m) => m[1]);
    // The page is the HTML block that supplies every element the call mounts; a section may show a
    // picture fragment first and its container later.
    const html = section.blocks.find((block) => block.lang === 'html'
      && ids.every((id) => new RegExp('id=["\']' + id + '["\']').test(block.code)));
    if (!html) continue;
    samples.push({ file, heading: section.heading, html: html.code, js: js.code });
  }
}

check('the documentation has runnable page samples', samples.length >= 2,
  samples.map((s) => s.file + ' - ' + s.heading).join(', ') || 'none found');

/* ---------- run them ---------- */

const pageFile = path.join(ROOT, '_docs-live.html');
fs.writeFileSync(pageFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">'
  + '<title>docs samples</title><link rel="stylesheet" href="/dist/auroradocs.min.css"></head>'
  + '<body><script src="/dist/auroradocs.js"></script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1100, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  for (const sample of samples) {
    errs.length = 0;
    await p.goto(BASE + '/_docs-live.html', { waitUntil: 'load' });
    await p.waitForFunction(() => typeof window.AuroraDocs === 'function', null, { timeout: 15000 });
    let error = '';
    try {
      await p.evaluate(({ body, code }) => {
        document.body.innerHTML = body;
        // The sample runs as it is written: top-level await needs the async wrapper a module gives.
        return (0, eval)('(async () => {\n' + code + '\n})()');
      }, { body: sample.html, code: sample.js });
    } catch (e) {
      error = e.message;
    }
    const mounted = await p.evaluate(() => window.AuroraDocs.instances().length);
    check(sample.file + ': "' + sample.heading + '" runs and mounts its editor',
      !error && errs.length === 0 && mounted >= 1,
      [error, ...errs].filter(Boolean).join(' | ') || (mounted + ' editor(s)'));
    await p.evaluate(() => window.AuroraDocs.destroyAll());
  }
} finally {
  try { fs.unlinkSync(pageFile); } catch (e) {}
}

await b.close();
console.log(ok + '/' + total + ' live documentation samples pass');
process.exit(ok === total ? 0 : 1);
