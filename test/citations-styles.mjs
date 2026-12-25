// Named citation styles: apa, mla, chicago and vancouver format the in-text citation and the
// reference list from imported metadata (or from the source text when no metadata exists), while
// numbered and author-date keep their original output. A source without an author falls back to
// its number, so it still links to its list entry.
import fs from 'node:fs';
import path from 'node:path';
import { startServer, launchBrowser, ROOT } from './lib/browser.mjs';

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 800) : ''));
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const STYLES = ['numbered', 'author-date', 'apa', 'mla', 'chicago', 'vancouver'];
const BIB = [
  '@article{lovelace1843, author = {Lovelace, Ada}, year = {1843}, ' +
    'title = {Notes on the Analytical Engine}, journal = {Scientific Memoirs}, ' +
    'volume = {12}, number = {3}, pages = {45-67}, doi = {10.1000/xyz}}',
  '@book{babbage1864, author = {Babbage, Charles}, year = {1864}, ' +
    'title = {Passages from the Life of a Philosopher}, publisher = {Longman}}',
  '@article{byron1843, author = {Lovelace, Ada and Babbage, Charles and Byron, Ada}, year = {1843}, ' +
    'title = {Three Names}, journal = {Journal}}'
].join('\n');

const EDGE_BIB = [
  '@book{zulu, author = {Lovelace, Ada}, year = {1843}, title = {Zulu Notes}, publisher = {Press}}',
  '@article{alpha, author = {Lovelace, Ada}, year = {1843}, title = {Alpha Notes}, journal = {Journal}}',
  '@book{both, author = {Lovelace, Ada and Babbage, Charles}, year = {1843}, ' +
    'title = {Notes Together}, publisher = {Press}}',
  '@book{undated, author = {Lovelace, Ada}, title = {Undated Notes}}'
].join('\n');

const probeFile = path.join(ROOT, '_citations-styles-test.html');
const ids = STYLES.concat(['unknown']);
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>citation styles</title><link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>' +
  ids.map((s) => '<div id="ed-' + s + '"></div>').join('') +
  '<script src="/vendor/aurorabox.min.js"></script>' +
  '<script src="/dist/auroradocs.js"></script>' +
  '<script src="/plugins/citations/aurora-citations.js"></script>' +
  '<script>window.styles = ' + JSON.stringify(STYLES) + '; window.eds = {};' +
  'window.ready = Promise.all(window.styles.concat(["unknown"]).map(function (style) {' +
  ' var cfg = { id: "cite-style-" + style, plugins: ["citations"], iconPath: "/icons/", langPath: "/lang/",' +
  '   pluginOptions: { citations: { style: style } } };' +
  ' return AuroraDocs.create(document.getElementById("ed-" + style), cfg).then(function (ed) {' +
  '   window.eds[style] = ed; });' +
  '}));</script></body></html>');

const server = await startServer();
const b = await launchBrowser();
let failed = false;
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(server.base + '/_citations-styles-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const data = await p.evaluate(async (bib) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const out = {};
    for (const style of window.styles) {
      const ed = window.eds[style];
      const plugin = ed.getPlugin('citations');
      plugin.clearSavedMetadata();
      ed.setHTML('<p>Alpha</p>');
      const place = () => {
        const para = ed.editable.querySelector('p');
        const r = document.createRange();
        r.selectNodeContents(para);
        r.collapse(false);
        ed._setSelectionRange(r);
      };
      const cite = (text, locator) => { place(); plugin.cite(text, locator); };
      place();
      plugin.importMany(bib);
      cite('Hopper, Grace (1944). Mark I Manual', 'p. 12');
      cite('Lovelace, Ada (1843). Notes on the Analytical Engine', 'p. 12');
      await sleep(40);
      const snap = () => ({
        texts: [...ed.editable.querySelectorAll('sup.ad-cite')].map((sup) => sup.textContent),
        hrefs: [...ed.editable.querySelectorAll('sup.ad-cite > a')].map((a) => a.getAttribute('href')),
        spans: [...ed.editable.querySelectorAll('sup.ad-cite')].map((sup) => {
          const span = sup.querySelector('.ad-cite-loc');
          return span ? span.textContent : '';
        }),
        labels: [...ed.editable.querySelectorAll('sup.ad-cite > a')].map((a) => a.getAttribute('aria-label')),
        items: [...ed.editable.querySelectorAll('div.ad-refs li')].map((li) => ({ id: li.id, text: li.textContent }))
      });
      const first = snap();
      plugin.rebuild();
      await sleep(10);
      const again = snap();
      const html = ed.getHTML();
      ed.setHTML(html);
      await sleep(30);
      plugin.rebuild();
      const round = snap();
      out[style] = { first, again, round, html };
    }

    // A source with no author falls back to its number in the named styles.
    const apaEd = window.eds.apa;
    const apa = apaEd.getPlugin('citations');
    apa.clearSavedMetadata();
    apaEd.setHTML('<p>Beta</p>');
    const r = document.createRange();
    r.selectNodeContents(apaEd.editable.querySelector('p'));
    r.collapse(false);
    apaEd._setSelectionRange(r);
    apa.cite('Anonymous notes');
    await sleep(30);
    out.fallback = {
      texts: [...apaEd.editable.querySelectorAll('sup.ad-cite > a')].map((a) => a.textContent),
      hrefs: [...apaEd.editable.querySelectorAll('sup.ad-cite > a')].map((a) => a.getAttribute('href')),
      labels: [...apaEd.editable.querySelectorAll('sup.ad-cite > a')].map((a) => a.getAttribute('aria-label')),
      items: [...apaEd.editable.querySelectorAll('div.ad-refs li')].map((li) => li.textContent)
    };

    // An unknown style behaves like numbered.
    const unknown = window.eds.unknown;
    const un = unknown.getPlugin('citations');
    unknown.setHTML('<p>Gamma</p>');
    const ur = document.createRange();
    ur.selectNodeContents(unknown.editable.querySelector('p'));
    ur.collapse(false);
    unknown._setSelectionRange(ur);
    un.cite('Ada Lovelace (1843). Notes');
    await sleep(30);
    out.unknown = {
      texts: [...unknown.editable.querySelectorAll('sup.ad-cite > a')].map((a) => a.textContent),
      items: [...unknown.editable.querySelectorAll('div.ad-refs li')].map((li) => li.textContent)
    };
    // Reopening bracketed styles under numbered drops the closing bracket from locators.
    const numberedEd = window.eds.numbered;
    const numbered = numberedEd.getPlugin('citations');
    out.reopen = {};
    for (const style of ['author-date', 'apa', 'mla', 'chicago']) {
      numberedEd.setHTML(out[style].html);
      await sleep(30);
      numbered.rebuild();
      out.reopen[style] = {
        texts: [...numberedEd.editable.querySelectorAll('sup.ad-cite')].map((sup) => sup.textContent),
        spans: [...numberedEd.editable.querySelectorAll('sup.ad-cite')].map((sup) => {
          const span = sup.querySelector('.ad-cite-loc');
          return span ? span.textContent : '';
        })
      };
    }
    out.api = {
      styles: apa.styles(),
      numbered: window.eds.numbered.getPlugin('citations').styles()
    };
    return out;
  }, BIB);

  // Every style: render, rebuild, and a sanitizer round trip give the same result.
  for (const style of STYLES) {
    const s = data[style];
    check(style + ': rebuild is idempotent', same(s.first, s.again), JSON.stringify(s.first));
    check(style + ': sanitizer round trip keeps every citation and list entry',
      same(s.first, s.round) && /<sup class="ad-cite">/.test(s.html) && /<div class="ad-refs">/.test(s.html),
      JSON.stringify({ first: s.first, round: s.round }));
    check(style + ': every citation points at its list item', s.first.hrefs.every((href) => {
      const n = href.replace('#ad-ref-', '');
      return s.first.items.some((li) => li.id === 'ad-ref-' + n);
    }), JSON.stringify(s.first.hrefs));
  }

  // Edge rules: two-author connectors, suffix years in title order, Chicago n.d., URL years.
  const edge = await p.evaluate(async (bib) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const out = {};
    for (const style of ['apa', 'mla', 'chicago']) {
      const ed = window.eds[style];
      const plugin = ed.getPlugin('citations');
      plugin.clearSavedMetadata();
      ed.setHTML('<p>Seed</p>');
      const place = () => {
        const para = ed.editable.querySelector('p');
        const r = document.createRange();
        r.selectNodeContents(para);
        r.collapse(false);
        ed._setSelectionRange(r);
      };
      place();
      plugin.importMany(bib);
      ed.setHTML('<p>Alpha</p>');
      const cite = (text) => { place(); plugin.cite(text); };
      cite('Lovelace, Ada (1843). Zulu Notes');
      cite('Lovelace, Ada (1843). Alpha Notes');
      cite('Lovelace, Ada and Babbage, Charles (1843). Notes Together');
      if (style !== 'apa') cite('Lovelace, Ada. Undated Notes');
      await sleep(50);
      out[style] = {
        texts: [...ed.editable.querySelectorAll('sup.ad-cite')].map((sup) => sup.textContent),
        spans: [...ed.editable.querySelectorAll('sup.ad-cite')].map((sup) => {
          const span = sup.querySelector('.ad-cite-loc');
          return span ? span.textContent : '';
        }),
        labels: [...ed.editable.querySelectorAll('sup.ad-cite > a')].map((a) => a.getAttribute('aria-label')),
        items: [...ed.editable.querySelectorAll('div.ad-refs li')].map((li) => li.textContent),
        hrefs: [...ed.editable.querySelectorAll('sup.ad-cite > a')].map((a) => a.getAttribute('href'))
      };
    }
    // A year inside a URL is not the source year; an author-date source keeps its bracketed year.
    const apaEd = window.eds.apa;
    const apa = apaEd.getPlugin('citations');
    const cite = (text) => {
      const para = apaEd.editable.querySelector('p');
      const r = document.createRange();
      r.selectNodeContents(para);
      r.collapse(false);
      apaEd._setSelectionRange(r);
      apa.cite(text);
    };
    apa.clearSavedMetadata();
    apaEd.setHTML('<p>Url</p>');
    cite('Anonymous notes (see https://example.com/1999/page)');
    await sleep(40);
    out.urlOnly = [...apaEd.editable.querySelectorAll('div.ad-refs li')].map((li) => li.textContent);
    apa.clearSavedMetadata();
    apaEd.setHTML('<p>Dated</p>');
    cite('Lovelace, Ada (1843). Notes https://example.com/2020/page');
    await sleep(40);
    out.datedWithUrl = [...apaEd.editable.querySelectorAll('div.ad-refs li')].map((li) => li.textContent);
    // A year in parentheses inside the title is part of the title, not the source year.
    out.titleYear = {};
    for (const style of ['apa', 'mla', 'chicago']) {
      const ed = window.eds[style];
      const plugin = ed.getPlugin('citations');
      plugin.clearSavedMetadata();
      ed.setHTML('<p>Title</p>');
      const para = ed.editable.querySelector('p');
      const range = document.createRange();
      range.selectNodeContents(para);
      range.collapse(false);
      ed._setSelectionRange(range);
      plugin.cite('Notes on the Engine (1843)');
      await sleep(40);
      const links = [...ed.editable.querySelectorAll('sup.ad-cite > a')];
      out.titleYear[style] = {
        texts: links.map((a) => a.textContent),
        labels: links.map((a) => a.getAttribute('aria-label')),
        titles: links.map((a) => a.getAttribute('title')),
        items: [...ed.editable.querySelectorAll('div.ad-refs li')].map((li) => li.textContent)
      };
    }
    return out;
  }, EDGE_BIB);

  check('apa: two authors read "A & B" and same-author same-year works carry a/b suffixes',
    same(edge.apa.texts, ['(Lovelace, 1843b)', '(Lovelace, 1843a)',
      '(Lovelace & Babbage, 1843)']) &&
    edge.apa.items[0] === 'Lovelace, A. (1843a). Alpha Notes. Journal.' &&
    edge.apa.items[1] === 'Lovelace, A. (1843b). Zulu Notes. Press.' &&
    edge.apa.items[2] === 'Lovelace, A., & Babbage, C. (1843). Notes Together. Press.' &&
    same(edge.apa.labels, ['Lovelace 1843b', 'Lovelace 1843a', 'Lovelace & Babbage 1843']),
    JSON.stringify(edge.apa));
  check('mla: two authors read "A and B" and undated sources print no n.d.',
    same(edge.mla.texts, ['(Lovelace)', '(Lovelace)', '(Lovelace and Babbage)', '(Lovelace)']) &&
    edge.mla.items.some((t) => t === 'Lovelace, Ada, and Charles Babbage. “Notes Together.” 1843.') &&
    edge.mla.items.some((t) => t === 'Lovelace, Ada. “Undated Notes.”'),
    JSON.stringify(edge.mla));
  check('chicago: two authors read "A and B", suffixes apply, and no year prints n.d.',
    same(edge.chicago.texts, ['(Lovelace 1843b)', '(Lovelace 1843a)',
      '(Lovelace and Babbage 1843)', '(Lovelace n.d.)']) &&
    edge.chicago.items.includes('Lovelace, Ada. 1843a. “Alpha Notes.” Journal.') &&
    edge.chicago.items.includes('Lovelace, Ada. 1843b. “Zulu Notes.”') &&
    edge.chicago.items.includes('Lovelace, Ada. n.d. “Undated Notes.”') &&
    edge.chicago.items.includes('Lovelace, Ada, and Charles Babbage. 1843. “Notes Together.”'),
    JSON.stringify(edge.chicago));
  check('a year inside a URL is not read as the source year',
    same(edge.urlOnly, ['(n.d.). Anonymous notes (see https://example.com/1999/page).']),
    JSON.stringify(edge.urlOnly));
  check('an author-date source keeps its year when its title carries a URL year',
    same(edge.datedWithUrl, ['Lovelace, A. (1843). Notes https://example.com/2020/page.']),
    JSON.stringify(edge.datedWithUrl));
  for (const style of ['apa', 'mla', 'chicago']) {
    const t = edge.titleYear[style];
    const item = style === 'apa' ? '(n.d.). Notes on the Engine (1843).'
      : style === 'mla' ? '“Notes on the Engine (1843).”'
      : 'n.d. “Notes on the Engine (1843).”';
    check(style + ': a title year in parentheses is not read as the source year',
      same(t.texts, ['1']) && t.labels[0] === 'Citation 1' &&
      same(t.titles, ['Notes on the Engine (1843)']) && same(t.items, [item]),
      JSON.stringify(t));
  }

  // Numbered and Vancouver: numbers follow citation order.
  for (const style of ['numbered', 'vancouver']) {
    const s = data[style].first;
    check(style + ': in-text citations are numbered in citation order',
      same(s.texts, ['1', '2', '3', '4, p. 12', '1, p. 12']), JSON.stringify(s.texts));
    check(style + ': list items are numbered in citation order',
      same(s.hrefs, ['#ad-ref-1', '#ad-ref-2', '#ad-ref-3', '#ad-ref-4', '#ad-ref-1']), JSON.stringify(s.hrefs));
    check(style + ': numeric citations carry the citation label',
      s.labels[0] === 'Citation 1' && s.labels[3] === 'Citation 4', JSON.stringify(s.labels));
  }
  check('numbered: list keeps the source text',
    same(data.numbered.first.items.map((i) => i.text), [
      'Lovelace, Ada (1843). Notes on the Analytical Engine',
      'Babbage, Charles (1864). Passages from the Life of a Philosopher',
      'Lovelace, Ada and Babbage, Charles and Byron, Ada (1843). Three Names',
      'Hopper, Grace (1944). Mark I Manual'
    ]), JSON.stringify(data.numbered.first.items));

  // Author-date output stays byte-for-byte what it was.
  {
    const s = data['author-date'].first;
    check('author-date: in-text citations keep (Author Year) and the place inside the brackets',
      same(s.texts, ['(Lovelace 1843)', '(Babbage 1864)', '(Lovelace et al. 1843)', '(Hopper 1944, p. 12)', '(Lovelace 1843, p. 12)']),
      JSON.stringify(s.texts));
    check('author-date: list is sorted by author, then year, and keeps the source text',
      same(s.items.map((i) => i.text), [
        'Babbage, Charles (1864). Passages from the Life of a Philosopher',
        'Hopper, Grace (1944). Mark I Manual',
        'Lovelace, Ada (1843). Notes on the Analytical Engine',
        'Lovelace, Ada and Babbage, Charles and Byron, Ada (1843). Three Names'
      ]), JSON.stringify(s.items));
    check('author-date: links follow the sorted list',
      same(s.hrefs, ['#ad-ref-3', '#ad-ref-1', '#ad-ref-4', '#ad-ref-2', '#ad-ref-3']), JSON.stringify(s.hrefs));
  }

  // APA.
  {
    const s = data.apa.first;
    check('apa: in-text citations read (Author, Year)',
      same(s.texts, ['(Lovelace, 1843)', '(Babbage, 1864)', '(Lovelace et al., 1843)', '(Hopper, 1944, p. 12)', '(Lovelace, 1843, p. 12)']),
      JSON.stringify(s.texts));
    check('apa: locators stay inside the brackets',
      same(s.spans, ['', '', '', ', p. 12)', ', p. 12)']), JSON.stringify(s.spans));
    check('apa: list is sorted by author, then year',
      same(s.items.map((i) => i.text), [
        'Babbage, C. (1864). Passages from the Life of a Philosopher. Longman.',
        'Hopper, G. (1944). Mark I Manual.',
        'Lovelace, A. (1843). Notes on the Analytical Engine. Scientific Memoirs, 12(3), 45-67. https://doi.org/10.1000/xyz',
        'Lovelace, A., Babbage, C., & Byron, A. (1843). Three Names. Journal.'
      ]), JSON.stringify(s.items));
    check('apa: links follow the sorted list',
      same(s.hrefs, ['#ad-ref-3', '#ad-ref-1', '#ad-ref-4', '#ad-ref-2', '#ad-ref-3']), JSON.stringify(s.hrefs));
    check('apa: labels name the author and year', s.labels[0] === 'Lovelace 1843', JSON.stringify(s.labels));
  }

  // MLA.
  {
    const s = data.mla.first;
    check('mla: in-text citations read (Author) and (Author page)',
      same(s.texts, ['(Lovelace)', '(Babbage)', '(Lovelace et al.)', '(Hopper 12)', '(Lovelace 12)']), JSON.stringify(s.texts));
    check('mla: a page locator sits inside the brackets without the p. prefix',
      same(s.spans, ['', '', '', ' 12)', ' 12)']), JSON.stringify(s.spans));
    check('mla: list is sorted by author, then year',
      same(s.items.map((i) => i.text), [
        'Babbage, Charles. “Passages from the Life of a Philosopher.” 1864.',
        'Hopper, Grace. “Mark I Manual.” 1944.',
        'Lovelace, Ada. “Notes on the Analytical Engine.” Scientific Memoirs, vol. 12, no. 3, 1843, pp. 45-67. https://doi.org/10.1000/xyz',
        'Lovelace, Ada, Charles Babbage, and Ada Byron. “Three Names.” Journal, 1843.'
      ]), JSON.stringify(s.items));
    check('mla: links follow the sorted list',
      same(s.hrefs, ['#ad-ref-3', '#ad-ref-1', '#ad-ref-4', '#ad-ref-2', '#ad-ref-3']), JSON.stringify(s.hrefs));
  }

  // Chicago.
  {
    const s = data.chicago.first;
    check('chicago: in-text citations read (Author Year) and (Author Year, place)',
      same(s.texts, ['(Lovelace 1843)', '(Babbage 1864)', '(Lovelace et al. 1843)', '(Hopper 1944, p. 12)', '(Lovelace 1843, p. 12)']),
      JSON.stringify(s.texts));
    check('chicago: list is sorted by author, then year',
      same(s.items.map((i) => i.text), [
        'Babbage, Charles. 1864. “Passages from the Life of a Philosopher.”',
        'Hopper, Grace. 1944. “Mark I Manual.”',
        'Lovelace, Ada. 1843. “Notes on the Analytical Engine.” Scientific Memoirs 12 (3): 45-67. https://doi.org/10.1000/xyz',
        'Lovelace, Ada, Charles Babbage, and Ada Byron. 1843. “Three Names.” Journal.'
      ]), JSON.stringify(s.items));
    check('chicago: links follow the sorted list',
      same(s.hrefs, ['#ad-ref-3', '#ad-ref-1', '#ad-ref-4', '#ad-ref-2', '#ad-ref-3']), JSON.stringify(s.hrefs));
  }

  // Vancouver reference list in citation order.
  check('vancouver: list entries follow the journal shape',
    same(data.vancouver.first.items.map((i) => i.text), [
      'Lovelace A. Notes on the Analytical Engine. Scientific Memoirs. 1843;12(3):45-67. https://doi.org/10.1000/xyz',
      'Babbage C. Passages from the Life of a Philosopher. 1864.',
      'Lovelace A, Babbage C, Byron A. Three Names. Journal. 1843.',
      'Hopper G. Mark I Manual. 1944.'
    ]), JSON.stringify(data.vancouver.first.items));

  // Missing author: numeric fallback keeps the link and the reference.
  check('apa: a source with no author keeps its number in the text',
    same(data.fallback.texts, ['1']) && same(data.fallback.hrefs, ['#ad-ref-1']), JSON.stringify(data.fallback));
  check('apa: a source with no author still has a reference entry',
    data.fallback.items.length === 1 && data.fallback.items[0] === '(n.d.). Anonymous notes.',
    JSON.stringify(data.fallback.items));
  check('apa: a numeric fallback citation has the numeric label',
    data.fallback.labels[0] === 'Citation 1', JSON.stringify(data.fallback.labels));

  for (const style of ['author-date', 'apa', 'mla', 'chicago']) {
    const r = data.reopen[style];
    check(style + ': a saved citation reopened as numbered drops the bracket from its locator',
      r.spans.filter(Boolean).length === 2 &&
      r.spans.every((text) => text === '' || (text.startsWith(', ') && !text.includes(')'))) &&
      r.texts.filter((text) => /, (p\. )?12$/.test(text)).length === 2,
      JSON.stringify(r));
  }
  check('an unknown style behaves like numbered',
    same(data.unknown.texts, ['1']) && same(data.unknown.items, ['Ada Lovelace (1843). Notes']),
    JSON.stringify(data.unknown));
  check('styles() lists every supported style',
    same(data.api.styles, ['numbered', 'author-date', 'apa', 'mla', 'chicago', 'vancouver']) &&
    same(data.api.numbered, data.api.styles), JSON.stringify(data.api));
  check('no page errors', errs.length === 0, errs.slice(0, 3).join('; '));
  failed = !(ok === total);
} finally {
  await b.close();
  await server.close();
  fs.unlinkSync(probeFile);
}
console.log(`${ok}/${total} citation style checks pass`);
process.exit(failed || ok !== total ? 1 : 0);
