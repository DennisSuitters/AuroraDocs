// Markdown: emphasis in link labels, bare URLs, live inline conversion while typing,
// task lists (with ticking), and footnotes. Checks the converter directly and the typed/clicked behaviour.
import { chromium } from 'playwright-core';
const base = process.env.AD_BASE || process.env.AURORA_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
let pass = 0, fail = 0;
const check = (ok, label) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + label); };

const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(base + '/index.html', { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top && window.auroraEditors.top.getPlugin('markdown'));
const conv = s => p.evaluate(v => window.auroraEditors.top.getPlugin('markdown').fromMarkdown(v), s);
const fresh = () => p.evaluate(() => { const e = window.auroraEditors.top; e.setHTML('<p><br></p>'); e.focus(); });
const html = () => p.evaluate(() => window.auroraEditors.top.editable.innerHTML);
const saved = () => p.evaluate(() => window.auroraEditors.top.getHTML());

// 1. Emphasis inside link labels.
const linkEm = await conv('[a *b* c](https://e.com)');
check(/<a href="https:\/\/e\.com">a <em>b<\/em> c<\/a>/.test(linkEm), 'emphasis inside link label becomes <em>');
const linkStrong = await conv('[**bold** label](https://e.com)');
check(/<a href="https:\/\/e\.com"><strong>bold<\/strong> label<\/a>/.test(linkStrong), 'bold inside link label becomes <strong>');

// 1b. Strikethrough with dashes, and the boundary cases that must stay as text.
check((await conv('a --strike-- end')).includes('<del>strike</del>'), '--strike-- converts to strikethrough');
check((await conv('--strike-- at start')).includes('<del>strike</del> at start'), '--strike-- at the start of a line converts');
check((await conv('wait -- then -- go')).includes('wait -- then -- go') && !(await conv('wait -- then -- go')).includes('<del>'), 'spaced double dashes in prose are not strikethrough');
check(!(await conv('a--b--c')).includes('<del>'), 'dashes inside a word are not strikethrough');
check(!(await conv('a -- x -- b')).includes('<del>'), 'dashes with spaces just inside are not strikethrough');

// 2. Bare URLs.
const bare = await conv('see https://example.com today');
check(bare.includes('<a href="https://example.com">https://example.com</a> today'), 'bare https URL becomes a link');
const trail = await conv('go to https://example.com.');
check(trail.includes('<a href="https://example.com">https://example.com</a>.'), 'trailing full stop stays outside the link');
const inCode = await conv('`https://example.com`');
check(!inCode.includes('<a '), 'URL inside code is not linked');
const inLink = await conv('[https://example.com](https://example.com)');
check((inLink.match(/<a /g) || []).length === 1, 'URL inside an existing link is not linked twice');
const unsafe = await p.evaluate(() => window.auroraEditors.top.sanitize(window.auroraEditors.top.getPlugin('markdown').fromMarkdown('[x](javascript:alert(1))')));
check(!/href="javascript:/i.test(unsafe), 'sanitiser removes a javascript: href from a converted link');

// 3. Live inline conversion while typing.
await fresh(); await p.keyboard.type('a *bold* end');
check((await html()).includes('<em>bold</em>'), 'typing *bold* converts to italic on the closing marker');
await fresh(); await p.keyboard.type('a **strong** end');
check((await html()).includes('<strong>strong</strong>'), 'typing **strong** converts to bold');
await fresh(); await p.keyboard.type('a ~~gone~~ end');
check((await html()).includes('<del>gone</del>'), 'typing ~~gone~~ converts to strikethrough');
await fresh(); await p.keyboard.type('a --strike-- end');
check((await html()).includes('<del>strike</del>'), 'typing --strike-- converts to strikethrough');
await fresh(); await p.keyboard.type('wait -- then -- go');
check(!(await html()).includes('<del>'), 'typing spaced double dashes does not convert');
await fresh(); await p.keyboard.type('a `code` end');
check((await html()).includes('<code>code</code>'), 'typing `code` converts to inline code');
await fresh(); await p.keyboard.type('x * y');
check(!(await html()).includes('<em>'), 'a lone asterisk does not convert');
await fresh(); await p.keyboard.type('*b*'); await p.keyboard.type(' more');
check((await html()).includes('<em>b</em>') && (await html()).endsWith(' more</p>'), 'typing continues after a converted element');
check(!(await saved()).includes('\u200B'), 'saved HTML contains no caret anchor character');
await fresh(); await p.keyboard.type('*b*'); await p.keyboard.press('Control+z'); await p.waitForTimeout(150);
check((await html()).includes('*b*') && !(await html()).includes('<em>'), 'Undo restores the typed text');

// 4. Task lists.
const tasks = await conv('- [ ] todo\n- [x] done\n- plain');
check(tasks.includes('<li class="task-item"><span class="task-box" aria-hidden="true"></span>todo</li>'), 'unchecked task item renders with a box');
check(tasks.includes('task-item task-done'), 'checked task item renders with task-done');
check(tasks.includes('<li>plain</li>'), 'ordinary item beside tasks is unchanged');
const numbered = await conv('1. [ ] not a task');
check(!numbered.includes('task-item'), 'numbered list is not converted to tasks');
await p.evaluate(() => { const e = window.auroraEditors.top; e.setHTML('<ul><li class="task-item"><span class="task-box" aria-hidden="true"></span>todo</li></ul>'); });
await p.locator('.aurora-editable li.task-item .task-box').first().click();
await p.waitForTimeout(150);
check(await p.evaluate(() => document.querySelector('.aurora-editable li.task-item').classList.contains('task-done')), 'clicking the box ticks the task');
check((await saved()).includes('task-done'), 'the ticked state is kept in saved HTML');

// 5. Footnotes. The markup matches the footnotes plugin, so import keeps real notes.
const fn = await conv('Alpha[^first] and beta[^second].\n\n[^first]: Note one.\n[^second]: Note *two*.');
check(fn.includes('<sup class="footnote-ref"><a href="#fn-1" id="fnref-1" data-note="Note one.">1</a></sup>'), 'first reference is numbered 1 and carries its note text');
check(fn.includes('<sup class="footnote-ref"><a href="#fn-2" id="fnref-2" data-note="Note *two*.">2</a></sup>'), 'second reference is numbered 2 and carries its note text');
check(fn.includes('<li id="fn-2">Note <em>two</em>.'), 'notes list keeps the note text, with emphasis');
check(fn.includes('href="#fnref-2" aria-label="Back to text"'), 'each note has a labelled back-link');
const numberedByUse = await conv('Later[^b] then earlier[^a].\n\n[^a]: A\n[^b]: B');
check(numberedByUse.indexOf('id="fn-1">B') > -1 && numberedByUse.indexOf('id="fn-2">A') > -1, 'notes are numbered by first use, not definition order');
check(!(await conv('Text only.\n\n[^orphan]: never referenced')).includes('footnotes'), 'an unreferenced definition adds no notes list');
check((await conv('Missing[^nope] here.')).includes('Missing[^nope] here.'), 'a reference with no definition stays as text');
const multiDef = await conv('One[^a].\n\n[^a]: Line one\n    Line two');
check(multiDef.includes('data-note="Line one\nLine two"'), 'an indented continuation line stays in the note text');
// Import and export with the footnotes plugin loaded: the notes stay real notes and come back as Markdown.
await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML(e.getPlugin('markdown').fromMarkdown('Alpha[^first] and beta[^second].\n\n[^first]: First note.\n[^second]: Line one\n    Line two'));
});
await p.waitForTimeout(150);
const imported = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  return {
    notes: e.getPlugin('footnotes').notes(),
    sections: e.editable.querySelectorAll('section.footnotes').length,
    items: e.editable.querySelectorAll('section.footnotes li').length
  };
});
check(imported.notes.length === 2 && imported.notes[0].text === 'First note.' && imported.notes[1].text === 'Line one\nLine two'
  && imported.sections === 1 && imported.items === 2,
  'imported Markdown footnotes become plugin footnotes with one notes list');
const mdOut = await p.evaluate(() => window.auroraEditors.top.getPlugin('markdown').toMarkdown());
check(/Alpha\[\^1\] and beta\[\^2\]/.test(mdOut) && /\[\^1\]: First note\./.test(mdOut)
  && /\[\^2\]: Line one\n    Line two/.test(mdOut) && !/Notes/.test(mdOut),
  'exporting gives back footnote references and definitions without the notes list text');

// Whole-line constructs convert on Enter; prose that only contains them does not.
for (const [label, text, expect] of [
  ['link line', '[link](https://example.com)', 'a href="https://example.com">link</a>'],
  ['bare URL line', 'https://example.com', 'a href="https://example.com">https://example.com</a>'],
  ['image line', '![alt text](https://example.com/image.png)', '<img alt="alt text" src="https://example.com/image.png">'],
  ['quote line', '> quote', '<blockquote><p>quote</p></blockquote>'],
]) {
  await fresh(); await p.keyboard.type(text); await p.keyboard.press('Enter');
  check((await html()).includes(expect), label + ' converts on Enter');
}
await fresh(); await p.keyboard.type('see https://example.com today'); await p.keyboard.press('Enter');
check(!(await html()).includes('<a '), 'a sentence containing a URL does not convert on Enter');
// An escaped marker is literal, both while typing and on Enter.
await fresh(); await p.keyboard.type('Use \\*stars\\* here'); await p.keyboard.press('Enter');
check((await html()).includes('Use \\*stars\\* here') && !(await html()).includes('<em>'), 'escaped *stars* stays literal on Enter');

// Documented limits: a bare URL is not linked while typing, and a task list converts when it ends.
await fresh(); await p.keyboard.type('see https://example.com'); await p.keyboard.press('Enter');
check(!(await html()).includes('<a '), 'a typed bare URL is not linked while typing (documented limit)');
await fresh(); await p.keyboard.type('- [ ] todo'); await p.keyboard.press('Enter'); await p.keyboard.type('[x] done'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
check((await html()).includes('<li class="task-item task-done">'), 'a typed task list converts when it ends on an empty bullet');

check(errs.length === 0, 'no page errors (' + errs.join('; ') + ')');
await b.close();
console.log(`--- ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
