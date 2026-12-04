// adapters/auto.js mounts every [data-aurora-docs] element on load, with per-host JSON options.
//
// The page is written here rather than kept as a file: the adapter is the subject, and the markup
// it looks for is three lines. A host with an unreadable data-aurora-options still mounts with the
// defaults, and a second init() reuses the editors instead of building a second set.
//
//   node test/auto-init.mjs        (with AD_BASE from test/run-all.sh)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

const pageFile = path.join(ROOT, '_auto-init.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>auto mount</title><link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>
<div data-aurora-docs id="auto-one" data-draft-id="auto-one"><p>One</p></div>
<div data-aurora-docs id="auto-two" data-aurora-options='{"theme":"dark"}'
     data-draft-id="auto-two"><p>Two</p></div>
<div data-aurora-docs id="auto-three" data-aurora-options='{oops}'><p>Three</p></div>
<script src="/dist/auroradocs.js"></script>
<script src="/adapters/auto.js"></script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1100, height: 800 } });
const errs = [];
const warns = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('console', (m) => { if (m.type() === 'warning') warns.push(m.text()); });

const res = await (async () => {
  try {
    await p.goto(BASE + '/_auto-init.html', { waitUntil: 'load' });
    return await p.evaluate(async () => {
      const out = {};
      const mounted = await window.AuroraAuto.ready;
      out.count = mounted.length;
      out.ids = mounted.map((ed) => ed.container.id);
      out.allRegistered = window.AuroraDocs.instances().length;
      const two = document.querySelector('#auto-two .aurora');
      out.dark = !!two && two.classList.contains('aurora-theme-dark');
      out.thirdDefault = !document.querySelector('#auto-three .aurora').classList.contains('aurora-theme-dark');
      // A second call reuses what is mounted: no editor is built twice.
      const again = await window.AuroraAuto.init();
      out.again = { count: again.length, sameFirst: again[0] === mounted[0],
        instances: window.AuroraDocs.instances().length };
      // After destroying them, init() mounts the markup again.
      window.AuroraDocs.destroyAll();
      const rebuilt = await window.AuroraAuto.init();
      out.rebuilt = { count: rebuilt.length, roots: document.querySelectorAll('.aurora').length };
      return out;
    });
  } finally {
    try { fs.unlinkSync(pageFile); } catch (e) {}
  }
})();

check('every marked element gets an editor', res.count === 3, JSON.stringify(res.ids));
check('the editors are in document order', res.ids.join(',') === 'auto-one,auto-two,auto-three', JSON.stringify(res.ids));
check('AuroraAuto.ready resolves with the automatic mount', res.allRegistered === 3, String(res.allRegistered));
check('data-aurora-options is applied to its element', res.dark === true, String(res.dark));
check('an element without options keeps the defaults', res.thirdDefault === true, String(res.thirdDefault));
check('a second init() reuses the editors', res.again.count === 3 && res.again.sameFirst === true
  && res.again.instances === 3, JSON.stringify(res.again));
check('init() mounts the markup again after destroyAll()', res.rebuilt.count === 3 && res.rebuilt.roots === 3,
  JSON.stringify(res.rebuilt));
check('an unreadable data-aurora-options is reported once',
  warns.filter((w) => /data-aurora-options/.test(w)).length === 1,
  JSON.stringify(warns.filter((w) => /data-aurora-options/.test(w))));
check('no script errors', errs.length === 0, errs.slice(0, 3).join(' | '));

await b.close();
console.log(ok + '/' + total + ' auto-mount checks pass');
process.exit(ok === total ? 0 : 1);
