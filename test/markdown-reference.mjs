// Markdown syntax reference: opened from More > Markdown > Markdown syntax in the demo.
// Checks: the dialog opens, every example converts to its expected HTML, the table has one
// row per example, the German labels appear in German, and axe reports no violations.
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';
const here = path.dirname(fileURLToPath(import.meta.url));
const axe = fs.readFileSync(path.resolve(here, '..', 'node_modules/axe-core/axe.min.js'), 'utf8');
const base = process.env.AD_BASE || process.env.AURORA_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
let pass = 0, fail = 0;
const check = (ok, label) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + label); };

const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
p.on('pageerror', e => errors.push(e.message));
await p.goto(base + '/index.html', { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('markdown'), null, { timeout: 15000 });

// Open the reference through the real menus.
await p.locator('#editor-top button[data-cmd="moreMenu"]').click();
await p.locator('.aurora-popover-item', { hasText: /^Markdown$/ }).first().click();
await p.locator('.aurora-popover-item', { hasText: /Markdown syntax|Markdown-Syntax/ }).first().click();
await p.waitForSelector('dialog[open] table.aurora-md-ref', { timeout: 5000 });

const rows = await p.locator('dialog[open] table.aurora-md-ref > tbody > tr').count();
check(rows === 18, `reference table has one row per example (${rows}/18)`);

// Each example's rendered output must match what the converter produces for it.
const cases = await p.evaluate(() => {
  const ed = window.auroraEditors.top, md = ed.getPlugin('markdown');
  return [...document.querySelectorAll('dialog[open] table.aurora-md-ref > tbody > tr')].map(tr => {
    const src = tr.querySelector('.aurora-md-ref-src').textContent;
    const shown = tr.querySelector('.aurora-md-ref-out').innerHTML;
    return { src, shown, expected: ed.sanitize(md.fromMarkdown(src)) };
  });
});
cases.forEach((c, i) => check(c.shown === c.expected && c.shown.trim().length > 0, `example ${i + 1} renders the converter's output: ${c.src.split('\n')[0].slice(0, 30)}`));

// The examples must actually produce the element they name.
const expect = await p.evaluate(() => {
  const ed = window.auroraEditors.top, md = ed.getPlugin('markdown');
  const want = {
    '# Title': '<h1>', '---': '<hr', '**bold**': '<strong>', '*italic*': '<em>', '~~strike~~': '<del>',
    '`code`': '<code>', '[link](https://example.com)': '<a href="https://example.com"', '![alt text](https://example.com/image.png)': '<img',
    '> quote': '<blockquote>', '- item one\n- item two': '<ul>', '1. first\n2. second': '<ol>',
    '- outer\n    - inner': '<ul>', '| Name | Qty |\n|:--|--:|\n| Pen | 2 |': '<table>', '```js\nlet a = 1;\n```': '<pre'
  };
  return Object.entries(want).map(([src, tag]) => ({ src, ok: md.fromMarkdown(src).includes(tag) }));
});
expect.forEach(e => check(e.ok, `converter produces the element for ${JSON.stringify(e.src).slice(0, 36)}`));

// Axe on the open dialog. Let the open animation finish first: axe reads computed colours and
// a dialog caught mid-fade can report a contrast violation that is not there once it settles.
await p.waitForTimeout(400);
await p.addScriptTag({ content: axe });
const v = await p.evaluate(async () => (await window.axe.run(document.querySelector('dialog[open]'), { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(x => ({ id: x.id, n: x.nodes.length })));
check(v.length === 0, `axe: no violations in the reference dialog ${v.length ? JSON.stringify(v) : ''}`);

// German: a separate page built with lang 'de' (the editor takes its language at creation).
const dp = await b.newPage({ viewport: { width: 1280, height: 800 } });
const derrors = [];
dp.on('pageerror', e => derrors.push(e.message));
await dp.goto(base + '/examples/markdown-reference-de.html', { waitUntil: 'load' });
await dp.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 20000 });
await dp.locator('#ed-de button[data-cmd="moreMenu"]').click();
await dp.locator('.aurora-popover-item', { hasText: /^Markdown$/ }).first().click();
await dp.locator('.aurora-popover-item', { hasText: /Markdown-Syntax/ }).first().click();
await dp.waitForSelector('dialog[open] table.aurora-md-ref', { timeout: 5000 });
const de = await dp.evaluate(() => {
  const head = [...document.querySelectorAll('dialog[open] table.aurora-md-ref > thead > tr > th')].map(t => t.textContent);
  const raw = /md[A-Z]|mdRef/.test(document.querySelector('dialog[open]').textContent);
  return { head, raw };
});
check(de.head[0] === 'Sie tippen' && de.head[1] === 'Sie erhalten', `German column headers (${de.head.join(' | ')})`);
check(!de.raw, 'no raw translation keys in the German dialog');
check(derrors.length === 0, `German page has no page errors ${derrors.length ? JSON.stringify(derrors) : ''}`);

check(errors.length === 0, `no page errors ${errors.length ? JSON.stringify(errors) : ''}`);
console.log(`--- ${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
