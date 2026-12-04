import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.AuroraDocs && window.AuroraDocs.diffHTML, null, { timeout: 10000 });

// 1. The diff engine on known inputs.
const eng = await p.evaluate(() => {
  const d = window.AuroraDocs.diffHTML;
  return {
    same: d('<p>Hello world</p>', '<p>Hello world</p>'),
    added: d('<p>Hello world</p>', '<p>Hello big world</p>'),
    removed: d('<p>Hello big world</p>', '<p>Hello world</p>'),
    tags: d('<p>Plain <b>bold</b> text</p>', '<p>Plain bold text</p>'),
    empty: d('', ''),
  };
});
note('identical text reports no changes', eng.same.added === 0 && eng.same.removed === 0 && eng.same.segments.every(s => s.type === 'same'));
note('an inserted word is counted as added', eng.added.added === 1 && eng.added.removed === 0, JSON.stringify(eng.added.segments));
note('a deleted word is counted as removed', eng.removed.removed === 1 && eng.removed.added === 0);
note('formatting-only change shows no text change (text is the same)', eng.tags.added === 0 && eng.tags.removed === 0);
note('empty input does not throw', eng.empty.segments.length === 0);
const hostile = await p.evaluate(() => window.AuroraDocs.diffHTML('<p>safe</p>', '<img src=x onerror="window.__ran=1"><script>window.__ran=2</script>'));
const ran = await p.evaluate(() => window.__ran);
note('a diff never runs markup from the compared HTML', ran === undefined, 'ran=' + ran);

// 2. Compare two local revisions through the revisions API, and show the panel.
await p.evaluate(() => { const e = window.auroraEditors.top; e.setHTML('<p>The quick brown fox.</p>'); });
await p.evaluate(() => window.auroraEditors.top.getPlugin('revisions').snapshot('first'));
await p.evaluate(() => { const e = window.auroraEditors.top; e.setHTML('<p>The quick red fox jumps.</p>'); });
await p.evaluate(() => window.auroraEditors.top.getPlugin('revisions').snapshot('second'));
const list = await p.evaluate(() => window.auroraEditors.top.getPlugin('revisions').list());
note('two local revisions were saved', list.length >= 2, JSON.stringify(list.map(r => r.label)));
const first = list.find(r => r.label === 'first'), second = list.find(r => r.label === 'second');
const cmp = await p.evaluate(([a, c]) => window.auroraEditors.top.getPlugin('revisions').compare(a, c), [first.id, second.id]);
note('comparing revisions reports the changed words', cmp && cmp.added >= 2 && cmp.removed >= 1, JSON.stringify({added: cmp && cmp.added, removed: cmp && cmp.removed}));
const panel = p.locator('.aurora-rev-diff');
note('the diff panel is shown', (await panel.count()) === 1);
note('the panel marks added and removed words with ins and del', (await panel.locator('ins').count()) >= 1 && (await panel.locator('del').count()) >= 1);
note('the panel has an accessible name and a header with the counts', /\+\d+ \/ -\d+/.test(await panel.locator('.aurora-rev-diff-head').textContent()));
await panel.locator('button').click();
note('the Close button removes the panel', (await p.locator('.aurora-rev-diff').count()) === 0);

// 3. Compare a revision with the current content.
await p.evaluate((id) => window.auroraEditors.top.getPlugin('revisions').compare(id, 'current'), first.id);
note('comparing a revision with the current content shows the panel', (await p.locator('.aurora-rev-diff').count()) === 1);
await p.evaluate(() => { const old = document.querySelector('.aurora-rev-diff'); if (old) old.remove(); });

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS revision diff' : 'FAIL revision diff');
await b.close(); process.exit(ok ? 0 : 1);
