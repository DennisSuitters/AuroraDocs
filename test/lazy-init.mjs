// create() with initOnVisible builds only the first editor now and the rest on first intersection.
//
// The promise still carries the first editor, so that one is always built even when it is off
// screen. The others are registered (AuroraDocs.get returns them) but get no DOM until they scroll
// into view. A deferred editor destroyed before it appears is never built.
//
//   node test/lazy-init.mjs        (with AD_BASE from test/run-all.sh)
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

await p.goto(BASE + '/index.html', { waitUntil: 'load' });
await p.waitForFunction(() => typeof window.AuroraDocs === 'function', null, { timeout: 15000 });

const res = await p.evaluate(async () => {
  const out = {};
  const mk = (id, top) => {
    const d = document.createElement('div');
    d.id = id;
    d.style.marginTop = (top || 0) + 'px';
    d.innerHTML = '<p>' + id + '</p>';
    document.body.appendChild(d);
    return d;
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const root = (el) => el.querySelectorAll('.aurora').length;

  // A tall gap puts the hosts far below the fold, so only the first is built now.
  const spacer = document.createElement('div');
  spacer.style.height = '2500px';
  document.body.appendChild(spacer);
  const a = mk('lz-a', 0);
  const bHost = mk('lz-b', 800);
  const c = mk('lz-c', 2000);
  const editor = await AuroraDocs.create('#lz-a, #lz-b, #lz-c', { plugins: [], initOnVisible: true });
  out.firstIsA = editor.container === a;
  out.before = [root(a), root(bHost), root(c)];
  const bEditor = AuroraDocs.get(bHost);
  out.registered = !!bEditor && bEditor.root === undefined;
  out.readyBefore = await Promise.race([
    bEditor.ready().then(() => 'resolved'),
    wait(300).then(() => 'pending')
  ]);

  bHost.scrollIntoView();
  await wait(500);
  out.afterB = [root(a), root(bHost), root(c)];
  await bEditor.ready();
  out.readyAfter = bEditor.root !== undefined;

  c.scrollIntoView();
  await wait(500);
  out.afterC = [root(a), root(bHost), root(c)];

  // Destroying a deferred editor before it appears unobserves it: scrolling must not build it.
  const d1 = mk('lz-d1', 1500);
  const d2 = mk('lz-d2', 800);
  await AuroraDocs.create('#lz-d1, #lz-d2', { plugins: [], initOnVisible: true });
  const deferred = AuroraDocs.get(d2);
  const waiting = deferred.ready();
  const destroyed = deferred.destroy();
  out.readyOnDestroy = await Promise.race([
    waiting.then(() => 'resolved'),
    wait(300).then(() => 'pending')
  ]);
  d2.scrollIntoView();
  await wait(500);
  out.destroyed = { returned: destroyed, root: root(d2), get: AuroraDocs.get(d2), first: root(d1) };
  return out;
});

check('the promise still carries the first editor', res.firstIsA === true, String(res.firstIsA));
check('only the first editor is built before scrolling', res.before[0] === 1 && res.before[1] === 0 && res.before[2] === 0,
  JSON.stringify(res.before));
check('a deferred editor is registered before it is built', res.registered === true, String(res.registered));
check('scrolling to the second editor builds it and not the third',
  res.afterB[1] === 1 && res.afterB[2] === 0, JSON.stringify(res.afterB));
check('scrolling to the third editor builds it', res.afterC[2] === 1, JSON.stringify(res.afterC));
check('a deferred editor destroyed before it appears is never built',
  res.destroyed.returned === null && res.destroyed.root === 0 && res.destroyed.get === null && res.destroyed.first === 1,
  JSON.stringify(res.destroyed));
check('ready() stays pending for an editor that is not built yet',
  res.readyBefore === 'pending', String(res.readyBefore));
check('ready() resolves once the deferred editor is built', res.readyAfter === true, String(res.readyAfter));
check('ready() settles for a deferred editor destroyed before it appears',
  res.readyOnDestroy === 'resolved', String(res.readyOnDestroy));
check('no script errors', errs.length === 0, errs.slice(0, 3).join(' | '));

await b.close();
console.log(ok + '/' + total + ' lazy create() checks pass');
process.exit(ok === total ? 0 : 1);
