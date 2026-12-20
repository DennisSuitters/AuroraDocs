// Saving empty content: markup that holds only empty wrappers is saved as an empty string.
// Images and other embedded content are kept even when they carry no text.
import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
const ed = () => window.auroraEditors.top;

const saved = (html) => p.evaluate((h) => {
  const e = window.auroraEditors.top;
  e.setHTML(h);
  return { html: e.getHTML(), pretty: e.getHTML(true) };
}, html);

const emptyCases = [
  ['an empty paragraph', '<p></p>'],
  ['a paragraph with a line break', '<p><br></p>'],
  ['whitespace and non-breaking spaces', '<p> &nbsp; </p><p>\u200B</p>'],
  ['nested empty elements', '<div><span></span></div><ul><li></li></ul>'],
  ['an empty heading and blockquote', '<h1></h1><blockquote><p><br></p></blockquote>']
];
for (const [label, html] of emptyCases) {
  const out = await saved(html);
  note('saving ' + label + ' returns an empty string', out.html === '' && out.pretty === '', JSON.stringify(out));
}

const text = await saved('<p>Keep me</p><p><br></p>');
note('saving content with text keeps the markup', /Keep me/.test(text.html) && /<p><br><\/p>/.test(text.html), text.html);

const image = await saved('<p><img src="/p.png" alt="photo"></p>');
note('saving content with only an image keeps the image', /<img[^>]+src="\/p\.png"/.test(image.html), image.html);

const media = await saved('<p><video src="/v.mp4"></video></p>');
note('saving content with only embedded media keeps it', /<video[^>]+src="\/v\.mp4"/.test(media.html), media.html);

const viaSave = await p.evaluate(async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  let captured = null;
  const e = await window.AuroraDocs.create(host, {
    iconPath: '/icons/', langPath: '/lang/',
    save: { onSave: function (html) { captured = html; } }
  });
  e.setHTML('<p><br></p>');
  const emptySaved = await e.save();
  const emptyCaptured = captured;
  e.setHTML('<p><img src="/p.png" alt="photo"></p>');
  const imageSaved = await e.save();
  e.destroy();
  host.remove();
  return { emptySaved, emptyCaptured, imageSaved };
});
note('save() sends an empty string for empty content and keeps an image',
  viaSave.emptySaved === '' && viaSave.emptyCaptured === '' && /<img/.test(viaSave.imageSaved),
  JSON.stringify(viaSave));

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS empty save' : 'FAIL empty save');
await b.close(); process.exit(ok ? 0 : 1);
