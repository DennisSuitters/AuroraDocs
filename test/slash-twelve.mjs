// The twelve authoring plugins are toolbar buttons only. The slash menu now lists one entry per
// command those plugins register, and runs that command by name. Two pages are needed: one that
// loads every plugin (the entries must appear and work), and one that loads only the slash plugin
// (the menu must be the short block list, with no dead entries).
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

const CORE = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
const TWELVE = ['version-compare', 'cross-references', 'citations', 'merge-fields', 'callouts',
  'collapsible', 'chart', 'glossary', 'code-highlight', 'document-properties', 'style-check',
  'ebook-export'];

function page(name, plugins) {
  const file = path.join(ROOT, name);
  fs.writeFileSync(file, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<title>slash twelve</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
    '<div id="host"></div>' +
    CORE.map((f) => '<script src="/js/' + f + '"></script>').join('') +
    plugins.map((p) => '<script src="/dist/plugins/' + p + '/aurora-' + p + '.min.js"></script>').join('') +
    '<script>AuroraDocs.create(document.getElementById("host"), { plugins: ' +
    JSON.stringify(plugins) + ' }).then(function (ed) { window.ed = ed; });</script></body></html>');
  return '/' + name;
}

const allPage = page('_slash-twelve-all.html', TWELVE.concat('slash'));
const slashPage = page('_slash-twelve-only.html', ['slash']);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + allPage, { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed && window.ed.getPlugin('slash'), null, { timeout: 10000 });

  const labels = await p.evaluate(() => window.ed.getPlugin('slash').commands().map((c) => c.label));
  check('every plugin command is listed after the ten block commands', labels.length === 28, labels.length);
  check('the block commands keep their order', labels.slice(0, 3).join('|') === 'Paragraph|Heading 1|Heading 2', labels.slice(0, 3));
  check('a plugin command uses the plugin label', labels.indexOf('Note') >= 0 && labels.indexOf('Export EPUB') >= 0, labels.join(','));

  // The menu shows the plugin entry only while its command exists.
  await p.evaluate(() => { window.ed.setHTML('<p><br></p>'); window.ed.focus(); });
  await p.click('.aurora-editable');
  await p.keyboard.type('/');
  await p.waitForTimeout(200);
  const first = await p.evaluate(() => (document.querySelector('.aurora-slash-list .aurora-popover-item') || {}).textContent);
  check('the menu still opens on the block list', (first || '').trim() === 'Paragraph', first);

  await p.keyboard.type('note');
  await p.waitForTimeout(200);
  const items = await p.evaluate(() => [...document.querySelectorAll('.aurora-slash-list .aurora-popover-item')].map((x) => x.textContent.trim()));
  check('typing a word finds the plugin entry', items.indexOf('Note') >= 0, JSON.stringify(items));
  await p.keyboard.press('Enter');
  await p.waitForTimeout(300);
  const callout = await p.evaluate(() => window.ed.editable.querySelectorAll('div.ad-callout-note').length);
  check('choosing it runs the plugin command', callout === 1, callout);
  const slashGone = await p.evaluate(() => !document.querySelector('.aurora-slash-list'));
  check('the menu closes after the command', slashGone);

  // A command that opens a dialog opens the same dialog as the toolbar.
  await p.evaluate(() => { window.ed.setHTML('<p><br></p>'); window.ed.focus(); });
  await p.click('.aurora-editable');
  await p.keyboard.type('/chart');
  await p.waitForTimeout(200);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(300);
  const dialog = await p.evaluate(() => (document.querySelector('dialog[open]') || {}).textContent || '');
  check('the chart entry opens the chart dialog', /chart/i.test(dialog), dialog.slice(0, 80));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);

  // A page without the plugins keeps the short list: no entry can call a missing command.
  const p2 = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs2 = [];
  p2.on('pageerror', (e) => errs2.push(e.message));
  await p2.goto(BASE + slashPage, { waitUntil: 'load' });
  await p2.waitForFunction(() => window.ed && window.ed.getPlugin('slash'), null, { timeout: 10000 });
  const only = await p2.evaluate(() => window.ed.getPlugin('slash').commands());
  check('a page without the plugins shows ten entries', only.length === 10, only.length);
  await p2.evaluate(() => { window.ed.setHTML('<p><br></p>'); window.ed.focus(); });
  await p2.click('.aurora-editable');
  await p2.keyboard.type('/chart');
  await p2.waitForTimeout(200);
  const empty = await p2.evaluate(() => (document.querySelector('.aurora-slash-list') || {}).textContent || '');
  check('a missing command is not offered', /No commands/.test(empty), empty);
  check('no page errors on either page', errs.length === 0 && errs2.length === 0, errs.concat(errs2).join(' | '));

  await p2.close();
  await p.close();
} finally {
  await b.close();
  fs.rmSync(path.join(ROOT, '_slash-twelve-all.html'), { force: true });
  fs.rmSync(path.join(ROOT, '_slash-twelve-only.html'), { force: true });
}

console.log('--- ' + ok + '/' + total + ' checks passed');
process.exit(ok === total ? 0 : 1);
