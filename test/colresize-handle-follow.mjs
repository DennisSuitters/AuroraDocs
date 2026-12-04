// While a column is dragged, its handle must stay on the column's right edge (not lag behind until mouseup).
import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = []; p.on('pageerror', e => errors.push(e.message));
const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + '  ' + (detail === undefined ? '' : JSON.stringify(detail))); };

await p.goto(`${BASE}/examples/codemirror.html`, { waitUntil: 'load' });
await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 15000 });
await p.evaluate(() => {
  ed.setHTML('<table><tbody><tr><th>Name</th><th>Role</th><th>City</th></tr><tr><td>Ann</td><td>Dev</td><td>Oslo</td></tr></tbody></table>');
});
await p.waitForTimeout(400);

// Gap between the first handle's centre and the first header cell's right edge.
const gap = () => p.evaluate(() => {
  const t = document.querySelector('.aurora-editable table');
  const h = t.querySelector('.aurora-col-handle');
  const hr = h.getBoundingClientRect();
  const cr = t.rows[0].cells[0].getBoundingClientRect();
  return Math.round(Math.abs((hr.left + hr.width / 2) - cr.right));
});
const start = await p.evaluate(() => { const r = document.querySelector('.aurora-editable table .aurora-col-handle').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
const beforeGap = await gap();

await p.mouse.move(start.x, start.y); await p.mouse.down();
await p.mouse.move(start.x + 60, start.y, { steps: 8 });
const duringGap = await gap();
const duringWidth = await p.evaluate(() => Math.round(document.querySelector('.aurora-editable table th').getBoundingClientRect().width));
await p.mouse.up();
await p.waitForTimeout(300);
const afterGap = await gap();

check('handle sits on the edge before the drag', beforeGap <= 4, { gap: beforeGap });
check('column widened during the drag', duringWidth > 150, { width: duringWidth });
check('handle follows the edge during the drag', duringGap <= 4, { gap: duringGap });
check('handle stays on the edge after mouseup', afterGap <= 4, { gap: afterGap });
check('no page errors', errors.length === 0, errors);
await b.close();
const failed = results.filter(x => !x).length;
console.log(failed ? 'COLUMN HANDLE FOLLOW CHECK FAILED' : 'COLUMN HANDLE FOLLOW CHECK PASSED (' + results.length + ' checks)');
process.exit(failed ? 1 : 0);
