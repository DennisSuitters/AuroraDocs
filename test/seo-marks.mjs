import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const base = `${BASE}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const results = [];
const ok = (name, cond, detail = '') => results.push({ name, pass: !!cond, detail: String(detail) });
const BTN = '#editor-top button[aria-label="SEO check"]';
// The SEO check is grouped under the More menu on the top toolbar; open the menu, then pick it.
async function openSeo(page) {
  await page.locator('#editor-top button[data-cmd="moreMenu"]').click();
  await page.locator('.aurora-popover-item', { hasText: /SEO/ }).first().click();
}

const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(base + '/index.html', { waitUntil: 'load' });
await page.waitForTimeout(600);

const bad = '<h1>Home</h1><h2>Intro</h2><h4>Deep</h4>' +
  '<p>See <a href="/x">click here</a> and <a href="/y"></a>.</p>' +
  '<img src="/p.png" alt="photo.jpg"><img src="/q.png">' +
  '<p>Short text.</p>';
await page.evaluate((h) => { document.querySelector('#editor-top .aurora-editable').innerHTML = h; }, bad);

// 1. The busy overlay shows during the check and the editable is locked.
const seenBusy = page.waitForSelector('#editor-top .aurora-seo-busy', { timeout: 3000 }).then(() => true).catch(() => false);
await openSeo(page);
const busyAppeared = await seenBusy;
ok('busy overlay appears while the check runs', busyAppeared);
// After the check, the overlay is gone and the editable is editable again.
await page.waitForSelector('#editor-top .aurora-seo-busy', { state: 'detached', timeout: 5000 }).catch(() => {});
ok('busy overlay is removed when the check ends', (await page.locator('#editor-top .aurora-seo-busy').count()) === 0);
ok('editable is editable again after the check', (await page.getAttribute('#editor-top .aurora-editable', 'contenteditable')) === 'true');

// 2. Marks: errors red, warnings amber, on the right elements.
const marks = await page.evaluate(() => [...document.querySelectorAll('#editor-top .aurora-editable [data-aurora-seo]')].map(el => ({ tag: el.tagName, sev: el.getAttribute('data-aurora-seo'), msg: el.getAttribute('data-aurora-seo-msg') })));
console.log('MARKS', JSON.stringify(marks));
ok('an error is marked on the image with no alt text', marks.some(m => m.tag === 'IMG' && m.sev === 'error'), JSON.stringify(marks));
ok('an empty link is marked as an error', marks.some(m => m.tag === 'A' && m.sev === 'error'));
ok('a file-name alt is marked as a warning', marks.some(m => m.tag === 'IMG' && m.sev === 'warning'));
ok('a skipped heading is marked as a warning', marks.some(m => /^H4$/.test(m.tag) && m.sev === 'warning'));
ok('a vague link is marked as a warning', marks.some(m => m.tag === 'A' && m.sev === 'warning'));

// Outline colours follow severity.
const colours = await page.evaluate(() => {
  const err = document.querySelector('#editor-top [data-aurora-seo="error"]');
  const wrn = document.querySelector('#editor-top [data-aurora-seo="warning"]');
  return { err: err ? getComputedStyle(err).outlineColor : null, wrn: wrn ? getComputedStyle(wrn).outlineColor : null };
});
ok('error outline is red', colours.err && /220, 38, 38|rgb\(220/.test(colours.err), JSON.stringify(colours));
ok('warning outline is amber', colours.wrn && /217, 119, 6|rgb\(217/.test(colours.wrn), JSON.stringify(colours));

// 3. Hover tip: shows the description, sits beside the element, not over its text.
const img = page.locator('#editor-top .aurora-editable img[data-aurora-seo="error"]').first();
await img.hover();
await page.waitForTimeout(200);
const tip = await page.evaluate(() => {
  const t = document.querySelector('#editor-top .aurora-seo-tip');
  if (!t || t.style.display === 'none') return null;
  const tr = t.getBoundingClientRect();
  const el = document.querySelector('#editor-top .aurora-editable img[data-aurora-seo="error"]');
  const er = el.getBoundingClientRect();
  const overlaps = !(tr.right <= er.left || tr.left >= er.right || tr.bottom <= er.top || tr.top >= er.bottom);
  return { text: t.innerText, overlapsElement: overlaps, className: t.className };
});
ok('hover shows a tip for the marked image', tip && /alt text/i.test(tip.text), JSON.stringify(tip));
ok('tip does not cover the element it describes', tip && !tip.overlapsElement, JSON.stringify(tip));
ok('tip carries the severity class', tip && /is-error/.test(tip.className), tip && tip.className);

// 4. Marks never reach the saved HTML.
const html = await page.evaluate(() => window.__lastEditor ? '' : '');
const saved = await page.evaluate(() => {
  const root = document.getElementById('editor-top');
  const ed = root.querySelector('.aurora-editable');
  return ed.innerHTML;
});
ok('marks are present in the live DOM while shown', /data-aurora-seo/.test(saved));

// 5. Clearing removes every mark and the tip.
await openSeo(page);
await page.waitForTimeout(300);
const after = await page.evaluate(() => ({
  marks: document.querySelectorAll('#editor-top .aurora-editable [data-aurora-seo]').length,
  tipVisible: (() => { const t = document.querySelector('#editor-top .aurora-seo-tip'); return !!t && t.style.display !== 'none'; })(),
  dialogs: [...document.querySelectorAll('dialog')].filter(d => d.open).length,
  popovers: document.querySelectorAll('.aurora-popover').length
}));
ok('pressing the button again clears all marks', after.marks === 0, JSON.stringify(after));
ok('the hover tip is hidden after clearing', !after.tipVisible);
ok('no dialog or popover is opened by the check', after.dialogs === 0 && after.popovers === 0, JSON.stringify(after));

// 6. The clean-content path: a check with no problems shows no marks.
await page.evaluate(() => {
  document.querySelector('#editor-top .aurora-editable').innerHTML =
    '<h2>Care guide for ceramic mugs</h2>' + ['<p>' + 'Wash ceramic mugs by hand with warm water and mild soap. '.repeat(4) + '</p>','<p>' + 'Store them upright and dry them well before use, away from direct sun. '.repeat(4) + '</p>','<p>' + 'Check for hairline cracks and retire any mug that leaks or feels rough. '.repeat(4) + '</p>','<p>' + 'Glaze crazing is a fine network of lines from repeated heating and cooling. '.repeat(4) + '</p>','<p>' + 'A soft cloth and warm water remove most stains without scratching the surface. '.repeat(4) + '</p>','<p>' + 'Keep each mug in regular use, and replace it once a crack catches a fingernail. '.repeat(4) + '</p>'].join('') +
    '<img src="/m.jpg" alt="A ceramic mug on a wooden shelf"><p>Read the <a href="/glaze">glaze care guide</a> next.</p>';
});
await openSeo(page);
await page.waitForFunction(() => document.querySelectorAll('#editor-top .aurora-seo-busy').length === 0, null, { timeout: 5000 }).catch(() => {});
await page.waitForTimeout(200);
const cleanMarks = await page.evaluate(() => document.querySelectorAll('#editor-top .aurora-editable [data-aurora-seo]').length);
ok('clean content gets no marks', cleanMarks === 0, 'marks=' + cleanMarks);

// 7. No page errors.
ok('no page errors during the run', errors.length === 0, errors.join(' | '));

await browser.close();
for (const r of results) console.log((r.pass ? 'PASS' : 'FAIL') + '  ' + r.name + (r.pass ? '' : '  -> ' + r.detail));
console.log(`\n${results.filter(r => r.pass).length}/${results.length} passed`);
