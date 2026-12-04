// Many editors on one page: each search keeps its own highlight slot, and a language file is
// fetched once per langPath + lang rather than once per editor.
//
// The highlight names are document-wide (CSS Custom Highlight API), so editors draw from a fixed
// pool of ::highlight() rules in the stylesheet. The pool used to hold eight names, and the ninth
// editor took the first editor's names: both painted into the same registered Highlight and one
// editor's matches went unhighlighted. The pool now holds 32; this creates nine editors in a row
// and proves the first and the ninth keep separate, populated highlight names.
//
// The language file used to be fetched by every editor. This counts the requests while creating
// editors that share `lang`, asks for a second `langPath` and a second `lang`, and checks that a
// per-instance strings override still wins over the shared file.
//
//   node test/many-editors.mjs        (with AD_BASE from test/run-all.sh)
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
const langRequests = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('request', (r) => {
  const url = r.url();
  if (/\/lang\/[a-z][a-z0-9_-]*\.json$/i.test(url)) langRequests.push(new URL(url).pathname);
});

await p.goto(BASE + '/index.html', { waitUntil: 'load' });
await p.waitForFunction(() => typeof window.AuroraDocs === 'function', null, { timeout: 15000 });
langRequests.length = 0;

/* ---------- nine editors keep nine highlight slots ---------- */

const slots = await p.evaluate(async () => {
  const editors = [];
  for (let i = 0; i < 9; i++) {
    const d = document.createElement('div');
    d.innerHTML = '<p>needle ' + i + '</p>';
    document.body.appendChild(d);
    editors.push(await AuroraDocs.create(d, { plugins: [] }));
  }
  editors[0].openSearch('needle');
  editors[8].openSearch('needle');
  const counts = [editors[0].searchCount(), editors[8].searchCount()];
  // Every registered "all matches" highlight that actually holds ranges, with its name.
  const painted = [...CSS.highlights.entries()]
    .filter(([name, hl]) => /^aurora-search-\d+$/.test(name) && hl.size > 0)
    .map(([name, hl]) => name + ':' + hl.size);
  return { counts, painted };
});
check('the first and the ninth editor both find their match',
  slots.counts[0] === 1 && slots.counts[1] === 1, JSON.stringify(slots.counts));
check('both editors paint into their own highlight name',
  slots.painted.length === 2 && new Set(slots.painted.map((x) => x.split(':')[0])).size === 2,
  JSON.stringify(slots.painted));

/* ---------- slots are claimed and released, not derived from uid ---------- */

// Editor uids are page-lifetime counters, so deriving the slot from uid means two live editors
// whose uids differ by the pool size share a name after a page has created and destroyed editors.
// Slots are now claimed on build and released on destroy: the long-lived editor and one created
// after 31 cycles still own different names.
const churn = await p.evaluate(async () => {
  const mk = (text) => {
    const d = document.createElement('div');
    d.innerHTML = '<p>' + text + '</p>';
    document.body.appendChild(d);
    return d;
  };
  const painted = () => [...CSS.highlights.entries()]
    .filter(([name, hl]) => /^aurora-search-\d+$/.test(name) && hl.size > 0)
    .map(([name]) => name);
  const before = painted().length;
  const first = await AuroraDocs.create(mk('keep'), { plugins: [] });
  first.openSearch('keep');
  for (let i = 0; i < 31; i++) {
    const ed = await AuroraDocs.create(mk('churn ' + i), { plugins: [] });
    ed.destroy();
    ed.container.remove();
  }
  const later = await AuroraDocs.create(mk('later'), { plugins: [] });
  later.openSearch('later');
  const names = painted();
  return { gap: later.uid - first.uid, before, names, counts: [first.searchCount(), later.searchCount()] };
});
check('a slot released by destroy is reused by the next editor',
  churn.gap === 32 && churn.names.length === churn.before + 2 &&
  new Set(churn.names).size === churn.names.length,
  JSON.stringify(churn));
check('both the long-lived and the later editor keep their matches',
  churn.counts[0] === 1 && churn.counts[1] === 1, JSON.stringify(churn.counts));

/* ---------- one language fetch per langPath + lang ---------- */

// index.html already asks for lang/en.json, so an 'en' editor adds no request.
const en = await p.evaluate(async () => {
  const d = document.createElement('div');
  d.innerHTML = '<p>English</p>';
  document.body.appendChild(d);
  const ed = await AuroraDocs.create(d, { plugins: [] });
  return ed.t('bold');
});
await p.waitForTimeout(200);
check('an editor in the language the page already loaded adds no fetch',
  langRequests.filter((u) => u.endsWith('/lang/en.json')).length === 0 && en.length > 0,
  JSON.stringify(langRequests) + ' bold=' + en);

const deEditors = await p.evaluate(async () => {
  const made = [];
  for (let i = 0; i < 4; i++) {
    const d = document.createElement('div');
    d.innerHTML = '<p>Deutsch</p>';
    document.body.appendChild(d);
    made.push(await AuroraDocs.create(d, { plugins: [], lang: 'de' }));
  }
  // One of them overrides a single key: the shared file must not carry that across editors.
  const d = document.createElement('div');
  d.innerHTML = '<p>Override</p>';
  document.body.appendChild(d);
  const custom = await AuroraDocs.create(d, { plugins: [], lang: 'de', strings: { bold: 'FETT' } });
  return { bold: made[0].t('bold'), custom: custom.t('bold'), italic: made[0].t('italic') };
});
await p.waitForTimeout(200);
check('four editors in a new language share one fetch',
  langRequests.filter((u) => u.endsWith('/lang/de.json')).length === 1, JSON.stringify(langRequests));
check('the shared language file still reaches every editor',
  deEditors.bold === 'Fett' && deEditors.italic.length > 0, JSON.stringify(deEditors));
check('a per-instance strings override still wins over the shared file',
  deEditors.custom === 'FETT' && deEditors.bold === 'Fett', JSON.stringify(deEditors));

const otherPath = await p.evaluate(async () => {
  const d = document.createElement('div');
  d.innerHTML = '<p>Other path</p>';
  document.body.appendChild(d);
  const ed = await AuroraDocs.create(d, { plugins: [], lang: 'de', langPath: '/lang/' });
  return ed.t('bold');
});
await p.waitForTimeout(200);
// 'lang/' and '/lang/' reach the same file, so both requests share a pathname; the point is the
// key is langPath + lang, so the second form is fetched again rather than served from the first.
check('a different langPath is a separate key and fetches again',
  langRequests.filter((u) => u === '/lang/de.json').length === 2 && otherPath === 'Fett',
  JSON.stringify(langRequests) + ' bold=' + otherPath);

check('no script errors', errs.length === 0, errs.slice(0, 3).join(' | '));

await b.close();
console.log(ok + '/' + total + ' many-editor checks pass');
process.exit(ok === total ? 0 : 1);
