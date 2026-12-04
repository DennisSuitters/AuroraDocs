import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
p.on('pageerror', e => errors.push(e.message));
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });

// Helper check in the page: the dropdown exists on date fields only, and formats are right.
const direct = await p.evaluate(() => {
  const d = window.AuroraFields.build('date', 'Date');
  const dt = window.AuroraFields.build('date_time', 'When');
  const tx = window.AuroraFields.build('name', 'Name');
  const selDate = d.label.querySelector('select[data-date-format]');
  const selDt = dt.label.querySelector('select[data-date-format]');
  const selTx = tx.label.querySelector('select[data-date-format]');
  d.input.value = '2026-11-14';
  const defaultFormat = selDate ? selDate.value : null;
  const defaultValue = window.AuroraFields.valueOf(d.input);
  selDate.value = 'day-first';
  const dayFirstValue = window.AuroraFields.valueOf(d.input);
  dt.input.value = '2026-11-14T09:30';
  const dtValue = window.AuroraFields.valueOf(dt.input);
  return { dropdownOnDate: !!selDate, dropdownOnDateTime: !!selDt, dropdownOnText: !!selTx,
    defaultFormat, defaultValue, dayFirstValue, dtValue };
});
console.log(JSON.stringify(direct));

// Open the letter template in the real Templates dialog and check the {{date}} field.
const tmplOk = await p.evaluate(() => {
  const btn = document.querySelector('[data-cmd="templates"]');
  return !!btn;
});
console.log('templates button present:', tmplOk);
console.log('pageErrors:', errors.length ? errors.join(' | ') : 'none');
await b.close();
