// Translation growth. German is the longest real locale the project ships and has its own menu
// check; qps.json is the pseudo-locale, where every string carries the same text plus a marker. It
// is the cheapest way to ask "does the interface still fit when the words get longer?" across all
// 275 keys instead of one menu, and it is the moment to notice a key the pseudo-locale never got.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, freshPage, settle } from './helpers/browser.mjs';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + String(detail).slice(0, 200) : ''));
};

const pageFile = path.join(ROOT, '_pseudo-locale-test.html');
fs.writeFileSync(pageFile, [
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>pseudo-locale</title>',
  '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>',
  '<div id="host" style="width:1280px"></div>',
  '<script src="/dist/auroradocs.min.js"></script>',
  '<script src="/dist/plugins/track-changes/aurora-track-changes.min.js"></script>',
  '</body></html>',
].join(''));

const browser = await launchBrowser();
const { context, page } = await freshPage(browser, { width: 1280, height: 800 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

try {
  await page.goto(BASE + '/_pseudo-locale-test.html', { waitUntil: 'load' });
  await page.evaluate(async () => {
    window.ed = await AuroraDocs.create('#host', {
      lang: 'qps', langPath: '/lang/', iconPath: '/icons/',
      toolbarMenus: true, toolbarStyle: 'text', plugins: ['track-changes'],
      initialContent: '<h1>Title</h1><p>Body text for the pseudo-locale check.</p>',
      save: { url: null }, fileManager: { url: null },
    });
  });

  const strings = await page.evaluate(() => ({
    bold: window.ed.t('bold'),
    insert: window.ed.t('insertMenu'),
    searchTitle: window.ed.t('searchTitle'),
  }));
  check('the pseudo-locale is loaded', strings.bold !== 'Bold' && /⟦/.test(strings.bold), strings.bold);
  check('menu labels come from the pseudo-locale', /⟦/.test(strings.insert), strings.insert);

  const qps = JSON.parse(fs.readFileSync(path.join(ROOT, 'lang', 'qps.json'), 'utf8'));
  const en = JSON.parse(fs.readFileSync(path.join(ROOT, 'lang', 'en.json'), 'utf8'));
  const missing = Object.keys(en).filter((key) => !(key in qps));
  check('every English key has a pseudo translation', missing.length === 0, missing.slice(0, 6).join(', '));
  const unchanged = Object.keys(en).filter((key) => qps[key] === en[key]);
  check('no pseudo string is left in English', unchanged.length === 0, unchanged.slice(0, 6).join(', '));

  // Overflow at three widths: the toolbar is the tightest line in the interface, and a longer
  // translation is exactly what pushes a button past the edge.
  for (const width of [1280, 1024, 768]) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate((w) => { document.getElementById('host').style.width = w + 'px'; }, width);
    await settle(page);
    const fit = await page.evaluate(() => {
      const bar = document.querySelector('.aurora-toolbar');
      const menubar = document.querySelector('.aurora-menubar');
      const visible = [...document.querySelectorAll('.aurora-btn')].filter((b) => b.offsetParent !== null);
      return {
        toolbar: bar ? { scroll: bar.scrollWidth, client: bar.clientWidth } : null,
        menubar: menubar ? { scroll: menubar.scrollWidth, client: menubar.clientWidth } : null,
        outside: visible.filter((b) => b.getBoundingClientRect().right > window.innerWidth + 1).length,
        buttons: visible.length,
      };
    });
    check('the toolbar fits at ' + width + 'px',
      !!fit.toolbar && fit.toolbar.scroll <= fit.toolbar.client + 1,
      JSON.stringify(fit.toolbar));
    check('no toolbar button is pushed off-screen at ' + width + 'px',
      fit.outside === 0 && fit.buttons > 10, fit.outside + ' of ' + fit.buttons + ' outside');
  }

  // The menus are where the longest strings live (hints, labels). Open each one and keep its panel
  // inside the viewport at the narrow width.
  await page.setViewportSize({ width: 768, height: 800 });
  await page.evaluate(() => { document.getElementById('host').style.width = '768px'; });
  await settle(page);
  const menuResults = [];
  const menuCount = await page.locator('.aurora-menubtn').count();
  for (let i = 0; i < menuCount; i++) {
    await page.locator('.aurora-menubtn').nth(i).click();
    await page.waitForTimeout(120);
    const box = await page.evaluate(() => {
      const panel = document.querySelector('.aurora-popover');
      if (!panel) return null;
      const r = panel.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: window.innerWidth };
    });
    menuResults.push(box);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(60);
  }
  check('every text menu opens a panel', menuResults.length >= 4 && menuResults.every(Boolean), String(menuResults.length));
  check('every menu panel stays inside the viewport at 768px',
    menuResults.every((r) => r && r.left >= -1 && r.right <= r.vw + 1),
    JSON.stringify(menuResults.map((r) => r && Math.round(r.right - r.vw))));

  // The ribbon is the other layout with long labels; its tab bar must not scroll sideways either.
  await page.evaluate(async () => {
    const host = document.createElement('div');
    host.id = 'ribbon-host';
    host.style.width = '768px';
    document.body.appendChild(host);
    window.ribbon = await AuroraDocs.create('#ribbon-host', {
      lang: 'qps', langPath: '/lang/', iconPath: '/icons/', ribbon: true, initialContent: '<p>ribbon</p>',
    });
  });
  await settle(page);
  const ribbon = await page.evaluate(() => {
    const tabs = document.querySelector('#ribbon-host .aurora-ribbon-tabs');
    const list = document.querySelector('#ribbon-host .aurora-ribbon-tablist');
    return {
      tabs: document.querySelectorAll('#ribbon-host .aurora-ribbon-tab').length,
      scroll: list ? list.scrollWidth : null,
      client: list ? list.clientWidth : null,
      tabsOverflow: tabs ? tabs.scrollWidth > tabs.clientWidth + 1 : null,
    };
  });
  check('the ribbon builds its tabs in the pseudo-locale', ribbon.tabs >= 4, String(ribbon.tabs));
  check('the ribbon tab bar fits at 768px', ribbon.tabsOverflow === false,
    JSON.stringify({ scroll: ribbon.scroll, client: ribbon.client }));

  check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
} finally {
  await context.close().catch(() => {});
  await browser.close().catch(() => {});
  try { fs.unlinkSync(pageFile); } catch (e) {}
}

console.log('\n' + ok + '/' + total + ' pseudo-locale checks pass');
process.exit(ok === total ? 0 : 1);
