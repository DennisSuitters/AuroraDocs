// Clipboard fixtures for the two paste plugins.
//
// The fixtures in test/fixtures/clipboard/ follow the HTML each application puts on the clipboard:
// Excel's Excel.Sheet markers and x:num attributes, LibreOffice Calc's generator meta plus a
// colgroup, Google Sheets' <google-sheets-html-origin> wrapper, Apple Numbers' generator meta,
// Word's Word.Document markers and Mso classes, Google Docs' docs-internal-guid anchor,
// LibreOffice Writer's generator meta and StartFragment markers, Outlook's Word-engine markers,
// and the plain block markup Notion, Confluence and Apple Pages copy. They were assembled from
// those formats rather than captured from every application version, which is what CHANGELOG.md
// says under Known limits.
//
// The check is about the contract between the plugins: a spreadsheet is detected by
// spreadsheet-paste and never handled as a Word document, and a document is left to office-paste.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixtures = (name) => fs.readFileSync(path.join(ROOT, 'test', 'fixtures', 'clipboard', name), 'utf8');

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + String(detail).slice(0, 160) : ''));
};

// A page with both paste plugins, so one fixture set can be checked against each of them.
const pageFile = path.join(ROOT, '_clipboard-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>clipboard</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body><div id="host"><p>Start</p></div>
<script src="/dist/auroradocs.min.js"></script>
<script src="/dist/plugins/spreadsheet-paste/aurora-spreadsheet-paste.min.js"></script>
<script src="/dist/plugins/office-paste/aurora-office-paste.min.js"></script>
<script>window.ready = AuroraDocs.create('#host', { plugins: ['spreadsheet-paste', 'office-paste'],
  iconPath: '/icons/', langPath: '/lang/' }).then(function (ed) { window.ed = ed; });</script>
</body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.goto(BASE + '/_clipboard-test.html', { waitUntil: 'load' });
await p.waitForFunction(() => window.ed && window.ed.getPlugin('spreadsheet-paste') && window.ed.getPlugin('office-paste'), null, { timeout: 15000 });

const CASES = [
  { file: 'excel.html', app: 'Microsoft Excel' },
  { file: 'libreoffice-calc.html', app: 'LibreOffice Calc' },
  { file: 'google-sheets.html', app: 'Google Sheets' },
  { file: 'apple-numbers.html', app: 'Apple Numbers' }
];

for (const c of CASES) {
  const html = fixtures(c.file);
  const got = await p.evaluate((h) => window.ed.getPlugin('spreadsheet-paste').detect(h), html);
  check('detects ' + c.app, got === c.app, got);
  const table = await p.evaluate((h) => window.ed.getPlugin('spreadsheet-paste').convert(h), html);
  check(c.file + ' converts to a table', /<table/i.test(table) && /<td/i.test(table), table);
  check(c.file + ' keeps the cell text',
    c.file === 'google-sheets.html' ? /Q1/.test(table) : c.file === 'apple-numbers.html' ? /Apples/.test(table) : /Apples|Widgets|Item/.test(table),
    table);
}

// A document is not a spreadsheet: the grid plugin must leave it alone.
const word = fixtures('word.html');
check('Word HTML is not detected as a spreadsheet',
  (await p.evaluate((h) => window.ed.getPlugin('spreadsheet-paste').detect(h), word)) === null);
check('Word HTML converts to no table in spreadsheet-paste',
  (await p.evaluate((h) => window.ed.getPlugin('spreadsheet-paste').convert(h), word)) === '');

const wordOut = await p.evaluate((h) => window.ed.getPlugin('office-paste').convert(h), word);
check('office-paste keeps Word bold text and headings',
  /<(b|strong)[\s>]/i.test(wordOut) && /<h2/i.test(wordOut), wordOut);
check('office-paste drops Word class names', !/Mso/i.test(wordOut), wordOut);

const docs = fixtures('google-docs.html');
check('office-paste handles Google Docs HTML',
  /Docs heading/.test(await p.evaluate((h) => window.ed.getPlugin('office-paste').convert(h), docs)));
check('Google Docs HTML is not a spreadsheet',
  (await p.evaluate((h) => window.ed.getPlugin('spreadsheet-paste').detect(h), docs)) === null);

// Word-engine and LibreOffice Writer content is converted; Notion, Confluence and Pages copy plain
// HTML, which must reach the page intact and sanitised rather than be mistaken for a sheet.
const OFFICE = [
  { file: 'libreoffice-writer.html', app: 'LibreOffice Writer',
    must: [/<h1[\s>]/i, /<li[\s>]/i, /rose/], absent: [/<style/i, /LibreOffice/] },
  { file: 'outlook.html', app: 'Outlook',
    must: [/<h2[\s>]/i, /<b[\s>]/i, /Outlook message/], absent: [/Mso/i, /<style/i] }
];

for (const c of OFFICE) {
  const html = fixtures(c.file);
  check(c.app + ' HTML is not detected as a spreadsheet',
    (await p.evaluate((h) => window.ed.getPlugin('spreadsheet-paste').detect(h), html)) === null);
  const out = await p.evaluate((h) => window.ed.getPlugin('office-paste').convert(h), html);
  const missing = c.must.filter((re) => !re.test(out));
  const leaking = (c.absent || []).filter((re) => re.test(out));
  check('office-paste converts ' + c.app + ' HTML', !missing.length && !leaking.length,
    [...missing.map((re) => 'missing ' + re), ...leaking.map((re) => 'kept ' + re)].join(', ') + '  ' + out.slice(0, 120));
}

const PLAIN = [
  { file: 'notion.html', app: 'Notion', must: [/<h2[\s>]/i, /<ul[\s>]/i, /Notion page/] },
  { file: 'confluence.html', app: 'Confluence', must: [/<table[\s>]/i, /<td[\s>]/i, /Status/] },
  { file: 'apple-pages.html', app: 'Apple Pages', must: [/<h1[\s>]/i, /<li[\s>]/i, /Pages document/] }
];

for (const c of PLAIN) {
  const html = fixtures(c.file);
  check(c.app + ' HTML is not detected as a spreadsheet',
    (await p.evaluate((h) => window.ed.getPlugin('spreadsheet-paste').detect(h), html)) === null);
  const out = await p.evaluate((h) => AuroraDocs.sanitize(h), html);
  const missing = c.must.filter((re) => !re.test(out));
  check(c.app + ' HTML survives the sanitiser with its structure', !missing.length && !/on\w+=/i.test(out),
    missing.map((re) => 'missing ' + re).join(', ') + '  ' + out.slice(0, 120));
}

// Hostile clipboard content still goes through the sanitiser.
const evil = '<table><tr><td><img src=x onerror=alert(1)>cell</td></tr></table>';
const clean = await p.evaluate((h) => window.ed.getPlugin('spreadsheet-paste').convert(h), evil);
check('clipboard HTML is sanitised by the paste plugin', !/onerror/i.test(clean), clean);

check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));

console.log(ok + '/' + total + ' clipboard fixture checks pass');
fs.unlinkSync(pageFile);
await b.close();
process.exit(ok === total ? 0 : 1);
