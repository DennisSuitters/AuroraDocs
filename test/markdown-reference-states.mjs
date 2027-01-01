// Markdown syntax reference in three states: dark theme, fullscreen editor, and phone width.
// Each state opens the reference from More > Markdown > Markdown syntax, then checks that the
// dialog is readable and inside the viewport, has no overflow, uses the theme, and passes axe.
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

async function openReference(p) {
  // On a phone the text menu bar folds More into the toolbar's own More menu.
  const moreMenu = p.locator('#editor-top button[data-cmd="moreMenu"]');
  if (await moreMenu.isVisible()) {
    await moreMenu.click();
  } else {
    await p.locator('#editor-top .aurora-toolbar-more').click();
    await p.locator('.aurora-more-item[data-cmd="moreMenu"]').click();
  }
  await p.locator('.aurora-popover-item', { hasText: /^Markdown$/ }).first().click();
  await p.locator('.aurora-popover-item', { hasText: /Markdown syntax/ }).first().click();
  await p.waitForSelector('dialog[open] table.aurora-md-ref > tbody > tr', { timeout: 5000 });
  await p.waitForTimeout(400);
}

async function measure(p) {
  return p.evaluate(() => {
    const d = document.querySelector('dialog[open]');
    const panel = d.querySelector('.aurora-dialog-box') || d;
    const r = d.getBoundingClientRect();
    const body = d.querySelector('.aurora-dialog-body') || d;
    const cs = getComputedStyle(panel);
    const tbl = d.querySelector('table.aurora-md-ref');
    return {
      inside: r.left >= -1 && r.top >= -1 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1,
      tableFits: tbl.scrollWidth <= tbl.parentElement.clientWidth + 2 || tbl.getBoundingClientRect().width <= window.innerWidth,
      bg: cs.backgroundColor, color: cs.color, rows: d.querySelectorAll('table.aurora-md-ref > tbody > tr').length,
      textColor: getComputedStyle(tbl).color
    };
  });
}

async function axeCheck(p, label) {
  await p.addScriptTag({ content: axe });
  const v = await p.evaluate(async () => (await window.axe.run(document.querySelector('dialog[open]'), { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(x => ({ id: x.id, n: x.nodes.length })));
  check(v.length === 0, `${label}: axe finds no violations ${v.length ? JSON.stringify(v) : ''}`);
}

async function loadDemo(viewport) {
  const p = await b.newPage({ viewport });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(base + '/index.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('markdown'), null, { timeout: 15000 });
  return { p, errors };
}

// 1. Dark theme.
{
  const { p, errors } = await loadDemo({ width: 1280, height: 800 });
  await p.evaluate(() => window.auroraEditors.top.setTheme('dark'));
  await p.waitForTimeout(200);
  await openReference(p);
  const m = await measure(p);
  check(m.rows === 18, `dark: reference table has 18 rows (${m.rows})`);
  check(m.inside, 'dark: dialog sits inside the viewport');
  check(m.bg !== 'rgb(255, 255, 255)' && m.bg !== 'rgba(0, 0, 0, 0)', `dark: dialog uses a dark background (${m.bg})`);
  check(m.textColor !== 'rgb(0, 0, 0)', `dark: table text is not the light-theme black (${m.textColor})`);
  await axeCheck(p, 'dark');
  check(errors.length === 0, `dark: no page errors ${errors.length ? JSON.stringify(errors) : ''}`);
  await p.context().close();
}

// 2. Fullscreen editor.
{
  const { p, errors } = await loadDemo({ width: 1280, height: 800 });
  await p.evaluate(() => window.auroraEditors.top.toggleFullscreen());
  await p.waitForTimeout(300);
  const fs = await p.evaluate(() => window.auroraEditors.top.root.classList.contains('aurora-fullscreen'));
  check(fs, 'fullscreen: the editor is in fullscreen mode');
  await openReference(p);
  const m = await measure(p);
  check(m.rows === 18, `fullscreen: reference table has 18 rows (${m.rows})`);
  check(m.inside, 'fullscreen: dialog sits inside the viewport');
  // The dialog must be above the fullscreen editor, or it would be hidden behind it.
  const above = await p.evaluate(() => {
    const d = document.querySelector('dialog[open]');
    const r = d.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + 20;
    const top = document.elementFromPoint(x, y);
    return !!(top && d.contains(top));
  });
  check(above, 'fullscreen: the dialog is on top, not hidden behind the editor');
  await axeCheck(p, 'fullscreen');
  check(errors.length === 0, `fullscreen: no page errors ${errors.length ? JSON.stringify(errors) : ''}`);
  await p.context().close();
}

// 3. Phone width (375 x 812).
{
  const { p, errors } = await loadDemo({ width: 375, height: 812 });
  await openReference(p);
  const m = await measure(p);
  check(m.rows === 18, `phone: reference table has 18 rows (${m.rows})`);
  check(m.inside, 'phone: dialog sits inside the 375px viewport');
  const scroll = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  check(scroll, 'phone: no sideways page overflow');
  await axeCheck(p, 'phone');
  check(errors.length === 0, `phone: no page errors ${errors.length ? JSON.stringify(errors) : ''}`);
  await p.context().close();
}

console.log(`--- ${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
