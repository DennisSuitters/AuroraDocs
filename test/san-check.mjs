import { openStandalone } from './lib/browser.mjs';

const opened = await openStandalone('/index.html');
const p = opened.page;
let exitCode = 0;
try {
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
  exitCode = ok ? 0 : 1;
} finally {
  await opened.close();
}
process.exit(exitCode);
