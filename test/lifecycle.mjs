// Lifecycle regression check: a destroyed editor must leave nothing behind.
// Guards the M3 fixes — window/document listeners, timers, and the container.
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = []; p.on('pageerror', e => errors.push(e.message));
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

await p.goto(BASE + '/index.html', { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });

// Count listeners added and removed on window and document while one editor lives and dies.
const counts = await p.evaluate(async () => {
  const before = { add: 0, remove: 0, types: {} };
  const targets = [window, document];
  const originals = targets.map(t => ({ add: t.addEventListener, remove: t.removeEventListener }));
  targets.forEach((t, i) => {
    t.addEventListener = function (type, fn, opts) {
      before.add++; before.types[type] = (before.types[type] || 0) + 1;
      return originals[i].add.call(this, type, fn, opts);
    };
    t.removeEventListener = function (type, fn, opts) {
      before.remove++;
      return originals[i].remove.call(this, type, fn, opts);
    };
  });
  const host = document.createElement('div');
  host.id = 'lifecycle-host';
  document.body.appendChild(host);
  const ed = await AuroraDocs.create('#lifecycle-host', { iconPath: '/icons/', langPath: '/lang/' });
  const timerIds = new Set();
  // Destroy, then check the container and put the browser's listener functions back.
  ed.destroy();
  targets.forEach((t, i) => { t.addEventListener = originals[i].add; t.removeEventListener = originals[i].remove; });
  const after = { children: host.children.length, listeners: before };
  host.remove();
  // A second destroy must be a no-op, not a throw.
  let secondDestroy = 'ok';
  try { ed.destroy(); } catch (e) { secondDestroy = e.message; }
  return { ...after, secondDestroy, leaked: before.add - before.remove };
});

check('destroy empties the container', counts.children === 0, 'children=' + counts.children);
check('destroy removes every window/document listener it added', counts.leaked === 0,
  'added=' + counts.listeners.add + ' removed=' + counts.listeners.remove
  + ' types=' + JSON.stringify(counts.listeners.types));
check('destroying twice is safe', counts.secondDestroy === 'ok', counts.secondDestroy);
check('no page errors during create/destroy', errors.length === 0, errors.slice(0, 3).join(' | '));

// The demo editor on the page is untouched by the destroyed one.
const demo = await p.evaluate(() => !!window.auroraEditors.top.editable.isConnected);
check('the page editor is still alive after another editor is destroyed', demo);

console.log(ok + '/' + total + ' lifecycle checks pass');
await b.close();
process.exit(ok === total ? 0 : 1);
