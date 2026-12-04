// Plugin contract: every plugin in the manifest registers itself, resolves through
// AuroraDocs.getPlugin, and leaves no state behind when the editor is destroyed or a second
// editor is created beside it. Manifest shape and load order are plugin-manifest.mjs's job.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/manifest.json'), 'utf8'));
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const plugins = manifest.plugins;
const ids = plugins.map((p) => p.name);

// Load the real files in manifest order, exactly as a page embedding all plugins would.
const tags = manifest.modules.map((m) => `<script src="/plugins/${m.file}"></script>`)
  .concat(plugins.map((p) => `<script src="/plugins/${p.file}"></script>`))
  .join('\n');
const pageFile = path.join(ROOT, '_plugin-contract-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>plugins</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="a"></div><div id="b"></div>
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
${tags}
<script>
window.pluginIds = ${JSON.stringify(ids)};
window.ready = Promise.all([
  AuroraDocs.create('#a', { id: 'contract-a', iconPath: '/icons/', langPath: '/lang/', plugins: window.pluginIds }),
  AuroraDocs.create('#b', { id: 'contract-b', iconPath: '/icons/', langPath: '/lang/', plugins: window.pluginIds })
]).then(function (eds) { window.eds = eds; return true; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_plugin-contract-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
  await p.evaluate(() => window.ready);
  await p.waitForTimeout(300);

  const result = await p.evaluate((ids) => {
    const missingReg = ids.filter((id) => !AuroraDocs.getPlugin(id));
    const missingApi = ids.filter((id) => !window.eds[0].getPlugin(id));
    const shared = ids.filter((id) => {
      const one = window.eds[0].getPlugin(id), two = window.eds[1].getPlugin(id);
      return one && two && one === two;
    });
    const commandIds = Array.from((window.eds[0].commands && window.eds[0].commands.keys) ? window.eds[0].commands.keys() : []);
    const rootTabsA = window.eds[0].root.querySelectorAll('.aurora-btn').length;
    const rootTabsB = window.eds[1].root.querySelectorAll('.aurora-btn').length;
    const apiMissing = ids.filter((id) => {
      const api = window.eds[0].getPlugin(id);
      return api && typeof api === 'object' && !Object.keys(api).length;
    });
    window.eds[0].destroy();
    window.eds[1].destroy();
    return { missingReg, missingApi, shared, commandIds, uniqueCommands: new Set(commandIds).size === commandIds.length,
      buttons: [rootTabsA, rootTabsB], apiMissing, editorsLeft: document.querySelectorAll('.aurora').length };
  }, ids);

  check('every plugin is registered on AuroraDocs', result.missingReg.length === 0, result.missingReg.join(','));
  check('every plugin resolvable through getPlugin on the editor', result.missingApi.length === 0, result.missingApi.join(','));
  check('two editors get their own plugin instances', result.shared.length === 0, result.shared.join(','));
  check('plugins expose an interface object', result.apiMissing.length === 0, result.apiMissing.join(','));
  check('commands register under unique ids', result.commandIds.length > 50 && result.uniqueCommands, result.commandIds.join(','));
  check('both editors build their own chrome', result.buttons.every((n) => n > 10), JSON.stringify(result.buttons));
  check('destroy removes both editors and their panels', result.editorsLeft === 0, String(result.editorsLeft));
  check('no page errors', errs.length === 0, errs.slice(0, 3).join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} plugin contract checks pass`);
process.exit(ok === total ? 0 : 1);
