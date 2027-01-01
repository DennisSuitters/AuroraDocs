// axe-core audit of the text menu bar (toolbarStyle: 'text') on the top demo editor, light and dark.
import { chromium } from 'playwright-core';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const axe = fs.readFileSync(path.join(ROOT, 'node_modules/axe-core/axe.min.js'), 'utf8');
let ok = true;
const b = await chromium.launch({ executablePath: process.env.CHROME || process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
await p.waitForTimeout(300);
for (const theme of ['light', 'dark']) {
  if (theme === 'dark') {
    await p.evaluate(() => { const e = window.auroraEditors.top; e.root.classList.add('aurora-theme-dark'); e.root.classList.remove('aurora-theme-light'); });
    await p.waitForTimeout(250); // let the 0.15 s colour transition finish before axe reads colours
  }
  await p.evaluate(axe);
  const res = await p.evaluate(async () => {
    const tb = window.auroraEditors.top.toolbar.querySelector('.aurora-menubar');
    const r = await axe.run(tb, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] });
    return r.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help }));
  });
  const pass = res.length === 0;
  if (!pass) ok = false;
  console.log((pass ? 'PASS' : 'FAIL') + '  menu bar axe, ' + theme + ' theme' + (pass ? '' : '  ' + JSON.stringify(res)));
}
await b.close();
console.log(ok ? 'MENUBAR AXE PASSED' : 'MENUBAR AXE FAILED');
process.exitCode = ok ? 0 : 1;
