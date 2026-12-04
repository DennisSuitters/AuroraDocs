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

  await page.setViewportSize({ width: 390, height: 844 });
  await wait(400);
  const narrow = await page.evaluate(() => {
    const tb = window.auroraEditors.top.toolbar;
    const more = tb.querySelector('.aurora-toolbar-more');
    return {
      more: !!more && !more.hidden,
      hidden: [...tb.querySelectorAll('[data-cmd][hidden]')].map((b) => b.dataset.cmd),
      rows: [...new Set([...tb.querySelectorAll('[data-cmd]:not([hidden])')].map((b) => Math.round(b.getBoundingClientRect().top)))].length
    };
  });
  check('a phone-width bar folds trailing commands into More', narrow.more && narrow.hidden.length > 0 && narrow.rows === 1, narrow);
  await page.locator('.aurora-toolbar-more').click();
  await wait(150);
  const moreMenu = await page.evaluate(() => [...document.querySelectorAll('.aurora-more-item')].map((b) => b.textContent.trim()));
  check('the More menu lists the folded commands', moreMenu.length > 0, moreMenu.slice(0, 4));
  await page.keyboard.press('Escape');

  await page.setViewportSize({ width: 1280, height: 900 });
  await wait(300);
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
    return { visible: !!bar && !bar.hidden, buttons: bar ? [...bar.querySelectorAll('[data-cmd]')].map((b) => b.dataset.cmd) : [] };
  });
  check('a table cell gets its row/column tools', context.visible && context.buttons.includes('tableRowAbove') && context.buttons.includes('tableColDelete'), context);

  check('no page errors', errors.length === 0, errors.join('; '));
} finally {
  await browser.close();
}
console.log(`${results.filter(Boolean).length}/${results.length} advanced toolbar checks pass`);
if (results.some((r) => !r)) process.exitCode = 1;
