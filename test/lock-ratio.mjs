import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
p.on('pageerror', e => errors.push(e.message));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });
// Open the image dialog through the public API.
await p.evaluate(() => window.auroraEditors.top.openModal('image'));
await p.waitForSelector('dialog[open] input[type=number]', { timeout: 5000 });
// Give the preview a known-shape image: 400x200 (ratio 2:1).
await p.evaluate(() => {
  const src = document.querySelector('dialog[open] input[type=text]');
  src.value = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="#2563eb"/></svg>');
  src.dispatchEvent(new Event('input', { bubbles: true }));
});
await p.waitForFunction(() => { const im = document.querySelector('dialog[open] img'); return im && im.naturalWidth === 400; }, null, { timeout: 5000 });
const nums = p.locator('dialog[open] input[type=number]');
const lock = p.locator('dialog[open] input[type=checkbox]').first();
const lockOn = await lock.isChecked();
await nums.nth(0).fill('300');
await nums.nth(0).dispatchEvent('input');
const hWhenLocked = await nums.nth(1).inputValue();
// Switch the lock off, then width should leave height alone.
await lock.uncheck();
await nums.nth(0).fill('500');
await nums.nth(0).dispatchEvent('input');
const hWhenUnlocked = await nums.nth(1).inputValue();
console.log(JSON.stringify({ lockStartsOn: lockOn, widthTo300_height: hWhenLocked, expectHeight: '150', widthTo500_heightAfterUnlock: hWhenUnlocked, expectUnchanged: '150' }));
console.log('pageErrors:', errors.length ? errors.join(' | ') : 'none');
await b.close();
