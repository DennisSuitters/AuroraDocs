// Two saved copies can be compared with each other: the compare dialog has a From and a To
// select, each listing every saved copy plus the text as it is now, and the diff follows them.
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

const probeFile = path.join(ROOT, '_version-compare-two-test.html');
const scripts = ['auroradocs.js', 'aurora-diff.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>version compare two</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"><p>Start</p></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script>try { window.localStorage.clear(); } catch (e) {}</script>' +
  '<script src="/plugins/version-compare/aurora-version-compare.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host"), { plugins: ["version-compare"] })' +
  '.then(function (ed) { window.ed = ed; });</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_version-compare-two-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 10000 });

  // Two copies that differ by one word.
  const saved = await p.evaluate(async () => {
    const ed = window.ed;
    const plugin = ed.getPlugin('version-compare');
    ed.setHTML('<p>alpha beta</p>');
    await new Promise((r) => setTimeout(r, 60));
    const first = plugin.save('First');
    ed.setHTML('<p>alpha beta gamma</p>');
    await new Promise((r) => setTimeout(r, 60));
    const second = plugin.save('Second');
    return {
      first: first.id, second: second.id,
      labels: plugin.versions().map((v) => v.label),
      same: plugin.diff('current', 'current'),
      forward: plugin.diff(first.id, second.id),
      backward: plugin.diff(second.id, first.id),
      missing: plugin.diff(first.id, 'nope')
    };
  });
  check('both copies are saved', saved.labels.join('|') === 'Second|First', JSON.stringify(saved.labels));
  check('the text now is the same as itself', saved.same && !saved.same.added && !saved.same.removed,
    JSON.stringify(saved.same));
  check('the older to the newer diff has an addition', saved.forward && saved.forward.added,
    JSON.stringify(saved.forward && saved.forward.added));
  check('the newer to the older diff has a removal', saved.backward && saved.backward.removed,
    JSON.stringify(saved.backward && saved.backward.removed));
  check('an unknown id has no diff', saved.missing === null, String(saved.missing));

  // The dialog lists both copies and the text now in each picker.
  const dialog = await p.evaluate(async () => {
    window.ed.getPlugin('version-compare').compare();
    await new Promise((r) => setTimeout(r, 300));
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog opened' };
    const picks = [...dlg.querySelectorAll('select')];
    if (picks.length !== 2) return { error: 'expected two selects, found ' + picks.length };
    const values = (select) => [...select.options].map((o) => o.value);
    const out = {
      count: picks.length,
      fromValues: values(picks[0]),
      toValues: values(picks[1]),
      fromDefault: picks[0].value,
      toDefault: picks[1].value,
      currentLabel: ([...picks[0].options].find((o) => o.value === 'current') || {}).textContent
    };
    return out;
  });
  check('the dialog has a From and a To picker', !dialog.error && dialog.count === 2, JSON.stringify(dialog));
  check('each picker lists both copies and the text now',
    !dialog.error && dialog.fromValues.length === 3 && dialog.fromValues.indexOf('current') >= 0 &&
    dialog.toValues.length === 3, JSON.stringify(dialog.fromValues) + ' / ' + JSON.stringify(dialog.toValues));
  check('the newest copy is compared with the text now by default',
    dialog.fromDefault === saved.second && dialog.toDefault === 'current',
    dialog.fromDefault + ' / ' + dialog.toDefault);
  check('the last choice names the text now', dialog.currentLabel === 'Current text', String(dialog.currentLabel));

  // Picking one copy and then the other shows their difference, not the difference to the page.
  const picked = await p.evaluate(async (ids) => {
    const dlg = document.querySelector('dialog[open]');
    const picks = [...dlg.querySelectorAll('select')];
    picks[0].value = ids.first;
    picks[0].dispatchEvent(new Event('change', { bubbles: true }));
    picks[1].value = ids.second;
    picks[1].dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 120));
    const box = dlg.querySelector('.ad-vc-diff');
    const added = box.querySelector('.ad-diff-add');
    const title = box.querySelector('.ad-vc-title');
    return {
      added: added ? added.textContent.trim() : '',
      removed: box.querySelectorAll('.ad-diff-del').length,
      title: title ? title.textContent : ''
    };
  }, saved);
  check('the chosen difference shows the added word', /gamma/.test(picked.added), picked.added);
  check('the chosen difference shows no removal', picked.removed === 0, String(picked.removed));
  check('the difference names both choices', /First/.test(picked.title) && /Second/.test(picked.title), picked.title);

  // The other direction marks the word as removed.
  const reverse = await p.evaluate(async (ids) => {
    const dlg = document.querySelector('dialog[open]');
    const picks = [...dlg.querySelectorAll('select')];
    picks[0].value = ids.second;
    picks[0].dispatchEvent(new Event('change', { bubbles: true }));
    picks[1].value = ids.first;
    picks[1].dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 120));
    const box = dlg.querySelector('.ad-vc-diff');
    const gone = box.querySelector('.ad-diff-del');
    return gone ? gone.textContent.trim() : '';
  }, saved);
  check('the reverse difference marks the word as removed', /gamma/.test(reverse), reverse);

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' version compare checks pass');
process.exit(ok === total ? 0 : 1);
