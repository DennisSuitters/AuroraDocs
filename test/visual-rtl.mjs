// Pseudo-locale + RTL conformance and a portable layout baseline for the ribbon.
//
// The baseline is geometry in CSS pixels with a tolerance, not a screenshot hash: a
// rendered image depends on the installed fonts, hinting and platform, so a byte-identical
// screenshot is only reproducible on the machine that recorded it. Structure (tab, group
// and button counts) must match exactly; sizes may drift within `tolerance`. Re-record the
// baseline with UPDATE_BASELINE=1 after an intentional layout change.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const baselineDir = path.join(ROOT, 'test', 'baselines');
const baselineFile = path.join(baselineDir, 'ribbon-rtl.json');
// Counts are structural and must be exact. Sizes depend on the font stack, so they are
// compared against the recorded value within max(abs px, rel fraction).
const EXACT = ['tabs', 'groups', 'commands', 'quickAccess'];
const TOLERANCE = { abs: 8, rel: 0.2 };
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};
const within = (actual, expected, tol = TOLERANCE) =>
  typeof actual === 'number' && Math.abs(actual - expected) <= Math.max(tol.abs, Math.abs(expected) * tol.rel);

const pageFile = path.join(ROOT, '_visual-rtl-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en" dir="rtl"><head><meta charset="utf-8"><title>rtl</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body style="margin:0">
<div id="host" dir="rtl"><h1>مرحبا</h1><h2>وثيقة</h2><p>نص</p></div>
<script src="/js/auroradocs.js"></script><script src="/js/aurora-format.js"></script><script src="/js/aurora-sanitize.js"></script><script src="/js/aurora-tables.js"></script><script src="/js/aurora-col-resize.js"></script><script src="/js/aurora-ui.js"></script><script src="/js/aurorabox.min.js"></script><script src="/js/aurora-modals.js"></script><script src="/js/aurora-commands.js"></script><script src="/js/aurora-extras.js"></script><script src="/plugins/outline/aurora-outline.js"></script>
<script>
window.ready = AuroraDocs.create('#host', { id: 'rtl', lang: 'qps', ribbon: true, plugins: ['outline'], iconPath: '/icons/', langPath: '/lang/' })
  .then(function (ed) { window.ed = ed; return true; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1100, height: 800 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_visual-rtl-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);
  await p.evaluate(() => window.ed.getPlugin('outline').open());
  await p.waitForTimeout(100);

  const rtl = await p.evaluate(() => {
    const tab = document.querySelector('#host .aurora-ribbon-tab');
    const tablist = document.querySelector('#host .aurora-ribbon-tablist');
    const panel = document.querySelector('#host .aurora-outline');
    return {
      text: tab && tab.textContent,
      direction: tablist && getComputedStyle(tablist).direction,
      panelSide: panel && Math.round(panel.getBoundingClientRect().left),
      overflow: document.documentElement.scrollWidth - window.innerWidth
    };
  });
  check('the pseudo-locale expands UI strings', /⟦pseudo⟧/.test(rtl.text || '') && /[áéíóú]/.test(rtl.text || ''), JSON.stringify(rtl));
  check('RTL puts the ribbon in right-to-left order', rtl.direction === 'rtl', JSON.stringify(rtl));
  check('the outline moves to the left edge in RTL', rtl.panelSide <= 1, JSON.stringify(rtl));
  check('the pseudo-locale does not overflow the page', rtl.overflow <= 1, JSON.stringify(rtl));

  // Layout assertions that hold on any platform: the active panel keeps its groups inside
  // itself, on at most two rows, in right-to-left visual order, with text that does not spill.
  const layout = await p.evaluate(() => {
    const tb = document.querySelector('#host .aurora-toolbar');
    const tablist = tb.querySelector('.aurora-ribbon-tablist');
    const panel = tb.querySelector('.aurora-ribbon-panel:not([hidden])');
    const groups = Array.from(panel.querySelectorAll(':scope > .aurora-ribbon-group'));
    const shown = groups.filter((g) => !g.hidden);
    const box = (el) => el.getBoundingClientRect();
    const pr = box(panel);
    const rights = shown.map((g) => Math.round(box(g).right));
    // Groups may wrap onto a second row, so right-to-left flow is checked per row.
    const rows = new Map();
    shown.forEach((g) => {
      const r = box(g), key = Math.round(r.top);
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key).push(Math.round(r.right));
    });
    const outline = document.querySelector('#host .aurora-outline');
    return {
      title: document.querySelector('#host').getAttribute('dir'),
      tabs: tb.querySelectorAll('[role="tab"]').length,
      groups: groups.length,
      shownGroups: shown.length,
      commands: panel.querySelectorAll('[data-cmd]').length,
      quickAccess: tb.querySelectorAll('.aurora-ribbon-qat [data-cmd]').length,
      rows: new Set(shown.map((g) => Math.round(box(g).top))).size,
      ribbonHeight: Math.round(box(tb).height),
      tablistHeight: Math.round(box(tablist).height),
      panelHeight: Math.round(pr.height),
      outlineWidth: outline ? Math.round(box(outline).width) : 0,
      startInset: shown.length ? Math.round(pr.right - Math.max(...rights)) : 0,
      inside: shown.every((g) => {
        const r = box(g);
        return r.left >= pr.left - 1 && r.right <= pr.right + 1 && r.height > 10;
      }),
      rtlOrder: Array.from(rows.values()).every((row) => row.every((right, i) => i === 0 || right <= row[i - 1] + 2)),
      overflowing: Array.from(panel.querySelectorAll('.aurora-ribbon-group-body'))
        .some((body) => body.scrollWidth > body.clientWidth + 1),
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      tablistScroll: tablist.scrollHeight - tablist.clientHeight
    };
  });

  check('the RTL ribbon renders inside its panel on at most two rows',
    layout.inside && !layout.overflowing && layout.rows >= 1 && layout.rows <= 2 && layout.overflowX <= 1,
    JSON.stringify(layout));
  check('RTL groups run right to left from the panel edge',
    layout.rtlOrder && layout.startInset >= -1 && layout.startInset <= 12,
    JSON.stringify({ rtlOrder: layout.rtlOrder, startInset: layout.startInset }));
  check('the tab strip keeps its full height without a vertical scrollbar',
    layout.tablistScroll <= 1 && layout.tablistHeight >= 20,
    JSON.stringify({ scroll: layout.tablistScroll, tablist: layout.tablistHeight, ribbon: layout.ribbonHeight }));

  const metrics = {
    tabs: layout.tabs, groups: layout.groups, commands: layout.commands, quickAccess: layout.quickAccess,
    ribbonHeight: layout.ribbonHeight, tablistHeight: layout.tablistHeight,
    panelHeight: layout.panelHeight, outlineWidth: layout.outlineWidth, startInset: layout.startInset
  };
  fs.mkdirSync(baselineDir, { recursive: true });
  if (process.env.UPDATE_BASELINE === '1' || !fs.existsSync(baselineFile)) {
    fs.writeFileSync(baselineFile, JSON.stringify({ viewport: '1100x800', tolerance: TOLERANCE, metrics }, null, 2) + '\n');
    check('a tolerant ribbon layout baseline is stored', true);
  } else {
    const base = JSON.parse(fs.readFileSync(baselineFile, 'utf8'));
    const tol = base.tolerance || TOLERANCE;
    const recorded = base.metrics || base;
    const drift = Object.keys(recorded).filter((key) => {
      const expected = recorded[key], actual = metrics[key];
      return EXACT.includes(key) ? actual !== expected : !within(actual, expected, tol);
    });
    check('the ribbon still matches the recorded layout within tolerance', drift.length === 0,
      drift.map((k) => `${k}: ${metrics[k]} vs ${recorded[k]}`).join(', '));
  }
  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} RTL and layout checks pass`);
process.exit(ok === total ? 0 : 1);
