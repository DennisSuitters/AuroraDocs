// An ignored wording leaves the report, is skipped by a later run and by "Check all", and comes
// back when the ignore list is dropped. The count in the status line drops with it.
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

// One passive sentence and one 37-word sentence, so the report has two local findings.
const DOC = '<p>The report was written by the team.</p>' +
  '<p>This sentence is very long and it keeps going with many words so that the check reports it ' +
  'as too long for a reader who wants the point quickly and without effort at all in the morning.</p>';

const probeFile = path.join(ROOT, '_style-ignore-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>style ignore</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/plugins/style-check/aurora-style-check.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host"), { plugins: ["style-check"],' +
  ' pluginOptions: { "style-check": { also: [] } } })' +
  '.then(function (ed) { ed.editable.innerHTML = ' + JSON.stringify(DOC) +
  '; window.ed = ed; });</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_style-ignore-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 10000 });

  const report = await p.evaluate(async () => {
    const plugin = window.ed.getPlugin('style-check');
    if (!plugin) return { error: 'no style-check plugin' };
    const list = await plugin.check();
    await new Promise((r) => setTimeout(r, 300));
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no report' };
    // The array is live: a click splices it, so read the counts before it.
    const before = list.length;
    const kinds = list.map((f) => f.kind);
    const rows = [...dlg.querySelectorAll('ol li')];
    const row = rows.find((li) => /passive voice/.test(li.textContent));
    if (!row) return { error: 'no passive row', text: rows.map((li) => li.textContent).slice(0, 3) };
    const skip = [...row.querySelectorAll('button')].find((btn) => btn.textContent.trim() === 'Ignore');
    if (!skip) return { error: 'no Ignore button' };
    const aria = skip.getAttribute('aria-label');
    skip.click();
    await new Promise((r) => setTimeout(r, 200));
    const status = dlg.querySelector('p[role="status"]');
    const note = dlg.querySelector('p[role="alert"]');
    return {
      before: before,
      kinds: kinds,
      aria,
      after: plugin.issues().length,
      afterKinds: plugin.issues().map((f) => f.kind),
      status: status ? status.textContent.trim() : '',
      rows: dlg.querySelectorAll('ol li').length,
      restoreShown: [...dlg.querySelectorAll('button')].some((btn) =>
        /Restore ignored/.test(btn.textContent) && btn.hidden === false),
      noteHidden: note ? note.hidden : true
    };
  });
  check('the report starts with a passive and a long finding',
    !report.error && report.kinds.indexOf('passive') >= 0 && report.kinds.indexOf('long') >= 0,
    JSON.stringify(report).slice(0, 300));
  check('the Ignore button names the wording it skips',
    /Ignore this wording everywhere: /.test(String(report.aria || '')), String(report.aria));
  check('the ignored finding leaves the list', !report.error && report.after === report.before - 1,
    JSON.stringify({ before: report.before, after: report.after }));
  check('the passive finding is the one that left',
    report.afterKinds && report.afterKinds.indexOf('passive') < 0 && report.afterKinds.indexOf('long') >= 0,
    JSON.stringify(report.afterKinds));
  check('the row is gone from the report', report.rows === report.after, JSON.stringify(report));
  check('the status line counts the remaining findings',
    report.status === report.after + ' style issues' || (report.after === 1 && report.status === '1 style issue'),
    String(report.status));
  check('the report offers to restore the ignored wording', report.restoreShown === true,
    JSON.stringify(report.restoreShown));

  const later = await p.evaluate(async () => {
    const plugin = window.ed.getPlugin('style-check');
    const list = await plugin.checkAll();
    const again = await plugin.check();
    return {
      all: list.map((f) => f.kind),
      rerun: again.map((f) => f.kind)
    };
  });
  check('Check all does not bring an ignored wording back',
    later.all.indexOf('passive') < 0 && later.rerun.indexOf('passive') < 0,
    JSON.stringify(later));

  const restored = await p.evaluate(() => {
    const plugin = window.ed.getPlugin('style-check');
    const count = plugin.clearIgnores();
    return { count, kinds: plugin.issues().map((f) => f.kind) };
  });
  check('Restore ignored reports how many wordings came back', restored.count === 1,
    JSON.stringify(restored));
  check('the passive finding is back after the restore',
    restored.kinds.indexOf('passive') >= 0, JSON.stringify(restored.kinds));

  // The Ignore button is also on a finding from another plugin.
  const foreign = await p.evaluate(async () => {
    const plugin = window.ed.getPlugin('style-check');
    const list = await plugin.check();
    const i = list.findIndex((f) => f.kind === 'long');
    const before = list.length;
    return { ok: plugin.ignore(i), before, after: plugin.issues().length };
  });
  check('the API ignores a finding by its index',
    foreign.ok === true && foreign.after === foreign.before - 1, JSON.stringify(foreign));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' style ignore checks pass');
process.exit(ok === total ? 0 : 1);
