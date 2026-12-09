import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x = '') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  ' + x : '')); };

await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.addScriptTag({ url: `${BASE}/plugins/media-files/aurora-media-files.js` });

// A deliberately mixed index: three usable entries and five a CMS must not insert.
const index = [
  { id: 'pdf', name: 'Guide', src: 'guide.pdf', kind: 'pdf', description: 'The printed guide' },
  { id: 'video', name: 'Clip', src: 'clip.mp4', kind: 'video' },
  { id: 'audio', name: 'Tone', src: 'tone.wav', kind: 'audio', description: 'A short tone' },
  { id: 'pdf', name: 'Duplicate id', src: 'dup.pdf', kind: 'pdf' },
  { id: 'scheme', name: 'Scheme', src: 'javascript:alert(1)', kind: 'pdf' },
  { id: 'parent', name: 'Parent', src: '../secret.pdf', kind: 'pdf' },
  { id: 'root', name: 'Root', src: '/secret.pdf', kind: 'pdf' },
  { id: 'protocol', name: 'Protocol', src: '//evil.example/x.pdf', kind: 'pdf' },
  { id: 'kind', name: 'Bad kind', src: 'x.pdf', kind: 'exe' },
  { id: 'noname', name: '', src: 'x.pdf', kind: 'pdf' }
];
await p.route('**/media-files-fixture/index.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify(index)
}));
await p.route('**/search-media*', (route) => {
  const q = new URL(route.request().url()).searchParams.get('q') || '';
  const items = /remote/i.test(q)
    ? [{ id: 'remote-audio', name: 'Remote tone', src: 'https://media.example.com/tone.wav', kind: 'audio' }]
    : [];
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items }) });
});

await p.evaluate(async ({ indexUrl, searchUrl }) => {
  const host = document.createElement('div');
  host.id = 'mf-test';
  host.style.margin = '1rem';
  document.body.appendChild(host);
  window.mfEd = await AuroraDocs.create(host, {
    id: 'mf-test',
    plugins: ['media-files'],
    iconPath: '/icons/',
    langPath: '/lang/',
    pluginOptions: { mediaFiles: { index: indexUrl, searchUrl: searchUrl } },
    initialContent: '<p>Before the file.</p><p>After it.</p>'
  });
  window.mfEd.focus();
  const para = window.mfEd.editable.querySelector('p');
  const range = document.createRange();
  range.setStart(para.firstChild, para.firstChild.length);
  range.collapse(true);
  window.mfEd._setSelectionRange(range);
}, { indexUrl: `${BASE}/media-files-fixture/index.json`, searchUrl: `${BASE}/search-media?q={q}` });

const items = await p.evaluate(() => window.mfEd.getPlugin('media-files').items());
note('the index is normalised, unsafe and duplicate entries are dropped',
  items.length === 3 && items.map((item) => item.id).join(',') === 'pdf,video,audio',
  JSON.stringify(items.map((item) => item.id)));
note('a relative src is resolved beside the index', items[0] && items[0].src === `${BASE}/media-files-fixture/guide.pdf`,
  items[0] && items[0].src);
note('the description and kind are kept', items[0] && items[0].kind === 'pdf' && items[0].description === 'The printed guide',
  JSON.stringify(items[0]));

// The picker shows the usable rows and keeps Insert disabled until one is chosen.
await p.evaluate(() => window.mfEd.runCommand('mediaFiles'));
await p.waitForSelector('.aurora-mf-item', { timeout: 5000 });
const rows = await p.$$eval('.aurora-mf-item', (nodes) => nodes.map((n) => n.getAttribute('data-id')));
note('the picker shows the usable entries only', rows.length === 3 && rows[0] === 'pdf', JSON.stringify(rows));
const disabledBefore = await p.$eval('.aurora-dialog-foot .aurora-primary', (button) => button.disabled);
note('Insert is disabled before a file is chosen', disabledBefore === true);
await p.click('.aurora-mf-item[data-id="pdf"]');
const disabledAfter = await p.$eval('.aurora-dialog-foot .aurora-primary', (button) => button.disabled);
note('choosing a file enables Insert', disabledAfter === false);
await p.click('.aurora-dialog-foot .aurora-primary');
await p.waitForFunction(() => !!document.querySelector('#mf-test .aurora-editable p.ad-file a'), null, { timeout: 5000 });

const pdf = await p.evaluate(() => {
  const link = document.querySelector('#mf-test .aurora-editable p.ad-file a');
  return { href: link.getAttribute('href'), text: link.textContent, cls: link.className, html: window.mfEd.getHTML() };
});
note('a PDF inserts a paragraph with a link to the file',
  pdf.href === `${BASE}/media-files-fixture/guide.pdf` && pdf.text === 'Guide' && /ad-file-link/.test(pdf.cls),
  JSON.stringify(pdf).slice(0, 160));
note('the saved HTML keeps the file paragraph', /<p class="ad-file">/.test(pdf.html), pdf.html.slice(0, 120));

// The public API inserts a video and an audio player, and refuses an unknown id.
const inserted = await p.evaluate(async () => ({
  video: await window.mfEd.getPlugin('media-files').insert('video'),
  audio: await window.mfEd.getPlugin('media-files').insert('audio'),
  missing: await window.mfEd.getPlugin('media-files').insert('missing')
}));
note('the public insert(id) inserts the known entries', inserted.video === true && inserted.audio === true, JSON.stringify(inserted));
note('the public insert(id) refuses an unknown entry', inserted.missing === false);

const players = await p.evaluate(() => {
  const video = document.querySelector('#mf-test .aurora-editable video');
  const audio = document.querySelector('#mf-test .aurora-editable audio');
  return {
    video: video && { src: video.getAttribute('src'), controls: video.hasAttribute('controls'), preload: video.getAttribute('preload') },
    audio: audio && { src: audio.getAttribute('src'), controls: audio.hasAttribute('controls') }
  };
});
note('a video inserts a video element with controls and its source',
  players.video && players.video.src === `${BASE}/media-files-fixture/clip.mp4` && players.video.controls === true,
  JSON.stringify(players.video));
note('an audio file inserts an audio element with controls and its source',
  players.audio && players.audio.src === `${BASE}/media-files-fixture/tone.wav` && players.audio.controls === true,
  JSON.stringify(players.audio));

// Search narrows the list and reports when nothing matches.
await p.evaluate(() => window.mfEd.runCommand('mediaFiles'));
await p.waitForSelector('.aurora-mf-search', { timeout: 5000 });
await p.fill('.aurora-mf-search', 'zzz');
const none = await p.evaluate(() => ({
  visible: Array.from(document.querySelectorAll('.aurora-mf-item')).filter((n) => !n.hidden).length,
  status: (document.querySelector('.aurora-mf-msg') || {}).textContent || ''
}));
note('a search with no match hides every row and says so',
  none.visible === 0 && /no file matches/i.test(none.status), JSON.stringify(none));
await p.fill('.aurora-mf-search', 'tone');
const found = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-mf-item'))
  .filter((n) => !n.hidden).map((n) => n.getAttribute('data-id')));
note('a search matches the description as well as the name', found.length === 1 && found[0] === 'audio', JSON.stringify(found));

await p.fill('.aurora-mf-search', 'remote');
await p.waitForSelector('.aurora-mf-item[data-id="remote-audio"]', { timeout: 5000 });
const remoteRows = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-mf-item'))
  .filter((n) => !n.hidden).map((n) => n.getAttribute('data-id')));
note('a server search adds a file outside the loaded index',
  remoteRows.length === 1 && remoteRows[0] === 'remote-audio', JSON.stringify(remoteRows));
await p.fill('.aurora-mf-search', '');
await p.waitForFunction(() => !document.querySelector('.aurora-mf-item[data-id="remote-audio"]'), null, { timeout: 5000 });
const restored = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-mf-item'))
  .filter((n) => !n.hidden).map((n) => n.getAttribute('data-id')));
note('clearing the search restores the loaded files', restored.join(',') === 'pdf,video,audio', JSON.stringify(restored));

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS media files' : 'FAIL media files');
await b.close();
process.exit(ok ? 0 : 1);
