// Markdown syntax reference in the light theme at tablet width (768 x 1024): the dialog fits,
// the table has its 18 rows, there is no sideways page overflow, and axe finds no violations.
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
const p = await b.newPage({ viewport: { width: 768, height: 1024 } });
const errors = []; p.on('pageerror', e => errors.push(e.message));
await p.goto(base + '/index.html', { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('markdown'), null, { timeout: 15000 });
await p.locator('#editor-top button[data-cmd="moreMenu"]').click();
await p.locator('.aurora-popover-item', { hasText: /^Markdown$/ }).first().click();
await p.locator('.aurora-popover-item', { hasText: /Markdown syntax/ }).first().click();
await p.waitForSelector('dialog[open] table.aurora-md-ref > tbody > tr', { timeout: 5000 });
await p.waitForTimeout(400);
const m = await p.evaluate(() => {
  const d = document.querySelector('dialog[open]');
  const panel = d.querySelector('.aurora-dialog-box') || d;
  const r = panel.getBoundingClientRect();
  return { rows: d.querySelectorAll('table.aurora-md-ref > tbody > tr').length, inside: r.left >= -1 && r.right <= window.innerWidth + 1 && r.top >= -1 && r.bottom <= window.innerHeight + 1, bg: getComputedStyle(panel).backgroundColor, scrollW: document.documentElement.scrollWidth, W: window.innerWidth };
});
check(m.rows === 18, `tablet light: reference table has 18 rows (${m.rows})`);
check(m.inside, 'tablet light: dialog panel sits inside the viewport');
check(m.bg === 'rgb(255, 255, 255)' || m.bg !== 'rgb(27, 30, 36)', `tablet light: dialog uses the light background (${m.bg})`);
check(m.scrollW <= m.W + 1, `tablet light: no sideways page overflow (${m.scrollW} / ${m.W})`);
await p.addScriptTag({ content: axe });
const v = await p.evaluate(async () => (await window.axe.run(document.querySelector('dialog[open]'), { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(x => ({ id: x.id, n: x.nodes.length })));
check(v.length === 0, `tablet light: axe finds no violations ${v.length ? JSON.stringify(v) : ''}`);
check(errors.length === 0, `tablet light: no page errors ${errors.length ? JSON.stringify(errors) : ''}`);
console.log(`--- ${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
