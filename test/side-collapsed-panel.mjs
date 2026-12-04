// The open collapsed panel shows icons only: no visible label text on its wide or colour buttons.
// Each button keeps its label as a native title, the one tooltip that escapes the panel's overflow.
import { launchBrowser, freshPage, settle } from './helpers/browser.mjs';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await launchBrowser();
const { page: p } = await freshPage(b);
const errors = []; p.on('pageerror', e => errors.push(e.message));
await p.goto(`${BASE}/examples/collapsed-side-toolbar.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.editorLeft, null, { timeout: 15000 });
await p.waitForTimeout(300);
await p.locator('#editor-left .aurora-side-rail').click();
await p.waitForTimeout(200);
await settle(p);
const visibleLabels = await p.evaluate(() => [...document.querySelectorAll('.aurora-side-panel .aurora-btn')].map(b => { const t = b.querySelector('.aurora-btn-text'); return t && t.getBoundingClientRect().width > 0 ? t.textContent.trim() : null; }).filter(Boolean));
const overflow = await p.evaluate(() => [...document.querySelectorAll('.aurora-side-panel .aurora-btn')].filter(b => b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().width > 46).map(b => b.dataset.cmd));
const titles = await p.evaluate(() => {
  const buttons = [...document.querySelectorAll('.aurora-side-panel [data-tooltip]')];
  // A button may already carry a richer title (the font button names the current font and block),
  // so any native title counts; the fallback copies data-tooltip.
  return { total: buttons.length, named: buttons.filter((b) => !!b.title).length };
});
const ok = visibleLabels.length === 0 && overflow.length === 0 && errors.length === 0
  && titles.total > 0 && titles.named === titles.total;
console.log((ok ? 'PASS' : 'FAIL') + '  panel labels visible: ' + JSON.stringify(visibleLabels) + '  overflowing buttons: ' + JSON.stringify(overflow) + '  titled buttons: ' + titles.named + '/' + titles.total + '  page errors: ' + JSON.stringify(errors));
await b.close();
process.exit(ok ? 0 : 1);
