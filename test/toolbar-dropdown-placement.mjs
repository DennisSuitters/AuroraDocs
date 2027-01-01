// Every toolbar dropdown opens directly beside its own button: 4px below on a top toolbar, 4px above on a bottom one,
// inside the viewport, at desktop and phone widths. Uses a temporary probe page that is removed at the end.
import { chromium } from 'playwright-core';
import { writeFileSync, unlinkSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const base = process.env.AD_BASE || process.env.AURORA_BASE || 'http://127.0.0.1:8765';
const page = join(root, 'examples', '_probe-placement.html');
const scripts = [
  'css/auroradocs.css', 'js/auroradocs.js', 'js/aurora-format.js', 'js/aurora-sanitize.js', 'js/aurora-tables.js',
  'js/aurora-col-resize.js', 'js/aurora-ui.js', 'js/aurora-modals.js', 'js/aurora-commands.js',
];
const head = scripts.map(s => s.endsWith('.css') ? `<link rel="stylesheet" href="../${s}">` : `<script src="../${s}"></script>`).join('\n');
writeFileSync(page, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>probe</title>
${head}
</head><body>
<main><div id="top" style="margin:16px"></div><div id="bottom" style="margin:16px"></div></main>
<script>
AuroraDocs.create('#top', { initialContent: '<p>Top toolbar editor.</p>', langPath: '../lang/', iconPath: '../icons/', placement: 'top' });
AuroraDocs.create('#bottom', { initialContent: '<p>Bottom toolbar editor.</p>', langPath: '../lang/', iconPath: '../icons/', placement: 'bottom' }).then(function (ed) { window.bottomEd = ed; document.body.dataset.ready = '1'; });
</script></body></html>`);
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (detail ? '  ' + detail : '')); };
try {
  for (const [label, vp] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 375, height: 812 }]]) {
    const p = await b.newPage({ viewport: vp });
    const errors = []; p.on('pageerror', e => errors.push(e.message));
    await p.goto(base + '/examples/_probe-placement.html', { waitUntil: 'load' });
    await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 15000 });
    await p.waitForTimeout(300);
    for (const [scope, side] of [['#top', 'below'], ['#bottom', 'above']]) {
      for (const cmd of ['blockType', 'font', 'fontSize', 'foreColor', 'backColor']) {
        await p.keyboard.press('Escape'); await p.waitForTimeout(80);
        const btn = p.locator(`${scope} .aurora-toolbar button[data-cmd="${cmd}"]`).first();
        const shown = await btn.evaluate((b) => b.getClientRects().length > 0).catch(() => false);
        let fromMore = false;
        if (shown) {
          await btn.scrollIntoViewIfNeeded().catch(() => {});
          await btn.click().catch(() => {});
        } else {
          // A narrow bar folds trailing commands into More; open the command from there instead.
          fromMore = true;
          const more = p.locator(`${scope} .aurora-toolbar-more`).first();
          await more.click().catch(() => {});
          await p.waitForTimeout(120);
          const item = p.locator(`.aurora-more-item[data-cmd="${cmd}"]`).first();
          await item.click().catch(() => {});
        }
        await p.waitForTimeout(150);
        const m = await p.evaluate(([scope, cmd]) => {
          const pop = document.querySelector('.aurora-popover');
          const btn = document.querySelector(`${scope} .aurora-toolbar button[data-cmd="${cmd}"]`);
          const more = document.querySelector(`${scope} .aurora-toolbar-more`);
          const anchor = btn && btn.getClientRects().length ? btn : more;
          if (!pop || !anchor) return { open: !!pop };
          const pr = pop.getBoundingClientRect(), br = anchor.getBoundingClientRect();
          return { open: true, above: Math.round(br.top - pr.bottom), below: Math.round(pr.top - br.bottom), inView: pr.top >= 0 && pr.bottom <= innerHeight };
        }, [scope, cmd]);
        const gap = side === 'below' ? m.below : m.above;
        check(`${label} ${scope} ${cmd} opens ${side} its ${fromMore ? 'More' : ''} button`, !!m.open && gap >= 0 && gap <= 8 && m.inView, JSON.stringify(m));
      }
    }
    check(`${label} no page errors`, errors.length === 0, errors.join(' | '));
    await p.close();
  }
} finally {
  await b.close();
  if (existsSync(page)) unlinkSync(page);
}
const ok = results.every(Boolean);
console.log(ok ? 'TOOLBAR DROPDOWN PLACEMENT CHECK PASSED (' + results.length + ')' : 'TOOLBAR DROPDOWN PLACEMENT CHECK FAILED');
process.exit(ok ? 0 : 1);
