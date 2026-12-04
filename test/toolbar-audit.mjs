import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });
const rows = await p.evaluate(() => {
  const tb = window.auroraEditors.top.toolbar;
  return [...tb.querySelectorAll('button, [role=button], .aurora-btn')].map(btn => {
    const hasSvg = !!btn.querySelector('svg');
    const txt = (btn.querySelector('.aurora-btn-text') ? btn.querySelector('.aurora-btn-text').textContent : btn.textContent).trim();
    return { cmd: btn.getAttribute('data-cmd') || '', label: (btn.getAttribute('aria-label') || txt).slice(0, 40), svg: hasSvg, text: txt.slice(0, 30), cls: btn.className.slice(0, 40) };
  });
});
const textOnly = rows.filter(r => !r.svg);
console.log('toolbar buttons:', rows.length, 'text-only (no svg):', textOnly.length);
textOnly.forEach(r => console.log('  ' + (r.cmd || '(no cmd)').padEnd(16) + ' label="' + r.label + '"  shows="' + r.text + '"'));
await b.close();
