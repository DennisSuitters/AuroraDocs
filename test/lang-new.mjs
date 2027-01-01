// New interface languages and automatic right-to-left direction.
// Spanish and Arabic must cover every English key with the same placeholders, boot in the editor,
// and Arabic (plus other right-to-left languages and base tags) must set dir="rtl" on the editor,
// its dialogs and body-level panels. An explicit direction option always wins.
import fs from 'node:fs';
import path from 'node:path';
import { startServer, launchBrowser, createChecker } from './lib/browser.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { check, finish } = createChecker();
const readLang = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'lang', name), 'utf8'));
const en = readLang('en.json');
const placeholders = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join(',');

function parity(file) {
  const data = readLang(file);
  const keys = Object.keys(data);
  const missing = Object.keys(en).filter((k) => !(k in data));
  const extra = keys.filter((k) => !(k in en));
  const empty = keys.filter((k) => typeof data[k] !== 'string' || !data[k].trim());
  const badPlaceholders = Object.keys(en).filter((k) => k in data && placeholders(en[k]) !== placeholders(data[k]));
  const orderSame = Object.keys(en).every((k, i) => keys[i] === k);
  check(file + ' has all ' + Object.keys(en).length + ' keys', missing.length === 0, missing.slice(0, 8).join(', '));
  check(file + ' has no extra keys', extra.length === 0, extra.slice(0, 8).join(', '));
  check(file + ' has no empty values', empty.length === 0, empty.slice(0, 8).join(', '));
  check(file + ' keeps every placeholder', badPlaceholders.length === 0, badPlaceholders.slice(0, 8).join(', '));
  check(file + ' keeps the English key order', orderSame);
  check(file + ' is not mostly English', Object.keys(en).filter((k) => data[k] === en[k]).length < 20,
    Object.keys(en).filter((k) => data[k] === en[k]).slice(0, 8).join(', '));
}
parity('es.json');
parity('ar.json');

const pageFile = path.join(ROOT, '_lang-new-test.html');
fs.writeFileSync(pageFile, [
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>language test</title>',
  '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>',
  '<div id="es-host"><p>Texto</p></div><div id="ar-host"><p>نص</p></div><div id="ltr-host"><p>Text</p></div>',
  '<div id="fallback-host"><p>Fallback</p></div>',
  '<script src="/dist/auroradocs.min.js"></script></body></html>'
].join(''));

const server = await startServer();
const browser = await launchBrowser();
let code = 1;
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/lang/zz.json', (route) => route.fulfill({ status: 404, body: '{}' }));
  await page.goto(server.base + '/_lang-new-test.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.AuroraDocs === 'function', null, { timeout: 15000 });

  const result = await page.evaluate(async () => {
    const base = { langPath: '/lang/', iconPath: '/icons/', plugins: [], save: { url: null }, fileManager: { url: null } };
    const out = {};
    const es = await AuroraDocs.create('#es-host', Object.assign({ lang: 'es' }, base));
    out.es = {
      bold: es.t('bold'),
      italic: es.t('italic'),
      title: es.t('searchTitle'),
      toolbar: es.toolbar.getAttribute('aria-label'),
      dirAttr: es.root.getAttribute('dir'),
      computed: getComputedStyle(es.root).direction,
      editable: getComputedStyle(es.editable).direction
    };
    es.destroy();

    const ar = await AuroraDocs.create('#ar-host', Object.assign({ lang: 'ar', toolbarMenus: true, toolbarStyle: 'text' }, base));
    const arRoot = getComputedStyle(ar.root).direction;
    let dialog = null;
    ar.openModal('about', {});
    const dlg = document.querySelector('dialog.aurora-dialog');
    if (dlg) {
      dialog = { attr: dlg.getAttribute('dir'), computed: getComputedStyle(dlg).direction };
      ar.closeModals();
    }
    ar.openCommandPalette();
    const palette = document.querySelector('.aurora-command-palette');
    const paletteDir = palette ? palette.getAttribute('dir') : null;
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    if (palette && palette.parentNode) palette.parentNode.removeChild(palette);
    out.ar = {
      bold: ar.t('bold'),
      boldMatchesFile: ar.t('bold') === 'غامق',
      rootAttr: ar.root.getAttribute('dir'),
      rootComputed: arRoot,
      editable: getComputedStyle(ar.editable).direction,
      toolbarAttr: ar.toolbar.getAttribute('dir') || ar.root.getAttribute('dir'),
      dialog,
      paletteDir,
      menuLabel: ar.t('insertMenu'),
      toolbarLabel: ar.toolbar.getAttribute('aria-label')
    };
    ar.destroy();

    const forced = await AuroraDocs.create('#ltr-host', Object.assign({ lang: 'ar', direction: 'ltr' }, base));
    out.forced = {
      dirAttr: forced.root.getAttribute('dir'),
      computed: getComputedStyle(forced.root).direction,
      strings: forced.t('bold') === 'غامق'
    };
    forced.destroy();

    const fallback = await AuroraDocs.create('#fallback-host', Object.assign({ lang: 'zz' }, base));
    out.fallback = { bold: fallback.t('bold'), dir: getComputedStyle(fallback.root).direction };
    fallback.destroy();
    return out;
  });

  check('Spanish strings load in the editor', result.es.bold === 'Negrita' && result.es.italic === 'Cursiva'
    && result.es.title === 'Buscar y reemplazar' && /Barra de herramientas/.test(result.es.toolbar || ''),
    JSON.stringify(result.es));
  check('a Spanish editor is left-to-right', result.es.computed === 'ltr' && result.es.editable === 'ltr'
    && result.es.dirAttr === null, JSON.stringify(result.es));
  check('Arabic strings load in the editor', result.ar.boldMatchesFile && /إدراج/.test(result.ar.menuLabel || '')
    && /شريط أدوات/.test(result.ar.toolbarLabel || ''), JSON.stringify(result.ar));
  check('an Arabic editor sets dir=rtl on the root and content',
    result.ar.rootAttr === 'rtl' && result.ar.rootComputed === 'rtl' && result.ar.editable === 'rtl',
    JSON.stringify(result.ar));
  check('an Arabic dialog carries dir=rtl', result.ar.dialog && result.ar.dialog.attr === 'rtl'
    && result.ar.dialog.computed === 'rtl', JSON.stringify(result.ar.dialog));
  check('an Arabic command palette carries dir=rtl', result.ar.paletteDir === 'rtl', String(result.ar.paletteDir));
  check('an explicit direction ltr wins over an Arabic language',
    result.forced.dirAttr === 'ltr' && result.forced.computed === 'ltr' && result.forced.strings,
    JSON.stringify(result.forced));
  check('a missing language falls back to English and stays ltr',
    result.fallback.bold === 'Bold' && result.fallback.dir === 'ltr', JSON.stringify(result.fallback));

  // Right-to-left direction for base language tags (ar-EG) and other RTL languages (he, fa, ur) even
  // when the language file is not shipped; the interface falls back to English and keeps RTL.
  const tagResult = await page.evaluate(async () => {
    const out = {};
    for (const [i, lang] of ['ar-EG', 'he-IL', 'fa', 'ur'].entries()) {
      const host = document.createElement('div');
      host.id = 'tag-host-' + i;
      document.body.appendChild(host);
      window.AuroraDocs.clearLanguageCache();
      const ed = await AuroraDocs.create(host, {
        lang, langPath: '/lang/', iconPath: '/icons/', plugins: [], save: { url: null }, fileManager: { url: null }
      });
      out[lang] = { dir: ed.root.getAttribute('dir'), computed: getComputedStyle(ed.root).direction };
      ed.destroy();
    }
    return out;
  }).catch((err) => ({ error: err.message }));
  check('RTL base tags and other RTL languages default to rtl',
    !tagResult.error && tagResult['ar-EG'].computed === 'rtl' && tagResult['he-IL'].computed === 'rtl'
      && tagResult.fa.computed === 'rtl' && tagResult.ur.computed === 'rtl',
    JSON.stringify(tagResult));
  check('no page errors', errors.length === 0, errors.join(' | '));
  code = finish('language and direction checks') ? 0 : 1;
} finally {
  await browser.close();
  await server.close();
  fs.rmSync(pageFile, { force: true });
}
process.exit(code);
