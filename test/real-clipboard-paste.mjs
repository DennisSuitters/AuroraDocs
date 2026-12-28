// Real clipboard paste: writes HTML to the system clipboard with the Clipboard API, then sends a real Ctrl+V
// so the browser fires its own paste event. Covers Excel-format and Word-format HTML, and a paste inside a
// tracked deletion. Uses the office-paste example (which loads the spreadsheet and Office paste plugins).
import { chromium } from 'playwright-core';
const base = process.env.AD_BASE || process.env.AURORA_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (detail ? '  ' + detail : '')); };

// Excel-format clipboard HTML (the markers Excel writes: the Excel namespace, x:num, x:str, and a merged cell).
const EXCEL = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta name=ProgId content=Excel.Sheet><meta name=Generator content="Microsoft Excel 16"></head><body><!--StartFragment--><table border=0 cellpadding=0 cellspacing=0 width=300 style='border-collapse:collapse'>
<col width=100><col width=100><col width=100>
<tr><td style='font-weight:700;text-align:center'>Item</td><td style='font-weight:700'>Qty</td><td style='font-weight:700'>Price</td></tr>
<tr><td>Apples</td><td x:num>3</td><td x:num>1.5</td></tr>
<tr><td colspan=2 style='text-align:center'>Merged note</td><td x:num>9</td></tr>
</table><!--EndFragment--></body></html>`;
// Word-format clipboard HTML (the Word namespace, ProgId Word.Document, and Mso classes).
const WORD = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta name=ProgId content=Word.Document><meta name=Generator content="Microsoft Word 15"></head><body><!--StartFragment-->
<p class=MsoTitle style='font-family:"Calibri Light"'>Quarterly report</p>
<p class=MsoNormal><span style='font-family:Calibri'>Revenue <b>rose</b> this quarter.</span></p>
<h2 class=MsoHeading2 style='mso-style-name:"Heading 2"'>Next steps</h2>
<p class=MsoListParagraph style='mso-list:l0 level1 lfo1'><span>Review the budget.</span></p>
<!--EndFragment--></body></html>`;

async function writeClipboard(page, html, text) {
  return page.evaluate(async ({ html, text }) => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
      return 'ok';
    } catch (e) { return 'failed: ' + e.message; }
  }, { html, text });
}

const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', e => errors.push(e.message));
await p.goto(base + '/examples/spreadsheet-map.html', { waitUntil: 'load' });
await p.waitForFunction(() => window.editor && window.editor.getPlugin, null, { timeout: 15000 });
await p.waitForTimeout(300);
const ed = p.locator('.aurora-editable').first();

async function resetEditor(html) {
  await p.evaluate((h) => { const e = document.querySelector('.aurora-editable'); e.innerHTML = h; e.focus(); }, html);
  await p.evaluate(() => { const e = document.querySelector('.aurora-editable'); const r = document.createRange(); r.selectNodeContents(e); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
}

// 1. Excel: real clipboard, real Ctrl+V.
await resetEditor('<p>Before</p>');
check('clipboard accepted Excel HTML', (await writeClipboard(p, EXCEL, 'Item\tQty\tPrice')) === 'ok');
await ed.click();
await p.evaluate(() => { const e = document.querySelector('.aurora-editable'); const r = document.createRange(); r.selectNodeContents(e); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
await p.keyboard.press('Control+V');
await p.waitForTimeout(400);
const afterExcel = await p.evaluate(() => document.querySelector('.aurora-editable').innerHTML);
check('Excel paste becomes a table', /<table/i.test(afterExcel), afterExcel.slice(0, 160));
check('Excel table keeps all data cells', /Apples/.test(afterExcel) && /Merged note/.test(afterExcel) && /1\.5/.test(afterExcel));
check('Excel table has a merged cell (colspan)', /colspan="2"/.test(afterExcel));
check('Excel column widths are kept (colgroup with the sheet widths)', /<colgroup>[\s\S]*width:\s*100px[\s\S]*width:\s*100px[\s\S]*<\/colgroup>/.test(afterExcel), afterExcel.slice(afterExcel.indexOf('<colgroup'), afterExcel.indexOf('<colgroup') + 120));
check('Excel cell alignment is kept (centre on the header cell)', /text-align:\s*center/.test(afterExcel));
check('Excel styling is stripped (no x:num or Excel classes)', !/x:num|x:str|class=["']?xl/i.test(afterExcel));

// 2. Word: real clipboard, real Ctrl+V, on the page that enables the Office-paste plugin.
const wp = await ctx.newPage();
const wErrors = []; wp.on('pageerror', e => wErrors.push(e.message));
await wp.goto(base + '/examples/office-paste.html', { waitUntil: 'load' });
await wp.waitForTimeout(800);
const wed = wp.locator('.aurora-editable').first();
async function resetWord(html) {
  await wp.evaluate((h) => { const e = document.querySelector('.aurora-editable'); e.innerHTML = h; e.focus(); }, html);
  await wp.evaluate(() => { const e = document.querySelector('.aurora-editable'); const r = document.createRange(); r.selectNodeContents(e); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
}
await resetWord('<p>Before</p>');
await resetEditor('<p>Before</p>');
check('clipboard accepted Word HTML', (await writeClipboard(wp, WORD, 'Quarterly report')) === 'ok');
await wed.click();
await wp.evaluate(() => { const e = document.querySelector('.aurora-editable'); const r = document.createRange(); r.selectNodeContents(e); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
await wp.keyboard.press('Control+V');
await wp.waitForTimeout(400);
// Word paste opens the Office dialog; the default choice keeps headings, lists and styles.
const dialog = await wp.locator('.aurora-dialog').count();
if (dialog) { const insert = wp.locator('.aurora-dialog button', { hasText: /insert|einfügen/i }).first(); if (await insert.count()) await insert.click(); await wp.waitForTimeout(300); }
const afterWord = await wp.evaluate(() => document.querySelector('.aurora-editable').innerHTML);
check('Word paste inserts the text', /Quarterly report/.test(afterWord) && /Revenue/.test(afterWord), afterWord.slice(0, 160));
check('Word heading becomes an h2', /<h2[^>]*>\s*Next steps/i.test(afterWord));
check('Word Mso classes are removed', !/class=["']?Mso/i.test(afterWord));
check('Word bold is kept', /<b>rose<\/b>|<strong>rose<\/strong>/.test(afterWord));

// 3. Real Ctrl+V inside a tracked deletion, on the track-changes example (the page that loads the plugin).
const tp = await ctx.newPage();
const tErrors = []; tp.on('pageerror', e => tErrors.push(e.message));
await tp.goto(base + '/examples/track-changes.html', { waitUntil: 'load' });
await tp.waitForFunction(() => window.editor && window.track, null, { timeout: 15000 });
await tp.waitForTimeout(300);
await tp.evaluate(() => { window.track.setEnabled(true); });
await tp.evaluate(() => {
  const e = document.querySelector('.aurora-editable');
  e.innerHTML = '<p id="t">keep gone here</p>';
  e.focus();
  const r = document.createRange(); r.setStart(document.getElementById('t').firstChild, 9); r.collapse(true);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
});
for (let i = 0; i < 4; i++) await tp.keyboard.press('Backspace');
await tp.waitForTimeout(150);
const delState = await tp.evaluate(() => document.querySelector('.aurora-editable').innerHTML);
check('deletion is tracked before the paste', /<del[^>]*>gone<\/del>/.test(delState), delState.slice(0, 120));
check('clipboard accepted HTML for the in-deletion paste', (await writeClipboard(tp, '<span>PASTED</span>', 'PASTED')) === 'ok');
await tp.evaluate(() => { const d = document.querySelector('.aurora-editable del'); const r = document.createRange(); r.setStart(d.firstChild, 2); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
await tp.keyboard.press('Control+V');
await tp.waitForTimeout(300);
const afterTrackPaste = await tp.evaluate(() => document.querySelector('.aurora-editable').innerHTML);
check('real paste inside a deletion is a tracked insertion after it', /<del[^>]*>gone<\/del><ins[^>]*>PASTED<\/ins>/.test(afterTrackPaste), afterTrackPaste.slice(0, 180));
check('no page errors on the track-changes page', tErrors.length === 0, tErrors.join(' | '));
await tp.close();
check('no page errors on the spreadsheet page', errors.length === 0, errors.join(' | '));
check('no page errors on the Office-paste page', wErrors.length === 0, wErrors.join(' | '));

await b.close();
const ok = results.every(Boolean);
console.log(ok ? 'REAL CLIPBOARD PASTE CHECK PASSED (' + results.length + ')' : 'REAL CLIPBOARD PASTE CHECK FAILED');
process.exit(ok ? 0 : 1);
