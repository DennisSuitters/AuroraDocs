// The style check can apply the STE sentence limit and can run the other loaded checks in one
// report. Both change what the author sees, and the report is built from three plugins, so this
// test uses a probe page with all three and reads the findings from the public API.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

// The 24-word sentence is active and plain: over the STE limit of 20, under the default of 25.
const DOC =
  '<p>We keep the guide short and clear so the reader can find the answer fast and use it at ' +
  'work every day without help.</p>' +
  '<p>The report was written by the team.</p>' +
  '<p><img src="/img/photo.png"></p>' +
  '<p><a href="#missing">Open the section</a></p>';

const probeFile = path.join(ROOT, '_style-check-all-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>style check all</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host-ste"></div><div id="host-def"></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/dist/plugins/content-index/aurora-content-index.min.js"></script>' +
  '<script src="/dist/plugins/style-check/aurora-style-check.min.js"></script>' +
  '<script src="/dist/plugins/a11y-check/aurora-a11y-check.min.js"></script>' +
  '<script src="/dist/plugins/link-check/aurora-link-check.min.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host-ste"), { plugins: ["style-check",' +
  ' "a11y-check", "link-check", "content-index"], pluginOptions: { "style-check": {' +
  ' profile: "ste", also: ["a11y-check", "link-check"] } } })' +
  '.then(function (ed) { ed.editable.innerHTML = ' + JSON.stringify(DOC) + '; window.edSte = ed; });' +
  'AuroraDocs.create(document.getElementById("host-def"), { plugins: ["style-check",' +
  ' "a11y-check", "link-check", "content-index"], pluginOptions: { "style-check": {' +
  ' also: ["a11y-check", "link-check"] } } })' +
  '.then(function (ed) { ed.editable.innerHTML = ' + JSON.stringify(DOC) + '; window.edDef = ed; });' +
  '</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_style-check-all-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.edSte && window.edDef, null, { timeout: 10000 });

  const ste = await p.evaluate(async () => {
    const plugin = window.edSte.getPlugin('style-check');
    const list = await plugin.checkAll();
    const long = list.filter((f) => f.kind === 'long');
    return {
      count: list.length,
      long: long.map((f) => f.message),
      sources: [...new Set(list.map((f) => f.source || 'style'))].sort(),
      hasButton: [...document.querySelectorAll('button')]
        .some((btn) => btn.textContent.trim() === 'Check all')
    };
  });
  check('the STE profile flags the 24-word sentence', ste.long.some((m) => /20/.test(m)), JSON.stringify(ste.long));
  check('one report holds a finding from the style check',
    ste.sources.indexOf('style') >= 0, JSON.stringify(ste.sources));
  check('one report holds a finding from the accessibility check',
    ste.sources.indexOf('a11y') >= 0, JSON.stringify(ste.sources));
  check('one report holds a finding from the link check',
    ste.sources.indexOf('link') >= 0, JSON.stringify(ste.sources));
  check('the report has a Check all button', ste.hasButton, JSON.stringify(ste));

  const dflt = await p.evaluate(async () => {
    const list = await window.edDef.getPlugin('style-check').checkAll();
    return { long: list.filter((f) => f.kind === 'long').length, count: list.length };
  });
  check('the default profile does not flag a 24-word sentence', dflt.long === 0, JSON.stringify(dflt));

  const jump = await p.evaluate(() => {
    const plugin = window.edSte.getPlugin('style-check');
    const list = plugin.issues();
    const i = list.findIndex((f) => f.kind === 'link-broken');
    if (i < 0) return { error: 'no link finding' };
    const moved = plugin.goTo(i);
    const sel = window.getSelection();
    // A headless page has no window focus, so read the range, not the selected text.
    return { moved: moved, ranges: sel ? sel.rangeCount : 0,
      collapsed: sel ? sel.isCollapsed : true,
      inEditor: !!(sel && sel.anchorNode && window.edSte.editable.contains(sel.anchorNode)),
      anchor: sel && sel.anchorNode && String(sel.anchorNode.nodeValue || '').slice(0, 40) };
  });
  check('Go to selects the text of a finding from another plugin',
    jump.moved === true && jump.ranges === 1 && jump.collapsed === false &&
    jump.inEditor === true && jump.anchor === 'Open the section', JSON.stringify(jump));

  // The button inside the report used to open a second report on top of the first.
  const single = await p.evaluate(async () => {
    // Both editors on the page may hold a report; close the second one too.
    window.edSte.closeModals();
    window.edDef.closeModals();
    await new Promise((r) => setTimeout(r, 1400));
    const closed = document.querySelectorAll('dialog[open]').length;
    window.edSte.getPlugin('style-check').check();
    await new Promise((r) => setTimeout(r, 300));
    const before = document.querySelectorAll('dialog[open]').length;
    const dlg = [...document.querySelectorAll('dialog[open]')].pop();
    const button = dlg && [...dlg.querySelectorAll('button')].find((b) => /Check all/.test(b.textContent));
    if (!button) return { error: 'no Check all button', before };
    button.click();
    await new Promise((r) => setTimeout(r, 800));
    const status = [...document.querySelectorAll('dialog[open] p[role="status"]')].pop();
    return {
      closed: closed,
      before: before,
      after: document.querySelectorAll('dialog[open]').length,
      findings: window.edSte.getPlugin('style-check').issues().length,
      status: status ? status.textContent.trim() : ''
    };
  });
  check('Check all inside the report keeps one report open',
    single.closed === 0 && single.before === 1 && single.after === 1, JSON.stringify(single));
  check('the status line counts the findings in plain words',
    single.findings === 1
      ? single.status === '1 style issue'
      : single.status === single.findings + ' style issues', JSON.stringify(single));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' style check all checks pass');
process.exit(ok === total ? 0 : 1);
