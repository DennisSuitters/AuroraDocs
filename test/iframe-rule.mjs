import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.sanitize, null, { timeout: 15000 });
const cases = [
  ['approved YouTube embed', '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" width="560" height="315" title="x" allowfullscreen></iframe>', true],
  ['youtube.com (not the no-cookie host)', '<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>', false],
  ['wrong host lookalike', '<iframe src="https://www.youtube-nocookie.com.evil.example/embed/dQw4w9WgXcQ"></iframe>', false],
  ['ID too short', '<iframe src="https://www.youtube-nocookie.com/embed/abc"></iframe>', false],
  ['extra query text', '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1"></iframe>', false],
  ['javascript src', '<iframe src="javascript:alert(1)"></iframe>', false],
  ['srcdoc attack', '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" srcdoc="<script>alert(1)</script>"></iframe>', true],
  ['generic iframe', '<iframe src="https://example.com/page"></iframe>', false],
];
const out = await p.evaluate((cases) => cases.map(([name, html]) => {
  const clean = window.AuroraDocs.sanitize(html, {});
  const kept = /<iframe/.test(clean);
  const hasSrcdoc = /srcdoc/.test(clean);
  return { name, kept, hasSrcdoc, clean: clean.slice(0, 160) };
}), cases);
let ok = 0;
out.forEach((r, i) => {
  const want = cases[i][2];
  const pass = r.kept === want && !r.hasSrcdoc;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + r.name + '  kept=' + r.kept + (r.hasSrcdoc ? '  SRCDOC LEFT IN' : ''));
});
console.log(ok + '/' + cases.length + ' iframe cases pass');
await b.close();
process.exit(ok === cases.length ? 0 : 1);
