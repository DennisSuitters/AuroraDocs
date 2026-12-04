import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [], failed = [];
p.on('pageerror', e => errs.push(e.message));
p.on('requestfailed', r => failed.push(r.url()));
p.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) failed.push(r.status() + ' ' + r.url()); });
await p.goto(`${BASE}/examples/seo.html`, { waitUntil: 'load' });
await p.waitForFunction(() => document.querySelector('#log').textContent.startsWith('Ready'), null, { timeout: 30000 });
let ok = true; const note = (name, pass, extra='') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + name + (extra ? '  ' + extra : '')); };
// run() shows marks and reports findings
await p.locator('#run').click();
await p.waitForFunction(() => /run\(\) resolved/.test(document.querySelector('#log').textContent), null, { timeout: 15000 });
const marks = await p.evaluate(() => document.querySelectorAll('#editor [class*="seo"]').length);
note('run() resolves and marks the content', marks > 0, 'marks=' + marks);
// visible() reports the state, then setVisible(false) hides marks
await p.locator('#visible').click();
note('visible() reports true after run', (await p.textContent('#log')).includes('true'));
await p.locator('#clear').click();
note('clear() removes marks', (await p.evaluate(() => document.querySelectorAll('#editor [class*="seo"]').length)) === 0);
note('no page errors', errs.length === 0, errs.join(' | '));
note('no failed requests (other than favicon)', failed.length === 0, failed.join(' | '));
console.log(ok ? 'PASS seo example page' : 'FAIL seo example page');
await b.close(); process.exit(ok ? 0 : 1);
