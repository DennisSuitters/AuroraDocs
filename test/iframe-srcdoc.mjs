import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.sanitize, null, { timeout: 15000 });
const r = await p.evaluate(() => {
  const html = '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" srcdoc="<script>alert(1)</script>" onload="x()" sandbox="allow-scripts"></iframe>';
  const out = window.AuroraDocs.sanitize(html, {});
  const d = document.createElement('div'); d.innerHTML = out;
  const f = d.querySelector('iframe');
  return { hasFrame: !!f, srcdoc: f && f.hasAttribute('srcdoc'), onload: f && f.hasAttribute('onload'), sandbox: f && f.hasAttribute('sandbox'), src: f && f.getAttribute('src'), out };
});
const ok = r.hasFrame && !r.srcdoc && !r.onload && !r.sandbox && r.src === 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ';
console.log(JSON.stringify({ hasFrame: r.hasFrame, srcdocRemoved: !r.srcdoc, onloadRemoved: !r.onload, sandboxRemoved: !r.sandbox, srcExact: r.src }));
console.log(ok ? 'PASS srcdoc, onload and sandbox are removed; src is exact' : 'FAIL');
await b.close();
process.exit(ok ? 0 : 1);
