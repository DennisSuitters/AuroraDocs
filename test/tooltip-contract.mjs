// Tooltips belong to the host page.
//
// The editor must not draw a tooltip of its own: when it is embedded in a CMS, two tooltip systems
// fight over the same hover. Every toolbar button therefore carries its label twice —
// `data-tooltip` for the host's styling, `aria-label` for assistive technology — and the editor's
// stylesheet must not contain tooltip rules. This checks both the stylesheet and the rendered page,
// including a real hover, so a reintroduced tooltip element or rule fails here.
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 200) : ''));
};

const css = fs.readFileSync(path.join(ROOT, 'css/auroradocs.css'), 'utf8');
check('the stylesheet has no tooltip element rules', !/\.aurora-tooltip/.test(css),
  (css.match(/^.*aurora-tooltip.*$/m) || [''])[0]);
check('the stylesheet has no data-tip pseudo-element rule', !/\[data-tip\]/.test(css));

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1100, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.goto(BASE + '/index.html', { waitUntil: 'load' });
await p.waitForFunction(() => document.querySelectorAll('[data-tooltip]').length > 0, { timeout: 5000 }).catch(() => {});

const labelled = await p.evaluate(() => {
  const buttons = [...document.querySelectorAll('[data-tooltip]')];
  return {
    count: buttons.length,
    missing: buttons.filter((el) => {
      const tip = (el.getAttribute('data-tooltip') || '').trim();
      const aria = (el.getAttribute('aria-label') || '').trim();
      return !tip || !aria;
    }).map((el) => el.outerHTML.slice(0, 100))
  };
});
check('every control with data-tooltip also has a non-empty aria-label', labelled.count >= 20 && labelled.missing.length === 0,
  labelled.count + ' controls; ' + labelled.missing.slice(0, 3).join(', '));

check('the page starts with no tooltip element', await p.evaluate(() =>
  !document.querySelector('.aurora-tooltip, [role="tooltip"]')));

// Hover a real toolbar button and wait past any plausible delay: nothing may appear.
const target = p.locator('[data-tooltip]').first();
const tipText = await target.getAttribute('data-tooltip');
await target.hover();
await p.waitForTimeout(700);
const afterHover = await p.evaluate((text) => {
  const tooltip = document.querySelector('.aurora-tooltip, [role="tooltip"], [data-tooltip-element]');
  const visible = [...document.querySelectorAll('body *')].filter((el) => {
    if (el.closest('.aurora') || el.closest('nav') || el.closest('header')) return false;
    const style = getComputedStyle(el);
    return style.position === 'fixed' && style.visibility !== 'hidden' && style.display !== 'none' &&
      el.getClientRects().length && (el.textContent || '').trim() === text;
  });
  return { tooltip: Boolean(tooltip), floating: visible.length };
}, tipText);
check('hovering a button draws no editor tooltip', !afterHover.tooltip && afterHover.floating === 0, JSON.stringify(afterHover));
check('the hovered page has no runtime errors', errs.length === 0, errs.slice(0, 3).join(' | '));

await b.close();
console.log(ok + '/' + total + ' tooltip checks pass');
process.exit(ok === total ? 0 : 1);
