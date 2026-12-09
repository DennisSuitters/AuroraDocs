import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const b = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
let ok = true;
const note = (name, pass, x = '') => {
  if (!pass) ok = false;
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + name + (x ? '  ' + x : ''));
};

await p.setContent('<!doctype html><html lang="en"><head><meta charset="utf-8"></head>' +
  '<body><div id="ad-tr-editor"></div></body></html>');
await p.addScriptTag({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist/auroradocs.min.js') });
await p.addScriptTag({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'plugins/content-index/aurora-content-index.js') });
await p.addScriptTag({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'plugins/translations/aurora-translations.js') });
await p.evaluate(async () => {
  window.__trEd = await AuroraDocs.create(document.getElementById('ad-tr-editor'), {
    id: 'translations-test',
    plugins: ['translations'],
    pluginOptions: { translations: { source: 'en', locales: ['de', 'fr', 'es'] } },
    initialContent: '<h2>Page</h2><p>Body copy.</p>'
  });
  window.__tr = window.__trEd.getPlugin('translations');
  window.__trChanges = [];
  window.__trEd.on('translations:change', (value) => window.__trChanges.push(value));
  window.__trEd.setData('cms.translations', {
    source: 'en',
    versions: [{ locale: 'de', id: 'start', title: 'Startseite', url: '/de/' }]
  });
});
await p.waitForFunction(() => document.querySelector('[data-cmd="translations"]'), null, { timeout: 10000 });

const start = await p.evaluate(() => window.__tr.get());
note('stored versions are read on start', start.source === 'en' && start.versions.length === 1
  && start.versions[0].locale === 'de', JSON.stringify(start));

const refused = await p.evaluate(() => ({
  locale: window.__tr.link({ locale: 'DE', title: 'Startseite' }),
  title: window.__tr.link({ locale: 'fr', title: '   ' }),
  url: window.__tr.link({ locale: 'fr', title: 'Accueil', url: 'javascript:alert(1)' }),
  path: window.__tr.link({ locale: 'fr', title: 'Accueil', url: '//evil.example/fr' }),
  stored: window.__tr.get()
}));
note('an upper-case locale, an empty title and unsafe URLs are refused',
  refused.locale === false && refused.title === false && refused.url === false && refused.path === false,
  JSON.stringify(refused));
note('a refused entry leaves the stored list alone', refused.stored.versions.length === 1,
  JSON.stringify(refused.stored));

const linked = await p.evaluate(() => ({
  de: window.__tr.link({ locale: 'de', title: 'Startseite neu', url: '/de/start/' }),
  fr: window.__tr.link({ locale: 'fr', title: 'Accueil', url: 'https://example.com/fr/' }),
  stored: window.__tr.get(),
  locales: window.__tr.locales(),
  changes: window.__trChanges.length
}));
note('link() adds a version and keeps the other one', linked.de === true && linked.fr === true
  && linked.stored.versions.length === 2, JSON.stringify(linked.stored));
note('a second entry for the same locale replaces it in place',
  linked.stored.versions[0].locale === 'fr'
  && linked.stored.versions.filter((row) => row.locale === 'de')[0].title === 'Startseite neu',
  JSON.stringify(linked.stored.versions));
note('locales() lists each linked language once',
  JSON.stringify(linked.locales.slice().sort()) === JSON.stringify(['de', 'fr']),
  JSON.stringify(linked.locales));
note('every save emits translations:change', linked.changes === 2, String(linked.changes));

const copy = await p.evaluate(() => {
  const a = window.__tr.get();
  a.versions[0].title = 'Changed by the caller';
  a.versions.push({ locale: 'es', title: 'x', url: '' });
  const de = window.__tr.get().versions.filter((row) => row.locale === 'de')[0];
  return { title: de.title, length: window.__tr.get().versions.length };
});
note('get() returns a deep copy, not the stored objects',
  copy.title === 'Startseite neu' && copy.length === 2, JSON.stringify(copy));

const setResult = await p.evaluate(() => ({
  badSource: window.__tr.set({ source: 'EN', versions: [] }),
  badRow: window.__tr.set({ source: 'en', versions: [{ locale: 'es' }] }),
  good: window.__tr.set({ source: 'en', versions: [{ locale: 'es', title: 'Inicio', url: '/es/' }] }),
  stored: window.__tr.get()
}));
note('set() validates the whole value', setResult.badSource === false && setResult.badRow === false
  && setResult.good === true, JSON.stringify(setResult));
note('set() replaces the stored list', setResult.stored.versions.length === 1
  && setResult.stored.versions[0].locale === 'es', JSON.stringify(setResult.stored));

const unlinked = await p.evaluate(() => {
  const first = window.__tr.unlink('es');
  const second = window.__tr.unlink('es');
  return { first, second, length: window.__tr.get().versions.length };
});
note('unlink() removes a locale once and then reports it is gone',
  unlinked.first === true && unlinked.second === false && unlinked.length === 0, JSON.stringify(unlinked));

const html = await p.evaluate(() => window.__trEd.getHTML());
note('language versions are never written into the document', !/\/de\/|Startseite/.test(html), html.slice(0, 80));

// The dialog: it shows the stored rows and adds one without a page reload.
await p.evaluate(() => {
  window.__tr.link({ locale: 'de', title: 'Startseite', url: '/de/' });
  window.__trEd.runCommand('translations');
});
await p.waitForSelector('.aurora-translations-row', { timeout: 5000 });
const dialog = await p.evaluate(() => ({
  source: document.querySelector('.aurora-translations-source').value,
  rows: document.querySelectorAll('.aurora-translations-row').length,
  localeOptions: Array.from(document.querySelectorAll('.aurora-translations-locale option')).map((o) => o.value)
}));
note('the dialog opens on the stored source and lists the linked version',
  dialog.source === 'en' && dialog.rows === 1, JSON.stringify(dialog));
note('a linked locale is no longer offered in the add row',
  dialog.localeOptions.indexOf('de') < 0 && dialog.localeOptions.indexOf('fr') >= 0,
  JSON.stringify(dialog.localeOptions));

await p.selectOption('.aurora-translations-locale', 'fr');
await p.fill('.aurora-translations-title', 'Accueil');
await p.fill('.aurora-translations-url', '/fr/');
await p.click('.aurora-translations-add');
await p.waitForFunction(() => document.querySelectorAll('.aurora-translations-row').length === 2, null, { timeout: 5000 });
const added = await p.evaluate(() => ({
  rows: document.querySelectorAll('.aurora-translations-row').length,
  stored: window.__tr.get(),
  error: document.querySelector('.aurora-translations-error').hidden
}));
note('Add links a version and repaints the list without closing',
  added.rows === 2 && added.error === true && added.stored.versions.length === 2, JSON.stringify(added.stored));

await p.click('.aurora-translations-remove');
await p.waitForFunction(() => document.querySelectorAll('.aurora-translations-row').length === 1, null, { timeout: 5000 });
const removed = await p.evaluate(() => window.__tr.get().versions.length);
note('Remove unlinks the row and updates the stored list', removed === 1, String(removed));

// A bad URL keeps the dialog open with an inline message.
await p.selectOption('.aurora-translations-locale', 'es');
await p.fill('.aurora-translations-title', 'Inicio');
await p.fill('.aurora-translations-url', 'javascript:alert(1)');
await p.click('.aurora-translations-add');
const rejected = await p.evaluate(() => ({
  visible: !document.querySelector('.aurora-translations-error').hidden,
  text: document.querySelector('.aurora-translations-error').textContent,
  rows: document.querySelectorAll('.aurora-translations-row').length,
  stillOpen: !!document.querySelector('.aurora-translations-add')
}));
note('an unsafe URL shows an inline error and the dialog stays open',
  rejected.visible && /path|http/i.test(rejected.text) && rejected.rows === 1 && rejected.stillOpen,
  JSON.stringify(rejected));

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS language versions' : 'FAIL language versions');
await b.close();
process.exit(ok ? 0 : 1);
