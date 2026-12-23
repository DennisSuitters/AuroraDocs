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

  check('no page errors', errs.length === 0, errs.join(' | '));
  console.log(ok + '/' + total + ' citation bulk checks pass');
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
process.exit(ok === total ? 0 : 1);
