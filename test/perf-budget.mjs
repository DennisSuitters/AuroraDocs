// Performance budget. The audit measured the editor's edit path after the double-sanitise fix
// (M2): ~1.3ms at 300 nodes, ~5ms at 1,500. These budgets are roughly three times those
// numbers, so a real regression fails while ordinary machine variance does not.
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUDGET = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8'));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--js-flags=--expose-gc'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
// Timings are recorded as well as capped: a ceiling cannot show a slow drift that stays under it.
const METRICS = {};
const metric = (name, value) => { METRICS[name] = value; return value; };

await p.goto(BASE + '/index.html', { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });
await p.waitForTimeout(400);

// Warm up: the first call compiles and measures paths that later calls reuse.
await p.evaluate(() => { for (let i = 0; i < 5; i++) window.auroraEditors.top.afterEdit(); });

const BUDGETS = [
  { nodes: 300, budget: 8 },
  { nodes: 1500, budget: 30 },
  { nodes: 4500, budget: 90 },
];
for (const { nodes, budget } of BUDGETS) {
  const ms = await p.evaluate((nodes) => {
    const ed = window.auroraEditors.top;
    const paragraph = '<p>Some <strong>formatted</strong> text with a <a href="https://example.com">link</a>.</p>';
    ed.editable.innerHTML = new Array(nodes).fill(paragraph).join('');
    const runs = [];
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      ed.afterEdit();
      runs.push(performance.now() - t0);
    }
    runs.sort((a, b) => a - b);
    return Math.round(runs[1] * 100) / 100; // median of three
  }, nodes);
  check(`afterEdit stays under ${budget}ms at ${nodes} paragraphs`, metric('afterEdit-' + nodes, ms) <= budget, ms + 'ms');
}

// Sanitising a large document is the other hot path (initial content, paste, save).
const sanitizeMs = await p.evaluate(() => {
  const html = new Array(2000).fill('<p>Text <em>with</em> markup and a <a href="https://example.com">link</a>.</p>').join('');
  const t0 = performance.now();
  AuroraDocs.sanitize(html, {});
  return Math.round((performance.now() - t0) * 100) / 100;
});
check('sanitizing a 2,000-paragraph document stays under 400ms', metric('sanitize-2000p', sanitizeMs) <= 400, sanitizeMs + 'ms');

// Getting the content out is the save path; it must stay linear and quick.
const htmlMs = await p.evaluate(() => {
  const t0 = performance.now();
  window.auroraEditors.top.getHTML();
  return Math.round((performance.now() - t0) * 100) / 100;
});
check('getHTML on a 4,500-paragraph document stays under 200ms', metric('getHTML-4500p', htmlMs) <= 200, htmlMs + 'ms');

// The output is what users store and serve. A verbose attribute or serializer change bloats every
// saved document while the bundle stays flat.
const output = await p.evaluate(() => {
  const ed = window.auroraEditors.top;
  const html = ed.getHTML();
  const once = AuroraDocs.sanitize(html, {});
  const twice = AuroraDocs.sanitize(once, {});
  return { html: html.length, once: once.length, twice: twice.length };
});
check('a 4,500-paragraph document serialises under ' + BUDGET.output.maxHTMLKB + ' KB',
  output.html / 1024 <= BUDGET.output.maxHTMLKB, (output.html / 1024).toFixed(1) + ' KB');
check('sanitising the output is stable and does not grow it',
  output.once <= output.html * (1 + BUDGET.output.maxGrowthPct / 100) && output.twice === output.once,
  output.html + ' -> ' + output.once + ' -> ' + output.twice + ' chars');

// Creating an editor is the page-load path. Bytes are only a proxy: a size-neutral change can add
// work at creation (bigger tables to scan, more DOM to build), so this is measured directly.
const createMs = await p.evaluate(async () => {
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;left:-9999px;top:0;width:600px';
  document.body.appendChild(host);
  try {
    const t0 = performance.now();
    const ed = await window.AuroraDocs.create(host, {});
    const ms = performance.now() - t0;
    ed.destroy();
    return Math.round(ms * 100) / 100;
  } finally {
    host.remove();
  }
});
check('creating an editor stays under 60ms', metric('create', createMs) <= 60, createMs + 'ms');

// A page of editors is the path several-editor pages pay for: one createAll() over eight hosts.
// The single-editor budget cannot see a per-instance cost that only shows up in a group, and a
// selector that re-queries or re-renders per editor shows up here first.
const multiMs = await p.evaluate(async () => {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:absolute;left:-9999px;top:0;width:600px';
  wrap.innerHTML = new Array(8).fill('<div class="pm-host" style="width:600px"><p>Text</p></div>').join('');
  document.body.appendChild(wrap);
  try {
    const t0 = performance.now();
    const editors = await window.AuroraDocs.createAll('.pm-host', {});
    const ms = performance.now() - t0;
    editors.forEach((ed) => ed.destroy());
    return { ms: Math.round(ms * 100) / 100, count: editors.length };
  } finally {
    wrap.remove();
  }
});
check('creating eight editors in one createAll() stays under 320ms',
  multiMs.count === 8 && metric('createAll-8', multiMs.ms) <= 320,
  multiMs.count + ' editors, ' + multiMs.ms + 'ms');

// createAll() exists for pages with many hosts, so eight is not the shape it is for. Thirty-two
// hosts are measured separately: a per-host cost that only appears in a group (an index scan per
// editor, a full re-render) shows up here and nowhere else.
const manyMs = await p.evaluate(async () => {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:absolute;left:-9999px;top:0;width:600px';
  wrap.innerHTML = new Array(32).fill('<div class="pm-many" style="width:600px"><p>Text</p></div>').join('');
  document.body.appendChild(wrap);
  try {
    const t0 = performance.now();
    const editors = await window.AuroraDocs.createAll('.pm-many', {});
    const ms = performance.now() - t0;
    editors.forEach((ed) => ed.destroy());
    return { ms: Math.round(ms * 100) / 100, count: editors.length };
  } finally {
    wrap.remove();
  }
});
check('creating thirty-two editors in one createAll() stays under 1400ms',
  manyMs.count === 32 && metric('createAll-32', manyMs.ms) <= 1400,
  manyMs.count + ' editors, ' + manyMs.ms + 'ms');

// Bytes and timings both missed a create() regression once: the whole toolbar was rendered three
// times per editor, which cost more than everything else init does. Counting renders is
// deterministic, so it fails on a change no timing would catch on a fast machine.
const renders = await p.evaluate(async () => {
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;left:-9999px;top:0;width:600px';
  document.body.appendChild(host);
  let calls = 0;
  const original = window.AuroraDocs.prototype._renderToolbar;
  window.AuroraDocs.prototype._renderToolbar = function () { calls++; return original.apply(this, arguments); };
  try {
    const ed = await window.AuroraDocs.create(host, {});
    const beforeDestroy = calls;
    ed.destroy();
    return { beforeDestroy, afterDestroy: calls };
  } finally {
    window.AuroraDocs.prototype._renderToolbar = original;
    host.remove();
  }
});
check('creating an editor with no plugins renders the toolbar once', renders.beforeDestroy === 1,
  renders.beforeDestroy + ' render(s)');
check('destroying an editor does not render the toolbar', renders.afterDestroy === renders.beforeDestroy,
  renders.afterDestroy + ' render(s) after destroy');

// Desktop timings hide what a low-end phone feels. A 4x CPU throttle is the standard approximation:
// the byte budget cannot see parse or init work, so this is measured directly.
const cdp = await p.context().newCDPSession(p);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const slowCreateMs = await p.evaluate(async () => {
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;left:-9999px;top:0;width:600px';
  document.body.appendChild(host);
  try {
    const t0 = performance.now();
    const ed = await window.AuroraDocs.create(host, {});
    const ms = performance.now() - t0;
    ed.destroy();
    return Math.round(ms * 100) / 100;
  } finally {
    host.remove();
  }
});
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
check('creating an editor at 4x CPU throttle stays under 200ms', metric('create-4x', slowCreateMs) <= 200, slowCreateMs + 'ms');

// Memory is the other cost a byte budget cannot see: per-instance caches and string tables can
// grow without changing the download. Chromium exposes performance.memory; other engines skip it.
const heapMB = await p.evaluate(() => (performance.memory
  ? performance.memory.usedJSHeapSize / (1024 * 1024) : null));
check('the heap with a 4,500-paragraph document stays under 512 MB', heapMB === null || heapMB <= 512,
  heapMB === null ? 'performance.memory not available in this engine' : heapMB.toFixed(1) + ' MB');

// The two configurations the README recommends: core alone, and core plus one plugin. They are
// measured on a page that loads nothing else, so a plugin's init work is attributable.
const p2 = await b.newPage();
await p2.goto(BASE + '/builder.html', { waitUntil: 'load' });
await p2.addStyleTag({ url: BASE + '/dist/auroradocs.min.css' });
await p2.addScriptTag({ url: BASE + '/dist/auroradocs.min.js' });
const cdp2 = await p2.context().newCDPSession(p2);
const measureCreate = (page, options) => page.evaluate(async (opts) => {
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;left:-9999px;top:0;width:600px';
  document.body.appendChild(host);
  try {
    const runs = [];
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      const ed = await window.AuroraDocs.create(host, opts);
      runs.push(performance.now() - t0);
      ed.destroy();
    }
    runs.sort((a, b) => a - b);
    return Math.round(runs[1] * 100) / 100;
  } finally {
    host.remove();
  }
}, options);
await cdp2.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const coreCreateMs = await measureCreate(p2, {});
await p2.addScriptTag({ url: BASE + '/dist/plugins/footnotes/aurora-footnotes.min.js' });
const onePluginMs = await measureCreate(p2, { plugins: ['footnotes'] });
await cdp2.send('Emulation.setCPUThrottlingRate', { rate: 1 });
check('core-only creation at 4x CPU throttle stays under 220ms', metric('coreCreate-4x', coreCreateMs) <= 220, coreCreateMs + 'ms');
check('core plus one plugin at 4x CPU throttle stays under 350ms', metric('onePlugin-4x', onePluginMs) <= 350, onePluginMs + 'ms');

// Lifecycle: a plugin that forgets to release listeners shows up as heap that never comes back.
const leak = await p2.evaluate(async () => {
  if (window.gc) window.gc();
  const before = performance.memory ? performance.memory.usedJSHeapSize : null;
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;left:-9999px;top:0;width:400px';
  document.body.appendChild(host);
  for (let i = 0; i < 20; i++) {
    const ed = await window.AuroraDocs.create(host, {});
    ed.destroy();
  }
  host.remove();
  await new Promise((r) => setTimeout(r, 100));
  if (window.gc) window.gc();
  const after = performance.memory ? performance.memory.usedJSHeapSize : null;
  return {
    before, after,
    instances: document.querySelectorAll('[data-aurora-instance]').length,
    growthMB: before === null ? null : (after - before) / (1024 * 1024),
  };
});
check('creating and destroying 20 editors leaves no instances', leak.instances === 0, leak.instances + ' left');
check('creating and destroying 20 editors does not leak heap', leak.growthMB === null || leak.growthMB <= 1.5,
  leak.growthMB === null ? 'performance.memory not available' : leak.growthMB.toFixed(1) + ' MB');
await p2.close();

// The playground is the real full load: the core, the stylesheet and every plugin. It does not
// publish its editor globally, so readiness is the rendered host element.
const ready = () => document.querySelector('#editor [data-aurora-instance]') !== null;
await p.addInitScript(() => {
  window.__longTasks = [];
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__longTasks.push(e.duration);
    }).observe({ entryTypes: ['longtask'] });
  } catch (e) { /* engine without long tasks */ }
});
await p.goto(BASE + '/playground.html', { waitUntil: 'load' });
await p.waitForFunction(ready, null, { timeout: 30000 });
const pluginCount = await p.evaluate(async () => {
  const manifest = await (await fetch('/plugins/manifest.json')).json();
  const names = (manifest.plugins || []).map((p) => p.name);
  return names.filter((n) => window.AuroraDocs.getPlugin(n)).length;
});
// The playground loads every plugin script but starts the ones its own page names.
const playgroundPlugins = [...new Set((fs.readFileSync(path.join(ROOT, 'playground.html'), 'utf8')
  .match(/plugins\/[\w-]+\/aurora-[\w-]+\.min\.js/g) || []))]
  .map((f) => f.split('/')[1]).filter((n) => n !== 'markdown-core');
check('the playground initialises its plugin set', pluginCount === playgroundPlugins.length,
  pluginCount + ' of ' + playgroundPlugins.length + ' plugins');
const tasks = await p.evaluate(() => ({ count: window.__longTasks.length, total: window.__longTasks.reduce((a, b) => a + b, 0), max: Math.max(0, ...window.__longTasks) }));
check('the playground stays under 500ms of long tasks, longest 250ms',
  tasks.total <= 500 && tasks.max <= 250, tasks.count + ' tasks, ' + Math.round(tasks.total) + 'ms total');

await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await p.goto(BASE + '/playground.html', { waitUntil: 'load' });
await p.waitForFunction(ready, null, { timeout: 60000 });
const readyMs = await p.evaluate(() => performance.now());
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
check('the playground is ready within 4s at 4x CPU throttle', metric('playgroundReady-4x', Math.round(readyMs)) <= 4000, Math.round(readyMs) + 'ms');

// Transfer sizes are not measured here: they need no browser and would make this file fail for a
// reason that has nothing to do with the edit path. See test/size-budget.mjs and size-budget.json.

// Put the demo page back so nothing else in the same browser session sees the stress content.
await p.reload({ waitUntil: 'load' });

// The readings are kept so the suite can show a trend, not only a pass. The file is ignored by git
// and uploaded by CI; `npm run perf:summary` compares it, `npm run perf:write` accepts it.
const perfOut = process.env.PERF_OUT || path.join(ROOT, 'perf-latest.json');
// The runner class and core count belong in the environment: a laptop and a shared CI runner are
// not comparable even on the same Node, so the trend must never judge one against the other.
fs.writeFileSync(perfOut, JSON.stringify({
  environment: {
    class: process.env.CI ? 'ci' : 'local',
    node: process.versions.node,
    platform: process.platform + '-' + process.arch,
    cpus: os.cpus().length,
  },
  metrics: METRICS,
}, null, 2) + '\n');

console.log(ok + '/' + total + ' performance checks pass');
await b.close();
process.exit(ok === total ? 0 : 1);
