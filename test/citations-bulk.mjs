// Bulk citation import and export: several BibTeX entries, several RIS records, and one DOI or
// URL per line are read by parseMany() and cited in one step. Export writes the cited sources in
// a shape parseMany() reads back. The dialog keeps its single-source paste button first.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 800) : ''));
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

const PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>citations bulk</title>' +
  '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>' +
  '<div id="host"></div>' +
  '<script src="/vendor/aurorabox.min.js"></script>' +
  '<script src="/dist/auroradocs.js"></script>' +
  '<script src="/plugins/citations/aurora-citations.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host"), {' +
  ' id: "citations-bulk", initialContent: "<p>Alpha</p>", plugins: ["citations"],' +
  ' iconPath: "/icons/", langPath: "/lang/" }).then(function (ed) {' +
  ' window.ed = ed; window.ready = true; });</script></body></html>';

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
  catch (e) { res.writeHead(400); res.end('bad request'); return; }
  if (pathname === '/__citations-bulk.html') {
    res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
    res.end(PAGE);
    return;
  }
  const file = path.join(ROOT, pathname);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
    return;
  }
  res.writeHead(200, {
    'content-type': MIME[path.extname(file)] || 'application/octet-stream',
    'cache-control': 'no-store'
  });
  res.end(fs.readFileSync(file));
});

const BIB_TEXT = [
  '@article{lovelace1843,',
  '  author = {Lovelace, Ada},',
  '  year = {1843},',
  '  title = {Notes on the {Analytical} Engine}',
  '}',
  '',
  '@book{babbage1864,',
  '  author = {Babbage, Charles and Lovelace, Ada},',
  '  year = {1864},',
  '  title = {Passages}',
  '}'
].join('\n');

const FIDELITY_BIB = [
  '@dataset{garcia2024,',
  '  author = {Garc{\\\'i}a, Jos{\\\'e} and M{\\"u}ller, J{\\"o}rg},',
  '  year = {2024},',
  '  title = {Caf{\\\'e} and Stra{\\ss}e},',
  '  publisher = {Data Press},',
  '  volume = {2},',
  '  number = {4},',
  '  pages = {10--20},',
  '  edition = {2},',
  '  address = {Berlin},',
  '  note = {Open data}',
  '}'
].join('\n');

const RIS_TEXT = [
  'TY  - JOUR',
  'AU  - Lovelace, Ada',
  'AU  - Babbage, Charles',
  'PY  - 1843',
  'TI  - Notes',
  'ER  - ',
  '',
  'TY  - BOOK',
  'AU  - Hopper, Grace',
  'PY  - 1944',
  'TI  - Mark I',
  'ER  - '
].join('\n');

let browser = null;
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox']
  });
  const p = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + '/__citations-bulk.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready && window.ed && window.ed.getPlugin, null, { timeout: 15000 });

  // Existing single-source parsing is unchanged.
  const single = await p.evaluate(() => {
    const api = window.ed.getPlugin('citations');
    return {
      bib: api.parse('@article{lovelace1843, author = {Lovelace, Ada}, year = {1843}, ' +
        'title = {Notes on the {Analytical} Engine}}'),
      doi: api.parse('10.1000/xyz123'),
      url: api.parse('https://example.org/notes?page=2'),
      bad: api.parse('not a source at all')
    };
  });
  check('single BibTeX parsing is unchanged',
    single.bib.source === 'Lovelace, Ada (1843). Notes on the Analytical Engine', JSON.stringify(single.bib));
  check('single DOI and URL parsing are unchanged',
    single.doi.source === 'https://doi.org/10.1000/xyz123'
      && single.url.source === 'https://example.org/notes?page=2', JSON.stringify(single));
  check('single invalid text is still refused', single.bad.error === true && !single.bad.source,
    JSON.stringify(single.bad));

  const parsed = await p.evaluate(({ bibText, risText }) => {
    const api = window.ed.getPlugin('citations');
    return {
      bib: api.parseBibTeX(bibText),
      paren: api.parseBibTeX('@misc(key, author = {Hopper, Grace}, year = {1944}, title = {Mark I})'),
      ris: api.parseRIS(risText),
      lines: api.parseMany('10.1000/xyz123\nhttps://example.org/notes?page=2'),
      manyBib: api.parseMany(bibText),
      manyRis: api.parseMany(risText),
      bad: api.parseMany('not a source at all'),
      empty: api.parseMany('   ')
    };
  }, { bibText: BIB_TEXT, risText: RIS_TEXT });

  const BIB_SOURCES = [
    'Lovelace, Ada (1843). Notes on the Analytical Engine',
    'Babbage, Charles and Lovelace, Ada (1864). Passages'
  ];
  const RIS_SOURCES = [
    'Lovelace, Ada and Babbage, Charles (1843). Notes',
    'Hopper, Grace (1944). Mark I'
  ];
  check('parseBibTeX reads several entries and nested braces',
    JSON.stringify(parsed.bib) === JSON.stringify(BIB_SOURCES), JSON.stringify(parsed.bib));
  check('parseBibTeX reads a parenthesized entry',
    JSON.stringify(parsed.paren) === JSON.stringify(['Hopper, Grace (1944). Mark I']),
    JSON.stringify(parsed.paren));
  check('parseRIS reads several records and joins authors',
    JSON.stringify(parsed.ris) === JSON.stringify(RIS_SOURCES), JSON.stringify(parsed.ris));
  check('parseMany reads one DOI or URL per line',
    parsed.lines && JSON.stringify(parsed.lines.sources) ===
      JSON.stringify(['https://doi.org/10.1000/xyz123', 'https://example.org/notes?page=2']),
    JSON.stringify(parsed.lines));
  check('parseMany detects BibTeX and RIS',
    parsed.manyBib && JSON.stringify(parsed.manyBib.sources) === JSON.stringify(BIB_SOURCES)
      && parsed.manyRis && JSON.stringify(parsed.manyRis.sources) === JSON.stringify(RIS_SOURCES),
    JSON.stringify({ bib: parsed.manyBib, ris: parsed.manyRis }));
  check('parseMany refuses invalid or empty text',
    parsed.bad.error === true && !parsed.bad.sources && parsed.empty.error === true,
    JSON.stringify({ bad: parsed.bad, empty: parsed.empty }));

  const imported = await p.evaluate(async (bibText) => {
    const ed = window.ed;
    const api = ed.getPlugin('citations');
    ed.setHTML('<p>Alpha</p>');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.selectNodeContents(para);
    r.collapse(false);
    ed._setSelectionRange(r);
    const count = api.importMany(bibText);
    await new Promise((res) => setTimeout(res, 60));
    const links = [...ed.editable.querySelectorAll('sup.ad-cite > a')];
    const items = [...ed.editable.querySelectorAll('div.ad-refs li')];
    return {
      count,
      links: links.map((a) => ({ text: a.textContent, title: a.getAttribute('title'), href: a.getAttribute('href') })),
      items: items.map((li) => ({ id: li.id, text: li.textContent })),
      inner: para.innerHTML,
      html: ed.getHTML()
    };
  }, BIB_TEXT);
  check('importMany cites every BibTeX entry and returns the count',
    imported.count === 2 && imported.links.length === 2
      && imported.links[0].title === BIB_SOURCES[0] && imported.links[1].title === BIB_SOURCES[1]
      && imported.links[0].text === '1' && imported.links[1].text === '2',
    JSON.stringify(imported));
  check('bulk citations sit in one run separated by a comma',
    /<\/sup>, <sup class="ad-cite">/.test(imported.inner), imported.inner);
  check('the reference list holds every imported source',
    imported.items.length === 2 && imported.items[0].id === 'ad-ref-1' && imported.items[1].id === 'ad-ref-2'
      && imported.html.includes('Passages'), JSON.stringify(imported.items));

  const undone = await p.evaluate(() => {
    const ed = window.ed;
    ed.undo();
    return {
      sups: ed.editable.querySelectorAll('sup.ad-cite').length,
      refs: ed.editable.querySelectorAll('div.ad-refs').length,
      text: ed.editable.textContent.trim()
    };
  });
  check('one undo removes all citations from a bulk import',
    undone.sups === 0 && undone.refs === 0 && undone.text === 'Alpha', JSON.stringify(undone));

  // Full BibTeX and RIS metadata survives import, export and import again.
  const metadata = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('citations');
    const bib = [
      '@article{ada1843,',
      '  author = {Lovelace, Ada and Babbage, Charles},',
      '  year = {1843},',
      '  title = {Notes on the Engine},',
      '  journal = {Journal of Engines},',
      '  doi = {10.1000/ada.1843},',
      '  url = {https://example.org/ada}',
      '}'
    ].join('\n');
    const ris = [
      'TY  - JOUR',
      'AU  - Hopper, Grace',
      'PY  - 1944',
      'TI  - Mark I',
      'JO  - Annals of Computing',
      'DO  - 10.1000/mark.1944',
      'UR  - https://example.org/mark',
      'ER  - '
    ].join('\n');
    const bibSources = api.parseMany(bib).sources;
    const risSources = api.parseMany(ris).sources;
    ed.setHTML('<p>Meta</p>');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.selectNodeContents(para);
    r.collapse(false);
    ed._setSelectionRange(r);
    const count = api.citeMany(bibSources.concat(risSources));
    await new Promise((res) => setTimeout(res, 80));
    const exportBib = api.exportBibTeX();
    const exportRis = api.exportRIS();
    const backBib = api.parseMany(exportBib);
    const backRis = api.parseMany(exportRis);
    return {
      count, sources: api.sources().map((s) => s.text),
      exportBib, exportRis, backBib, backRis
    };
  });
  const expectedSources = [
    'Lovelace, Ada and Babbage, Charles (1843). Notes on the Engine',
    'Hopper, Grace (1944). Mark I'
  ];
  check('BibTeX export keeps entry type, authors, journal, DOI, URL and year',
    metadata.exportBib.startsWith('@article{ref1,')
      && metadata.exportBib.indexOf('@article{ref2,') >= 0
      && metadata.exportBib.indexOf('author = {Lovelace, Ada and Babbage, Charles}') >= 0
      && metadata.exportBib.indexOf('journal = {Journal of Engines}') >= 0
      && metadata.exportBib.indexOf('doi = {10.1000/ada.1843}') >= 0
      && metadata.exportBib.indexOf('url = {https://example.org/ada}') >= 0
      && metadata.exportBib.indexOf('year = {1843}') >= 0,
    JSON.stringify(metadata));
  check('RIS export keeps the record type, authors, journal, DOI, URL and year',
    metadata.exportRis.startsWith('TY  - JOUR')
      && metadata.exportRis.indexOf('AU  - Lovelace, Ada') >= 0
      && metadata.exportRis.indexOf('AU  - Babbage, Charles') >= 0
      && metadata.exportRis.indexOf('JO  - Journal of Engines') >= 0
      && metadata.exportRis.indexOf('DO  - 10.1000/ada.1843') >= 0
      && metadata.exportRis.indexOf('UR  - https://example.org/ada') >= 0
      && metadata.exportRis.indexOf('JO  - Annals of Computing') >= 0,
    JSON.stringify(metadata));
  check('BibTeX and RIS metadata round-trip through parseMany',
    metadata.count === 2 && JSON.stringify(metadata.sources) === JSON.stringify(expectedSources)
      && metadata.backBib && JSON.stringify(metadata.backBib.sources) === JSON.stringify(expectedSources)
      && metadata.backRis && JSON.stringify(metadata.backRis.sources) === JSON.stringify(expectedSources),
    JSON.stringify(metadata));

  // Unknown entry types, extra fields and common LaTeX accents survive import and export.
  const fidelity = await p.evaluate(async (bibText) => {
    const ed = window.ed;
    const api = ed.getPlugin('citations');
    const found = api.parseMany(bibText);
    ed.setHTML('<p>Fidelity</p>');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.selectNodeContents(para);
    r.collapse(false);
    ed._setSelectionRange(r);
    const count = api.citeMany(found.sources);
    await new Promise((res) => setTimeout(res, 80));
    const exportBib = api.exportBibTeX();
    const exportRis = api.exportRIS();
    const backBib = api.parseMany(exportBib);
    const backRis = api.parseMany(exportRis);
    return { count, sources: found.sources, exportBib, exportRis, backBib, backRis };
  }, FIDELITY_BIB);
  check('BibTeX unknown type, extra fields and accents import and export faithfully',
    fidelity.sources[0] === 'Garcia, Jose and Muller, Jorg (2024). Cafe and Strasse'
      && fidelity.exportBib.startsWith('@dataset{ref1,')
      && fidelity.exportBib.includes('publisher = {Data Press}')
      && fidelity.exportBib.includes('volume = {2}')
      && fidelity.exportBib.includes('number = {4}')
      && fidelity.exportBib.includes('pages = {10--20}')
      && fidelity.exportBib.includes('edition = {2}')
      && fidelity.exportBib.includes('address = {Berlin}')
      && fidelity.exportBib.includes('note = {Open data}')
      && fidelity.backBib && fidelity.backBib.sources[0] === fidelity.sources[0],
    JSON.stringify(fidelity));
  check('RIS export maps common types and carries the extra fields',
    fidelity.exportRis.startsWith('TY  - DATA')
      && fidelity.exportRis.includes('VL  - 2')
      && fidelity.exportRis.includes('IS  - 4')
      && fidelity.exportRis.includes('SP  - 10') && fidelity.exportRis.includes('EP  - 20')
      && fidelity.exportRis.includes('PB  - Data Press')
      && fidelity.exportRis.includes('ET  - 2')
      && fidelity.exportRis.includes('CY  - Berlin')
      && fidelity.exportRis.includes('N1  - Open data')
      && fidelity.backRis && fidelity.backRis.sources[0] === fidelity.sources[0],
    JSON.stringify(fidelity));
  const unknownTypes = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('citations');
    const bibSources = api.parseBibTeX('@customtype{x, author = {Doe, Jane}, year = {2020}, title = {Odd entry}}');
    const ris = api.parseMany('TY  - FOOB\nAU  - Roe, Jane\nPY  - 2021\nTI  - Odd RIS\nER  - ');
    ed.setHTML('<p>Odd types</p>');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.selectNodeContents(para);
    r.collapse(false);
    ed._setSelectionRange(r);
    api.citeMany(bibSources.concat(ris.sources));
    await new Promise((res) => setTimeout(res, 80));
    return { sources: api.sources().map((s) => s.text), bib: api.exportBibTeX(), ris: api.exportRIS() };
  });
  check('unknown BibTeX and RIS types round-trip without becoming misc/GEN',
    unknownTypes.sources.length === 2
      && unknownTypes.bib.startsWith('@customtype{ref1,')
      && unknownTypes.ris.includes('TY  - FOOB')
      && unknownTypes.ris.includes('TY  - GEN'),
    JSON.stringify(unknownTypes));

  const cited = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('citations');
    ed.setHTML('<p>Beta</p>');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.selectNodeContents(para);
    r.collapse(false);
    ed._setSelectionRange(r);
    const count = api.citeMany(['Lovelace, Ada (1843). Notes', 'Hopper, Grace (1944). Mark I'], 'p. 12');
    await new Promise((res) => setTimeout(res, 60));
    const sups = [...ed.editable.querySelectorAll('sup.ad-cite')];
    return {
      count,
      texts: sups.map((sup) => sup.textContent),
      links: ed.editable.querySelectorAll('sup.ad-cite > a').length,
      inner: para.innerHTML,
      items: [...ed.editable.querySelectorAll('div.ad-refs li')].map((li) => li.textContent)
    };
  });
  check('citeMany inserts several citations with the locator',
    cited.count === 2 && cited.links === 2
      && JSON.stringify(cited.texts) === JSON.stringify(['1, p. 12', '2, p. 12'])
      && /<\/sup>, <sup class="ad-cite">/.test(cited.inner),
    JSON.stringify(cited));
  check('citeMany builds one list for the sources', cited.items.length === 2, JSON.stringify(cited.items));

  const exported = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('citations');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.selectNodeContents(para);
    r.collapse(false);
    ed._setSelectionRange(r);
    api.cite('https://example.org/notes?page=2');
    await new Promise((res) => setTimeout(res, 60));
    const before = api.sources().map((s) => s.text);
    const bib = api.exportBibTeX();
    const ris = api.exportRIS();
    const backBib = api.parseMany(bib);
    const backRis = api.parseMany(ris);
    ed.setHTML('<p>Empty</p>');
    return {
      before,
      bib,
      ris,
      backBib,
      backRis,
      emptyBib: api.exportBibTeX(),
      emptyRis: api.exportRIS()
    };
  });
  check('exportBibTeX round-trips the cited sources',
    exported.bib.startsWith('@misc{ref1,')
      && exported.backBib && JSON.stringify(exported.backBib.sources) === JSON.stringify(exported.before),
    JSON.stringify({ before: exported.before, bib: exported.bib, back: exported.backBib }));
  check('exportRIS round-trips the cited sources',
    exported.ris.startsWith('TY  - GEN')
      && exported.backRis && JSON.stringify(exported.backRis.sources) === JSON.stringify(exported.before),
    JSON.stringify({ before: exported.before, ris: exported.ris, back: exported.backRis }));
  check('exporting with no cited sources returns empty text',
    exported.emptyBib === '' && exported.emptyRis === '', JSON.stringify(exported));

  const dialogCheck = await p.evaluate(async (bibText) => {
    const ed = window.ed;
    ed.setHTML('<p>Delta</p>');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.selectNodeContents(para);
    r.collapse(false);
    ed._setSelectionRange(r);
    const button = ed.editable.parentNode.querySelector('[data-cmd="citations"]')
      || document.querySelector('[data-cmd="citations"]');
    if (!button) return { error: 'no citations button' };
    button.click();
    await new Promise((res) => setTimeout(res, 250));
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog opened' };
    const areas = dlg.querySelectorAll('.aurora-dialog-body textarea');
    const use = dlg.querySelector('.aurora-dialog-body .aurora-secondary');
    if (areas.length < 2 || !use) return { error: 'paste box or button missing', count: areas.length };
    areas[0].value = '10.1000/abc123';
    use.click();
    const filled = areas[1].value;
    areas[0].value = 'not a source';
    use.click();
    const note = dlg.querySelector('.aurora-dialog-body .aurora-hint');
    const after = areas[1].value;
    const buttons = [...dlg.querySelectorAll('.aurora-dialog-body button')];
    const importBtn = buttons.find((b) => /Import all sources/.test(b.textContent));
    const copyBib = buttons.find((b) => /Copy BibTeX/.test(b.textContent));
    const copyRis = buttons.find((b) => /Copy RIS/.test(b.textContent));
    const fileInput = dlg.querySelector('input[type="file"]');
    if (!importBtn) return { error: 'import all button missing' };
    areas[0].value = bibText;
    importBtn.click();
    await new Promise((res) => setTimeout(res, 300));
    return {
      filled,
      after,
      note: note ? note.textContent : '',
      hasCopyBib: !!copyBib,
      hasCopyRis: !!copyRis,
      hasFile: !!fileInput,
      dlgOpen: !!document.querySelector('dialog[open]'),
      sups: ed.editable.querySelectorAll('sup.ad-cite > a').length,
      items: ed.editable.querySelectorAll('div.ad-refs li').length,
      inner: para.innerHTML
    };
  }, BIB_TEXT);
  check('the single-source paste button keeps its place and behavior',
    dialogCheck.filled === 'https://doi.org/10.1000/abc123'
      && dialogCheck.after === 'https://doi.org/10.1000/abc123'
      && /not a DOI/.test(dialogCheck.note || ''), JSON.stringify(dialogCheck));
  check('the dialog offers bulk import, file import and copy export buttons',
    dialogCheck.hasCopyBib && dialogCheck.hasCopyRis && dialogCheck.hasFile, JSON.stringify(dialogCheck));
  check('Import all in the dialog imports every pasted entry and closes',
    dialogCheck.dlgOpen === false && dialogCheck.sups === 2 && dialogCheck.items === 2
      && dialogCheck.inner.includes('Delta'), JSON.stringify(dialogCheck));

  const fileCheck = await p.evaluate(async (risText) => {
    const ed = window.ed;
    ed.setHTML('<p>Eps</p>');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.selectNodeContents(para);
    r.collapse(false);
    ed._setSelectionRange(r);
    const button = ed.editable.parentNode.querySelector('[data-cmd="citations"]')
      || document.querySelector('[data-cmd="citations"]');
    button.click();
    await new Promise((res) => setTimeout(res, 250));
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog opened' };
    const input = dlg.querySelector('input[type="file"]');
    if (!input) return { error: 'no file input' };
    const file = new File([risText], 'refs.ris', { type: 'text/plain' });
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((res) => setTimeout(res, 400));
    const links = [...ed.editable.querySelectorAll('sup.ad-cite > a')];
    return {
      dlgOpen: !!document.querySelector('dialog[open]'),
      sups: links.length,
      titles: links.map((a) => a.getAttribute('title')),
      items: [...ed.editable.querySelectorAll('div.ad-refs li')].length,
      inner: para.innerHTML
    };
  }, RIS_TEXT);
  check('choosing a RIS file imports its records and closes',
    fileCheck.dlgOpen === false && fileCheck.sups === 2 && fileCheck.items === 2
      && JSON.stringify(fileCheck.titles) === JSON.stringify(RIS_SOURCES),
    JSON.stringify(fileCheck));

  // Citation metadata survives a reload through localStorage, and malformed saved data is
  // ignored without breaking editing or export.
  const STORAGE_KEY = 'auroradocs:citations:citations-bulk';
  const PERSIST_BIB = [
    '@inproceedings{turing1950,',
    '  author = {Turing, Alan},',
    '  year = {1950},',
    '  title = {Computing Machinery},',
    '  booktitle = {Mind},',
    '  doi = {10.1000/turing},',
    '  url = {https://example.org/turing}',
    '}'
  ].join('\n');
  const persisted = await p.evaluate(async ({ bibText, key }) => {
    const ed = window.ed;
    const api = ed.getPlugin('citations');
    localStorage.removeItem(key);
    const found = api.parseMany(bibText);
    ed.setHTML('<p>Persist</p>');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.selectNodeContents(para);
    r.collapse(false);
    ed._setSelectionRange(r);
    api.cite(found.sources[0]);
    await new Promise((res) => setTimeout(res, 60));
    const raw = localStorage.getItem(key);
    return { source: found.sources[0], raw };
  }, { bibText: PERSIST_BIB, key: STORAGE_KEY });
  check('imported citation metadata is saved to localStorage in a versioned shape',
    persisted.source === 'Turing, Alan (1950). Computing Machinery'
      && typeof persisted.raw === 'string' && persisted.raw.indexOf('10.1000/turing') >= 0
      && (() => { try { const parsed = JSON.parse(persisted.raw); return parsed.v === 1 && parsed.entries && typeof parsed.entries === 'object'; } catch (e) { return false; } })(),
    JSON.stringify(persisted));

  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => window.ready && window.ed && window.ed.getPlugin, null, { timeout: 15000 });
  const afterReload = await p.evaluate(async (source) => {
    const ed = window.ed;
    const api = ed.getPlugin('citations');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.selectNodeContents(para);
    r.collapse(false);
    ed._setSelectionRange(r);
    api.cite(source);
    await new Promise((res) => setTimeout(res, 60));
    return {
      sources: api.sources().map((s) => s.text),
      bib: api.exportBibTeX(),
      ris: api.exportRIS()
    };
  }, persisted.source);
  check('reloaded citations export full BibTeX metadata from storage',
    JSON.stringify(afterReload.sources) === JSON.stringify([persisted.source])
      && afterReload.bib.startsWith('@inproceedings{ref1,')
      && afterReload.bib.indexOf('author = {Turing, Alan}') >= 0
      && afterReload.bib.indexOf('year = {1950}') >= 0
      && afterReload.bib.indexOf('journal = {Mind}') >= 0
      && afterReload.bib.indexOf('doi = {10.1000/turing}') >= 0
      && afterReload.bib.indexOf('url = {https://example.org/turing}') >= 0,
    JSON.stringify(afterReload));
  check('reloaded citations export full RIS metadata from storage',
    afterReload.ris.startsWith('TY  - CONF')
      && afterReload.ris.indexOf('AU  - Turing, Alan') >= 0
      && afterReload.ris.indexOf('PY  - 1950') >= 0
      && afterReload.ris.indexOf('JO  - Mind') >= 0
      && afterReload.ris.indexOf('DO  - 10.1000/turing') >= 0
      && afterReload.ris.indexOf('UR  - https://example.org/turing') >= 0,
    JSON.stringify(afterReload));

  await p.evaluate((key) => {
    localStorage.setItem(key, JSON.stringify({
      'Valid, A (2001). Title': {
        type: 'article', authors: ['Valid, A', 7], year: '2001', title: 'Title', journal: 'Journal X'
      },
      'Broken': 5
    }));
  }, STORAGE_KEY);
  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => window.ready && window.ed && window.ed.getPlugin, null, { timeout: 15000 });
  const validated = await p.evaluate(async (source) => {
    const ed = window.ed;
    const api = ed.getPlugin('citations');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.selectNodeContents(para);
    r.collapse(false);
    ed._setSelectionRange(r);
    const cited = api.cite(source);
    await new Promise((res) => setTimeout(res, 60));
    return { cited, bib: api.exportBibTeX() };
  }, 'Valid, A (2001). Title');
  check('valid stored records load while malformed records are ignored',
    validated.cited === true && validated.bib.indexOf('journal = {Journal X}') >= 0,
    JSON.stringify(validated));

  await p.evaluate((key) => localStorage.setItem(key, '{not json'), STORAGE_KEY);
  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => window.ready && window.ed && window.ed.getPlugin, null, { timeout: 15000 });
  const badStorage = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('citations');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.selectNodeContents(para);
    r.collapse(false);
    ed._setSelectionRange(r);
    const cited = api.cite('https://example.org/after-bad-storage');
    localStorage.removeItem('auroradocs:citations:citations-bulk');
    return { cited, sups: ed.editable.querySelectorAll('sup.ad-cite').length };
  });
  check('invalid stored JSON does not break citation editing',
    badStorage.cited === true && badStorage.sups === 1, JSON.stringify(badStorage));

  // An unknown storage version is ignored, and a quota error while saving does not break editing.
  await p.evaluate((key) => {
    localStorage.setItem(key, JSON.stringify({ v: 2, entries: {
      'Future, A (2030). Entry': { type: 'article', authors: ['Future, A'], year: '2030', title: 'Entry', journal: 'Future Journal' }
    } }));
  }, STORAGE_KEY);
  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => window.ready && window.ed && window.ed.getPlugin, null, { timeout: 15000 });
  const unknownVersion = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('citations');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.selectNodeContents(para);
    r.collapse(false);
    ed._setSelectionRange(r);
    const cited = api.cite('Future, A (2030). Entry');
    await new Promise((res) => setTimeout(res, 60));
    return { cited, bib: api.exportBibTeX() };
  });
  check('an unknown storage version is ignored and editing still works',
    unknownVersion.cited === true && unknownVersion.bib.indexOf('Future Journal') < 0,
    JSON.stringify(unknownVersion));

  const quota = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('citations');
    const found = api.parseMany('@article{quota2024, author = {Quota, Ada}, year = {2024}, title = {Full store}, journal = {Quota Journal}}');
    const realSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function () { throw new DOMException('Quota exceeded', 'QuotaExceededError'); };
    let threw = false;
    try {
      ed.setHTML('<p>Quota</p>');
      const para = ed.editable.querySelector('p');
      const r = document.createRange();
      r.selectNodeContents(para);
      r.collapse(false);
      ed._setSelectionRange(r);
      var cited = api.citeMany(found.sources);
      await new Promise((res) => setTimeout(res, 60));
    } catch (e) {
      threw = true;
    } finally {
      Storage.prototype.setItem = realSet;
    }
    return { threw, cited: typeof cited === 'undefined' ? -1 : cited, bib: api.exportBibTeX(), sups: ed.editable.querySelectorAll('sup.ad-cite').length };
  });
  check('a localStorage quota error is ignored without breaking editing or export',
    quota.threw === false && quota.cited === 1 && quota.sups === 1 && quota.bib.indexOf('journal = {Quota Journal}') >= 0,
    JSON.stringify(quota));

  // Clear saved metadata from the dialog: the key goes, citations stay and exports use source text.
  await p.evaluate((key) => localStorage.removeItem(key), STORAGE_KEY);
  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => window.ready && window.ed && window.ed.getPlugin, null, { timeout: 15000 });
  const clearDialog = await p.evaluate(async ({ bibText, key }) => {
    const ed = window.ed;
    const api = ed.getPlugin('citations');
    ed.setHTML('<p>Clear me</p>');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.selectNodeContents(para);
    r.collapse(false);
    ed._setSelectionRange(r);
    api.importMany(bibText);
    await new Promise((res) => setTimeout(res, 80));
    const button = ed.editable.parentNode.querySelector('[data-cmd="citations"]')
      || document.querySelector('[data-cmd="citations"]');
    if (!button) return { error: 'no citations button' };
    button.click();
    await new Promise((res) => setTimeout(res, 250));
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog opened' };
    const clearBtn = [...dlg.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'Clear saved metadata');
    const before = {
      keyPresent: localStorage.getItem(key) !== null,
      buttonPresent: !!clearBtn,
      sups: ed.editable.querySelectorAll('sup.ad-cite > a').length,
      titles: [...ed.editable.querySelectorAll('sup.ad-cite > a')].map((a) => a.getAttribute('title'))
    };
    if (clearBtn) clearBtn.click();
    await new Promise((res) => setTimeout(res, 80));
    const findButton = (text) => [...dlg.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
    const confirmRow = dlg.querySelector('.ad-citation-confirm');
    const yesBtn = findButton('Clear metadata');
    const cancelBtn = findButton('Cancel');
    const asked = {
      keyPresent: localStorage.getItem(key) !== null,
      confirmVisible: !!(confirmRow && getComputedStyle(confirmRow).display !== 'none'),
      yesPresent: !!yesBtn, cancelPresent: !!cancelBtn,
      focusYes: !!yesBtn && document.activeElement === yesBtn,
      clearHidden: !!clearBtn && clearBtn.hidden === true
    };
    if (cancelBtn) cancelBtn.click();
    await new Promise((res) => setTimeout(res, 60));
    const cancelled = {
      keyPresent: localStorage.getItem(key) !== null,
      confirmHidden: !!(confirmRow && getComputedStyle(confirmRow).display === 'none'),
      clearVisible: !!clearBtn && clearBtn.hidden === false && clearBtn.disabled === false,
      focusBack: !!clearBtn && document.activeElement === clearBtn
    };
    if (clearBtn) clearBtn.click();
    await new Promise((res) => setTimeout(res, 40));
    const yesAgain = findButton('Clear metadata');
    if (yesAgain) yesAgain.click();
    await new Promise((res) => setTimeout(res, 80));
    const note = dlg.querySelector('.ad-citation-meta [role="status"]');
    return {
      before, asked, cancelled,
      keyAfter: localStorage.getItem(key),
      dialogOpen: !!document.querySelector('dialog[open]'),
      buttonHidden: !!clearBtn && clearBtn.hidden === true && clearBtn.disabled === true,
      confirmAfter: !!(confirmRow && getComputedStyle(confirmRow).display !== 'none'),
      focusInDialog: !!dlg && dlg.contains(document.activeElement),
      note: note ? note.textContent.trim() : '',
      sups: ed.editable.querySelectorAll('sup.ad-cite > a').length,
      titles: [...ed.editable.querySelectorAll('sup.ad-cite > a')].map((a) => a.getAttribute('title')),
      refs: ed.editable.querySelectorAll('div.ad-refs li').length,
      bib: api.exportBibTeX(),
      ris: api.exportRIS()
    };
  }, { bibText: PERSIST_BIB, key: STORAGE_KEY });
  check('the citations dialog asks before it clears saved metadata and Cancel keeps it',
    clearDialog.before && clearDialog.before.keyPresent && clearDialog.before.buttonPresent
      && clearDialog.asked.keyPresent && clearDialog.asked.confirmVisible && clearDialog.asked.yesPresent
      && clearDialog.asked.cancelPresent && clearDialog.asked.focusYes && clearDialog.asked.clearHidden
      && clearDialog.cancelled.keyPresent && clearDialog.cancelled.confirmHidden
      && clearDialog.cancelled.clearVisible && clearDialog.cancelled.focusBack,
    JSON.stringify({ asked: clearDialog.asked, cancelled: clearDialog.cancelled }));
  check('confirming clears saved metadata and keeps citations in the document',
    clearDialog.before && clearDialog.before.sups === 1 && clearDialog.keyAfter === null
      && clearDialog.dialogOpen === true && clearDialog.buttonHidden === true
      && clearDialog.confirmAfter === false && clearDialog.focusInDialog === true
      && clearDialog.note === 'Saved citation metadata cleared.' && clearDialog.sups === 1
      && clearDialog.titles && clearDialog.titles[0] === 'Turing, Alan (1950). Computing Machinery'
      && clearDialog.refs === 1,
    JSON.stringify(clearDialog));
  check('after clearing metadata, exports fall back to the cited source text',
    clearDialog.bib.startsWith('@misc{ref1,') && clearDialog.bib.indexOf('author = {Turing, Alan}') >= 0
      && clearDialog.bib.indexOf('year = {1950}') >= 0 && clearDialog.bib.indexOf('journal = {Mind}') < 0
      && clearDialog.bib.indexOf('doi = {10.1000/turing}') < 0
      && clearDialog.ris.startsWith('TY  - GEN') && clearDialog.ris.indexOf('JO  - Mind') < 0
      && clearDialog.ris.indexOf('DO  - 10.1000/turing') < 0,
    JSON.stringify({ bib: clearDialog.bib, ris: clearDialog.ris }));

  // Direct API: returns the entry count and is safe when already empty.
  const clearApi = await p.evaluate(({ bibText, key }) => {
    localStorage.removeItem(key);
    const api = window.ed.getPlugin('citations');
    const found = api.parseMany(bibText);
    const savedBefore = localStorage.getItem(key) !== null;
    const cleared = api.clearSavedMetadata();
    const keyAfter = localStorage.getItem(key);
    const again = api.clearSavedMetadata();
    return { sourceCount: found.sources ? found.sources.length : -1, savedBefore, cleared, keyAfter, again };
  }, { bibText: BIB_TEXT, key: STORAGE_KEY });
  check('clearSavedMetadata returns the number of cleared entries and removes the saved key',
    clearApi.savedBefore === true && clearApi.sourceCount === 2 && clearApi.cleared === 2
      && clearApi.keyAfter === null && clearApi.again === 0,
    JSON.stringify(clearApi));

  check('no page errors', errs.length === 0, errs.join(' | '));
  console.log(ok + '/' + total + ' citation bulk checks pass');
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
process.exit(ok === total ? 0 : 1);
