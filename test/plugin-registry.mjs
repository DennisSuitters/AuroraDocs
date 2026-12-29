// The manifest is what the builder, the docs and the installer trust. Every plugin it lists must
// actually register under that name when its minified file loads, or a page that follows the
// manifest silently loses a feature. Modules must publish the global the plugins expect.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins', 'manifest.json'), 'utf8'));
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.goto(BASE + '/builder.html', { waitUntil: 'load' });
await p.addScriptTag({ url: BASE + '/dist/auroradocs.min.js' });

for (const mod of manifest.modules) {
  await p.addScriptTag({ url: BASE + '/dist/plugins/' + mod.file.replace(/\.js$/, '.min.js') });
}
for (const plugin of manifest.plugins) {
  await p.addScriptTag({ url: BASE + '/dist/plugins/' + plugin.file.replace(/\.js$/, '.min.js') });
}

const registered = await p.evaluate((plugins) => plugins.filter((name) => !window.AuroraDocs.getPlugin(name)).map((p) => p), manifest.plugins.map((x) => x.name));
check('every manifest plugin registers under its name', registered.length === 0, registered.join(', '));
const missingFiles = manifest.plugins.filter((plugin) =>
  !fs.existsSync(path.join(ROOT, 'dist', 'plugins', plugin.file.replace(/\.js$/, '.min.js'))));
check('every manifest plugin has a minified file', missingFiles.length === 0, missingFiles.map((p) => p.file).join(', '));

for (const mod of manifest.modules) {
  const present = await p.evaluate((name) => typeof window[name] !== 'undefined', mod.global);
  check('module ' + mod.name + ' publishes ' + mod.global, present);
}

const moduleNames = manifest.modules.map((m) => m.name);
const badRequires = manifest.plugins.flatMap((plugin) => (plugin.requires || [])
  .filter((r) => !moduleNames.includes(r)).map((r) => plugin.name + ' requires missing ' + r));
check('every declared dependency names a manifest module', badRequires.length === 0, badRequires.join(', '));

await b.close();
console.log(ok + '/' + total + ' plugin registry checks pass');
process.exit(ok === total ? 0 : 1);
