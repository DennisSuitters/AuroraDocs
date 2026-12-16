// Cross-browser smoke test. AD_BROWSER picks the engine: chromium (default), firefox or
// webkit. CI runs one engine per job; locally, a missing browser skips instead of failing.
// It covers the paths most likely to differ between engines: Range/Selection editing,
// inline formatting, the native <dialog> engine, table insertion and the sanitiser.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium, firefox, webkit } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ENGINE = process.env.AD_BROWSER || 'chromium';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const engines = { chromium, firefox, webkit };

let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

const options = ENGINE === 'chromium'
  ? { executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] }
  : {};

let browser;
try {
  browser = await engines[ENGINE].launch(options);
} catch (err) {
  // Only an absent browser is a skip. A browser that is installed but cannot start (missing
  // system libraries, for example) is a real failure and must show its error.
  const missing = /Executable doesn't exist/i.test(String(err));
  if (missing && ENGINE !== 'chromium') {
    console.log('SKIP ' + ENGINE + ' is not installed (npx playwright install ' + ENGINE + ')');
    process.exit(0);
  }
  throw err;
}

const pageFile = path.join(ROOT, '_cross-browser-test.html');
fs.writeFileSync(pageFile, '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>cross-browser</title>'
  + '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head>'
  + '<body><div id="host"><p>Start</p></div>'
  + '<script src="/dist/auroradocs.min.js"></script>'
  + '<script src="/plugins/track-changes/aurora-track-changes.min.js"></script>'
  + '</body></html>');

const p = await browser.newPage({ viewport: { width: 1000, height: 700 } });
const errs = [];
p.on('pageerror', e => errs.push(e.message));
try {
  await p.goto(BASE + '/_cross-browser-test.html', { waitUntil: 'load' });
  check('the minified core loads', await p.evaluate(() => typeof AuroraDocs === 'function'));
  check('the built-in word count is in the core', await p.evaluate(() => typeof AuroraDocs.prototype.wordCount === 'function'));

  await p.evaluate(async () => {
    window.ed = await AuroraDocs.create('#host', {
      plugins: ['track-changes'], initialContent: '<p>Start</p>',
      iconPath: '/icons/', langPath: '/lang/', save: { url: null }, fileManager: { url: null }
    });
    window.ed.focus();
    window.ed.setHTML('<p></p>');
  });

  // Typing is a real keyboard path: Selection and Range across engines.
  await p.evaluate(() => { const ed = window.ed; ed.focus(); const sel = getSelection(); const r = document.createRange(); r.selectNodeContents(ed.editable); r.collapse(false); sel.removeAllRanges(); sel.addRange(r); });
  await p.keyboard.type('Hello engine');
  check('typing inserts text', /Hello engine/.test(await p.evaluate(() => window.ed.getText())));

  const bold = await p.evaluate(() => {
    const ed = window.ed;
    const sel = getSelection(); const r = document.createRange();
    r.selectNodeContents(ed.editable); sel.removeAllRanges(); sel.addRange(r);
    ed.toggleInline('bold');
    return ed.getHTML();
  });
  check('inline formatting wraps the selection', /<(strong|b)[\s>]/i.test(bold), bold.slice(0, 120));

  const undone = await p.evaluate(() => { window.ed.undo(); return window.ed.getHTML(); });
  check('undo reverses the formatting', !/<(strong|b)[\s>]/i.test(undone), undone.slice(0, 120));

  const table = await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<p>After</p>');
    ed.insertTable({ rows: 2, cols: 2, header: true });
    return ed.getHTML();
  });
  check('a table inserts with header cells', /<table/i.test(table) && /<th[\s>]/i.test(table), table.slice(0, 120));

  // The native dialog engine (no AuroraBox on this page).
  const link = await p.evaluate(async () => {
    const ed = window.ed;
    ed.setHTML('<p>link here</p>');
    const sel = getSelection(); const r = document.createRange();
    r.selectNodeContents(ed.editable); sel.removeAllRanges(); sel.addRange(r);
    ed.openModal('link', {});
    await new Promise(res => setTimeout(res, 350));
    const dlg = document.querySelector('dialog.aurora-dialog[data-modal="link"]');
    if (!dlg) return { opened: false };
    dlg.querySelector('input[aria-label="Text"]').value = 'site';
    dlg.querySelector('input[aria-label="URL"]').value = 'https://example.com/';
    dlg.querySelector('.aurora-dialog-foot button.aurora-primary').click();
    await new Promise(res => setTimeout(res, 400));
    return { opened: true, html: ed.getHTML() };
  });
  check('a dialog opens in the native <dialog> engine', link.opened);
  check('the dialog inserts a link', /<a href="https:\/\/example\.com\/"/.test(link.html || ''), (link.html || '').slice(0, 120));

  await p.evaluate(() => window.ed.openModal('about', {}));
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !document.querySelector('dialog.aurora-dialog'), null, { timeout: 3000 }).catch(() => {});
  check('Escape closes the dialog', await p.evaluate(() => !document.querySelector('dialog.aurora-dialog')));

  const clean = await p.evaluate(() => AuroraDocs.sanitize('<p onclick="alert(1)">ok</p><script>bad()</script><img src="x" onerror="alert(1)">'));
  check('the sanitiser removes handlers and scripts', !/onerror|onclick|<script/i.test(clean), clean);

  // Tracked changes: typing must produce a real <ins> in every engine.
  await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<p></p>');
    ed.getPlugin('track-changes').setEnabled(true);
    ed.focus();
    const r = document.createRange(); r.selectNodeContents(ed.editable.querySelector('p')); r.collapse(true);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
  });
  await p.keyboard.type('tracked');
  const tracked = await p.evaluate(() => window.ed.getHTML());
  check('tracked changes wrap typed text in <ins>', /<ins[\s>][\s\S]*tracked/i.test(tracked), tracked.slice(0, 120));

  // Image slots: the built-in feature finds the slot markers in the content.
  const slots = await p.evaluate(() => {
    const ed = window.ed;
    ed.setHTML('<p>x</p><img data-aurora-slot="hero" src="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2710%27 height=%2710%27%3E%3C/svg%3E" alt="">');
    return ed.imageSlots();
  });
  check('image slots lists the slot names', Array.isArray(slots) && slots.includes('hero'), JSON.stringify(slots));

  // The newer interface features, in their own editors: text menus, the collapsed side rail, drafts
  // and the ARIA state of the toolbar.
  const ui = await p.evaluate(async () => {
    const out = {};
    const host = (id) => { const d = document.createElement('div'); d.id = id; document.body.appendChild(d); return '#' + id; };
    const base = { iconPath: '/icons/', langPath: '/lang/' };

    const menuHost = host('xb-menu');
    // Review only appears once a review command is present, so load the tracked-changes plugin.
    await AuroraDocs.create(menuHost, Object.assign({ toolbarMenus: true, toolbarStyle: 'text', plugins: ['track-changes'] }, base));
    const menus = [...document.querySelectorAll(menuHost + ' .aurora-menubtn')];
    out.menus = menus.length;
    out.menuExpanded = menus.map((b) => b.getAttribute('aria-expanded'));

    const railHost = host('xb-rail');
    await AuroraDocs.create(railHost, Object.assign({ placement: 'right', sideToolbar: 'collapsed', autoHideToolbar: false }, base));
    const railBtn = document.querySelector(railHost + ' .aurora-side-rail');
    out.rail = !!railBtn;
    if (railBtn) {
      railBtn.click();
      await new Promise((r) => setTimeout(r, 150));
      out.railExpanded = railBtn.getAttribute('aria-expanded');
      out.railPanel = !!document.querySelector('.aurora-side-panel');
    }

    // Plain text is enforced by the editor, not only by contenteditable="plaintext-only" (which
    // Firefox lacks): an engine that injects formatting is flattened with the caret kept.
    const plainHost = host('xb-plain');
    const plainEd = await AuroraDocs.create(plainHost, Object.assign({ markup: 'plain' }, base));
    plainEd.editable.focus();
    plainEd.insertHTML('<p><strong>Rich</strong> text</p>', { quiet: true });
    out.plainInsert = plainEd.getHTML();
    plainEd.editable.innerHTML = '<p><strong>Other</strong> words</p>';
    plainEd.editable.dispatchEvent(new Event('input', { bubbles: true }));
    out.plainInput = plainEd.getHTML();

    // The flattening keeps the caret: put it two characters into "words" and read the absolute
    // text offset after the sweep. This is the part engines restore differently.
    plainEd.editable.innerHTML = '<p>Other <strong>words</strong> tail</p>';
    const caretNode = plainEd.editable.querySelector('strong').firstChild;
    const caretRange = document.createRange();
    caretRange.setStart(caretNode, 2);
    caretRange.collapse(true);
    const caretSel = window.getSelection();
    caretSel.removeAllRanges();
    caretSel.addRange(caretRange);
    plainEd.editable.dispatchEvent(new Event('input', { bubbles: true }));
    const afterCaret = window.getSelection().getRangeAt(0);
    const beforeCaret = document.createRange();
    beforeCaret.selectNodeContents(plainEd.editable);
    beforeCaret.setEnd(afterCaret.startContainer, afterCaret.startOffset);
    out.plainCaret = beforeCaret.toString().length;
    out.plainFlat = plainEd.getHTML();

    const draftHost = host('xb-draft');
    const draftEd = await AuroraDocs.create(draftHost, Object.assign({
      drafts: { storage: 'session', key: 'xb-draft', interval: 80, restore: false }
    }, base));
    draftEd.setHTML('<p>cross browser draft</p>');
    draftEd.afterEdit();
    await new Promise((r) => setTimeout(r, 320));
    out.draftStored = /cross browser draft/.test(sessionStorage.getItem('xb-draft') || '');
    out.draftApi = !!draftEd.draft();

    const ariaHost = host('xb-aria');
    await AuroraDocs.create(ariaHost, base);
    const all = [...document.querySelectorAll(ariaHost + ' .aurora-btn')];
    const bold = document.querySelector(ariaHost + ' .aurora-btn[data-cmd="bold"]');
    out.everyButtonHasState = all.length > 10 && all.every((b) => b.getAttribute('aria-disabled') === 'true' || b.getAttribute('aria-disabled') === 'false');
    out.boldDisabled = bold && bold.getAttribute('aria-disabled');
    out.live = (document.querySelector(ariaHost + ' output.aurora-left') || {}).getAttribute
      ? document.querySelector(ariaHost + ' output.aurora-left').getAttribute('aria-live') : null;

    // create() over several hosts, the registry, reuse and the lazy observer: the API added in the
    // multi-element batch, exercised on the engine this job runs.
    const multiA = host('xb-multi-a');
    const multiB = host('xb-multi-b');
    const multiFirst = await AuroraDocs.create(multiA + ', ' + multiB, base);
    out.multiOne = multiFirst === AuroraDocs.get(multiA);
    out.multiBoth = !!AuroraDocs.get(multiB)
      && document.querySelectorAll(multiA + ' .aurora, ' + multiB + ' .aurora').length === 2;
    out.multiReuse = (await AuroraDocs.create(multiA)) === multiFirst;
    // createAll() is the same mount, carried as an array: the engine must build both and reuse
    // them on a second call, exactly as create() does through the promise.
    const allA = host('xb-all-a');
    const allB = host('xb-all-b');
    const every = await AuroraDocs.createAll(allA + ', ' + allB, base);
    out.allCount = every.length;
    out.allOrder = every.map((ed) => ed.container.id).join(',');
    out.allFirst = every[0] === AuroraDocs.get(allA);
    out.allReuse = (await AuroraDocs.createAll(allA)).length === 1;
    // A selector that names two fresh hosts still mounts only the first through the constructor.
    const ctorA = host('xb-ctor-a');
    const ctorB = host('xb-ctor-b');
    const firstOnly = new AuroraDocs(ctorA + ', ' + ctorB, base);
    await firstOnly.init();
    out.ctorFirst = firstOnly.container.id;
    out.ctorSecond = document.querySelectorAll(ctorB + ' .aurora').length;
    firstOnly.destroy();
    const lazyA = host('xb-lazy-a');
    const lazyB = host('xb-lazy-b');
    await AuroraDocs.create(lazyA + ', ' + lazyB, Object.assign({ initOnVisible: true }, base));
    out.lazyRegistered = !!AuroraDocs.get(lazyB);
    out.lazyDeferred = !document.querySelector(lazyB + ' .aurora');
    return out;
  });
  check('the text menu bar builds its four menus', ui.menus === 4 && ui.menuExpanded.every((v) => v === 'false'), JSON.stringify({ menus: ui.menus, expanded: ui.menuExpanded }));
  check('the collapsed side toolbar opens its panel', ui.rail && ui.railExpanded === 'true' && ui.railPanel, JSON.stringify({ rail: ui.rail, expanded: ui.railExpanded, panel: ui.railPanel }));
  check('plain text rejects inserted markup on every engine', ui.plainInsert === '<p>Rich text</p>', String(ui.plainInsert));
  check('plain text flattens formatting the browser injects', ui.plainInput === '<p>Other words</p>', String(ui.plainInput));
  check('plain text keeps the caret where it was after flattening', ui.plainCaret === 8 && ui.plainFlat === '<p>Other words tail</p>',
    JSON.stringify({ offset: ui.plainCaret, html: ui.plainFlat }));
  check('a draft is written to storage', ui.draftStored && ui.draftApi, JSON.stringify({ stored: ui.draftStored, api: ui.draftApi }));
  check('every toolbar button reports its state with aria-disabled', ui.everyButtonHasState && ui.boldDisabled === 'false', JSON.stringify({ all: ui.everyButtonHasState, bold: ui.boldDisabled }));
  check('the status slot is a polite live region', ui.live === 'polite', String(ui.live));
  check('create() builds every element it names', ui.multiOne && ui.multiBoth,
    JSON.stringify({ first: ui.multiOne, both: ui.multiBoth }));
  check('create() reuses the editor already on a host', ui.multiReuse === true, String(ui.multiReuse));
  check('createAll() resolves with every editor it mounted, in document order',
    ui.allCount === 2 && ui.allOrder === 'xb-all-a,xb-all-b' && ui.allFirst === true,
    JSON.stringify({ count: ui.allCount, order: ui.allOrder, first: ui.allFirst }));
  check('createAll() reuses the editor already on a host', ui.allReuse === true, String(ui.allReuse));
  check('the constructor mounts only the first match of a selector',
    ui.ctorFirst === 'xb-ctor-a' && ui.ctorSecond === 0,
    JSON.stringify({ first: ui.ctorFirst, second: ui.ctorSecond }));
  await p.evaluate(() => document.querySelector('#xb-lazy-b').scrollIntoView({ block: 'center' }));
  const lazyBuilt = await p.waitForFunction(() => !!document.querySelector('#xb-lazy-b .aurora'), null, { timeout: 5000 })
    .then(() => true).catch(() => false);
  check('initOnVisible defers the later editor until it is visible',
    ui.lazyRegistered && ui.lazyDeferred && lazyBuilt,
    JSON.stringify({ registered: ui.lazyRegistered, deferred: ui.lazyDeferred, built: lazyBuilt }));

  // Paths the smoke test did not reach, chosen because engines differ on them: the CSS Custom
  // Highlight API behind find-and-replace, block/list commands, the ribbon's tab panels, the code
  // view's textarea, and menu-bar arrow keys.
  const paths = await p.evaluate(async () => {
    const out = {};
    const ed = window.ed;
    const base = { iconPath: '/icons/', langPath: '/lang/' };

    ed.setHTML('<p>alpha beta</p><p>alpha gamma</p>');
    ed.openSearch('alpha');
    await new Promise((r) => setTimeout(r, 150));
    out.searchCount = ed._search.count();
    out.searchBar = !!document.querySelector('.aurora-search-bar');
    ed._search.close();
    out.searchClosed = !document.querySelector('.aurora-search-bar');

    ed.setHTML('<p>one</p><p>two</p>');
    // The list command works on the selection, so select the document the way a reader would.
    ed.focus();
    const range = document.createRange();
    range.selectNodeContents(ed.editable);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    ed.exec('ul');
    const listHtml = ed.getHTML();
    out.list = /<ul[\s>]/i.test(listHtml) && (listHtml.match(/<li[\s>]/gi) || []).length >= 2;

    await ed.setMode('code');
    out.codeMode = ed.mode === 'code';
    out.codeHtml = /one/.test(ed.getHTML());
    await ed.setMode('visual');
    out.visualBack = ed.mode !== 'code' && !!ed.editable && !ed.editable.hidden;

    const host = document.createElement('div');
    host.id = 'xb-ribbon';
    document.body.appendChild(host);
    await AuroraDocs.create('#xb-ribbon', Object.assign({ ribbon: true }, base));
    out.ribbonTabs = document.querySelectorAll('#xb-ribbon .aurora-ribbon-tab').length;
    out.ribbonSelected = document.querySelector('#xb-ribbon .aurora-ribbon-tab[aria-selected="true"]') !== null;
    return out;
  });
  check('find and replace finds both matches', paths.searchCount === 2 && paths.searchBar, JSON.stringify(paths));
  check('the search bar closes', paths.searchClosed === true, String(paths.searchClosed));
  check('the list command wraps both paragraphs in one list', paths.list === true, String(paths.list));
  check('code view switches and comes back', paths.codeMode && paths.codeHtml && paths.visualBack,
    JSON.stringify({ mode: paths.codeMode, html: paths.codeHtml, back: paths.visualBack }));
  check('the ribbon builds its tabs and selects one', paths.ribbonTabs >= 3 && paths.ribbonSelected,
    JSON.stringify({ tabs: paths.ribbonTabs, selected: paths.ribbonSelected }));

  // Menu-bar arrow keys move focus between menus; the handler is per-engine keyboard behaviour.
  const menuKeys = await p.evaluate(() => {
    const first = document.querySelector('#xb-menu .aurora-menubtn');
    if (!first) return { present: false };
    first.focus();
    return { present: true, focused: document.activeElement === first };
  });
  if (menuKeys.present) {
    await p.keyboard.press('ArrowRight');
    const moved = await p.evaluate(() => {
      const buttons = [...document.querySelectorAll('#xb-menu .aurora-menubtn')];
      return { index: buttons.indexOf(document.activeElement), count: buttons.length };
    });
    check('ArrowRight moves to the next text menu', moved.index === 1, JSON.stringify(moved));
  } else {
    check('ArrowRight moves to the next text menu', false, 'no menu button');
  }

  // Toasts in the top layer above a modal dialog, with a long action list and keyboard focus.
  const toastCross = await p.evaluate(async () => {
    window.ed.configureToasts({ timeOut: 0, position: 'top-right' });
    const card = window.ed.notify('Above dialog', 'info', 0, 'xb-toast',
      Array.from({ length: 6 }, (_, i) => ({ label: 'Action ' + (i + 1) })));
    window.ed.openModal('about', {});
    for (let i = 0; i < 20; i++) {
      const open = document.querySelector('dialog.aurora-dialog');
      if (open && open.open && card && open.contains(card.parentNode)) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    const dlg = document.querySelector('dialog.aurora-dialog');
    const host = card && card.parentNode;
    const actions = card ? [...card.querySelectorAll('.aurora-toast-action')] : [];
    const rect = card ? card.getBoundingClientRect() : { right: 0 };
    const first = actions[0];
    if (first) first.focus();
    return {
      inDialog: !!dlg && !!host && dlg.contains(host),
      fits: actions.length === 6 && actions.every((a) => a.getBoundingClientRect().right <= rect.right + 1),
      focused: !!first && document.activeElement === first,
      dialogOpen: !!dlg && dlg.open,
      card: !!card
    };
  });
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !document.querySelector('.aurora-toast'), null, { timeout: 1000 }).catch(() => {});
  const afterCardEsc = await p.evaluate(() => ({
    cardGone: !document.querySelector('.aurora-toast'),
    dialogStill: !!document.querySelector('dialog.aurora-dialog')
  }));
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !document.querySelector('dialog.aurora-dialog'), null, { timeout: 3000 }).catch(() => {});
  check('a toast card sits above a modal dialog in the top layer with a wrapped action list',
    toastCross.card && toastCross.inDialog && toastCross.fits && toastCross.focused && toastCross.dialogOpen,
    JSON.stringify(toastCross));
  check('Escape on a focused card closes the card without closing the dialog',
    afterCardEsc.cardGone && afterCardEsc.dialogStill, JSON.stringify(afterCardEsc));

  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} finally {
  try { fs.unlinkSync(pageFile); } catch (e) {}
}

console.log(ok + '/' + total + ' ' + ENGINE + ' checks pass');
await browser.close();
process.exit(ok === total ? 0 : 1);
