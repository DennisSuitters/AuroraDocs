import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const b = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
let ok = true;
const note = (name, pass, x = '') => {
  if (!pass) ok = false;
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + name + (x ? '  ' + x : ''));
};

await p.setContent('<!doctype html><html lang="en"><head><meta charset="utf-8"></head>' +
  '<body><div id="rev-editor"></div></body></html>');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await p.addScriptTag({ path: path.join(root, 'dist/auroradocs.min.js') });
await p.addScriptTag({ path: path.join(root, 'plugins/content-meta/aurora-content-meta.js') });
await p.addScriptTag({ path: path.join(root, 'plugins/workflow/aurora-workflow.js') });
await p.addScriptTag({ path: path.join(root, 'plugins/revisions/aurora-revisions.js') });
await p.evaluate(() => {
  AuroraDocs.create(document.getElementById('rev-editor'), {
    id: 'revisions-data-test',
    plugins: ['content-meta', 'workflow', 'revisions'],
    initialContent: '<p>First body</p>'
  });
  window.__ed = AuroraDocs.get(document.getElementById('rev-editor'));
});
await p.waitForFunction(() => window.__ed && window.__ed.getPlugin('revisions'), null, { timeout: 10000 });

// A snapshot carries the CMS data beside the HTML.
const first = await p.evaluate(() => {
  const ed = window.__ed;
  ed.getPlugin('content-meta').set({ slug: 'first', tags: ['News'] });
  ed.getPlugin('workflow').set({ status: 'draft', note: 'first draft' });
  ed.setData('other.key', 'keep');
  const rev = ed.getPlugin('revisions').snapshot('first');
  return {
    id: rev && rev.id,
    keys: rev && rev.data ? Object.keys(rev.data).sort() : [],
    slug: rev && rev.data && rev.data['cms.meta'] ? rev.data['cms.meta'].slug : null,
    status: rev && rev.data && rev.data['cms.workflow'] ? rev.data['cms.workflow'].status : null,
    other: rev && rev.data ? Object.prototype.hasOwnProperty.call(rev.data, 'other.key') : true
  };
});
note('a snapshot stores the current CMS data', !!first.id && first.slug === 'first'
  && first.status === 'draft', JSON.stringify(first));
note('the snapshot keeps cms. keys only, not other editor data',
  first.keys.indexOf('cms.meta') >= 0 && first.keys.indexOf('cms.workflow') >= 0 && first.other === false,
  JSON.stringify(first.keys));

// Change the body, the slug and the workflow, then restore the first snapshot.
const restored = await p.evaluate((id) => {
  const ed = window.__ed;
  ed.setHTML('<p>Second body</p>');
  ed.getPlugin('content-meta').set({ slug: 'second', tags: ['Later'] });
  ed.getPlugin('workflow').set({ status: 'published' });
  ed.setData('cms.later', 'added after the snapshot');
  const changed = {
    slug: ed.getData('cms.meta').slug,
    status: ed.getData('cms.workflow').status,
    later: ed.getData('cms.later')
  };
  const ok = ed.getPlugin('revisions').restore(id);
  return {
    changed,
    ok,
    html: ed.getHTML(),
    meta: ed.getData('cms.meta'),
    status: ed.getData('cms.workflow').status,
    note: ed.getData('cms.workflow').note,
    later: ed.getData('cms.later'),
    other: ed.getData('other.key')
  };
}, first.id);
note('the document, slug, workflow and CMS data all changed before the restore',
  restored.changed.slug === 'second' && restored.changed.status === 'published'
  && restored.changed.later === 'added after the snapshot', JSON.stringify(restored.changed));
note('restoring puts the old body back', restored.ok === true && restored.html.indexOf('First body') >= 0,
  restored.html);
note('restoring puts the old slug and tags back', restored.meta && restored.meta.slug === 'first'
  && restored.meta.tags.length === 1 && restored.meta.tags[0] === 'News', JSON.stringify(restored.meta));
note('restoring puts the old workflow state back', restored.status === 'draft' && restored.note === 'first draft',
  JSON.stringify({ status: restored.status, note: restored.note }));
note('a CMS key added after the snapshot does not survive the restore', restored.later === null,
  'later=' + JSON.stringify(restored.later));
note('data that is not a cms. key is left alone', restored.other === 'keep', 'other=' + String(restored.other));

// A revision saved before this change has no data. Restoring it must leave the data alone.
await p.evaluate(() => {
  const host = document.createElement('div');
  host.id = 'rev-legacy';
  document.body.appendChild(host);
  AuroraDocs.create(host, {
    id: 'revisions-legacy-test',
    plugins: ['content-meta', 'revisions'],
    initialContent: '<p>Current body</p>',
    pluginOptions: {
      revisions: {
        docId: 'legacy',
        storage: {
          load: function () {
            return [{ id: 77, label: 'legacy', at: Date.now(), html: '<p>Legacy body</p>' }];
          },
          save: function () { /* the test keeps the list in memory */ }
        }
      }
    }
  });
});
await p.waitForFunction(() => {
  const ed = AuroraDocs.get(document.getElementById('rev-legacy'));
  return ed && ed.getPlugin('content-meta') && ed.getPlugin('revisions');
}, null, { timeout: 10000 });
const legacy = await p.evaluate(() => {
  const ed = AuroraDocs.get(document.getElementById('rev-legacy'));
  ed.getPlugin('content-meta').set({ slug: 'keep-me' });
  ed.setData('cms.extra', { a: 1 });
  const ok = ed.getPlugin('revisions').restore(77);
  return {
    ok,
    html: ed.getHTML(),
    slug: ed.getData('cms.meta').slug,
    extra: ed.getData('cms.extra')
  };
});
note('an old revision without data still restores its HTML',
  legacy.ok === true && legacy.html.indexOf('Legacy body') >= 0, legacy.html);
note('an old revision without data leaves the current CMS data alone',
  legacy.slug === 'keep-me' && legacy.extra && legacy.extra.a === 1, JSON.stringify(legacy));

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS revisions data' : 'FAIL revisions data');
await b.close();
process.exit(ok ? 0 : 1);
