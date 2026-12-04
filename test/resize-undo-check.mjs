import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = []; p.on('pageerror', e => errors.push(e.message));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });
// Insert a 2-column table into the top editor through its API, then read column widths.
await p.evaluate(() => { const e = window.auroraEditors.top; e.focus(); e.insertHTML('<table><tbody><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></tbody></table>'); e.afterEdit(); });
const widths = () => p.evaluate(() => {
  const cols = [...window.auroraEditors.top.editable.querySelectorAll('table colgroup col')];
  return cols.map(c => c.style.width || c.getAttribute('width') || '');
});
const before = await widths();
// Drag the right edge of the first header cell.
const th = await p.locator('.aurora-editable table th').first().boundingBox();
await p.mouse.move(th.x + th.width - 2, th.y + th.height / 2);
await p.mouse.down();
await p.mouse.move(th.x + th.width + 60, th.y + th.height / 2, { steps: 8 });
await p.mouse.up();
await p.waitForTimeout(150);
const afterDrag = await widths();
// Undo through the editor's own API.
await p.evaluate(() => window.auroraEditors.top.undo());
await p.waitForTimeout(150);
const afterUndo = await widths();
console.log(JSON.stringify({ before, afterDrag, afterUndo }));
const resized = JSON.stringify(before) !== JSON.stringify(afterDrag);
const restored = JSON.stringify(afterUndo) === JSON.stringify(before);
console.log('resize changed widths:', resized, ' undo restored widths:', restored);
console.log('pageErrors:', errors.length ? errors.join(' | ') : 'none');
await b.close();
process.exit(resized && restored && !errors.length ? 0 : 1);
