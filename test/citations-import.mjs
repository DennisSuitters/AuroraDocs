// The citation dialog takes a DOI, a URL or one BibTeX entry, and the list can be numbered
// or author-date. The citation link is stored as a title on an <a>, so the source string the
// parser builds is what the saved page keeps: it is checked through getHTML(), not only in
// the editor.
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

// A probe page with its own editor, one per style: demo pages do not expose their editor.
const probeFile = path.join(ROOT, '_citations-import-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>citations import</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="one"></div><div id="two"></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/dist/plugins/citations/aurora-citations.min.js"></script>' +
  '<script>Promise.all([' +
  'AuroraDocs.create(document.getElementById("one"), { plugins: ["citations"] }),' +
  'AuroraDocs.create(document.getElementById("two"), { plugins: ["citations"],' +
  ' pluginOptions: { citations: { style: "author-date" } } })' +
  ']).then(function (eds) { window.one = eds[0]; window.two = eds[1]; window.ed = window.one; });' +
  '</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_citations-import-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.one && window.two, null, { timeout: 10000 });

  const parsed = await p.evaluate(() => {
    const parse = window.one.getPlugin('citations').parse;
    return {
      bib: parse('@article{lovelace1843, author = {Lovelace, Ada}, year = {1843}, ' +
        'title = {Notes on the {Analytical} Engine}}'),
      two: parse('@book{x, author = {Lovelace, Ada and Babbage, Charles}, year = {1843}, title = {Notes}}'),
      doi: parse('10.1000/xyz123'),
      doiUrl: parse('https://doi.org/10.1000/xyz123'),
      url: parse('https://example.org/notes?page=2'),
      bad: parse('not a source at all')
    };
  });
  check('a BibTeX entry becomes family name, year and title',
    parsed.bib.source === 'Lovelace, Ada (1843). Notes on the Analytical Engine', JSON.stringify(parsed.bib));
  check('two BibTeX authors keep the family name first',
    parsed.two.source === 'Lovelace, Ada and Babbage, Charles (1843). Notes', JSON.stringify(parsed.two));
  check('a bare DOI becomes a DOI address',
    parsed.doi.source === 'https://doi.org/10.1000/xyz123', JSON.stringify(parsed.doi));
  check('a DOI address stays one address',
    parsed.doiUrl.source === 'https://doi.org/10.1000/xyz123', JSON.stringify(parsed.doiUrl));
  check('a web address is kept as typed',
    parsed.url.source === 'https://example.org/notes?page=2', JSON.stringify(parsed.url));
  check('other text is refused', parsed.bad.error === true && !parsed.bad.source, JSON.stringify(parsed.bad));

  // The dialog: the button beside the paste box fills the source field, and a refused paste
  // leaves the field as it was and says why.
  const pasted = await p.evaluate(async () => {
    const ed = window.one;
    const button = ed.editable.parentNode.querySelector('[data-cmd="citations"]') ||
      document.querySelector('[data-cmd="citations"]');
    if (!button) return { error: 'no citations button' };
    button.click();
    await new Promise((r) => setTimeout(r, 250));
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog opened' };
    const areas = dlg.querySelectorAll('.aurora-dialog-body textarea');
    const use = dlg.querySelector('.aurora-dialog-body .aurora-secondary');
    if (areas.length < 2 || !use) return { error: 'paste box or button missing', count: areas.length };
    areas[0].value = '10.1000/xyz123';
    use.click();
    const value = areas[1].value;
    areas[0].value = 'not a source';
    use.click();
    const note = dlg.querySelector('.aurora-dialog-body .aurora-hint');
    const after = areas[1].value;
    dlg.querySelector('.aurora-close').click();
    await new Promise((r) => setTimeout(r, 250));
    return { value: value, after: after, note: note ? note.textContent : '' };
  });
  check('the paste button fills the source field',
    pasted.value === 'https://doi.org/10.1000/xyz123', JSON.stringify(pasted));
  check('a refused paste keeps the field and says why',
    pasted.after === 'https://doi.org/10.1000/xyz123' && /not a DOI/.test(pasted.note || ''), JSON.stringify(pasted));

  // Numbered: the same source twice keeps its first number.
  const numbered = await p.evaluate(async () => {
    const ed = window.one;
    ed.setHTML('<p>Alpha</p>');
    const cite = (text) => {
      const para = ed.editable.querySelector('p');
      const r = document.createRange();
      r.selectNodeContents(para);
      r.collapse(false);
      ed._setSelectionRange(r);
      ed.getPlugin('citations').cite(text);
    };
    cite('Ada Lovelace (1843). Notes');
    cite('Charles Babbage (1864). Passages');
    cite('Ada Lovelace (1843). Notes');
    await new Promise((r) => setTimeout(r, 50));
    const links = [...ed.editable.querySelectorAll('sup.ad-cite > a')];
    const items = [...ed.editable.querySelectorAll('div.ad-refs li')];
    return {
      texts: links.map((a) => a.textContent),
      hrefs: links.map((a) => a.getAttribute('href')),
      titles: links.map((a) => a.getAttribute('title')),
      items: items.map((li) => ({ id: li.id, text: li.textContent }))
    };
  });
  check('numbered citations read 1, 2, 1', JSON.stringify(numbered.texts) === '["1","2","1"]',
    JSON.stringify(numbered.texts));
  check('numbered links point at their list items',
    JSON.stringify(numbered.hrefs) === '["#ad-ref-1","#ad-ref-2","#ad-ref-1"]', JSON.stringify(numbered.hrefs));
  check('the saved source is the citation title',
    numbered.titles[0] === 'Ada Lovelace (1843). Notes', JSON.stringify(numbered.titles));
  check('the list keeps one entry per source',
    numbered.items.length === 2 && numbered.items[0].id === 'ad-ref-1', JSON.stringify(numbered.items));

  // Author-date: the list is sorted by author, the citation reads (Author Year), and a source
  // with no year keeps its number.
  const dated = await p.evaluate(async () => {
    const ed = window.two;
    ed.setHTML('<p>Alpha</p>');
    const cite = (text) => {
      const para = ed.editable.querySelector('p');
      const r = document.createRange();
      r.selectNodeContents(para);
      r.collapse(false);
      ed._setSelectionRange(r);
      ed.getPlugin('citations').cite(text);
    };
    cite('Lovelace, Ada (1843). Notes');
    cite('Babbage, Charles (1864). Passages');
    cite('Anonymous notes');
    // A source with no name before a comma must keep its number: the words in front of the
    // year are the title, not the author.
    cite('Notes on the Engine (1843)');
    cite('Notes on the Engine, 1843');
    await new Promise((r) => setTimeout(r, 50));
    const links = [...ed.editable.querySelectorAll('sup.ad-cite > a')];
    const items = [...ed.editable.querySelectorAll('div.ad-refs li')];
    return {
      texts: links.map((a) => a.textContent),
      hrefs: links.map((a) => a.getAttribute('href')),
      items: items.map((li) => li.textContent)
    };
  });
  check('author-date citations read (Author Year)',
    dated.texts[0] === '(Lovelace 1843)' && dated.texts[1] === '(Babbage 1864)', JSON.stringify(dated.texts));
  check('the list is sorted by author',
    dated.items[0].startsWith('Babbage, Charles') && dated.items[1].startsWith('Lovelace, Ada'),
    JSON.stringify(dated.items));
  check('a citation follows its source after the sort',
    dated.hrefs[0] === '#ad-ref-2', JSON.stringify(dated.hrefs));
  check('a source with no year keeps a number',
    dated.texts[2] === '3' && dated.hrefs[2] === '#ad-ref-3', JSON.stringify(dated.texts));
  check('a title before the year is not read as an author',
    dated.texts[3] === '4' && dated.hrefs[3] === '#ad-ref-4' &&
    dated.texts[4] === '5' && dated.hrefs[4] === '#ad-ref-5', JSON.stringify(dated.texts));

  const saved = await p.evaluate(() => window.one.getHTML());
  check('the saved HTML keeps the citations and the list',
    (saved.match(/<sup class="ad-cite">/g) || []).length === 3 && /<div class="ad-refs">/.test(saved) &&
    /title="Ada Lovelace \(1843\)\. Notes"/.test(saved), saved.slice(0, 400));
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' citations import checks pass');
process.exit(ok === total ? 0 : 1);
