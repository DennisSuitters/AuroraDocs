// Toolbar/UI follow-ups: grouped semantics, roving keys, narrow-width overflow, the flat-toolbar
// customizer, code/read-only mode states, the desktop selection bar and table/link caret tools.
import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, detail) => {
  results.push(ok);
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail === undefined ? '' : '  ' + JSON.stringify(detail)));
};
const wait = (ms) => page.waitForTimeout(ms);

try {
  await page.goto(`${BASE}/index.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });
  await wait(300);

  const groups = await page.evaluate(() => {
    const tb = window.auroraEditors.top.toolbar;
    return [...tb.querySelectorAll('.aurora-toolbar-group')].map((g) => ({
      label: g.getAttribute('aria-label'),
      buttons: [...g.querySelectorAll('[data-cmd]')].map((b) => b.dataset.cmd)
    }));
  });
  check('semantic groups are labelled', groups.length >= 6 && groups.every((g) => !!g.label), groups.map((g) => g.label));
  check('the formatting group stays together', groups.some((g) => g.buttons.includes('bold') && g.buttons.includes('clear')), groups.find((g) => g.buttons.includes('bold')));

  const keys = await page.evaluate(() => {
    const tb = window.auroraEditors.top.toolbar;
    const save = tb.querySelector('[data-cmd="save"]');
    const bold = tb.querySelector('[data-cmd="bold"]');
    return { save: save && save.getAttribute('aria-keyshortcuts'), bold: bold && bold.getAttribute('aria-keyshortcuts') };
  });
  check('shortcut metadata reaches the buttons', keys.bold === 'Control+B', keys);

  const palette = await page.evaluate(() => !!window.auroraEditors.top.toolbar.querySelector('[data-cmd="commandPalette"]:not([hidden])'));
  check('the command palette is reachable from the bar', palette);

  const plugin = await page.evaluate(() => {
    const ed = window.auroraEditors.top;
    ed.addCommand({ name: 'zzPlace', label: 'Place', toolbarGroup: 'view', toolbarOrder: 0, run() {} });
    const view = [...ed.toolbar.querySelectorAll('.aurora-toolbar-group')]
      .find((g) => [...g.querySelectorAll('[data-cmd]')].some((b) => b.dataset.cmd === 'code'));
    const order = view ? [...view.querySelectorAll('[data-cmd]')].map((b) => b.dataset.cmd) : [];
    ed.removeCommand('zzPlace');
    return order;
  });
  check('a plugin command can choose its toolbar group and position', plugin[0] === 'zzPlace' && plugin[1] === 'code', plugin);

  const roving = await page.evaluate(async () => {
    const tb = window.auroraEditors.top.toolbar;
    const buttons = [...tb.querySelectorAll('[data-cmd]:not([hidden])')].filter((b) => !b.classList.contains('aurora-menubtn'));
    buttons[0].focus();
    const before = buttons.filter((b) => b.tabIndex === 0).length;
    buttons[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    return { first: buttons[0].dataset.cmd, before, active: document.activeElement && document.activeElement.dataset.cmd, tabStops: buttons.filter((b) => b.tabIndex === 0).length };
  });
  check('the flat bar has one tab stop and arrow keys move it', roving.before === 1 && roving.active !== roving.first && roving.tabStops === 1, roving);

  const caretInfo = await page.evaluate(() => {
    const ed = window.auroraEditors.top;
    const block = ed.toolbar.querySelector('[data-cmd="blockType"]');
    const before = block && block.getAttribute('aria-expanded');
    if (block) block.click();
    const arrow = block ? getComputedStyle(block, '::before') : null;
    return { before, open: block && block.getAttribute('aria-expanded'),
      field: !!(block && block.classList.contains('aurora-btn-field')),
      arrow: arrow ? { content: arrow.content, border: arrow.borderTopWidth, right: arrow.insetInlineEnd, display: arrow.display } : null,
      padEnd: block ? getComputedStyle(block).paddingInlineEnd : '' };
  });
  check('dropdown fields show a down arrow on the right and an open state', caretInfo.field && caretInfo.open === 'true' && caretInfo.arrow && caretInfo.arrow.content === '""' && caretInfo.arrow.border === '5px' && caretInfo.arrow.display !== 'none' && caretInfo.arrow.right === '7px' && caretInfo.padEnd === '20px', caretInfo);
  await page.hover('#editor-top .aurora-toolbar [data-cmd="blockType"]').catch(() => {});
  await wait(80);
  const hoverArrows = await page.evaluate(() => [...window.auroraEditors.top.toolbar.querySelectorAll('.aurora-btn-pop')]
    .filter((b) => b.getClientRects().length)
    .map((b) => ({ cmd: b.dataset.cmd, content: getComputedStyle(b, '::before').content, border: getComputedStyle(b, '::before').borderTopWidth, display: getComputedStyle(b, '::before').display })));
  check('dropdown arrows stay visible on hover', hoverArrows.length > 0 && hoverArrows.every((a) => a.content === '""' && a.border === '5px' && a.display !== 'none'), hoverArrows.slice(0, 4));
  await page.keyboard.press('Escape');
  await wait(80);

  const sizeMenus = await page.evaluate(async () => {
    const ed = window.auroraEditors.top;
    const read = () => {
      const items = [...document.querySelectorAll('.aurora-popover .aurora-popover-item')];
      return {
        items: items.map((b) => ({ label: b.textContent.trim(), checked: b.getAttribute('aria-checked') === 'true', tick: getComputedStyle(b, '::after').content !== 'none' })),
        checked: items.filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.textContent.trim()),
        focused: document.activeElement ? document.activeElement.textContent.trim() : '',
        checkedFocused: !!(document.activeElement && document.activeElement.getAttribute('aria-checked') === 'true'),
        ticks: items.filter((b) => getComputedStyle(b, '::after').content !== 'none').length
      };
    };
    const pick = async (style, text) => {
      ed.setHTML(style ? '<p style="font-size:' + style + '">' + text + '</p>' : '<p>' + text + '</p>');
      const p = ed.editable.querySelector('p');
      ed.focus();
      const r = document.createRange(); r.selectNodeContents(p); r.collapse(true);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      await new Promise((r2) => setTimeout(r2, 60));
      ed.toolbar.querySelector('[data-cmd="fontSize"]').click();
      await new Promise((r2) => setTimeout(r2, 250));
      const out = read();
      ed._closePopover();
      await new Promise((r2) => setTimeout(r2, 60));
      return out;
    };
    return { custom: await pick('24px', 'Sized text'), fallback: await pick('', 'Plain text') };
  });
  check('the font-size menu ticks and focuses the current size', sizeMenus.custom.checked.length === 1 && sizeMenus.custom.checked[0] === '24px' && sizeMenus.custom.focused === '24px' && sizeMenus.custom.checkedFocused && sizeMenus.custom.ticks === 1, sizeMenus.custom);
  check('the font-size menu marks a computed size that is not in fontSizes', sizeMenus.fallback.checked.length === 1 && sizeMenus.fallback.checked[0] === '15px' && sizeMenus.fallback.focused === '15px' && sizeMenus.fallback.checkedFocused && sizeMenus.fallback.ticks === 1, sizeMenus.fallback);
  const menuScope = await page.evaluate(async () => {
    const ed = window.auroraEditors.top;
    ed.toolbar.querySelector('[data-cmd="viewMenu"]').click();
    await new Promise((r) => setTimeout(r, 250));
    const list = document.querySelector('.aurora-popover .aurora-popover-list');
    const first = list && list.querySelector('.aurora-popover-item');
    const out = { openFirst: !!(list && list.hasAttribute('data-open-first')),
      focusedFirst: !!first && document.activeElement === first, focused: document.activeElement ? document.activeElement.textContent.trim() : '' };
    ed._closePopover();
    await new Promise((r) => setTimeout(r, 60));
    return out;
  });
  check('command menus still open on their first item', menuScope.openFirst && menuScope.focusedFirst, menuScope);

  await page.setViewportSize({ width: 390, height: 844 });
  await wait(400);
  const narrow = await page.evaluate(() => {
    const tb = window.auroraEditors.top.toolbar;
    const more = tb.querySelector('.aurora-toolbar-more');
    return {
      more: !!more && !more.hidden,
      hidden: [...tb.querySelectorAll('[data-cmd][hidden]')].map((b) => b.dataset.cmd),
      ghost: [...tb.querySelectorAll('[data-cmd][hidden], .aurora-toolbar-group[hidden], .aurora-sep[hidden]')].filter((n) => n.getClientRects().length).length,
      rows: [...new Set([...tb.querySelectorAll('[data-cmd]:not([hidden])')].map((b) => Math.round(b.getBoundingClientRect().top)))].length
    };
  });
  check('a phone-width bar folds trailing commands into More', narrow.more && narrow.hidden.length > 0 && narrow.ghost === 0 && narrow.rows === 1, narrow);
  await page.locator('.aurora-toolbar-more').click();
  await wait(200);
  const moreMenu = await page.evaluate(() => [...document.querySelectorAll('.aurora-more-item')].map((b) => ({ cmd: b.dataset.cmd, text: b.textContent.trim(), icon: !!b.querySelector('svg') })));
  check('the More menu lists the folded commands with icons', moreMenu.length > 0 && moreMenu.every((b) => b.cmd && b.icon), moreMenu.slice(0, 4));
  await page.keyboard.press('Escape');
  await wait(80);

  // A side toolbar is a narrow icon column on desktop and a horizontal row on phones.
  await page.evaluate(async () => {
    const host = document.createElement('div'); host.id = 'side-check'; host.style.width = '360px';
    document.body.appendChild(host);
    window._sideEd = await window.AuroraDocs.create('#side-check', {
      placement: 'left', toolbar: ['blockType', 'foreColor'], langPath: '../lang/', iconPath: '../icons/'
    });
    await new Promise((r) => setTimeout(r, 350));
  });
  const sideRead = () => page.evaluate(() => {
    const ed = window._sideEd;
    const block = ed.toolbar.querySelector('[data-cmd="blockType"]');
    const color = ed.toolbar.querySelector('[data-cmd="foreColor"]');
    const a = getComputedStyle(block, '::before');
    const sw = getComputedStyle(color.querySelector('.aurora-swatch-bar'));
    return { arrow: a.content === '""' && a.borderTopWidth === '5px' && a.display !== 'none', pad: getComputedStyle(block).paddingInlineEnd, swatchRight: sw.right, swatchW: Math.round(color.querySelector('.aurora-swatch-bar').getBoundingClientRect().width) };
  });
  const sideNarrow = await sideRead();
  check('a phone-width side toolbar shows dropdown arrows', sideNarrow.arrow && sideNarrow.pad === '20px' && sideNarrow.swatchRight === '19px', sideNarrow);
  await page.setViewportSize({ width: 1280, height: 900 });
  await wait(300);
  const sideWide = await sideRead();
  check('a desktop side rail hides dropdown arrows and keeps the colour bar wide', !sideWide.arrow && sideWide.pad === '7px' && sideWide.swatchRight === '8px' && sideWide.swatchW > 10, sideWide);
  await page.evaluate(() => { window._sideEd.destroy(); document.getElementById('side-check').remove(); });
  await wait(150);
  await page.evaluate(() => window.auroraEditors.top.openToolbarCustomize());
  await wait(300);
  const dialog = await page.evaluate(() => {
    const d = document.querySelector('.aurora-dialog');
    return { open: !!d, groups: document.querySelectorAll('.aurora-custom-group').length, labels: [...document.querySelectorAll('.aurora-custom-group strong')].map((s) => s.textContent) };
  });
  check('the flat-toolbar customizer opens with the toolbar groups', dialog.open && groups.every((g) => dialog.labels.includes(g.label)), { dialog, toolbarGroups: groups.length });
  await page.evaluate(() => {
    const label = [...document.querySelectorAll('.aurora-dialog .aurora-custom-check')]
      .find((l) => l.textContent.trim() === 'Bold');
    if (label) { const cb = label.querySelector('input'); cb.checked = false; cb.dispatchEvent(new Event('change', { bubbles: true })); }
    const apply = [...document.querySelectorAll('.aurora-dialog .aurora-dialog-foot button')]
      .find((b) => b.textContent.trim() === 'Apply');
    if (apply) apply.click();
  });
  await wait(400);
  const applied = await page.evaluate(() => ({
    bold: !!window.auroraEditors.top.toolbar.querySelector('[data-cmd="bold"]'),
    custom: window.auroraEditors.top._toolbarCustom
  }));
  check('applying a custom layout hides the command', !applied.bold, applied);
  await page.evaluate(() => window.auroraEditors.top._resetToolbar());
  await wait(250);
  check('resetting restores the built-in order', await page.evaluate(() => !!window.auroraEditors.top.toolbar.querySelector('[data-cmd="bold"]')));

  const mode = await page.evaluate(async () => {
    const ed = window.auroraEditors.top;
    await ed.setMode('code');
    const code = ed.toolbar.querySelector('[data-cmd="code"]');
    const bold = ed.toolbar.querySelector('[data-cmd="bold"]');
    return { chip: (ed.toolbar.querySelector('.aurora-mode-chip') || {}).textContent, label: code.getAttribute('aria-label'), disabled: bold.disabled };
  });
  check('code mode labels the toggle and disables formatting', mode.chip === 'Code view' && mode.label === 'Visual view' && mode.disabled, mode);
  await page.evaluate(() => window.auroraEditors.top.setMode('wysiwyg'));
  await wait(250);
  const ro = await page.evaluate(() => {
    const ed = window.auroraEditors.top;
    ed.setReadOnly(true);
    const state = { chip: (ed.toolbar.querySelector('.aurora-mode-chip') || {}).textContent, disabled: ed.toolbar.querySelector('[data-cmd="bold"]').disabled };
    ed.setReadOnly(false);
    return state;
  });
  check('read-only is visible and disables editing controls', ro.chip === 'Read-only' && ro.disabled, ro);

  const bubble = await page.evaluate(async () => {
    const ed = window.auroraEditors.top;
    ed.setHTML('<p>Select this text.</p>');
    await new Promise((r) => setTimeout(r, 40));
    const p = ed.editable.querySelector('p');
    const r = document.createRange(); r.selectNodeContents(p);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    document.dispatchEvent(new Event('selectionchange'));
    await new Promise((r2) => setTimeout(r2, 80));
    const bar = ed._selectionBar;
    return { visible: !!bar && !bar.hidden, buttons: bar ? [...bar.querySelectorAll('[data-cmd]')].map((b) => b.dataset.cmd) : [] };
  });
  check('a desktop selection gets a formatting bar', bubble.visible && bubble.buttons.includes('bold') && bubble.buttons.includes('link'), bubble);

  const save = await page.evaluate(() => {
    const ed = window.auroraEditors.top;
    const cmd = ed.commands.get('save');
    if (cmd) cmd.hidden = false;
    ed._renderToolbar();
    const b = ed.toolbar.querySelector('[data-cmd="save"]');
    if (!b) return { missing: true, hasCommand: !!cmd, feature: ed.features.save, groups: ed._flatLayout().map((g) => g.id + ':' + g.names.join(',')) };
    ed._setSaveState('saving');
    const saving = { busy: b.getAttribute('aria-busy'), label: b.getAttribute('aria-label') };
    ed._setSaveState('saved');
    const saved = b.getAttribute('aria-label');
    ed._setSaveState('idle');
    return { saving, saved };
  });
  check('the save control reports progress and completion', !save.missing && save.saving.busy === 'true' && /Saving/.test(save.saving.label) && /Saved/.test(save.saved), save);

  // Icon loading: one request per file even when two names share it, and a failure is retried
  // rather than cached for the life of the page.
  const iconLoading = await page.evaluate(async () => {
    const ed = window.auroraEditors.top;
    const originalFetch = window.fetch;
    let dedupeCalls = 0;
    ed.options.icons['probe-shared'] = '/icons/bold.svg?probe=shared';
    ed.options.icons['probe-shared-two'] = '/icons/bold.svg?probe=shared';
    window.fetch = function (url) {
      if (String(url).indexOf('probe=shared') >= 0) dedupeCalls++;
      return originalFetch.apply(this, arguments);
    };
    const shared = await Promise.all([
      ed._ensureIcons(['probe-shared'], true),
      ed._ensureIcons(['probe-shared-two'], true)
    ]);
    window.fetch = originalFetch;
    ed.options.icons['probe-missing'] = '/icons/__missing-probe__.svg';
    const bad = await ed._ensureIcons(['probe-missing'], true);
    const cachedBad = await ed._ensureIcons(['probe-missing'], false);
    ed.options.icons['probe-missing'] = '/icons/bold.svg?probe=retry';
    const good = await ed._ensureIcons(['probe-missing'], true);
    return { shared, dedupeCalls, bad, cachedBad, good, loaded: !!ed._icons['probe-missing'] };
  });
  check('concurrent requests for one icon are deduplicated',
    iconLoading.shared.every(Boolean) && iconLoading.dedupeCalls === 1, iconLoading);
  check('a failed icon is retried instead of being cached forever',
    iconLoading.bad === false && iconLoading.cachedBad === false && iconLoading.good === true && iconLoading.loaded, iconLoading);

  // The transports a host can pick: an inline options.icons entry beats the generated sprite, a
  // sprite that is missing falls back to one file per icon, and neither leaves a control blank.
  const precedence = await page.evaluate(async () => {
    const host = document.createElement('div'); host.id = 'icon-precedence'; document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, {
      iconPrefetch: false,
      icons: { bold: '<svg data-probe="1" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16"/></svg>' }
    });
    const btn = ed.toolbar.querySelector('[data-cmd="bold"]');
    const out = { probe: !!btn.querySelector('svg[data-probe]'), pending: btn.hasAttribute('data-icon-name') };
    ed.destroy();
    return out;
  });
  check('an inline options.icons entry beats the icon sprite', precedence.probe && !precedence.pending, precedence);

  // A bar whose icons all arrived must not be left in the fallback state that shows text labels.
  const healthy = await page.evaluate(async () => {
    const host = document.createElement('div'); host.id = 'icon-healthy'; document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { iconPrefetch: false });
    await new Promise((r) => setTimeout(r, 300));
    const out = {
      failed: ed.toolbar.classList.contains('aurora-icons-failed'),
      pending: ed.toolbar.querySelectorAll('[data-icon-name]').length,
      icons: ed.toolbar.querySelectorAll('[data-cmd] svg').length
    };
    ed.destroy();
    return out;
  });
  check('a bar whose icons all arrived is not marked as having failed icons',
    !healthy.failed && healthy.pending === 0 && healthy.icons > 10, healthy);

  // icons/inline.js is the no-request transport: with the map loaded, an editor draws its bar
  // without asking for the sprite or a single file.
  const inlinePage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const inlineRequests = [];
  // The sprite is blocked outright: the editor drawn from the map has nothing to fall back on, so
  // its icons can only have come from inline.js.
  await inlinePage.route('**/icons/sprite.svg', (route) => route.abort());
  inlinePage.on('request', (r) => inlineRequests.push(r.url()));
  inlinePage.on('pageerror', (e) => errors.push('inline: ' + e.message));
  try {
    // A same-origin page with no editor on it, replaced by an empty document: its icon requests
    // are the only ones in the window.
    await inlinePage.goto(`${BASE}/docs.html`, { waitUntil: 'load' });
    await inlinePage.setContent('<!doctype html><html lang="en"><body></body></html>');
    await inlinePage.addScriptTag({ url: `${BASE}/dist/auroradocs.min.js` });
    const before = inlineRequests.length;
    await inlinePage.addScriptTag({ url: `${BASE}/icons/inline.js` });
    const inline = await inlinePage.evaluate(async () => {
      const host = document.createElement('div'); host.id = 'icon-inline'; host.style.cssText = 'position:absolute;left:-9999px;top:0;width:900px';
      document.body.appendChild(host);
      const ed = await AuroraDocs.create(host, { iconPreloadMs: 0, iconPrefetch: false });
      const bar = ed.toolbar;
      const out = {
        mapped: !!AuroraDocs.inlineIcons,
        buttons: bar.querySelectorAll('[data-cmd]').length,
        icons: bar.querySelectorAll('[data-cmd] svg').length,
        pending: bar.querySelectorAll('[data-icon-name]').length
      };
      ed.destroy();
      return out;
    });
    const iconRequests = inlineRequests.slice(before)
      .filter((u) => /\/icons\/[^/]+\.svg$/.test(u) && !/sprite\.svg$/.test(u));
    check('the inline icon map draws the bar without an icon request',
      inline.mapped && inline.buttons > 10 && inline.icons === inline.buttons
        && inline.pending === 0 && iconRequests.length === 0, { inline, iconRequests });
  } finally {
    await inlinePage.close();
  }

  const missingSprite = await page.evaluate(async () => {
    const host = document.createElement('div'); host.id = 'icon-no-sprite'; document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, {
      iconSprite: '/icons/__missing-sprite__.svg', iconPreloadMs: 3000, iconPrefetch: false
    });
    const bar = ed.toolbar;
    const buttons = [...bar.querySelectorAll('[data-cmd]')];
    const out = {
      buttons: buttons.length,
      icons: buttons.filter((b) => !!b.querySelector('svg')).length,
      pending: bar.querySelectorAll('[data-icon-name]').length,
      failed: bar.classList.contains('aurora-icons-failed')
    };
    ed.destroy();
    return out;
  });
  check('a missing sprite falls back to one file per icon',
    missingSprite.buttons > 10 && missingSprite.icons === missingSprite.buttons
      && missingSprite.pending === 0 && !missingSprite.failed, missingSprite);

  // An icon that failed is retried by refreshIcons(), which is also the public way to pick up an
  // options.icons entry changed after init.
  const recovered = await page.evaluate(async () => {
    const host = document.createElement('div'); host.id = 'icon-recover'; document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, {
      iconSprite: false, iconPrefetch: false, iconPreloadMs: 500,
      icons: { bold: '/icons/__missing-probe__.svg' }
    });
    const btn = () => ed.toolbar.querySelector('[data-cmd="bold"]');
    const before = {
      pending: btn().hasAttribute('data-icon-name'),
      failed: ed.toolbar.classList.contains('aurora-icons-failed')
    };
    ed.options.icons.bold = '<svg data-probe="recovered" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16"/></svg>';
    const refreshed = await ed.refreshIcons();
    const out = {
      before,
      refreshed,
      probe: !!btn().querySelector('svg[data-probe="recovered"]'),
      pending: btn().hasAttribute('data-icon-name'),
      failed: ed.toolbar.classList.contains('aurora-icons-failed')
    };
    ed.destroy();
    return out;
  });
  check('refreshIcons() retries an icon that failed and clears the fallback state',
    recovered.before.pending && recovered.before.failed && recovered.probe
      && !recovered.pending && !recovered.failed, recovered);

  // Timing work needs its own routes: a delayed sprite proves the reserved box holds the layout,
  // and a sprite that never answers proves artwork cannot hold create().
  const transport = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  transport.on('pageerror', (e) => errors.push('transport: ' + e.message));
  const spriteRoute = (probe) => (url) => url.pathname === '/icons/sprite.svg' && url.searchParams.get('probe') === probe;
  await transport.route(spriteRoute('slow'), async (route) => {
    await new Promise((r) => setTimeout(r, 600));
    await route.continue();
  });
  await transport.route(spriteRoute('hang'), async (route) => {
    await new Promise((r) => setTimeout(r, 5000));
    await route.abort().catch(() => {});
  });
  try {
    await transport.goto(`${BASE}/index.html`, { waitUntil: 'load' });
    await transport.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });

    const geometry = await transport.evaluate(async () => {
      const host = document.createElement('div'); host.id = 'geo-host'; host.style.width = '960px'; document.body.appendChild(host);
      const ed = await AuroraDocs.create(host, {
        iconSprite: '/icons/sprite.svg?probe=slow', iconPreloadMs: 0, iconPrefetch: false
      });
      // table-caption is in the sprite but not on the flat bar, so this control is drawn while its
      // icon is still pending: exactly the state the reserved box exists for.
      ed.addCommand({ name: 'zzPending', label: 'Pending probe', icon: 'table-caption', toolbarGroup: 'view', toolbarOrder: 99, run() {} });
      const measure = () => {
        const btn = ed.toolbar.querySelector('[data-cmd="zzPending"]');
        const text = btn && btn.querySelector('.aurora-pending-text');
        return {
          pending: !!btn && btn.hasAttribute('data-icon-name'),
          placeholder: !!btn && !!btn.querySelector('.aurora-icon-pending'),
          textPosition: text ? getComputedStyle(text).position : 'gone',
          width: btn ? Math.round(btn.getBoundingClientRect().width * 10) / 10 : -1,
          barWidth: Math.round(ed.toolbar.scrollWidth),
          barHeight: Math.round(ed.toolbar.offsetHeight),
          icon: !!btn && !!btn.querySelector('svg')
        };
      };
      const before = measure();
      for (let i = 0; i < 200 && !measure().icon; i++) await new Promise((r) => setTimeout(r, 20));
      return { before, after: measure() };
    });
    check('a pending control reserves its icon box and keeps its label out of the way',
      geometry.before.pending && geometry.before.placeholder
        && geometry.before.textPosition === 'absolute' && !geometry.before.icon, geometry.before);
    check('a late icon changes neither the control nor the bar geometry',
      geometry.after.icon && Math.abs(geometry.after.width - geometry.before.width) <= 1
        && Math.abs(geometry.after.barWidth - geometry.before.barWidth) <= 1
        && Math.abs(geometry.after.barHeight - geometry.before.barHeight) <= 1, geometry);

    const timeout = await transport.evaluate(async () => {
      const host = document.createElement('div'); host.id = 'hang-host'; document.body.appendChild(host);
      const started = performance.now();
      const ed = await AuroraDocs.create(host, {
        iconSprite: '/icons/sprite.svg?probe=hang', iconPreloadMs: 400, iconPrefetch: false
      });
      const out = {
        elapsed: Math.round(performance.now() - started),
        ready: ed._ready,
        buttons: ed.toolbar.querySelectorAll('[data-cmd]').length
      };
      ed.destroy();
      return out;
    });
    check('a sprite that never answers does not hold create()',
      timeout.ready && timeout.buttons > 10 && timeout.elapsed < 4000, timeout);
  } finally {
    await transport.close();
  }

  const linkBar = await page.evaluate(async () => {
    const ed = window.auroraEditors.top;
    ed.setHTML('<p><a href="https://example.com">Example</a></p>');
    await new Promise((r) => setTimeout(r, 40));
    const a = ed.editable.querySelector('a');
    const r = document.createRange(); r.selectNodeContents(a); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    ed._savedRange = r.cloneRange();
    document.dispatchEvent(new Event('selectionchange'));
    await new Promise((r2) => setTimeout(r2, 80));
    const bar = ed._contextBar;
    return { visible: !!bar && !bar.hidden, buttons: bar ? [...bar.querySelectorAll('[data-cmd]')].map((b) => b.dataset.cmd) : [] };
  });
  check('a link gets edit and unlink tools', linkBar.visible && linkBar.buttons.includes('linkEdit') && linkBar.buttons.includes('unlink'), linkBar);

  const context = await page.evaluate(async () => {
    const ed = window.auroraEditors.top;
    ed.setHTML('<table><tbody><tr><td>Cell</td></tr></tbody></table>');
    await new Promise((r) => setTimeout(r, 40));
    const cell = ed.editable.querySelector('td');
    const r = document.createRange(); r.selectNodeContents(cell); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    ed._savedRange = r.cloneRange();
    document.dispatchEvent(new Event('selectionchange'));
    await new Promise((r2) => setTimeout(r2, 80));
    const bar = ed._contextBar;
    // The table icons load on first use; the bar rebuilds itself once they arrive.
    for (let i = 0; i < 100; i++) {
      const drawn = bar ? [...bar.querySelectorAll('[data-cmd]')] : [];
      if (drawn.length && drawn.every((b) => b.querySelector('svg'))) break;
      await new Promise((r3) => setTimeout(r3, 20));
    }
    return {
      visible: !!bar && !bar.hidden,
      buttons: bar ? [...bar.querySelectorAll('[data-cmd]')].map((b) => b.dataset.cmd) : [],
      icons: bar ? [...bar.querySelectorAll('[data-cmd]')].map((b) => !!b.querySelector('svg')) : []
    };
  });
  check('a table cell gets its row/column tools', context.visible && context.buttons.includes('tableRowAbove') && context.buttons.includes('tableColDelete'), context);
  check('the table caret bar gets an icon for every tool', context.icons.length === 6 && context.icons.every(Boolean), JSON.stringify(context));

  check('no page errors', errors.length === 0, errors.join('; '));
} finally {
  await browser.close();
}
console.log(`${results.filter(Boolean).length}/${results.length} advanced toolbar checks pass`);
if (results.some((r) => !r)) process.exitCode = 1;
