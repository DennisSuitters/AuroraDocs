import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';
import fs from 'fs';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// A scratch page that loads the project's real CSS and JS, with one auto-hide editor.
const page = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="host" style="width:700px;margin:40px"></div>
<script src="/js/auroradocs.js"></script>
<script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-format.js"></script>
<script src="/js/aurora-tables.js"></script>
<script src="/js/aurora-col-resize.js"></script>
<script src="/js/aurora-ui.js"></script>
<script src="/js/aurora-modals.js"></script>
<script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script>
  window.ready = AuroraDocs.create(document.getElementById('host'), { autoHideToolbar: true, initialContent: '<p>Hello</p>' })
    .then(function (ed) { window.ed = ed; });
</script></body></html>`;
fs.writeFileSync(root + '/_autohide-test.html', page);

try { await run(); } finally { try { fs.unlinkSync(root + '/_autohide-test.html'); } catch (e) {} }
async function run() {
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
p.on('pageerror', e => errors.push(e.message));
await p.route('**/css/auroradocs.css', r => r.continue());
await p.goto(`${BASE}/_autohide-test.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.ed, null, { timeout: 15000 });
// Move the mouse away so hover does not hold the bar open.
await p.mouse.move(5, 5);
await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
await p.waitForTimeout(300);

const height = () => p.evaluate(() => document.querySelector('.aurora-toolbar').getBoundingClientRect().height);
const visibleButtons = () => p.evaluate(() => [...document.querySelectorAll('.aurora-toolbar button')].filter(b => getComputedStyle(b).display !== 'none').length);
const collapsedHeight = await height();
const collapsedButtons = await visibleButtons();

// Focus the editor: the bar should show.
await p.click('.aurora-editable');
await p.waitForTimeout(300);
const focusedHeight = await height();
const focusedButtons = await visibleButtons();

// Pin: click the pin, then move away and blur. The bar should stay open.
await p.click('.aurora-tb-pin');
await p.mouse.move(5, 5);
await p.evaluate(() => document.activeElement.blur());
await p.waitForTimeout(300);
const pinnedHeight = await height();
const pinnedPressed = await p.getAttribute('.aurora-tb-pin', 'aria-pressed');

// Unpin: it should collapse again once blurred.
await p.click('.aurora-tb-pin');
await p.evaluate(() => document.activeElement.blur());
await p.mouse.move(5, 5);
await p.waitForTimeout(300);
const unpinnedHeight = await height();

console.log(JSON.stringify({ collapsedHeight, collapsedButtons, focusedHeight, focusedButtons, pinnedHeight, pinnedPressed, unpinnedHeight }));
console.log('pageErrors:', errors.length ? errors.join(' | ') : 'none');
await b.close();
}
