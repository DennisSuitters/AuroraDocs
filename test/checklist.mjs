// The checklist plugin: the button inserts a task list, Enter adds an item, Backspace removes an
// empty one, a click writes `checked` into the saved HTML, and an empty box is not a black square.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const pageFile = path.join(ROOT, '_checklist-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>checklist</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="editor"><p>Start</p></div>
<script src="/js/auroradocs.js"></script><script src="/js/aurora-format.js"></script>
<script src="/js/aurora-sanitize.js"></script><script src="/js/aurora-tables.js"></script>
<script src="/js/aurora-col-resize.js"></script><script src="/js/aurora-ui.js"></script>
<script src="/js/aurora-modals.js"></script><script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script src="/plugins/checklist/aurora-checklist.js"></script>
<script>
window.events = [];
window.ready = AuroraDocs.create('#editor', {
  id: 'checklist', plugins: ['checklist'], iconPath: '/icons/', langPath: '/lang/'
}).then(function (ed) {
  window.ed = ed;
  ed.on('checklist:change', function (data) { window.events.push(data); });
  window.readyEd = true;
  return ed;
});
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
const items = () => p.evaluate(() => document.querySelectorAll('.ad-checklist li').length);

try {
  await p.goto(BASE + '/_checklist-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.readyEd, null, { timeout: 15000 });

  await p.click('[data-cmd="checklist"]');
  const inserted = await p.evaluate(() => ({
    items: document.querySelectorAll('.ad-checklist li').length,
    boxes: document.querySelectorAll('.ad-checklist input[type="checkbox"]').length,
    html: window.ed.getHTML()
  }));
  check('the Checklist button inserts a three-item list of real boxes',
    inserted.items === 3 && inserted.boxes === 3 && /ad-checklist/.test(inserted.html)
      && !/checked/.test(inserted.html), JSON.stringify(inserted).slice(0, 300));

  const style = await p.evaluate(() => {
    const box = document.querySelector('.ad-checklist input');
    const css = getComputedStyle(box);
    return { scheme: css.colorScheme, accent: css.accentColor, width: css.width };
  });
  check('an empty box keeps a light, unfilled appearance',
    style.scheme === 'light' && style.accent !== 'auto', JSON.stringify(style));

  await p.evaluate(() => {
    const label = document.querySelector('.ad-checklist li label');
    const range = document.createRange();
    range.selectNodeContents(label);
    range.collapse(false);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    window.ed.editable.focus();
  });
  await p.keyboard.type('Write the draft');
  const typedLabels = await p.evaluate(() => [...document.querySelectorAll('.ad-checklist input')]
    .map((box) => box.getAttribute('aria-label')));
  check('an empty box has an accessible name and typed text replaces it',
    typedLabels.length === 3 && typedLabels[0] === null
      && typedLabels.slice(1).every((name) => name === 'Checklist item'),
    JSON.stringify(typedLabels));
  await p.keyboard.press('Enter');
  check('Enter in a filled item adds the next one', (await items()) === 4, 'items=' + (await items()));

  await p.keyboard.press('Backspace');
  check('Backspace in the empty item removes it', (await items()) === 3, 'items=' + (await items()));

  await p.click('.ad-checklist input[type="checkbox"]');
  const ticked = await p.evaluate(() => ({
    html: window.ed.getHTML(),
    api: window.ed.getPlugin('checklist').items(),
    events: window.events.slice(),
    dirty: window.ed.isDirty()
  }));
  check('a click writes checked into the saved HTML and reports it',
    /checked/.test(ticked.html) && ticked.api[0].checked === true && ticked.events.length === 1
      && ticked.events[0].total === 3 && ticked.dirty === true, JSON.stringify(ticked).slice(0, 300));

  const strike = await p.evaluate(() => {
    const li = document.querySelector('.ad-checklist li');
    return { checked: li.querySelector('input').checked, line: getComputedStyle(li).textDecorationLine };
  });
  check('a ticked item is struck through', strike.checked === true && strike.line === 'line-through',
    JSON.stringify(strike));

  await p.click('.ad-checklist input[type="checkbox"]');
  const cleared = await p.evaluate(() => window.ed.getHTML());
  const clearedLine = await p.evaluate(() => getComputedStyle(document.querySelector('.ad-checklist li')).textDecorationLine);
  check('a second click clears the attribute again', !/checked/.test(cleared), cleared.slice(0, 200));
  check('a cleared item is not struck through', clearedLine === 'none', clearedLine);

  await p.click('.ad-checklist input[type="checkbox"]');
  const savedHtml = await p.evaluate(() => window.ed.getHTML());
  await p.evaluate((html) => {
    window.ed.destroy();
    return AuroraDocs.create('#editor', {
      id: 'checklist-reload', plugins: ['checklist'], iconPath: '/icons/', langPath: '/lang/',
      initialContent: html
    }).then(function (ed) { window.ed = ed; });
  }, savedHtml);
  const reloaded = await p.evaluate(() => ({
    checked: document.querySelector('.ad-checklist input').checked,
    line: getComputedStyle(document.querySelector('.ad-checklist li')).textDecorationLine
  }));
  check('a saved list keeps its tick and its strike after a reload',
    reloaded.checked === true && reloaded.line === 'line-through', JSON.stringify(reloaded));

  check('the typed item text survives the list commands',
    /Write the draft/.test(await p.evaluate(() => window.ed.getHTML())),
    String(await p.evaluate(() => window.ed.getHTML())).slice(0, 240));
  // The real TODO example: the published list is the saved HTML and follows the editor.
  await p.goto(BASE + '/examples/todo-list.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.editor && document.querySelector('#published .ad-checklist'),
    null, { timeout: 20000 });
  const start = await p.evaluate(() => ({
    items: document.querySelectorAll('#published .ad-checklist li').length,
    struck: [...document.querySelectorAll('#published .ad-checklist li')]
      .filter((li) => getComputedStyle(li).textDecorationLine === 'line-through').length
  }));
  check('the example published page starts from the saved HTML',
    start.items === 3 && start.struck === 1, JSON.stringify(start));

  await p.click('#editor .ad-checklist input[type="checkbox"]:not(:checked)');
  await p.waitForFunction(() => [...document.querySelectorAll('#published .ad-checklist li')]
    .filter((li) => getComputedStyle(li).textDecorationLine === 'line-through').length === 2,
  null, { timeout: 5000 });
  const afterTick = await p.evaluate(() => ({
    html: window.editor.getHTML(),
    struck: [...document.querySelectorAll('#published .ad-checklist li')]
      .filter((li) => getComputedStyle(li).textDecorationLine === 'line-through').length
  }));
  check('a tick in the editor updates the published list',
    /checked/.test(afterTick.html) && afterTick.struck === 2, JSON.stringify(afterTick).slice(0, 240));

  const htmlBefore = await p.evaluate(() => window.editor.getHTML());
  await p.click('#published .ad-checklist input[type="checkbox"]:not(:checked)');
  const afterCopy = await p.evaluate(() => ({
    html: window.editor.getHTML(),
    struck: [...document.querySelectorAll('#published .ad-checklist li')]
      .filter((li) => getComputedStyle(li).textDecorationLine === 'line-through').length
  }));
  check('a click in the published copy is not an editor edit',
    afterCopy.html === htmlBefore && afterCopy.struck === 3,
    JSON.stringify(afterCopy).slice(0, 240));

  // The catalog demo shows the strike-through before the reader does anything.
  await p.goto(BASE + '/plugins/checklist/index.html', { waitUntil: 'load' });
  await p.waitForFunction(() => document.querySelector('#ad-demo-editor .ad-checklist input[checked]'),
    null, { timeout: 20000 });
  const demo = await p.evaluate(() => {
    const li = document.querySelector('#ad-demo-editor .ad-checklist li');
    return {
      checked: li.querySelector('input').checked,
      line: getComputedStyle(li).textDecorationLine,
      setup: !!document.getElementById('ad-demo-setup')
    };
  });
  check('the catalog demo starts with one ticked item',
    demo.checked === true && demo.line === 'line-through', JSON.stringify(demo));
  check('the catalog demo offers its saved HTML', demo.setup === true);

  check('no page errors', errors.length === 0, errors.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already gone */ }
}

console.log(ok + '/' + total + ' checklist checks pass');
process.exit(ok === total ? 0 : 1);
