import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };

// Set up four images: no alt, a file-name alt, a good alt, and an explicitly decorative one.
await p.evaluate(() => { const ed = window.auroraEditors.top; ed.setHTML(
  '<p>Intro</p>' +
  '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">' +
  '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="IMG_2041.jpg">' +
  '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="A red bicycle leaning on a fence">' +
  '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="" data-decorative="true">'); });
await p.waitForTimeout(300);
const api = () => p.evaluate(() => window.auroraEditors.top.checkAltText().length);
note('images needing text are flagged (no alt and file-name alt, not good or decorative)', (await api()) === 2, 'flagged=' + (await api()));
note('a prompt appears for each flagged image', (await p.locator('[data-aurora-alt-prompt]').count()) === 2);

// Describe the first image: its alt is set and its prompt disappears.
await p.locator('[data-aurora-alt-prompt] input').first().fill('A bakery window at dawn');
await p.locator('[data-aurora-alt-prompt] button').first().click();
await p.waitForTimeout(150);
const firstAlt = await p.evaluate(() => window.auroraEditors.top.editable.querySelectorAll('img')[0].getAttribute('alt'));
note('typing a description sets alt text', firstAlt === 'A bakery window at dawn', 'alt=' + firstAlt);
note('the prompt for that image is removed', (await p.locator('[data-aurora-alt-prompt]').count()) === 1);

// Mark the second image decorative: empty alt, flagged no more.
await p.locator('[data-aurora-alt-prompt] button', { hasText: 'Decorative' }).first().click();
await p.waitForTimeout(150);
const secondAlt = await p.evaluate(() => window.auroraEditors.top.editable.querySelectorAll('img')[1].getAttribute('alt'));
note('"Decorative" sets an empty alt', secondAlt === '', 'alt=' + JSON.stringify(secondAlt));
note('no prompts remain once every image is handled', (await p.locator('[data-aurora-alt-prompt]').count()) === 0);
note('good alt text is left untouched', (await p.evaluate(() => window.auroraEditors.top.editable.querySelectorAll('img')[2].getAttribute('alt'))) === 'A red bicycle leaning on a fence');

// The prompt must never reach saved HTML, even while it is on screen.
await p.evaluate(() => { const ed = window.auroraEditors.top; ed.setHTML('<p>x</p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">'); });
await p.waitForTimeout(300);
const saved = await p.evaluate(() => window.auroraEditors.top.getHTML());
note('a prompt is showing while the image is unlabelled', (await p.locator('[data-aurora-alt-prompt]').count()) === 1);
note('saved HTML contains no prompt markup', !/aurora-alt-prompt|data-aurora-ui|Describe this image/.test(saved), saved.slice(0,120));

// Switching the feature off removes the prompts.
await p.evaluate(() => window.auroraEditors.top.setAltPromptEnabled(false));
await p.waitForTimeout(150);
note('turning prompts off removes them', (await p.locator('[data-aurora-alt-prompt]').count()) === 0);
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS alt-text prompt' : 'FAIL alt-text prompt');
await b.close(); process.exit(ok ? 0 : 1);
