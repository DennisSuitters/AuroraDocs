// A citation can name the place inside its source ("1, p. 12", "(Lovelace 1843, p. 12)"), a
// source with three or more names reads as "Author et al.", and a BibTeX entry without `year`
// takes the year of its `date`. The locator sits in the saved markup, so it survives a rebuild
// and a save.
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

// One editor per style, on a probe page the test writes and removes again.
const probeFile = path.join(ROOT, '_citations-locators-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>citation locators</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="one"></div><div id="two"></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/plugins/citations/aurora-citations.js"></script>' +
  '<script>Promise.all([' +
  'AuroraDocs.create(document.getElementById("one"), { plugins: ["citations"] }),' +
  'AuroraDocs.create(document.getElementById("two"), { plugins: ["citations"],' +
  ' pluginOptions: { citations: { style: "author-date" } } })' +
  ']).then(function (eds) { window.one = eds[0]; window.two = eds[1]; });' +
  '</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_citations-locators-test.html', { waitUntil: 'load' });
  // The container ids are also window names until the create() calls resolve, so wait for the
  // editor's own method, not only for the global.
  await p.waitForFunction(() => window.one && window.one.getPlugin && window.two && window.two.getPlugin,
    null, { timeout: 10000 });

  // Numbered: the place follows the number, and a rebuild leaves it alone.
  const numbered = await p.evaluate(async () => {
    const ed = window.one;
    const plugin = ed.getPlugin('citations');
    ed.setHTML('<p>Alpha</p>');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.selectNodeContents(para);
    r.collapse(false);
    ed._setSelectionRange(r);
    plugin.cite('Lovelace, Ada (1843). Notes', 'p. 12');
    await new Promise((res) => setTimeout(res, 30));
    const read = () => {
      const sup = ed.editable.querySelector('sup.ad-cite');
      return {
        text: sup ? sup.textContent : '',
        span: sup ? sup.querySelector('.ad-cite-loc') && sup.querySelector('.ad-cite-loc').textContent : ''
      };
    };
    const first = read();
    plugin.rebuild();
    const after = read();
    const html = ed.getHTML();
    // The same source again, without a place: one list entry, two citations.
    plugin.cite('Lovelace, Ada (1843). Notes');
    await new Promise((res) => setTimeout(res, 30));
    return {
      first: first, after: after, html: html,
      texts: [...ed.editable.querySelectorAll('sup.ad-cite')].map((sup) => sup.textContent),
      items: ed.editable.querySelectorAll('div.ad-refs li').length
    };
  });
  check('a numbered citation names its place', numbered.first.text === '1, p. 12', JSON.stringify(numbered.first));
  check('the place sits in its own span after the link', numbered.first.span === ', p. 12', JSON.stringify(numbered.first));
  check('a rebuild keeps the place', numbered.after.text === '1, p. 12', JSON.stringify(numbered.after));
  check('the saved markup keeps the place',
    /<span class="ad-cite-loc">, p\. 12<\/span>/.test(numbered.html), numbered.html.slice(0, 400));
  check('one source cited with and without a place is one list entry',
    numbered.items === 1 && JSON.stringify(numbered.texts) === '["1, p. 12","1"]',
    numbered.items + ' ' + JSON.stringify(numbered.texts));

  // Author-date: the place sits inside the brackets.
  const dated = await p.evaluate(async () => {
    const ed = window.two;
    const plugin = ed.getPlugin('citations');
    const cite = (text, locator) => {
      const para = ed.editable.querySelector('p');
      const r = document.createRange();
      r.selectNodeContents(para);
      r.collapse(false);
      ed._setSelectionRange(r);
      plugin.cite(text, locator);
    };
    ed.setHTML('<p>Alpha</p>');
    cite('Lovelace, Ada (1843). Notes', 'p. 12');
    cite('Babbage, Charles (1864). Passages');
    await new Promise((res) => setTimeout(res, 30));
    const read = () => [...ed.editable.querySelectorAll('sup.ad-cite')].map((sup) => sup.textContent);
    const texts = read();
    plugin.rebuild();
    const after = read();
    // Three names read as "et al."; two names keep the first family name.
    ed.setHTML('<p>Beta</p>');
    cite('Lovelace, Ada and Babbage, Charles and Byron, Ada (1843). Notes', '');
    cite('Hopper, Grace and Aiken, Howard (1944). Mark');
    await new Promise((res) => setTimeout(res, 30));
    const many = read();
    // A long place is cut to 40 characters, and a leading comma is dropped.
    ed.setHTML('<p>Gamma</p>');
    cite('Lovelace, Ada (1843). Notes', ', ' + 'x'.repeat(60));
    await new Promise((res) => setTimeout(res, 30));
    return { texts: texts, after: after, many: many, long: read() };
  });
  check('an author-date citation names its place inside the brackets',
    dated.texts[0] === '(Lovelace 1843, p. 12)', JSON.stringify(dated.texts));
  check('a citation without a place keeps its own shape',
    dated.texts[1] === '(Babbage 1864)', JSON.stringify(dated.texts));
  check('a rebuild keeps the place inside the brackets',
    dated.after[0] === '(Lovelace 1843, p. 12)', JSON.stringify(dated.after));
  check('three names read as "et al."',
    dated.many[0] === '(Lovelace et al. 1843)', JSON.stringify(dated.many));
  check('two names keep the first family name',
    dated.many[1] === '(Hopper 1944)', JSON.stringify(dated.many));
  check('a long place is cut and its leading comma dropped',
    dated.long[0] === '(Lovelace 1843, ' + 'x'.repeat(40) + ')', JSON.stringify(dated.long));

  // BibTeX: a `date` gives the year when `year` is missing, and `year` wins when both are there.
  const parsed = await p.evaluate(() => {
    const parse = window.one.getPlugin('citations').parse;
    return {
      date: parse('@book{x, author = {Ada Lovelace}, date = {1843-05}, title = {Notes}}'),
      year: parse('@book{y, author = {Ada Lovelace}, year = {1850}, date = {1843}, title = {Notes}}'),
      bad: parse('@book{z, author = {Ada Lovelace}, date = {spring}, title = {Notes}}')
    };
  });
  check('a BibTeX date gives the year', parsed.date.source === 'Lovelace, Ada (1843). Notes',
    JSON.stringify(parsed.date));
  check('a BibTeX year wins over the date', parsed.year.source === 'Lovelace, Ada (1850). Notes',
    JSON.stringify(parsed.year));
  check('a date without a year is not read as one',
    parsed.bad.source === 'Lovelace, Ada. Notes', JSON.stringify(parsed.bad));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' citation locator checks pass');
process.exit(ok === total ? 0 : 1);
