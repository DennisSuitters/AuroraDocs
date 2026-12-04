// Layout contract for the ribbon across widths. The checks are geometric rather than
// screenshot-diff based so they stay fast and robust: rows, icon baselines, caption
// attachment, group atomicity and overflow presence are asserted at each breakpoint.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

const pageFile = path.join(ROOT, '_ribbon-layout-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>ribbon layout</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="en"></div><div id="de"></div>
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
  AuroraDocs.create('#en', { ribbon: true, id: 'layout-en', iconPath: '/icons/', langPath: '/lang/' }),
  AuroraDocs.create('#de', { ribbon: true, lang: 'de', id: 'layout-de', iconPath: '/icons/', langPath: '/lang/' })
]).then(function (eds) { window.en = eds[0]; window.de = eds[1]; return true; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1100, height: 900 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_ribbon-layout-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  for (const width of [320, 420, 768, 1100, 1440]) {
    await p.setViewportSize({ width, height: 900 });
    await p.waitForTimeout(120);
    const info = await p.evaluate((width) => {
      const tb = document.querySelector('#en .aurora-toolbar');
      const panel = tb.querySelector('.aurora-ribbon-panel:not([hidden])');
      const groups = Array.from(panel.querySelectorAll(':scope > .aurora-ribbon-group'));
      const shown = groups.filter((g) => !g.hidden);
      const hidden = groups.filter((g) => g.hidden);
      const rows = new Set(shown.map((g) => Math.round(g.getBoundingClientRect().top)));
      const problems = [];
      const pr = panel.getBoundingClientRect();
      for (const g of shown) {
        const body = g.querySelector(':scope > .aurora-ribbon-group-body');
        const label = g.querySelector(':scope > .aurora-ribbon-group-label');
        const buttons = Array.from(body.querySelectorAll('[data-cmd]'));
        const buttonRows = new Set(buttons.map((x) => Math.round(x.getBoundingClientRect().top)));
        const icons = buttons.filter((x) => x.classList.contains('aurora-ribbon-big')).map((x) => x.querySelector('.aurora-icon')).filter(Boolean);
        const offsets = new Set(icons.map((i) => Math.round((i.getBoundingClientRect().top - i.closest('[data-cmd]').getBoundingClientRect().top) * 10) / 10));
        const sizes = new Set(icons.map((i) => Math.round(i.getBoundingClientRect().width)));
        const gr = g.getBoundingClientRect(), br = body.getBoundingClientRect();
        if (buttonRows.size !== 1) problems.push(g.getAttribute('aria-label') + ': group internally wrapped');
        if (offsets.size > 1 || (sizes.size && (sizes.size !== 1 || !sizes.has(24)))) problems.push(g.getAttribute('aria-label') + ': icon geometry');
        if (gr.width < br.width - 1) problems.push(g.getAttribute('aria-label') + ': clipped');
        if (gr.right > pr.right + 1) problems.push(g.getAttribute('aria-label') + ': outside panel');
        if (!label || label.parentElement !== g || label.getBoundingClientRect().top < br.top) problems.push(g.getAttribute('aria-label') + ': caption detached');
      }
      const more = panel.querySelector('.aurora-ribbon-overflow');
      return {
        width, rows: rows.size, shown: shown.length, hidden: hidden.length, problems,
        panelOverflow: panel.scrollWidth > panel.clientWidth + 1,
        toolbarOverflow: tb.scrollWidth > tb.clientWidth + 1,
        qat: !!tb.querySelector('.aurora-ribbon-qat'), min: !!tb.querySelector('.aurora-ribbon-min'),
        tablistScrollbars: (() => {
          const list = tb.querySelector('.aurora-ribbon-tablist');
          const cs = list && getComputedStyle(list);
          return { y: cs && cs.overflowY, vertical: list ? list.scrollHeight > list.clientHeight + 1 && cs.overflowY !== 'hidden' : false };
        })(),
        overflowButton: !!more && !more.hidden,
        germanTabs: Array.from(document.querySelectorAll('#de [role="tab"]')).map((t) => t.textContent)
      };
    }, width);
    const maxRows = width <= 640 ? 1 : 2;
    check(`${width}px: groups use at most ${maxRows} row(s) without clipping`,
      info.rows >= 1 && info.rows <= maxRows && info.problems.length === 0 && !info.panelOverflow && !info.toolbarOverflow,
      JSON.stringify(info));
    check(`${width}px: overflow is present exactly when groups are hidden`,
      info.hidden > 0 ? info.overflowButton : !info.overflowButton, JSON.stringify({ hidden: info.hidden, overflowButton: info.overflowButton }));
    check(`${width}px: Quick Access and minimize stay available`, info.qat && info.min, JSON.stringify(info));
    check(`${width}px: the tab strip has no vertical scrollbar`, info.tablistScrollbars.y === 'hidden' && !info.tablistScrollbars.vertical, JSON.stringify(info.tablistScrollbars));
    if (width === 420) check('German tab labels still render', info.germanTabs.includes('Start') && info.germanTabs.includes('Einfügen'), info.germanTabs.join(','));
  }

  // The same contract in the dark theme: colours change, geometry must not.
  await p.setViewportSize({ width: 420, height: 900 });
  await p.evaluate(() => window.en.setTheme('dark'));
  await p.waitForTimeout(120);
  const dark = await p.evaluate(() => {
    const tb = document.querySelector('#en .aurora-toolbar');
    const panel = tb.querySelector('.aurora-ribbon-panel:not([hidden])');
    const shown = Array.from(panel.querySelectorAll(':scope > .aurora-ribbon-group:not([hidden])'));
    return {
      dark: window.en.root.classList.contains('aurora-theme-dark'),
      rows: new Set(shown.map((g) => Math.round(g.getBoundingClientRect().top))).size,
      inside: shown.every((g) => g.getBoundingClientRect().right <= panel.getBoundingClientRect().right + 1),
      noOverflow: panel.scrollWidth <= panel.clientWidth + 1 && tb.scrollWidth <= tb.clientWidth + 1
    };
  });
  check('the dark theme keeps the same one-row phone layout', dark.dark && dark.rows === 1 && dark.inside && dark.noOverflow, JSON.stringify(dark));
  await p.evaluate(() => window.en.setTheme('light'));

  // 200% page zoom must not produce transverse overflow or broken group geometry.
  await p.setViewportSize({ width: 1100, height: 900 });
  await p.evaluate(() => { document.documentElement.style.zoom = '2'; });
  await p.waitForTimeout(150);
  const zoom = await p.evaluate(() => {
    const tb = document.querySelector('#en .aurora-toolbar');
    const panel = tb.querySelector('.aurora-ribbon-panel:not([hidden])');
    return {
      toolbar: tb.scrollWidth <= tb.clientWidth + 1,
      panel: panel.scrollWidth <= panel.clientWidth + 1,
      groups: panel.querySelectorAll(':scope > .aurora-ribbon-group:not([hidden])').length
    };
  });
  check('200% zoom keeps the ribbon inside its panel', zoom.toolbar && zoom.panel && zoom.groups > 0, JSON.stringify(zoom));

  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} ribbon layout checks pass`);
process.exit(ok === total ? 0 : 1);
