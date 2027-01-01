// Ribbon mode: the toolbar becomes a tabbed Office-style bar. Checks the tabs, the ARIA wiring,
// keyboard tab switching, large buttons that still run commands, and the placement fallback.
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
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 200) : ''));
};

const pageFile = path.join(ROOT, '_ribbon-test.html');
const require = createRequire(import.meta.url);
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>ribbon</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="host"></div><div id="both"></div><div id="left"></div>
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
  AuroraDocs.create('#host', { ribbon: true, id: 'ribbon', iconPath: '/icons/', langPath: '/lang/',
    initialContent: '<p>Hello world</p>' }),
  AuroraDocs.create('#both', { ribbon: true, toolbarMenus: true, autoHideToolbar: true, id: 'ribbon-menus', iconPath: '/icons/', langPath: '/lang/' }),
  AuroraDocs.create('#left', { ribbon: true, placement: 'left', id: 'ribbon-left', iconPath: '/icons/', langPath: '/lang/' })
]).then(function (eds) { window.ed = eds[0]; window.both = eds[1]; return true; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1100, height: 760 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_ribbon-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const shell = await p.evaluate(() => {
    const tb = document.querySelector('#host .aurora-toolbar');
    return {
      ribbon: !!tb && tb.classList.contains('aurora-ribbon'),
      label: tb.querySelector('[role="tablist"]')?.getAttribute('aria-label'),
      tabs: Array.from(tb.querySelectorAll('[role="tab"]')).map((t) => t.textContent),
      selected: Array.from(tb.querySelectorAll('[role="tab"]')).filter((t) => t.getAttribute('aria-selected') === 'true').length,
      panels: tb.querySelectorAll('[role="tabpanel"]').length,
      hidden: tb.querySelectorAll('[role="tabpanel"][hidden]').length,
      controlsMatch: Array.from(tb.querySelectorAll('[role="tab"]')).every((t) =>
        t.getAttribute('aria-controls') === tb.querySelector('#' + t.id.replace('tab-', 'panel-'))?.id),
      labelled: Array.from(tb.querySelectorAll('[role="tabpanel"]')).every((panel) =>
        panel.getAttribute('aria-labelledby') === tb.querySelector('[aria-controls="' + panel.id + '"]')?.id),
      labels: Array.from(tb.querySelectorAll('.aurora-ribbon-big .aurora-btn-label')).map((l) => l.textContent),
      captions: Array.from(tb.querySelectorAll('.aurora-ribbon-group-label')).map((l) => l.textContent)
    };
  });
  check('the ribbon replaces the flat bar', shell.ribbon);
  check('the tab strip is a labelled tablist', shell.label === 'Ribbon', shell.label);
  check('a bare editor shows Home, Insert, View and More', shell.tabs.join(',') === 'Home,Insert,View,More', shell.tabs.join(','));
  check('exactly one tab is selected and one panel is visible', shell.selected === 1 && shell.hidden === shell.panels - 1, JSON.stringify(shell));
  check('tabs and panels reference each other', shell.controlsMatch && shell.labelled);
  check('large buttons carry visible labels', shell.labels.includes('Bold') && shell.labels.includes('Italic'), shell.labels.join(','));
  check('groups have captions', shell.captions.includes('History') && shell.captions.includes('Format'), shell.captions.join(','));

  // Switching to Insert hides Home and shows the insert commands.
  const insert = await p.evaluate(() => {
    const tab = Array.from(document.querySelectorAll('#host [role="tab"]')).find((t) => t.textContent === 'Insert');
    tab.click();
    const panels = Array.from(document.querySelectorAll('#host [role="tabpanel"]'));
    const shown = panels.filter((panel) => !panel.hidden)[0];
    return {
      selected: tab.getAttribute('aria-selected'),
      visible: shown.getAttribute('data-ribbon-panel'),
      hasInsert: !!shown.querySelector('[data-cmd="link"], [data-cmd="table"]'),
      hasBold: !!shown.querySelector('[data-cmd="bold"]'),
      panelIds: panels.filter((panel) => !panel.hidden).length
    };
  });
  check('clicking a tab switches the panel', insert.selected === 'true' && insert.visible === 'insert' && insert.panelIds === 1, JSON.stringify(insert));
  check('the Insert panel holds insert commands and not text commands', insert.hasInsert && !insert.hasBold, JSON.stringify(insert));

  // Keyboard: Left from Insert returns to Home, Right goes back to Insert.
  await p.evaluate(() => {
    const tab = Array.from(document.querySelectorAll('#host [role="tab"]')).find((t) => t.textContent === 'Insert');
    tab.focus();
  });
  await p.keyboard.press('ArrowLeft');
  const afterLeft = await p.evaluate(() => ({
    focused: document.activeElement.textContent,
    selected: document.querySelector('#host [role="tab"][aria-selected="true"]').textContent
  }));
  await p.keyboard.press('ArrowRight');
  const afterRight = await p.evaluate(() => ({
    focused: document.activeElement.textContent,
    selected: document.querySelector('#host [role="tab"][aria-selected="true"]').textContent
  }));
  check('arrow keys move and activate tabs', afterLeft.focused === 'Home' && afterLeft.selected === 'Home' &&
    afterRight.focused === 'Insert' && afterRight.selected === 'Insert', JSON.stringify({ afterLeft, afterRight }));

  // A large button still runs its command on the saved selection.
  const bold = await p.evaluate(() => {
    const tab = Array.from(document.querySelectorAll('#host [role="tab"]')).find((t) => t.textContent === 'Home');
    tab.click();
    const ed = window.ed;
    ed.focus();
    const p = ed.editable.querySelector('p');
    const range = document.createRange();
    range.selectNodeContents(p);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    document.querySelector('#host [role="tabpanel"]:not([hidden]) [data-cmd="bold"]').click();
    return ed.getHTML();
  });
  check('a ribbon button formats the selection', /<(strong|b)>/.test(bold), bold);

  // The selected tab survives a toolbar rebuild (addCommand re-renders).
  const rebuilt = await p.evaluate(() => {
    const tab = Array.from(document.querySelectorAll('#host [role="tab"]')).find((t) => t.textContent === 'Insert');
    tab.click();
    window.ed.addCommand({ name: 'ribbonExtra', label: 'Ribbon extra', group: 'plugin', run: function () {} });
    return {
      selected: document.querySelector('#host [role="tab"][aria-selected="true"]').textContent,
      extraOnHome: !!document.querySelector('#host [data-ribbon-panel="home"] [data-cmd="ribbonExtra"]')
    };
  });
  check('the open tab survives a toolbar rebuild', rebuilt.selected === 'Insert' && rebuilt.extraOnHome, JSON.stringify(rebuilt));

  const menus = await p.evaluate(() => ({
    tabs: document.querySelectorAll('#both [role="tab"]').length,
    menuButtons: document.querySelectorAll('#both .aurora-menubtn').length
  }));
  check('ribbon takes precedence over toolbarMenus', menus.tabs > 0 && menus.menuButtons === 0, JSON.stringify(menus));

  const pin = await p.evaluate(() => {
    const tb = document.querySelector('#both .aurora-toolbar');
    const p = tb.querySelector('.aurora-tb-pin');
    return { parent: p && p.parentElement.className, inTablist: !!(p && p.closest('[role="tablist"]')) };
  });
  check('the auto-hide pin sits outside the tablist', pin.parent === 'aurora-ribbon-tabs' && !pin.inTablist, JSON.stringify(pin));

  // Icons must keep the same 24px size and top edge, even when a label wraps to two lines.
  const iconGeom = await p.evaluate(() => {
    document.querySelector('#host [role="tab"]').click(); // measurements need the Home panel visible
    // A control waiting for its icon reserves a hidden placeholder, which is not artwork to measure;
    // and buttons the overflow flyout hides have no geometry to compare.
    const buttons = Array.from(document.querySelectorAll('#host [data-ribbon-panel="home"] .aurora-ribbon-big'))
      .filter((b) => b.offsetParent !== null && b.querySelector('.aurora-icon:not(.aurora-icon-pending)'));
    return buttons.map((b) => {
      const icon = b.querySelector('.aurora-icon:not(.aurora-icon-pending)').getBoundingClientRect();
      const btn = b.getBoundingClientRect();
      return {
        cmd: b.dataset.cmd, offset: Math.round((icon.top - btn.top) * 10) / 10,
        width: Math.round(icon.width), height: Math.round(icon.height)
      };
    });
  });
  const badSize = iconGeom.filter((g) => g.width !== 24 || g.height !== 24);
  const offsets = Array.from(new Set(iconGeom.map((g) => g.offset)));
  const shifted = iconGeom.filter((g) => g.offset !== iconGeom[0].offset);
  check('ribbon icons align and stay 24px', iconGeom.length > 5 && badSize.length === 0 && offsets.length === 1, JSON.stringify({ offsets: offsets, badSize: badSize, shifted: shifted }));

  await p.evaluate(axe);
  const axeProblems = [];
  for (const theme of ['light', 'dark']) {
    const violations = await p.evaluate(async (theme) => {
      const ed = window.ed;
      ed.root.classList.toggle('aurora-theme-dark', theme === 'dark');
      ed.root.classList.toggle('aurora-theme-light', theme === 'light');
      // Buttons transition their colour, so wait for the theme switch to settle before scanning.
      await new Promise((r) => setTimeout(r, 250));
      const r = await axe.run(ed.toolbar, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] });
      return r.violations.map((v) => ({ id: v.id, nodes: v.nodes.length }));
    }, theme);
    if (violations.length) axeProblems.push(theme + ': ' + JSON.stringify(violations));
  }
  check('the ribbon has no axe violations in light or dark', axeProblems.length === 0, axeProblems.join('; '));

  const left = await p.evaluate(() => ({
    ribbon: !!document.querySelector('#left .aurora-ribbon'),
    tablist: !!document.querySelector('#left [role="tablist"]'),
    flat: document.querySelectorAll('#left .aurora-toolbar [data-cmd]').length > 0
  }));
  check('a side placement keeps the flat toolbar', !left.ribbon && !left.tablist && left.flat, JSON.stringify(left));

  // At narrow widths the panel must move whole groups to the next row, never squeeze or internally split them,
  // and every caption must stay inside its group under the buttons.
  await p.setViewportSize({ width: 420, height: 900 });
  await p.waitForTimeout(150);
  const narrow = await p.evaluate(() => {
    document.querySelector('#host [role="tab"]').click();
    const panel = document.querySelector('#host [data-ribbon-panel="home"]');
    const problems = [];
    const groups = Array.from(panel.querySelectorAll(':scope > .aurora-ribbon-group'));
    const shown = groups.filter((g) => !g.hidden);
    const hidden = groups.filter((g) => g.hidden);
    const panelRight = panel.getBoundingClientRect().right;
    for (const group of shown) {
      const body = group.querySelector(':scope > .aurora-ribbon-group-body');
      const label = group.querySelector(':scope > .aurora-ribbon-group-label');
      const names = Array.from(body.querySelectorAll('[data-cmd]')).map((b) => b.dataset.cmd);
      const buttons = Array.from(body.querySelectorAll('[data-cmd]'));
      const tops = new Set(buttons.map((b) => Math.round(b.getBoundingClientRect().top)));
      const icons = buttons.filter((b) => b.classList.contains('aurora-ribbon-big'))
        .map((b) => b.querySelector('.aurora-icon')).filter(Boolean);
      const iconOffsets = new Set(icons.map((i) => Math.round((i.getBoundingClientRect().top - i.closest('[data-cmd]').getBoundingClientRect().top) * 10) / 10));
      const iconSizes = new Set(icons.map((i) => Math.round(i.getBoundingClientRect().width)));
      const narrowWide = buttons.filter((b) => b.classList.contains('aurora-btn-wide') && b.getBoundingClientRect().width < 119);
      const gr = group.getBoundingClientRect();
      const br = body.getBoundingClientRect();
      if (!label || label.parentElement !== group) problems.push(names.join('+') + ': caption detached');
      if (label && (label.getBoundingClientRect().top < br.top || label.getBoundingClientRect().bottom > gr.bottom + 1)) problems.push(names.join('+') + ': caption outside its group');
      if (tops.size !== 1) problems.push(names.join('+') + ': buttons wrapped inside the group');
      if (iconOffsets.size > 1 || (iconSizes.size && (iconSizes.size !== 1 || !iconSizes.has(24)))) problems.push(names.join('+') + ': icons misaligned');
      if (br.width > gr.width + 1) problems.push(names.join('+') + ': group squeezed');
      if (narrowWide.length) problems.push(names.join('+') + ': wide selector squeezed');
      if (gr.right > panelRight + 1) problems.push(names.join('+') + ': group overflows the panel');
    }
    const more = panel.querySelector('.aurora-ribbon-overflow');
    if (!more || more.hidden) problems.push('overflow button missing while groups are hidden');
    if (!hidden.length) problems.push('no group moved to overflow at 420px');
    return { groups: groups.length, shown: shown.length, hidden: hidden.length, problems: problems, overflow: panel.scrollWidth > panel.clientWidth + 1 };
  });
  check('narrow ribbon keeps every group and caption together',
    narrow.groups >= 10 && narrow.hidden > 0 && narrow.problems.length === 0 && !narrow.overflow, JSON.stringify(narrow));

  const overflow = await p.evaluate(async () => {
    const panel = document.querySelector('#host [data-ribbon-panel="home"]');
    const btn = panel.querySelector('.aurora-ribbon-overflow');
    btn.click();
    await new Promise((r) => setTimeout(r, 30));
    const pop = document.querySelector('.aurora-popover');
    const groups = pop ? Array.from(pop.querySelectorAll('.aurora-ribbon-group')) : [];
    const result = { open: !!pop, groups: groups.length, labels: groups.map((g) => g.querySelector('.aurora-ribbon-group-label').textContent) };
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await new Promise((r) => setTimeout(r, 30));
    result.closed = !document.querySelector('.aurora-popover');
    result.restored = panel.querySelectorAll(':scope > .aurora-ribbon-group[hidden]').length === groups.length;
    return result;
  });
  check('the overflow flyout holds whole groups and restores them', overflow.open && overflow.groups > 3 && overflow.closed && overflow.restored, JSON.stringify(overflow));
  await p.setViewportSize({ width: 1100, height: 800 });

  // The demo page must resolve its icon files, not just the test page (which sets an absolute path).
  await p.goto(BASE + '/examples/ribbon.html', { waitUntil: 'load' });
  await p.waitForSelector('#editor .aurora-ribbon-big .aurora-icon svg', { timeout: 15000 });
  const demo = await p.evaluate(() => ({
    icons: document.querySelectorAll('#editor .aurora-ribbon-big .aurora-icon svg').length,
    tabs: Array.from(document.querySelectorAll('#editor [role="tab"]')).map((t) => t.textContent)
  }));
  check('the example page renders ribbon icons', demo.icons >= 8 && demo.tabs[0] === 'Home', JSON.stringify(demo));

  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(ok + '/' + total + ' ribbon checks pass');
process.exit(ok === total ? 0 : 1);
