// Follow-ups for core formatting: grouped undo for typing runs, exact-selection letter/word
// spacing, sentence/title case across inline boundaries, and locale-aware typography and casing.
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

const pageFile = path.join(ROOT, '_format-followups-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>format followups</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="ed"></div><div id="auto"></div><div id="smart"></div>
<div id="smart-de"></div><div id="smart-fr"></div><div id="de"></div><div id="tr"></div>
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
  AuroraDocs.create('#ed', { id: 'fmt-ed', iconPath: '/icons/', langPath: '/lang/', initialContent: '<p>Start</p>' }),
  AuroraDocs.create('#auto', { id: 'fmt-auto', iconPath: '/icons/', langPath: '/lang/', initialContent: '<p></p>' }),
  AuroraDocs.create('#smart', { id: 'fmt-smart', iconPath: '/icons/', langPath: '/lang/', initialContent: '<p></p>', smartTypography: true }),
  AuroraDocs.create('#smart-de', { id: 'fmt-smart-de', iconPath: '/icons/', langPath: '/lang/', lang: 'de', initialContent: '<p></p>', smartTypography: true }),
  AuroraDocs.create('#smart-fr', { id: 'fmt-smart-fr', iconPath: '/icons/', langPath: '/lang/', lang: 'fr', initialContent: '<p></p>', smartTypography: true }),
  AuroraDocs.create('#de', { id: 'fmt-de', iconPath: '/icons/', langPath: '/lang/', lang: 'de', initialContent: '<p></p>' }),
  AuroraDocs.create('#tr', { id: 'fmt-tr', iconPath: '/icons/', langPath: '/lang/', lang: 'tr', initialContent: '<p></p>' })
]).then(function (eds) {
  window.ed = eds[0]; window.auto = eds[1]; window.smart = eds[2];
  window.smartDe = eds[3]; window.smartFr = eds[4]; window.de = eds[5]; window.tr = eds[6];
  return true;
});
</script></body></html>`);

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox']
});
const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(BASE + '/_format-followups-test.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await page.evaluate(() => window.ready);

  const caretTo = (edExpr) => page.evaluate((expr) => {
    const ed = eval(expr);
    ed.focus();
    const p = ed.editable.querySelector('p') || ed.editable;
    const r = document.createRange();
    r.setStart(p, 0); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed._savedRange = r.cloneRange();
  }, edExpr);

  // 1a. Smart typography typing run is one undo step.
  await page.evaluate(() => { window.smart.setHTML('<p><br></p>'); });
  await caretTo('window.smart');
  await page.keyboard.type('"hello" -- ...');
  await page.waitForTimeout(600);
  const smartTyped = await page.evaluate(() => window.smart.getText());
  await page.evaluate(() => window.smart.undo());
  const smartUndone = await page.evaluate(() => window.smart.getText());
  await page.evaluate(() => window.smart.redo());
  const smartRedone = await page.evaluate(() => window.smart.getText());
  check('smart typography converts while typing', smartTyped.includes('\u201Chello\u201D')
    && smartTyped.includes('\u2013') && smartTyped.includes('\u2026'), smartTyped);
  check('one undo reverts the whole smart typography typing run', smartUndone === '', JSON.stringify(smartUndone));
  check('redo restores the converted typing run', smartRedone === smartTyped, JSON.stringify({ smartTyped, smartRedone }));

  // 1b. Autolink while typing is part of the same typing run.
  await page.evaluate(() => { window.auto.setHTML('<p><br></p>'); });
  await caretTo('window.auto');
  await page.keyboard.type('https://example.com ');
  await page.waitForTimeout(600);
  const autoLinked = await page.evaluate(() => ({
    anchor: !!window.auto.editable.querySelector('a'),
    html: window.auto.getHTML()
  }));
  await page.evaluate(() => window.auto.undo());
  const autoUndone = await page.evaluate(() => ({
    anchor: !!window.auto.editable.querySelector('a'),
    text: window.auto.getText()
  }));
  check('typed URL becomes a link on the space', autoLinked.anchor, autoLinked.html);
  check('one undo reverts the typed URL and its link', !autoUndone.anchor && autoUndone.text === '', JSON.stringify(autoUndone));

  // 2. Spacing on a partial selection applies letter/word spacing to the selected text only.
  const spacing = await page.evaluate(() => {
    const ed = window.ed;
    const selectText = (node, a, b) => {
      const r = document.createRange(); r.setStart(node, a); r.setEnd(node, b);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed._savedRange = r.cloneRange();
    };
    const caret = (node, o) => {
      const r = document.createRange(); r.setStart(node, o); r.collapse(true);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed._savedRange = r.cloneRange();
    };
    ed.setHTML('<p>one two three</p>');
    let p = ed.editable.querySelector('p');
    let text = p.firstChild;
    selectText(text, 4, 7);
    const setInline = ed.setSpacing({ letterSpacing: '2px', wordSpacing: '4px' });
    const htmlInline = ed.getHTML();
    const atTwo = ed.getSpacing();
    const beforeTwo = ed.editable.querySelector('p').firstChild;
    caret(beforeTwo, 1);
    const atOne = ed.getSpacing();
    const spans = [...ed.editable.querySelectorAll('p span')];
    const styledText = spans.map((el) => el.textContent).join('|');
    const tree = document.createTreeWalker(ed.editable, NodeFilter.SHOW_TEXT);
    let twoText = null, walkNode;
    while ((walkNode = tree.nextNode())) if (walkNode.data === 'two') twoText = walkNode;
    selectText(twoText, 0, 3);
    const cleared = ed.setSpacing({ letterSpacing: '', wordSpacing: '' });
    const htmlCleared = ed.getHTML();
    ed.setHTML('<p>one two three</p>');
    p = ed.editable.querySelector('p');
    text = p.firstChild;
    selectText(text, 4, 7);
    const setMixed = ed.setSpacing({ lineHeight: '1.8', letterSpacing: '1px' });
    const htmlMixed = ed.getHTML();
    const mixedAtTwo = ed.getSpacing();
    const mixedBefore = ed.editable.querySelector('p').outerHTML;
    ed.undo();
    const htmlUndone = ed.getHTML();
    return { setInline, htmlInline, atTwo, atOne, styledText, cleared, htmlCleared,
      setMixed, htmlMixed, mixedAtTwo, mixedBefore, htmlUndone };
  });
  check('partial selection wraps only the selected text with letter and word spacing',
    spacing.setInline && /letter-spacing:\s*2px/.test(spacing.htmlInline)
      && /word-spacing:\s*4px/.test(spacing.htmlInline)
      && spacing.htmlInline.startsWith('<p>one <span') && spacing.htmlInline.endsWith('</span> three</p>')
      && spacing.styledText.split('|').every((t) => t === 'two'),
    JSON.stringify({ html: spacing.htmlInline, styledText: spacing.styledText }));
  check('getSpacing reads letter and word spacing at the selected text and not outside it',
    spacing.atTwo.letterSpacing === '2px' && spacing.atTwo.wordSpacing === '4px'
      && spacing.atOne.letterSpacing === '' && spacing.atOne.wordSpacing === '',
    JSON.stringify({ atTwo: spacing.atTwo, atOne: spacing.atOne }));
  check('clearing inline spacing removes the span styles', spacing.cleared
    && !/letter-spacing|word-spacing/.test(spacing.htmlCleared) && /<p>one two three<\/p>/.test(spacing.htmlCleared),
    JSON.stringify(spacing.htmlCleared));
  check('line height still goes on the block while letter spacing stays on the selected text',
    spacing.setMixed && /<p style="line-height: 1\.8;?">one <span style="letter-spacing: 1px;?">two<\/span> three<\/p>/.test(spacing.htmlMixed)
      && spacing.mixedAtTwo.lineHeight === '1.8' && spacing.mixedAtTwo.letterSpacing === '1px',
    JSON.stringify({ html: spacing.htmlMixed, got: spacing.mixedAtTwo }));
  check('one undo reverts the spacing edit', spacing.htmlUndone === '<p>one two three</p>',
    JSON.stringify(spacing.htmlUndone));

  // 3. Sentence and title case carry state across inline boundaries.
  const caseAcross = await page.evaluate(() => {
    const ed = window.ed;
    const selectAll = () => {
      const p = ed.editable.querySelector('p');
      const r = document.createRange(); r.selectNodeContents(p);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed._savedRange = r.cloneRange();
    };
    ed.setHTML('<p>hello <strong>world. next</strong> word</p>');
    selectAll();
    const sentenceOK = ed.setTextCase('sentence');
    const sentence = ed.getText();
    ed.setHTML('<p><strong>hel</strong>lo <a href="https://example.com">wor</a>ld</p>');
    selectAll();
    const titleOK = ed.setTextCase('title');
    const title = ed.getText();
    return { sentenceOK, sentence, titleOK, title };
  });
  check('sentence case carries across bold text', caseAcross.sentenceOK
    && caseAcross.sentence === 'Hello world. Next word', JSON.stringify(caseAcross));
  check('title case treats a split word as one word', caseAcross.titleOK
    && caseAcross.title === 'Hello World', JSON.stringify(caseAcross));

  // 4. Locale-aware smart quotes and casing.
  await page.evaluate(() => { window.smartDe.setHTML('<p><br></p>'); });
  await caretTo('window.smartDe');
  await page.keyboard.type('"hallo" \'x\'');
  await page.waitForTimeout(50);
  const smartDe = await page.evaluate(() => window.smartDe.getText());
  check('German smart typography uses low opening and high closing quotes',
    smartDe.includes('\u201Ehallo\u201C') && smartDe.includes('\u201Ax\u2018'), JSON.stringify(smartDe));

  await page.evaluate(() => { window.smartFr.setHTML('<p><br></p>'); });
  await caretTo('window.smartFr');
  await page.keyboard.type('"salut"');
  await page.waitForTimeout(50);
  const smartFr = await page.evaluate(() => window.smartFr.editable.textContent);
  check('French smart typography uses guillemets with narrow no-break spaces',
    smartFr.includes('\u00AB\u202Fsalut\u202F\u00BB'), JSON.stringify(smartFr));

  const localeCase = await page.evaluate(() => {
    const selAll = (ed) => {
      const p = ed.editable.querySelector('p');
      const r = document.createRange(); r.selectNodeContents(p);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed._savedRange = r.cloneRange();
    };
    const de = window.de;
    de.setHTML('<p>die anwendung für recht</p>');
    selAll(de);
    de.setTextCase('title');
    const deTitle = de.getText();
    de.setHTML('<p>Äpfel und Öl</p>');
    selAll(de);
    de.setTextCase('lower');
    const deLower = de.getText();

    const tr = window.tr;
    tr.setHTML('<p>istanbul</p>');
    selAll(tr);
    tr.setTextCase('title');
    const trTitle = tr.getText();
    tr.setHTML('<p>istanbul</p>');
    selAll(tr);
    tr.setTextCase('upper');
    const trUpper = tr.getText();

    const ed = window.ed;
    ed.setHTML('<p>привет мир</p>');
    selAll(ed);
    ed.setTextCase('title');
    const cyrTitle = ed.getText();
    ed.setHTML('<p>привет мир</p>');
    selAll(ed);
    ed.setTextCase('sentence');
    const cyrSentence = ed.getText();
    return { deTitle, deLower, trTitle, trUpper, cyrTitle, cyrSentence };
  });
  check('German title case keeps word-internal capitals', localeCase.deTitle === 'Die Anwendung Für Recht',
    JSON.stringify(localeCase));
  check('locale lower case handles umlauts', localeCase.deLower === 'äpfel und öl', JSON.stringify(localeCase));
  check('Turkish title and upper case use dotted and dotless i', localeCase.trTitle === '\u0130stanbul'
    && localeCase.trUpper === '\u0130STANBUL', JSON.stringify(localeCase));
  check('Cyrillic text capitalizes in title and sentence case', localeCase.cyrTitle === 'Привет Мир'
    && localeCase.cyrSentence === 'Привет мир', JSON.stringify(localeCase));

  check('no page errors', errors.length === 0, errors.join('; '));
} catch (err) {
  check('the format follow-ups test completes without throwing', false, err && err.stack ? err.stack : String(err));
} finally {
  await browser.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already removed */ }
}
console.log(`${ok}/${total} format follow-up checks pass`);
process.exit(ok === total ? 0 : 1);
