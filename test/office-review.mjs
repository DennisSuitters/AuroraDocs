// Office paste: Word review exports. w:delText/w:insText become tracked marks, field codes keep
// their result text (HYPERLINK results become safe links, instructions are dropped), and Word
// list paragraphs become nested ol/ul lists from the @list rules in the pasted style block.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 800) : ''));
};
const fixture = (name) => fs.readFileSync(path.join(ROOT, 'test/fixtures/office-review', name), 'utf8');
const stripTags = (html) => String(html).replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

const core = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
const page = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>office review</title>' +
  '<link rel="stylesheet" href="/css/auroradocs.css"></head><body><div id="host"></div>' +
  core.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/plugins/office-paste/aurora-office-paste.js"></script>' +
  '<script>AuroraDocs.create("#host", { id: "office-review", lang: "en", iconPath: "/icons/",' +
  ' langPath: "/lang/", initialContent: "<p></p>", plugins: ["office-paste"] })' +
  '.then(function (ed) { window.ed = ed; return true; });</script></body></html>';

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox']
});
const p = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
try {
  await p.route(BASE + '/__office_review_test.html', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: page }));
  await p.goto(BASE + '/__office_review_test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed && window.ed.getPlugin('office-paste'), null, { timeout: 15000 });

  // ---- w:delText / w:insText ----
  const tracked = await p.evaluate((html) => {
    const ed = window.ed;
    const out = ed.getPlugin('office-paste').convert(html, { styles: true, lists: true });
    ed.setHTML(out);
    return { out, saved: ed.getHTML(), text: ed.getText() };
  }, fixture('word-review-tracked.html'));
  check('w:insText becomes a tracked insertion with the author',
    /<ins[^>]*class="[^"]*docx-ins[^"]*"[^>]*title="Ada"[^>]*>added<\/ins>/.test(tracked.out)
      && /<ins[^>]*class="[^"]*docx-ins[^"]*"[^>]*title="Ada"[^>]*>new text<\/ins>/.test(tracked.out),
    tracked.out);
  check('w:delText becomes a tracked deletion with the author',
    /<del[^>]*class="[^"]*docx-del[^"]*"[^>]*title="Ada"[^>]*>removed<\/del>/.test(tracked.out)
      && /<del[^>]*class="[^"]*docx-del[^"]*"[^>]*title="Ben"[^>]*>old gone<\/del>/.test(tracked.out),
    tracked.out);
  check('standalone w:delText and w:insText keep their own author',
    /<del[^>]*title="Cy"[^>]*>standalone deleted<\/del>/.test(tracked.out)
      && /<ins[^>]*title="Cy"[^>]*>standalone inserted<\/ins>/.test(tracked.out), tracked.out);
  check('no w: element or lost text survives the saved HTML',
    !/<\/?w:/i.test(tracked.out) && !/<\/?w:/i.test(tracked.saved)
      && stripTags(tracked.text).includes('Keep added removed and old gone.')
      && stripTags(tracked.text).includes('new text here. standalone deleted and standalone inserted.'),
    tracked.text + '  ' + tracked.saved);
  check('saved tracking marks keep class and title but not data-author',
    /<ins[^>]*class="docx-ins"[^>]*title="Ada"[^>]*>added<\/ins>/.test(tracked.saved)
      && !/data-author/.test(tracked.saved), tracked.saved);

  // ---- Field codes ----
  const fields = await p.evaluate((html) => {
    const ed = window.ed;
    const out = ed.getPlugin('office-paste').convert(html, { styles: true, lists: true, links: true });
    const tpl = document.createElement('template');
    tpl.innerHTML = out;
    const anchors = [...tpl.content.querySelectorAll('a')].map((a) => ({
      href: a.getAttribute('href'), text: a.textContent.trim()
    }));
    ed.setHTML(out);
    return { out, text: tpl.content.textContent.replace(/\s+/g, ' ').trim(), anchors, saved: ed.getHTML() };
  }, fixture('word-fields.html'));
  check('HYPERLINK field result becomes a safe link and its instruction is gone',
    fields.anchors.some((a) => a.href === 'https://example.com/docs' && a.text === 'the guide')
      && !/HYPERLINK|field-begin|field-separator|field-end/.test(fields.out), fields.out);
  check('PAGE and NUMPAGES fields keep their results',
    fields.text.includes('Page 1 of 3.') && !/\bNUMPAGES\b|\bPAGE\b/.test(fields.text), fields.text);
  check('an unsafe field link is left as plain text',
    fields.text.includes('Bad link click.') && !/javascript:/i.test(fields.out)
      && !fields.anchors.some((a) => /^javascript:/i.test(a.href || '')), fields.out);
  check('a HYPERLINK bookmark becomes a fragment link',
    fields.anchors.some((a) => a.href === '#intro' && a.text === 'Introduction'), JSON.stringify(fields.anchors));
  check('nested fields keep only the final result',
    fields.text.includes('Nested yes.') && !/\byes\b\s+\bno\b/.test(fields.text), fields.text);
  check('saved field HTML keeps the safe link and no instruction markers',
    /<a href="https:\/\/example\.com\/docs">the guide<\/a>/.test(fields.saved)
      && !/field-begin|field-separator|field-end/.test(fields.saved), fields.saved);

  // ---- Numbering ----
  const lists = await p.evaluate((html) => {
    const ed = window.ed;
    const out = ed.getPlugin('office-paste').convert(html, { styles: true, lists: true });
    const flat = ed.getPlugin('office-paste').convert(html, { styles: true, lists: false });
    const tpl = document.createElement('template');
    tpl.innerHTML = out;
    const top = [...tpl.content.children].filter((el) => el.nodeName !== 'STYLE');
    const ownText = (li) => {
      const copy = li.cloneNode(true);
      copy.querySelectorAll('ul,ol').forEach((n) => n.remove());
      return copy.textContent.trim();
    };
    const shape = top.map((el) => {
      if (el.nodeName === 'OL' || el.nodeName === 'UL') {
        return {
          tag: el.nodeName, type: el.getAttribute('type'),
          items: [...el.children].map((li) => ({
            text: ownText(li),
            sub: li.querySelector('ul,ol') ? [...li.querySelector('ul,ol').children].map((x) => ownText(x)) : []
          }))
        };
      }
      return { tag: el.nodeName, text: el.textContent.trim() };
    });
    ed.setHTML(out);
    return { out, flat, shape, saved: ed.getHTML() };
  }, fixture('word-numbering.html'));
  const ol = lists.shape[0] || {};
  const ol2 = lists.shape[1] || {};
  check('numbered Word list becomes an ordered list with its items',
    ol.tag === 'OL' && (ol.items || []).length === 2
      && ol.items[0].text === 'First step' && ol.items[1].text === 'Second step', JSON.stringify(lists.shape));
  check('level 2 bullet items nest inside the previous item',
    (ol.items && ol.items[0].sub || []).join('|') === 'Detail one|Detail two'
      && ol.items[0].text.indexOf('Detail') < 0, JSON.stringify(lists.shape));
  check('lower-alpha numbering keeps its list type',
    ol2.tag === 'OL' && ol2.type === 'a' && (ol2.items || []).length === 1
      && ol2.items[0].text === 'Letter item', JSON.stringify(lists.shape));
  check('list markers are removed and the following paragraph is untouched',
    !/\b1\.\s*First/.test(lists.out) && !/mso-list|MsoListParagraph/i.test(lists.out)
      && lists.shape.some((x) => x.tag === 'P' && x.text === 'After the list'), lists.out);
  check('saved list HTML keeps the nested ol/ul structure',
    /<ol><li>First step<ul><li>Detail one<\/li><li>Detail two<\/li><\/ul><\/li><li>Second step<\/li><\/ol>/.test(lists.saved)
      && /<ol type="a"><li>Letter item<\/li><\/ol>/.test(lists.saved), lists.saved);
  check('lists:false flattens to paragraphs without list elements',
    !/<ol|<ul|<li/i.test(lists.flat) && stripTags(lists.flat).includes('First step')
      && stripTags(lists.flat).includes('Detail one'), lists.flat);

  // ---- Mixed review export through the real paste dialog ----
  await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<p></p>'); ed.focus();
    const r = document.createRange();
    r.selectNodeContents(ed.editable.querySelector('p')); r.collapse(true);
    ed._setSelectionRange && ed._setSelectionRange(r);
  });
  const mixedHtml = fixture('word-review-mixed.html');
  await p.evaluate((word) => {
    const ed = window.ed;
    const dt = new DataTransfer();
    dt.setData('text/html', word);
    dt.setData('text/plain', 'Review new old item. Check the page.');
    ed.editable.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, mixedHtml);
  await p.waitForTimeout(400);
  const clicked = await p.evaluate(() => {
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { opened: false };
    const insert = [...dlg.querySelectorAll('button')].find((b) => /Insert|Einfügen/i.test(b.textContent));
    if (!insert) return { opened: true, inserted: false };
    insert.click();
    return { opened: true, inserted: true };
  });
  await p.waitForTimeout(600);
  const mixed = await p.evaluate(() => {
    const ed = window.ed;
    const tpl = document.createElement('template');
    tpl.innerHTML = ed.getHTML();
    const li = tpl.content.querySelector('ol li');
    return {
      saved: ed.getHTML(),
      text: tpl.content.textContent.replace(/\s+/g, ' ').trim(),
      ins: tpl.content.querySelector('ins') ? tpl.content.querySelector('ins').textContent : '',
      del: tpl.content.querySelector('del') ? tpl.content.querySelector('del').textContent : '',
      href: tpl.content.querySelector('ol a') ? tpl.content.querySelector('ol a').getAttribute('href') : '',
      olItems: tpl.content.querySelectorAll('ol > li').length
    };
  });
  check('the Office dialog opens for the mixed Word review export and inserts it',
    clicked.opened && clicked.inserted, JSON.stringify(clicked));
  check('the inserted review keeps tracked text, the list and the field link',
    mixed.ins === 'new' && mixed.del === 'old' && mixed.olItems === 1
      && mixed.href === 'https://example.org/review'
      && mixed.text.replace(/\s+/g, ' ').includes('Review new old item.')
      && mixed.text.includes('Check the page.'), JSON.stringify(mixed));
  check('no review instructions, markers or w: tags reach the saved document',
    !/HYPERLINK|mso-element|mso-list|<\/?w:/i.test(mixed.saved), mixed.saved);

  // A remote picture is embedded only when it is a raster image, and the fetch sends no cookies.
  const officeImages = [];
  await p.route(BASE + '/__office-image-fixture', (route) => {
    const req = route.request();
    if (req.resourceType() === 'fetch') {
      officeImages.push({ method: req.method(), cookie: req.headers()['cookie'] || '' });
    }
    route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await p.context().addCookies([{ name: 'office-probe', value: '1', url: BASE }]);
  await p.evaluate((base) => {
    const ed = window.ed;
    ed.setHTML('<p>Insert here.</p>');
    const p = ed.editable.querySelector('p');
    const r = document.createRange();
    r.setStart(p.firstChild, 0);
    r.collapse(true);
    ed._setSelectionRange(r);
    const dt = new DataTransfer();
    dt.setData('text/html', '<p class="MsoNormal">Bad image: <img src="' + base + '/__office-image-fixture" alt="Not image"></p>');
    dt.setData('text/plain', 'Bad image');
    ed.editable.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, BASE);
  await p.waitForTimeout(400);
  const imageClicked = await p.evaluate(() => {
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { opened: false };
    const insert = [...dlg.querySelectorAll('button')].find((b) => /Insert|Einfügen/i.test(b.textContent));
    if (!insert) return { opened: true, inserted: false };
    insert.click();
    return { opened: true, inserted: true };
  });
  await p.waitForTimeout(600);
  const imageResult = await p.evaluate(() => {
    const ed = window.ed;
    return { saved: ed.getHTML(), imgs: ed.editable.querySelectorAll('img').length, dlg: !!document.querySelector('dialog[open]') };
  });
  check('an Office image with a non-image response is dropped',
    imageClicked.opened && imageClicked.inserted && imageResult.imgs === 0
      && !/__office-image-fixture/.test(imageResult.saved) && !imageResult.dlg,
    JSON.stringify({ imageClicked, imageResult, officeImages }));
  check('the Office image fetch sends no cookies',
    officeImages.length > 0 && officeImages.every((x) => x.method === 'GET' && !x.cookie),
    JSON.stringify(officeImages));
  await p.unroute(BASE + '/__office-image-fixture');
  await p.context().clearCookies();
  check('no page errors', errors.length === 0, errors.join(' | '));
} catch (err) {
  check('the office review test completes without throwing', false, err && err.stack ? err.stack : String(err));
} finally {
  await browser.close();
}
console.log(`${ok}/${total} office review checks pass`);
process.exit(ok === total ? 0 : 1);
