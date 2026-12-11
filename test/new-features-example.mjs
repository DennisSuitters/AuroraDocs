import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [], failed = [];
p.on('pageerror', e => errs.push(e.message));
p.on('requestfailed', r => failed.push(r.url()));
p.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) failed.push(r.status() + ' ' + r.url()); });
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/examples/new-features.html`, { waitUntil: 'load' });
await p.waitForFunction(() => document.querySelector('.aurora-editable') && document.querySelector('#btn-links'), null, { timeout: 15000 });
await p.waitForTimeout(400);
note('the editor starts with its toolbar', (await p.locator('.aurora-editable').count()) >= 1);
// Wait for the log to answer instead of a fixed pause: under a full parallel gate the link and
// accessibility checks can take longer than 350 ms, and a short pause made this check flaky.
const btn = async (id) => {
  const before = await p.textContent('#log');
  await p.click('#' + id);
  await p.waitForFunction((prev) => document.getElementById('log').textContent !== prev, before,
    { timeout: 10000 }).catch(() => {});
  return p.textContent('#log');
};
note('Check links reports a result', /Links: \d+ ok/.test(await btn('btn-links')));
note('Accessibility check reports a result', /Accessibility: \d+ error/.test(await btn('btn-a11y')));
note('Clear check marks clears', /Marks cleared/.test(await btn('btn-clear-marks')));
note('Footnote adds one', /Footnote added/.test(await btn('btn-fn')));
const notes = await btn('btn-notes');
note('footnotes.notes() returns the note', /Stated in the Q3 plan/.test(notes), notes.slice(0, 80));
note('Right to left sets the block', /right to left/.test(await btn('btn-rtl')));
note('the block direction is stored', await p.evaluate(() => !!document.querySelector('.aurora-editable [dir="rtl"]')));
note('Left to right sets it back', /left to right/.test(await btn('btn-ltr')));
// Mention endpoint: typing after @ queries the server (static file here).
await p.click('.aurora-editable'); await p.keyboard.press('End'); await p.keyboard.type(' @ad', { delay: 30 });
await p.waitForTimeout(500);
const opts = await p.locator('.aurora-mention-list [role="option"]').allTextContents();
note('typing @ad shows a suggestion from the endpoint', opts.some(x => /Ada/.test(x)), JSON.stringify(opts));
note('no page errors', errs.length === 0, errs.join(' | '));
note('no failed requests', failed.length === 0, failed.join(' | '));
console.log(ok ? 'PASS new features example' : 'FAIL new features example');
await b.close(); process.exit(ok ? 0 : 1);
