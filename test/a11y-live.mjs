// Announcements for state a sighted writer sees but a screen reader would miss.
//
// The character-limit counter changes on every keystroke, so it is aria-live="off" on purpose. The
// threshold crossing and a refused edit are announced once, through the editor's polite status slot.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + JSON.stringify(detail) : ''));
};

const pageFile = path.join(ROOT, '_a11y-live-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>a11y live</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body><div id="host"><p></p></div>
<script src="/dist/auroradocs.min.js"></script>
<script src="/dist/plugins/limit/aurora-limit.min.js"></script>
<script>
window.ready = AuroraDocs.create('#host', {
  plugins: ['limit'], iconPath: '/icons/', langPath: '/lang/',
  pluginOptions: { limit: { mode: 'characters', max: 14, warnAt: 0.5 } }
}).then(function (ed) {
  window.ed = ed;
  window.notices = [];
  var original = ed.notify.bind(ed);
  ed.notify = function (message, type, timeout) {
    window.notices.push({ message: String(message), type: type || 'info' });
    return original(message, type, timeout);
  };
  ed.focus();
  var r = document.createRange(); r.selectNodeContents(ed.editable); r.collapse(true);
  var sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
});
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1000, height: 600 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_a11y-live-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed, null, { timeout: 15000 });

  check('the status slot is a polite live region',
    (await p.getAttribute('output.aurora-left', 'aria-live')) === 'polite');

  check('the limit counter itself is not announced on every keystroke',
    (await p.getAttribute('.aurora-limit', 'aria-live')) === 'off');

  // Below the threshold: nothing is announced.
  await p.keyboard.type('12345');
  check('no announcement below the warning threshold', (await p.evaluate(() => window.notices.length)) === 0,
    await p.evaluate(() => window.notices));

  // Crossing it (7 of 14) announces the count once.
  await p.keyboard.type('67');
  const first = await p.evaluate(() => window.notices.slice());
  check('crossing the threshold is announced once', first.length === 1 && /14/.test(first[0].message), first);

  // Still over the threshold, still below the cap: no repeat.
  await p.keyboard.type('89');
  check('the warning is not repeated on every keystroke', (await p.evaluate(() => window.notices.length)) === 1,
    await p.evaluate(() => window.notices));

  // Over the cap: the edit is refused and announced as an error.
  await p.keyboard.type('0123456789');
  const after = await p.evaluate(() => window.notices.slice());
  check('a refused edit is announced as an error',
    after.length > 1 && after[after.length - 1].type === 'error', after);

  const text = await p.evaluate(() => window.ed.getText());
  check('the document never exceeds the limit', text.length <= 14, text.length + ' chars');

  check('no page errors', errs.length === 0, errs.slice(0, 2));
} finally {
  try { fs.unlinkSync(pageFile); } catch (e) {}
}

console.log(ok + '/' + total + ' live-region checks pass');
await b.close();
process.exit(ok === total ? 0 : 1);
