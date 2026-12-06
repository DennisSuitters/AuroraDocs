// What the browser actually fetches at startup, and what it defers until a feature is used.
// pagePayload counts references in the HTML; this counts requests, so an eager import or a
// dynamically loaded feature that runs too early is visible.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8')).runtime || {};
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage();
const requests = [];
p.on('request', (r) => requests.push(r.url()));
await p.goto(BASE + '/playground.html', { waitUntil: 'load' });
await p.waitForFunction(() => document.querySelector('#editor [data-aurora-instance]') !== null, null, { timeout: 20000 });
await p.waitForTimeout(400);

const paths = requests.map((u) => new URL(u).pathname);
const startup = [...paths];
check('startup stays inside its request budget', startup.length <= budget.startupMaxRequests,
  startup.length + ' of ' + budget.startupMaxRequests);
// Icons are demand-loaded through the generated sprite: start-up fetches that one file, falls back
// to a file only for an icon the sprite does not carry (a plugin's own icon), and never touches the
// contextual table set.
const startupIcons = startup.filter((u) => /\/icons\/[^/]+\.svg$/.test(u));
const spriteFetches = startupIcons.filter((u) => /\/icons\/sprite\.svg$/.test(u));
const iconFiles = startupIcons.filter((u) => !/\/icons\/sprite\.svg$/.test(u));
check('startup fetches the icon sprite at most once', spriteFetches.length <= 1, spriteFetches.join(', '));
check('startup falls back to at most two icon files', iconFiles.length <= 2, iconFiles.join(', '));
check('startup fetches no contextual table icon', startupIcons.every((u) => !/\/icons\/table-[a-z-]+\.svg$/.test(u)),
  startupIcons.filter((u) => /\/table-/.test(u)).join(', '));
check('startup fetches only the icons a drawn control needs', startupIcons.length <= budget.startupMaxIconRequests,
  startupIcons.length + ' of ' + budget.startupMaxIconRequests);
const forbidden = (budget.forbiddenStartup || []).filter((f) => paths.some((u) => u.endsWith('/' + f)));
check('no feature-only asset is fetched at startup', forbidden.length === 0, forbidden.join(', '));
check('startup makes no third-party request', requests.every((u) => u.startsWith(BASE) || u.startsWith('data:')),
  requests.filter((u) => !u.startsWith(BASE)).slice(0, 3).join(', '));
check('startup fetches no source map', paths.every((u) => !u.endsWith('.map')));

// The template index is a genuine on-demand load: opening the picker must be what fetches it.
check('the template index is not fetched at startup', paths.every((u) => !u.endsWith('/plugins/templates/content/index.json')));
const before = paths.length;
const lazy = p.waitForRequest((r) => r.url().endsWith('/plugins/templates/content/index.json'), { timeout: 8000 })
  .then(() => true).catch(() => false);
await p.evaluate(async () => {
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;left:-9999px;top:0;width:400px';
  document.body.appendChild(host);
  const ed = await window.AuroraDocs.create(host, {
    langPath: 'lang/',
    plugins: ['templates'],
    pluginOptions: { templates: { index: 'plugins/templates/content/index.json' } },
  });
  window.__lazyEditor = ed;
  await ed.getPlugin('templates').list();
});
check('a feature-triggered request happens only when the feature is used', await lazy
  && requests.slice(before).some((u) => u.endsWith('/plugins/templates/content/index.json')));
await p.evaluate(() => { window.__lazyEditor.destroy(); });

await b.close();
console.log(ok + '/' + total + ' lazy-load checks pass');
process.exit(ok === total ? 0 : 1);
