// Follow-up features: KeyTips, ribbon customizer, auto-minimize, outline, offline drafts,
// print preview and the React adapter contract.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const pageFile = path.join(ROOT, '_followups-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>followups</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="host"><h1>First</h1><h2>Second</h2><p>Body</p></div>
<script src="/js/auroradocs.js"></script><script src="/js/aurora-format.js"></script><script src="/js/aurora-sanitize.js"></script><script src="/js/aurora-tables.js"></script><script src="/js/aurora-col-resize.js"></script><script src="/js/aurora-ui.js"></script><script src="/js/aurora-modals.js"></script><script src="/js/aurora-commands.js"></script><script src="/js/aurora-extras.js"></script>
<script src="/plugins/outline/aurora-outline.js"></script><script src="/plugins/offline/aurora-offline.js"></script><script src="/plugins/docx/aurora-docx.js"></script>
<script>
window.ready = AuroraDocs.create('#host', { id: 'followups', ribbon: true, persistUI: true, plugins: ['outline', 'offline', 'docx'], iconPath: '/icons/', langPath: '/lang/' }).then(function (ed) {
  window.ed = ed; window.readyEd = true; return ed;
});
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1100, height: 800 } });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_followups-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.readyEd, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  // Alt reveals KeyTips on tabs; typing a tab's letter switches to it.
  const tips = await p.evaluate(async () => {
    window.ed.editable.focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', bubbles: true }));
    await new Promise((r) => setTimeout(r, 30));
    const badges = Array.from(document.querySelectorAll('#host .aurora-ribbon-tab .aurora-keytip')).map((x) => x.textContent);
    const insert = Array.from(document.querySelectorAll('#host .aurora-ribbon-tab')).find((t) => t.textContent.replace(/\s/g, '').startsWith('Insert'));
    const key = insert && insert.querySelector('.aurora-keytip')?.textContent;
    if (key) document.dispatchEvent(new KeyboardEvent('keydown', { key: key.toLowerCase(), bubbles: true }));
    await new Promise((r) => setTimeout(r, 30));
    return { badges: badges.length, key, selected: document.querySelector('#host .aurora-ribbon-tab[aria-selected="true"]')?.textContent };
  });
  check('KeyTips appear and a tab letter switches tabs', tips.badges >= 3 && tips.selected && tips.selected.startsWith('Insert'), JSON.stringify(tips));

  // Customize: add Bold to Quick Access and hide the View tab.
  const custom = await p.evaluate(async () => {
    document.querySelector('#host .aurora-ribbon-customize').click();
    await new Promise((r) => setTimeout(r, 50));
    const dlg = document.querySelector('#host .aurora-dialog') || document.querySelector('.aurora-dialog');
    if (!dlg) return { open: false };
    const add = dlg.querySelector('.aurora-custom-add');
    add.value = 'bold'; add.dispatchEvent(new Event('change', { bubbles: true }));
    const checks = Array.from(dlg.querySelectorAll('.aurora-custom-check'));
    const view = checks.find((c) => /View/.test(c.textContent));
    if (view) { const cb = view.querySelector('input'); cb.checked = false; cb.dispatchEvent(new Event('change', { bubbles: true })); }
    Array.from(dlg.querySelectorAll('button')).find((x) => /Apply/.test(x.textContent)).click();
    await new Promise((r) => setTimeout(r, 50));
    return {
      open: true,
      qat: Array.from(document.querySelectorAll('#host .aurora-ribbon-qat [data-cmd]')).map((x) => x.dataset.cmd),
      tabs: Array.from(document.querySelectorAll('#host .aurora-ribbon-tab')).map((x) => x.textContent),
      state: window.ed.getUIState()
    };
  });
  check('the ribbon customizer edits Quick Access and visible tabs', custom.open && custom.qat.includes('bold') && !custom.tabs.some((t) => /View/.test(t)) && custom.state.quickAccess.includes('bold'), JSON.stringify(custom));

  const outline = await p.evaluate(async () => {
    const api = window.ed.getPlugin('outline');
    api.open();
    await new Promise((r) => setTimeout(r, 50));
    const names = api.headings();
    const items = document.querySelectorAll('#host .aurora-outline-item');
    items[1]?.click();
    const panel = document.querySelector('#host .aurora-outline');
    const open = panel && !panel.hidden;
    const panel2 = document.querySelector('#host .aurora-outline');
    const before = Object.keys(api), fn = typeof api.close;
    let err = null; try { api.close(); } catch (e) { err = e.message; }
    return { names, count: items.length, open, panels: document.querySelectorAll('#host .aurora-outline').length, closed: panel2.hidden, attr: panel2.hasAttribute('hidden'), same: panel2 === panel, before, fn, err };
  });
  check('the outline lists headings, navigates and closes', outline.count === 2 && outline.names[0] === 'First' && outline.open && outline.closed, JSON.stringify(outline));

  const offline = await p.evaluate(async () => {
    const api = window.ed.getPlugin('offline');
    window.ed.setHTML('<p>Offline copy</p>');
    const saved = await api.save();
    await new Promise((r) => setTimeout(r, 100));
    const loaded = await api.load();
    await api.clear();
    return { saved, html: loaded && loaded.html, status: api.status() };
  });
  check('offline drafts save to IndexedDB and load back', offline.saved && /Offline copy/.test(offline.html), JSON.stringify(offline));

  const lazy = await p.evaluate(async () => {
    await window.ed.loadPlugins(['direction']);
    return { api: !!window.ed.getPlugin('direction'), names: Object.keys(window.ed.getPlugin('direction') || {}) };
  });
  check('loadPlugins loads a plugin on demand', lazy.api, JSON.stringify(lazy));

  const pagesBefore = ctx.pages().length;
  await p.evaluate(() => window.ed.printPreview());
  await p.waitForTimeout(250);
  const popup = ctx.pages().find((x) => x !== p);
  let preview = null;
  if (popup) {
    await popup.waitForLoadState('domcontentloaded').catch(() => {});
    preview = await popup.evaluate(() => ({ title: document.title, hasBar: !!document.querySelector('.preview-bar'), hasHeading: /Offline copy/.test(document.body.textContent) }));
    await popup.close();
  }
  check('print preview opens a page with content and a Print control', !!preview && preview.hasBar && preview.hasHeading, JSON.stringify({ pagesBefore, preview }));

  const adapter = read('adapters/react.js');
  check('a React adapter exports a hook and a controlled editor', /export function useAuroraDocs/.test(adapter) && /export const AuroraEditor/.test(adapter) && /onChange/.test(adapter));
  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} follow-up checks pass`);
process.exit(ok === total ? 0 : 1);
