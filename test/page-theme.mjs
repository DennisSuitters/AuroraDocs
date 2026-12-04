// AuroraDocs page theme: data-theme on <body> (empty = light), theme: 'auto' follows it
// live, an explicit theme does not, and hc is a built-in editor theme.
// Run from test/run-all.sh, which serves the project on port 8765.
import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const URL = `${BASE}/index.html`;
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x = '') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  ' + x : '')); };

await p.goto(URL, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });
await p.evaluate(async () => {
  const host = document.createElement('div'); host.id = 'probe-theme'; document.body.appendChild(host);
  window.__probeAuto = await AuroraDocs.create(host, { plugins: [], theme: 'auto' });
  const host2 = document.createElement('div'); host2.id = 'probe-fixed'; document.body.appendChild(host2);
  window.__probeFixed = await AuroraDocs.create(host2, { plugins: [], theme: 'dark' });
});
const edClass = ed => ed.root.classList.contains('aurora-theme-dark') ? 'dark'
  : ed.root.classList.contains('aurora-theme-hc') ? 'hc'
  : ed.root.classList.contains('aurora-theme-custom') ? 'custom' : 'light';

// 1. An empty data-theme is the light default.
const initial = await p.evaluate(() => ({ body: document.body.getAttribute('data-theme'), auto: AuroraDocs.prototype.themeName.call(window.__probeAuto), page: AuroraDocs.pageTheme() }));
note('an empty data-theme is light', initial.body === '' && initial.auto === 'light' && initial.page === 'light', JSON.stringify(initial));

// 2. theme: 'auto' follows the page live (no manual setTheme call).
for (const [value, want] of [['dark', 'dark'], ['hc', 'hc'], ['bogus', 'light'], ['', 'light']]) {
  const got = await p.evaluate(v => {
    document.body.setAttribute('data-theme', v);
    return new Promise(res => setTimeout(res, 100)).then(() => AuroraDocs.prototype.themeName.call(window.__probeAuto));
  }, value);
  note(`data-theme="${value}" -> ${want}`, got === want, got);
}

// 3. An explicit theme does not follow the page.
const fixed = await p.evaluate(async () => {
  document.body.setAttribute('data-theme', 'hc');
  await new Promise(r => setTimeout(r, 100));
  const t = AuroraDocs.prototype.themeName.call(window.__probeFixed);
  document.body.setAttribute('data-theme', '');
  return t;
});
note("theme: 'dark' stays dark while the page changes", fixed === 'dark', fixed);

// 4. setTheme('auto') opts an editor back in, picking up the current page theme.
const opted = await p.evaluate(async () => {
  document.body.setAttribute('data-theme', 'dark');
  await new Promise(r => setTimeout(r, 100));
  window.__probeFixed.setTheme('auto');
  await new Promise(r => setTimeout(r, 100));
  const followed = AuroraDocs.prototype.themeName.call(window.__probeFixed);
  window.__probeFixed.setTheme('light');   // opt out again: the page changes must stop applying
  document.body.setAttribute('data-theme', 'hc');
  await new Promise(r => setTimeout(r, 100));
  const afterOverride = AuroraDocs.prototype.themeName.call(window.__probeFixed);
  document.body.setAttribute('data-theme', '');
  return { followed, afterOverride, stored: window.__probeFixed.options.theme };
});
note("setTheme('auto') follows the page again", opted.followed === 'dark', JSON.stringify(opted));
note('a later setTheme() opts out of following', opted.afterOverride === 'light' && opted.stored === 'light', JSON.stringify(opted));

// 5. Dialogs and popovers carry the hc theme class. On this page AuroraBox hosts the
//    dialog, so the editor's dialog shell is the div inside dialog.aurorabox.
await p.evaluate(() => { window.__probeAuto.setTheme('hc'); window.__probeAuto.openModal('link', {}); });
await p.waitForSelector('.aurora-dialog[data-modal="link"]', { timeout: 5000 });
const dlgTheme = await p.evaluate(() => {
  const dlg = document.querySelector('.aurora-dialog[data-modal="link"]');
  return { hc: dlg.classList.contains('aurora-theme-hc') };
});
note('a dialog in the hc editor carries aurora-theme-hc', dlgTheme.hc);
await p.evaluate(() => window.__probeAuto.closeModals());

// 6. destroy() stops following (the observer is disconnected).
const destroyed = await p.evaluate(async () => {
  window.__probeAuto.destroy();
  document.body.setAttribute('data-theme', 'dark');
  await new Promise(r => setTimeout(r, 100));
  const obs = window.__probeAuto._pageThemeObserver;
  document.body.setAttribute('data-theme', '');
  return { observerGone: obs === null };
});
note('destroy() disconnects the page-theme observer', destroyed.observerGone);

// 7. The demo toggle button cycles light -> dark -> hc -> light.
const cycle = [];
for (let i = 0; i < 3; i++) {
  await p.click('#theme-toggle');
  await p.waitForTimeout(80);
  cycle.push(await p.evaluate(() => document.body.getAttribute('data-theme')));
}
note('the theme toggle cycles dark, hc, light', JSON.stringify(cycle) === JSON.stringify(['dark', 'hc', '']), JSON.stringify(cycle));

note('no page errors', errs.length === 0, errs.join(' | '));
await b.close();
process.exit(ok ? 0 : 1);
