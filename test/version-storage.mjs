// Saving a version writes the whole list to localStorage. When the storage is full the write
// throws, and the old code still showed "Version saved": the author got an error notice and a
// success notice for one click, and the version was gone after a reload. This check makes
// setItem fail at two sizes and reads what the editor said and what it kept.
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

const probeFile = path.join(ROOT, '_version-storage-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>version storage</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/dist/plugins/version-compare/aurora-version-compare.min.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host"), { plugins: ["version-compare"] })' +
  '.then(function (ed) { window.ed = ed; });</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_version-storage-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 10000 });

  const result = await p.evaluate(() => {
    const ed = window.ed;
    const plugin = ed.getPlugin('version-compare');
    if (!plugin) return { error: 'no version-compare plugin' };
    const notice = () => (ed.statusLeft ? ed.statusLeft.textContent.trim() : '');
    const stored = () => {
      const key = Object.keys(localStorage).filter((k) => k.indexOf('aurora-versions:') === 0)[0];
      return key ? localStorage.getItem(key) : null;
    };
    const orig = Storage.prototype.setItem;
    let limit = Infinity;
    Storage.prototype.setItem = function (k, v) {
      if (String(v).length > limit) throw new Error('QuotaExceededError');
      return orig.call(this, k, v);
    };
    try {
      // The first copy is long, so a room of 1000 characters holds it alone but not with a second.
      ed.setHTML('<p>' + 'word '.repeat(800) + '</p>');
      plugin.save('first');
      const firstNotice = notice();

      ed.setHTML('<p>two</p>');
      limit = 1000;
      plugin.save('second');
      const secondNotice = notice();
      const afterPrune = plugin.versions().map((v) => v.label);
      const prunedStore = stored();

      // No size fits: the new version can only stay in this session.
      limit = 0;
      plugin.save('third');
      return {
        firstNotice, secondNotice, thirdNotice: notice(), afterPrune, prunedStore,
        keptInMemory: plugin.versions().map((v) => v.label),
        finalStore: stored()
      };
    } finally {
      Storage.prototype.setItem = orig;
    }
  });
  check('the plugin is there and the first save is a normal save',
    !result.error && result.firstNotice === 'Version saved', JSON.stringify(result));

  check('a save that needs room drops the oldest copy and still reports a save',
    result.secondNotice === 'Version saved' && JSON.stringify(result.afterPrune) === JSON.stringify(['second']),
    JSON.stringify({ notice: result.secondNotice, labels: result.afterPrune }));

  check('the stored list holds only the copy that fits',
    String(result.prunedStore || '').indexOf('second') >= 0 &&
    String(result.prunedStore || '').indexOf('first') < 0, JSON.stringify(result.prunedStore));

  check('a version that cannot be stored is reported as this session only',
    String(result.thirdNotice || '').indexOf('this session only') >= 0, JSON.stringify(result.thirdNotice));
  check('it is never reported as saved', String(result.thirdNotice || '').indexOf('Version saved') < 0,
    JSON.stringify(result.thirdNotice));
  check('the version stays in memory for the session',
    JSON.stringify(result.keptInMemory) === JSON.stringify(['third', 'second']), JSON.stringify(result.keptInMemory));
  check('the failed save leaves the stored list as it was',
    String(result.finalStore || '').indexOf('third') < 0 &&
    String(result.finalStore || '').indexOf('second') >= 0, JSON.stringify(result.finalStore));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' version storage checks pass');
process.exit(ok === total ? 0 : 1);
