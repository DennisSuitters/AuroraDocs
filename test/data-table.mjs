// Focused browser checks for the data-table plugin: CSV/JSON parsing, limits, escaping,
// accessible table markup, the sanitizer round trip and the file/paste dialog.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name
    + (detail && !pass ? '  ' + String(detail).slice(0, 1800) : ''));
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

const TEST_PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8">'
  + '<title>Data table test</title>'
  + '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>'
  + '<div id="host"></div>'
  + '<script src="/dist/auroradocs.js"></script>'
  + '<script src="/plugins/data-table/aurora-data-table.js"></script>'
  + '<script>window.ready = AuroraDocs.create("#host", {'
  + ' id: "data-table-test", iconPath: "/icons/", langPath: "/lang/",'
  + ' plugins: ["data-table"], initialContent: "<p>Start</p>"'
  + '}).then(function (ed) { window.ed = ed; return true; });</script>'
  + '</body></html>';

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
  catch { res.writeHead(400); res.end('bad request'); return; }
  if (pathname === '/__data-table.html') {
    res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
    res.end(TEST_PAGE);
    return;
  }
  const file = path.join(ROOT, pathname);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, {
    'content-type': MIME[path.extname(file)] || 'application/octet-stream',
    'cache-control': 'no-store'
  });
  res.end(fs.readFileSync(file));
});

let browser = null;
const tempFile = path.join(os.tmpdir(), 'ad-data-table-' + process.pid + '.csv');
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox']
  });
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + '/__data-table.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const setup = await p.evaluate(() => {
    const ed = window.ed;
    return {
      api: !!ed.getPlugin('data-table'),
      command: ed.hasCommand('dataTable'),
      methods: ['parseCSV', 'parseJSON', 'parse', 'build', 'insert', 'importText', 'toCSV', 'flatten', 'edit', 'open']
        .filter((name) => typeof ed.getPlugin('data-table')[name] !== 'function')
    };
  });
  check('the plugin registers its API and toolbar command',
    setup.api && setup.command && setup.methods.length === 0, JSON.stringify(setup));

  const parsed = await p.evaluate(() => {
    const api = window.ed.getPlugin('data-table');
    const quoted = api.parseCSV('Name,Note\r\n"Lovelace, Ada","Said ""hello"""\r\nBabbage,"line 1\nline 2"');
    const semi = api.parseCSV('A;B\n1;2');
    const tab = api.parseCSV('A\tB\n1\t2');
    const objects = api.parseJSON('[{"Name":"Ada","Year":1843},{"Name":"Charles","Year":1864,"Note":"x"}]');
    const arrays = api.parseJSON('[["A","B"],["1","2"]]');
    const noHeader = api.parseJSON('[["A","B"],["1","2"]]', { header: false });
    const csvNoHeader = api.parseCSV('A,B\n1,2', { header: false });
    return {
      quoted, semi, tab, objects, arrays, noHeader, csvNoHeader,
      empty: api.parse('   '),
      invalid: api.parse('{oops'),
      objectInvalid: api.parseJSON('{"a":1}'),
      manyCols: api.parse(Array.from({ length: 21 }, (_, i) => 'C' + i).join(',')),
      manyRows: api.parse('H\n' + Array.from({ length: 201 }, (_, i) => String(i)).join('\n'))
    };
  });
  check('quoted CSV handles commas, escaped quotes and line breaks',
    parsed.quoted.columns.join('|') === 'Name|Note'
      && parsed.quoted.rows.length === 2
      && parsed.quoted.rows[0].join('|') === 'Lovelace, Ada|Said "hello"'
      && parsed.quoted.rows[1].join('|') === 'Babbage|line 1 line 2',
    JSON.stringify(parsed.quoted));
  check('semicolon and tab delimiters are detected',
    parsed.semi.columns.join('|') === 'A|B' && parsed.semi.rows[0].join('|') === '1|2'
      && parsed.tab.columns.join('|') === 'A|B' && parsed.tab.rows[0].join('|') === '1|2',
    JSON.stringify({ semi: parsed.semi, tab: parsed.tab }));
  check('JSON objects use the union of keys as columns',
    parsed.objects.columns.join('|') === 'Name|Year|Note'
      && parsed.objects.rows.length === 2
      && parsed.objects.rows[0].join('|') === 'Ada|1843|'
      && parsed.objects.rows[1].join('|') === 'Charles|1864|x',
    JSON.stringify(parsed.objects));
  check('JSON arrays use the first row as headers when enabled',
    parsed.arrays.columns.join('|') === 'A|B' && parsed.arrays.rows.length === 1
      && parsed.arrays.rows[0].join('|') === '1|2'
      && parsed.noHeader.columns.join('|') === '|' && parsed.noHeader.rows.length === 2
      && parsed.csvNoHeader.header === false && parsed.csvNoHeader.rows.length === 2,
    JSON.stringify({ arrays: parsed.arrays, noHeader: parsed.noHeader }));
  check('empty, invalid and oversized input are refused',
    parsed.empty.error === true && parsed.empty.code === 'empty'
      && parsed.invalid.error === true && parsed.objectInvalid.error === true
      && parsed.manyCols.error === true && parsed.manyCols.code === 'tooMany'
      && parsed.manyRows.error === true && parsed.manyRows.code === 'tooMany',
    JSON.stringify({ empty: parsed.empty, invalid: parsed.invalid, cols: parsed.manyCols, rows: parsed.manyRows }));

  const inserted = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('data-table');
    ed.setHTML('<p>Start</p>');
    const data = api.parse('Name,Note\nAda,"<b>bold</b> & more"');
    const table = api.insert(data, { caption: 'People <team>' });
    const cells = [...table.querySelectorAll('td')].map((td) => td.textContent);
    const heads = [...table.querySelectorAll('thead th')].map((th) => ({
      text: th.textContent, scope: th.getAttribute('scope')
    }));
    const caption = table.querySelector('caption');
    const saved = ed.getHTML();
    ed.setHTML(saved);
    const round = ed.editable.querySelector('table');
    const badInsert = api.importText('{bad');
    return {
      inEditable: !!ed.editable.querySelector('table'),
      heads,
      cells,
      escaped: table.querySelector('td b') === null,
      caption: caption ? caption.textContent : null,
      savedHasText: /&lt;b&gt;bold&lt;\/b&gt; &amp; more/.test(saved) && /<b>bold<\/b>/.test(saved) === false,
      savedHasScope: /scope="col"/.test(saved) && /<caption>People &lt;team&gt;<\/caption>/.test(saved),
      round: round ? {
        caption: (round.querySelector('caption') || {}).textContent || '',
        heads: round.querySelectorAll('thead th[scope="col"]').length,
        cells: [...round.querySelectorAll('td')].map((td) => td.textContent)
      } : null,
      badInsert: badInsert === null && ed.editable.querySelectorAll('table').length === 1
    };
  });
  check('insert builds a captioned table with scoped column headers',
    inserted.inEditable && inserted.caption === 'People <team>'
      && inserted.heads.length === 2 && inserted.heads[0].text === 'Name' && inserted.heads[0].scope === 'col'
      && inserted.heads[1].text === 'Note' && inserted.cells[0] === 'Ada',
    JSON.stringify(inserted));
  check('cell text and caption are escaped, not parsed as markup',
    inserted.escaped && inserted.cells[1] === '<b>bold</b> & more' && inserted.savedHasText,
    JSON.stringify(inserted));
  check('the table and its caption/header survive getHTML() and setHTML()',
    inserted.savedHasScope && inserted.round && inserted.round.caption === 'People <team>'
      && inserted.round.heads === 2 && inserted.round.cells[1] === '<b>bold</b> & more',
    JSON.stringify(inserted.round));
  check('invalid import does not insert a table', inserted.badInsert === true, JSON.stringify(inserted));

  // Dialog: empty submit shows an error tied to the textarea; a chosen file fills the textarea;
  // valid input closes the dialog and inserts the table.
  fs.writeFileSync(tempFile, 'Name;Score\nAda;10\nCharles;20\n', 'utf8');
  await p.evaluate(() => window.ed.setHTML('<p>Start</p>'));
  await p.evaluate(() => {
    const button = document.querySelector('[data-cmd="dataTable"]')
      || [...document.querySelectorAll('button')].find((b) => /Data table/.test(b.getAttribute('title') || b.textContent || ''));
    button.click();
  });
  await p.waitForSelector('dialog[open]', { timeout: 5000 });
  const dialogInfo = await p.evaluate(() => {
    const dlg = document.querySelector('dialog[open]');
    return {
      textarea: !!dlg.querySelector('textarea'),
      file: !!dlg.querySelector('input[type="file"]'),
      accept: dlg.querySelector('input[type="file"]').getAttribute('accept'),
      checkbox: !!dlg.querySelector('input[type="checkbox"]'),
      primary: !!dlg.querySelector('.aurora-primary')
    };
  });
  check('the dialog has paste, file, header and action controls',
    dialogInfo.textarea && dialogInfo.file && dialogInfo.checkbox && dialogInfo.primary
      && /\.csv/.test(dialogInfo.accept || '') && /\.json/.test(dialogInfo.accept || ''),
    JSON.stringify(dialogInfo));

  const emptySubmit = await p.evaluate(async () => {
    const dlg = document.querySelector('dialog[open]');
    dlg.querySelector('.aurora-primary').click();
    await new Promise((r) => setTimeout(r, 50));
    const area = dlg.querySelector('textarea');
    const error = dlg.querySelector('.aurora-field-error');
    return {
      open: dlg.hasAttribute('open'),
      invalid: area.getAttribute('aria-invalid'),
      described: area.getAttribute('aria-describedby'),
      error: error && !error.hidden ? error.textContent : '',
      tables: window.ed.editable.querySelectorAll('table').length
    };
  });
  check('an empty submit keeps the dialog open and marks the box invalid',
    emptySubmit.open && emptySubmit.invalid === 'true'
      && emptySubmit.described && emptySubmit.described.indexOf('error') >= 0
      && emptySubmit.error.length > 0 && emptySubmit.tables === 0,
    JSON.stringify(emptySubmit));

  await p.locator('dialog[open] input[type="file"]').setInputFiles(tempFile);
  await p.waitForFunction(() => {
    const area = document.querySelector('dialog[open] textarea');
    return area && area.value.indexOf('Ada;10') >= 0;
  }, null, { timeout: 5000 });
  const fileLoaded = await p.evaluate(() => {
    const dlg = document.querySelector('dialog[open]');
    const area = dlg.querySelector('textarea');
    const error = dlg.querySelector('.aurora-field-error');
    return {
      value: area.value,
      invalid: area.getAttribute('aria-invalid'),
      hidden: error ? error.hidden : null
    };
  });
  check('choosing a CSV file fills the paste box and clears the error',
    /Ada;10/.test(fileLoaded.value) && fileLoaded.invalid === null && fileLoaded.hidden === true,
    JSON.stringify(fileLoaded));

  const dialogInserted = await p.evaluate(async () => {
    const dlg = document.querySelector('dialog[open]');
    const textInputs = [...dlg.querySelectorAll('input[type="text"]')];
    textInputs[textInputs.length - 1].value = 'Scores';
    dlg.querySelector('.aurora-primary').click();
    await new Promise((r) => setTimeout(r, 300));
    const table = window.ed.editable.querySelector('table');
    return {
      dialogOpen: !!document.querySelector('dialog[open]'),
      table: table ? {
        caption: (table.querySelector('caption') || {}).textContent || '',
        head: [...table.querySelectorAll('thead th')].map((th) => th.textContent),
        rows: [...table.querySelectorAll('tbody tr')].map((tr) =>
          [...tr.querySelectorAll('td')].map((td) => td.textContent).join('|'))
      } : null
    };
  });
  check('the dialog inserts a parsed file table with its caption',
    !dialogInserted.dialogOpen && dialogInserted.table
      && dialogInserted.table.caption === 'Scores'
      && dialogInserted.table.head.join('|') === 'Name|Score'
      && dialogInserted.table.rows.join('/') === 'Ada|10/Charles|20',
    JSON.stringify(dialogInserted));

  // JSON pasted into the dialog with the header box cleared.
  await p.evaluate(() => window.ed.setHTML('<p>Start</p>'));
  await p.evaluate(() => {
    const button = document.querySelector('[data-cmd="dataTable"]')
      || [...document.querySelectorAll('button')].find((b) => /Data table/.test(b.getAttribute('title') || b.textContent || ''));
    button.click();
  });
  await p.waitForSelector('dialog[open]', { timeout: 5000 });
  const jsonInserted = await p.evaluate(async () => {
    const dlg = document.querySelector('dialog[open]');
    dlg.querySelector('textarea').value = '[["A","B"],["1","2"]]';
    dlg.querySelector('input[type="checkbox"]').checked = false;
    dlg.querySelector('.aurora-primary').click();
    await new Promise((r) => setTimeout(r, 300));
    const table = window.ed.editable.querySelector('table');
    return {
      dialogOpen: !!document.querySelector('dialog[open]'),
      thead: table ? table.querySelectorAll('thead').length : -1,
      rows: table ? table.querySelectorAll('tbody tr').length : -1,
      cells: table ? [...table.querySelectorAll('tbody td')].map((td) => td.textContent).join('|') : ''
    };
  });
  check('pasted JSON inserts without a header row when the box is cleared',
    !jsonInserted.dialogOpen && jsonInserted.thead === 0 && jsonInserted.rows === 2
      && jsonInserted.cells === 'A|B|1|2',
    JSON.stringify(jsonInserted));

  // Re-open the dialog from an inserted table, see the preview, and save in place.
  const edited = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('data-table');
    const table = ed.editable.querySelector('table');
    const opened = api.edit(table);
    await new Promise((r) => setTimeout(r, 80));
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { opened, error: 'no dialog' };
    const area = dlg.querySelector('textarea');
    const caption = dlg.querySelector('input[type="text"]');
    const header = dlg.querySelector('input[type="checkbox"]');
    const before = { text: area.value, caption: caption.value, header: header.checked };
    area.value = 'Ada,11\nGrace,22';
    caption.value = 'Updated scores';
    dlg.querySelector('.aurora-primary').click();
    await new Promise((r) => setTimeout(r, 350));
    const live = ed.editable.querySelector('table');
    return {
      opened, before,
      count: ed.editable.querySelectorAll('table').length,
      dialogOpen: !!document.querySelector('dialog[open]'),
      caption: live && live.querySelector('caption') ? live.querySelector('caption').textContent : '',
      rows: live ? [...live.querySelectorAll('tbody tr')].map((tr) =>
        [...tr.querySelectorAll('td')].map((td) => td.textContent).join('|')).join('/') : '',
      className: live ? live.className : ''
    };
  });
  check('editing an inserted table prefills the dialog',
    edited.opened && edited.before.text === 'A,B\n1,2' && edited.before.header === false,
    JSON.stringify(edited));
  check('saving an edited table replaces it in place in one table',
    !edited.dialogOpen && edited.count === 1 && edited.caption === 'Updated scores'
      && edited.rows === 'Ada|11/Grace|22' && edited.className === 'ad-data-table',
    JSON.stringify(edited));

  // toCSV() reads any table in DOM order with proper quoting and cell text.
  const csvApi = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('data-table');
    ed.setHTML('<p>Csv</p>');
    ed.editable.insertAdjacentHTML('beforeend', '<table class="ad-data-table wide"><caption><em>Cap</em></caption>'
      + '<thead><tr><th>A</th><th>B, "q"</th></tr></thead>'
      + '<tbody><tr><td><strong>bold</strong>, x</td><td>plain "quote"</td></tr>'
      + '<tr><td>line 1\nline 2</td><td>last</td></tr></tbody>'
      + '<tfoot><tr><td>sum</td><td>1</td></tr></tfoot></table>');
    const table = ed.editable.querySelector('table');
    const csv = api.toCSV(table);
    const inside = api.toCSV(table.querySelector('strong'));
    const notTable = api.toCSV(document.body);
    const cell = table.querySelector('td');
    const r = document.createRange();
    r.selectNodeContents(cell);
    r.collapse(true);
    ed._setSelectionRange(r);
    const atCaret = api.toCSV();
    return { csv, inside, notTable, atCaret };
  });
  const expectedCsv = 'A,"B, ""q"""\n"bold, x","plain ""quote"""\n"line 1\nline 2",last\nsum,1';
  check('toCSV reads DOM rows with quoted commas, quotes and line breaks',
    csvApi.csv === expectedCsv && csvApi.inside === expectedCsv && csvApi.atCaret === expectedCsv,
    JSON.stringify(csvApi));
  check('toCSV returns empty text for a target outside the editor',
    csvApi.notTable === '', JSON.stringify(csvApi.notTable));

  // Rich or merged tables open a safe fallback dialog. Cancel alone leaves them untouched.
  const complexCases = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('data-table');
    const cases = [
      { name: 'rich cell', html: '<table class="ad-data-table"><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td><strong>bold</strong></td><td>plain</td></tr></tbody></table>' },
      { name: 'colspan', html: '<table class="ad-data-table"><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td colspan="2">merged</td></tr></tbody></table>' },
      { name: 'tfoot', html: '<table class="ad-data-table"><thead><tr><th>A</th></tr></thead><tbody><tr><td>x</td></tr></tbody><tfoot><tr><td>sum</td></tr></tfoot></table>' },
      { name: 'rich caption', html: '<table class="ad-data-table"><caption><em>Cap</em></caption><thead><tr><th>A</th></tr></thead><tbody><tr><td>x</td></tr></tbody></table>' },
      { name: 'styled cell', html: '<table class="ad-data-table"><thead><tr><th scope="col">A</th></tr></thead><tbody><tr><td style="color: red">x</td></tr></tbody></table>' },
      { name: 'extra table class', html: '<table class="ad-data-table wide"><thead><tr><th scope="col">A</th></tr></thead><tbody><tr><td>x</td></tr></tbody></table>' },
      { name: 'row header', html: '<table class="ad-data-table"><thead><tr><th scope="col">A</th></tr></thead><tbody><tr><th scope="row">x</th></tr></tbody></table>' }
    ];
    const results = [];
    for (const item of cases) {
      const wait = (ms) => new Promise((res) => setTimeout(res, ms));
      ed.setHTML('<p>Complex</p>');
      ed.editable.insertAdjacentHTML('beforeend', item.html);
      const table = ed.editable.querySelector('table.ad-data-table');
      const before = table.outerHTML;
      const opened = api.edit(table);
      await wait(80);
      const dlg = document.querySelector('dialog[open]');
      const buttons = dlg ? [...dlg.querySelectorAll('button')].map((b) => b.textContent.trim()) : [];
      const hint = dlg ? (dlg.querySelector('.aurora-field-hint') || {}).textContent || '' : '';
      const live = ed.editable.querySelector('table.ad-data-table');
      const info = {
        name: item.name,
        opened,
        dialogOpen: !!dlg,
        fallbackControls: buttons.includes('Cancel') && buttons.includes('Copy CSV')
          && buttons.includes('Replace with plain table') && /cannot keep/.test(hint),
        unchangedWhileOpen: !!live && live === table && live.outerHTML === before
      };
      const cancel = dlg ? [...dlg.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Cancel') : null;
      if (cancel) cancel.click();
      await wait(300);
      const after = ed.editable.querySelector('table.ad-data-table');
      results.push({
        ...info,
        dialogClosed: !document.querySelector('dialog[open]'),
        unchanged: !!after && after === table && after.outerHTML === before
      });
    }
    ed.setHTML('<p>Simple</p>');
    const simple = api.build(api.parse('Name,Score\nAda,10'), { caption: 'Plain' });
    ed.editable.appendChild(simple);
    const simpleOpened = api.edit(simple);
    await new Promise((res) => setTimeout(res, 80));
    const simpleDialog = document.querySelector('dialog[open]');
    const simpleResult = {
      opened: simpleOpened,
      dialogOpen: !!simpleDialog,
      prefill: simpleDialog ? simpleDialog.querySelector('textarea').value : ''
    };
    if (simpleDialog) simpleDialog.close();
    return { results, simpleResult };
  });
  for (const item of complexCases.results) {
    check('editing a ' + item.name + ' table opens the safe fallback without changing it',
      item.opened === true && item.dialogOpen === true && item.fallbackControls === true
        && item.unchangedWhileOpen === true && item.dialogClosed === true && item.unchanged === true,
      JSON.stringify(item));
  }
  check('a plain data table still opens in the edit dialog',
    complexCases.simpleResult.opened === true && complexCases.simpleResult.dialogOpen === true
      && complexCases.simpleResult.prefill === 'Name,Score\nAda,10',
    JSON.stringify(complexCases.simpleResult));

  // Copy CSV in the fallback dialog copies the table text and reports a status.
  const copyCsv = await p.evaluate(async () => {
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const ed = window.ed;
    const api = ed.getPlugin('data-table');
    ed.setHTML('<p>Copy</p>');
    ed.editable.insertAdjacentHTML('beforeend', '<table class="ad-data-table"><caption><em>Cap</em></caption>'
      + '<thead><tr><th>A</th><th>B, "q"</th></tr></thead>'
      + '<tbody><tr><td><strong>bold</strong>, x</td><td>plain</td></tr></tbody></table>');
    const table = ed.editable.querySelector('table');
    const before = table.outerHTML;
    const opened = api.edit(table);
    await wait(80);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { opened, error: 'no fallback dialog' };
    let copied = null;
    const own = Object.prototype.hasOwnProperty.call(navigator, 'clipboard');
    const desc = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    try {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: function (text) { copied = text; return Promise.resolve(); } }
      });
      const copyBtn = [...dlg.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Copy CSV');
      copyBtn.click();
      await wait(80);
      const status = dlg.querySelector('.ad-data-table-status');
      const result = {
        opened,
        dialogOpen: !!document.querySelector('dialog[open]'),
        copied,
        csv: api.toCSV(table),
        status: status ? status.textContent.trim() : '',
        role: status ? status.getAttribute('role') : '',
        unchanged: ed.editable.querySelector('table').outerHTML === before
      };
      const cancel = [...dlg.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Cancel');
      if (cancel) cancel.click();
      await wait(300);
      return { ...result, dialogClosed: !document.querySelector('dialog[open]') };
    } finally {
      if (own) Object.defineProperty(navigator, 'clipboard', desc);
      else delete navigator.clipboard;
    }
  });
  check('Copy CSV copies the table as CSV and shows a polite status without closing',
    copyCsv.opened === true && copyCsv.dialogOpen === true && copyCsv.dialogClosed === true
      && copyCsv.copied === copyCsv.csv && copyCsv.csv === 'A,"B, ""q"""\n"bold, x",plain'
      && copyCsv.status === 'CSV copied.' && copyCsv.role === 'status' && copyCsv.unchanged === true,
    JSON.stringify(copyCsv));

  // Replace with plain table flattens only on request, in one undo step.
  const replacePlain = await p.evaluate(async () => {
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const ed = window.ed;
    const api = ed.getPlugin('data-table');
    ed.setHTML('<p>Before</p>');
    ed.editable.insertAdjacentHTML('beforeend', '<table class="ad-data-table wide"><caption><em>Cap</em></caption>'
      + '<thead><tr><th>A</th><th>B</th></tr></thead>'
      + '<tbody><tr><td><strong>bold</strong></td><td colspan="2">merged</td></tr>'
      + '<tr><td>x</td><td>y</td></tr></tbody>'
      + '<tfoot><tr><td>sum</td><td>1</td></tr></tfoot></table>');
    const table = ed.editable.querySelector('table');
    const opened = api.edit(table);
    await wait(80);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { opened, error: 'no fallback dialog' };
    const replaceBtn = [...dlg.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Replace with plain table');
    const focusedInDialog = dlg.contains(document.activeElement);
    replaceBtn.click();
    await wait(300);
    const flat = ed.editable.querySelector('table');
    const flatInfo = flat ? {
      sameNode: flat === table,
      className: flat.className,
      caption: flat.querySelector('caption') ? flat.querySelector('caption').textContent : '',
      headers: [...flat.querySelectorAll('thead th')].map((th) => th.textContent + ':' + th.getAttribute('scope')),
      rows: [...flat.querySelectorAll('tbody tr')].map((tr) =>
        [...tr.querySelectorAll('td')].map((td) => td.textContent).join('|')),
      richGone: !flat.querySelector('strong,em,tfoot,[colspan]'),
      count: ed.editable.querySelectorAll('table').length
    } : null;
    ed.undo();
    await wait(100);
    const restored = ed.editable.querySelector('table');
    const undoInfo = restored ? {
      rich: !!restored.querySelector('strong'),
      merged: !!restored.querySelector('tbody td[colspan="2"]'),
      tfoot: !!restored.querySelector('tfoot'),
      richCaption: !!restored.querySelector('caption em'),
      extraClass: /\bwide\b/.test(restored.className),
      count: ed.editable.querySelectorAll('table').length
    } : null;

    return { opened, focusedInDialog, dialogClosed: !document.querySelector('dialog[open]'), flatInfo, undoInfo };
  });
  check('Replace with plain table creates a flat accessible table and closes the dialog',
    replacePlain.opened === true && replacePlain.focusedInDialog === true
      && replacePlain.dialogClosed === true && replacePlain.flatInfo
      && replacePlain.flatInfo.sameNode === false && replacePlain.flatInfo.className === 'ad-data-table'
      && replacePlain.flatInfo.caption === 'Cap'
      && JSON.stringify(replacePlain.flatInfo.headers) === JSON.stringify(['A:col', 'B:col'])
      && JSON.stringify(replacePlain.flatInfo.rows) === JSON.stringify(['bold|merged', 'x|y', 'sum|1'])
      && replacePlain.flatInfo.richGone === true && replacePlain.flatInfo.count === 1,
    JSON.stringify(replacePlain));
  check('Undo restores the original complex table after flattening',
    replacePlain.undoInfo && replacePlain.undoInfo.rich === true && replacePlain.undoInfo.merged === true
      && replacePlain.undoInfo.tfoot === true && replacePlain.undoInfo.richCaption === true
      && replacePlain.undoInfo.extraClass === true && replacePlain.undoInfo.count === 1,
    JSON.stringify(replacePlain.undoInfo));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  try { fs.unlinkSync(tempFile); } catch (e) { /* nothing to remove */ }
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
console.log(ok + '/' + total + ' data-table checks pass');
process.exit(ok === total ? 0 : 1);
