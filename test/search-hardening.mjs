// Follow-up 1 and the word-boundary part of follow-up 9: regex replacement patterns, a step
// limit for slow patterns, a clear notice at the 10,000 match cap, and Unicode whole-word search.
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

const pageFile = path.join(ROOT, '_search-hardening-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>search hardening</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="ed"></div>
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
window.ready = AuroraDocs.create('#ed', { id: 'search-hardening', iconPath: '/icons/', langPath: '/lang/',
  initialContent: '<p>Start</p>' }).then(function (ed) {
  window.ed = ed;
  window.bar = function () { return ed.statusWide.querySelector('.aurora-search-bar'); };
  window.replaceBox = function () { return window.bar().querySelector('input[type="text"]'); };
  window.searchBox = function () { return window.bar().querySelector('input[type="search"]'); };
  window.countText = function () { return window.bar().querySelector('.aurora-search-count').textContent; };
  window.clickBtn = function (key) {
    var b = window.bar().querySelector('button[title="' + ed.t(key) + '"]');
    if (b) b.click();
    return !!b;
  };
  window.searchFor = function (needle, opts) {
    ed.closeSearch();
    ed.openSearch(needle);
    ed.setSearchOptions(opts || {});
    return { count: ed.searchCount(), text: window.countText() };
  };
  window.replaceWith = function (value, all) {
    window.replaceBox().value = value;
    window.clickBtn(all ? 'replaceAll' : 'replace');
    return ed.getText();
  };
  return true;
});
</script></body></html>`);

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox']
});
const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(BASE + '/_search-hardening-test.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await page.evaluate(() => window.ready);

  const captures = await page.evaluate(() => {
    const ed = window.ed;
    const out = {};
    ed.setHTML('<p>2026-12-27 and 2025-01-02</p>');
    window.searchFor('(\\d{4})-(\\d{2})-(\\d{2})', { regex: true });
    out.all = window.replaceWith('$3/$2/$1', true);

    ed.setHTML('<p>2026</p>');
    window.searchFor('(?<year>\\d{4})', { regex: true });
    out.named = window.replaceWith('[$<year>]', true);

    ed.setHTML('<p>abc</p>');
    window.searchFor('(a)(b)', { regex: true });
    out.whole = window.replaceWith('$&|$$|$`|\'$1\'|$2|$3', true);
    // $` and $' expand the text before and after the match; check them on one match alone.
    ed.setHTML('<p>XabY</p>');
    window.searchFor('(a)(b)', { regex: true });
    out.context = window.replaceWith('$`<$1$2>$\'', true);

    ed.setHTML('<p>2026</p>');
    window.searchFor('(\\d{4})', { regex: true });
    out.missingGroup = window.replaceWith('$2', true);

    ed.setHTML('<p>CAT cat</p>');
    window.searchFor('(cat)', { regex: true });
    out.caseFold = window.replaceWith('<b>$1</b>', true);
    // The inserted markup is text here, not parsed: the replace node is a text node.
    ed.setHTML('<p>CAT cat</p>');
    window.searchFor('(cat)', { regex: true, caseSensitive: false });
    out.ignoreCase = window.replaceWith('[$1]', true);

    ed.setHTML('<p>one cat two cat</p>');
    window.searchFor('cat', { regex: false });
    out.literal = window.replaceWith('$1', true);

    ed.setHTML('<p>one cat two cat</p>');
    window.searchFor('(cat)', { regex: true });
    out.one = window.replaceWith('<$1>', false);
    return out;
  });
  check('regex Replace all expands $1, $2 and $3 for every match',
    captures.all === '27/12/2026 and 02/01/2025', captures.all);
  check('regex replacement expands named groups', captures.named === '[2026]', captures.named);
  check('regex replacement expands $& and $$ and leaves a missing group as text',
    captures.whole === 'ab|$||\'a\'|b|$3c', captures.whole);
  check('regex replacement expands the text before and after the match',
    captures.context === 'XX<ab>YY', captures.context);
  check('a missing capture group stays as written', captures.missingGroup === '$2', captures.missingGroup);
  check('captures keep the matched text and case-insensitive captures work',
    captures.ignoreCase === '[CAT] [cat]', captures.ignoreCase);
  check('a literal replace does not expand $1', captures.literal === 'one $1 two $1', captures.literal);
  check('Replace (one) expands capture groups and leaves the next match alone',
    captures.one === 'one <cat> two cat', captures.one);

  const capped = await page.evaluate(() => {
    const ed = window.ed;
    const total = 10005;
    ed.setHTML('<p>' + Array(total + 1).join('a ') + '</p>');
    const found = window.searchFor('a', {});
    const before = { count: ed.searchCount(), text: found.text };
    const replaced = window.replaceWith('b', true);
    const afterCount = ed.searchCount();
    const text = ed.getText();
    let b = 0, a = 0;
    for (let i = 0; i < text.length; i++) {
      if (text.charAt(i) === 'b') b++;
      else if (text.charAt(i) === 'a') a++;
    }
    return { before, b, a, afterCount };
  });
  check('the bar says when results stop at 10,000 matches',
    capped.before.count === 10000 && /First 10000 matches shown/.test(capped.before.text)
      && /10000 matches/.test(capped.before.text), JSON.stringify(capped.before));
  check('Replace all changes only the first 10,000 matches at the cap',
    capped.b === 10000 && capped.a === 5 && capped.afterCount === 5, JSON.stringify(capped));

  const unicode = await page.evaluate(() => {
    const ed = window.ed;
    const out = {};
    ed.setHTML('<p>кот котёнок кот</p>');
    out.cyrillic = window.searchFor('кот', { wholeWord: true }).count;
    ed.setHTML('<p>котёнок</p>');
    out.inside = window.searchFor('кот', { wholeWord: true }).count;
    ed.setHTML('<p>αβ αβγ αβ</p>');
    out.greek = window.searchFor('αβ', { wholeWord: true }).count;
    ed.setHTML('<p>café caféine café</p>');
    out.accent = window.searchFor('café', { wholeWord: true }).count;
    return out;
  });
  check('whole-word search uses Unicode word boundaries',
    unicode.cyrillic === 2 && unicode.inside === 0 && unicode.greek === 2 && unicode.accent === 2,
    JSON.stringify(unicode));

  const unsafe = await page.evaluate(() => {
    const ed = window.ed;
    const out = [];
    for (const pattern of ['(a+)+$', '(a|aa)+$', '(?:x+)+y']) {
      ed.setHTML('<p>' + Array(200).join('a') + '!</p>');
      const started = Date.now();
      const found = window.searchFor(pattern, { regex: true });
      out.push({ pattern, count: found.count, text: found.text, ms: Date.now() - started });
    }
    return out;
  });
  check('a pattern that can backtrack without bound is refused quickly',
    unsafe.every((x) => x.count === 0 && /complex/i.test(x.text) && x.ms < 1000),
    JSON.stringify(unsafe));

  const slow = await page.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<p>' + Array(400001).join('x') + '</p>');
    const started = Date.now();
    const found = window.searchFor('x*?', { regex: true });
    return { count: found.count, text: found.text, ms: Date.now() - started };
  });
  check('a regex loop over the step budget stops with the slow-pattern error',
    slow.count === 0 && /took too long/i.test(slow.text) && slow.ms < 2000, JSON.stringify(slow));

  check('no page errors', errors.length === 0, errors.join('; '));
} catch (err) {
  check('the search hardening test completes without throwing', false, err && err.stack ? err.stack : String(err));
} finally {
  await browser.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already removed */ }
}
console.log(`${ok}/${total} search hardening checks pass`);
process.exit(ok === total ? 0 : 1);
