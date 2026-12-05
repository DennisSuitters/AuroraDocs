import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForSelector('#editor-top .aurora-editable', { timeout: 15000 }); await p.waitForTimeout(50);
await p.evaluate(() => { document.querySelector('#editor-top .aurora-editable').innerHTML = '<h1>Home</h1><img src="/a.png"><p>x</p>'; });
// Open the check, then read the state while the minimum busy time is running.
await p.locator('#editor-top button[data-cmd="moreMenu"]').click(); await p.locator('.aurora-popover-item', { hasText: /SEO/ }).first().click();;
await p.waitForSelector('#editor-top .aurora-seo-busy', { timeout: 2000 });
const during = await p.evaluate(() => ({
  overlay: !!document.querySelector('#editor-top .aurora-seo-busy'),
  text: document.querySelector('#editor-top .aurora-seo-busy-text')?.textContent,
  editableEditable: document.querySelector('#editor-top .aurora-editable').getAttribute('contenteditable'),
  busyAttr: document.querySelector('#editor-top .aurora-editable').getAttribute('aria-busy')
}));
console.log('DURING:', JSON.stringify(during));
const shotDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-busy-'));
const shot = path.join(shotDir, 'seo-busy.png');
await p.screenshot({ path: shot });
console.log('SHOT:', shot);
await p.waitForSelector('#editor-top .aurora-seo-busy', { state: 'detached', timeout: 3000 });
const after = await p.evaluate(() => ({ contenteditable: document.querySelector('#editor-top .aurora-editable').getAttribute('contenteditable'), busyAttr: document.querySelector('#editor-top .aurora-editable').getAttribute('aria-busy') }));
console.log('AFTER:', JSON.stringify(after));
await b.close();
fs.rmSync(shotDir, { recursive: true, force: true });
