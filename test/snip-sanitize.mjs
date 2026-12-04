import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.sanitize, null, { timeout: 10000 });
const out = await p.evaluate(() => {
  const cfg = { addTags: ['slider', 'item', 'author'], addAttrs: { slider: ['data-speed'], div: ['data-aurora-snippet', 'contenteditable'] } };
  return {
    wrapper: window.AuroraDocs.sanitize('<div data-aurora-snippet="card" contenteditable="false" class="card"><p>x</p></div>', cfg),
    handler: window.AuroraDocs.sanitize('<slider data-speed="3" onclick="alert(1)">S</slider>', cfg),
    plainDiv: window.AuroraDocs.sanitize('<div class="card" id="c1">x</div>', cfg),
  };
});
console.log(JSON.stringify(out, null, 1));
const wrapperOk = /data-aurora-snippet="card"/.test(out.wrapper) && /contenteditable="false"/.test(out.wrapper) && /class="card"/.test(out.wrapper);
const handlerOk = !/onclick/i.test(out.handler) && /<slider/.test(out.handler);
const globalOk = /class="card"/.test(out.plainDiv) && /id="c1"/.test(out.plainDiv);
console.log(wrapperOk ? 'PASS wrapper keeps its marker and contenteditable' : 'FAIL wrapper');
console.log(handlerOk ? 'PASS event handler stripped, CMS tag kept' : 'FAIL handler');
console.log(globalOk ? 'PASS global attributes (class, id) still kept' : 'FAIL globals');
const pass = wrapperOk && handlerOk && globalOk;
await b.close(); process.exit(pass ? 0 : 1);
