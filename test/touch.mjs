// Phones are in the supported matrix, so the toolbar and dialogs must work with real touch
// input, not only mouse events. Chromium is driven with a phone viewport and touch enabled;
// taps use the browser's touch pipeline (pointerdown/pointerup), which is what an iPad or
// Android tablet sends.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

const pageFile = path.join(ROOT, '_touch-test.html');
fs.writeFileSync(pageFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">'
  + '<meta name="viewport" content="width=device-width, initial-scale=1">'
  + '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>'
  + '<div id="host"><h1>Touch</h1><p>Select this sentence and tap bold.</p></div>'
  + '<script src="/dist/auroradocs.min.js"></script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await b.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
});
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', e => errs.push(e.message));
try {
  await p.goto(BASE + '/_touch-test.html', { waitUntil: 'load' });
  const ready = await p.evaluate(async () => {
    window.ed = await AuroraDocs.create('#host', { iconPath: '/icons/', langPath: '/lang/', minHeight: '160px' });
    return { toolbar: !!window.ed.toolbar, buttons: window.ed.root.querySelectorAll('.aurora-toolbar button[data-cmd]').length };
  });
  check('the editor starts on a phone viewport', ready.toolbar && ready.buttons > 10, ready.buttons + ' buttons');

  await p.evaluate(() => {
    const ed = window.ed;
    ed.focus();
    const target = ed.editable.querySelector('p');
    const range = document.createRange();
    range.selectNodeContents(target);
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  });
  await p.tap('button[data-cmd="bold"]');
  const html = await p.evaluate(() => window.ed.getHTML());
  check('a touch tap on Bold formats the selection', /<(strong|b)>/.test(html), html.slice(0, 120));

  // Narrow phone bars fold trailing commands into More, so open that menu when Table is folded.
  const tableVisible = await p.locator('button[data-cmd="table"]').isVisible().catch(() => false);
  if (tableVisible) {
    await p.tap('button[data-cmd="table"]');
  } else {
    await p.tap('.aurora-toolbar-more');
    await p.waitForSelector('.aurora-more-item[data-cmd="table"]', { timeout: 3000 });
    await p.tap('.aurora-more-item[data-cmd="table"]');
  }
  await p.waitForSelector('dialog.aurora-dialog[data-modal="table"], .aurora-dialog[data-modal="table"]', { timeout: 3000 }).catch(() => {});
  const opened = await p.evaluate(() => {
    const dlg = document.querySelector('.aurora-dialog[data-modal="table"]');
    if (!dlg) return null;
    const box = dlg.getBoundingClientRect();
    return { fits: box.width <= window.innerWidth && box.left >= -1 && box.right <= window.innerWidth + 1, width: box.width };
  });
  check('the table dialog opens on touch', !!opened);
  check('the dialog fits the phone width', !!opened && opened.fits, opened ? Math.round(opened.width) + 'px' : 'not open');

  await p.tap('.aurora-dialog[data-modal="table"] .aurora-dialog-foot .aurora-primary');
  await p.waitForTimeout(300);
  const table = await p.evaluate(() => window.ed.getHTML());
  check('tapping Insert adds the table', /<table/i.test(table), table.slice(0, 120));
  check('no page errors on touch', errs.length === 0, errs.slice(0, 2).join(' | '));

  const overflow = await p.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    viewport: window.innerWidth
  }));
  check('the page does not scroll sideways', overflow.page <= overflow.viewport + 1, overflow.page + 'px / ' + overflow.viewport + 'px');
} finally {
  try { fs.unlinkSync(pageFile); } catch (e) {}
  await b.close();
}

console.log(ok + '/' + total + ' touch checks pass');
process.exit(ok === total ? 0 : 1);
