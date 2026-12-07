// Advanced ribbon shell: Quick Access, minimize, custom layout, command palette,
// contextual Table tab, caption/scope commands and remembered UI state.
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

const pageFile = path.join(ROOT, '_ribbon-advanced-test.html');
const prefetchFile = path.join(ROOT, '_ribbon-prefetch-test.html');
const spritePageFile = path.join(ROOT, '_ribbon-prefetch-sprite-test.html');
const pairFile = path.join(ROOT, '_ribbon-prefetch-pair-test.html');
const require = createRequire(import.meta.url);
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>ribbon advanced</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="host"></div><div id="custom"></div><div id="persisted"></div>
<script src="/js/auroradocs.js"></script>
<script src="/js/aurora-format.js"></script>
<script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-tables.js"></script>
<script src="/js/aurora-col-resize.js"></script>
<script src="/js/aurora-ui.js"></script>

<script src="/js/aurorabox.min.js"></script>
<script src="/js/aurora-modals.js"></script>
<script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script>
// iconSprite: false keeps these editors on one file per icon, which is what the per-file request
// assertions below count; the sprite transport has its own coverage elsewhere. iconPrefetch: false
// is for the startup assertion: idle prefetch deliberately warms commands the bar does not draw,
// table actions included, and its idle callback can fire before the assertion runs under load. The
// prefetch page at the end of this test covers that later, optional warm-up on its own.
window.ready = Promise.all([
  AuroraDocs.create('#host', { ribbon: true, id: 'advanced', iconSprite: false, iconPrefetch: false, iconPath: '/icons/', langPath: '/lang/', initialContent: '<p>Hello world</p>' }),
  AuroraDocs.create('#custom', { ribbon: { tabs: [
      { id: 'home', label: 'Home', members: ['bold', 'italic'] },
      { id: 'tools', label: 'Tools', members: ['table', 'link'] }
    ], quickAccess: ['save'], minimized: true }, id: 'custom-layout', iconSprite: false, iconPrefetch: false, iconPath: '/icons/', langPath: '/lang/' }),
  AuroraDocs.create('#persisted', { ribbon: true, id: 'persisted-ui', persistUI: true, iconSprite: false, iconPrefetch: false, iconPath: '/icons/', langPath: '/lang/' })
]).then(function (eds) { window.ed = eds[0]; window.custom = eds[1]; window.persist = eds[2]; return true; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1100, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
// The 14 contextual table icons should be fetched on first table use, not at startup.
const TABLE_ICONS = ['table-row-above', 'table-row-below', 'table-col-left', 'table-col-right',
  'table-row-delete', 'table-col-delete', 'table-merge-right', 'table-merge-down', 'table-merge',
  'table-split', 'table-header', 'table-caption', 'table-scope', 'table-delete'];
const iconRequests = [];
p.on('request', (r) => {
  const m = /\/icons\/(table-[a-z-]+)\.svg$/.exec(r.url());
  if (m) iconRequests.push(m[1]);
});

try {
  await p.goto(BASE + '/_ribbon-advanced-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);
  check('startup does not fetch the contextual table icons', iconRequests.length === 0, iconRequests.join(', '));
  // And nothing scheduled behind startup fetches them either: an idle prefetch that ran would be
  // the same failure as an eager one from a visitor's point of view, just later.
  await p.waitForTimeout(300);
  check('nothing fetches the contextual table icons just after startup', iconRequests.length === 0, iconRequests.join(', '));

  // Hovering Insert table warms the contextual icons before the Table tab is ever drawn.
  await p.evaluate(() => {
    const btn = document.querySelector('#host [data-cmd="table"]');
    if (btn) btn.dispatchEvent(new PointerEvent('pointerenter'));
  });
  await p.waitForFunction((names) => names.every((name) =>
    performance.getEntriesByType('resource').some((e) => e.name.endsWith('/icons/' + name + '.svg'))),
    TABLE_ICONS, { timeout: 5000 }).catch(() => {});
  check('hovering Insert table prefetches the contextual table icons',
    TABLE_ICONS.every((name) => iconRequests.includes(name)),
    JSON.stringify(TABLE_ICONS.filter((name) => !iconRequests.includes(name))));

  const shell = await p.evaluate(() => {
    const tb = document.querySelector('#host .aurora-toolbar');
    return {
      qat: !!tb.querySelector('.aurora-ribbon-qat'),
      qatCommands: Array.from(tb.querySelectorAll('.aurora-ribbon-qat [data-cmd]')).map((b) => b.dataset.cmd),
      min: !!tb.querySelector('.aurora-ribbon-min'),
      minimized: tb.classList.contains('aurora-ribbon-minimized')
    };
  });
  check('ribbon has Quick Access and a minimize control', shell.qat && shell.min && !shell.minimized, JSON.stringify(shell));
  check('Quick Access holds search, save, undo and redo', ['commandPalette', 'save', 'undo', 'redo'].every((n) => shell.qatCommands.includes(n)), shell.qatCommands.join(','));

  // Minimize collapses the panels; choosing a tab expands them again.
  const min = await p.evaluate(() => {
    const tb = document.querySelector('#host .aurora-toolbar');
    tb.querySelector('.aurora-ribbon-min').click();
    const collapsed = tb.classList.contains('aurora-ribbon-minimized');
    const hidden = getComputedStyle(tb.querySelector('.aurora-ribbon-panels')).display === 'none';
    const insert = Array.from(tb.querySelectorAll('[role="tab"]')).find((t) => t.textContent === 'Insert');
    insert.click();
    return { collapsed, hidden, expanded: !tb.classList.contains('aurora-ribbon-minimized'), selected: insert.getAttribute('aria-selected') };
  });
  check('minimize collapses the ribbon and a tab expands it', min.collapsed && min.hidden && min.expanded && min.selected === 'true', JSON.stringify(min));

  // A custom layout replaces the default tabs and can start minimized.
  const custom = await p.evaluate(() => {
    const tb = document.querySelector('#custom .aurora-toolbar');
    return {
      tabs: Array.from(tb.querySelectorAll('[role="tab"]')).map((t) => t.textContent),
      qat: Array.from(tb.querySelectorAll('.aurora-ribbon-qat [data-cmd]')).map((b) => b.dataset.cmd),
      minimized: tb.classList.contains('aurora-ribbon-minimized'),
      home: Array.from(tb.querySelectorAll('[data-ribbon-panel="home"] [data-cmd]')).map((b) => b.dataset.cmd),
      tools: Array.from(tb.querySelectorAll('[data-ribbon-panel="tools"] [data-cmd]')).map((b) => b.dataset.cmd)
    };
  });
  check('custom ribbon tabs and Quick Access are honoured', custom.tabs.join(',') === 'Home,Tools' && custom.qat.join(',') === 'save' && custom.minimized, JSON.stringify(custom));
  check('custom tab membership is exact', custom.home.join(',') === 'bold,italic' && custom.tools.join(',') === 'table,link', JSON.stringify(custom));

  // UI state is reported, stored and applied.
  const state = await p.evaluate(() => {
    window.persist.setUIState({ tab: 'insert', minimized: true, pinned: true, theme: 'dark' });
    const stored = JSON.parse(localStorage.getItem('aurora-docs:ui:persisted-ui'));
    return { state: window.persist.getUIState(), stored, expanded: window.persist.toolbar.querySelector('.aurora-ribbon-min').getAttribute('aria-expanded') };
  });
  check('UI state can be saved and restored', state.state.tab === 'insert' && state.state.minimized && state.state.pinned && state.state.theme === 'dark' && state.stored.tab === 'insert' && state.stored.theme === 'dark' && state.expanded === 'false', JSON.stringify(state));

  const restored = await p.evaluate(async () => {
    const host = document.createElement('div'); host.id = 'restored'; document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { ribbon: true, id: 'persisted-ui', persistUI: true, iconSprite: false, iconPath: '/icons/', langPath: '/lang/' });
    return { tab: ed._ribbonTab, minimized: ed._ribbonMinimized, pinned: ed._tbPinned, dark: ed.root.classList.contains('aurora-theme-dark') };
  });
  check('a new editor restores the stored UI state', restored.tab === 'insert' && restored.minimized && restored.pinned && restored.dark, JSON.stringify(restored));

  // Command palette: search, keyboard selection, run, close.
  const palette = await p.evaluate(async () => {
    const ed = window.ed;
    ed.toolbar.querySelector('.aurora-ribbon-qat [data-cmd="commandPalette"]').click();
    await new Promise((r) => setTimeout(r, 20));
    const overlay = document.querySelector('.aurora-palette-overlay');
    const input = overlay && overlay.querySelector('.aurora-command-search');
    if (!input) return { open: false };
    input.value = 'bold';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const rows = Array.from(overlay.querySelectorAll('.aurora-command-row')).map((r) => r.textContent);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await new Promise((r) => setTimeout(r, 20));
    return { open: true, rows, closed: !document.querySelector('.aurora-palette-overlay') };
  });
  check('command palette searches and runs a command', palette.open && palette.rows.length === 1 && /Bold/.test(palette.rows[0]) && palette.closed, JSON.stringify(palette));

  // Contextual table tab, caption and scope.
  const table = await p.evaluate(async () => {
    const ed = window.ed;
    const tabBefore = ed._ribbonTab;
    ed.setHTML('<table><tbody><tr><td>One</td><td>Two</td></tr></tbody></table>');
    const cell = ed.editable.querySelector('td');
    const r = document.createRange(); r.selectNodeContents(cell); r.collapse(true);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    document.dispatchEvent(new Event('selectionchange'));
    await new Promise((res) => setTimeout(res, 80));
    const tb = ed.toolbar;
    const tabs = Array.from(tb.querySelectorAll('[role="tab"]')).map((t) => t.textContent);
    const home = Array.from(tb.querySelectorAll('[data-ribbon-panel="home"] [data-cmd]')).map((b) => b.dataset.cmd);
    const tableTab = Array.from(tb.querySelectorAll('[role="tab"]')).find((t) => t.textContent === 'Table');
    const contextualClass = !!tableTab && tableTab.classList.contains('aurora-ribbon-tab-contextual');
    const selectedBefore = !!tableTab && tableTab.getAttribute('aria-selected') === 'true';
    if (tableTab) tableTab.click();
    // The icons arrive after the panel is drawn; the toolbar redraws itself when they do.
    for (let i = 0; i < 100; i++) {
      const drawn = Array.from(tb.querySelectorAll('[data-ribbon-panel="table"] [data-cmd]'));
      if (drawn.length && drawn.every((b) => b.querySelector('svg'))) break;
      await new Promise((res) => setTimeout(res, 20));
    }
    const tableButtons = Array.from(tb.querySelectorAll('[data-ribbon-panel="table"] [data-cmd]'));
    const selectedTab = tb.querySelector('[data-ribbon-tab="table"]') || tableTab;
    return { tabs, home, contextualClass, selectedBefore, tabBefore, uiTab: ed.getUIState().tab, commands: tableButtons.map((b) => b.dataset.cmd), selected: selectedTab && selectedTab.getAttribute('aria-selected'), icons: tableButtons.map((b) => { const svg = b.querySelector('svg'); return svg ? svg.innerHTML : ''; }) };
  });
  check('a Table contextual tab appears with table commands', table.tabs.includes('Table') && table.selected === 'true' && table.commands.includes('tableRowAbove') && table.commands.includes('tableCaption'), JSON.stringify(table));
  check('the Table tab is marked as a contextual tab', table.contextualClass, JSON.stringify(table.tabs));
  check('the Table tab activates automatically when the caret enters the table', table.selectedBefore, JSON.stringify({ selectedBefore: table.selectedBefore, tabBefore: table.tabBefore }));
  check('the stored UI state keeps the real tab, not the contextual one', table.uiTab === table.tabBefore && table.uiTab !== 'table', JSON.stringify({ uiTab: table.uiTab, tabBefore: table.tabBefore }));
  check('the Table tab holds row, column, merge and split commands',
    ['tableRowAbove', 'tableRowBelow', 'tableColLeft', 'tableColRight', 'tableRowDelete', 'tableColDelete', 'tableMergeRight', 'tableMergeDown', 'tableMergeSelection', 'tableSplitCell', 'tableDeleteTable'].every((n) => table.commands.includes(n)),
    JSON.stringify(table.commands));
  check('every Table action has its own icon',
    table.icons.length === table.commands.length && table.icons.every(Boolean) && new Set(table.icons).size === table.icons.length,
    JSON.stringify({ commands: table.commands, icons: table.icons.map((i) => i.length) }));
  check('the first table use fetches all 14 table action icons',
    TABLE_ICONS.every((n) => iconRequests.includes(n)) && new Set(iconRequests).size === TABLE_ICONS.length,
    JSON.stringify({ requested: iconRequests, missing: TABLE_ICONS.filter((n) => !iconRequests.includes(n)) }));
  check('Home no longer carries the table commands while the caret is in a table',
    table.home.length > 0 && table.home.every((n) => !/^table/.test(n)), JSON.stringify(table.home.filter((n) => /^table/.test(n))));

  const caption = await p.evaluate(async () => {
    const ed = window.ed;
    const btn = ed.toolbar.querySelector('[data-ribbon-panel="table"] [data-cmd="tableCaption"]');
    btn.click();
    await new Promise((r) => setTimeout(r, 20));
    const pop = document.querySelector('.aurora-popover');
    const input = pop && pop.querySelector('input');
    if (!input) return { open: false };
    input.value = 'Quarterly figures';
    pop.querySelector('button').click();
    return { open: true, caption: ed.editable.querySelector('caption')?.textContent };
  });
  check('the table caption command writes a caption', caption.open && caption.caption === 'Quarterly figures', JSON.stringify(caption));

  const scope = await p.evaluate(async () => {
    const ed = window.ed;
    const cell = ed.editable.querySelector('td');
    const r = document.createRange(); r.selectNodeContents(cell); r.collapse(true);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    document.dispatchEvent(new Event('selectionchange'));
    await new Promise((r2) => setTimeout(r2, 50));
    const btn = ed.toolbar.querySelector('[data-ribbon-panel="table"] [data-cmd="tableScope"]');
    btn.click();
    await new Promise((r2) => setTimeout(r2, 20));
    const row = Array.from(document.querySelectorAll('.aurora-popover-item')).find((b) => /Column header/.test(b.textContent));
    row.click();
    const header = ed.editable.querySelector('th');
    return { header: !!header, scope: header && header.getAttribute('scope') };
  });
  check('the header scope command converts and labels a TH', scope.header && scope.scope === 'col', JSON.stringify(scope));

  // Phone widths fold the table groups behind one button. The flyout must contain them and the
  // panel must not oscillate between its full and collapsed height while it is open.
  await p.setViewportSize({ width: 390, height: 844 });
  const phone = await p.evaluate(async () => {
    const ed = window.ed;
    const cell = ed.editable.querySelector('td,th');
    const r = document.createRange(); r.selectNodeContents(cell); r.collapse(true);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    document.dispatchEvent(new Event('selectionchange'));
    const visiblePanel = () => ed.toolbar.querySelector('.aurora-ribbon-panel:not([hidden])');
    for (let i = 0; i < 100; i++) {
      const panel = visiblePanel();
      const button = panel && panel.querySelector(':scope > .aurora-ribbon-overflow');
      if (button && !button.hidden) break;
      await new Promise((res) => setTimeout(res, 25));
    }
    const panel = visiblePanel();
    const overflow = panel.querySelector(':scope > .aurora-ribbon-overflow');
    const before = {
      groups: panel.querySelectorAll(':scope > .aurora-ribbon-group').length,
      hidden: panel.querySelectorAll(':scope > .aurora-ribbon-group[hidden]').length,
      visible: !!overflow && !overflow.hidden,
      label: overflow && overflow.getAttribute('aria-label')
    };
    overflow.click();
    await new Promise((res) => setTimeout(res, 120));
    const wrap = document.querySelector('.aurora-ribbon-overflow-panel');
    const flyoutGroups = wrap ? wrap.querySelectorAll(':scope > .aurora-ribbon-group').length : 0;
    const h1 = panel.getBoundingClientRect().height;
    await new Promise((res) => setTimeout(res, 200));
    const h2 = panel.getBoundingClientRect().height;
    await new Promise((res) => setTimeout(res, 200));
    const h3 = panel.getBoundingClientRect().height;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await new Promise((res) => setTimeout(res, 150));
    const after = {
      groups: panel.querySelectorAll(':scope > .aurora-ribbon-group').length,
      overflowVisible: !panel.querySelector(':scope > .aurora-ribbon-overflow').hidden
    };
    return { before, flyoutGroups, heights: [h1, h2, h3], after };
  });
  await p.setViewportSize({ width: 1100, height: 800 });
  check('a phone-width Table panel folds groups into More groups',
    phone.before.visible && phone.before.hidden > 0, JSON.stringify(phone.before));
  check('the More groups flyout opens with the hidden groups',
    phone.flyoutGroups === phone.before.hidden, JSON.stringify({ flyout: phone.flyoutGroups, hidden: phone.before.hidden }));
  check('the panel height stays stable while the flyout is open',
    phone.heights[0] === phone.heights[1] && phone.heights[1] === phone.heights[2], JSON.stringify(phone.heights));
  check('closing the flyout restores the groups and the More groups button',
    phone.after.groups === phone.before.groups && phone.after.overflowVisible, JSON.stringify(phone.after));

  const nav = await p.evaluate(() => {
    const ed = window.ed;
    const first = ed.editable.querySelector('td,th');
    const r = document.createRange(); r.selectNodeContents(first); r.collapse(true);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    ed.editable.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true }));
    const anchor = sel.anchorNode;
    return { selected: anchor && (anchor.nodeType === 1 ? anchor : anchor.parentNode).textContent, status: ed.statusLeft.textContent };
  });
  check('Alt+Arrow moves between table cells and announces the position', nav.selected === 'Two' && /Row 1, column 2/.test(nav.status), JSON.stringify(nav));

  // Leaving the table takes the contextual tab away again.
  const leave = await p.evaluate(async () => {
    const ed = window.ed;
    const p2 = document.createElement('p');
    p2.textContent = 'Outside the table';
    ed.editable.insertBefore(p2, ed.editable.firstElementChild);
    const r = document.createRange(); r.selectNodeContents(p2); r.collapse(true);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    document.dispatchEvent(new Event('selectionchange'));
    await new Promise((res) => setTimeout(res, 120));
    const tabs = Array.from(ed.toolbar.querySelectorAll('[role="tab"]')).map((t) => t.textContent);
    return { tabs, tab: ed._ribbonTab, context: ed._ribbonContext(), contextId: ed._ribbonContextId };
  });
  check('leaving the table removes the contextual Table tab', !leave.tabs.includes('Table') && leave.context === null && leave.contextId === null, JSON.stringify(leave));
  check('leaving the table restores the tab that was active before it', leave.tab === table.tabBefore, JSON.stringify({ before: table.tabBefore, after: leave.tab }));

  // A tab the user picks while inside the context is respected when the caret leaves it.
  const override = await p.evaluate(async () => {
    const ed = window.ed;
    const cell = ed.editable.querySelector('td,th');
    const r = document.createRange(); r.selectNodeContents(cell); r.collapse(true);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    document.dispatchEvent(new Event('selectionchange'));
    await new Promise((res) => setTimeout(res, 100));
    const entered = ed._ribbonTab;
    ed._selectRibbonTab('home', false);
    const para = ed.editable.querySelector('p');
    const r2 = document.createRange(); r2.selectNodeContents(para); r2.collapse(true);
    sel.removeAllRanges(); sel.addRange(r2);
    document.dispatchEvent(new Event('selectionchange'));
    await new Promise((res) => setTimeout(res, 120));
    return { entered, after: ed._ribbonTab };
  });
  check('a tab picked inside the context is kept when the caret leaves', override.entered === 'table' && override.after === 'home', JSON.stringify(override));

  // Image and link selections get their own contextual tabs from the same command metadata.
  const image = await p.evaluate(async () => {
    const ed = window.ed;
    ed.setHTML('<p>Before <img src="/icons/bold.svg" alt="Dot"> after</p>');
    const img = ed.editable.querySelector('img');
    const r = document.createRange(); r.selectNode(img);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    await new Promise((res) => setTimeout(res, 100));
    const tb = ed.toolbar;
    const tabs = Array.from(tb.querySelectorAll('[role="tab"]')).map((t) => t.textContent);
    const home = Array.from(tb.querySelectorAll('[data-ribbon-panel="home"] [data-cmd]')).map((b) => b.dataset.cmd);
    const tab = Array.from(tb.querySelectorAll('[role="tab"]')).find((t) => t.textContent === 'Image');
    const contextualClass = !!tab && tab.classList.contains('aurora-ribbon-tab-contextual');
    const selectedBefore = !!tab && tab.getAttribute('aria-selected') === 'true';
    if (tab) tab.click();
    const commands = Array.from(tb.querySelectorAll('[data-ribbon-panel="image"] [data-cmd]')).map((b) => b.dataset.cmd);
    tb.querySelector('[data-ribbon-panel="image"] [data-cmd="imageRemove"]')?.click();
    return { tabs, home, contextualClass, selectedBefore, commands, removed: !ed.editable.querySelector('img') };
  });
  check('an Image contextual tab appears for a selected image', image.tabs.includes('Image') && image.commands.includes('imageEdit') && image.commands.includes('imageRemove'), JSON.stringify(image));
  check('the Image tab is marked as a contextual tab', image.contextualClass, JSON.stringify(image.tabs));
  check('the Image tab activates automatically when an image is selected', image.selectedBefore, JSON.stringify({ selectedBefore: image.selectedBefore }));
  check('Home no longer carries the image commands while an image is selected',
    image.home.length > 0 && image.home.every((n) => !/^image/.test(n)), JSON.stringify(image.home.filter((n) => /^image/.test(n))));
  check('the contextual image command removes the picture', image.removed, JSON.stringify(image));

  const link = await p.evaluate(async () => {
    const ed = window.ed;
    ed.setHTML('<p><a href="https://example.com">Example</a></p>');
    const text = ed.editable.querySelector('a').firstChild;
    const r = document.createRange(); r.setStart(text, 2); r.collapse(true);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    await new Promise((res) => setTimeout(res, 100));
    const tb = ed.toolbar;
    const tabs = Array.from(tb.querySelectorAll('[role="tab"]')).map((t) => t.textContent);
    const home = Array.from(tb.querySelectorAll('[data-ribbon-panel="home"] [data-cmd]')).map((b) => b.dataset.cmd);
    const tab = Array.from(tb.querySelectorAll('[role="tab"]')).find((t) => t.textContent === 'Link');
    const contextualClass = !!tab && tab.classList.contains('aurora-ribbon-tab-contextual');
    const selectedBefore = !!tab && tab.getAttribute('aria-selected') === 'true';
    if (tab) tab.click();
    return { tabs, home, contextualClass, selectedBefore, commands: Array.from(tb.querySelectorAll('[data-ribbon-panel="link"] [data-cmd]')).map((b) => b.dataset.cmd) };
  });
  check('a Link contextual tab appears inside a link', link.tabs.includes('Link') && link.commands.includes('linkEdit') && link.commands.includes('unlink'), JSON.stringify(link));
  check('the Link tab is marked as a contextual tab', link.contextualClass, JSON.stringify(link.tabs));
  check('the Link tab activates automatically when the caret enters a link', link.selectedBefore, JSON.stringify({ selectedBefore: link.selectedBefore }));
  check('Home no longer carries the link commands while the caret is in a link',
    link.home.length > 0 && link.home.every((n) => !/^link/.test(n)), JSON.stringify(link.home.filter((n) => /^link/.test(n))));

  await p.evaluate(axe);
  const violations = await p.evaluate(async () => {
    const r = await axe.run(document.querySelector('#host .aurora-toolbar'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] });
    return r.violations.map((v) => v.id);
  });
  check('the advanced ribbon has no axe violations', violations.length === 0, violations.join(','));

  // Idle prefetch spends requests on icons nobody has asked for, so it waits for the user's first
  // contact with the editor, a metered connection turns it off, one prefetch never exceeds
  // `iconPrefetchMax`, and the default sprite transport does not fall back to one file per icon.
  const prefetchPage = (options) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>ribbon prefetch</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="host"></div>
<script src="/js/auroradocs.js"></script>
<script src="/js/aurora-format.js"></script>
<script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-tables.js"></script>
<script src="/js/aurora-col-resize.js"></script>
<script src="/js/aurora-ui.js"></script>
<script src="/js/aurorabox.min.js"></script>
<script src="/js/aurora-modals.js"></script>
<script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script>
window.ready = AuroraDocs.create('#host', { ribbon: true, iconPath: '/icons/', langPath: '/lang/', ${options} })
  .then(function (ed) { window.ed = ed; return ed; });
</script></body></html>`;
  const inlineFile = '_ribbon-prefetch-test.html';
  fs.writeFileSync(prefetchFile, prefetchPage('iconSprite: false, iconPrefetchMax: 8'));
  fs.writeFileSync(spritePageFile, prefetchPage('iconPrefetchMax: 8'));
  // Two editors on one page, each with its own gate: one is destroyed before either is touched.
  const pairPage = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>ribbon prefetch pair</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="one"></div><div id="two"></div>
<script src="/js/auroradocs.js"></script>
<script src="/js/aurora-format.js"></script>
<script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-tables.js"></script>
<script src="/js/aurora-col-resize.js"></script>
<script src="/js/aurora-ui.js"></script>
<script src="/js/aurorabox.min.js"></script>
<script src="/js/aurora-modals.js"></script>
<script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script>
window.ready = Promise.all([
  AuroraDocs.create('#one', { ribbon: true, id: 'pair-one', iconSprite: false, iconPrefetchMax: 8, iconPath: '/icons/', langPath: '/lang/' }),
  AuroraDocs.create('#two', { ribbon: true, id: 'pair-two', iconSprite: false, iconPrefetchMax: 8, iconPath: '/icons/', langPath: '/lang/' })
]).then(function (eds) { window.eds = eds; return true; });
</script></body></html>`;
  fs.writeFileSync(pairFile, pairPage);

  const prefetchRun = async (metered, file, mode = 'pointer') => {
    const page = await b.newPage({ viewport: { width: 1100, height: 800 } });
    const icons = [], sprites = [];
    page.on('request', (r) => {
      const url = r.url();
      if (/\/icons\/sprite\.svg$/.test(url)) sprites.push(url);
      else if (/\/icons\/[^/]+\.svg$/.test(url)) icons.push(url);
    });
    if (metered) {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'connection', {
          configurable: true,
          value: { saveData: true, effectiveType: '4g' }
        });
      });
    }
    await page.goto(BASE + '/' + file, { waitUntil: 'load' });
    await page.waitForFunction(() => window.ready, null, { timeout: 15000 });
    await page.evaluate(() => window.ready);
    const atReady = icons.length;
    // Nothing warms on its own: an idle callback fires straight after ready, so this window is
    // what used to be full of requests.
    await page.waitForTimeout(900);
    const beforeInteraction = icons.length - atReady;
    let afterFocus = 0;
    if (mode === 'keyboard') {
      // A scripted focus or an `autofocus` field fires focusin with nobody reaching for a command,
      // so only a real key press may count as the first contact.
      await page.evaluate(() => window.ed.focus());
      await page.waitForTimeout(900);
      afterFocus = icons.length - atReady;
      await page.keyboard.press('a');
    } else if (mode === 'field') {
      // The other half of that case: the control holding focus is inside the editable, as an
      // `autofocus` field is on a page that opens with one focused. focus() is what the browser
      // does for `autofocus`, and it must still not count as reaching for a command.
      await page.evaluate(() => {
        const field = document.createElement('input');
        field.type = 'text';
        field.setAttribute('autofocus', '');
        window.ed.editable.appendChild(field);
        field.focus();
      });
      await page.waitForTimeout(900);
      afterFocus = icons.length - atReady;
      await page.keyboard.press('a');
    } else {
      await page.mouse.click(300, 300);
    }
    await page.waitForTimeout(1200);
    const afterInteraction = icons.slice(atReady);
    // A second contact must not warm the same icons again: the gate is one-shot.
    let afterSecond = afterInteraction;
    if (mode === 'pointer') {
      await page.mouse.click(300, 300);
      await page.waitForTimeout(900);
      afterSecond = icons.slice(atReady);
    }
    await page.close();
    return {
      beforeInteraction, afterFocus, afterInteraction: [...new Set(afterInteraction)],
      afterSecond: [...new Set(afterSecond)], sprites: sprites.length,
    };
  };
  const meteredPrefetch = await prefetchRun(true, inlineFile);
  check('a metered connection suppresses idle icon prefetch',
    meteredPrefetch.beforeInteraction === 0 && meteredPrefetch.afterInteraction.length === 0,
    JSON.stringify(meteredPrefetch.afterInteraction.slice(0, 5)));
  const unmeteredPrefetch = await prefetchRun(false, inlineFile);
  check('no icon is prefetched before the user interacts with the editor',
    unmeteredPrefetch.beforeInteraction === 0, String(unmeteredPrefetch.beforeInteraction));
  check('the first interaction warms icons outside the drawn bar',
    unmeteredPrefetch.afterInteraction.length > 0, JSON.stringify(unmeteredPrefetch.afterInteraction.slice(0, 3)));
  check('one prefetch stays within iconPrefetchMax', unmeteredPrefetch.afterInteraction.length <= 8,
    unmeteredPrefetch.afterInteraction.length + ' icons');
  check('a second interaction does not warm the same icons again',
    unmeteredPrefetch.afterSecond.length === unmeteredPrefetch.afterInteraction.length,
    unmeteredPrefetch.afterSecond.length + ' after a second click, '
      + unmeteredPrefetch.afterInteraction.length + ' after the first');
  const keyboardPrefetch = await prefetchRun(false, inlineFile, 'keyboard');
  check('a scripted focus is not the first interaction',
    keyboardPrefetch.beforeInteraction === 0 && keyboardPrefetch.afterFocus === 0,
    JSON.stringify({ beforeInteraction: keyboardPrefetch.beforeInteraction, afterFocus: keyboardPrefetch.afterFocus }));
  check('the first key press warms icons outside the drawn bar',
    keyboardPrefetch.afterInteraction.length > 0,
    JSON.stringify(keyboardPrefetch.afterInteraction.slice(0, 3)));
  const fieldPrefetch = await prefetchRun(false, inlineFile, 'field');
  check('a focused autofocus field inside the editor is not the first interaction',
    fieldPrefetch.beforeInteraction === 0 && fieldPrefetch.afterFocus === 0,
    JSON.stringify({ beforeInteraction: fieldPrefetch.beforeInteraction, afterFocus: fieldPrefetch.afterFocus }));
  check('the first key press from a focused field warms icons outside the drawn bar',
    fieldPrefetch.afterInteraction.length > 0,
    JSON.stringify(fieldPrefetch.afterInteraction.slice(0, 3)));
  const destroyedPrefetch = await (async () => {
    const page = await b.newPage({ viewport: { width: 1100, height: 800 } });
    const icons = [];
    page.on('request', (r) => {
      const url = r.url();
      if (/\/icons\/[^/]+\.svg$/.test(url) && !/sprite\.svg$/.test(url)) icons.push(url);
    });
    await page.goto(BASE + '/' + inlineFile, { waitUntil: 'load' });
    await page.waitForFunction(() => window.ready, null, { timeout: 15000 });
    await page.evaluate(() => window.ready);
    const before = await page.evaluate(() => typeof window.ed._prefetchCleanup);
    const atDestroy = icons.length;
    const after = await page.evaluate(() => { window.ed.destroy(); return window.ed._prefetchCleanup; });
    await page.mouse.click(300, 300);
    await page.waitForTimeout(1100);
    const warmedAfter = icons.length - atDestroy;
    await page.close();
    return { before, after, warmedAfter };
  })();
  check('destroy releases the prefetch listeners',
    destroyedPrefetch.before === 'function' && destroyedPrefetch.after === null,
    JSON.stringify(destroyedPrefetch));
  check('a destroyed editor warms no icons on a later click', destroyedPrefetch.warmedAfter === 0,
    String(destroyedPrefetch.warmedAfter));
  // A contact schedules the warm-up on an idle callback. Destroying the editor before that callback
  // runs must cancel it rather than firing into a torn-down instance: both happen in one task, so
  // the browser cannot deliver the callback between them.
  const destroyRace = await (async () => {
    const page = await b.newPage({ viewport: { width: 1100, height: 800 } });
    const icons = [], errors = [];
    page.on('request', (r) => {
      const url = r.url();
      if (/\/icons\/[^/]+\.svg$/.test(url) && !/sprite\.svg$/.test(url)) icons.push(url);
    });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(BASE + '/' + inlineFile, { waitUntil: 'load' });
    await page.waitForFunction(() => window.ready, null, { timeout: 15000 });
    await page.evaluate(() => window.ready);
    const baseline = icons.length;
    const armed = await page.evaluate(() => {
      const ed = window.ed;
      ed.root.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      ed.destroy();
      return { destroyed: ed._destroyed, cleanup: ed._prefetchCleanup };
    });
    await page.waitForTimeout(1200);
    const warmed = icons.length - baseline;
    await page.close();
    return { armed, warmed, errors };
  })();
  check('destroying the editor before its idle warm-up runs cancels the warm-up',
    destroyRace.armed.destroyed === true && destroyRace.armed.cleanup === null,
    JSON.stringify(destroyRace.armed));
  check('a cancelled idle warm-up fetches no icon after destroy', destroyRace.warmed === 0,
    String(destroyRace.warmed));
  check('cancelling the idle warm-up raises no page error', destroyRace.errors.length === 0,
    destroyRace.errors.join('; '));
  // Each editor gates its own root. Destroying one before either is touched must warm nothing, leave
  // the other's listener in place, and warm one editor's worth of icons when that one is used.
  const pair = await (async () => {
    const page = await b.newPage({ viewport: { width: 1100, height: 1200 } });
    const icons = [], errors = [];
    page.on('request', (r) => {
      const url = r.url();
      if (/\/icons\/[^/]+\.svg$/.test(url) && !/sprite\.svg$/.test(url)) icons.push(url);
    });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(BASE + '/' + path.basename(pairFile), { waitUntil: 'load' });
    await page.waitForFunction(() => window.ready, null, { timeout: 15000 });
    await page.evaluate(() => window.ready);
    const baseline = icons.length;
    await page.waitForTimeout(900);
    const beforeDestroy = icons.length - baseline;
    const first = await page.evaluate(() => {
      const ed = window.eds[0];
      ed.destroy();
      return { destroyed: ed._destroyed, cleanup: ed._prefetchCleanup };
    });
    await page.waitForTimeout(900);
    const afterDestroy = icons.length - baseline;
    // Synthetic, so the surviving editor's own listener is what has to answer it; a destroyed
    // editor that had removed a shared listener would leave this cold.
    await page.evaluate(() => window.eds[1].root.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, cancelable: true })));
    await page.waitForTimeout(1200);
    const afterTouch = [...new Set(icons.slice(baseline))];
    await page.close();
    return { beforeDestroy, first, afterDestroy, afterTouch, baseline, errors };
  })();
  check('two untouched editors warm no icons', pair.beforeDestroy === 0, String(pair.beforeDestroy));
  check('destroying one of two untouched editors warms no icons',
    pair.first.destroyed === true && pair.first.cleanup === null && pair.afterDestroy === 0,
    JSON.stringify({ first: pair.first, afterDestroy: pair.afterDestroy }));
  check('the surviving editor still warms its own icons on first contact',
    pair.afterTouch.length > 0 && pair.afterTouch.length <= 8,
    JSON.stringify({ warmed: pair.afterTouch.length, names: pair.afterTouch.slice(0, 3) }));
  check('the two-editor page raises no error', pair.errors.length === 0, pair.errors.join('; '));
  const spritePrefetch = await prefetchRun(false, '_ribbon-prefetch-sprite-test.html');
  check('the sprite transport answers prefetch without one request per icon',
    spritePrefetch.sprites > 0 && spritePrefetch.afterInteraction.length === 0,
    spritePrefetch.sprites + ' sprite requests, ' + spritePrefetch.afterInteraction.length + ' icon files');

  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
  for (const file of [prefetchFile, spritePageFile, pairFile]) {
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
}

console.log(`${ok}/${total} advanced ribbon checks pass`);
process.exit(ok === total ? 0 : 1);
