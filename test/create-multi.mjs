// AuroraDocs.create() initialises every element its target names.
//
// A selector may match several elements, and an array or NodeList may hold several: each gets its
// own editor, built in document order, while the promise still resolves with one editor (the
// first). This checks the selector, NodeList and array forms, the options reaching every editor,
// a repeated element still getting one editor, and a target that names nothing throwing before any
// editor is built.
//
//   node test/create-multi.mjs        (with AD_BASE from test/run-all.sh)
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
const errs = [];
const warns = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('console', (m) => { if (m.type() === 'warning') warns.push(m.text()); });

await p.goto(BASE + '/index.html', { waitUntil: 'load' });
await p.waitForFunction(() => typeof window.AuroraDocs === 'function', null, { timeout: 15000 });

const res = await p.evaluate(async () => {
  const out = {};
  const mk = (id, cls) => {
    const d = document.createElement('div');
    d.id = id;
    if (cls) d.className = cls;
    d.innerHTML = '<p>' + id + '</p>';
    document.body.appendChild(d);
    return d;
  };
  const roots = (sel) => document.querySelectorAll(sel + ' .aurora').length;

  // 1. A selector with two matches builds two editors and resolves with the first.
  mk('cm-a'); mk('cm-b');
  const pair = await AuroraDocs.create('#cm-a, #cm-b', { plugins: [] });
  const panelB = AuroraDocs.get('#cm-b');
  out.pairIsOne = pair instanceof AuroraDocs && !Array.isArray(pair);
  out.pairFirst = pair.container === document.querySelector('#cm-a');
  out.pairRoots = [roots('#cm-a'), roots('#cm-b')];
  out.pairHtml = [pair.getHTML().trim()];

  // 2. The same options reach every editor.
  mk('cm-dark-a'); mk('cm-dark-b');
  await AuroraDocs.create('#cm-dark-a, #cm-dark-b', { plugins: [], theme: 'dark' });
  out.dark = ['#cm-dark-a', '#cm-dark-b'].map((sel) =>
    document.querySelector(sel + ' .aurora').classList.contains('aurora-theme-dark'));

  // 3. A NodeList target initialises every element in it.
  mk('cm-nl-a', 'cm-nodelist'); mk('cm-nl-b', 'cm-nodelist');
  const viaList = await AuroraDocs.create(document.querySelectorAll('.cm-nodelist'), { plugins: [] });
  out.nodeList = [roots('#cm-nl-a'), roots('#cm-nl-b')];
  out.nodeListFirst = viaList.container === document.querySelector('#cm-nl-a');

  // 4. An array may mix elements and selectors.
  const el = mk('cm-arr-a');
  mk('cm-arr-b', 'cm-arr');
  const viaArray = await AuroraDocs.create([el, '.cm-arr'], { plugins: [] });
  out.array = [roots('#cm-arr-a'), roots('#cm-arr-b')];
  out.arrayFirst = viaArray.container === el;

  // 5. The same element twice still gets one editor.
  const twice = mk('cm-twice');
  await AuroraDocs.create([twice, twice, '#cm-twice'], { plugins: [] });
  out.twice = roots('#cm-twice');

  // 6. An element target is still a single editor.
  const solo = mk('cm-solo');
  const one = await AuroraDocs.create(solo, { plugins: [] });
  out.solo = roots('#cm-solo') === 1 && one.container === solo;

  // 7. A target that names nothing throws before building anything.
  try {
    AuroraDocs.create('#cm-does-not-exist');
    out.missing = 'no throw';
  } catch (err) { out.missing = err.message; }
  mk('cm-empty-a');
  try {
    AuroraDocs.create(['#cm-empty-a', '#cm-also-missing']);
    out.partial = 'no throw';
  } catch (err) { out.partial = { message: err.message, roots: roots('#cm-empty-a') }; }
  // 8. A second create() reuses the editors instead of building a second one over them.
  const again = await AuroraDocs.create('#cm-a, #cm-b', { plugins: [] });
  out.reuse = {
    same: again === pair,
    first: AuroraDocs.get('#cm-a') === pair,
    second: AuroraDocs.get('#cm-b') === panelB,
    roots: [roots('#cm-a'), roots('#cm-b')]
  };

  // 9. Options per element: an array by position, and a function (element, index).
  mk('cm-opt-a', 'cm-opt'); mk('cm-opt-b', 'cm-opt');
  await AuroraDocs.create('.cm-opt', [{ plugins: [], theme: 'dark' }, { plugins: [], theme: 'hc' }]);
  out.optArray = ['#cm-opt-a', '#cm-opt-b'].map((sel) =>
    document.querySelector(sel + ' .aurora').classList.contains('aurora-theme-dark') ? 'dark' : 'hc');
  mk('cm-fn-a'); mk('cm-fn-b');
  const seen = [];
  await AuroraDocs.create('#cm-fn-a, #cm-fn-b', (element, index) => {
    seen.push(index + ':' + element.id);
    return { plugins: [], theme: 'hc' };
  });
  out.optFn = seen;

  // 10. A host inside another matched host is skipped, not built inside the outer editor.
  const outer = mk('cm-nested-outer');
  const inner = document.createElement('div');
  inner.id = 'cm-nested-inner';
  inner.className = 'cm-nested-inner';
  inner.innerHTML = '<p>inner</p>';
  outer.appendChild(inner);
  await AuroraDocs.create('.cm-nested-inner, #cm-nested-outer', { plugins: [] });
  out.nested = {
    outer: roots('#cm-nested-outer'),
    inner: inner.querySelectorAll('.aurora').length
  };
  // Repeating the call must not repeat the skip. The outer editor moves its content into a new
  // node, so the first repeat can see a different element once; from then on the warnings stick.
  function captureNested(fn) {
    const seen = [];
    const original = console.warn;
    console.warn = function () { seen.push(Array.prototype.slice.call(arguments).join(' ')); };
    return Promise.resolve(fn()).then(function () {
      console.warn = original;
      return seen.filter((w) => /inside another editor host/.test(w)).length;
    }, function (err) { console.warn = original; throw err; });
  }
  out.nestedRepeat = [];
  out.nestedRepeat.push(await captureNested(() => AuroraDocs.create('.cm-nested-inner, #cm-nested-outer')));
  out.nestedRepeat.push(await captureNested(() => AuroraDocs.create('.cm-nested-inner, #cm-nested-outer')));

  // 11. One failing editor destroys the editors that call built.
  const origIcons = AuroraDocs.prototype._loadIcons;
  mk('cm-fail-a'); mk('cm-fail-b');
  AuroraDocs.prototype._loadIcons = function () { return Promise.reject(new Error('rollback-test')); };
  try {
    await AuroraDocs.create('#cm-fail-a, #cm-fail-b', { plugins: [] });
    out.rollback = 'no reject';
  } catch (err) {
    out.rollback = {
      message: err.message,
      roots: roots('#cm-fail-a') + roots('#cm-fail-b'),
      get: AuroraDocs.get('#cm-fail-a'),
      registered: AuroraDocs.instances().filter((ed) =>
        ed.container.id === 'cm-fail-a' || ed.container.id === 'cm-fail-b').length
    };
  } finally {
    AuroraDocs.prototype._loadIcons = origIcons;
  }

  // 11b. A ready() waiting on an editor whose init fails settles instead of hanging.
  const brokenHost = mk('cm-broken');
  const broken = new AuroraDocs(brokenHost, { plugins: [] });
  const brokenReady = broken.ready();
  AuroraDocs.prototype._loadIcons = function () { return Promise.reject(new Error('ready-fail')); };
  try { await broken.init(); } catch (err) { out.brokenInit = err.message; }
  AuroraDocs.prototype._loadIcons = origIcons;
  out.readyOnFail = await Promise.race([
    brokenReady.then(() => 'resolved'),
    new Promise((resolve) => setTimeout(() => resolve('pending'), 800))
  ]);
  broken.destroy();

  // 12. The editor can be named for assistive technology, directly or from its container.
// 13-16 below cover createAll(), the constructor's first-match warning and destroyAll().
  mk('cm-label');
  const labelled = await AuroraDocs.create('#cm-label', { plugins: [], label: 'Bio editor' });
  out.label = { role: labelled.root.getAttribute('role'), name: labelled.root.getAttribute('aria-label') };
  const hostLabelledEl = mk('cm-host-label');
  hostLabelledEl.setAttribute('aria-label', 'Comments');
  const hostLabelled = await AuroraDocs.create('#cm-host-label', { plugins: [] });
  out.hostLabel = { role: hostLabelled.root.getAttribute('role'), name: hostLabelled.root.getAttribute('aria-label') };

  // 13. createAll() resolves with every editor this call mounted, in document order.
  mk('cm-all-a', 'cm-all'); mk('cm-all-b', 'cm-all');
  const all = await AuroraDocs.createAll('.cm-all', { plugins: [] });
  out.all = {
    count: all.length,
    order: all.map((ed) => ed.container.id),
    first: all[0] === AuroraDocs.get('#cm-all-a')
  };
  const againAll = await AuroraDocs.createAll('#cm-all-a');
  out.allReuse = { count: againAll.length, same: againAll[0] === all[0] };
  out.ready = await Promise.race([
    againAll[0].ready().then(() => 'resolved'),
    new Promise((resolve) => setTimeout(() => resolve('timeout'), 1000))
  ]);

  // 14. The constructor mounts the first match only, and warns once about the rest.
  mk('cm-first-a', 'cm-first'); mk('cm-first-b', 'cm-first');
  const ctor = new AuroraDocs('.cm-first', { plugins: [] });
  await ctor.init();
  out.ctor = { roots: [roots('#cm-first-a'), roots('#cm-first-b')], host: ctor.container.id };
  ctor.destroy();
  const ctorAgain = new AuroraDocs('.cm-first', { plugins: [] });
  ctorAgain.destroy();
  // 15. get() says the same for a selector, and get() with no argument is the newest editor.
  AuroraDocs.get('.cm-first');
  const live = AuroraDocs.instances();
  out.getNewest = AuroraDocs.get() === live[live.length - 1];

  // 16. destroyAll() unmounts every editor and reports the count.
  out.destroyAll = { count: AuroraDocs.destroyAll(), left: AuroraDocs.instances().length };

  return out;
});

check('a two-match selector resolves with one editor, not an array',
  res.pairIsOne === true, JSON.stringify(res));
check('the resolved editor is the first match', res.pairFirst === true, JSON.stringify(res.pairFirst));
check('a two-match selector builds an editor in every match',
  res.pairRoots[0] === 1 && res.pairRoots[1] === 1, JSON.stringify(res.pairRoots));
check('the shared options reach every editor',
  res.dark[0] === true && res.dark[1] === true, JSON.stringify(res.dark));
check('a NodeList target builds an editor in every element',
  res.nodeList[0] === 1 && res.nodeList[1] === 1 && res.nodeListFirst === true,
  JSON.stringify(res.nodeList) + ' first=' + res.nodeListFirst);
check('an array may mix elements and selectors',
  res.array[0] === 1 && res.array[1] === 1 && res.arrayFirst === true,
  JSON.stringify(res.array) + ' first=' + res.arrayFirst);
check('an element named twice still gets one editor', res.twice === 1, String(res.twice));
check('an element target is one editor', res.solo === true, String(res.solo));
check('a selector that matches nothing throws "container element not found"',
  /container element not found/.test(res.missing || ''), res.missing);
check('a list with a missing selector throws before building any editor',
  res.partial && /container element not found/.test(res.partial.message) && res.partial.roots === 0,
  JSON.stringify(res.partial));
check('a second create() reuses the same editors', 
  res.reuse && res.reuse.same === true && res.reuse.first === true && res.reuse.second === true &&
  res.reuse.roots[0] === 1 && res.reuse.roots[1] === 1, JSON.stringify(res.reuse));
check('options can differ by position', res.optArray && res.optArray[0] === 'dark' && res.optArray[1] === 'hc',
  JSON.stringify(res.optArray));
check('options can be a function of the element', res.optFn && res.optFn.join(',') === '0:cm-fn-a,1:cm-fn-b',
  JSON.stringify(res.optFn));
check('a host nested inside another host is skipped', res.nested && res.nested.outer === 1 && res.nested.inner === 0,
  JSON.stringify(res.nested));
check('a failed init removes the editors that call built',
  res.rollback && /rollback-test/.test(res.rollback.message) && res.rollback.roots === 0 &&
  res.rollback.get === null && res.rollback.registered === 0, JSON.stringify(res.rollback));
check('createAll() resolves with every editor this call mounted, in document order',
  res.all && res.all.count === 2 && res.all.order.join(',') === 'cm-all-a,cm-all-b' && res.all.first === true,
  JSON.stringify(res.all));
check('createAll() on an existing editor resolves with that one editor',
  res.allReuse && res.allReuse.count === 1 && res.allReuse.same === true, JSON.stringify(res.allReuse));
check('the constructor mounts only the first match of a selector',
  res.ctor && res.ctor.roots[0] === 1 && res.ctor.roots[1] === 0 && res.ctor.host === 'cm-first-a',
  JSON.stringify(res.ctor));
check('get() with no argument returns the newest editor', res.getNewest === true, String(res.getNewest));
check('destroyAll() destroys every editor and reports the count',
  res.destroyAll && res.destroyAll.count > 0 && res.destroyAll.left === 0, JSON.stringify(res.destroyAll));
check('the constructor warns once that it mounts only the first match',
  warns.filter((w) => /new AuroraDocs/.test(w) && /matches 2 elements/.test(w)).length === 1,
  JSON.stringify(warns.filter((w) => /AuroraDocs:/.test(w)).slice(-4)));
check('AuroraDocs.get() warns once for a selector that matches several elements',
  warns.filter((w) => /AuroraDocs\.get/.test(w) && /matches 2 elements/.test(w)).length === 1,
  JSON.stringify(warns.filter((w) => /AuroraDocs:/.test(w)).slice(-4)));
check('a label names the editor group', res.label && res.label.role === 'group' && res.label.name === 'Bio editor',
  JSON.stringify(res.label));
check('the container aria-label names the editor group',
  res.hostLabel && res.hostLabel.role === 'group' && res.hostLabel.name === 'Comments', JSON.stringify(res.hostLabel));
check('a nested host is reported', warns.some((w) => /inside another editor host/.test(w)), JSON.stringify(warns.slice(0, 3)));
check('a repeat create() does not report the same skipped host again',
  res.nestedRepeat[1] === 0 && res.nestedRepeat[0] <= 1, JSON.stringify(res.nestedRepeat));
check('ready() resolves at once for an editor that is already built',
  res.ready === 'resolved', String(res.ready));
check('ready() settles when the editor\'s init fails',
  res.readyOnFail === 'resolved' && /ready-fail/.test(res.brokenInit || ''),
  JSON.stringify({ ready: res.readyOnFail, init: res.brokenInit }));
const reuseWarns = warns.filter((w) => /already has an editor/.test(w));
check('options passed for an existing editor are reported once per element',
  reuseWarns.length === 2 && /#cm-a/.test(reuseWarns.join(' ')) && /#cm-b/.test(reuseWarns.join(' ')),
  JSON.stringify(reuseWarns));
check('no script errors', errs.length === 0, errs.slice(0, 3).join(' | '));

await b.close();
console.log(ok + '/' + total + ' create() multi-element checks pass');
process.exit(ok === total ? 0 : 1);
