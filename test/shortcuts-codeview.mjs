// Checks: dropdown and context menu items show their shortcut; text menu tooltips name a working key;
// the CodeMirror code view fills its area, wraps long lines and has no sideways scrollbar.
import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = true;
const note = (n, pass, x = '') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  ' + x : '')); };
// --ignore-certificate-errors: the CodeMirror CDN is loaded through the sandbox proxy, whose certificate is not trusted by the browser.
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
const errs = [];

// ---- dropdown and context menus show shortcuts ----
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
p.on('pageerror', e => errs.push(e.message));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
await p.waitForTimeout(300);

await p.locator('.aurora-menubtn[data-access-key="i"]').first().click();
await p.waitForTimeout(250);
const items = await p.evaluate(() => [...document.querySelectorAll('.aurora-popover .aurora-popover-item')].map(b => ({
  label: (b.querySelector('.aurora-popover-label') || {}).textContent || '',
  kbd: (b.querySelector('.aurora-popover-kbd') || {}).textContent || null,
  aks: b.getAttribute('aria-keyshortcuts')
})));
const link = items.find(i => /link/i.test(i.label));
const map = items.find(i => /^Map$/i.test(i.label));
note('an Insert item with a shortcut shows it (Insert / edit link: Ctrl+K)', !!link && link.kbd === 'Ctrl+K', JSON.stringify(link));
note('the shortcut is also in aria-keyshortcuts (Control+K)', !!link && link.aks === 'Control+K', JSON.stringify(link && link.aks));
note('an item with no shortcut shows none (Map)', !!map && map.kbd === null && map.aks === null, JSON.stringify(map));
await p.keyboard.press('Escape');
await p.waitForTimeout(150);

// Context menu on a paragraph: Remove formatting shows its shortcut (Ctrl+\).
await p.locator('.aurora-editable').first().click({ button: 'right' });
await p.waitForTimeout(300);
const ctx = await p.evaluate(() => [...document.querySelectorAll('.aurora-contextmenu button')].map(b => ({
  label: ((b.querySelector('.aurora-cm-label') || b).textContent || '').trim(),
  kbd: (b.querySelector('.aurora-cm-kbd') || {}).textContent || null
})));
const clear = ctx.find(i => /Remove formatting|Clear/i.test(i.label));
note('a context menu item shows its shortcut (Remove formatting: Ctrl+\\)', !!clear && clear.kbd === 'Ctrl+\\', JSON.stringify(clear));
await p.keyboard.press('Escape');
await p.waitForTimeout(150);

// ---- text menu tooltips name a key that works (not the removed Alt+letter) ----
const tips = await p.evaluate(() => [...document.querySelectorAll('.aurora-menubtn')].map(b => ({ title: b.getAttribute('title'), aks: b.getAttribute('aria-keyshortcuts') })));
note('text menu tooltips do not mention Alt', tips.length > 0 && tips.every(t => !/Alt/.test(t.title) && !/Alt/.test(t.aks)), JSON.stringify(tips.slice(0, 2)));
note('text menu tooltip names the underlined letter (Insert (I))', tips[0] && /\(I\)/.test(tips[0].title), tips[0] && tips[0].title);
await p.close();

// ---- CodeMirror code view: fills the area, wraps, no sideways scrollbar ----
const c = await b.newPage({ viewport: { width: 1280, height: 800 } });
c.on('pageerror', e => errs.push(e.message));
await c.goto(`${BASE}/examples/codemirror.html`, { waitUntil: 'load' });
await c.waitForTimeout(1200);
await c.locator('.aurora-btn[data-cmd="code"]').first().click();
// CodeMirror loads from the CDN on the first open; wait for its wrapper before using it.
await c.waitForSelector('.CodeMirror', { timeout: 20000 });
await c.waitForTimeout(300);
await c.evaluate(() => { document.querySelector('.CodeMirror').CodeMirror.setValue('<p>' + 'word '.repeat(160) + '</p>\n<p>short</p>'); });
await c.waitForTimeout(400);
const cm = await c.evaluate(() => {
  const cmEl = document.querySelector('.CodeMirror');
  const sc = cmEl.querySelector('.CodeMirror-scroll');
  const wr = cmEl.getBoundingClientRect(), sr = sc.getBoundingClientRect();
  const line = cmEl.querySelector('.CodeMirror-line');
  return {
    wrapperH: Math.round(wr.height), scrollerH: Math.round(sr.height),
    fills: Math.round(sr.height) >= Math.round(wr.height) - 2,
    sideways: sc.scrollWidth > sc.clientWidth + 1,
    docSideways: document.documentElement.scrollWidth > window.innerWidth + 1,
    longLineRows: line ? Math.round(line.getBoundingClientRect().height / 20) : 0
  };
});
note('the code view editing area fills its height', cm.fills, JSON.stringify(cm));
note('no sideways scrollbar in the code view', !cm.sideways && !cm.docSideways, JSON.stringify({ sideways: cm.sideways, docSideways: cm.docSideways }));
note('a long line wraps onto several rows', cm.longLineRows > 2, 'rows=' + cm.longLineRows);
await c.close();

console.log(errs.length ? 'page errors: ' + errs.join('; ') : 'no page errors');
if (errs.length) ok = false;
await b.close();
console.log(ok ? 'SHORTCUTS AND CODE VIEW CHECK PASSED' : 'SHORTCUTS AND CODE VIEW CHECK FAILED');
process.exit(ok ? 0 : 1);
