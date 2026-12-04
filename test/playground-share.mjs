// The playground can carry a document in its URL, which is what makes a demo linkable: a bug
// report or a documentation page can open the exact state it describes. This checks the whole
// round trip in a browser — Copy link encodes the document, reloading that URL restores it, and a
// broken link falls back to the sample instead of throwing. The hash is read locally: no request
// carries the document anywhere.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, freshPage, settle } from './helpers/browser.mjs';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + String(detail).slice(0, 200) : ''));
};

const browser = await launchBrowser();
const { context, page } = await freshPage(browser, { width: 1280, height: 900 });
const errors = [];
const requests = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('request', (r) => requests.push(r.url()));

const waitReady = () => page.waitForFunction(
  () => document.body.dataset.ready === '1' || document.body.dataset.error, null, { timeout: 30000 },
).catch(() => {});
const readEditor = () => page.evaluate(() => {
  const ed = window.AuroraDocs && AuroraDocs.instances()[0];
  return { ready: document.body.dataset.ready === '1', error: document.body.dataset.error || null, html: ed ? ed.getHTML() : '' };
});

try {
  // A document with characters that need real UTF-8 handling in the URL.
  const SAMPLE = '<h1>Shared — ünïcode</h1><p>From a link.</p>';
  await page.goto(BASE + '/playground.html#doc=' + Buffer.from(SAMPLE, 'utf8').toString('base64url'), { waitUntil: 'load' });
  await waitReady();
  await settle(page);
  const loaded = await readEditor();
  check('a #doc link loads the playground', loaded.ready, loaded.error || '');
  check('the shared document is the editor content', /From a link/.test(loaded.html), loaded.html.slice(0, 100));
  check('UTF-8 survives the URL round trip', /ünïcode/.test(loaded.html), loaded.html.slice(0, 60));

  // Edit, then let the page's own Copy link button encode what is on screen.
  const edited = await page.evaluate(() => {
    const ed = AuroraDocs.instances()[0];
    ed.setHTML('<h2>Round trip</h2><p>Typed and shared.</p>');
    return ed.getHTML();
  });
  await settle(page);
  await page.click('#share');
  await page.waitForFunction(() => /(^#|&)doc=/.test(location.hash), null, { timeout: 3000 }).catch(() => {});
  const shared = await page.evaluate(() => ({ hash: location.hash, href: location.href }));
  check('Copy link puts the document in the hash', /(^#|&)doc=/.test(shared.hash), shared.hash.slice(0, 40));

  // Reloading the generated URL restores exactly what was shared.
  await page.goto(shared.href, { waitUntil: 'load' });
  await waitReady();
  await settle(page);
  const restored = await readEditor();
  check('the generated link restores the same document', restored.html === edited,
    'before ' + edited.length + ' chars, after ' + restored.html.length);
  check('the edited text is in the link', /Typed and shared/.test(restored.html), restored.html.slice(0, 100));

  // A link that is not a document is ignored rather than throwing, so the sample loads. The query
  // parameter forces a real navigation: changing only a hash would not reload the page.
  await page.goto(BASE + '/playground.html?broken=1#doc=not-base64!!', { waitUntil: 'load' });
  await waitReady();
  await settle(page);
  const fallback = await readEditor();
  check('a broken #doc link falls back to the sample',
    fallback.ready && /Product update/.test(fallback.html), fallback.error || fallback.html.slice(0, 60));
  check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

  // The page stays static: every request is for this project, and none carries the document.
  const foreign = requests.filter((u) => !u.startsWith(BASE));
  check('the shared document is never sent in a request', !requests.some((u) => /[#?&]doc=/.test(u)),
    requests.filter((u) => /[#?&]doc=/.test(u)).slice(0, 3).join(', '));
  check('the playground loads only its own files', foreign.length === 0, foreign.slice(0, 3).join(', '));
} finally {
  await context.close().catch(() => {});
  await browser.close().catch(() => {});
}

console.log('\n' + ok + '/' + total + ' playground-share checks pass');
process.exit(ok === total ? 0 : 1);
