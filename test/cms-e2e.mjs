// End to end: the real editor, a real CMS plugin and the example host, over HTTP.
// The test serves the project files itself and forwards /api/* to the host, so the page and the
// host share one origin and the browser makes the same request a deployed page would.
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { startServer } from '../examples/cms/server.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png'
};
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>cms e2e</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<div id="editor"><p>E2E start</p></div>
<script src="/js/auroradocs.js"></script><script src="/js/aurora-format.js"></script>
<script src="/js/aurora-sanitize.js"></script><script src="/js/aurora-tables.js"></script>
<script src="/js/aurora-col-resize.js"></script><script src="/js/aurora-ui.js"></script>
<script src="/js/aurora-modals.js"></script><script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script src="/plugins/content-index/aurora-content-index.js"></script>
<script src="/plugins/content-meta/aurora-content-meta.js"></script>
<script src="/plugins/publish-queue/aurora-publish-queue.js"></script>
<script>
window.ready = AuroraDocs.create('#editor', {
  id: 'e2e-page', plugins: ['content-meta', 'publish-queue'], iconPath: '/icons/', langPath: '/lang/',
  pluginOptions: { publishQueue: { index: '/_pq/index.json', endpoint: '/api/notify' } },
  save: { url: '/api/pages/e2e-page', data: function (html, editor) { return editor.getData(); } }
}).then(function (ed) {
  window.ed = ed;
  window.readyEd = true;
  return ed;
});
</script></body></html>`;

const cmsDir = await fs.mkdtemp(path.join(os.tmpdir(), 'aurora-cms-e2e-'));
const cms = await startServer({ root: cmsDir, port: 0 });
const DEMO = '/_cms-e2e.html';
// Two due rows the dialog will send to the real /api/notify route.
const QUEUE = [
  { id: 'pub-1', title: 'Publish me', publishAt: '2020-01-01T00:00:00Z', status: 'scheduled', url: '/pages/pub-1/' },
  { id: 'e2e-page', title: 'E2E start', publishAt: '2020-02-01T00:00:00Z', status: 'scheduled' }
];
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    // The page and the host are one site, so the proxy is the site's own backend: no Origin.
    const headers = Object.assign({}, req.headers);
    delete headers.origin;
    delete headers.host;
    delete headers.connection;
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const upstream = await fetch(cms.url + req.url, {
      method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined
    });
    const body = Buffer.from(await upstream.arrayBuffer());
    const out = { 'content-type': upstream.headers.get('content-type') || 'application/json' };
    if (upstream.headers.get('etag')) out.etag = upstream.headers.get('etag');
    res.writeHead(upstream.status, out);
    res.end(body);
    return;
  }
  if (url.pathname === '/_pq/index.json') {
    res.writeHead(200, { 'content-type': MIME['.json'] });
    res.end(JSON.stringify(QUEUE));
    return;
  }
  if (url.pathname === DEMO) {
    res.writeHead(200, { 'content-type': MIME['.html'] });
    res.end(PAGE);
    return;
  }
  const file = path.join(ROOT, path.normalize(url.pathname));
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end(); return; }
  let body;
  try { body = await fs.readFile(file); } catch (e) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  res.end(body);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox']
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

const stored = async () => {
  const res = await fetch(cms.url + '/api/pages/e2e-page');
  return { res, json: await res.json() };
};

try {
  await page.goto(base + DEMO, { waitUntil: 'load' });
  await page.waitForFunction(() => window.readyEd, null, { timeout: 20000 });

  const created = await page.evaluate(async () => {
    window.ed.getPlugin('content-meta').set({
      slug: 'e2e-page', excerpt: 'Saved from the editor', tags: ['News', 'Guide']
    });
    await window.ed.save();
    return { state: window.ed._saveState, etag: window.ed._saveETag };
  });
  check('the editor saves without an error', created.state === 'saved' && !!created.etag, JSON.stringify(created));

  const first = await stored();
  check('the host stored the editor HTML',
    first.res.status === 200 && /E2E start/.test(first.json.page.html), JSON.stringify(first.json).slice(0, 240));
  check('the host stored the CMS data from the same save',
    first.json.page.data && first.json.page.data['cms.meta']
      && first.json.page.data['cms.meta'].slug === 'e2e-page'
      && first.json.page.data['cms.meta'].excerpt === 'Saved from the editor'
      && first.json.page.data['cms.meta'].tags.join(',') === 'News,Guide',
    JSON.stringify(first.json.page.data));

  const second = await page.evaluate(async () => {
    window.ed.setHTML('<p>Second body</p>');
    await window.ed.save();
    return { state: window.ed._saveState, etag: window.ed._saveETag };
  });
  const after = await stored();
  check('a second save replaces the page and keeps its data',
    second.state === 'saved' && /Second body/.test(after.json.page.html)
      && after.json.page.data['cms.meta'].slug === 'e2e-page'
      && after.json.page.updatedAt !== first.json.page.updatedAt,
    JSON.stringify(after.json).slice(0, 240));
  check('the page made no script error', errors.length === 0, errors.join(' | '));

  // The publish hook: the worker marks one page published, and the notice hook records an id once.
  const pub = { id: 'pub-1', html: '<p>Publish me</p>', data: {
    'cms.workflow': { status: 'scheduled', publishAt: '2026-01-01T00:00:00Z', reviewer: 'Ada', note: '', audit: [] }
  } };
  const createdPub = await fetch(cms.url + '/api/pages/pub-1', {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(pub)
  });
  check('the host stores a page with a workflow state', createdPub.status === 200, createdPub.status);
  const publishBody = { id: 'pub-1', publishedAt: '2026-01-01T00:00:00Z',
    publishId: 'pub-1@2026-01-01T00:00:00.000Z' };
  const published = await fetch(cms.url + '/api/publish', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(publishBody)
  });
  const publishedBody = await published.json();
  check('POST /api/publish marks the page published',
    published.status === 200 && publishedBody.ok === true, JSON.stringify(publishedBody));
  const afterPublish = await (await fetch(cms.url + '/api/pages/pub-1')).json();
  const workflow = afterPublish.page.data['cms.workflow'];
  check('the publish hook writes the status and an audit row',
    workflow.status === 'published' && workflow.audit.length === 1
    && workflow.audit[0].from === 'scheduled' && workflow.audit[0].to === 'published',
    JSON.stringify(workflow));
  // A lost reply makes the worker send the same entry again with the same publishId.
  const repeatPublish = await fetch(cms.url + '/api/publish', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(publishBody)
  });
  const repeatBody = await repeatPublish.json();
  const afterRepeat = await (await fetch(cms.url + '/api/pages/pub-1')).json();
  check('a repeat publishId is a no-op and adds no audit row',
    repeatPublish.status === 200 && repeatBody.duplicate === true
    && afterRepeat.page.data['cms.workflow'].audit.length === 1,
    JSON.stringify({ repeatBody, audit: afterRepeat.page.data['cms.workflow'].audit }));

  // The id file is bounded: the oldest ids go, and a recent repeat still finds its id.
  const idFile = path.join(cmsDir, 'publish-ids.json');
  // A second page is still scheduled, so the host accepts it; a published page would be refused.
  const capPage = { id: 'pub-cap', html: '<p>Cap</p>', data: {
    'cms.workflow': { status: 'scheduled', publishAt: '2026-01-01T00:00:00Z', reviewer: '', note: '', audit: [] }
  } };
  const createdCap = await fetch(cms.url + '/api/pages/pub-cap', {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(capPage)
  });
  const seenIds = JSON.parse(await fs.readFile(idFile, 'utf8'));
  const seed = {};
  for (let i = 0; i < 600; i++) seed['old-' + i] = { id: 'pub-1', at: '2020-01-01T00:00:00Z' };
  Object.assign(seed, seenIds);
  await fs.writeFile(idFile, JSON.stringify(seed));
  const newest = { id: 'pub-cap', publishedAt: '2026-01-02T00:00:00Z',
    publishId: 'pub-cap@2026-01-02T00:00:00.000Z' };
  const prunedPublish = await fetch(cms.url + '/api/publish', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(newest)
  });
  const storedIds = JSON.parse(await fs.readFile(idFile, 'utf8'));
  const repeatRecent = await fetch(cms.url + '/api/publish', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(publishBody)
  });
  const repeatRecentBody = await repeatRecent.json();
  check('the publish id file keeps the newest 500 ids and still ignores a recent repeat',
    createdCap.status === 200 && prunedPublish.status === 200 && Object.keys(storedIds).length === 500
    && !('old-0' in storedIds) && !!storedIds[newest.publishId]
    && !!storedIds[publishBody.publishId] && repeatRecentBody.duplicate === true,
    JSON.stringify({ count: Object.keys(storedIds).length, old: 'old-0' in storedIds,
      newest: !!storedIds[newest.publishId], repeat: repeatRecentBody.duplicate }));

  // A stale queue row must not publish a page that is still a draft.
  const draftPage = { id: 'pub-draft', html: '<p>Draft</p>', data: {
    'cms.workflow': { status: 'draft', publishAt: '', reviewer: '', note: '', audit: [] }
  } };
  const createdDraft = await fetch(cms.url + '/api/pages/pub-draft', {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(draftPage)
  });
  const draftPublishId = 'pub-draft@2026-01-01T00:00:00.000Z';
  const refusedPublish = await fetch(cms.url + '/api/publish', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: 'pub-draft', publishedAt: '2026-01-01T00:00:00Z', publishId: draftPublishId })
  });
  const refusedBody = await refusedPublish.json();
  const draftAfter = await (await fetch(cms.url + '/api/pages/pub-draft')).json();
  const idsAfterRefusal = JSON.parse(await fs.readFile(idFile, 'utf8'));
  check('the host refuses to publish a page that is not scheduled',
    createdDraft.status === 200 && refusedPublish.status === 409
      && /not scheduled/.test(refusedBody.error)
      && draftAfter.page.data['cms.workflow'].status === 'draft'
      && draftAfter.page.data['cms.workflow'].audit.length === 0
      && !(draftPublishId in idsAfterRefusal),
    JSON.stringify({ status: refusedPublish.status, refusedBody, workflow: draftAfter.page.data['cms.workflow'] }));

  const notice = await fetch(cms.url + '/api/notify', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ noticeId: 'notice-1', due: [{ id: 'pub-1' }] })
  });
  const noticeBody = await notice.json();
  const againNotice = await fetch(cms.url + '/api/notify', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ noticeId: 'notice-1', due: [{ id: 'pub-1' }] })
  });
  const againBody = await againNotice.json();
  check('POST /api/notify records a notice and ignores its repeat',
    notice.status === 200 && noticeBody.count === 1
    && againNotice.status === 200 && againBody.duplicate === true, JSON.stringify({ noticeBody, againBody }));
  const compact = await fetch(cms.url + '/api/notify', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ noticeId: 'notice-2', ids: ['pub-1'], total: 1, compact: true })
  });
  check('the notice hook accepts the compact ids form', compact.status === 200,
    compact.status);

  // The dialog's own notice must pass the real route, not only a body written by hand.
  await page.evaluate(() => window.ed.runCommand('publishQueue'));
  await page.waitForSelector('.aurora-dialog-foot .aurora-primary:not([disabled])', { timeout: 5000 });
  await page.click('.aurora-dialog-foot .aurora-primary');
  await page.click('.aurora-dialog-foot .aurora-primary');
  await page.waitForFunction(() => /accepted/i.test((document.querySelector('.aurora-pq-msg') || {}).textContent || ''),
    null, { timeout: 5000 });
  const notices = JSON.parse(await fs.readFile(path.join(cmsDir, 'notices.json'), 'utf8'));
  const dialogIds = Object.keys(notices).filter((id) => id !== 'notice-1' && id !== 'notice-2');
  check('the dialog notice is accepted by the real /api/notify route',
    dialogIds.length === 1 && notices[dialogIds[0]].count === 2, JSON.stringify(notices));

  // Notice ids are bounded like publish ids.
  const noticeFile = path.join(cmsDir, 'notices.json');
  const currentNotices = JSON.parse(await fs.readFile(noticeFile, 'utf8'));
  const seededNotices = {};
  for (let i = 0; i < 600; i++) seededNotices['old-' + i] = { at: '2020-01-01T00:00:00Z', count: 1 };
  Object.assign(seededNotices, currentNotices);
  await fs.writeFile(noticeFile, JSON.stringify(seededNotices));
  const pruneNotice = await fetch(cms.url + '/api/notify', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ noticeId: 'notice-3', ids: ['pub-1'] })
  });
  const prunedNotices = JSON.parse(await fs.readFile(noticeFile, 'utf8'));
  check('the notice id file keeps the newest 500 ids',
    pruneNotice.status === 200 && Object.keys(prunedNotices).length === 500
      && !('old-0' in prunedNotices) && !!prunedNotices['notice-1'] && !!prunedNotices['notice-3'],
    JSON.stringify({ count: Object.keys(prunedNotices).length, old: 'old-0' in prunedNotices }));
  check('the dialog made no script error', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
  await cms.close();
  await fs.rm(cmsDir, { recursive: true, force: true });
}

console.log(ok + '/' + total + ' CMS end-to-end checks pass');
process.exit(ok === total ? 0 : 1);
