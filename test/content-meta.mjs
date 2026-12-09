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

const tagCap = await p.evaluate(() => {
  const plugin = window.__metaEd.getPlugin('content-meta');
  const current = plugin.get();
  const many = Array.from({ length: 51 }, (_, i) => 'tag-' + i);
  const ok = plugin.set({
    slug: current.slug, excerpt: current.excerpt, canonical: current.canonical,
    socialImage: current.socialImage, tags: many
  });
  const tags = plugin.get().tags;
  return { ok, count: tags.length, last: tags[49] };
});
note('tags are capped at 50', tagCap.ok === true && tagCap.count === 50 && tagCap.last === 'tag-49',
  JSON.stringify(tagCap));

// The shared term list is validated as a whole and stored beside the metadata.
const terms = await p.evaluate(() => {
  const plugin = window.__metaEd.getPlugin('content-meta');
  window.__taxChanges = [];
  window.__metaEd.on('taxonomy:change', (v) => window.__taxChanges.push(v));
  const bad = plugin.setTerms('News');
  const badRow = plugin.setTerms(['News', 42]);
  const good = plugin.setTerms(['News', ' news ', 'Guide', '']);
  return {
    bad, badRow, good,
    terms: plugin.terms(),
    stored: window.__metaEd.getData('cms.taxonomy'),
    events: window.__taxChanges.length
  };
});
note('setTerms() refuses a value that is not a list of strings',
  terms.bad === false && terms.badRow === false, JSON.stringify(terms));
note('setTerms() trims and de-duplicates the list', terms.good === true
  && JSON.stringify(terms.terms) === JSON.stringify(['News', 'Guide']), JSON.stringify(terms.terms));
note('the shared terms are stored in cms.taxonomy and announced',
  JSON.stringify(terms.stored.terms) === JSON.stringify(['News', 'Guide']) && terms.events === 1,
  JSON.stringify(terms.stored));

const capped = await p.evaluate(() => {
  const plugin = window.__metaEd.getPlugin('content-meta');
  const many = Array.from({ length: 501 }, (_, i) => 'term-' + i);
  const ok = plugin.setTerms(many);
  const list = plugin.terms();
  plugin.setTerms(['News', 'Guide']);
  return { ok, count: list.length, last: list[499] };
});
note('the shared term list is capped at 500 entries',
  capped.ok === true && capped.count === 500 && capped.last === 'term-499', JSON.stringify(capped));

// The dialog shows the preview and the term manager, and both follow live edits.
await p.click('[data-cmd="contentMeta"]');
await p.waitForSelector('.aurora-cm-preview');
const preview = await p.evaluate(() => ({
  title: document.querySelector('.aurora-cm-preview-title').textContent,
  url: document.querySelector('.aurora-cm-preview-url').textContent,
  excerpt: document.querySelector('.aurora-cm-preview-excerpt').textContent
}));
note('the preview starts from the stored metadata',
  preview.title === 'second-page' && preview.url === 'https://example.com/second-page'
  && preview.excerpt.length > 0, JSON.stringify(preview));

await p.fill('.aurora-cm-slug', 'preview-page');
await p.fill('.aurora-cm-excerpt', 'A short teaser.');
const updated = await p.evaluate(() => ({
  title: document.querySelector('.aurora-cm-preview-title').textContent,
  url: document.querySelector('.aurora-cm-preview-url').textContent,
  excerpt: document.querySelector('.aurora-cm-preview-excerpt').textContent
}));
note('the preview follows the fields as they change',
  updated.title === 'preview-page' && updated.url === 'https://example.com/preview-page'
  && updated.excerpt === 'A short teaser.', JSON.stringify(updated));

const termsUi = await p.evaluate(() => ({
  rows: document.querySelectorAll('.aurora-cm-terms-list li').length,
  datalist: Array.from(document.querySelectorAll('datalist option')).map((o) => o.value)
}));
note('the dialog lists the shared terms and offers them as tag suggestions',
  termsUi.rows === 2 && termsUi.datalist.indexOf('News') >= 0, JSON.stringify(termsUi));

await p.fill('.aurora-cm-term-input', 'Errata');
await p.click('.aurora-cm-term-add');
const added = await p.evaluate(() => {
  const plugin = window.__metaEd.getPlugin('content-meta');
  return {
    terms: plugin.terms(),
    rows: document.querySelectorAll('.aurora-cm-terms-list li').length,
    datalist: Array.from(document.querySelectorAll('datalist option')).map((o) => o.value)
  };
});
note('Add term saves the term and offers it in the datalist',
  JSON.stringify(added.terms) === JSON.stringify(['News', 'Guide', 'Errata'])
  && added.rows === 3 && added.datalist.indexOf('Errata') >= 0, JSON.stringify(added));

await p.click('.aurora-cm-terms-list li .aurora-cm-term-remove');
const removed = await p.evaluate(() => ({
  terms: window.__metaEd.getPlugin('content-meta').terms(),
  rows: document.querySelectorAll('.aurora-cm-terms-list li').length
}));
note('Remove deletes one term from the shared list',
  JSON.stringify(removed.terms) === JSON.stringify(['Guide', 'Errata']) && removed.rows === 2,
  JSON.stringify(removed));

// Over the tag cap: the dialog names the cap, stays open and keeps the stored tags.
await p.fill('.aurora-cm-tags', Array.from({ length: 51 }, (_, i) => 'over-' + i).join(', '));
await p.click('.aurora-dialog-foot .aurora-primary');
const tagLimit = await p.evaluate(() => {
  const field = document.querySelector('.aurora-cm-tags');
  return {
    open: !!field,
    shown: field ? !field._error.hidden : false,
    text: field ? field._error.textContent : '',
    invalid: field ? field.getAttribute('aria-invalid') : null
  };
});
note('more tags than the cap keeps the dialog open with a message',
  tagLimit.open && tagLimit.shown && /50/.test(tagLimit.text) && tagLimit.invalid === 'true',
  JSON.stringify(tagLimit));
await p.fill('.aurora-cm-tags', 'News, Guide');
note('editing the tags clears the cap message',
  await p.evaluate(() => document.querySelector('.aurora-cm-tags')._error.hidden) === true);

// A full term list refuses a new term and says so instead of dropping it unseen.
const fullList = await p.evaluate(() => {
  const plugin = window.__metaEd.getPlugin('content-meta');
  plugin.setTerms(Array.from({ length: 500 }, (_, i) => 'full-' + i));
  return plugin.terms().length;
});
await p.fill('.aurora-cm-term-input', 'One too many');
await p.click('.aurora-cm-term-add');
const termLimit = await p.evaluate(() => {
  const status = document.querySelector('.aurora-cm-terms .aurora-cm-error');
  return {
    count: window.__metaEd.getPlugin('content-meta').terms().length,
    shown: status ? !status.hidden : false,
    text: status ? status.textContent : ''
  };
});
note('a term over the 500 cap is refused with a visible message',
  fullList === 500 && termLimit.count === 500 && termLimit.shown && /500/.test(termLimit.text),
  JSON.stringify(termLimit));

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS content metadata' : 'FAIL content metadata');
await b.close();
process.exit(ok ? 0 : 1);
