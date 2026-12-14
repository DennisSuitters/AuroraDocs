// The cross-reference panel lists every figure and table with the number of references that
// point at it, and every reference whose target is gone. Each row has a Go to button.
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

const probeFile = path.join(ROOT, '_cross-references-panel-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>cross references panel</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/plugins/cross-references/aurora-cross-references.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host"), { plugins: ["cross-references"] })' +
  '.then(function (ed) { window.ed = ed; });</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_cross-references-panel-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 10000 });

  // One figure used twice, one table with no reference, and one reference whose target is gone.
  await p.evaluate(async () => {
    const ed = window.ed;
    ed.setHTML('<figure id="ad-fig-1"><img src="pic.png" alt="A picture">' +
      '<figcaption>One</figcaption></figure>' +
      '<p>See <a class="ad-xref" href="#ad-fig-1">Figure 1</a> and ' +
      '<a class="ad-xref" href="#ad-fig-1">Figure 1</a> again.</p>' +
      '<table><caption>Numbers</caption><tbody><tr><td>1</td></tr></tbody></table>' +
      '<p>Old <a class="ad-xref" href="#ad-fig-9">Figure 9</a>.</p>');
    await new Promise((r) => setTimeout(r, 200));
  });

  const opened = await p.evaluate(async () => {
    const button = document.querySelector('[data-cmd="crossReferencePanel"]');
    if (!button) return { error: 'no All references button' };
    button.click();
    await new Promise((r) => setTimeout(r, 250));
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog opened' };
    return { text: dlg.textContent.replace(/\s+/g, ' '), buttons: dlg.querySelectorAll('button').length };
  });
  check('the All references command opens a panel', !opened.error, JSON.stringify(opened));
  check('the figure row names the figure and counts its two references',
    /Figure 1 — One/.test(opened.text) && /2 references/.test(opened.text), opened.text);
  check('the table row names the table and says no reference uses it',
    /Table 1 — Numbers/.test(opened.text) && /No reference yet/.test(opened.text), opened.text);
  check('the dead reference is listed apart',
    /References whose target is gone/.test(opened.text) && /Figure 9/.test(opened.text), opened.text);

  const went = await p.evaluate(async () => {
    const dlg = document.querySelector('dialog[open]');
    const go = [...dlg.querySelectorAll('button')]
      .find((button) => (button.getAttribute('aria-label') || '') === 'Go to: Figure 1 — One');
    if (!go) return { error: 'no Go to button for the figure' };
    go.click();
    await new Promise((r) => setTimeout(r, 200));
    const sel = window.getSelection();
    const fig = document.querySelector('figure');
    const range = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
    const node = range && range.startContainer.nodeType === 1
      ? range.startContainer.childNodes[range.startOffset] : null;
    return {
      closed: !document.querySelector('dialog[open]'),
      text: String(sel && sel.toString() || '').trim(),
      inside: node === fig
    };
  });
  check('Go to closes the panel and selects the figure',
    !went.error && went.closed && went.inside, JSON.stringify(went));
  check('the selection covers the figure caption', went.text === 'One', String(went.text));

  const dead = await p.evaluate(async () => {
    const xref = window.ed.getPlugin('cross-references');
    xref.goTo('ad-fig-1');
    await new Promise((r) => setTimeout(r, 100));
    const selected = String(window.getSelection() && window.getSelection().toString() || '').trim();
    const missing = xref.goTo('ad-fig-404');
    return { selected: selected, missing: missing };
  });
  check('goTo selects a target and refuses an unknown id', dead.selected === 'One' && dead.missing === false,
    JSON.stringify(dead));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' cross-reference panel checks pass');
process.exit(ok === total ? 0 : 1);
