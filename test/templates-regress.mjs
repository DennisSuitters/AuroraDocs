import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('templates'), null, { timeout: 15000 });
// Pure functions: one field per unique name, in order of first appearance.
const r = await p.evaluate(() => {
  const t = window.auroraEditors.top.getPlugin('templates');
  return {
    repeated: t.placeholders('<p>{{a}} {{b}} {{a}}</p>'),
    none: t.placeholders('<p>no fields here</p>'),
    spaced: t.placeholders('<p>{{ a }}</p>'),
    fill: t.fill('<p>{{name}}</p>', { name: '<b>x</b> & "y"' }),
    missing: t.fill('<p>[{{gone}}]</p>', {}),
  };
});
console.log(JSON.stringify(r));
note('a repeated name gets one field, in first-appearance order', JSON.stringify(r.repeated) === '["a","b"]', JSON.stringify(r.repeated));
note('a template with no placeholders has no fields', r.none.length === 0);
note('spaces inside braces still match', JSON.stringify(r.spaced) === '["a"]', JSON.stringify(r.spaced));
note('fill escapes markup in a value', r.fill === '<p>&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;</p>', r.fill);
note('a placeholder with no value becomes empty', r.missing === '<p>[]</p>', r.missing);
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS templates regression' : 'FAIL templates regression');
await b.close(); process.exit(ok ? 0 : 1);
