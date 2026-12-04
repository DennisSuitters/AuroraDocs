// Pasting a screenshot or an image copied from the file system arrives as a file, not as markup.
// The editor used to read only text/html and text/plain, so that paste did nothing.
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1100, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
let ok = true;
const note = (name, pass, detail = '') => {
  if (!pass) ok = false;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + detail : ''));
};

await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });

const pasted = await p.evaluate(async () => {
  const ed = window.auroraEditors.top;
  ed.setHTML('<p>Before</p>');
  ed.focus();
  const p = ed.editable.querySelector('p');
  const r = document.createRange();
  r.selectNodeContents(p);
  r.collapse(false);
  ed._setSelectionRange && ed._setSelectionRange(r);
  // A 1x1 PNG is enough: the check is the file path, not the pixels.
  const bytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
  const file = new File([bytes], 'screenshot.png', { type: 'image/png' });
  const dt = new DataTransfer();
  dt.items.add(file);
  ed.editable.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  await new Promise((r2) => setTimeout(r2, 150));
  const img = ed.editable.querySelector('img');
  return {
    inserted: !!img,
    alt: img && img.getAttribute('alt'),
    dataUrl: !!(img && /^data:image\/png/.test(img.getAttribute('src') || '')),
    textStillThere: /Before/.test(ed.getText()),
    html: ed.getHTML()
  };
});
note('pasting an image file inserts a picture', pasted.inserted && pasted.dataUrl, pasted.html);
note('the pasted picture takes the file name as alt text', pasted.alt === 'screenshot.png', String(pasted.alt));
note('the existing text is kept', pasted.textStillThere, pasted.html);

const textPaste = await p.evaluate(async () => {
  const ed = window.auroraEditors.top;
  ed.setHTML('<p>Start</p>');
  ed.focus();
  const p = ed.editable.querySelector('p');
  const r = document.createRange();
  r.selectNodeContents(p);
  r.collapse(false);
  ed._setSelectionRange && ed._setSelectionRange(r);
  const dt = new DataTransfer();
  dt.setData('text/plain', ' pasted text');
  ed.editable.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  await new Promise((r2) => setTimeout(r2, 30));
  return { text: ed.getText(), imgs: ed.editable.querySelectorAll('img').length };
});
note('a text paste still inserts text and no picture', /Start pasted text/.test(textPaste.text) && textPaste.imgs === 0, JSON.stringify(textPaste));
note('no page errors', errs.length === 0, errs.join(' | '));

console.log(ok ? 'PASS paste-image' : 'FAIL paste-image');
await b.close();
process.exit(ok ? 0 : 1);
