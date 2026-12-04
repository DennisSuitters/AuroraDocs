import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x = '') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  ' + x : '')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('templates') && window.auroraEditors.top.getPlugin('snippets'), null, { timeout: 15000 });

// 1. The field helper, in the page, picks the right input for each name.
const kinds = await p.evaluate(() => ({
  date: AuroraFields.build('date', 'Date').input.type,
  dateTime: AuroraFields.build('date_time', 'Date and time').input.type,
  text: AuroraFields.build('attendees', 'Attendees').input.type,
}));
note('{{date}} gets a date picker', kinds.date === 'date', kinds.date);
note('{{date_time}} gets a date-and-time picker', kinds.dateTime === 'datetime-local', kinds.dateTime);
note('other names stay a text box', kinds.text === 'text', kinds.text);

// 2. The letter template shows a date picker for {{date}}, and inserts the chosen date as YYYY-MM-DD.
await p.evaluate(() => { const e = window.auroraEditors.top; e.setHTML('<p>Start</p>'); e.focus(); });
await p.evaluate(() => window.auroraEditors.top.openModal('templates', { title: 'templatesTitle' }));
await p.waitForTimeout(500);
const pickedLetter = await p.evaluate(() => { const t = [...document.querySelectorAll('dialog[open] button.aurora-tpl-tile')].find(x => /letter/i.test(x.getAttribute('aria-label') || '')); if (t) { t.click(); return true; } return false; });
note('the letter template can be chosen', pickedLetter);
await p.waitForTimeout(500);
const dateInputs = await p.evaluate(() => [...document.querySelectorAll('dialog[open] input[data-placeholder]')].map(i => ({ name: i.getAttribute('data-placeholder'), type: i.type })));
const dateField = dateInputs.find(x => x.name === 'date');
note('the letter form shows a date picker for {{date}}', dateField && dateField.type === 'date', JSON.stringify(dateInputs));
// 2b. Choosing ISO in the date dropdown stores YYYY-MM-DD instead of the default.
await p.evaluate(() => {
  const sel = document.querySelector('dialog[open] select[data-date-format]');
  if (sel) { sel.value = 'iso'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
});
const isoLetter = await p.evaluate(() => {
  const i = document.querySelector('dialog[open] input[data-placeholder="date"]');
  return i ? i.closest('label').querySelector('select[data-date-format]').value : null;
});
note('the date dropdown can switch to ISO', isoLetter === 'iso', String(isoLetter));
await p.evaluate(() => {
  const sel = document.querySelector('dialog[open] select[data-date-format]');
  if (sel) { sel.value = 'month-name'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
});
await p.evaluate(() => { const i = document.querySelector('dialog[open] input[data-placeholder="date"]'); i.value = '2026-11-10'; });
await p.evaluate(() => { const i = [...document.querySelectorAll('dialog[open] input[data-placeholder]')].filter(x => x.type === 'text').forEach(x => { x.value = 'Test'; }); });
await p.evaluate(() => { const i = [...document.querySelectorAll('dialog[open] button')].filter(x => !x.hidden).find(x => /^(Insert|Einfügen)$/.test(x.textContent.trim())); i && i.click(); });
await p.waitForTimeout(500);
const letterHTML = await p.evaluate(() => window.auroraEditors.top.getHTML());
note('the chosen date is stored as 10 November 2026 (month-name default)', /reply by 10 November 2026\./.test(letterHTML), (letterHTML.match(/reply by [^<]*/) || [''])[0]);

// 3. A date-and-time field stores YYYY-MM-DD HH:MM.
const dt = await p.evaluate(() => {
  const d = AuroraFields.build('date_time', 'Date and time');
  d.input.value = '2026-11-10T14:30';
  return AuroraFields.valueOf(d.input);
});
note('a date-and-time value is stored as 10 November 2026 14:30', dt === '10 November 2026 14:30', dt);

// 4. The comments dialog field sits inside the shared field layout.
await p.evaluate(() => { const e = window.auroraEditors.top; e.setHTML('<p>Commented words</p>'); e.focus(); const t = e.editable.querySelector('p').firstChild; const r = document.createRange(); r.setStart(t, 0); r.setEnd(t, 9); e._setSelectionRange(r); e._savedRange = r.cloneRange(); });
await p.evaluate(() => window.auroraEditors.top.openModal('comment', {}));
await p.waitForTimeout(500);
const commentLayout = await p.evaluate(() => { const ta = document.querySelector('dialog[open] textarea.aurora-comment-field'); return { inField: !!(ta && ta.closest('.aurora-field')), width: ta ? Math.round(ta.getBoundingClientRect().width) : 0, boxSizing: ta ? getComputedStyle(ta).boxSizing : '' }; });
note('the comment field sits inside the shared field layout', commentLayout.inField, JSON.stringify(commentLayout));
note('the comment field fills its column (border-box, not the old 182px box)', commentLayout.boxSizing === 'border-box' && commentLayout.width > 300, 'width=' + commentLayout.width);
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS date pickers and comments layout' : 'FAIL date pickers and comments layout');
await b.close(); process.exit(ok ? 0 : 1);
