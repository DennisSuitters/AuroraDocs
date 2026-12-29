// A figure reference is a link with the address "#ad-fig-1". When the figure is deleted the link
// stays in the text, so the saved page has a dead address and the old number. This check deletes
// the figure, then reads the plugin's broken() list, the notice the author gets, and what the link
// checker says about the same link.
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

// A probe page of its own: the demo pages do not expose their editor, and the full bundle can hold
// an older copy of a plugin than the file in the plugin folder.
const probeFile = path.join(ROOT, '_xref-broken-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>xref broken</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/dist/plugins/cross-references/aurora-cross-references.min.js"></script>' +
  '<script src="/dist/plugins/link-check/aurora-link-check.min.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host"), ' +
  '{ plugins: ["cross-references", "link-check"] })' +
  '.then(function (ed) { window.ed = ed; });</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_xref-broken-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 10000 });

  // One figure, one reference to it, and a record of every notice the editor shows.
  const start = await p.evaluate(async () => {
    const ed = window.ed;
    window.notices = [];
    const notify = ed.notify;
    ed.notify = function (message, kind) {
      window.notices.push({ message: String(message), kind: kind });
      return notify.apply(ed, arguments);
    };
    ed.setHTML('<figure id="ad-fig-1"><img src="pic.png" alt="A picture">' +
      '<figcaption>One</figcaption></figure>' +
      '<p>See <a class="ad-xref" href="#ad-fig-1">Figure 1</a> for the shape.</p>');
    await new Promise((r) => setTimeout(r, 150));
    const xref = ed.getPlugin('cross-references');
    const before = xref.broken();
    const text = ed.editable.querySelector('a.ad-xref').textContent.trim();
    return { brokenBefore: before.length, text: text, targets: xref.targets().length };
  });
  check('the reference works while its figure is there', start.brokenBefore === 0 && start.targets === 1,
    JSON.stringify(start));
  check('the reference reads as a figure number', start.text === 'Figure 1', JSON.stringify(start));

  // Delete the figure, as an author would, and let the change pass run.
  const gone = await p.evaluate(async () => {
    const ed = window.ed;
    window.notices.length = 0;
    ed.editable.querySelector('figure').remove();
    ed.afterEdit();
    await new Promise((r) => setTimeout(r, 250));
    const xref = ed.getPlugin('cross-references');
    return {
      broken: xref.broken(),
      notices: window.notices.slice(),
      href: ed.editable.querySelector('a.ad-xref').getAttribute('href'),
      saved: ed.getHTML()
    };
  });
  check('the plugin lists the reference whose figure is gone', gone.broken.length === 1 &&
    gone.broken[0].href === '#ad-fig-1' && gone.broken[0].text === 'Figure 1', JSON.stringify(gone.broken));
  check('the dead reference keeps its address in the document', gone.href === '#ad-fig-1', gone.href);
  check('the saved HTML still holds the reference', /class="ad-xref"/.test(gone.saved) &&
    /href="#ad-fig-1"/.test(gone.saved), gone.saved.slice(0, 300));
  const told = gone.notices.filter((n) => /reference/.test(n.message));
  check('the author is told once that the reference is dead', told.length === 1 && told[0].kind === 'error',
    JSON.stringify(gone.notices));

  // A second pass with the same count must not repeat the notice.
  const second = await p.evaluate(async () => {
    const ed = window.ed;
    window.notices.length = 0;
    ed.afterEdit();
    await new Promise((r) => setTimeout(r, 250));
    return window.notices.filter((n) => /reference/.test(n.message));
  });
  check('a later edit does not repeat the notice', second.length === 0, JSON.stringify(second));

  // The link checker sees the same link: a broken anchor, with wording about a figure.
  const linked = await p.evaluate(async () => {
    const ed = window.ed;
    const report = await ed.getPlugin('link-check').run();
    const a = ed.editable.querySelector('a.ad-xref');
    return {
      broken: report.broken,
      marks: a.getAttribute('data-aurora-link'),
      message: a.getAttribute('data-aurora-link-msg')
    };
  });
  check('the link checker reports the dead anchor as broken', linked.broken.length === 1 &&
    linked.broken[0].reason === 'anchor' && linked.marks === 'broken', JSON.stringify(linked));
  check('the link checker names it as a figure reference', /figure or table reference/.test(linked.message || ''),
    linked.message);

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' xref broken checks pass');
process.exit(ok === total ? 0 : 1);
