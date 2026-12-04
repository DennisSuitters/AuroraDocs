import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.route('**/img/small.gif', r => r.fulfill({ status: 200, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64') }));
await p.route('**/img/big.bin', r => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.alloc(30000, 65) }));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
const result = await p.evaluate(async () => {
  const origin = location.origin;
  const host = document.createElement('div'); document.body.appendChild(host);
  const ed = await AuroraDocs.create(host, { lang: 'en', toolbar: 'top', plugins: ['office-paste'], officePaste: { threshold: 1000 } });
  // Put the caret in the editor, then deliver a Word-style paste through its paste pipeline.
  const body = ed.root.querySelector('[contenteditable]');
  body.focus();
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><body><p class="MsoNormal">Report</p><img src="${origin}/img/small.gif"><img src="${origin}/img/big.bin"></body></html>`;
  const dt = new DataTransfer(); dt.setData('text/html', html); dt.setData('text/plain', 'Report');
  body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  await new Promise(r => setTimeout(r, 400));
  const dlg = document.querySelector('dialog[open]');
  if (!dlg) return { error: 'no options dialog opened' };
  // Press the dialog's Insert button.
  const insert = [...dlg.querySelectorAll('button')].find(x => /insert/i.test(x.textContent));
  insert.click();
  await new Promise(r => setTimeout(r, 800));
  const imgs = [...body.querySelectorAll('img')].map(i => i.getAttribute('src') || '');
  return { imgs: imgs.map(s => s.startsWith('data:') ? 'DATA ' + s.length : 'REF ' + s.slice(-20)) };
});
console.log(JSON.stringify(result));
console.log('errors:', errs);
await b.close();
