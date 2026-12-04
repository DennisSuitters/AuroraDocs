// The Tables example: its buttons run the table API, the table changes as expected, and dragging a header edge keeps its handle on the edge.
import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = []; p.on('pageerror', e => errors.push(e.message));
const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + '  ' + (detail === undefined ? '' : JSON.stringify(detail))); };

await p.goto(`${BASE}/examples/tables.html`, { waitUntil: 'load' });
await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 15000 });
const rowsCols = () => p.evaluate(() => { const t = document.querySelector('.aurora-editable table'); return t ? { rows: t.rows.length, cols: t.rows[0].cells.length } : null; });
const clickIn = async (selector, act) => {
  await p.evaluate(sel => { const c = document.querySelector('.aurora-editable table td, .aurora-editable table th'); c && c.focus(); }, selector);
  await p.click(`#controls [data-act="${act}"]`);
  await p.waitForTimeout(150);
};

const start = await rowsCols();
check('example loads with a table', start && start.rows === 3 && start.cols === 3, start);

await p.evaluate(() => { const c = document.querySelector('.aurora-editable tbody td'); c.focus(); const r = document.createRange(); r.selectNodeContents(c); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
await clickIn('td', 'rowBelow');
const afterRow = await rowsCols();
check('Row below adds a row', afterRow && afterRow.rows === start.rows + 1, afterRow);

await clickIn('td', 'colRight');
const afterCol = await rowsCols();
check('Column right adds a column', afterCol && afterCol.cols === start.cols + 1, afterCol);

await clickIn('td', 'setWidth');
const colWidth = await p.evaluate(() => Math.round(document.querySelector('.aurora-editable table th').getBoundingClientRect().width));
check('Set column 1 to 200px widens the first column', Math.abs(colWidth - 200) <= 2, { width: colWidth });

await clickIn('td', 'rowDelete');
const afterDel = await rowsCols();
check('Delete row removes a row', afterDel && afterDel.rows === afterCol.rows - 1, afterDel);

// Drag the first column's handle and confirm it stays on the column edge throughout.
const gap = () => p.evaluate(() => {
  const t = document.querySelector('.aurora-editable table');
  const h = t.querySelector('.aurora-col-handle').getBoundingClientRect();
  const cr = t.rows[0].cells[0].getBoundingClientRect();
  return Math.round(Math.abs((h.left + h.width / 2) - cr.right));
});
const hb = await p.evaluate(() => { const r = document.querySelector('.aurora-editable table .aurora-col-handle').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
await p.mouse.move(hb.x, hb.y); await p.mouse.down(); await p.mouse.move(hb.x + 60, hb.y, { steps: 8 });
const during = await gap();
await p.mouse.up(); await p.waitForTimeout(250);
const after = await gap();
check('handle follows the edge during the drag', during <= 4, { gap: during });
check('handle stays on the edge after mouseup', after <= 4, { gap: after });

// Delete the table and confirm it is gone.
await clickIn('td', 'delete');
const gone = await p.evaluate(() => !document.querySelector('.aurora-editable table'));
check('Delete table removes the table', gone);
check('no page errors', errors.length === 0, errors);

await b.close();
const failed = results.filter(x => !x).length;
console.log(failed ? 'TABLES EXAMPLE CHECK FAILED' : 'TABLES EXAMPLE CHECK PASSED (' + results.length + ' checks)');
process.exit(failed ? 1 : 0);
