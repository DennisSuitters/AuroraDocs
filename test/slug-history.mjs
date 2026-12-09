import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x = '') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  ' + x : '')); };

await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.create, null, { timeout: 10000 });
await p.addScriptTag({ url: `${BASE}/plugins/content-meta/aurora-content-meta.js` });
await p.addScriptTag({ url: `${BASE}/plugins/slug-history/aurora-slug-history.js` });

const created = await p.evaluate(async (base) => {
  const host = document.createElement('div');
  host.id = 'sh-test';
  document.body.appendChild(host);
  window.__shEd = await AuroraDocs.create(host, {
    id: 'sh-test',
    plugins: ['content-meta', 'slug-history'],
    iconPath: base + '/icons/',
    langPath: base + '/lang/',
    initialContent: '<p>Document</p>',
    pluginOptions: { slugHistory: { prefix: '/', max: 100 } }
  });
  window.__sh = window.__shEd.getPlugin('slug-history');
  window.__meta = window.__shEd.getPlugin('content-meta');
  window.__changes = [];
  window.__shEd.on('slughistory:change', (v) => window.__changes.push(v));
  return { current: window.__sh.current(), history: window.__sh.history().length };
}, BASE);
note('a new document starts with no slug and no history',
  created.current === '' && created.history === 0, JSON.stringify(created));

const first = await p.evaluate(() => {
  window.__meta.set({ slug: 'old-page' });
  return { current: window.__sh.current(), history: window.__sh.history().length };
});
note('the first slug is stored without a redirect', first.current === 'old-page' && first.history === 0,
  JSON.stringify(first));

const second = await p.evaluate(() => {
  window.__meta.set({ slug: 'new-page' });
  return {
    current: window.__sh.current(),
    history: window.__sh.history(),
    redirects: window.__sh.redirects(),
    stored: window.__shEd.getData('cms.slugHistory'),
    changes: window.__changes.length
  };
});
note('a slug change records one redirect', second.history.length === 1
  && second.history[0].from === 'old-page' && second.history[0].to === 'new-page'
  && !!second.history[0].at, JSON.stringify(second.history));
note('redirects() adds the configured prefix to both slugs',
  second.redirects.length === 1 && second.redirects[0].from === '/old-page'
  && second.redirects[0].to === '/new-page', JSON.stringify(second.redirects));
note('the record is saved in cms.slugHistory and the change event fires',
  second.stored.current === 'new-page' && second.stored.entries.length === 1 && second.changes === 2,
  JSON.stringify(second.stored));

const same = await p.evaluate(() => {
  window.__meta.set({ slug: 'new-page' });
  return window.__sh.history().length;
});
note('saving the same slug adds no redirect', same === 1, 'entries=' + same);

const third = await p.evaluate(() => {
  window.__meta.set({ slug: 'third-page' });
  const history = window.__sh.history();
  return { count: history.length, newest: history[0], oldest: history[1] };
});
note('the newest change comes first', third.count === 2 && third.newest.from === 'new-page'
  && third.newest.to === 'third-page' && third.oldest.from === 'old-page', JSON.stringify(third));

const emptied = await p.evaluate(() => {
  window.__meta.set({ slug: '' });
  const afterClear = { current: window.__sh.current(), count: window.__sh.history().length };
  window.__meta.set({ slug: 'third-page' });
  return { afterClear, restored: window.__sh.current(), count: window.__sh.history().length };
});
note('clearing the slug adds no redirect to the site root',
  emptied.afterClear.current === '' && emptied.afterClear.count === 2
  && emptied.restored === 'third-page' && emptied.count === 2, JSON.stringify(emptied));

await p.evaluate(() => window.__shEd.runCommand('slugHistory'));
await p.waitForSelector('.aurora-sh-row', { timeout: 5000 });
const dialog = await p.evaluate(() => ({
  rows: document.querySelectorAll('.aurora-sh-row').length,
  text: document.querySelector('.aurora-sh-list').textContent,
  current: document.querySelector('.aurora-sh-current').textContent
}));
note('the dialog lists the redirect pairs', dialog.rows === 2
  && dialog.text.indexOf('/old-page') >= 0 && dialog.text.indexOf('/third-page') >= 0,
  JSON.stringify(dialog).slice(0, 200));
note('the dialog names the current slug', /third-page/.test(dialog.current), dialog.current);

await p.click('.aurora-sh-clear');
await p.waitForFunction(() => !document.querySelector('.aurora-sh-row'), null, { timeout: 5000 });
const cleared = await p.evaluate(() => ({
  history: window.__sh.history().length,
  current: window.__sh.current(),
  stored: window.__shEd.getData('cms.slugHistory')
}));
note('Clear history empties the record and keeps the slug', cleared.history === 0
  && cleared.current === 'third-page' && cleared.stored.entries.length === 0, JSON.stringify(cleared));

await p.evaluate(() => window.__shEd.runCommand('slugHistory'));
await p.waitForSelector('.aurora-sh-empty', { timeout: 5000 });
note('the dialog says when there is no history', true);
await p.keyboard.press('Escape');

const html = await p.evaluate(() => window.__shEd.getHTML());
note('the history is never written into the document', !/old-page|new-page|third-page/.test(html), html.slice(0, 80));

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS slug history' : 'FAIL slug history');
await b.close();
process.exit(ok ? 0 : 1);
