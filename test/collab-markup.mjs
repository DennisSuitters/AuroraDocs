// Two peers in one room, one editing rich HTML and one in plain text: the plain peer must not apply
// the rich peer's content (which would flatten it), and must report the profile mismatch instead.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { launchBrowser, freshPage } from './helpers/browser.mjs';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + detail : ''));
};

const pageFile = path.join(ROOT, '_collab-markup-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>collab markup</title>
<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>
<div id="rich"></div><div id="plain"></div>
<script src="/dist/auroradocs.min.js"></script>
<script src="/plugins/collab/aurora-collab.js"></script>
<script>
window.ready = Promise.all([
  AuroraDocs.create('#rich', { id: 'cm-rich', iconPath: '/icons/', langPath: '/lang/', initialContent: '<p>Start</p>',
    plugins: ['collab'], pluginOptions: { collab: { room: 'markup-room', name: 'Rich', client: 'rich', debounce: 40 } } }),
  AuroraDocs.create('#plain', { id: 'cm-plain', markup: 'plain', iconPath: '/icons/', langPath: '/lang/', initialContent: 'Start',
    plugins: ['collab'], pluginOptions: { collab: { room: 'markup-room', name: 'Plain', client: 'plain', debounce: 40 } } })
]).then(function (eds) {
  window.rich = eds[0]; window.plain = eds[1];
  window.mismatch = null;
  window.events = [];
  window.plain.on('collab-markup', function (detail) { window.mismatch = detail; window.events.push(detail); });
  return true;
});
</script></body></html>`);

const b = await launchBrowser();
const { page: p } = await freshPage(b, { width: 1000, height: 760 });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
try {
  await p.goto(BASE + '/_collab-markup-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.rich && window.plain, null, { timeout: 15000 });
  await p.waitForTimeout(200);

  const r = await p.evaluate(async () => {
    const rich = window.rich, plain = window.plain;
    const before = { plainText: plain.getText(), plainHTML: plain.getHTML(), richMarkup: rich.markup };
    rich.setHTML('<p><strong>Rich</strong> words</p>');
    rich.afterEdit();
    await new Promise((resolve) => setTimeout(resolve, 400));
    return {
      before,
      richHTML: rich.getHTML(),
      plainHTML: plain.getHTML(),
      plainText: plain.getText(),
      plainMarkup: plain.markup,
      mismatch: window.mismatch
    };
  });

  check('the rich peer keeps its own content', /<strong>/.test(r.richHTML), JSON.stringify(r));
  check('the plain peer does not apply the rich peer\'s patch', r.plainText === 'Start' && !/<strong>/.test(r.plainHTML),
    JSON.stringify({ text: r.plainText, html: r.plainHTML }));
  check('the mismatch is reported through collab-markup', r.mismatch && r.mismatch.local === 'plain' && r.mismatch.remote === 'html'
    && r.mismatch.blocked === true, JSON.stringify(r.mismatch));

  // Switching the local peer to the room's profile must be enough to resume: the peer gets no
  // manual re-handshake, and the recovery is reported once rather than leaving a silent room.
  const recovered = await p.evaluate(async () => {
    const rich = window.rich, plain = window.plain;
    await plain.setMarkup('html');
    await new Promise((resolve) => setTimeout(resolve, 250));
    rich.setHTML('<p>After switch</p>');
    rich.afterEdit();
    await new Promise((resolve) => setTimeout(resolve, 500));
    return { plainMarkup: plain.markup, plainText: plain.getText(), events: window.events };
  });
  check('switching the local profile lets the peer\'s next patch apply', recovered.plainMarkup === 'html' && /After switch/.test(recovered.plainText),
    JSON.stringify(recovered));
  check('the recovery is reported through collab-markup', recovered.events.some((e) => e.blocked === false),
    JSON.stringify(recovered.events));
  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already gone */ }
}
console.log(`${ok}/${total} checks pass`);
if (ok !== total) process.exitCode = 1;
