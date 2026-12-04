// Dialog centring regression check. The editor's dialog is a fixed-max-width block, so inside
// AuroraBox's panel it needs auto inline margins; without them it sits at the panel's left edge
// (160px off-centre at 1280px wide). This checks both engines, at desktop and phone widths.
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
const TOLERANCE = 2;

for (const [w, h] of [[1280, 800], [390, 780]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(BASE + '/index.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });

  for (const engine of ['aurorabox', 'native']) {
    const r = await p.evaluate(async (engine) => {
      const measure = () => {
        const el = document.querySelector('.aurora-dialog[open]') || document.querySelector('dialog[open] .aurora-dialog');
        const box = document.querySelector('.aurora-dialog-box');
        if (!el) return null;
        const m = e => { const b = e.getBoundingClientRect(); return Math.round((b.left + b.width / 2) - innerWidth / 2); };
        return { dlg: m(el), box: box ? m(box) : null };
      };
      const ed = window.auroraEditors.top;
      ed.closeModals && ed.closeModals();
      await new Promise(r => setTimeout(r, 300));
      await ed.openModal('link', { dialog: { engine } });
      await new Promise(r => setTimeout(r, 400));
      const m = measure();
      ed.closeModals && ed.closeModals();
      await new Promise(r => setTimeout(r, 300));
      return m;
    }, engine);
    check(`${engine} dialog is centred at ${w}px`, !!r && Math.abs(r.dlg) <= TOLERANCE && Math.abs(r.box) <= TOLERANCE, JSON.stringify(r));
  }

  const fm = await p.evaluate(async () => {
    const ed = window.auroraEditors.top;
    await ed.openModal('filemanager');
    await new Promise(r => setTimeout(r, 500));
    const el = document.querySelector('dialog[open] .aurora-dialog') || document.querySelector('.aurora-dialog[open]') || document.querySelector('.aurora-dialog-box');
    const off = el ? Math.round((el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2) - innerWidth / 2) : null;
    ed.closeModals && ed.closeModals();
    return off;
  });
  check(`the file manager dialog is centred at ${w}px`, fm !== null && Math.abs(fm) <= TOLERANCE, 'offset=' + fm);
  check(`no page errors at ${w}px`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await p.close();
}

// The same dialog path on an example page, so the fix is not index.html-specific.
const q = await b.newPage({ viewport: { width: 1280, height: 800 } });
await q.goto(BASE + '/examples/dialog-transitions.html', { waitUntil: 'load' });
await q.waitForTimeout(900);
await q.click('#open-link');
await q.waitForTimeout(600);
const ex = await q.evaluate(() => {
  const el = document.querySelector('dialog[open] .aurora-dialog');
  const b = el && el.getBoundingClientRect();
  return el ? Math.round((b.left + b.width / 2) - innerWidth / 2) : null;
});
check('the dialog is centred on examples/dialog-transitions.html', ex !== null && Math.abs(ex) <= TOLERANCE, 'offset=' + ex);
await q.close();

console.log(ok + '/' + total + ' dialog centring checks pass');
await b.close();
process.exit(ok === total ? 0 : 1);
