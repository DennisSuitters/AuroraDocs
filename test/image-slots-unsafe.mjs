import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top._imageSlots, null, { timeout: 15000 });
const SAFE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
await p.evaluate((safe) => { const e = window.auroraEditors.top; e.setHTML('<figure><img data-aurora-slot="hero" src="' + safe + '" alt=""></figure>'); e.focus(); e._setDirty(false); }, SAFE);
// Stub the picker's pick to return a script URL, then run the same pick path.
const result = await p.evaluate(async () => {
  const e = window.auroraEditors.top;
  const origOpen = e.openFileManager;
  e.openFileManager = function (opts) { opts.onPick('javascript:alert(1)'); };
  const url = await e.pickImageSlot('hero');
  e.openFileManager = origOpen;
  const img = e.editable.querySelector('img[data-aurora-slot="hero"]');
  return { returned: url, src: img.getAttribute('src'), dirty: e._dirty, html: e.getHTML() };
});
console.log(JSON.stringify({ returned: result.returned, src: result.src.slice(0, 40), dirty: result.dirty }));
note('a refused pick resolves to null, not the unsafe URL', result.returned === null, String(result.returned));
note('a script URL is not applied to the image', result.src === SAFE, result.src.slice(0, 40));
note('the editor is not marked changed by a refused pick', result.dirty === false);
note('no script URL reaches the saved HTML', !/javascript:/i.test(result.html));
note('the slot marker is still there', /data-aurora-slot="hero"/.test(result.html));
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS image slot refuses unsafe URLs' : 'FAIL image slot refuses unsafe URLs');
await b.close(); process.exit(ok ? 0 : 1);
