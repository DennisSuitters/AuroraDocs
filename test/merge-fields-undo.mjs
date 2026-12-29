// A merge fill rewrites the text nodes that hold the {{placeholders}}. The editor can only put
// them back if the fill took a history snapshot first. Without one, Undo steps past the fill and
// lands on the content from before the document was loaded, so the author loses the text.
// This check fills two fields and presses Undo once.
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

const probeFile = path.join(ROOT, '_merge-undo-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>merge undo</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/dist/plugins/merge-fields/aurora-merge-fields.min.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host"), { plugins: ["merge-fields"] })' +
  '.then(function (ed) { window.ed = ed; });</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_merge-undo-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 10000 });

  const result = await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<p>Hello {{first_name}}, order {{order_id}} is ready.</p>');
    const plugin = ed.getPlugin('merge-fields');
    if (!plugin) return { error: 'no merge-fields plugin' };
    const before = ed.getText();
    const stats = plugin.fill({ first_name: 'Ada', order_id: 'A-1042' });
    const after = ed.getText();
    ed.undo();
    return { before, stats, after, undone: ed.getText() };
  });
  check('the document starts with two placeholders', !result.error &&
    result.before.indexOf('{{first_name}}') >= 0 && result.before.indexOf('{{order_id}}') >= 0,
    JSON.stringify(result));

  check('the fill reports two values and no missing field',
    result.stats && result.stats.filled === 2 && result.stats.missing === 0, JSON.stringify(result.stats));
  check('the fill writes both values and leaves no placeholder',
    String(result.after || '').indexOf('Ada') >= 0 && String(result.after || '').indexOf('A-1042') >= 0 &&
    String(result.after || '').indexOf('{{') < 0, JSON.stringify(result.after));

  check('one undo brings both placeholders back',
    String(result.undone || '').indexOf('{{first_name}}') >= 0 &&
    String(result.undone || '').indexOf('{{order_id}}') >= 0, JSON.stringify(result.undone));
  check('the undone text no longer holds the filled values',
    String(result.undone || '').indexOf('Ada') < 0 && String(result.undone || '').indexOf('A-1042') < 0,
    JSON.stringify(result.undone));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' merge undo checks pass');
process.exit(ok === total ? 0 : 1);
