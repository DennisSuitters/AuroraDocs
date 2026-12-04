// Trusted Types: the editor must work on a page whose CSP forbids plain innerHTML.
// The test page is served with require-trusted-types-for 'script', so any sink that still
// assigns a string throws a TypeError and shows up as a page error or a CSP violation.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CSP = "require-trusted-types-for 'script'; trusted-types auroradocs; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'";
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

const pageFile = path.join(ROOT, '_tt-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>tt</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="host"><h1>Initial</h1><p>Start</p></div>
<script src="/js/auroradocs.js"></script>
<script src="/js/aurora-format.js"></script>
<script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-tables.js"></script>
<script src="/js/aurora-col-resize.js"></script>
<script src="/js/aurora-ui.js"></script>

<script src="/js/aurorabox.min.js"></script>
<script src="/js/aurora-modals.js"></script>
<script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script>
window.ready = AuroraDocs.create('#host', { id: 'tt', ribbon: true, iconPath: '/icons/', langPath: '/lang/' })
  .then(function (ed) { window.ed = ed; return true; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1100, height: 800 } });
const p = await ctx.newPage();
const errs = [], violations = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.exposeFunction('__ttViolation', (info) => { violations.push(info); });
// Serve the page with the enforcing header; every other request goes to the static server.
await p.route('**/_tt-test.html', async (route) => {
  await route.fulfill({ status: 200, contentType: 'text/html', headers: { 'Content-Security-Policy': CSP }, body: fs.readFileSync(pageFile, 'utf8') });
});
await p.addInitScript(() => {
  document.addEventListener('securitypolicyviolation', (e) => {
    window.__ttViolation && window.__ttViolation({ directive: e.violatedDirective, sample: e.sample });
  });
});

try {
  await p.goto(BASE + '/_tt-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);
  await p.waitForTimeout(150);

  const work = await p.evaluate(async () => {
    const trusted = typeof TrustedHTML === 'function' ? AuroraDocs.html('<b>x</b>') instanceof TrustedHTML : null;
    window.ed.setHTML('<h2>Typed</h2><p>Body <strong>bold</strong></p><table><tbody><tr><td>cell</td></tr></tbody></table>');
    window.ed.insertHTML('<p>Inserted</p>');
    // Paths that render chrome: icons, ribbon tabs, a modal and the command palette.
    window.ed.openRibbonCustomize && window.ed.openRibbonCustomize();
    window.ed.closeModals();
    window.ed.openCommandPalette && window.ed.openCommandPalette();
    window.ed._closePopover && window.ed._closePopover();
    window.ed.openModal('about');
    window.ed.closeModals();
    await new Promise((r) => setTimeout(r, 120));
    return {
      trusted,
      html: window.ed.getHTML(),
      icons: document.querySelectorAll('.aurora-icon svg').length,
      ribbonTabs: document.querySelectorAll('.aurora-ribbon-tab').length,
      text: window.ed.editable.textContent
    };
  });
  check('AuroraDocs.html returns TrustedHTML under an enforcing policy', work.trusted === true, String(work.trusted));
  check('the editor builds its ribbon and icons under Trusted Types', work.ribbonTabs > 0 && work.icons > 0, JSON.stringify({ tabs: work.ribbonTabs, icons: work.icons }));
  check('content can be set and inserted', /Typed/.test(work.text) && /Inserted/.test(work.text) && /cell/.test(work.text), JSON.stringify(work.text));
  check('the sanitiser still runs on that content', !/<script/i.test(work.html), work.html.slice(0, 120));
  check('no CSP violations were reported', violations.length === 0, JSON.stringify(violations));
  check('no page errors', errs.length === 0, errs.slice(0, 3).join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} Trusted Types checks pass`);
process.exit(ok === total ? 0 : 1);
