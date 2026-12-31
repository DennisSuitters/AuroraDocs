// The example CMS host: one page round-trip, stale-write protection, payload validation and
// redirect rules. Node only; no browser.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { startServer, LIMITS } from '../examples/cms/server.mjs';

let passed = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) passed++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'aurora-cms-'));
const cms = await startServer({ root: dir, port: 0 });
const base = cms.url;
let auth = null;
let authDir = null;

function chunkedMultipart(host, route, bytes) {
  const url = new URL(route, host);
  const boundary = '----auroraSecurityBoundary';
  const head = '--' + boundary + '\r\nContent-Disposition: form-data; name="content"\r\n\r\n';
  const tail = '\r\n--' + boundary + '--\r\n';
  return new Promise((resolve, reject) => {
    let status = 0;
    const req = http.request({
      hostname: url.hostname, port: url.port, path: url.pathname, method: 'POST',
      headers: { 'content-type': 'multipart/form-data; boundary=' + boundary, 'transfer-encoding': 'chunked' }
    }, (res) => {
      status = res.statusCode;
      res.resume();
      res.on('end', () => resolve(status));
    });
    req.on('error', (err) => {
      if (status || err.code === 'EPIPE' || err.code === 'ECONNRESET') resolve(status);
      else reject(err);
    });
    req.write(head);
    for (let i = 0; i < bytes.length; i += 1024 * 1024) req.write(bytes.subarray(i, i + 1024 * 1024));
    req.write(tail);
    req.end();
  });
}

async function call(method, route, body, headers) {
  const res = await fetch(base + route, {
    method,
    headers: Object.assign(body === undefined ? {} : { 'content-type': 'application/json' }, headers || {}),
    body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body))
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* text route */ }
  return { status: res.status, headers: res.headers, json, text };
}

const data = {
  'cms.meta': { slug: 'new-page', excerpt: 'About us', canonical: '', socialImage: '', tags: ['news'] },
  'cms.workflow': { status: 'published', publishAt: '', reviewer: '', note: '', audit: [] },
  'cms.slugHistory': { current: 'new-page', entries: [{ from: 'old-page', to: 'new-page', at: '2026-01-01T00:00:00.000Z' }] },
  'cms.translations': { source: 'en', versions: [{ locale: 'de', id: '', title: 'Über uns', url: '/de/' }] },
  'cms.relations': [{ id: 'pricing', title: 'Pricing', path: '/pricing/' }],
  'cms.taxonomy': { terms: ['News', 'Guide'] }
};
const payload = { id: 'about', html: '<h1>About</h1><p>Hello</p>', data };

try {
  const first = await call('PUT', '/api/pages/about', payload);
  check('a valid page is saved', first.status === 200 && first.json.ok === true
    && !!first.json.page.updatedAt, JSON.stringify(first.json));
  const stamp = first.json.page.updatedAt;

  const headers = first.headers;
  check('responses carry the security headers',
    headers.get('content-security-policy') === "default-src 'none'"
    && headers.get('x-content-type-options') === 'nosniff'
    && headers.get('access-control-allow-origin') === null);

  const read = await call('GET', '/api/pages/about');
  check('the page reads back with its html and data',
    read.status === 200 && read.json.page.html === payload.html
    && JSON.stringify(read.json.page.data) === JSON.stringify(data), JSON.stringify(read.json).slice(0, 200));

  check('the page response carries an ETag', read.headers.get('etag') === '"' + stamp + '"',
    String(read.headers.get('etag')));

  const held = await call('GET', '/api/pages/about', undefined, { 'if-none-match': '"' + stamp + '"' });
  check('a GET with the held ETag is 304 with no body',
    held.status === 304 && held.text === '' && held.headers.get('etag') === '"' + stamp + '"'
    && held.headers.get('content-type') === null, held.status + ' ' + JSON.stringify(held.headers.get('content-type')));
  const staleTag = await call('GET', '/api/pages/about', undefined,
    { 'if-none-match': '"2000-01-01T00:00:00.000Z", "other"' });
  check('a GET with a stale ETag list returns the page', staleTag.status === 200
    && staleTag.json.page.html === payload.html, String(staleTag.status));

  const pages = await call('GET', '/api/pages');
  check('the page list has title, slug, status and stamp',
    pages.status === 200 && pages.json.pages.length === 1
    && pages.json.pages[0].id === 'about' && pages.json.pages[0].title === 'About'
    && pages.json.pages[0].slug === 'new-page' && pages.json.pages[0].status === 'published'
    && pages.json.pages[0].updatedAt === stamp, JSON.stringify(pages.json));

  const dirty = await call('PUT', '/api/pages/dirty', {
    id: 'dirty', html: '<p onclick="alert(1)">Hi</p><script>alert(2)</script><a href="javascript:alert(3)">x</a>', data: {}
  });
  const dirtyRead = await call('GET', '/api/pages/dirty');
  check('stored HTML is sanitised on write',
    dirty.status === 200 && dirtyRead.status === 200 && /<p>Hi<\/p>/.test(dirtyRead.json.page.html || '')
      && !/onclick|<script|javascript:/i.test(dirtyRead.json.page.html || ''),
    JSON.stringify(dirtyRead.json).slice(0, 300));

  const embedHtml = '<p>Before</p>'
    + '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" title="Video" onload="alert(1)">'
    + '<img src=x onerror="alert(2)"><script>alert(3)</script></iframe>'
    + '<iframe src="https://evil.example/"></iframe><p>After</p>';
  const embedSave = await call('PUT', '/api/pages/embed', { id: 'embed', html: embedHtml, data: {} });
  const embedRead = await call('GET', '/api/pages/embed');
  const storedEmbed = embedRead.json && embedRead.json.page ? embedRead.json.page.html : '';
  check('stored HTML keeps a bare YouTube embed and drops other iframes',
    embedSave.status === 200 && embedRead.status === 200
      && /<iframe src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ"[^>]*><\/iframe>/.test(storedEmbed)
      && /<p>Before<\/p>/.test(storedEmbed) && /<p>After<\/p>/.test(storedEmbed)
      && !/<img|<script|onload|onerror|evil\.example/i.test(storedEmbed),
    JSON.stringify(storedEmbed));

  const stale = await call('PUT', '/api/pages/about',
    Object.assign({}, payload, { updatedAt: '2000-01-01T00:00:00.000Z' }));
  check('a stale updatedAt is refused with 409', stale.status === 409 && stale.json.ok === false
    && stale.json.updatedAt === stamp, JSON.stringify(stale.json));

  const noStamp = await call('PUT', '/api/pages/about', payload);
  check('replacing a page without updatedAt is refused', noStamp.status === 409, JSON.stringify(noStamp.json));

  const good = await call('PUT', '/api/pages/about',
    Object.assign({}, payload, { html: '<p>Changed</p>', updatedAt: stamp }));
  check('the current updatedAt allows the save', good.status === 200 && good.json.ok === true,
    good.status + ' ' + good.text);
  const goodStamp = good.json.page.updatedAt;
  check('a successful save returns the new ETag', good.headers.get('etag') === '"' + goodStamp + '"',
    String(good.headers.get('etag')));

  const staleMatch = await call('PUT', '/api/pages/about',
    Object.assign({}, payload, { html: '<p>Mine</p>' }), { 'if-match': '"2000-01-01T00:00:00.000Z"' });
  check('a stale If-Match is refused with 412 and the current ETag',
    staleMatch.status === 412 && staleMatch.headers.get('etag') === '"' + goodStamp + '"'
    && staleMatch.json.updatedAt === goodStamp, JSON.stringify(staleMatch.json));

  const matched = await call('PUT', '/api/pages/about',
    Object.assign({}, payload, { html: '<p>Matched</p>' }), { 'if-match': '"' + goodStamp + '"' });
  check('a matching If-Match saves without updatedAt', matched.status === 200 && matched.json.ok === true,
    JSON.stringify(matched.json));
  const matchedStamp = matched.json.page.updatedAt;

  const bothHeaders = await call('PUT', '/api/pages/about',
    Object.assign({}, payload, { html: '<p>Both</p>' }),
    { 'if-match': '"' + matchedStamp + '"', 'if-none-match': '*' });
  check('If-Match and If-None-Match together are refused', bothHeaders.status === 400
    && /If-None-Match/.test(bothHeaders.json.error || ''), JSON.stringify(bothHeaders.json));

  const createNew = new FormData();
  createNew.append('content', '<p>Created once</p>');
  const createRes = await fetch(base + '/api/pages/created', {
    method: 'POST', body: createNew, headers: { 'if-none-match': '*' }
  });
  check('a create-only save makes a new page', createRes.status === 200
    && (await createRes.json()).ok === true, String(createRes.status));
  const createAgain = new FormData();
  createAgain.append('content', '<p>Created twice</p>');
  const createAgainRes = await fetch(base + '/api/pages/created', {
    method: 'POST', body: createAgain, headers: { 'if-none-match': '*' }
  });
  const createAgainJson = await createAgainRes.json();
  check('a create-only save on an existing page gets 412 and its ETag',
    createAgainRes.status === 412 && createAgainRes.headers.get('etag') === '"' + createAgainJson.updatedAt + '"',
    JSON.stringify(createAgainJson));

  const form = new FormData();
  form.append('content', '<p>Saved from the editor</p>');
  const formRes = await fetch(base + '/api/pages/about', {
    method: 'POST', body: form, headers: { 'if-match': '"' + matchedStamp + '"' }
  });
  const formJson = await formRes.json();
  check('the editor FormData save is accepted', formRes.status === 200 && formJson.ok === true
    && formRes.headers.get('etag') === '"' + formJson.page.updatedAt + '"', JSON.stringify(formJson));
  const afterForm = await call('GET', '/api/pages/about');
  check('the FormData save keeps the stored data', afterForm.json.page.html === '<p>Saved from the editor</p>'
    && JSON.stringify(afterForm.json.page.data) === JSON.stringify(data),
    JSON.stringify(afterForm.json).slice(0, 200));

  const changed = Object.assign({}, data, {
    'cms.meta': { slug: 'from-editor', excerpt: 'New', canonical: '', socialImage: '', tags: [] }
  });
  const withData = new FormData();
  withData.append('content', '<p>Data from the editor</p>');
  withData.append('data', JSON.stringify(changed));
  const dataRes = await fetch(base + '/api/pages/about', {
    method: 'POST', body: withData, headers: { 'if-match': formRes.headers.get('etag') }
  });
  const dataJson = await dataRes.json();
  const afterData = await call('GET', '/api/pages/about');
  check('the FormData save carries the editor data field', dataRes.status === 200 && dataJson.ok === true
    && JSON.stringify(afterData.json.page.data) === JSON.stringify(changed),
    JSON.stringify(afterData.json).slice(0, 200));

  const noToken = new FormData();
  noToken.append('content', '<p>No token</p>');
  const noTokenRes = await fetch(base + '/api/pages/about', { method: 'POST', body: noToken });
  const noTokenJson = await noTokenRes.json();
  check('a FormData save without a token on an existing page gets 412',
    noTokenRes.status === 412 && noTokenRes.headers.get('etag') === afterData.headers.get('etag'),
    JSON.stringify(noTokenJson));

  const fresh = new FormData();
  fresh.append('content', '<p>Fresh page</p>');
  const freshRes = await fetch(base + '/api/pages/fresh', { method: 'POST', body: fresh });
  check('a new page saves without a token', freshRes.status === 200 && freshRes.headers.get('etag')
    && (await freshRes.json()).ok === true);

  const badId = await call('PUT', '/api/pages/Bad_ID', Object.assign({}, payload, { id: 'Bad_ID' }));
  check('a bad page id is refused', badId.status === 400, JSON.stringify(badId.json));

  const mismatch = await call('PUT', '/api/pages/about',
    Object.assign({}, payload, { id: 'other', updatedAt: good.json.page.updatedAt }));
  check('the body id must match the address', mismatch.status === 400, JSON.stringify(mismatch.json));

  const unknown = JSON.parse(JSON.stringify(payload));
  unknown.data['cms.evil'] = { bad: true };
  const unknownRes = await call('PUT', '/api/pages/about',
    Object.assign(unknown, { updatedAt: good.json.page.updatedAt }));
  check('an unknown data key is refused', unknownRes.status === 400
    && /unknown data key/.test(unknownRes.json.error || ''), JSON.stringify(unknownRes.json));

  const badMeta = JSON.parse(JSON.stringify(payload));
  badMeta.data['cms.meta'].slug = 'Not A Slug';
  const badMetaRes = await call('PUT', '/api/pages/about',
    Object.assign(badMeta, { updatedAt: good.json.page.updatedAt }));
  check('a bad metadata slug is refused', badMetaRes.status === 400
    && /slug/.test(badMetaRes.json.error || ''), JSON.stringify(badMetaRes.json));

  const tooMuchHtml = await call('PUT', '/api/pages/big',
    { id: 'big', html: 'x'.repeat(2000001), data: {} });
  check('html over the limit is refused', tooMuchHtml.status === 400
    && /html/.test(tooMuchHtml.json.error || ''), JSON.stringify(tooMuchHtml.json));

  const tooBig = await call('PUT', '/api/pages/big', 'x'.repeat(5 * 1024 * 1024 + 100));
  check('a body over 5 MB is refused with 413', tooBig.status === 413, String(tooBig.status));
  const bigForm = new FormData();
  bigForm.append('content', 'x'.repeat(5 * 1024 * 1024 + 100));
  const bigFormRes = await fetch(base + '/api/pages/big-form', { method: 'POST', body: bigForm });
  check('a multipart body over 5 MB is refused with 413', bigFormRes.status === 413, String(bigFormRes.status));
  const chunked = await chunkedMultipart(base, '/api/pages/chunked', Buffer.alloc(6 * 1024 * 1024, 0x61));
  check('a chunked multipart body over 5 MB is refused with 413', chunked === 413, String(chunked));

  const siteBase = await fs.mkdtemp(path.join(os.tmpdir(), 'aurora-cms-site-'));
  const siteRoot = path.join(siteBase, 'site');
  await fs.mkdir(siteRoot, { recursive: true });
  await fs.writeFile(path.join(siteBase, 'secret.txt'), 'TOP SECRET');
  await fs.symlink(path.join(siteBase, 'secret.txt'), path.join(siteRoot, 'leak.txt'));
  let siteServer = null;
  try {
    siteServer = await startServer({ root: path.join(siteBase, 'data'), port: 0, site: siteRoot });
    const leaked = await fetch(siteServer.url + '/leak.txt');
    check('a symlink outside the site folder is not served', leaked.status === 403 || leaked.status === 404, String(leaked.status));
  } finally {
    if (siteServer) await siteServer.close();
    await fs.rm(siteBase, { recursive: true, force: true });
  }

  const missing = await call('GET', '/api/pages/nope');
  check('a missing page is 404', missing.status === 404, String(missing.status));

  await fs.writeFile(path.join(dir, 'pages', 'broken.json'), '{not json');
  const broken = await call('GET', '/api/pages/broken');
  check('a corrupt page file is a 500, not a 404', broken.status === 500
    && /JSON/.test(broken.json.error || ''), JSON.stringify(broken.json));
  const listWithBroken = await call('GET', '/api/pages');
  check('a corrupt page is skipped by the page list', listWithBroken.status === 200
    && !listWithBroken.json.pages.some((page) => page.id === 'broken'),
    JSON.stringify(listWithBroken.json.pages));
  check('the page list names the corrupt file under skipped',
    Array.isArray(listWithBroken.json.skipped)
    && listWithBroken.json.skipped.some((row) => row.id === 'broken' && typeof row.error === 'string' && row.error.length > 0),
    JSON.stringify(listWithBroken.json.skipped));

  // A second host needs a bearer token for writes and refuses a cross-site Origin.
  authDir = await fs.mkdtemp(path.join(os.tmpdir(), 'aurora-cms-auth-'));
  auth = await startServer({ root: authDir, port: 0, token: 'secret' });
  const authForm = (text) => { const form = new FormData(); form.append('content', text); return form; };
  const noAuth = await fetch(auth.url + '/api/pages/secure', { method: 'POST', body: authForm('<p>No auth</p>') });
  const noAuthJson = await noAuth.json();
  check('a write without the token gets 401', noAuth.status === 401
    && noAuthJson.error === 'missing or bad token', JSON.stringify(noAuthJson));
  const notStored = await fetch(auth.url + '/api/pages/secure');
  check('a refused write stores nothing', notStored.status === 404, String(notStored.status));
  const withAuth = await fetch(auth.url + '/api/pages/secure', {
    method: 'POST', body: authForm('<p>Secure</p>'), headers: { authorization: 'Bearer secret' }
  });
  check('a write with the bearer token saves', withAuth.status === 200, String(withAuth.status));
  const crossOrigin = await fetch(auth.url + '/api/pages/secure', {
    method: 'POST', body: authForm('<p>Cross</p>'),
    headers: { authorization: 'Bearer secret', origin: 'https://evil.example' }
  });
  const crossJson = await crossOrigin.json();
  check('a cross-origin write gets 403', crossOrigin.status === 403
    && crossJson.error === 'cross-origin write refused', JSON.stringify(crossJson));
  const sameOrigin = await fetch(auth.url + '/api/pages/secure', {
    method: 'POST', body: authForm('<p>Same</p>'),
    headers: { authorization: 'Bearer secret', origin: auth.url, 'if-match': withAuth.headers.get('etag') }
  });
  check('a write from the same origin saves', sameOrigin.status === 200, String(sameOrigin.status));
  await auth.close();
  await fs.rm(authDir, { recursive: true, force: true });
  auth = null;
  authDir = null;

  const tags = (n) => Array.from({ length: n }, (_, i) => 'tag' + i);
  const meta = (list) => ({ slug: 'limits', excerpt: '', canonical: '', socialImage: '', tags: list });
  const atLimit = await call('PUT', '/api/pages/limits',
    { id: 'limits', html: '<p>x</p>', data: { 'cms.meta': meta(tags(50)) } });
  check('50 tags are accepted', atLimit.status === 200, JSON.stringify(atLimit.json));
  const overTags = await call('PUT', '/api/pages/limits',
    { id: 'limits', html: '<p>x</p>', data: { 'cms.meta': meta(tags(51)) }, updatedAt: atLimit.json.page.updatedAt });
  check('51 tags are refused', overTags.status === 400 && /tags/.test(overTags.json.error || ''),
    JSON.stringify(overTags.json));

  const terms = (n) => Array.from({ length: n }, (_, i) => 'term' + i);
  const termsAt = await call('PUT', '/api/pages/terms',
    { id: 'terms', html: '<p>x</p>', data: { 'cms.taxonomy': { terms: terms(500) } } });
  check('500 terms are accepted', termsAt.status === 200, JSON.stringify(termsAt.json));
  const termsOver = await call('PUT', '/api/pages/terms',
    { id: 'terms', html: '<p>x</p>', data: { 'cms.taxonomy': { terms: terms(501) } }, updatedAt: termsAt.json.page.updatedAt });
  check('501 terms are refused', termsOver.status === 400 && /terms/.test(termsOver.json.error || ''),
    JSON.stringify(termsOver.json));

  const schema = JSON.parse(await fs.readFile(new URL('../examples/cms/schema.json', import.meta.url), 'utf8'));
  check('LIMITS matches the schema', LIMITS.html === schema.properties.html.maxLength
    && LIMITS.tags === schema.definitions.meta.properties.tags.maxItems
    && LIMITS.terms === schema.definitions.taxonomy.properties.terms.maxItems, JSON.stringify(LIMITS));

  const jsonRules = await call('GET', '/api/redirects?format=json');
  check('the redirect list names the old and new path',
    jsonRules.status === 200 && jsonRules.json.redirects.length === 1
    && jsonRules.json.redirects[0].from === '/old-page' && jsonRules.json.redirects[0].to === '/new-page',
    JSON.stringify(jsonRules.json));

  const htaccess = await call('GET', '/api/redirects?format=htaccess');
  check('htaccess rules use Redirect 301', htaccess.status === 200
    && htaccess.text.indexOf('Redirect 301 /old-page /new-page') >= 0, htaccess.text);

  const nginx = await call('GET', '/api/redirects?format=nginx');
  check('nginx rules use rewrite permanent', nginx.status === 200
    && nginx.text.indexOf('rewrite ^/old-page/?$ /new-page permanent;') >= 0, nginx.text);

  const badFormat = await call('GET', '/api/redirects?format=apache');
  check('an unknown redirect format is refused', badFormat.status === 400, JSON.stringify(badFormat.json));

  const unknownRoute = await call('GET', '/api/nothing');
  check('an unknown route is 404', unknownRoute.status === 404, String(unknownRoute.status));

  const top = await call('PUT', '/api/pages/about', Object.assign({}, payload, { extra: true }));
  check('an unknown top-level field is refused', top.status === 400, JSON.stringify(top.json));
} catch (err) {
  check('the contract test ran without an exception', false, err && err.message);
  assert.ok(false, err);
} finally {
  if (auth) await auth.close();
  if (authDir) await fs.rm(authDir, { recursive: true, force: true });
  await cms.close();
  await fs.rm(dir, { recursive: true, force: true });
}

console.log(passed + '/' + total + ' CMS contract checks pass');
process.exit(passed === total ? 0 : 1);
