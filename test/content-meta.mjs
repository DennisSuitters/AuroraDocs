import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const b = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
let ok = true;
const note = (name, pass, x = '') => {
  if (!pass) ok = false;
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + name + (x ? '  ' + x : ''));
};

await p.setContent('<!doctype html><html lang="en"><head><meta charset="utf-8"></head>' +
  '<body><div id="ad-meta-editor"></div></body></html>');
await p.addScriptTag({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist/auroradocs.min.js') });
await p.addScriptTag({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'plugins/content-meta/aurora-content-meta.js') });
await p.evaluate(() => AuroraDocs.create(document.getElementById('ad-meta-editor'), {
  id: 'content-meta-test',
  plugins: ['content-meta'],
  pluginOptions: { contentMeta: { suggestions: ['Guide', 'Release'] } },
  initialContent: '<h2>Page</h2><p>Body copy.</p>'
}));
await p.waitForFunction(() => document.querySelector('[data-cmd="contentMeta"]'), null, { timeout: 10000 });
await p.evaluate(() => {
  const ed = AuroraDocs.get(document.getElementById('ad-meta-editor'));
  window.__metaEd = ed;
  window.__changes = [];
  ed.on('contentmeta:change', (v) => window.__changes.push(v));
  ed.setData('cms.meta', { slug: 'seed-page', excerpt: 'Seed', tags: ['Seed'] });
});

await p.click('[data-cmd="contentMeta"]');
await p.waitForSelector('.aurora-cm-slug');
const seeded = await p.evaluate(() => ({
  slug: document.querySelector('.aurora-cm-slug').value,
  excerpt: document.querySelector('.aurora-cm-excerpt').value,
  tags: document.querySelector('.aurora-cm-tags').value,
  list: !!document.querySelector('datalist option')
}));
note('the dialog opens from the toolbar and reads stored metadata',
  seeded.slug === 'seed-page' && seeded.excerpt === 'Seed' && seeded.tags === 'Seed', JSON.stringify(seeded));
note('tag suggestions are offered in a datalist', seeded.list === true);

// Invalid values stay in the dialog, mark the field and do not touch the stored data.
await p.fill('.aurora-cm-slug', 'Not A Slug');
await p.fill('.aurora-cm-canonical', 'ftp://example.com/file');
await p.click('.aurora-dialog-foot .aurora-primary');
const rejected = await p.evaluate(() => ({
  open: !!document.querySelector('.aurora-cm-slug'),
  invalid: document.querySelector('.aurora-cm-slug').getAttribute('aria-invalid'),
  slugError: !document.querySelector('.aurora-cm-slug')._error.hidden,
  urlError: !document.querySelector('.aurora-cm-canonical')._error.hidden,
  stored: window.__metaEd.getData('cms.meta')
}));
note('an invalid slug and URL are reported inline and the dialog stays open',
  rejected.open && rejected.invalid === 'true' && rejected.slugError && rejected.urlError,
  JSON.stringify(rejected));
note('a rejected save leaves the stored metadata alone', rejected.stored.slug === 'seed-page',
  JSON.stringify(rejected.stored));

await p.fill('.aurora-cm-slug', 'about-the-team');
await p.fill('.aurora-cm-excerpt', 'Who we are and what we build.');
await p.fill('.aurora-cm-canonical', 'https://example.com/about');
await p.fill('.aurora-cm-social', 'https://example.com/og.png');
await p.fill('.aurora-cm-tags', 'Guide, release, guide');
await p.click('.aurora-dialog-foot .aurora-primary');
await p.waitForFunction(() => !document.querySelector('.aurora-cm-slug'), null, { timeout: 5000 });

const saved = await p.evaluate(() => {
  const ed = window.__metaEd;
  const plugin = ed.getPlugin('content-meta');
  return {
    stored: ed.getData('cms.meta'),
    json: plugin.asJSON(),
    get: plugin.get(),
    changes: window.__changes,
    html: ed.getHTML()
  };
});
note('Save stores the values in cms.meta', saved.stored.slug === 'about-the-team'
  && saved.stored.canonical === 'https://example.com/about', JSON.stringify(saved.stored));
note('tags are split, trimmed and de-duplicated',
  JSON.stringify(saved.stored.tags) === JSON.stringify(['Guide', 'release']), JSON.stringify(saved.stored.tags));
note('asJSON() returns the documented plain object',
  JSON.stringify(Object.keys(saved.json)) === JSON.stringify(['slug', 'excerpt', 'canonical', 'socialImage', 'tags']),
  JSON.stringify(saved.json));
note('get() returns a copy, not the stored object', saved.get !== saved.stored);
note('a change event carries the new metadata',
  saved.changes.length === 1 && saved.changes[0].slug === 'about-the-team', JSON.stringify(saved.changes));
note('metadata is never written into the document', !/cms\.meta|about-the-team/.test(saved.html), saved.html.slice(0, 80));

const api = await p.evaluate(() => {
  const plugin = window.__metaEd.getPlugin('content-meta');
  const bad = plugin.set({ slug: 'Not Valid', canonical: 'javascript:alert(1)' });
  const good = plugin.set({ slug: 'second-page', tags: 'One,two' });
  return { bad, good, slug: plugin.get().slug, tags: plugin.get().tags, changes: window.__changes.length };
});
note('set() refuses invalid values and accepts valid ones',
  api.bad === false && api.good === true && api.slug === 'second-page'
  && JSON.stringify(api.tags) === JSON.stringify(['One', 'two']), JSON.stringify(api));

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS content metadata' : 'FAIL content metadata');
await b.close();
process.exit(ok ? 0 : 1);
