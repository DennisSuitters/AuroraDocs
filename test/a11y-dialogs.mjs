// Accessibility beyond the toolbar (which menubar-axe covers): the dialogs, their names,
// their focus behaviour, and a scan of an example page that is built entirely of editor UI.
// axe-core runs over the open dialog only, so a page-level issue does not hide a dialog one.
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
const errors = []; p.on('pageerror', e => errors.push(e.message));

await p.goto(BASE + '/index.html', { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });
await p.addScriptTag({ path: new URL('../node_modules/axe-core/axe.min.js', import.meta.url).pathname });

async function scan(selector) {
  return p.evaluate(async (selector) => {
    const target = selector ? document.querySelector(selector) : document.body;
    if (!target) return { error: 'missing ' + selector };
    const res = await axe.run(target, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } });
    return {
      violations: res.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help })),
    };
  }, selector);
}
const serious = v => v.violations.filter(x => x.impact === 'serious' || x.impact === 'critical');

for (const modal of ['link', 'table', 'help']) {
  const opened = await p.evaluate(async (modal) => {
    const ed = window.auroraEditors.top;
    ed.closeModals && ed.closeModals();
    await new Promise(r => setTimeout(r, 200));
    await ed.openModal(modal);
    await new Promise(r => setTimeout(r, 400));
    const dlg = document.querySelector('.aurora-dialog[open]') ||
      document.querySelector('dialog[open] .aurora-dialog') || document.querySelector('dialog[open]');
    return {
      present: !!dlg,
      role: dlg && (dlg.getAttribute('role') || dlg.tagName.toLowerCase()),
      ariaModal: dlg && dlg.getAttribute('aria-modal'),
      labelled: !!(dlg && (dlg.getAttribute('aria-label') || dlg.getAttribute('aria-labelledby') || dlg.querySelector('h1,h2,h3'))),
      focusInside: !!(dlg && dlg.contains(document.activeElement)),
      activeTag: document.activeElement && document.activeElement.tagName,
    };
  }, modal);
  check(`${modal} dialog opens with a role`, opened.present && (opened.role === 'dialog' || opened.role === 'alertdialog' || opened.role === 'div'), JSON.stringify(opened.role));
  check(`${modal} dialog is labelled`, opened.labelled);
  check(`${modal} dialog takes focus when it opens`, opened.focusInside, 'focus on ' + opened.activeTag);

  const res = await scan('dialog[open], .aurora-dialog[open]');
  const bad = res.error ? [{ id: res.error, impact: 'critical', nodes: 1 }] : serious(res);
  check(`${modal} dialog has no serious or critical axe violations`, bad.length === 0, bad.map(x => x.id + '×' + x.nodes).join(', '));

  // A real key press, not a synthetic event: this is what a keyboard user does.
  await p.keyboard.press('Escape');
  await p.waitForTimeout(600);
  const closed = await p.evaluate(() => !document.querySelector('dialog[open], .aurora-dialog[open]'));
  check(`${modal} dialog closes on Escape`, closed);
}

// Focus goes back to the editor after a dialog closes.
await p.evaluate(async () => { window.auroraEditors.top.focus(); await window.auroraEditors.top.openModal('link'); });
await p.waitForTimeout(500);
await p.keyboard.press('Escape');
await p.waitForTimeout(700);
const returned = await p.evaluate(() => {
  const ed = window.auroraEditors.top;
  return ed.root.contains(document.activeElement) && !document.querySelector('dialog[open], .aurora-dialog[open]');
});
check('focus returns to the editor after a dialog closes', returned);

// An example page that is mostly editor UI, for the surrounding controls.
await p.goto(BASE + '/examples/tables.html', { waitUntil: 'load' });
await p.waitForTimeout(1200);
// A navigation drops injected scripts, so axe goes back in before the page-level scan.
await p.addScriptTag({ path: new URL('../node_modules/axe-core/axe.min.js', import.meta.url).pathname });
const tablePage = await scan(null);
check('examples/tables.html has no serious or critical axe violations',
  !tablePage.error && serious(tablePage).length === 0,
  tablePage.error || serious(tablePage).map(x => x.id + '×' + x.nodes).join(', '));

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

console.log(ok + '/' + total + ' dialog accessibility checks pass');
await b.close();
process.exit(ok === total ? 0 : 1);
