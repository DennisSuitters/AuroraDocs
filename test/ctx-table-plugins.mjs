// Table cell menus must not offer entries from plugins that do not apply to tables.
// The example plugin's "Insert a greeting" was offered on cells and headers; text must keep it.
import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = []; p.on('pageerror', e => errors.push(e.message));
const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + '  ' + (detail === undefined ? '' : JSON.stringify(detail))); };

await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });
await p.evaluate(() => window.auroraEditors.top.setHTML('<p>Intro text.</p><table><thead><tr><th>Name</th><th>Qty</th></tr></thead><tbody><tr><td>Pen</td><td>2</td></tr></tbody></table>'));
await p.waitForTimeout(400);

const items = async (sel) => {
  await p.locator(sel).first().scrollIntoViewIfNeeded();
  await p.click(sel, { button: 'right' });
  await p.waitForTimeout(250);
  const out = await p.evaluate(() => [...document.querySelectorAll('.aurora-contextmenu button, .aurora-contextmenu [role="menuitem"]')].map(x => x.textContent.trim()).filter(Boolean));
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  return out;
};
const hasExample = (list) => list.some(t => /greeting|example/i.test(t));

const cell = await items('.aurora-editable table tbody td');
const head = await items('.aurora-editable table th');
const text = await items('.aurora-editable p');
check('table cell menu has no example-plugin entry', !hasExample(cell), cell.filter(t => /greeting|example/i.test(t)));
check('table header menu has no example-plugin entry', !hasExample(head), head.filter(t => /greeting|example/i.test(t)));
check('table cell menu still has its table items', cell.some(t => /row/i.test(t)) && cell.includes('Delete table'), { count: cell.length });

// Table editing commands are contextual: the right-click menu and the Table ribbon tab show them,
// the flat toolbar does not.
const toolbarTable = await p.evaluate(() => {
  const commands = window.auroraEditors.top.commands;
  return [...document.querySelectorAll('.aurora-toolbar [data-cmd]')]
    .map((b) => b.getAttribute('data-cmd'))
    .filter((name) => {
      const command = commands.get(name);
      return command && command.contextual === 'table';
    });
});
check('the flat toolbar has no table commands', toolbarTable.length === 0, toolbarTable);
check('text menu still has the example-plugin entry', hasExample(text), text.filter(t => /greeting|example/i.test(t)));
check('no page errors', errors.length === 0, errors);
await b.close();
const failed = results.filter(x => !x).length;
console.log(failed ? 'TABLE CONTEXT MENU CHECK FAILED' : 'TABLE CONTEXT MENU CHECK PASSED (' + results.length + ' checks)');
process.exit(failed ? 1 : 0);
