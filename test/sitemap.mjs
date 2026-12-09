import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x = '') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  ' + x : '')); };

await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.addScriptTag({ url: `${BASE}/plugins/sitemap/aurora-sitemap.js` });

// A deliberately mixed index: three usable pages and six a sitemap must not list.
const index = [
  { path: '/', lastmod: '2026-01-01', changefreq: 'daily', priority: 1, title: 'Home & news' },
  { path: '/about/', lastmod: '2026-02-03', changefreq: 'monthly', priority: 0.5, title: 'About <us>' },
  { path: '/plain/', changefreq: 'weekly' },
  { path: 'javascript:alert(1)' },
  { path: '/a/../b/' },
  { path: '//evil.example/' },
  { path: '/bad-date/', lastmod: '2026-13-40' },
  { path: '/bad-priority/', priority: 3 },
  { path: '/q/?x=1' }
];
await p.route('**/sitemap-fixture/index.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify(index)
}));

await p.evaluate(async (indexUrl) => {
  const host = document.createElement('div');
  host.id = 'sm-test';
  host.style.margin = '1rem';
  document.body.appendChild(host);
  window.smEd = await AuroraDocs.create(host, {
    id: 'sm-test',
    plugins: ['sitemap'],
    iconPath: '/icons/',
    langPath: '/lang/',
    pluginOptions: { sitemap: { index: indexUrl, siteUrl: '', title: 'Example feed' } },
    initialContent: '<p>Sitemap demo.</p>'
  });
  window.sm = window.smEd.getPlugin('sitemap');
}, `${BASE}/sitemap-fixture/index.json`);

const pages = await p.evaluate(() => window.sm.pages());
note('the index is normalised, unsafe rows are dropped',
  pages.length === 3 && pages.map((row) => row.path).join(',') === '/,/about/,/plain/',
  JSON.stringify(pages));
note('optional fields are kept only when they are valid',
  pages[0].priority === 1 && pages[0].changefreq === 'daily' && pages[2].lastmod === undefined,
  JSON.stringify(pages));

const xml = await p.evaluate(() => window.sm.xml('https://example.com'));
note('the sitemap uses the absolute site URL', xml.indexOf('<loc>https://example.com/</loc>') >= 0
  && xml.indexOf('<loc>https://example.com/about/</loc>') >= 0, xml.slice(0, 200));
note('the sitemap carries lastmod, changefreq and a one-decimal priority',
  xml.indexOf('<lastmod>2026-01-01</lastmod>') >= 0
  && xml.indexOf('<changefreq>daily</changefreq>') >= 0
  && xml.indexOf('<priority>1.0</priority>') >= 0
  && xml.indexOf('<priority>0.5</priority>') >= 0, 'valid');
note('a row without a date or priority omits both elements',
  /<loc>https:\/\/example\.com\/plain\/<\/loc>\s*<changefreq>weekly<\/changefreq>\s*<\/url>/.test(xml),
  xml.slice(-160));

const trailing = await p.evaluate(() => window.sm.xml('https://example.com/'));
note('a trailing slash on the site URL does not double the slash',
  trailing.indexOf('https://example.com//about/') < 0 && trailing.indexOf('https://example.com/about/') >= 0);

const relative = await p.evaluate(() => window.sm.xml(''));
note('an empty site URL writes relative locs',
  relative.indexOf('<loc>/</loc>') >= 0 && relative.indexOf('<loc>/about/</loc>') >= 0,
  relative.slice(0, 160));

const rss = await p.evaluate(() => window.sm.rss('https://example.com'));
note('the feed is RSS 2.0 with the configured channel title',
  rss.indexOf('<rss version="2.0">') >= 0 && rss.indexOf('<title>Example feed</title>') >= 0,
  rss.slice(0, 160));
note('the feed escapes titles and links every item',
  rss.indexOf('<title>Home &amp; news</title>') >= 0
  && rss.indexOf('<link>https://example.com/about/</link>') >= 0,
  'valid');
note('an item date becomes an RFC 822 pubDate',
  rss.indexOf('<pubDate>Thu, 01 Jan 2026 00:00:00 GMT</pubDate>') >= 0, 'date');

// The dialog previews the sitemap and follows the site URL field.
await p.evaluate(() => window.smEd.runCommand('sitemap'));
await p.waitForSelector('.aurora-sm-preview', { timeout: 5000 });
const opened = await p.evaluate(() => ({
  text: document.querySelector('.aurora-sm-preview').textContent,
  site: document.querySelector('.aurora-sm-site').value,
  download: !!document.querySelector('.aurora-sm-download'),
  copy: !!document.querySelector('.aurora-sm-copy'),
  errorHidden: document.querySelector('.aurora-sm-error').hidden
}));
note('the dialog previews the sitemap and has Copy and Download',
  /<urlset/.test(opened.text) && opened.site === '' && opened.download && opened.copy && opened.errorHidden,
  JSON.stringify({ site: opened.site, download: opened.download, copy: opened.copy }));

await p.fill('.aurora-sm-site', 'https://example.com');
await p.waitForFunction(() => document.querySelector('.aurora-sm-preview').textContent
  .indexOf('https://example.com/about/') >= 0, null, { timeout: 5000 });
note('typing a site URL regenerates the preview', true);

await p.fill('.aurora-sm-site', 'ftp://example.com');
const invalid = await p.evaluate(() => ({
  error: document.querySelector('.aurora-sm-error').hidden === false,
  text: document.querySelector('.aurora-sm-error').textContent,
  invalid: document.querySelector('.aurora-sm-site').getAttribute('aria-invalid'),
  download: document.querySelector('.aurora-sm-download').disabled
}));
note('an invalid site URL is reported and disables Download',
  invalid.error && /http/i.test(invalid.text) && invalid.invalid === 'true' && invalid.download === true,
  JSON.stringify(invalid));

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS sitemap' : 'FAIL sitemap');
await b.close();
process.exit(ok ? 0 : 1);
