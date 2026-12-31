// The shared plugin network helper: explicit cookie opt-in, URL scheme checks, response MIME
// checks, streaming size caps and the JSON/text readers built on them. Plugin source files are
// checked too, so a new raw fetch() in a migrated plugin fails here.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || detail === undefined ? '' : '  ' + detail));
};

const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
dom.window.eval(fs.readFileSync(path.join(ROOT, 'js/auroradocs.js'), 'utf8'));
const AD = dom.window.AuroraDocs;

function bytes(values) { return new dom.window.Uint8Array(values); }
function textBytes(text) { return bytes(Array.from(Buffer.from(String(text), 'utf8'))); }
function makeHeaders(map) {
  const lower = {};
  Object.keys(map || {}).forEach((key) => { lower[key.toLowerCase()] = map[key]; });
  return { get: (name) => Object.prototype.hasOwnProperty.call(lower, String(name).toLowerCase()) ? lower[String(name).toLowerCase()] : null };
}

function fakeResponse(info) {
  const meta = info || {};
  const state = { reads: 0, canceled: false, bodyCanceled: false };
  const chunks = (meta.chunks || []).slice();
  const headers = makeHeaders(meta.headers || {});
  let at = 0;
  const response = {
    ok: meta.ok === undefined ? true : !!meta.ok,
    status: meta.status === undefined ? 200 : meta.status,
    headers: meta.noHeaders ? undefined : headers
  };
  if (meta.json !== undefined) response.json = () => Promise.resolve(meta.json);
  if (meta.text !== undefined) response.text = () => Promise.resolve(meta.text);
  if (meta.chunks) {
    response.body = {
      getReader() {
        return {
          read() {
            state.reads++;
            if (state.canceled) return Promise.resolve({ done: true });
            if (at < chunks.length) return Promise.resolve({ done: false, value: chunks[at++] });
            return Promise.resolve({ done: true });
          },
          cancel() { state.canceled = true; return Promise.resolve(); }
        };
      },
      cancel() { state.bodyCanceled = true; state.canceled = true; return Promise.resolve(); }
    };
  }
  return { response, state };
}

async function expectReject(promise, pattern, label, detail) {
  let error = null;
  try { await promise; } catch (err) { error = err; }
  check(label, !!error && pattern.test(String(error.message || error)), detail || (error && error.message));
}

// --- request(): URL policy, cookies, HTTP and MIME checks ---------------------------------
{
  const calls = [];
  let next = fakeResponse({ headers: { 'content-type': 'application/json; charset=utf-8' }, json: { a: 1 } });
  dom.window.fetch = (url, init) => { calls.push({ url, init }); return Promise.resolve(next.response); };
  await AD.request('https://example.test/api.json');
  check('request defaults to no cookies', calls[0] && calls[0].init.credentials === 'omit', JSON.stringify(calls[0] && calls[0].init));
  await AD.request('/same.json', { credentials: 'same-origin' });
  check('request forwards an explicit cookie opt-in', calls[1] && calls[1].init.credentials === 'same-origin');
  await AD.request('relative.json', { method: 'POST', headers: { 'X-Test': '1' }, body: 'x', cache: 'no-store', ok: false });
  check('request forwards the fetch options it understands',
    calls[2].init.method === 'POST' && calls[2].init.headers['X-Test'] === '1'
      && calls[2].init.body === 'x' && calls[2].init.cache === 'no-store');
}

{
  const calls = [];
  dom.window.fetch = (url, init) => { calls.push({ url, init }); return Promise.resolve(fakeResponse({ json: {} }).response); };
  for (const url of ['javascript:alert(1)', 'data:text/html,<script>', 'file:///etc/passwd', 'mailto:a@b.example', 'java\nscript:alert(1)']) {
    await expectReject(AD.request(url), /unsafe URL/, 'request refuses ' + url.split(':')[0] + ': URLs');
  }
  check('a refused URL never reaches fetch', calls.length === 0, String(calls.length));
  for (const url of ['/api/x.json', 'api/x.json', './api/x.json', '//cdn.example/x.json', 'https://example.test/x']) {
    const res = await AD.request(url);
    check('request allows ' + url, !!res && res.status === 200);
  }
}

{
  const { response, state } = fakeResponse({ ok: false, status: 500, chunks: [bytes([1, 2])] });
  dom.window.fetch = () => Promise.resolve(response);
  await expectReject(AD.request('/fail', { types: /json/ }), /HTTP 500/, 'request rejects a non-2xx reply with its status');
  check('a rejected non-2xx body is cancelled', state.bodyCanceled, JSON.stringify(state));

  const second = fakeResponse({ ok: false, status: 409, headers: { 'content-type': 'application/json' }, json: { rev: 2 } });
  dom.window.fetch = () => Promise.resolve(second.response);
  const raw = await AD.request('/conflict', { ok: false });
  check('ok:false returns the response for a non-2xx status', raw.status === 409);

  const third = fakeResponse({ headers: { 'content-type': 'text/html' }, chunks: [textBytes('<p>x</p>')] });
  dom.window.fetch = () => Promise.resolve(third.response);
  await expectReject(AD.request('/page', { types: /json/ }), /unsupported response type/,
    'request rejects a response outside the allowed MIME types');
  check('the rejected MIME body is cancelled', third.state.bodyCanceled, JSON.stringify(third.state));

  const fourth = fakeResponse({ noHeaders: true, json: {} });
  dom.window.fetch = () => Promise.resolve(fourth.response);
  await expectReject(AD.request('/no-type', { types: /json/ }), /unsupported response type/,
    'request rejects a response with no Content-Type when types is set');
}

{
  // The shared sanitiser URL policy is consulted when present.
  const original = AD.isSafeUrl;
  AD.isSafeUrl = (value) => !/blocked/.test(String(value));
  let called = false;
  dom.window.fetch = () => { called = true; return Promise.resolve(fakeResponse({ json: {} }).response); };
  await expectReject(AD.request('https://example.test/blocked.json'), /unsafe URL/,
    'request consults AuroraDocs.isSafeUrl');
  check('the shared policy refusal stops the fetch', !called);
  AD.isSafeUrl = original;
}

// --- readResponse / fetchText / fetchJson ------------------------------------------------
{
  const text = 'héllo → world';
  const full = textBytes(text);
  const { response, state } = fakeResponse({
    headers: { 'content-type': 'text/plain' },
    chunks: [full.slice(0, 3), full.slice(3)]
  });
  dom.window.fetch = () => Promise.resolve(response);
  const value = await AD.fetchText('/greeting.txt', { types: /^text\/plain$/ });
  check('fetchText decodes UTF-8 from the stream', value === text, JSON.stringify(value));
  check('fetchText read every chunk', state.reads === 3, JSON.stringify(state));
}

{
  const { response, state } = fakeResponse({
    headers: { 'content-type': 'text/plain' },
    chunks: [textBytes('12345'), textBytes('67890')]
  });
  dom.window.fetch = () => Promise.resolve(response);
  let overError = null;
  try { await AD.fetchText('/long.txt', { maxBytes: 6 }); } catch (error) { overError = error; }
  check('fetchText rejects over maxBytes and cancels the reader',
    !!overError && /response too large/.test(overError.message) && state.canceled && state.reads === 2,
    JSON.stringify({ error: overError && overError.message, state }));
}

{
  const { response } = fakeResponse({
    headers: { 'content-type': 'application/json' },
    chunks: [textBytes('{"items":['), textBytes('1,2,3]}')]
  });
  dom.window.fetch = () => Promise.resolve(response);
  const data = await AD.fetchJson('/index.json', { types: /json/, maxBytes: 1024 });
  check('fetchJson parses a streamed JSON reply', !!data && data.items.join(',') === '1,2,3', JSON.stringify(data));
}

{
  const { response } = fakeResponse({
    headers: { 'content-type': 'application/json' },
    chunks: [textBytes('{"a":1}')]
  });
  dom.window.fetch = () => Promise.resolve(response);
  let overError = null;
  try { await AD.fetchJson('/big.json', { maxBytes: 2 }); } catch (error) { overError = error; }
  check('fetchJson rejects over maxBytes', !!overError && /response too large/.test(overError.message),
    overError && overError.message);
}

{
  // A mock response without a stream still reads through json()/text().
  dom.window.fetch = () => Promise.resolve(fakeResponse({ headers: { 'content-type': 'application/json' }, json: { mock: true } }).response);
  const data = await AD.fetchJson('/mock.json', { types: /json/ });
  check('fetchJson falls back to response.json()', !!data && data.mock === true, JSON.stringify(data));
  dom.window.fetch = () => Promise.resolve(fakeResponse({ headers: { 'content-type': 'text/plain' }, text: 'plain reply' }).response);
  const text = await AD.fetchText('/mock.txt', { types: /text/ });
  check('fetchText falls back to response.text()', text === 'plain reply', JSON.stringify(text));
}

{
  const { response } = fakeResponse({ headers: { 'content-type': 'application/json' }, chunks: [textBytes('{}')] });
  dom.window.fetch = () => Promise.resolve(response);
  await expectReject(AD.fetchJson('/blocked.json', { types: /^text\/plain$/ }), /unsupported response type/,
    'fetchJson rejects a wrong MIME type');
}

{
  const { response } = fakeResponse({ headers: { 'content-type': 'application/octet-stream' }, chunks: [bytes([1, 2, 3])] });
  const result = await AD.readResponse(response);
  check('readResponse returns bytes by default', result instanceof dom.window.Uint8Array
    && Buffer.from(result).toString('hex') === '010203', JSON.stringify(result));
  const text = await AD.readResponse(fakeResponse({ text: 'fallback text' }).response, { as: 'text' });
  check('readResponse uses response.text() when there is no stream', text === 'fallback text', JSON.stringify(text));
  const json = await AD.readResponse(fakeResponse({ json: { ok: true } }).response, { as: 'json' });
  check('readResponse uses response.json() when there is no stream', json && json.ok === true);
}

// --- migrated plugin sources use the shared helper ---------------------------------------
{
  const files = [
    'plugins/translations/aurora-translations.js', 'plugins/revisions/aurora-revisions.js',
    'plugins/offline/aurora-offline.js', 'plugins/publish-queue/aurora-publish-queue.js',
    'plugins/content-meta/aurora-content-meta.js', 'plugins/snippets/aurora-snippets.js',
    'plugins/templates/aurora-templates.js', 'plugins/collab/aurora-collab.js',
    'plugins/link-check/aurora-link-check.js', 'plugins/map/aurora-map.js',
    'plugins/mention/aurora-mention.js', 'plugins/link-suggest/aurora-link-suggest.js',
    'plugins/media-library/aurora-media-library.js', 'plugins/style-check/aurora-style-check.js',
    'js/aurora-modals.js'
  ];
  const raw = files.filter((file) => /\bfetch\s*\(/.test(fs.readFileSync(path.join(ROOT, file), 'utf8')));
  check('migrated plugins and the FM modals have no raw fetch() call', raw.length === 0, raw.join(', '));
  const contentIndex = fs.readFileSync(path.join(ROOT, 'plugins/content-index/aurora-content-index.js'), 'utf8');
  check('content-index uses the shared request and read helpers',
    /AuroraDocs\.request/.test(contentIndex) && /AuroraDocs\.readResponse/.test(contentIndex));
  const helper = fs.readFileSync(path.join(ROOT, 'js/auroradocs.js'), 'utf8');
  check('the core exposes request, readResponse, fetchText, fetchJson and fetchImage',
    ['AuroraDocs.request =', 'AuroraDocs.readResponse =', 'AuroraDocs.fetchText =',
      'AuroraDocs.fetchJson =', 'AuroraDocs.fetchImage ='].every((name) => helper.includes(name)));
  check('the core exposes the shared MIME matchers',
    AD.JSON_TYPES instanceof dom.window.RegExp && AD.HTML_TYPES instanceof dom.window.RegExp
      && AD.JSON_TYPES.test('application/json') && AD.JSON_TYPES.test('text/json')
      && !AD.JSON_TYPES.test('text/html') && AD.HTML_TYPES.test('text/html') && AD.HTML_TYPES.test('application/xhtml+xml')
      && !AD.HTML_TYPES.test('application/json'));
  check('the image fetch reads streams with getReader', /getReader\(\)/.test(helper) && /reader\.cancel\(\)/.test(helper));
}

console.log(`${ok}/${total} network helper checks pass`);
process.exit(ok === total ? 0 : 1);
