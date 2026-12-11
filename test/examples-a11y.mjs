// The example pages are documentation as well as demos, so they are held to the same bar as the
// editor UI: the demo pages (a11y.html, a11y-statement.html) promise it, and a reader who cannot
// use an example cannot learn from it.
//
// Two parts:
//
// 1. Images. Every <img> in examples/*.html carries `alt`, including the markup inside a page's
//    script strings, because that markup ends up in an editor and then on a page. An empty alt is
//    allowed: it is how a decoration is hidden from a screen reader, and it must be deliberate.
//
// 2. axe. Every example page is loaded and scanned with the wcag2a and wcag2aa rule sets, the same
//    ones test/a11y-dialogs.mjs uses for a dialog. Serious and critical violations fail; a page
//    whose own Content-Security-Policy blocks the injected script is scanned through the
//    debugger's evaluation instead, which the policy does not cover.
//
//   node test/examples-a11y.mjs
//
// Needs the static server (AD_BASE, as run-all.sh provides) and Chromium (CHROME).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXAMPLES = path.join(ROOT, 'examples');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const AXE = path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js');

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const pages = fs.readdirSync(EXAMPLES).filter((file) => file.endsWith('.html')).sort();

/* ---------- 1. every image has an alt ---------- */

const missingAlt = [];
for (const page of pages) {
  const html = fs.readFileSync(path.join(EXAMPLES, page), 'utf8');
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    if (!/\balt\s*=/.test(m[0])) missingAlt.push(page + ': ' + m[0].slice(0, 80));
  }
}
check('every image in examples/ has an alt attribute', missingAlt.length === 0, missingAlt.slice(0, 5).join('\n'));

/* ---------- 2. axe on every page ---------- */

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const axeSource = fs.readFileSync(AXE, 'utf8');
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));

/** axe is injected normally; a page whose CSP refuses the tag is given it through evaluate. */
async function ensureAxe() {
  if (await page.evaluate(() => !!window.axe)) return true;
  try {
    await page.addScriptTag({ content: axeSource });
  } catch {
    try {
      await page.evaluate(axeSource);
    } catch {
      return false;
    }
  }
  return page.evaluate(() => !!window.axe);
}

const failures = [];
const unscanned = [];
for (const name of pages) {
  await page.goto(BASE + '/examples/' + name, { waitUntil: 'load' });
  // Demo pages build their editors asynchronously; a short settle keeps axe off a half-built DOM.
  await page.waitForTimeout(700);
  if (!(await ensureAxe())) {
    unscanned.push(name);
    continue;
  }
  const result = await page.evaluate(async () => {
    const res = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } });
    return res.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
  });
  const serious = result.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  check('examples/' + name + ' has no serious or critical axe violations', serious.length === 0,
    serious.map((v) => v.id + '×' + v.nodes).join(', '));
  if (serious.length) failures.push(name);

  // A ticked task is a state no static scan reaches. Click a visible unticked box, then scan again,
  // so a strike-through or a state change cannot hide an unnamed control behind the first click. A
  // generic box, not the checklist class, covers any demo that shows state this way.
  const boxes = page.locator('input[type="checkbox"]:not(:checked):visible');
  if (await boxes.count()) {
    await boxes.first().click();
    await page.waitForTimeout(100);
    const after = await page.evaluate(async () => {
      const res = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } });
      return res.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
    });
    const afterSerious = after.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    check('examples/' + name + ' has no serious axe violations after a tick', afterSerious.length === 0,
      afterSerious.map((v) => v.id + '×' + v.nodes).join(', '));
    if (afterSerious.length) failures.push(name + ' (after a tick)');
  }
}
check('every example page could be scanned', unscanned.length === 0, unscanned.join(', '));
check('the example pages raise no script errors', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));

console.log(ok + '/' + total + ' example accessibility checks pass (' + pages.length + ' pages)');
await browser.close();
process.exit(ok === total ? 0 : 1);
