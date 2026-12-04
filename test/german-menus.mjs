// German locale: the four grouped toolbar menus open with German items, with no raw translation keys and no page errors.
// Uses a temporary page built from the demo's own script list (without the demo-only script), removed at the end.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, unlinkSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const base = process.env.AD_BASE || process.env.AURORA_BASE || 'http://127.0.0.1:8765';
const page = join(root, 'examples', '_german-menus.html');
const demo = readFileSync(join(root, 'index.html'), 'utf8');
// Core modules and plugin scripts, in the demo page's order. Plugins live in plugins/ since
// the move out of js/; leaving them out would test an editor with no plugin commands at all.
const scripts = [...demo.matchAll(/<script src="((?:js|plugins)\/[^"]+)"><\/script>/g)].map(m => m[1]).filter(s => !/aurora-demo\.js$/.test(s));
const plugins = "['mention','class-menu','spreadsheet-paste','office-paste','templates','snippets','track-changes','map','example','theme-select','code-lang','cell-style','toc','revisions','comments','limit','markdown','spellcheck','slash','google-fonts','blocks','seo','link-suggest','footnotes','link-check','a11y-check','direction']";
writeFileSync(page, `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>German menus</title>
<link rel="stylesheet" href="../css/auroradocs.css">
${scripts.map(s => `<script src="../${s}"></script>`).join('\n')}
</head><body><main><div id="ed"></div></main>
<script>
AuroraDocs.create('#ed', { lang: 'de', langPath: '../lang/', iconPath: '../icons/', placement: 'top', theme: 'light', plugins: ${plugins}, toolbarMenus: true, toolbarStyle: 'text', initialContent: '<p>Hallo</p>', limit: { mode: 'characters', max: 4000 }, seo: { warnH1: true } }).then(function (ed) { window.ed = ed; document.body.dataset.ready = '1'; });
</script></body></html>`);
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (detail ? '  ' + detail : '')); };
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(base + '/examples/_german-menus.html', { waitUntil: 'load' });
  await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 20000 });
  await p.waitForTimeout(400);
  const expected = { insertMenu: 'Einfügen', reviewMenu: 'Überprüfen', viewMenu: 'Ansicht', moreMenu: 'Mehr' };
  const minItems = { insertMenu: 10, reviewMenu: 5, viewMenu: 3, moreMenu: 5 };
  for (const cmd of Object.keys(expected)) {
    await p.keyboard.press('Escape'); await p.waitForTimeout(80);
    const btn = p.locator(`.aurora-toolbar button[data-cmd="${cmd}"]`).first();
    const label = (await btn.textContent().catch(() => '') || '').trim();
    check(`${cmd} button is German (${expected[cmd]})`, label.includes(expected[cmd]), `"${label}"`);
    await btn.click().catch(() => {});
    await p.waitForTimeout(250);
    const items = await p.evaluate(() => {
      const pop = document.querySelector('.aurora-popover');
      if (!pop) return null;
      return [...pop.querySelectorAll('button, [role="menuitem"], [role="option"], [role="radio"]')].map(e => (e.textContent || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    });
    check(`${cmd} opens with at least ${minItems[cmd]} items`, !!items && items.length >= minItems[cmd], items ? `${items.length} items` : 'no panel');
    const raw = (items || []).filter(t => /^[a-z]+(\.[a-z]+)+$|^[a-z]+[A-Z][a-zA-Z]*$/.test(t));
    check(`${cmd} has no raw translation keys`, raw.length === 0, raw.length ? JSON.stringify(raw) : '');
  }
  check('no page errors in the German editor', errors.length === 0, errors.join(' | '));
  await p.close();
} finally {
  await b.close();
  if (existsSync(page)) unlinkSync(page);
}
const ok = results.every(Boolean);
console.log(ok ? 'GERMAN MENUS CHECK PASSED (' + results.length + ')' : 'GERMAN MENUS CHECK FAILED');
process.exit(ok ? 0 : 1);
