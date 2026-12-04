// Live Markdown conversion on Enter, and the inline converter fixes.
// Each live case types keys as a user would (TYPE: is typed text, anything else is a key press).
import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = []; p.on('pageerror', e => errors.push(e.message));
const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + '  ' + (detail === undefined ? '' : JSON.stringify(detail))); };

await p.goto(`${BASE}/examples/new-plugins.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.editor && window.editor.editable, null, { timeout: 15000 });

const run = async (keys) => {
  await p.evaluate(() => window.editor.setHTML('<p><br></p>'));
  await p.click('.aurora-editable');
  await p.keyboard.press('Control+End');
  for (const k of keys) {
    if (k.startsWith('TYPE:')) await p.keyboard.type(k.slice(5));
    else await p.keyboard.press(k);
    await p.waitForTimeout(120);
  }
  await p.waitForTimeout(200);
  return p.evaluate(() => window.editor.getHTML().replace(/<p><br><\/p>/g, ''));
};
const fromMd = (md) => p.evaluate((m) => window.editor.getPlugin('markdown').fromMarkdown(m), md);

// Live conversion on Enter
check('heading converts on Enter', /^<h2>Title<\/h2>/.test(await run(['TYPE:## Title', 'Enter'])));
// The next item is a bullet waiting for text: the editor keeps the bullet and a non-breaking space after it.
const cont = await run(['TYPE:- one', 'Enter']);
check('one Enter after an item starts the next item (not converted)', cont === '<p>- one</p><p>-&nbsp;</p>', cont);
check('one item converts on Enter at the empty bullet', (await run(['TYPE:- solo', 'Enter', 'Enter'])) === '<ul><li>solo</li></ul>');
check('items grow one Enter at a time, then convert', (await run(['TYPE:- one', 'Enter', 'TYPE:two', 'Enter', 'TYPE:three', 'Enter', 'Enter'])) === '<ul><li>one</li><li>two</li><li>three</li></ul>');
check('a blank line still ends a list', (await run(['TYPE:- one', 'Enter', 'TYPE:two', 'Enter', 'Enter'])) === '<ul><li>one</li><li>two</li></ul>');
check('numbered list continues and converts', (await run(['TYPE:1. one', 'Enter', 'TYPE:two', 'Enter', 'Enter'])) === '<ol><li>one</li><li>two</li></ol>');
// After the list converts, a plain line is an ordinary paragraph below the list, not a list item.
check('a plain line after a converted list stays a paragraph', (await run(['TYPE:- one', 'Enter', 'Enter', 'TYPE:plain', 'Enter'])) === '<ul><li>one</li></ul><p>plain</p>');
// Typing text on the next line of an unconverted item continues the list with a new bullet.
check('text after one Enter goes into the next bullet', (await run(['TYPE:- one', 'Enter', 'TYPE:plain'])) === '<p>- one</p><p>- plain</p>');

// Inline converter fixes
const img = await fromMd('[![logo](https://e.com/i.png)](https://e.com)');
check('image inside a link renders the image', /<a href="https:\/\/e\.com"><img alt="logo" src="https:\/\/e\.com\/i\.png"><\/a>/.test(img), img);
check('image inside a link leaves no stored placeholder', !/\u0000\d+\u0000/.test(img) && !/>\s*\d+\s*</.test(img), img);
const nb = await fromMd('**a *b* c**');
check('italic nested in bold is converted', nb === '<p><strong>a <em>b</em> c</strong></p>', nb);
check('plain bold still works', (await fromMd('a **b** c')) === '<p>a <strong>b</strong> c</p>');
check('plain italic still works', (await fromMd('a *i* c')) === '<p>a <em>i</em> c</p>');
check('snake_case is left alone', (await fromMd('snake_case_name')) === '<p>snake_case_name</p>');

// Export keeps list items as Markdown bullets, with no non-breaking space.
await run(['TYPE:- one', 'Enter', 'TYPE:two', 'Enter', 'Enter']);
const md = await p.evaluate(() => window.editor.getPlugin('markdown').toMarkdown());
check('export writes the list as Markdown bullets', md.trim() === '- one\n- two', md);

const figMd = await p.evaluate(() => {
  const ed = window.editor;
  ed.setHTML('<figure><img alt="Framed" src="/icons/bold.svg"><figcaption>A caption</figcaption></figure>');
  return ed.getPlugin('markdown').toMarkdown();
});
check('a figure exports its picture and its caption on separate lines', /!\[Framed\]\(\/icons\/bold\.svg\)/.test(figMd) && /\n\*A caption\*/.test(figMd), figMd);

check('no page errors', errors.length === 0, errors);
await b.close();
const failed = results.filter(x => !x).length;
console.log(failed ? 'MARKDOWN LIVE CHECK FAILED' : 'MARKDOWN LIVE CHECK PASSED (' + results.length + ' checks)');
process.exit(failed ? 1 : 0);
