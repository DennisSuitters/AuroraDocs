// options.toolbar orders the flat bar. Each nested array is a group, with the same separator the
// built-in groups use; unknown, contextual, disabled and duplicate commands are skipped.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const pageFile = path.join(ROOT, '_toolbar-groups-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>toolbar groups</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="groups"><p>Groups</p></div>
<div id="mixed"><p>Mixed</p></div>
<div id="filtered"><p>Filtered</p></div>
<div id="plain"><p>Plain</p></div>
<script src="/js/auroradocs.js"></script><script src="/js/aurora-format.js"></script><script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-tables.js"></script><script src="/js/aurora-col-resize.js"></script><script src="/js/aurora-ui.js"></script>
<script src="/js/aurora-modals.js"></script><script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script>
window.ready = Promise.all([
  AuroraDocs.create('#groups', { id: 'tbGroups', toolbar: [['save'], ['bold', 'italic'], ['missing'], ['underline']], iconPath: '/icons/', langPath: '/lang/' }),
  AuroraDocs.create('#mixed', { id: 'tbMixed', toolbar: ['undo', 'redo', ['bold'], 'italic'], toolbarMenus: true, iconPath: '/icons/', langPath: '/lang/' }),
  AuroraDocs.create('#filtered', { id: 'tbFiltered', toolbar: [['bold', 'italic', 'bold', 'tableRowAbove'], ['save']], features: { italic: false }, iconPath: '/icons/', langPath: '/lang/' }),
  AuroraDocs.create('#plain', { id: 'tbPlain', iconPath: '/icons/', langPath: '/lang/' })
]).then(function (eds) { window.eds = eds; window.readyEd = true; return eds; });
</script></body></html>`);

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_toolbar-groups-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.readyEd, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const groups = await p.evaluate(() => {
    const bar = window.eds[0].toolbar;
    const buttons = [...bar.querySelectorAll('button[data-cmd]')].map((b) => b.dataset.cmd);
    const seps = [...bar.querySelectorAll('.aurora-sep')];
    return {
      order: buttons,
      separators: seps.length,
      separatorRoles: seps.every((s) => s.getAttribute('role') === 'separator'),
      spacing: seps.every((s) => {
        const css = getComputedStyle(s);
        return parseFloat(css.marginLeft) >= 4 && parseFloat(css.marginRight) >= 4;
      })
    };
  });
  check('commands follow the declared group order', groups.order.join(',') === 'save,bold,italic,underline', groups.order.join(','));
  check('one separator sits between each non-empty group', groups.separators === 2 && groups.separatorRoles, JSON.stringify(groups));
  check('the separator provides the group spacing', groups.spacing, JSON.stringify(groups));

  const mixed = await p.evaluate(() => {
    const bar = window.eds[1].toolbar;
    return {
      order: [...bar.querySelectorAll('button[data-cmd]')].map((b) => b.dataset.cmd).slice(0, 4),
      separators: bar.querySelectorAll('.aurora-sep').length,
      menus: bar.querySelectorAll('.aurora-menubtn').length
    };
  });
  check('top-level names share a group between nested groups', mixed.order.join(',') === 'undo,redo,bold,italic' && mixed.separators === 2, JSON.stringify(mixed));
  check('an explicit layout takes precedence over toolbarMenus', mixed.menus === 0, JSON.stringify(mixed));

  const filtered = await p.evaluate(() => {
    const bar = window.eds[2].toolbar;
    return { order: [...bar.querySelectorAll('button[data-cmd]')].map((b) => b.dataset.cmd), separators: bar.querySelectorAll('.aurora-sep').length };
  });
  check('contextual, disabled and duplicate names are skipped', filtered.order.join(',') === 'bold,save' && filtered.separators === 1, JSON.stringify(filtered));

  const plain = await p.evaluate(() => {
    const bar = window.eds[3].toolbar;
    return {
      order: [...bar.querySelectorAll('button[data-cmd]')].map((b) => b.dataset.cmd),
      separators: bar.querySelectorAll('.aurora-sep').length
    };
  });
  const expected = ['save', 'undo', 'redo', 'bold', 'italic', 'underline', 'strike', 'sub', 'hr',
    'pageBreak', 'sup', 'blockType', 'codeBlock', 'quote', 'font', 'fontSize', 'foreColor',
    'backColor', 'clear', 'ul', 'ol', 'indent', 'outdent', 'justify', 'table', 'image', 'link',
    'video', 'audio', 'code', 'fullscreen', 'print', 'readOnly', 'commandPalette', 'help', 'about'];
  check('the built-in bar follows the declared order', plain.order.join(',') === expected.join(','), plain.order.join(','));
  check('the built-in bar has one separator between each of its seven groups', plain.separators === 6, JSON.stringify(plain.separators));

  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await browser.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} toolbar-group checks pass`);
process.exit(ok === total ? 0 : 1);
