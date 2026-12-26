// Document index: mark every whole-word use of a term, keep headings, links and code plain, group
// entries without regard to case, build a linked index section and notice when it is stale.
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

const probeFile = path.join(ROOT, '_document-index-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>document index</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"><h2>Engine notes</h2>' +
  '<p>An engine runs. Another engine stops.</p>' +
  '<p>See <a href="#">engine</a> and <code>engine</code>.</p></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/plugins/document-index/aurora-document-index.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host"), { plugins: ["document-index"] })' +
  '.then(function (ed) { window.ed = ed; });</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_document-index-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 10000 });

  const out = await p.evaluate(() => {
    const ed = window.ed;
    const plugin = ed.getPlugin('document-index');
    const spans = () => [...ed.editable.querySelectorAll('span.ad-index-term')];
    const marked = plugin.markAll('engine');
    const first = spans();
    const second = plugin.markAll('engine');
    const entries = plugin.entries().map((item) => ({
      term: item.term, count: item.count, ids: item.ids.length
    }));
    const built = plugin.build();
    const section = ed.editable.querySelector('.ad-document-index');
    const items = section ? [...section.querySelectorAll('li')].map((li) => ({
      term: li.querySelector('strong').textContent,
      hrefs: [...li.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    })) : [];
    const staleAfterBuild = plugin.stale();
    ed.editable.querySelector('p').appendChild(document.createTextNode(' Engine again.'));
    ed.afterEdit();
    const later = plugin.markAll('engine');
    const staleAfterMark = plugin.stale();
    const rebuilt = plugin.build();
    return {
      marked, second, entries, built, items, later, rebuilt,
      count: first.length,
      ids: first.map((el) => el.id),
      titles: first.map((el) => el.getAttribute('title')),
      inHeading: ed.editable.querySelectorAll('h2 span.ad-index-term').length,
      inLink: ed.editable.querySelectorAll('a span.ad-index-term').length,
      inCode: ed.editable.querySelectorAll('code span.ad-index-term').length,
      heading: section ? section.querySelector('h2').textContent : '',
      staleAfterBuild, staleAfterMark, staleAfterRebuild: plugin.stale(),
      totalEntries: plugin.entries().map((item) => item.count)
    };
  });

  check('markAll marks whole-word plain uses and skips headings, links and code',
    out.marked === 2 && out.count === 2 && out.inHeading === 0 && out.inLink === 0 && out.inCode === 0,
    JSON.stringify(out));
  check('a second markAll pass adds nothing', out.second === 0 && out.count === 2, JSON.stringify(out));
  check('marked terms get ids and the default definition title is empty',
    out.ids.every((id) => /^ad-idx-\d+$/.test(id)) && new Set(out.ids).size === 2 && out.titles.every((t) => t === null),
    JSON.stringify(out));
  check('entries group terms without regard to case',
    out.entries.length === 1 && out.entries[0].term.toLowerCase() === 'engine' &&
    out.entries[0].count === 2 && out.entries[0].ids === 2, JSON.stringify(out.entries));
  check('build writes the index heading and one link per use',
    out.built === true && out.heading === 'Index' && out.items.length === 1 &&
    out.items[0].term.toLowerCase() === 'engine' && out.items[0].hrefs.length === 2 &&
    out.items[0].hrefs.every((href) => out.ids.includes(href.slice(1))) &&
    out.staleAfterBuild === false && out.staleAfterRebuild === false,
    JSON.stringify(out));
  check('marking a new use makes the built index stale until it is rebuilt',
    out.later === 1 && out.staleAfterMark === true && out.rebuilt === true &&
    out.totalEntries[0] === 3, JSON.stringify(out));
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' document index checks pass');
process.exit(ok === total ? 0 : 1);
