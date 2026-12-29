// Cross-browser smoke test. AD_BROWSER picks the engine: chromium (default), firefox or
// webkit. CI runs one engine per job; locally, a missing browser skips instead of failing.
// It covers the paths most likely to differ between engines: Range/Selection editing,
// inline formatting, the native <dialog> engine, table insertion, the sanitiser, authoring dialogs
// and the printed document with tabs, a gallery, lists, anchors and a watermark.
import { chromium, firefox, webkit } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ENGINE = process.env.AD_BROWSER || 'chromium';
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

const pageUrl = BASE + '/_cross-browser-test.html';
const pageHtml = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>cross-browser</title>'
  + '<link rel="stylesheet" href="/dist/auroradocs.min.css">'
  + '<link rel="stylesheet" href="/plugins/tabs/aurora-tabs.css">'
  + '<link rel="stylesheet" href="/plugins/gallery/aurora-gallery.css">'
  + '<link rel="stylesheet" href="/plugins/watermark/aurora-watermark.css"></head>'
  + '<body><div id="host"><p>Start</p></div>'
  + '<script src="/dist/auroradocs.min.js"></script>'
  + '<script src="/dist/plugins/track-changes/aurora-track-changes.min.js"></script>'
  + '<script src="/dist/plugins/content-index/aurora-content-index.min.js"></script>'
  + '<script src="/dist/plugins/special-chars/aurora-special-chars.min.js"></script>'
  + '<script src="/dist/plugins/tabs/aurora-tabs.min.js"></script>'
  + '<script src="/dist/plugins/document-index/aurora-document-index.min.js"></script>'
  + '<script src="/dist/plugins/table-of-figures/aurora-table-of-figures.min.js"></script>'
  + '<script src="/dist/plugins/gallery/aurora-gallery.min.js"></script>'
  + '<script src="/dist/plugins/anchors/aurora-anchors.min.js"></script>'
  + '<script src="/dist/plugins/print-layout/aurora-print-layout.min.js"></script>'
  + '<script src="/dist/plugins/watermark/aurora-watermark.min.js"></script>'
  + '<script src="/dist/plugins/qr-code/aurora-qr-code.min.js"></script>'
  + '<script src="/dist/plugins/timeline/aurora-timeline.min.js"></script>'
  + '<script src="/dist/plugins/reading-time/aurora-reading-time.min.js"></script>'
  + '<script src="/dist/plugins/text-to-speech/aurora-text-to-speech.min.js"></script>'
  + '<script src="/dist/plugins/sign-off/aurora-sign-off.min.js"></script>'
  + '<script src="/dist/plugins/table-of-authorities/aurora-table-of-authorities.min.js"></script>'
  + '<script src="/dist/plugins/dictation/aurora-dictation.min.js"></script>'
  + '<script src="/dist/plugins/data-table/aurora-data-table.min.js"></script>'
  + '<script src="/dist/plugins/image-annotate/aurora-image-annotate.min.js"></script>'
  + '<script src="/dist/plugins/audio-note/aurora-audio-note.min.js"></script>'
  + '<script src="/dist/plugins/citations/aurora-citations.min.js"></script>'
  + '<script src="/dist/plugins/toc/aurora-toc.min.js"></script>'
  + '<script src="/dist/plugins/section-numbers/aurora-section-numbers.min.js"></script>'
  + '</body></html>';

const p = await browser.newPage({ viewport: { width: 1000, height: 700 } });
const errs = [];
p.on('pageerror', e => errs.push(e.message));
await p.route(pageUrl, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: pageHtml }));
await p.goto(pageUrl, { waitUntil: 'load' });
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

  // Live section numbering and TOC insertion push undo steps in every engine.
  const liveUndo = await p.evaluate(async () => {
    const id = 'xb-live';
    if (!document.getElementById(id)) {
      const d = document.createElement('div');
      d.id = id;
      document.body.appendChild(d);
    }
    const ed = await AuroraDocs.create('#' + id, {
      plugins: ['toc', 'section-numbers'], iconPath: '/icons/', langPath: '/lang/',
      initialContent: '<h2>One</h2><p>Text</p><h2>Two</h2>', save: { url: null }, fileManager: { url: null }
    });
    const toc = ed.getPlugin('toc');
    const sec = ed.getPlugin('section-numbers');
    sec.apply();
    const numbered = !!ed.editable.querySelector('.ad-secnum');
    ed.undo();
    const cleared = !ed.editable.querySelector('.ad-secnum');
    const para = ed.editable.querySelector('p');
    const r = document.createRange();
    r.selectNodeContents(para);
    r.collapse(false);
    ed._setSelectionRange(r);
    toc.insert();
    const inserted = !!ed.editable.querySelector('.ad-toc');
    ed.undo();
    const removed = !ed.editable.querySelector('.ad-toc');
    return { numbered, cleared, inserted, removed };
  });
  check('live section numbering and TOC insertion undo in this engine',
    liveUndo.numbered && liveUndo.cleared && liveUndo.inserted && liveUndo.removed, JSON.stringify(liveUndo));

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

  // The new authoring plugins on this engine: the five dialogs at phone and desktop width, and
  // the printed document under print media with tabs, a gallery, lists and anchors.
  const newSaved = await p.evaluate(async () => {
    const host = document.createElement('div');
    host.id = 'xb-new-tools';
    document.body.appendChild(host);
    const ed = await AuroraDocs.create('#xb-new-tools', {
      id: 'xb-new-tools', iconPath: '/icons/', langPath: '/lang/', title: 'Cross browser tools',
      plugins: ['special-chars', 'tabs', 'document-index', 'table-of-figures', 'gallery', 'anchors', 'print-layout',
        'watermark', 'qr-code', 'timeline', 'reading-time', 'text-to-speech', 'sign-off', 'table-of-authorities',
        'dictation', 'data-table', 'image-annotate', 'audio-note', 'citations'],
      pluginOptions: { gallery: { index: 'plugins/media-library/content/index.json', items: [
        { id: 'teal', name: 'Teal', src: 'shape-teal.svg', alt: 'Teal alt', caption: 'Teal caption', width: 320, height: 200 }
      ] } },
      initialContent: '<h2 id="intro">Intro</h2><p id="end">Start term. '
        + '<span class="ad-authority">Miranda v. Arizona</span> </p>'
        + '<figure id="logo-figure"><img src="/favicon.svg" alt="Logo alt"><figcaption>Logo caption</figcaption></figure>'
        + '<table><caption>Revenue table</caption><tbody><tr><td>Q1</td><td>120</td></tr></tbody></table>'
    });
    window.edNew = ed;
    const atEnd = () => {
      const para = ed.editable.querySelector('#end');
      const r = document.createRange();
      r.setStart(para, para.childNodes.length);
      r.collapse(true);
      ed._setSelectionRange(r);
    };
    atEnd();
    ed.getPlugin('tabs').insert([
      { title: 'First tab', body: 'Visible tab body' },
      { title: 'Second tab', body: 'Hidden tab body' }
    ]);
    atEnd();
    await ed.getPlugin('gallery').insert(['teal'], 'Gallery caption');
    atEnd();
    ed.getPlugin('anchors').insert('section-two');
    atEnd();
    ed.getPlugin('anchors').link('intro', 'Jump to intro');
    atEnd();
    ed.getPlugin('special-chars').insert('€');
    ed.getPlugin('document-index').markAll('term');
    ed.getPlugin('document-index').build();
    ed.getPlugin('table-of-figures').build();
    atEnd();
    ed.getPlugin('timeline').insert([
      { date: '2025', title: 'After', body: 'Second event.' },
      { date: '2024', title: 'Before', body: 'First event.' }
    ], { heading: 'Roadmap', sort: true });
    atEnd();
    ed.getPlugin('sign-off').insert({ name: 'Ada Lovelace', role: 'Engineer', date: '2026-12-21' });
    atEnd();
    ed.getPlugin('qr-code').insert('https://example.com/cross', { caption: 'Cross QR', size: 160, level: 'M' });
    ed.getPlugin('table-of-authorities').build();
    ed.getPlugin('watermark').set('DRAFT', { opacity: 0.3, repeat: true });
    ed.getPlugin('reading-time').show();
    ed.getPlugin('text-to-speech').open();
    await new Promise((r) => setTimeout(r, 80));
    return { html: ed.getHTML(), clean: AuroraDocs.sanitize(ed.getHTML()) };
  });
  check('the authoring plugins insert their blocks on this engine',
    /class="ad-tabs"/.test(newSaved.html) && /Visible tab body/.test(newSaved.html)
      && /class="ad-gallery"/.test(newSaved.html) && /alt="Teal alt"/.test(newSaved.html)
      && /class="ad-document-index"/.test(newSaved.html) && /class="ad-figures-list"/.test(newSaved.html)
      && /class="ad-anchor"/.test(newSaved.html) && /Jump to intro/.test(newSaved.html) && /€/.test(newSaved.html)
      && /class="ad-watermark ad-watermark-repeat"/.test(newSaved.html)
      && /class="ad-qr"/.test(newSaved.html) && /data-ad-qr="https:\/\/example\.com\/cross"/.test(newSaved.clean)
      && /<ol[^>]*class="ad-timeline"/.test(newSaved.clean) && /class="ad-signoff"/.test(newSaved.clean)
      && /<time[^>]*datetime="2026-12-21"/.test(newSaved.clean)
      && /class="ad-authorities"/.test(newSaved.clean) && /Miranda v\. Arizona/.test(newSaved.clean)
      && !/ad-reading-time/.test(newSaved.html) && !/ad-tts-panel/.test(newSaved.html),
    newSaved.html.slice(0, 600));

  // The four newer plugins without microphone or speech hardware: APIs, commands, dialogs and
  // document output must work on every engine. Dictation only opens its panel; Audio note uses
  // an address instead of a microphone.
  const contentTools = await p.evaluate(async () => {
    const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
    const ed = window.edNew;
    const caret = () => {
      const para = ed.editable.querySelector('#end');
      const r = document.createRange();
      r.selectNodeContents(para);
      r.collapse(false);
      ed._setSelectionRange(r);
    };
    const dictation = ed.getPlugin('dictation');
    const dataTable = ed.getPlugin('data-table');
    const annotate = ed.getPlugin('image-annotate');
    const audio = ed.getPlugin('audio-note');
    const citations = ed.getPlugin('citations');
    const apis = {
      dictation: ['open', 'close', 'supported', 'state', 'insert'].every((k) => typeof dictation[k] === 'function'),
      dataTable: ['parseCSV', 'insert', 'toCSV', 'flatten'].every((k) => typeof dataTable[k] === 'function'),
      annotate: ['parseLabels', 'build', 'insert', 'open'].every((k) => typeof annotate[k] === 'function'),
      audio: ['open', 'insert', 'documentSize'].every((k) => typeof audio[k] === 'function'),
      citations: ['cite', 'importMany', 'exportBibTeX', 'exportRIS', 'clearSavedMetadata'].every((k) => typeof citations[k] === 'function'),
      commands: ['dictate', 'dataTable', 'imageAnnotate', 'audioNote', 'citations'].every((k) => ed.hasCommand(k))
    };

    caret();
    const table = dataTable.insert('Name,Score\nAda,10\nGrace,20', { caption: 'Scores' });
    const tableResult = {
      built: !!table,
      caption: table && table.querySelector('caption') ? table.querySelector('caption').textContent : '',
      headers: table ? [...table.querySelectorAll('thead th')].map((c) => c.textContent) : [],
      rows: table ? [...table.querySelectorAll('tbody tr')].map((tr) =>
        [...tr.querySelectorAll('td')].map((td) => td.textContent).join('|')) : [],
      csv: table ? dataTable.toCSV(table) : ''
    };

    const sourceCanvas = document.createElement('canvas');
    sourceCanvas.width = 40;
    sourceCanvas.height = 30;
    const sourceCtx = sourceCanvas.getContext('2d');
    sourceCtx.fillStyle = '#4f46e5';
    sourceCtx.fillRect(0, 0, 40, 30);
    const imgSrc = sourceCanvas.toDataURL('image/png');
    caret();
    const figure = await annotate.insert({
      src: imgSrc, alt: 'Cross image', labels: [{ x: 50, y: 50, text: 'Pin' }], caption: 'Cross caption'
    });
    const annotateResult = {
      built: !!figure && figure.classList.contains('ad-annotate'),
      png: !!(figure && /^data:image\/png;base64,/.test(figure.querySelector('img') ? figure.querySelector('img').getAttribute('src') : '')),
      labels: figure ? [...figure.querySelectorAll('.ad-annotate-labels li')].map((li) => li.textContent) : [],
      caption: figure && figure.querySelector('.ad-annotate-caption') ? figure.querySelector('.ad-annotate-caption').textContent : '',
      opened: figure ? annotate.open(figure) : false
    };
    await sleep(80);
    annotateResult.dialogOpen = !!document.querySelector('dialog[open]');
    ed.closeModals();
    for (let i = 0; i < 15 && document.querySelector('dialog[open]'); i++) await sleep(20);

    caret();
    const audioOpened = audio.open();
    await sleep(80);
    const audioDlg = document.querySelector('dialog[open]');
    const audioInputs = audioDlg ? [...audioDlg.querySelectorAll('input[type="text"]')] : [];
    const source = audioInputs.find((el) => /audio address/i.test(el.getAttribute('aria-label') || ''))
      || audioInputs[audioInputs.length - 1];
    const record = audioDlg ? [...audioDlg.querySelectorAll('button')]
      .find((b) => /^Record$|^Stop$/.test((b.textContent || '').trim())) : null;
    const recordVisible = !!(record && record.getBoundingClientRect().height > 0);
    if (source) {
      source.value = 'https://example.org/cross-note.mp3';
      source.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const primary = audioDlg ? audioDlg.querySelector('.aurora-primary') : null;
    const insertDisabled = primary ? primary.disabled : true;
    if (primary && !primary.disabled) primary.click();
    for (let i = 0; i < 30 && document.querySelector('dialog[open]'); i++) await sleep(30);
    const audioFigure = ed.editable.querySelector('figure.ad-audio-note');
    const audioResult = {
      opened: audioOpened && !!audioDlg,
      recordVisible: recordVisible,
      insertEnabled: !insertDisabled,
      dialogClosed: !document.querySelector('dialog[open]'),
      src: audioFigure && audioFigure.querySelector('audio') ? audioFigure.querySelector('audio').getAttribute('src') : ''
    };

    // Citations store imported BibTeX metadata in localStorage and clear it on request.
    caret();
    const citationKey = 'auroradocs:citations:xb-new-tools';
    if (window.localStorage) localStorage.removeItem(citationKey);
    const citedCount = citations.importMany('@article{cross, author = {Lovelace, Ada}, title = {Notes}, '
      + 'journal = {Cross Journal}, year = {1843}, doi = {10.1000/cross}}');
    await sleep(40);
    const citationsResult = {
      cited: citedCount,
      stored: localStorage.getItem(citationKey),
      exported: citations.exportBibTeX(),
      sups: ed.editable.querySelectorAll('sup.ad-cite').length,
      cleared: citations.clearSavedMetadata(),
      keyAfter: localStorage.getItem(citationKey),
      fallback: citations.exportBibTeX()
    };

    const dictationOpened = dictation.open();
    await sleep(40);
    const panel = document.querySelector('.ad-dictation-panel');
    const panelRect = panel ? panel.getBoundingClientRect() : null;
    const panelButtons = panel ? [...panel.querySelectorAll('button')].map((b) => (b.textContent || '').trim()) : [];
    const dictationResult = {
      opened: dictationOpened,
      visible: !!(panel && panel.getClientRects().length && panelRect.width > 0 && panelRect.height > 0),
      buttons: panelButtons,
      closed: dictation.close() === false && !document.querySelector('.ad-dictation-panel')
    };

    return { apis, tableResult, annotateResult, audioResult, citationsResult, dictationResult };
  });
  check('the four newer plugin APIs and commands exist on this engine',
    Object.values(contentTools.apis).every(Boolean), JSON.stringify(contentTools.apis));
  check('data-table parses, inserts and exports CSV on this engine',
    contentTools.tableResult.built && contentTools.tableResult.caption === 'Scores'
      && JSON.stringify(contentTools.tableResult.headers) === JSON.stringify(['Name', 'Score'])
      && JSON.stringify(contentTools.tableResult.rows) === JSON.stringify(['Ada|10', 'Grace|20'])
      && contentTools.tableResult.csv === 'Name,Score\nAda,10\nGrace,20',
    JSON.stringify(contentTools.tableResult));
  check('image-annotate bakes a canvas PNG figure and opens its dialog on this engine',
    contentTools.annotateResult.built && contentTools.annotateResult.png
      && JSON.stringify(contentTools.annotateResult.labels) === JSON.stringify(['Pin'])
      && contentTools.annotateResult.caption === 'Cross caption'
      && contentTools.annotateResult.opened && contentTools.annotateResult.dialogOpen,
    JSON.stringify(contentTools.annotateResult));
  check('audio-note inserts a linked note from its dialog without a microphone on this engine',
    contentTools.audioResult.opened && contentTools.audioResult.recordVisible
      && contentTools.audioResult.insertEnabled && contentTools.audioResult.dialogClosed
      && contentTools.audioResult.src === 'https://example.org/cross-note.mp3',
    JSON.stringify(contentTools.audioResult));
  check('citations save imported metadata, export it and clear it on this engine',
    contentTools.citationsResult.cited === 1 && !!contentTools.citationsResult.stored
      && /journal\s*=\s*\{Cross Journal\}/.test(contentTools.citationsResult.exported)
      && /doi\s*=\s*\{10\.1000\/cross\}/.test(contentTools.citationsResult.exported)
      && contentTools.citationsResult.sups === 1 && contentTools.citationsResult.cleared >= 1
      && contentTools.citationsResult.keyAfter === null
      && !/Cross Journal/.test(contentTools.citationsResult.fallback),
    JSON.stringify(contentTools.citationsResult));

  // A real file input read through FileReader, the path new plugins share across engines.
  await p.evaluate(async () => {
    const ed = window.edNew;
    ed.closeModals();
    for (let i = 0; i < 15 && document.querySelector('dialog[open]'); i++) await new Promise((r) => setTimeout(r, 20));
    ed.openModal('data-table', { title: 'dataTableTitle' });
    for (let i = 0; i < 30 && !document.querySelector('dialog[open]'); i++) await new Promise((r) => setTimeout(r, 20));
    await new Promise((r) => setTimeout(r, 80));
  });
  await p.setInputFiles('dialog[open] input[type="file"]', {
    name: 'cross.csv', mimeType: 'text/csv', buffer: Buffer.from('City,Pop\nOslo,700000\n')
  });
  const fileRead = await p.waitForFunction(() => {
    const dlg = document.querySelector('dialog[open]');
    const area = dlg && dlg.querySelector('textarea');
    const primary = dlg && dlg.querySelector('.aurora-primary');
    if (!area || !/Oslo,700000/.test(area.value || '')) return null;
    return { value: area.value.trim(), enabled: !!(primary && !primary.disabled) };
  }, null, { timeout: 5000, polling: 50 }).then((handle) => handle.jsonValue()).catch(() => null);
  check('data-table reads a CSV file through FileReader on this engine',
    !!fileRead && fileRead.enabled && /City,Pop/.test(fileRead.value), JSON.stringify(fileRead));
  await p.evaluate(() => window.edNew.closeModals());

  // Keyboard movement of a focused annotation pin uses the engine's key events.
  await p.evaluate(async () => {
    const ed = window.edNew;
    ed.closeModals();
    for (let i = 0; i < 15 && document.querySelector('dialog[open]'); i++) await new Promise((r) => setTimeout(r, 20));
    const figure = ed.editable.querySelector('figure.ad-annotate');
    ed.getPlugin('image-annotate').open(figure);
  });
  const pinReady = await p.waitForSelector('dialog[open] .ad-annotate-pin', { timeout: 6000 }).then(() => true).catch(() => false);
  const pinMove = pinReady ? await (async () => {
    await p.evaluate(() => {
      const pin = document.querySelector('dialog[open] .ad-annotate-pin');
      if (pin) pin.focus();
    });
    const beforePin = await p.evaluate(() => {
      const area = document.querySelector('dialog[open] textarea');
      return { value: area ? area.value : '', focused: document.activeElement && document.activeElement.classList.contains('ad-annotate-pin') };
    });
    await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(80);
    const afterPin = await p.evaluate(() => {
      const area = document.querySelector('dialog[open] textarea');
      return { value: area ? area.value : '' };
    });
    await p.evaluate(() => window.edNew.closeModals());
    return { beforePin, afterPin };
  })() : null;
  const pinX = (text) => Number(String(text || '').split(',')[0]);
  check('image-annotate moves a focused pin with the arrow keys on this engine',
    !!pinMove && pinMove.beforePin.focused && pinX(pinMove.afterPin.value) > pinX(pinMove.beforePin.value),
    JSON.stringify(pinMove));
  check('dictation opens and closes its panel without a speech engine on this engine',
    contentTools.dictationResult.opened && contentTools.dictationResult.visible
      && contentTools.dictationResult.closed
      && ['Start', 'Stop', 'Insert text', 'Close'].every((t) => contentTools.dictationResult.buttons.includes(t)),
    JSON.stringify(contentTools.dictationResult));

  const modalSpecs = [
    ['special-chars', 'specialCharsTitle'],
    ['document-index', 'documentIndexTitle'],
    ['gallery', 'galleryTitle'],
    ['anchors', 'anchorsTitle'],
    ['print-layout', 'printLayoutTitle'],
    ['watermark', 'watermarkTitle'],
    ['qr-code', 'qrTitle'],
    ['timeline', 'timelineTitle'],
    ['sign-off', 'signOffTitle'],
    ['table-of-authorities', 'toaTitle'],
    ['data-table', 'dataTableTitle'],
    ['image-annotate', 'annotateTitle'],
    ['audio-note', 'audioTitle']
  ];
  const dialogFails = [];
  const panelFails = [];
  for (const width of [360, 1200]) {
    await p.setViewportSize({ width, height: width === 360 ? 640 : 800 });
    for (const [kind, titleKey] of modalSpecs) {
      const r = await p.evaluate(async (spec) => {
        const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
        const ed = window.edNew;
        ed.closeModals();
        for (let i = 0; i < 15 && document.querySelector('dialog[open]'); i++) await sleep(20);
        ed.openModal(spec.kind, { title: spec.titleKey });
        const started = Date.now();
        while (!document.querySelector('dialog[open]') && Date.now() - started < 1500) await sleep(10);
        if (spec.kind === 'gallery') {
          while (!document.querySelectorAll('.ad-gallery-pick').length && Date.now() - started < 2500) await sleep(20);
        }
        await sleep(50);
        const dlg = document.querySelector('dialog[open]');
        if (!dlg) return { error: 'no dialog opened' };
        // Hidden file inputs are opacity:0/1px visually hidden, but WebKit still counts their
        // intrinsic file-picker text in an ancestor's scrollWidth. Ignore them for the visual fit.
        const hiddenFiles = [...dlg.querySelectorAll('.aurora-hidden-file')];
        const hiddenDisplay = hiddenFiles.map((el) => el.style.display);
        hiddenFiles.forEach((el) => { el.style.display = 'none'; });
        const box = dlg.querySelector('.aurora-dialog-box') || dlg;
        const rect = box.getBoundingClientRect();
        const body = dlg.querySelector('.aurora-dialog-body');
        const foot = dlg.querySelector('.aurora-dialog-foot');
        const visible = (el) => {
          const style = getComputedStyle(el);
          const r2 = el.getBoundingClientRect();
          return style.display !== 'none' && style.visibility !== 'hidden' && r2.width > 0 && r2.height > 0;
        };
        const fields = body
          ? [...body.querySelectorAll('input:not([type="hidden"]), select, textarea')].filter(visible) : [];
        const unlabeled = fields.filter((el) => {
          if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return false;
          if (el.closest('label')) return false;
          if (el.id && dlg.querySelector('label[for="' + CSS.escape(el.id) + '"]')) return false;
          return true;
        }).length;
        const buttons = foot ? [...foot.querySelectorAll('button')].filter(visible) : [];
        const buttonsInside = buttons.every((el) => {
          const r2 = el.getBoundingClientRect();
          return r2.left >= rect.left - 1 && r2.right <= rect.right + 1;
        });
        const closes = [...dlg.querySelectorAll('.ab-close, .aurora-close')].filter(visible).length;
        const head = dlg.querySelector('.aurora-dialog-title, h1, h2, h3');
        const result = {
          title: head ? head.textContent.trim() : '',
          left: Math.round(rect.left), right: Math.round(rect.right), vw: window.innerWidth,
          boxOverflow: box.scrollWidth - box.clientWidth,
          bodyOverflow: body ? body.scrollWidth - body.clientWidth : 0,
          footOverflow: foot ? foot.scrollWidth - foot.clientWidth : 0,
          unlabeled, buttonsInside, closes,
          focusInside: dlg.contains(document.activeElement)
        };
        hiddenFiles.forEach((el, i) => { el.style.display = hiddenDisplay[i]; });
        return result;
      }, { kind, titleKey });
      const pass = !r.error && !!r.title && r.left >= -1 && r.right <= r.vw + 1
        && r.boxOverflow <= 1 && r.bodyOverflow <= 1 && r.footOverflow <= 1
        && r.unlabeled === 0 && r.buttonsInside && r.closes === 1 && r.focusInside;
      if (!pass) dialogFails.push({ width, kind, r });
    }

    const panelFit = await p.evaluate(async () => {
      const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
      const ed = window.edNew;
      const api = ed.getPlugin('dictation');
      api.close();
      api.open();
      await sleep(40);
      const panel = document.querySelector('.ad-dictation-panel');
      if (!panel) return { error: 'no panel' };
      const rect = panel.getBoundingClientRect();
      const buttons = [...panel.querySelectorAll('button')];
      const inside = buttons.every((b) => {
        const r = b.getBoundingClientRect();
        return r.left >= -1 && r.right <= window.innerWidth + 1;
      });
      const out = {
        left: Math.round(rect.left), right: Math.round(rect.right), vw: window.innerWidth,
        overflow: panel.scrollWidth - panel.clientWidth,
        buttonsInside: inside, buttons: buttons.length,
        visible: rect.width > 0 && rect.height > 0
      };
      api.close();
      return out;
    });
    if (panelFit.error || !panelFit.visible || panelFit.left < -1 || panelFit.right > panelFit.vw + 1
      || panelFit.overflow > 1 || !panelFit.buttonsInside || panelFit.buttons !== 4) {
      panelFails.push({ width, r: panelFit });
    }
  }
  await p.evaluate(() => window.edNew.closeModals());
  check('the ' + modalSpecs.length + ' authoring dialogs open and fit at 360 px and desktop width',
    dialogFails.length === 0, JSON.stringify(dialogFails).slice(0, 1000));
  check('the dictation panel fits at 360 px and desktop width',
    panelFails.length === 0, JSON.stringify(panelFails).slice(0, 1000));

  const printDoc = await p.evaluate(() => {
    const ed = window.edNew;
    ed.getPlugin('print-layout').set({
      pageSize: 'A4', margin: '15mm', header: 'Top {title}', footer: 'Bottom',
      pageNumbers: true, title: false
    });
    let captured = '';
    const origOpen = window.open;
    window.open = function () {
      return {
        focus: function () {}, print: function () {},
        document: {
          open: function () {},
          write: function (html) { captured += html; },
          close: function () {}
        }
      };
    };
    ed.getPlugin('print-layout').preview();
    window.open = origOpen;
    return { html: captured, pager: ed._printPagerData, src: AuroraDocs._printPaginate.toString() };
  });
  const pp = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  await pp.setContent(printDoc.html, { waitUntil: 'load' });
  await pp.emulateMedia({ media: 'print' });
  await pp.addScriptTag({ content: '(' + printDoc.src + ')(window, ' + JSON.stringify(printDoc.pager) + ');' });
  await pp.evaluate(() => window.dispatchEvent(new Event('load')));
  await pp.waitForTimeout(120);
  const crossPrint = await pp.evaluate(() => {
    const visible = (el) => {
      if (!el) return false;
      const style = getComputedStyle(el);
      const r2 = el.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && r2.width > 0 && r2.height > 0;
    };
    const panels = [...document.querySelectorAll('.ad-tab-panel')];
    const grid = document.querySelector('.ad-gallery-grid');
    const img = document.querySelector('.ad-gallery-item img');
    const top = document.querySelector('.running-top');
    const bottom = document.querySelector('.running-bottom');
    const pageNumbers = [...document.querySelectorAll('.print-page-number')]
      .map((el) => el.textContent.trim());
    const pageBoxes = [...document.querySelectorAll('.print-page')].map((page) => {
      const box = page.getBoundingClientRect();
      const topPart = page.querySelector('.running-top');
      const bottomPart = page.querySelector('.running-bottom');
      return {
        w: box.width, h: box.height,
        top: topPart ? topPart.textContent.trim() : '',
        bottom: bottomPart ? bottomPart.textContent.trim() : ''
      };
    });
    return {
      top: top ? getComputedStyle(top).display : '', topText: top ? top.textContent.trim() : '',
      bottom: bottom ? getComputedStyle(bottom).display : '', bottomText: bottom ? bottom.textContent.trim() : '',
      pageNumbers, pageBoxes,
      panels: panels.map((el) => getComputedStyle(el).display),
      grid: grid ? getComputedStyle(grid).display : '',
      imgLoaded: !!img && img.naturalWidth > 0, imgVisible: visible(img),
      captionVisible: visible(document.querySelector('.ad-gallery-caption')),
      indexVisible: visible(document.querySelector('.ad-document-index a')),
      figuresVisible: visible(document.querySelector('.ad-figures-list a')),
      anchorVisible: visible(document.querySelector('#end a')),
      tabsVisible: visible(document.querySelector('.ad-tabs')),
      watermark: !!document.querySelector('.ad-watermark'),
      watermarkVisible: visible(document.querySelector('.ad-watermark'))
    };
  });
  await pp.close();
  check('printed output shows the running header/footer, selected tab, gallery and lists',
    /@page\{size:A4;margin:15mm 15mm 15mm 15mm\}/.test(printDoc.html)
      && crossPrint.top === 'block' && crossPrint.topText === 'Top Cross browser tools'
      && crossPrint.bottom === 'block' && crossPrint.bottomText === 'Bottom'
      && crossPrint.pageNumbers.length >= 1 && crossPrint.pageNumbers.every((text, i) =>
        text === 'Page ' + (i + 1) + ' of ' + crossPrint.pageNumbers.length)
      && crossPrint.pageBoxes.length === crossPrint.pageNumbers.length
      && crossPrint.pageBoxes.every((box) =>
        box.top === 'Top Cross browser tools' && box.bottom === 'Bottom'
        && box.h > box.w && Math.abs(box.w / box.h - 210 / 297) < 0.03)
      && crossPrint.panels.length === 2 && crossPrint.panels[0] === 'block' && crossPrint.panels[1] === 'none'
      && crossPrint.grid === 'grid' && crossPrint.imgLoaded && crossPrint.imgVisible
      && crossPrint.captionVisible && crossPrint.indexVisible && crossPrint.figuresVisible
      && crossPrint.anchorVisible && crossPrint.tabsVisible
      && crossPrint.watermark && crossPrint.watermarkVisible,
    JSON.stringify({ print: crossPrint, head: printDoc.html.slice(0, 160) }));

check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));

console.log(ok + '/' + total + ' ' + ENGINE + ' checks pass');
await browser.close();
process.exit(ok === total ? 0 : 1);
