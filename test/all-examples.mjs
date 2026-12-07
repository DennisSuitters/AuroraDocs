import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const pages = ['index.html','examples/cms-form-styles.html','examples/csp.html','examples/dialog-engine.html','examples/dialog-transitions.html','examples/fm-dialog.html','examples/fm-embed.html','examples/google-fonts.html','examples/new-plugins.html','examples/office-paste.html','examples/revisions-server.html','examples/seo.html'];
// Known sandbox limits, not defects: Chromium does not trust the sandbox proxy's certificate
// for Google Fonts (curl does), and the Python test server cannot run PHP (returns 501 for POST).
// The fm pages use the real AuroraFM, whose fm.php backend is not part of this project: the
// manager's own config request 404s there by design (the page shows the manager's error state).
const KNOWN = [/fonts\.googleapis\.com/, /fonts\.gstatic\.com/, /revisions\/index\.php/, /fm\.php/];
const isKnown = (msg) => KNOWN.some(r => r.test(msg));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
let bad = 0;
for (const pg of pages) {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [], failed = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) failed.push(r.status() + ' ' + r.url()); });
  p.on('requestfailed', r => { if (!/favicon/.test(r.url())) failed.push('FAILED ' + r.url()); });
  const res = await p.goto(`${BASE}/` + pg, { waitUntil: 'load' });
  await p.waitForTimeout(1500);
  const real = failed.filter(f => !isKnown(f));
  const ok = res && res.status() === 200 && errs.length === 0 && real.length === 0;
  if (!ok) bad++;
  const note = failed.length - real.length;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + pg.padEnd(34) + ' http=' + (res && res.status()) + ' errors=' + errs.length + ' real-failures=' + real.length + (note ? ' (known sandbox limits: ' + note + ')' : '') + (real.length ? ' ' + real[0].slice(0,100) : ''));
  await p.close();
}
console.log(bad === 0 ? 'PASS all example pages load clean (known sandbox limits excluded)' : 'FAIL ' + bad + ' page(s)');
await b.close(); process.exit(bad ? 1 : 0);
