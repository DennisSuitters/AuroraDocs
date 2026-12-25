// Section numbering: numbers headings from their order as spans, inserts references that follow
// the numbers when headings move, turns numbering off and on, reports a reference whose heading
// is gone, and keeps its numbers in saved, sanitised HTML and editor data.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, openStandalone, createChecker } from './lib/browser.mjs';

const probeFile = path.join(ROOT, '_section-numbers-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>section numbers</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"></div><div id="fresh"></div><div id="alias"></div><div id="mixed"></div>' +
  scripts.map((f) => (f === 'aurorabox.min.js'
    ? '<script src="/vendor/aurorabox.min.js"></script>'
    : '<script src="/js/' + f + '"></script>')).join('') +
  '<script src="/plugins/section-numbers/aurora-section-numbers.js"></script>' +
  '<script src="/plugins/toc/aurora-toc.js"></script>' +
  '<script>AuroraDocs.create(document.getElementById("host"), ' +
  '{ plugins: ["section-numbers"], pluginOptions: { "section-numbers": { maxLevel: 3 } } })' +
  '.then(function (ed) { window.ed = ed; });</script></body></html>');

const { check, finish } = createChecker();
const app = await openStandalone('/_section-numbers-test.html', { viewport: { width: 1280, height: 900 } });
try {
  const p = app.page;
  await p.waitForFunction(() => window.ed && window.ed.getPlugin, null, { timeout: 15000 });

  // ---------- numbering on, via the toolbar command ----------
  const first = await p.evaluate(async () => {
    const ed = window.ed;
    const sn = ed.getPlugin('section-numbers');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    window.notices = [];
    const notify = ed.notify;
    ed.notify = function (message, kind) {
      window.notices.push({ message: String(message), kind: kind });
      return notify.apply(ed, arguments);
    };
    ed.setHTML('<h2>Introduction</h2><p>First paragraph.</p><h3>Background</h3>' +
      '<p>More text.</p><h2>Methods</h2><p>Details follow.</p>' +
      '<h4>Deep details</h4><p>Deep.</p><h3>Data</h3>');
    await wait(60);
    const before = { enabled: sn.enabled(), spans: ed.editable.querySelectorAll('.ad-secnum').length };
    const button = ed.root.querySelector('[data-cmd="sectionNumbers"]');
    if (!button) return { before: before, error: 'no sectionNumbers button' };
    button.click();
    await wait(80);
    const rows = Array.from(ed.editable.querySelectorAll('h1,h2,h3,h4,h5,h6')).map(function (h) {
      var span = h.querySelector('.ad-secnum');
      return {
        tag: h.tagName,
        num: span ? span.textContent : '',
        spans: h.querySelectorAll('.ad-secnum').length,
        id: h.id,
        text: span ? h.textContent.slice(span.textContent.length).trim() : h.textContent.trim()
      };
    });
    return {
      before: before,
      rows: rows,
      enabled: sn.enabled(),
      numbers: sn.numbers(),
      data: ed.getData('sectionNumbers'),
      notices: window.notices.slice(),
      api: Object.keys(sn).sort()
    };
  });
  check('numbering starts off and the toolbar button exists',
    !first.error && first.before.enabled === false && first.before.spans === 0, JSON.stringify(first));
  check('the toolbar command turns numbering on and stores the state',
    first.enabled === true && first.data && first.data.enabled === true, JSON.stringify({ enabled: first.enabled, data: first.data }));
  check('headings up to maxLevel get their number span',
    !first.error && first.rows.map((r) => r.tag + ':' + r.num).join('|') ===
      'H2:1 |H3:1.1 |H2:2 |H4:|H3:2.1 ', JSON.stringify(first.rows));
  check('each numbered heading has exactly one span', first.rows.every((r) => r.spans === (r.num ? 1 : 0)),
    JSON.stringify(first.rows));
  check('the heading text itself is unchanged',
    first.rows.map((r) => r.text).join('|') === 'Introduction|Background|Methods|Deep details|Data',
    JSON.stringify(first.rows.map((r) => r.text)));
  const numbered = first.rows.filter((r) => r.num);
  check('numbered headings get unique, stable ids',
    numbered.every((r) => /^ad-sec-\d+/.test(r.id)) &&
    new Set(numbered.map((r) => r.id)).size === numbered.length,
    JSON.stringify(numbered.map((r) => r.id)));
  check('the API lists the numbers without the number spans',
    first.numbers.map((n) => n.level + ':' + n.text + '=' + n.number).join('|') ===
      '2:Introduction=1|3:Background=1.1|2:Methods=2|3:Data=2.1', JSON.stringify(first.numbers));
  check('the toggle tells the author once that numbering is on',
    first.notices.length === 1 && first.notices[0].kind === 'ok' && /numbering on/i.test(first.notices[0].message),
    JSON.stringify(first.notices));

  // ---------- references follow the numbers ----------
  const second = await p.evaluate(async () => {
    const ed = window.ed;
    const sn = ed.getPlugin('section-numbers');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const para = ed.editable.querySelector('p');
    const range = document.createRange();
    range.selectNodeContents(para);
    range.collapse(false);
    ed._setSelectionRange(range);
    const methods = sn.numbers().filter(function (x) { return x.text === 'Methods'; })[0];
    const bad = sn.insertReference('no-such-section');
    const ok = sn.insertReference(methods.id);
    await wait(50);
    const a = ed.editable.querySelector('a.ad-secref');
    const link = {
      ok: ok, bad: bad, count: ed.editable.querySelectorAll('a.ad-secref').length,
      text: a ? a.textContent : '', href: a ? a.getAttribute('href') : '',
      title: a ? a.getAttribute('title') : '', aria: a ? a.getAttribute('aria-label') : '',
      inPara: !!(a && a.closest('p')), id: methods.id
    };
    // A new top-level heading before all others moves Methods from 2 to 3.
    const h = document.createElement('h2');
    h.textContent = 'Preface';
    ed.editable.insertBefore(h, ed.editable.firstChild);
    ed.afterEdit();
    await wait(100);
    const after = sn.numbers().filter(function (x) { return x.text === 'Methods'; })[0];
    const moved = ed.editable.querySelector('a.ad-secref');
    return {
      link: link,
      moved: {
        number: after ? after.number : '', sameId: after ? after.id === methods.id : false,
        text: moved ? moved.textContent : '', href: moved ? moved.getAttribute('href') : '',
        title: moved ? moved.getAttribute('title') : '',
        numbers: sn.numbers().map(function (x) { return x.text + '=' + x.number; })
      }
    };
  });
  check('insertReference links the numbered section and refuses an unknown one',
    second.link.ok === true && second.link.bad === false && second.link.count === 1 &&
    second.link.inPara && second.link.href === '#' + second.link.id,
    JSON.stringify(second.link));
  check('the reference reads as a section number and names its title',
    second.link.text === 'Section 2' && second.link.title === 'Section 2 — Methods' &&
    second.link.aria === 'Section 2 — Methods', JSON.stringify(second.link));
  check('a new heading before it renumbers the sections',
    second.moved.numbers.join('|') === 'Preface=1|Introduction=2|Background=2.1|Methods=3|Data=3.1' &&
    second.moved.number === '3' && second.moved.sameId, JSON.stringify(second.moved));
  check('the reference text and label follow the new number',
    second.moved.text === 'Section 3' && second.moved.title === 'Section 3 — Methods' &&
    second.moved.href === '#' + second.link.id, JSON.stringify(second.moved));

  // ---------- a removed heading, off and on, saved HTML ----------
  const third = await p.evaluate(async () => {
    const ed = window.ed;
    const sn = ed.getPlugin('section-numbers');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const methods = Array.from(ed.editable.querySelectorAll('h2'))
      .filter(function (h) { return h.textContent.indexOf('Methods') >= 0; })[0];
    const removedId = methods.id;
    methods.parentNode.removeChild(methods);
    ed.afterEdit();
    await wait(100);
    const a = ed.editable.querySelector('a.ad-secref');
    const broken = sn.broken();
    const numsAfterRemove = sn.numbers().map(function (x) { return x.text + '=' + x.number; });
    const button = ed.root.querySelector('[data-cmd="sectionNumbers"]');
    button.click();
    await wait(80);
    const off = {
      enabled: sn.enabled(), spans: ed.editable.querySelectorAll('.ad-secnum').length,
      data: ed.getData('sectionNumbers'), refs: ed.editable.querySelectorAll('a.ad-secref').length,
      texts: Array.from(ed.editable.querySelectorAll('h2,h3')).map(function (h) { return h.textContent.trim(); }),
      nums: sn.numbers().map(function (x) { return x.text + '=' + x.number; })
    };
    button.click();
    await wait(80);
    const onAgain = {
      enabled: sn.enabled(), spans: ed.editable.querySelectorAll('.ad-secnum').length,
      data: ed.getData('sectionNumbers'),
      nums: sn.numbers().map(function (x) { return x.text + '=' + x.number; }),
      perHeading: Array.from(ed.editable.querySelectorAll('h2,h3')).map(function (h) {
        return h.querySelectorAll('.ad-secnum').length;
      })
    };
    return {
      removedId: removedId, broken: broken,
      ref: { text: a ? a.textContent : '', href: a ? a.getAttribute('href') : '' },
      numsAfterRemove: numsAfterRemove, off: off, onAgain: onAgain, saved: ed.getHTML()
    };
  });
  check('removing the heading renumbers the rest and the reference is reported broken',
    third.numsAfterRemove.join('|') === 'Preface=1|Introduction=2|Background=2.1|Data=2.2' &&
    third.broken.length === 1 && third.broken[0].href === '#' + third.removedId &&
    third.broken[0].text === 'Section 3', JSON.stringify({ nums: third.numsAfterRemove, broken: third.broken }));
  check('the broken reference keeps its address and text', third.ref.href === '#' + third.removedId &&
    third.ref.text === 'Section 3', JSON.stringify(third.ref));
  check('the command turns numbering off, removes the spans and stores the state',
    third.off.enabled === false && third.off.spans === 0 && third.off.data && third.off.data.enabled === false &&
    third.off.refs === 1, JSON.stringify(third.off));
  check('the number spans were the only thing removed',
    third.off.texts.join('|') === 'Preface|Introduction|Background|Data', JSON.stringify(third.off.texts));
  check('numbers can still be computed while numbering is off',
    third.off.nums.join('|') === 'Preface=1|Introduction=2|Background=2.1|Data=2.2', JSON.stringify(third.off.nums));
  check('turning numbering on again restores one span per heading',
    third.onAgain.enabled === true && third.onAgain.spans === 4 &&
    third.onAgain.perHeading.every((n) => n === 1) && third.onAgain.data.enabled === true,
    JSON.stringify(third.onAgain));
  check('saved HTML carries the spans, references and heading ids',
    (third.saved.match(/class="ad-secnum"/g) || []).length === 4 &&
    /class="ad-secnum">1 <\/span>Preface/.test(third.saved) &&
    (third.saved.match(/class="ad-secref"/g) || []).length === 1 &&
    third.saved.indexOf('href="#' + third.removedId + '"') >= 0,
    third.saved.slice(0, 400));

  // ---------- a fresh editor built from the saved HTML ----------
  const fourth = await p.evaluate(async (saved) => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const fresh = await AuroraDocs.create(document.getElementById('fresh'), {
      plugins: ['section-numbers'], langPath: '/lang/', iconPath: '/icons/'
    });
    fresh.setHTML(saved);
    await wait(120);
    const fsn = fresh.getPlugin('section-numbers');
    const read = () => Array.from(fresh.editable.querySelectorAll('h2,h3')).map(function (h) {
      var span = h.querySelector('.ad-secnum');
      return span ? span.textContent : '';
    });
    const spansBefore = read();
    fresh.afterEdit();
    await wait(80);
    const spansAfter = read();
    const state = {
      enabled: fsn.enabled(), data: fresh.getData('sectionNumbers'),
      spansBefore: spansBefore, spansAfter: spansAfter,
      perHeading: Array.from(fresh.editable.querySelectorAll('h2,h3')).map(function (h) {
        return h.querySelectorAll('.ad-secnum').length;
      }),
      broken: fsn.broken(), refs: fresh.editable.querySelectorAll('a.ad-secref').length
    };
    const button = fresh.root.querySelector('[data-cmd="sectionReference"]');
    if (!button) return { state: state, error: 'no sectionReference button' };
    button.click();
    await wait(250);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { state: state, error: 'no dialog opened' };
    const pick = Array.from(dlg.querySelectorAll('button')).filter(function (b) {
      return /Introduction/.test(b.getAttribute('aria-label') || b.textContent || '');
    })[0];
    const dialog = {
      hint: dlg.textContent.indexOf('Pick a numbered section') >= 0,
      labels: Array.from(dlg.querySelectorAll('button')).map(function (b) {
        return b.getAttribute('aria-label') || b.textContent.trim();
      }).filter(function (label) { return /^Insert reference:/.test(label); })
    };
    if (pick) pick.click();
    await wait(150);
    const refsAfter = Array.from(fresh.editable.querySelectorAll('a.ad-secref')).map(function (a) {
      return { text: a.textContent, href: a.getAttribute('href'), title: a.getAttribute('title') };
    });
    const intro = Array.from(fresh.editable.querySelectorAll('h2')).filter(function (h) {
      return h.textContent.indexOf('Introduction') >= 0;
    })[0];
    dialog.closed = !document.querySelector('dialog[open]');
    return { state: state, dialog: dialog, refsAfter: refsAfter, introId: intro ? intro.id : '' };
  }, third.saved);
  check('a fresh editor reads numbering from the saved spans and keeps them in step',
    !fourth.error && fourth.state.enabled === true && fourth.state.data && fourth.state.data.enabled === true &&
    fourth.state.spansBefore.join('|') === '1 |2 |2.1 |2.2 ' &&
    fourth.state.spansAfter.join('|') === '1 |2 |2.1 |2.2 ' &&
    fourth.state.perHeading.every((n) => n === 1), JSON.stringify(fourth.state));
  check('the saved reference is still reported broken after the reload',
    fourth.state.broken.length === 1 && fourth.state.refs === 1, JSON.stringify(fourth.state.broken));
  check('the Section reference command opens a dialog listing the numbered sections',
    !fourth.error && fourth.dialog && fourth.dialog.hint &&
    fourth.dialog.labels.join('|') === 'Insert reference: Section 1 — Preface|' +
      'Insert reference: Section 2 — Introduction|Insert reference: Section 2.1 — Background|' +
      'Insert reference: Section 2.2 — Data', JSON.stringify(fourth.dialog || fourth.error));
  const added = fourth.refsAfter ? fourth.refsAfter.filter((r) => r.href === '#' + fourth.introId) : [];
  check('choosing a section inserts a reference to it and closes the dialog',
    !fourth.error && fourth.dialog.closed && fourth.refsAfter.length === 2 && added.length === 1 &&
    added[0].text === 'Section 2' && added[0].title === 'Section 2 — Introduction',
    JSON.stringify({ refs: fourth.refsAfter, introId: fourth.introId }));

  // ---------- the camelCase alias and option shaping ----------
  const fifth = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const alias = await AuroraDocs.create(document.getElementById('alias'), {
      plugins: ['section-numbers'], langPath: '/lang/', iconPath: '/icons/',
      pluginOptions: { sectionNumbers: { maxLevel: 2, suffix: ') ' } }
    });
    alias.setHTML('<h2>One</h2><h3>Sub</h3><h2>Two</h2>');
    await wait(80);
    const api = alias.getPlugin('section-numbers');
    api.apply();
    await wait(60);
    return {
      enabled: api.enabled(),
      rows: Array.from(alias.editable.querySelectorAll('h2,h3')).map(function (h) {
        var span = h.querySelector('.ad-secnum');
        return h.tagName + ':' + (span ? span.textContent : '');
      }),
      numbers: api.numbers()
    };
  });
  check('maxLevel limits numbering and the suffix option changes the span text',
    fifth.enabled === true && fifth.rows.join('|') === 'H2:1) |H3:|H2:2) ' &&
    fifth.numbers.map((n) => n.text + '=' + n.number).join('|') === 'One=1|Two=2', JSON.stringify(fifth));

  // ---------- an inserted table of contents is not a numbered section ----------
  const mixed = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const ed = await AuroraDocs.create(document.getElementById('mixed'), {
      plugins: ['toc', 'section-numbers'], langPath: '/lang/', iconPath: '/icons/'
    });
    ed.setHTML('<h2>One</h2><p>Text.</p><h2>Two</h2><p>More.</p>');
    await wait(60);
    const p = ed.editable.querySelector('p');
    const r = document.createRange();
    r.setStart(p.firstChild, 0);
    r.collapse(true);
    ed._setSelectionRange(r);
    ed.getPlugin('toc').insert();
    await wait(40);
    ed.getPlugin('section-numbers').apply();
    await wait(120);
    const title = ed.editable.querySelector('.ad-toc-title');
    return {
      title: title ? title.textContent : '',
      titleSpans: ed.editable.querySelectorAll('.ad-toc-title .ad-secnum').length,
      numbers: ed.getPlugin('section-numbers').numbers().map((n) => n.text + '=' + n.number),
      entries: Array.from(ed.editable.querySelectorAll('.ad-toc-list a')).map((a) => a.textContent),
      headings: Array.from(ed.editable.querySelectorAll('h2')).filter((h) => !h.closest('.ad-toc'))
        .map((h) => { const span = h.querySelector('.ad-secnum'); return span ? span.textContent : ''; })
    };
  });
  check('a table of contents block is not numbered and its entries stay clean',
    mixed.title === 'Contents' && mixed.titleSpans === 0 &&
    mixed.numbers.join('|') === 'One=1|Two=2' && mixed.entries.join('|') === 'One|Two' &&
    mixed.headings.join('|') === '1 |2 ',
    JSON.stringify(mixed));

  // ---------- live renumbering and reference updates are undoable ----------
  const undoTest = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, {
      plugins: ['section-numbers'], langPath: '/lang/', iconPath: '/icons/'
    });
    ed.setHTML('<h2 id="a">Alpha</h2><h2 id="b">Beta</h2><p>See</p>');
    await wait(80);
    const sn = ed.getPlugin('section-numbers');
    sn.apply();
    await wait(80);
    const range = document.createRange();
    range.selectNodeContents(ed.editable.querySelector('p'));
    range.collapse(false);
    ed._setSelectionRange(range);
    sn.insertReference('b');
    await wait(80);
    const snap = () => ({
      headings: Array.from(ed.editable.querySelectorAll('h2')).map((h) => h.textContent.replace(/\s+/g, ' ').trim()),
      numbers: sn.numbers().map((n) => n.text + '=' + n.number),
      ref: (ed.editable.querySelector('a.ad-secref') || {}).textContent || '',
      spans: ed.editable.querySelectorAll('.ad-secnum').length
    });
    const before = snap();
    const alpha = ed.editable.querySelector('#a');
    const beta = ed.editable.querySelector('#b');
    ed._pushHistory();
    ed.editable.insertBefore(beta, alpha);
    ed.afterEdit();
    await wait(130);
    const moved = snap();
    ed.undo();
    await wait(170);
    const undone = snap();
    ed.redo();
    await wait(170);
    const redone = snap();
    return { before, moved, undone, redone };
  });
  check('moving a heading renumbers the live spans and reference',
    undoTest.moved.numbers.join('|') === 'Beta=1|Alpha=2' && undoTest.moved.ref === 'Section 1'
      && undoTest.moved.spans === 2, JSON.stringify(undoTest));
  check('undo restores the heading order, numbers and reference text',
    JSON.stringify(undoTest.undone) === JSON.stringify(undoTest.before),
    JSON.stringify({ before: undoTest.before, undone: undoTest.undone }));
  check('redo puts the moved heading, numbers and reference back',
    JSON.stringify(undoTest.redone) === JSON.stringify(undoTest.moved),
    JSON.stringify({ moved: undoTest.moved, redone: undoTest.redone }));

  // ---------- turning numbering on and off is undoable and redoable ----------
  const toggleUndo = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, {
      plugins: ['section-numbers'], langPath: '/lang/', iconPath: '/icons/'
    });
    ed.setHTML('<h2 id="one">One</h2><p>Text</p>');
    await wait(80);
    const sn = ed.getPlugin('section-numbers');
    const snap = () => ({
      spans: ed.editable.querySelectorAll('.ad-secnum').length,
      enabled: sn.enabled()
    });
    sn.apply();
    await wait(80);
    const applied = snap();
    ed.undo();
    await wait(170);
    const undone = snap();
    ed.redo();
    await wait(170);
    const redone = snap();
    sn.clear();
    await wait(80);
    const cleared = snap();
    ed.undo();
    await wait(170);
    const restored = snap();
    return { applied, undone, redone, cleared, restored };
  });
  check('undo removes applied section numbers and turns the plugin off',
    toggleUndo.applied.spans === 1 && toggleUndo.applied.enabled === true &&
    toggleUndo.undone.spans === 0 && toggleUndo.undone.enabled === false,
    JSON.stringify(toggleUndo));
  check('redo puts section numbers back and undo restores cleared numbers',
    toggleUndo.redone.spans === 1 && toggleUndo.redone.enabled === true &&
    toggleUndo.cleared.spans === 0 && toggleUndo.cleared.enabled === false &&
    toggleUndo.restored.spans === 1 && toggleUndo.restored.enabled === true,
    JSON.stringify(toggleUndo));

  check('no page errors', app.errors.length === 0, app.errors.join(' | '));
  check('no failed local requests', app.failed.length === 0, app.failed.join(' | '));
} finally {
  await app.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

process.exit(finish('section-number checks pass') ? 0 : 1);
