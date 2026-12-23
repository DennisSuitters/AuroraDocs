import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
const G = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
await p.evaluate((g) => window.auroraEditors.top.setHTML(
  '<h1>Guide</h1>' +
  '<h4>Skipped level</h4>' +
  '<h2>Empty heading</h2><h2></h2>' +
  '<p><img src="' + g + '"></p>' +
  '<p><img src="' + g + '" alt="A red bicycle"></p>' +
  '<p><img src="' + g + '" alt="holiday-photo.jpg"></p>' +
  '<p><img src="' + g + '" alt="" data-decorative="true"></p>' +
  '<p><a href="/docs"></a></p>' +
  '<p><a href="/help">Help</a></p>' +
  '<table><tr><td>a</td><td>b</td></tr></table>' +
  '<p style="font-size:10px">Tiny text here</p>'), G);
await p.waitForTimeout(200);
const r = await p.evaluate(() => window.auroraEditors.top.getPlugin('a11y-check').run());
const errMsgs = r.errors.map(x => x.message).join(' || ');
const warnMsgs = r.warnings.map(x => x.message).join(' || ');
note('missing alt is an error', r.errors.filter(x => /alt text/.test(x.message)).length === 1, errMsgs);
const flaggedImgs = await p.evaluate(() => [...window.auroraEditors.top.editable.querySelectorAll('img[data-aurora-a11y]')].map(i => ({ alt: i.getAttribute('alt'), deco: i.getAttribute('data-decorative') })));
note('only the unlabelled image is an error, not the labelled or decorative ones', flaggedImgs.length === 2 && flaggedImgs.some(i => i.alt === null && i.deco === null), JSON.stringify(flaggedImgs));
note('a file name as alt text is a warning', r.warnings.some(x => /file name/i.test(x.message)), warnMsgs);
note('an empty heading is an error', r.errors.some(x => /heading is empty/i.test(x.message)), errMsgs);
note('a skipped heading level is a warning naming the levels', r.warnings.some(x => /H1 to H4|H2 to H4/.test(x.message) || /skips from/.test(x.message)), warnMsgs);
note('an empty link is an error', r.errors.some(x => /no text a screen reader/i.test(x.message)), errMsgs);
note('a table without header cells is a warning', r.warnings.some(x => /header cells/i.test(x.message)), warnMsgs);
note('small body text is a warning naming the size', r.warnings.some(x => /Text is \d+px/.test(x.message)), warnMsgs);
const marked = await p.evaluate(() => [...window.auroraEditors.top.editable.querySelectorAll('[data-aurora-a11y]')].map(n => n.getAttribute('data-aurora-a11y')));
note('problems are marked in place (errors and warnings)', marked.includes('error') && marked.includes('warning'), marked.join(','));
const saved = await p.evaluate(() => window.auroraEditors.top.getHTML());
note('saved HTML contains no accessibility marks', !/data-aurora-a11y/.test(saved));
note('the decorative image keeps its flag in saved HTML', /data-decorative="true"/.test(saved));

// The toolbar button toggles: a second press clears the marks.
await p.evaluate(() => window.auroraEditors.top.getPlugin('a11y-check').clear());
note('clear removes every mark', (await p.locator('[data-aurora-a11y]').count()) === 0);

// A fully accessible page reports no errors.
await p.evaluate((g) => window.auroraEditors.top.setHTML('<h1>Clear</h1><h2>Section</h2><p><img src="' + g + '" alt="A clear picture"></p><p><a href="/x">Read more</a></p>'), G);
await p.waitForTimeout(150);
const clean = await p.evaluate(() => window.auroraEditors.top.getPlugin('a11y-check').run());
note('a page with no problems reports no errors', clean.errors.length === 0, JSON.stringify(clean.errors));
// A <details> block is named by its first summary, so a missing or empty one leaves the block nameless.
await p.evaluate(() => window.auroraEditors.top.setHTML(
  '<h1>Collapsible blocks</h1>' +
  '<details><p>No summary.</p></details>' +
  '<details><summary></summary><p>Empty summary.</p></details>' +
  '<details><summary>Good summary</summary><p>Named block.</p></details>'));
await p.waitForTimeout(150);
const shapes = await p.evaluate(() => window.auroraEditors.top.getPlugin('a11y-check').run());
const found = (list, re) => list.filter((x) => re.test(x.message)).length;
const errText = shapes.errors.map((x) => x.message).join(' || ');
const warnText = shapes.warnings.map((x) => x.message).join(' || ');
note('a collapsible block with no summary is an error', found(shapes.errors, /no summary/i) === 1, errText);
note('an empty summary is an error', found(shapes.errors, /summary is empty/i) === 1, errText);
note('the named block is not flagged', shapes.errors.length === 2 && shapes.warnings.length === 0,
  shapes.errors.length + ' errors, ' + shapes.warnings.length + ' warnings: ' + errText + ' || ' + warnText);

// Colour contrast: read the rendered colours and check WCAG 2.2 AA thresholds.
await p.evaluate(() => window.auroraEditors.top.setHTML(
  '<h1>Contrast</h1>' +
  '<p id="low" style="color:#999999;background-color:#ffffff">Low contrast text</p>' +
  '<p id="good" style="color:#333333;background-color:#ffffff">Readable text</p>' +
  '<p id="largeLow" style="font-size:24px;color:#999999;background-color:#ffffff">Large low contrast</p>' +
  '<p id="largePass" style="font-size:24px;color:#888888;background-color:#ffffff">Large readable text</p>' +
  '<p id="boldPass" style="font-size:18.66px;font-weight:700;color:#888888;background-color:#ffffff">Bold large readable</p>' +
  '<p id="normalFails" style="font-size:18px;color:#888888;background-color:#ffffff">Normal size not large</p>' +
  '<div style="background-color:#111111"><p id="dark" style="color:#ffffff">Light on dark</p></div>' +
  '<div style="background-color:rgba(0,0,0,0.5)"><p id="translucent" style="color:#222222">Dark text on a translucent background</p></div>' +
  '<p id="alphaText" style="color:rgba(255,255,255,0.4);background-color:#000000">Transparent white text</p>' +
  '<p id="lowParent" style="color:#999999;background-color:#ffffff">Low <span id="lowChild">child</span></p>'));
await p.waitForTimeout(150);
const contrast = await p.evaluate(async () => {
  const ed = window.auroraEditors.top;
  const report = await ed.getPlugin('a11y-check').run();
  const mark = (id) => {
    const el = ed.editable.querySelector('#' + id);
    return { attr: el ? el.getAttribute('data-aurora-a11y') : 'missing', msg: el ? el.getAttribute('data-aurora-a11y-msg') : '' };
  };
  return {
    warnings: report.warnings.filter((x) => /contrast/i.test(x.message)).map((x) => x.message),
    low: mark('low'), good: mark('good'), largeLow: mark('largeLow'), largePass: mark('largePass'),
    boldPass: mark('boldPass'), normalFails: mark('normalFails'), dark: mark('dark'),
    translucent: mark('translucent'), alphaText: mark('alphaText'), lowParent: mark('lowParent'), lowChild: mark('lowChild'),
    saved: ed.getHTML()
  };
});
note('low contrast normal text is a warning with the ratio',
  contrast.low.attr === 'warning' && /contrast is 2\.85:1; use at least 4\.5:1/i.test(contrast.low.msg), JSON.stringify(contrast.low));
note('readable normal text is not flagged', contrast.good.attr === null, JSON.stringify(contrast.good));
note('large text needs 3:1: low fails and readable passes',
  contrast.largeLow.attr === 'warning' && /use at least 3:1/i.test(contrast.largeLow.msg) && contrast.largePass.attr === null,
  JSON.stringify({ low: contrast.largeLow, pass: contrast.largePass }));
note('bold 14pt text counts as large; normal 18px needs 4.5:1',
  contrast.boldPass.attr === null && contrast.normalFails.attr === 'warning',
  JSON.stringify({ bold: contrast.boldPass, normal: contrast.normalFails }));
note('light text on a dark background passes', contrast.dark.attr === null, JSON.stringify(contrast.dark));
note('a translucent background is composited before measuring',
  contrast.translucent.attr === 'warning' && /contrast is/i.test(contrast.translucent.msg), JSON.stringify(contrast.translucent));
note('translucent text is composited before measuring',
  contrast.alphaText.attr === 'warning' && /contrast is/i.test(contrast.alphaText.msg), JSON.stringify(contrast.alphaText));
note('a child with the same inherited failure is not flagged twice',
  contrast.lowParent.attr === 'warning' && contrast.lowChild.attr === null,
  JSON.stringify({ parent: contrast.lowParent, child: contrast.lowChild }));
note('contrast marks are never saved', !/data-aurora-a11y/.test(contrast.saved));

const noContrast = await p.evaluate(async () => {
  const ed = window.auroraEditors.top;
  const api = ed.getPlugin('a11y-check');
  api.setOption('checks', { contrast: false });
  const report = await api.run();
  const marked = ed.editable.querySelector('#low').getAttribute('data-aurora-a11y');
  api.setOption('checks', {});
  api.clear();
  return { count: report.warnings.filter((x) => /contrast/i.test(x.message)).length, marked };
});
note('the contrast check can be turned off', noContrast.count === 0 && noContrast.marked === null, JSON.stringify(noContrast));

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS accessibility checker' : 'FAIL accessibility checker');
await b.close(); process.exit(ok ? 0 : 1);
