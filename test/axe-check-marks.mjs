import { chromium } from 'playwright-core';
import { createRequire } from 'module';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const require = createRequire(import.meta.url);
const axeSrc = require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('direction'), null, { timeout: 10000 });
await p.addScriptTag({ content: axeSrc });
const run = () => p.evaluate(async () => {
  const r = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] });
  return r.violations.map(v => v.id + '(' + v.nodes.length + ')');
});
// Clean content: a labelled image and a named link. The checker marks are on, so any violation here is real.
await p.evaluate(() => { const e = window.auroraEditors.top; e.setHTML('<h1>T</h1><h2>Section</h2><p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="A small grey square"></p><p><a href="/x">Read more</a></p>'); });
await p.evaluate(() => { window.auroraEditors.top.getPlugin('a11y-check').run(); window.auroraEditors.top.getPlugin('link-check').run({ remote: false }); });
await p.waitForTimeout(200);
const clean = await run();
console.log('clean content, marks on:', clean.length ? 'violations: ' + clean.join(', ') : 'PASS zero violations');
// Bad content on purpose: an image with no alt and an empty link. The audit should catch them, and the checkers already flag them.
await p.evaluate(() => { const e = window.auroraEditors.top; e.setHTML('<p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></p><p><a href="/x"></a></p>'); });
await p.evaluate(() => { window.auroraEditors.top.getPlugin('a11y-check').run(); window.auroraEditors.top.getPlugin('link-check').run({ remote: false }); });
await p.waitForTimeout(200);
const bad = await run();
console.log('bad content on purpose:', bad.length ? 'audit reports ' + bad.join(', ') : 'audit reports none');
const cleanOk = clean.length === 0;
console.log(cleanOk ? 'PASS clean content has zero axe violations with check marks showing' : 'FAIL clean content has violations');
await b.close(); process.exit(cleanOk ? 0 : 1);
