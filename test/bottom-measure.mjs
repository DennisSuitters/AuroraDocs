import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.AuroraDocs, null, { timeout: 10000 });
// Create a bottom-toolbar editor in the page (the demo page itself keeps one editor).
await p.evaluate(async () => {
  const host = document.createElement('div'); host.id = 'editor-bottom-pop'; document.body.appendChild(host);
  host.innerHTML = '<p>Bottom toolbar editor.</p>';
  window.auroraEditors = window.auroraEditors || {};
  window.auroraEditors.bottom = await AuroraDocs.create(host, { id: 'bottom-pop', placement: 'bottom', theme: 'light', plugins: [] });
});
// Pick the editor whose toolbar is at the bottom, by its real placement class.
const id = await p.evaluate(() => {
  const r = [...document.querySelectorAll('.aurora')].find(x => x.classList.contains('aurora-tb-bottom'));
  return r ? r.id : null;
});
if (!id) { console.log('FAIL no editor with aurora-tb-bottom'); await b.close(); process.exit(1); }
await p.evaluate((i) => document.getElementById(i).scrollIntoView({ block: 'center' }), id);
await p.locator(`#${id} button[aria-label="Font: System UI"]`).first().click(); await p.waitForTimeout(300);
const m = await p.evaluate((i) => {
  // Popovers are fixed on document.body, anchored to their button. Check the one that is open.
  const root = document.getElementById(i), pop = document.querySelector('.aurora-popover');
  if (!pop) return { popover: false };
  const pr = pop.getBoundingClientRect(), bar = root.querySelector('.aurora-toolbar').getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  return { popover: true, abovToolbar: pr.bottom <= bar.top + 1, inViewport: pr.top >= 0 && pr.bottom <= vh + 1 && pr.left >= 0 && pr.right <= vw + 1, items: pop.querySelectorAll('button').length };
}, id);
console.log(JSON.stringify(m), 'errors:', errs.length);
const ok = m.popover && m.abovToolbar && m.inViewport && errs.length === 0;
console.log(ok ? 'PASS bottom popover sits above its toolbar, inside the viewport' : 'FAIL');
await b.close(); process.exit(ok ? 0 : 1);
