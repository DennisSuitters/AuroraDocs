import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
const r = await p.evaluate(() => {
  const s = (h) => { const d = document.createElement('div'); d.innerHTML = window.auroraEditors.top.sanitize(h, {}); return d; };
  const img = s('<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="" data-decorative="true">').querySelector('img');
  const p = s('<p data-decorative="true">x</p>').querySelector('p');
  const inj = s('<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="" data-decorative="x&quot; onerror=&quot;alert(1)&quot;">').querySelector('img');
  return {
    keepsFlagOnImg: !!img && img.getAttribute('data-decorative') === 'true',
    dropsFlagOnP: !!p && !p.hasAttribute('data-decorative'),
    noRealOnerror: !!inj && !inj.hasAttribute('onerror'),
    injectedValueIsInert: !!inj && inj.getAttribute('data-decorative') === 'x" onerror="alert(1)"'
  };
});
console.log(JSON.stringify(r, null, 1));
const ok = Object.values(r).every(Boolean);
console.log(ok ? 'PASS sanitiser: flag kept on img, dropped elsewhere, no real onerror' : 'FAIL sanitiser check');
await b.close(); process.exit(ok ? 0 : 1);
