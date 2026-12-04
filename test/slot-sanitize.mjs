import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.sanitize, null, { timeout: 10000 });
const out = await p.evaluate(() => ({
  slot: window.AuroraDocs.sanitize('<img src="https://example.com/a.jpg" alt="Hero" data-aurora-slot="hero">'),
  handler: window.AuroraDocs.sanitize('<img src="https://example.com/a.jpg" data-aurora-slot="hero" onerror="alert(1)">'),
  badSrc: window.AuroraDocs.sanitize('<img src="javascript:alert(1)" data-aurora-slot="hero">'),
}));
console.log(JSON.stringify(out, null, 1));
const slotKept = /data-aurora-slot="hero"/.test(out.slot);
const handlerGone = !/onerror/i.test(out.handler) && /data-aurora-slot/.test(out.handler);
const badSrcGone = !/javascript:/i.test(out.badSrc);
console.log(slotKept ? 'PASS slot marker kept on an image' : 'FAIL slot marker');
console.log(handlerGone ? 'PASS event handler still stripped from a slot image' : 'FAIL handler');
console.log(badSrcGone ? 'PASS javascript: source still removed' : 'FAIL source');
const pass = slotKept && handlerGone && badSrcGone;
await b.close(); process.exit(pass ? 0 : 1);
