// One warning per failed language file, and clearLanguageCache() fetches it again.
//
// Several editors asking for the same missing file share one request and now also share one
// warning instead of logging once per editor. Clearing the cache resets both the file and the
// warning, so a host that swaps its language files can pick the new ones up.
//
//   node test/lang-cache.mjs        (with AD_BASE from test/run-all.sh)
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
const errs = [];
const warnings = [];
const requests = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('console', (m) => { if (m.type() === 'warning' && /could not load/.test(m.text())) warnings.push(m.text()); });
p.on('request', (r) => { if (/\/lang\/zz\.json$/.test(r.url())) requests.push(r.url()); });

await p.goto(BASE + '/index.html', { waitUntil: 'load' });
await p.waitForFunction(() => typeof window.AuroraDocs === 'function', null, { timeout: 15000 });
await p.route('**/lang/zz.json', (route) => route.abort());

const first = await p.evaluate(async () => {
  const hosts = [];
  for (let i = 0; i < 3; i++) {
    const d = document.createElement('div');
    d.innerHTML = '<p>Fallback ' + i + '</p>';
    document.body.appendChild(d);
    hosts.push(d);
  }
  await AuroraDocs.create(hosts, { plugins: [], lang: 'zz' });
  return hosts.map((d) => AuroraDocs.get(d).t('bold'));
});
await p.waitForTimeout(150);
const warningsAfterFirst = warnings.length;
const requestsAfterFirst = requests.length;

const again = await p.evaluate(async () => {
  AuroraDocs.clearLanguageCache();
  const hosts = [];
  for (let i = 0; i < 2; i++) {
    const d = document.createElement('div');
    d.innerHTML = '<p>Again ' + i + '</p>';
    document.body.appendChild(d);
    hosts.push(d);
  }
  await AuroraDocs.create(hosts, { plugins: [], lang: 'zz' });
  return hosts.map((d) => AuroraDocs.get(d).t('bold'));
});
await p.waitForTimeout(150);

check('a missing language file falls back to English', first.every((s) => s === 'Bold'), JSON.stringify(first));
check('three editors share one warning for one missing file', warningsAfterFirst === 1, JSON.stringify(warnings));
check('three editors share one request for one missing file', requestsAfterFirst === 1, JSON.stringify(requests));
check('clearLanguageCache() makes the next editors fetch again', requests.length === 2 && again.every((s) => s === 'Bold'),
  JSON.stringify(requests) + ' ' + JSON.stringify(again));
check('the warning is logged once more after clearing', warnings.length === 2, JSON.stringify(warnings));
check('no script errors', errs.length === 0, errs.slice(0, 3).join(' | '));

await b.close();
console.log(ok + '/' + total + ' language cache checks pass');
process.exit(ok === total ? 0 : 1);
