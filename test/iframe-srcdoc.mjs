import { openStandalone } from './lib/browser.mjs';

const opened = await openStandalone('/index.html');
const p = opened.page;
let exitCode = 0;
try {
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
  exitCode = ok ? 0 : 1;
} finally {
  await opened.close();
}
process.exit(exitCode);
