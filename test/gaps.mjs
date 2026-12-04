import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('direction'), null, { timeout: 10000 });

// Rendered layout: an rtl paragraph is laid out right to left.
await p.evaluate(() => { const e = window.auroraEditors.top; e.setHTML('<p dir="rtl">مرحبا بالعالم</p><p dir="ltr">Hello world</p>'); });
await p.waitForTimeout(200);
const layout = await p.evaluate(() => {
  // Measure a single, narrow line of text in each block, so the box of its text run is the line.
  const ps = [...window.auroraEditors.top.editable.querySelectorAll('p')];
  const rtl = ps[0], ltr = ps[1];
  const cs = (el) => getComputedStyle(el);
  function glyphEdges(el) {
    const r = document.createRange(); r.selectNodeContents(el);
    const rects = [...r.getClientRects()].filter(x => x.width > 0);
    const box = el.getBoundingClientRect();
    const left = Math.min(...rects.map(x => x.left)), right = Math.max(...rects.map(x => x.right));
    return { gapLeft: Math.round(left - box.left), gapRight: Math.round(box.right - right) };
  }
  return { rtlDir: cs(rtl).direction, ltrDir: cs(ltr).direction, rtl: glyphEdges(rtl), ltr: glyphEdges(ltr), rtlTextAlign: cs(rtl).textAlign };
});
console.log(JSON.stringify(layout));
note('the rtl paragraph computes direction rtl', layout.rtlDir === 'rtl', layout.rtlDir);
note('the ltr paragraph computes direction ltr', layout.ltrDir === 'ltr', layout.ltrDir);
note('rtl text sits at the right of its block (right gap smaller than left)', layout.rtl.gapRight < layout.rtl.gapLeft, JSON.stringify(layout.rtl));
note('ltr text sits at the left of its block (left gap smaller than right)', layout.ltr.gapLeft < layout.ltr.gapRight, JSON.stringify(layout.ltr));

// A malformed server reply must not throw: the mention list should just be empty.
// Serve a non-JSON reply by intercepting the request, so the project keeps no test file.
await p.route('**/examples/api/not-json.txt**', route => route.fulfill({ status: 200, contentType: 'text/plain', body: 'not json' }));
await p.evaluate(async () => {
  const host = document.createElement('div'); host.id = 'bad-json'; document.body.appendChild(host);
  window.__bad = await window.AuroraDocs.create('#bad-json', { toolbar: ['bold'], plugins: ['mention'], pluginOptions: { mention: { endpoint: 'examples/api/not-json.txt' } } });
  window.__bad.focus();
});
await p.waitForFunction(() => window.__bad, null, { timeout: 10000 });
await p.evaluate(() => { const e = window.__bad; const t = e.editable; t.textContent = '@zz'; const r = document.createRange(); r.selectNodeContents(t); r.collapse(false); e._setSelectionRange(r); e.emit('change', {}); });
await p.waitForTimeout(500);
note('a non-JSON server reply shows an empty list, not an error', (await p.locator('.aurora-mention-list [role="option"]').count()) === 0);
note('a non-JSON reply raises no page error', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS gaps closed' : 'FAIL gaps');
await b.close(); process.exit(ok ? 0 : 1);
