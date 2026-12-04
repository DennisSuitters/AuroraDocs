import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });
// Dispatch a paste with HTML and text, the way a browser does, after an optional Ctrl+Shift+V keydown.
const paste = (withPlainKey) => p.evaluate((plainKey) => {
  const e = window.auroraEditors.top; e.setHTML('<p></p>'); e.focus();
  const r = document.createRange(); r.selectNodeContents(e.editable.querySelector('p')); r.collapse(true);
  e._setSelectionRange && e._setSelectionRange(r);
  if (plainKey) e.editable.dispatchEvent(new KeyboardEvent('keydown', { key: 'V', ctrlKey: true, shiftKey: true, bubbles: true }));
  const dt = new DataTransfer();
  dt.setData('text/html', '<p><b>Bold</b> and <a href="https://example.com">link</a></p>');
  dt.setData('text/plain', 'Bold and link');
  e.editable.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  return e.getHTML();
}, withPlainKey);
const plainHTML = await paste(true);
note('Ctrl+Shift+V pastes the text only, with no bold or link', /Bold and link/.test(plainHTML) && !/<b>|<a /.test(plainHTML), plainHTML);
const normalHTML = await paste(false);
note('a normal paste still keeps the formatting', /<b>Bold<\/b>/.test(normalHTML) && /<a /.test(normalHTML), normalHTML);
// The flag must not stick: after the plain paste, the next normal paste keeps HTML.
await paste(true);
const afterPlain = await paste(false);
note('the plain flag does not leak to the next normal paste', /<b>Bold<\/b>/.test(afterPlain), afterPlain);
// The character limit still applies to a plain paste, when the limit plugin is on.
const limitOn = await p.evaluate(() => !!window.auroraEditors.top.getPlugin('limit'));
if (limitOn) {
  const limited = await p.evaluate(() => {
    const e = window.auroraEditors.top; e.setHTML('<p></p>'); e.focus();
    const big = 'x'.repeat(6000);
    e.editable.dispatchEvent(new KeyboardEvent('keydown', { key: 'V', ctrlKey: true, shiftKey: true, bubbles: true }));
    const dt = new DataTransfer(); dt.setData('text/plain', big);
    e.editable.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    return e.getText().length;
  });
  note('the character limit refuses an over-long plain paste in full (nothing inserted)', limited === 0, 'length=' + limited);
} else { console.log('SKIP  character limit not enabled in the demo'); }
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS plain-text paste' : 'FAIL plain-text paste');
await b.close(); process.exit(ok ? 0 : 1);
