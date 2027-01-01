// Nested lists (Tab / Shift+Tab, typed bullets, converter), the search footer notice staying
// inside the footer, and code samples wrapping on a phone. Runs against the root demo.
import { chromium } from 'playwright-core';
const base = process.env.AD_BASE || process.env.AURORA_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
let pass = 0, fail = 0;
const check = (ok, label) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + label); };

async function openDemo(viewport) {
  const p = await b.newPage({ viewport });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(base + '/index.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('markdown') && window.auroraEditors.top._search, null, { timeout: 15000 });
  return { p, errors };
}
const html = (p) => p.evaluate(() => window.auroraEditors.top.editable.innerHTML);
const fresh = (p) => p.evaluate(() => { const e = window.auroraEditors.top; e.setHTML('<p><br></p>'); e.focus(); const para = e.editable.querySelector('p'); const r = document.createRange(); r.selectNodeContents(para); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
const caretEndOfLi = (p, i) => p.evaluate((i) => { const e = window.auroraEditors.top; e.focus(); const li = e.editable.querySelectorAll('li')[i]; const r = document.createRange(); r.selectNodeContents(li); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }, i);

// 1. Nested lists in the live editor.
{
  const { p, errors } = await openDemo({ width: 1280, height: 800 });
  await fresh(p);
  await p.keyboard.type('- outer'); await p.keyboard.press('Enter');
  await p.keyboard.type('- inner'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
  check(await html(p) === '<ul><li>outer</li><li>inner</li></ul><p><br></p>', 'typed items convert to a two-item list');
  await caretEndOfLi(p, 1); await p.keyboard.press('Tab'); await p.waitForTimeout(150);
  check((await html(p)).startsWith('<ul><li>outer<ul><li>inner</li></ul></li></ul>'), 'Tab nests the second item under the first');
  await caretEndOfLi(p, 1); await p.keyboard.press('Shift+Tab'); await p.waitForTimeout(150);
  check((await html(p)).startsWith('<ul><li>outer</li><li>inner</li></ul>'), 'Shift+Tab un-nests it back to a sibling');
  check(!(await html(p)).includes('- inner'), 'the typed bullet is not kept as text inside the item');
  check(errors.length === 0, `no page errors in nesting ${errors.length ? JSON.stringify(errors) : ''}`);
  await p.context().close();
}

// 2. The converter nests indented items, with spaces or non-breaking spaces.
{
  const { p, errors } = await openDemo({ width: 1280, height: 800 });
  const out = await p.evaluate(() => { const md = window.auroraEditors.top.getPlugin('markdown'); return { two: md.fromMarkdown('- outer\n  - inner'), four: md.fromMarkdown('- outer\n    - inner'), nbsp: md.fromMarkdown('- outer\n\u00a0\u00a0\u00a0\u00a0- inner') }; });
  const want = '<ul><li>outer<ul><li>inner</li></ul></li></ul>';
  check(out.two === want && out.four === want && out.nbsp === want, 'converter nests two-space, four-space and non-breaking indents');
  check(errors.length === 0, 'no page errors in converter check');
  await p.context().close();
}

// 3. The search footer keeps its notice inside the footer at every width.
for (const vp of [{ width: 1280, height: 800 }, { width: 768, height: 900 }, { width: 375, height: 812 }]) {
  const { p, errors } = await openDemo(vp);
  // Open the bar directly: on narrow widths the toolbar folds its commands into More.
  await p.evaluate(() => { const ed = window.auroraEditors.top; ed.notify('Found 3 matches', 'ok', 60000); ed.openSearch(); });
  await p.waitForTimeout(400);
  const m = await p.evaluate(() => {
    const top = window.auroraEditors.top; const st = top.root.querySelector('.aurora-status');
    const n = top.statusLeft.getBoundingClientRect(), s = st.getBoundingClientRect(), r = top.statusRight.getBoundingClientRect();
    return { wideShown: !top.statusWide.hidden && top.statusWide.getBoundingClientRect().width > 0, noticeW: Math.round(n.width), insideFooter: n.left >= s.left - 1 && n.right <= s.right + 1, inViewport: n.right <= window.innerWidth + 1, rightEdgeGap: Math.round(s.right - r.right), rightTextAlign: getComputedStyle(top.statusRight).textAlign };
  });
  check(m.wideShown, `search footer at ${vp.width}px: search bar is open in the wide slot`);
  check(m.noticeW > 60 && m.insideFooter && m.inViewport, `search footer at ${vp.width}px: notice visible inside the footer (${m.noticeW}px wide)`);
  if (vp.width > 640) check(m.rightEdgeGap >= 9 && m.rightEdgeGap <= 11 && m.rightTextAlign === 'right', `search footer at ${vp.width}px: right info stays right-aligned (gap ${m.rightEdgeGap}px)`);
  check(errors.length === 0, `search footer at ${vp.width}px: no page errors`);
  await p.context().close();
}

// 4. Code samples wrap on a phone: no sideways page overflow on the demo or the example pages.
for (const url of ['/index.html', '/examples/auto-hide-toolbar.html', '/examples/image-resize.html', '/examples/track-changes.html']) {
  const p = await b.newPage({ viewport: { width: 375, height: 812 } });
  await p.goto(base + url, { waitUntil: 'load' }); await p.waitForTimeout(1500);
  const ok = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  check(ok, `${url} at 375px: no sideways page overflow`);
  await p.close();
}

console.log(`--- ${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
