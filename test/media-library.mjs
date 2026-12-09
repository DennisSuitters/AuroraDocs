import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x = '') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  ' + x : '')); };

await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.addScriptTag({ url: `${BASE}/plugins/media-library/aurora-media-library.js` });

// A deliberately mixed index: one usable entry and six that a CMS must not insert.
const index = [
  { id: 'ok', name: 'Ok image', src: 'ok.svg', alt: 'A valid image', caption: 'A caption',
    width: 320, height: 200 },
  { id: 'plain', name: 'Plain image', src: 'plain.svg', alt: 'No caption', width: 160, height: 90 },
  { id: 'ok', name: 'Duplicate id', src: 'dup.svg', alt: 'duplicate' },
  { id: 'bad id', name: 'Bad id', src: 'ok.svg', alt: 'bad id' },
  { id: 'scheme', name: 'Scheme', src: 'javascript:alert(1)', alt: 'scheme' },
  { id: 'parent', name: 'Parent', src: '../secret.svg', alt: 'parent' },
  { id: 'root', name: 'Root', src: '/secret.svg', alt: 'root' },
  { id: 'protocol', name: 'Protocol', src: '//evil.example/x.svg', alt: 'protocol' },
  { id: 'noalt', name: 'No alt', src: 'ok.svg' }
];
await p.route('**/media-fixture/index.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify(index)
}));

await p.evaluate((indexUrl) => new Promise((resolve, reject) => {
  const host = document.createElement('div');
  host.id = 'ad-media-test';
  host.style.margin = '1rem';
  document.body.appendChild(host);
  AuroraDocs.create(host, {
    id: 'media-test',
    iconPath: '/icons/',
    langPath: '/lang/',
    plugins: ['media-library'],
    pluginOptions: { mediaLibrary: { index: indexUrl } },
    initialContent: '<p>Before the picture.</p><p>After it.</p>'
  }).then((ed) => {
    window.__mediaEd = ed;
    ed.focus();
    const para = ed.editable.querySelector('p');
    const range = document.createRange();
    range.setStart(para.firstChild, para.firstChild.length);
    range.collapse(true);
    ed._setSelectionRange(range);
    resolve(true);
  }, reject);
}), `${BASE}/media-fixture/index.json`);

const items = await p.evaluate(() => window.__mediaEd.getPlugin('media-library').items());
note('the index is normalised, unsafe and duplicate entries are dropped',
  items.length === 2 && items[0].id === 'ok' && items[1].id === 'plain',
  JSON.stringify(items.map((item) => item.id)));
note('a relative src is resolved beside the index', items[0] && items[0].src === `${BASE}/media-fixture/ok.svg`,
  items[0] && items[0].src);
note('width and height are kept only when they are positive numbers',
  items[0] && items[0].width === 320 && items[0].height === 200);

// The command opens the picker: one tile, Insert disabled until it is chosen.
await p.evaluate(() => window.__mediaEd.runCommand('mediaLibrary'));
await p.waitForSelector('.aurora-media-item', { timeout: 5000 });
const tiles = await p.$$eval('.aurora-media-item', (nodes) => nodes.map((n) => n.getAttribute('data-id')));
note('the picker shows the usable entries only', tiles.length === 2 && tiles[0] === 'ok',
  JSON.stringify(tiles));
const disabledBefore = await p.$eval('.aurora-dialog-foot .aurora-primary', (b) => b.disabled);
note('Insert is disabled before an item is chosen', disabledBefore === true);
await p.click('.aurora-media-item');
const disabledAfter = await p.$eval('.aurora-dialog-foot .aurora-primary', (b) => b.disabled);
note('choosing an item enables Insert', disabledAfter === false);
await p.click('.aurora-dialog-foot .aurora-primary');
await p.waitForFunction(() => !!document.querySelector('#ad-media-test .aurora-editable figure.ad-media'), null, { timeout: 5000 });

const figure = await p.evaluate(() => {
  const fig = document.querySelector('#ad-media-test .aurora-editable figure.ad-media');
  const img = fig.querySelector('img');
  return {
    src: img.getAttribute('src'), alt: img.getAttribute('alt'),
    width: img.getAttribute('width'), height: img.getAttribute('height'),
    caption: (fig.querySelector('figcaption') || {}).textContent || '',
    html: window.__mediaEd.getHTML()
  };
});
note('Insert adds a figure with the image, alt text and sizes',
  figure.src === `${BASE}/media-fixture/ok.svg` && figure.alt === 'A valid image'
    && figure.width === '320' && figure.height === '200', JSON.stringify(figure).slice(0, 180));
note('a caption becomes a figcaption', figure.caption === 'A caption', figure.caption);
note('the saved HTML keeps the figure and its class', /<figure class="ad-media">/.test(figure.html), figure.html.slice(0, 120));

// The public API inserts by id and refuses an unknown one.
const apiInsert = await p.evaluate(() => window.__mediaEd.getPlugin('media-library').insert('ok'));
const missing = await p.evaluate(() => window.__mediaEd.getPlugin('media-library').insert('missing'));
note('the public insert(id) inserts a known entry', apiInsert === true);
note('the public insert(id) refuses an unknown entry', missing === false);
await p.evaluate(() => window.__mediaEd.getPlugin('media-library').insert('plain'));
const plain = await p.evaluate(() => {
  const figures = document.querySelectorAll('#ad-media-test .aurora-editable figure.ad-media');
  const fig = figures[figures.length - 1];
  return { figures: figures.length, caption: fig.querySelector('figcaption') };
});
note('an entry without a caption inserts no empty figcaption', plain.figures >= 2 && plain.caption === null,
  JSON.stringify(plain));

// Search narrows the grid and reports when nothing matches.
await p.evaluate(() => window.__mediaEd.runCommand('mediaLibrary'));
await p.waitForSelector('.aurora-media-search', { timeout: 5000 });
await p.fill('.aurora-media-search', 'zzz');
const filtered = await p.evaluate(() => ({
  visible: Array.from(document.querySelectorAll('.aurora-media-item')).filter((n) => !n.hidden).length,
  status: (document.querySelector('.aurora-media-msg') || {}).textContent || ''
}));
note('a search with no match hides every tile and says so',
  filtered.visible === 0 && /no media matches/i.test(filtered.status), JSON.stringify(filtered));
await p.fill('.aurora-media-search', 'valid');
const found = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-media-item'))
  .filter((n) => !n.hidden).length);
note('a search matches the alt text as well as the name', found === 1, 'visible=' + found);

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS media library' : 'FAIL media library');
await b.close();
process.exit(ok ? 0 : 1);
