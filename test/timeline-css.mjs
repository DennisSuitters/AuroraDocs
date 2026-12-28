// Timeline styling lives in CSS classes, not inline styles: the editor copy is scoped to
// .aurora-editable in css/auroradocs.css and the published copy is plugins/timeline/aurora-timeline.css.
// Checks the saved markup has no inline styles, the computed styles cover the three variants and the
// responsive and print rules, and editing a timeline round-trips.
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

const pageFile = path.join(ROOT, '_timeline-css-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>timeline css</title>
<link rel="stylesheet" href="/css/auroradocs.css">
<link rel="stylesheet" href="/plugins/timeline/aurora-timeline.css"></head><body>
<div id="host"></div><div id="pub"></div>
${scripts.map((f) => '<script src="/js/' + f + '"></script>').join('')}
<script src="/plugins/timeline/aurora-timeline.js"></script>
<script>
window.ready = AuroraDocs.create('#host', { id: 'timeline-css', iconPath: '/icons/', langPath: '/lang/',
  plugins: ['timeline'], initialContent: '<p>Start.</p>' }).then(function (ed) { window.ed = ed; return true; });
</script></body></html>`);

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox']
});
const page = await browser.newPage({ viewport: { width: 1100, height: 850 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(BASE + '/_timeline-css-test.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await page.evaluate(() => window.ready);

  const vertical = await page.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('timeline');
    const events = [
      { date: '2024', title: 'Launch', body: 'First release', link: 'https://example.com/x' },
      { date: '2025', title: 'Growth', body: 'More users' }
    ];
    const putCaret = () => {
      const p = ed.editable.querySelector('p');
      const r = document.createRange(); r.setStart(p.firstChild || p, 0); r.collapse(true);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed._savedRange = r.cloneRange();
    };
    ed.setHTML('<p>Start.</p>');
    putCaret();
    api.insert(events, { heading: 'Roadmap' });
    const live = ed.editable.querySelector('.ad-timeline');
    const saved = ed.getHTML();
    const clean = AuroraDocs.sanitize(saved);
    const cs = (el) => getComputedStyle(el);
    const item = live.querySelector('.ad-timeline-item');
    const date = live.querySelector('.ad-timeline-date');
    const title = live.querySelector('.ad-timeline-title');
    const text = live.querySelector('.ad-timeline-text');
    const heading = live.querySelector('.ad-timeline-heading');
    const pub = document.getElementById('pub');
    pub.innerHTML = saved;
    const pubBox = pub.querySelector('.ad-timeline');
    const pubItem = pubBox && pubBox.querySelector('.ad-timeline-item');
    const pubDate = pubBox && pubBox.querySelector('.ad-timeline-date');
    return {
      noInline: !live.hasAttribute('style') && !live.querySelector('[style]'),
      cleanNoInline: !/style=/.test(clean),
      cleanClasses: /class="ad-timeline"/.test(clean) && /class="ad-timeline-date"/.test(clean)
        && /class="ad-timeline-text"/.test(clean),
      classes: {
        item: item.className, date: date.className, text: text.className,
        heading: heading.className, title: title.className
      },
      listStyle: cs(live).listStyleType,
      containerBorder: cs(live).borderTopWidth,
      containerRadius: cs(live).borderTopLeftRadius,
      itemDisplay: cs(item).display,
      itemBreak: cs(item).breakInside,
      itemBorder: cs(item).borderTopWidth,
      dateColor: cs(date).color,
      dateWeight: cs(date).fontWeight,
      titleSize: cs(title).fontSize,
      headingList: cs(heading).listStyleType,
      pubDisplay: pubItem && cs(pubItem).display,
      pubBorder: pubBox && cs(pubBox).borderTopWidth,
      pubDateColor: pubDate && cs(pubDate).color,
      pubItemRadius: pubItem && cs(pubItem).borderTopLeftRadius
    };
  });
  check('timeline saved markup uses classes and has no inline styles',
    vertical.noInline && vertical.cleanNoInline && vertical.cleanClasses
      && vertical.classes.item === 'ad-timeline-item' && vertical.classes.date === 'ad-timeline-date'
      && vertical.classes.text === 'ad-timeline-text' && vertical.classes.heading === 'ad-timeline-heading'
      && vertical.classes.title === 'ad-timeline-title', JSON.stringify(vertical));
  check('editor stylesheet draws the vertical timeline from classes',
    vertical.listStyle === 'none' && vertical.containerBorder === '1px'
      && vertical.containerRadius === '6px' && vertical.itemDisplay === 'block'
      && vertical.itemBorder === '1px' && vertical.dateColor === 'rgb(79, 70, 229)'
      && vertical.dateWeight === '700' && vertical.titleSize === '18px' && vertical.headingList === 'none',
    JSON.stringify(vertical));
  check('the published stylesheet draws the saved timeline outside the editor',
    vertical.pubDisplay === 'block' && vertical.pubBorder === '1px'
      && vertical.pubDateColor === 'rgb(79, 70, 229)' && vertical.pubItemRadius === '4px',
    JSON.stringify(vertical));

  const variants = await page.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('timeline');
    ed.setHTML('<p>Start.</p>');
    const p = ed.editable.querySelector('p');
    const r = document.createRange(); r.setStart(p.firstChild || p, 0); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed._savedRange = r.cloneRange();
    const events = [{ date: '2024', title: 'One', body: 'A' }, { date: '2025', title: 'Two', body: 'B' }];
    api.insert(events, { variant: 'horizontal', heading: 'Across' });
    const hBox = ed.editable.querySelector('.ad-timeline-horizontal');
    const hItem = hBox && hBox.querySelector('.ad-timeline-item');
    const hWidth = hBox && getComputedStyle(hBox).width;
    const hItemWidth = hItem && getComputedStyle(hItem).width;
    // The next insert goes after the horizontal one.
    const last = ed.editable.querySelector('.ad-timeline-horizontal');
    const end = document.createRange(); end.setStartAfter(last); end.collapse(true);
    s.removeAllRanges(); s.addRange(end); ed._savedRange = end.cloneRange();
    api.insert([{ date: '2025', title: 'Mark', body: 'Done' }], { variant: 'milestone', heading: 'Dot' });
    const mBox = ed.editable.querySelector('.ad-timeline-milestone');
    const mItem = mBox && mBox.querySelector('.ad-timeline-item');
    const mMarker = mBox && mBox.querySelector('.ad-timeline-marker');
    return {
      hClass: hBox && hBox.className,
      hDisplay: hItem && getComputedStyle(hItem).display,
      hVertical: hItem && getComputedStyle(hItem).verticalAlign,
      narrower: hWidth && hItemWidth && parseFloat(hItemWidth) < parseFloat(hWidth),
      hNoInline: !!hBox && !hBox.hasAttribute('style') && !hBox.querySelector('[style]'),
      mClass: mBox && mBox.className,
      mMarker: !!mMarker,
      mMarkerPosition: mMarker && getComputedStyle(mMarker).position,
      mMarkerColor: mMarker && getComputedStyle(mMarker).backgroundColor,
      mPaddingLeft: mItem && getComputedStyle(mItem).paddingLeft,
      mBorderLeft: mItem && getComputedStyle(mItem).borderLeftWidth,
      mNoInline: !!mBox && !mBox.hasAttribute('style') && !mBox.querySelector('[style]'),
      bodyClass: mBox && mBox.querySelector('p:not(.ad-timeline-date):not(.ad-timeline-event-title)')
        && mBox.querySelector('p:not(.ad-timeline-date):not(.ad-timeline-event-title)').className
    };
  });
  check('the horizontal variant lays items out side by side and keeps column width',
    /ad-timeline-horizontal/.test(variants.hClass) && variants.hDisplay === 'inline-block'
      && variants.hVertical === 'top' && variants.narrower && variants.hNoInline,
    JSON.stringify(variants));
  check('the milestone variant shows an accent marker beside the item text',
    /ad-timeline-milestone/.test(variants.mClass) && variants.mMarker
      && variants.mMarkerPosition === 'absolute' && variants.mMarkerColor === 'rgb(79, 70, 229)'
      && variants.mPaddingLeft === '30px' && variants.mBorderLeft === '3px' && variants.mNoInline
      && variants.bodyClass === 'ad-timeline-text', JSON.stringify(variants));

  // Narrow screens stack horizontal items, and print keeps items whole and readable.
  await page.setViewportSize({ width: 500, height: 800 });
  const narrow = await page.evaluate(() => {
    const item = document.querySelector('.ad-timeline-horizontal .ad-timeline-item');
    const pub = document.getElementById('pub');
    return { display: item && getComputedStyle(item).display };
  });
  check('horizontal items stack on a narrow screen', narrow.display === 'block', JSON.stringify(narrow));
  await page.setViewportSize({ width: 1100, height: 850 });
  await page.emulateMedia({ media: 'print' });
  const printed = await page.evaluate(() => {
    const item = document.querySelector('.ad-timeline .ad-timeline-item');
    const date = document.querySelector('.ad-timeline .ad-timeline-date');
    const pub = document.querySelector('#pub .ad-timeline-item');
    const pubDate = document.querySelector('#pub .ad-timeline-date');
    const cs = (el) => el ? getComputedStyle(el) : null;
    return {
      breakInside: cs(item) && cs(item).breakInside,
      pageBreak: cs(item) && cs(item).pageBreakInside,
      color: cs(item) && cs(item).color,
      background: cs(item) && cs(item).backgroundColor,
      dateColor: cs(date) && cs(date).color,
      pubBreak: cs(pub) && cs(pub).breakInside,
      pubDateColor: cs(pubDate) && cs(pubDate).color
    };
  });
  check('print rules keep timeline items together with readable colours',
    printed.breakInside === 'avoid' && printed.pageBreak === 'avoid'
      && printed.color === 'rgb(17, 17, 17)' && printed.background === 'rgb(255, 255, 255)'
      && printed.dateColor === 'rgb(55, 48, 163)' && printed.pubBreak === 'avoid'
      && printed.pubDateColor === 'rgb(55, 48, 163)', JSON.stringify(printed));
  await page.emulateMedia({ media: 'screen' });

  const edited = await page.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('timeline');
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    ed.setHTML('<p>Start.</p>');
    const p = ed.editable.querySelector('p');
    const r = document.createRange(); r.setStart(p.firstChild || p, 0); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed._savedRange = r.cloneRange();
    api.insert([{ date: '2024', title: 'Old', body: 'Old body' }], { heading: 'Before' });
    const box = ed.editable.querySelector('.ad-timeline');
    api.edit(box);
    await wait(40);
    const dlg = document.querySelector('.aurora-dialog-box');
    const heading = dlg && dlg.querySelector('input[aria-label="Timeline title (optional)"]');
    const events = dlg && dlg.querySelector('textarea[aria-label="Events"]');
    const prefilled = { heading: heading && heading.value, events: events && events.value };
    if (heading) heading.value = 'After';
    if (events) events.value = '2026 | New | New body';
    const primary = dlg && dlg.querySelector('.aurora-primary');
    if (primary) primary.click();
    await wait(550);
    const live = ed.editable.querySelector('.ad-timeline');
    const saved = ed.getHTML();
    return {
      prefilled,
      title: live && live.querySelector('.ad-timeline-title') && live.querySelector('.ad-timeline-title').textContent,
      date: live && live.querySelector('.ad-timeline-date') && live.querySelector('.ad-timeline-date').textContent,
      text: live && live.querySelector('.ad-timeline-text') && live.querySelector('.ad-timeline-text').textContent,
      noInline: !live || (!live.hasAttribute('style') && !live.querySelector('[style]') && !/style=/.test(saved)),
      dialogClosed: !document.querySelector('.aurora-dialog-box'),
      errors: 0
    };
  });
  check('editing a timeline keeps classes and round-trips without inline styles',
    edited.prefilled.heading === 'Before' && edited.prefilled.events.includes('Old')
      && edited.title === 'After' && edited.date === '2026' && edited.text === 'New body'
      && edited.noInline && edited.dialogClosed, JSON.stringify(edited));
  check('no page errors', errors.length === 0, errors.join('; '));
} catch (err) {
  check('the timeline CSS test completes without throwing', false, err && err.stack ? err.stack : String(err));
} finally {
  await browser.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already removed */ }
}
console.log(`${ok}/${total} timeline CSS checks pass`);
process.exit(ok === total ? 0 : 1);
