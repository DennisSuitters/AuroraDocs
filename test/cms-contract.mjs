// The example CMS host: one page round-trip, stale-write protection, payload validation and
// redirect rules. Node only; no browser.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../examples/cms/server.mjs';

let passed = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) passed++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'aurora-cms-'));
const cms = await startServer({ root: dir, port: 0 });
const base = cms.url;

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

  const pages = await call('GET', '/api/pages');
  check('the page list has title, slug, status and stamp',
    pages.status === 200 && pages.json.pages.length === 1
    && pages.json.pages[0].id === 'about' && pages.json.pages[0].title === 'About'
    && pages.json.pages[0].slug === 'new-page' && pages.json.pages[0].status === 'published'
    && pages.json.pages[0].updatedAt === stamp, JSON.stringify(pages.json));

  const stale = await call('PUT', '/api/pages/about',
    Object.assign({}, payload, { updatedAt: '2000-01-01T00:00:00.000Z' }));
  check('a stale updatedAt is refused with 409', stale.status === 409 && stale.json.ok === false
    && stale.json.updatedAt === stamp, JSON.stringify(stale.json));

  const noStamp = await call('PUT', '/api/pages/about', payload);
  check('replacing a page without updatedAt is refused', noStamp.status === 409, JSON.stringify(noStamp.json));

  const good = await call('PUT', '/api/pages/about',
    Object.assign({}, payload, { html: '<p>Changed</p>', updatedAt: stamp }));
  check('the current updatedAt allows the save', good.status === 200 && good.json.ok === true);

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

  const missing = await call('GET', '/api/pages/nope');
  check('a missing page is 404', missing.status === 404, String(missing.status));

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
  await cms.close();
  await fs.rm(dir, { recursive: true, force: true });
}

console.log(passed + '/' + total + ' CMS contract checks pass');
process.exit(passed === total ? 0 : 1);
