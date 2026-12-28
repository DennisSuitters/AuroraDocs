// Core editing additions: text case, list styles, spacing, date/time, search options, table sort
// and opt-in smart typography. Loads the readable core source files directly.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 700) : ''));
};

const pageFile = path.join(ROOT, '_core-additions-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>core additions</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="ed"></div><div id="smart"></div>
<script src="/js/auroradocs.js"></script>
<script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-format.js"></script>
<script src="/js/aurora-tables.js"></script>
<script src="/js/aurora-col-resize.js"></script>
<script src="/js/aurora-search.js"></script>
<script src="/js/aurora-wordcount.js"></script>
<script src="/js/aurora-ui.js"></script>
<script src="/js/aurorabox.min.js"></script>
<script src="/js/aurora-modals.js"></script>
<script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script>
window.ready = Promise.all([
  AuroraDocs.create('#ed', { id: 'core-additions', iconPath: '/icons/', langPath: '/lang/', initialContent: '<p>Start</p>' }),
  AuroraDocs.create('#smart', { id: 'core-smart', iconPath: '/icons/', langPath: '/lang/', initialContent: '<p></p>', smartTypography: true })
]).then(function (eds) { window.ed = eds[0]; window.smart = eds[1]; return true; });
</script></body></html>`);

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox']
});
const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(BASE + '/_core-additions-test.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await page.evaluate(() => window.ready);

  const textCase = await page.evaluate(() => {
    const ed = window.ed;
    const sel = (node, a, b) => {
      const r = document.createRange(); r.setStart(node, a); r.setEnd(node, b);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed._savedRange = r.cloneRange();
    };
    const cases = {};
    for (const mode of ['upper', 'lower', 'title', 'sentence']) {
      ed.setHTML('<p>hello WORLD</p>');
      sel(ed.editable.querySelector('p').firstChild, 0, 11);
      cases[mode] = { ok: ed.setTextCase(mode), text: ed.getText() };
    }
    ed.setHTML('<p>one word here</p>');
    const p = ed.editable.querySelector('p').firstChild;
    const r = document.createRange(); r.setStart(p, 5); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed._savedRange = r.cloneRange();
    const caretWord = { ok: ed.setTextCase('upper'), text: ed.getText() };
    return { cases, caretWord };
  });
  check('text case upper, lower, title and sentence transform the selection',
    textCase.cases.upper.text === 'HELLO WORLD' && textCase.cases.lower.text === 'hello world'
      && textCase.cases.title.text === 'Hello World' && textCase.cases.sentence.text === 'Hello world'
      && Object.values(textCase.cases).every((c) => c.ok), JSON.stringify(textCase));
  check('text case works on the word at a collapsed caret',
    textCase.caretWord.ok && textCase.caretWord.text === 'one WORD here', JSON.stringify(textCase.caretWord));

  const listStyle = await page.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<ol><li>One</li><li>Two</li></ol><p>gap</p><ol><li>Next</li></ol><ul><li>A</li></ul>');
    const put = (node) => {
      const r = document.createRange(); r.setStart(node.firstChild || node, 0); r.collapse(true);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed._savedRange = r.cloneRange();
    };
    const lists = ed.editable.querySelectorAll('ol,ul');
    put(lists[0].querySelector('li'));
    const set = ed.setListStyle({ start: 3, numbering: 'upper-roman' });
    const state = ed.getListStyle();
    const html1 = ed.getHTML();
    put(lists[1].querySelector('li'));
    const continued = ed.setListStyle({ continue: true });
    const second = lists[1].getAttribute('start');
    const secondType = lists[1].getAttribute('type');
    put(lists[2].querySelector('li'));
    const bulletSet = ed.setListStyle({ bullet: 'square' });
    const bullet = ed.getListStyle();
    const html2 = ed.getHTML();
    // Build a connected list so continue numbering has a previous list to count.
    ed.setHTML('<ol start="4" type="a"><li>One</li><li>Two</li></ol><ol><li>Next</li></ol>');
    const two = ed.editable.querySelectorAll('ol');
    put(two[1].querySelector('li'));
    ed.setListStyle({ continue: true });
    const connected = { start: two[1].getAttribute('start'), type: two[1].getAttribute('type') };
    // Zero is a valid start and empty numbering clears back to decimal.
    ed.setHTML('<ol><li>One</li><li>Two</li></ol>');
    const one = ed.editable.querySelector('ol');
    put(one.querySelector('li'));
    const zeroSet = ed.setListStyle({ start: 0 });
    const zeroState = ed.getListStyle();
    ed.setListStyle({ numbering: 'upper-alpha' });
    const clearedSet = ed.setListStyle({ numbering: '' });
    const clearedType = one.getAttribute('type');
    return { set, state, html1, continued, second, secondType, bulletSet, bullet, html2, connected,
      zeroSet, zeroState, zeroHtml: ed.getHTML(), clearedSet, clearedType };
  });
  check('ordered list start and numbering survive saving',
    listStyle.set && listStyle.state && listStyle.state.start === 3 && listStyle.state.numbering === 'upper-roman'
      && /<ol[^>]*start="3"/.test(listStyle.html1) && /<ol[^>]*type="I"/.test(listStyle.html1),
    JSON.stringify(listStyle));
  check('continue numbering uses the previous list count and type',
    listStyle.connected.start === '6' && listStyle.connected.type === 'a', JSON.stringify(listStyle.connected));
  check('bullet list style is saved as list-style',
    listStyle.bulletSet && listStyle.bullet && listStyle.bullet.bullet === 'square'
      && /list-style:\s*square/.test(listStyle.html2), JSON.stringify({ bullet: listStyle.bullet, html: listStyle.html2 }));
  check('list start zero round-trips and empty numbering clears the type',
    listStyle.zeroSet && listStyle.zeroState && listStyle.zeroState.start === 0
      && /<ol[^>]*start="0"/.test(listStyle.zeroHtml)
      && listStyle.clearedSet && listStyle.clearedType === null
      && !/type="undefined"/.test(listStyle.zeroHtml), JSON.stringify(listStyle));

  const spacing = await page.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<p>Spaced paragraph</p>');
    const p = ed.editable.querySelector('p');
    const r = document.createRange(); r.setStart(p.firstChild, 0); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed._savedRange = r.cloneRange();
    const set = ed.setSpacing({ lineHeight: '1.5', letterSpacing: '0.05em', wordSpacing: '0.1em',
      marginBefore: '4px', marginAfter: '12px', firstLineIndent: '2em' });
    const got = ed.getSpacing();
    const html = ed.getHTML();
    const invalid = ed.setSpacing({ lineHeight: 'nope' });
    ed.setSpacing({ lineHeight: '', letterSpacing: '', wordSpacing: '', marginBefore: '', marginAfter: '', firstLineIndent: '' });
    const cleared = ed.getHTML();
    return { set, got, html, invalid, cleared };
  });
  check('paragraph and text spacing set all six properties and survive sanitising',
    spacing.set && spacing.got.lineHeight === '1.5' && spacing.got.letterSpacing === '0.05em'
      && spacing.got.wordSpacing === '0.1em' && spacing.got.marginBefore === '4px'
      && spacing.got.marginAfter === '12px' && spacing.got.firstLineIndent === '2em'
      && /line-height:\s*1\.5/.test(spacing.html) && /letter-spacing:\s*0\.05em/.test(spacing.html)
      && /word-spacing:\s*0\.1em/.test(spacing.html) && /margin-top:\s*4px/.test(spacing.html)
      && /margin-bottom:\s*12px/.test(spacing.html) && /text-indent:\s*2em/.test(spacing.html),
    JSON.stringify(spacing));
  check('invalid spacing is refused and clearing removes the styles',
    spacing.invalid === false && !/style=/.test(spacing.cleared), JSON.stringify({ cleared: spacing.cleared, invalid: spacing.invalid }));

  const popoverHidden = await page.evaluate(() => {
    const ed = window.ed;
    ed.runCommand('dateTime');
    const pop = document.querySelector('.aurora-popover');
    const row = pop && pop.querySelector('.aurora-command-row[hidden]');
    const display = row ? getComputedStyle(row).display : '';
    if (pop) ed._closePopover();
    return { found: !!row, display };
  });
  check('the date and time popover hides the field that the mode does not use',
    popoverHidden.found && popoverHidden.display === 'none', JSON.stringify(popoverHidden));

  const dateTime = await page.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<p></p>');
    const r = document.createRange(); r.selectNodeContents(ed.editable.querySelector('p')); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed._savedRange = r.cloneRange();
    const dateOK = ed.insertDateTime({ mode: 'date', date: '2026-12-26' });
    const dateHTML = ed.getHTML();
    const dateText = ed.getText();
    ed.setHTML('<p></p>');
    const r2 = document.createRange(); r2.selectNodeContents(ed.editable.querySelector('p')); r2.collapse(true);
    s.removeAllRanges(); s.addRange(r2); ed._savedRange = r2.cloneRange();
    const dtOK = ed.insertDateTime({ mode: 'datetime', date: '2026-12-26', time: '14:30' });
    const dtHTML = ed.getHTML();
    ed.setHTML('<p></p>');
    const r3 = document.createRange(); r3.selectNodeContents(ed.editable.querySelector('p')); r3.collapse(true);
    s.removeAllRanges(); s.addRange(r3); ed._savedRange = r3.cloneRange();
    const timeOK = ed.insertDateTime({ mode: 'time', time: '09:05' });
    const timeHTML = ed.getHTML();
    return { dateOK, dateHTML, dateText, dtOK, dtHTML, timeOK, timeHTML };
  });
  check('date, time and date-time insert a <time datetime> with localized text',
    dateTime.dateOK && /<time datetime="2026-12-26">.+<\/time>/.test(dateTime.dateHTML) && /2026/.test(dateTime.dateText)
      && dateTime.dtOK && /<time datetime="2026-12-26T14:30:00[+-]\d\d:\d\d">/.test(dateTime.dtHTML)
      && dateTime.timeOK && /<time datetime="09:05">/.test(dateTime.timeHTML), JSON.stringify(dateTime));

  const search = await page.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<p>cat catalog cat</p><p>Other cat</p>');
    const first = ed.editable.querySelector('p').firstChild;
    const r = document.createRange(); r.setStart(first, 0); r.setEnd(first, first.length);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed._savedRange = r.cloneRange();
    ed.openSearch('cat');
    ed.setSearchOptions({ wholeWord: true });
    const whole = ed.searchCount();
    ed.setSearchOptions({ wholeWord: false, regex: true });
    ed.openSearch('c.t');
    const regexCount = ed.searchCount();
    ed.openSearch('(');
    const invalid = { count: ed.searchCount(), text: ed.statusWide.querySelector('.aurora-search-count').textContent };
    ed.setSearchOptions({ regex: false, wholeWord: true, selectionOnly: true });
    ed.closeSearch();
    s.removeAllRanges(); s.addRange(r); ed._savedRange = r.cloneRange();
    ed.openSearch('cat');
    // openSearch captures the current selection when selectionOnly is already checked.
    const selected = ed.searchCount();
    const opts = ed.searchOptions();
    ed.closeSearch();
    return { whole, regexCount, invalid, selected, opts };
  });
  check('whole word and selection-only search limit matches',
    search.whole === 2 && search.selected === 2 && search.opts.wholeWord === true
      && search.opts.selectionOnly === true, JSON.stringify(search));
  check('regular expression search counts matches and reports an invalid pattern',
    search.regexCount === 4 && search.invalid.count === 0
      && /invalid/i.test(search.invalid.text || ''), JSON.stringify(search));

  const tableSort = await page.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<table><thead><tr><th>Name</th><th>Score</th></tr></thead><tbody>'
      + '<tr><td>Bob</td><td>2</td></tr><tr><td>Alice</td><td>10</td></tr><tr><td>Carol</td><td>1</td></tr></tbody></table>');
    const cell = ed.editable.querySelector('tbody tr:nth-child(1) td:nth-child(2)');
    const r = document.createRange(); r.setStart(cell.firstChild, 0); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed._savedRange = r.cloneRange();
    const asc = ed.tableSort('asc');
    const ascRows = [...ed.editable.querySelectorAll('tbody tr')].map((tr) => tr.cells[0].textContent);
    const header = ed.editable.querySelector('thead th').textContent;
    const desc = ed.tableSort('desc');
    const descRows = [...ed.editable.querySelectorAll('tbody tr')].map((tr) => tr.cells[0].textContent);
    ed.setHTML('<table><tbody><tr><td colspan="2">A</td></tr><tr><td>B</td><td>C</td></tr></tbody></table>');
    const c2 = ed.editable.querySelector('td');
    const r2 = document.createRange(); r2.setStart(c2.firstChild, 0); r2.collapse(true);
    s.removeAllRanges(); s.addRange(r2); ed._savedRange = r2.cloneRange();
    const merged = ed.tableSort('asc');
    return { asc, ascRows, header, desc, descRows, merged };
  });
  check('table sort orders numeric cells and keeps the header row',
    tableSort.asc && tableSort.header === 'Name' && tableSort.ascRows.join(',') === 'Carol,Bob,Alice'
      && tableSort.desc && tableSort.descRows.join(',') === 'Alice,Bob,Carol', JSON.stringify(tableSort));
  check('table sort refuses a table with merged cells', tableSort.merged === false, JSON.stringify(tableSort));

  // Smart typography: type through the real keyboard so input events fire.
  await page.evaluate(() => {
    const ed = window.smart;
    ed.setHTML('<p><br></p>');
    ed.focus();
    const p = ed.editable.querySelector('p');
    const r = document.createRange(); r.setStart(p, 0); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed._savedRange = r.cloneRange();
  });
  await page.keyboard.type('"hello" -- ...');
  const smart = await page.evaluate(() => ({
    text: window.smart.getText(), html: window.smart.getHTML()
  }));
  check('smart typography converts quotes, dashes and ellipsis while typing',
    smart.text.includes('\u201Chello\u201D') && smart.text.includes('\u2013') && smart.text.includes('\u2026'),
    JSON.stringify(smart));
  await page.waitForTimeout(500);
  const undone = await page.evaluate(() => { window.smart.undo(); return window.smart.getText(); });
  check('one undo reverts the whole smart typography typing run', undone === '', undone);
} catch (err) {
  check('the core additions test completes without throwing', false, err && err.stack ? err.stack : String(err));
} finally {
  await browser.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already removed */ }
}
console.log(`${ok}/${total} core addition checks pass`);
process.exit(ok === total ? 0 : 1);
