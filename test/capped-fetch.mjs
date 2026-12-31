// fetchImage must not buffer a response before checking its size. The body is read chunk by
// chunk, the reader is cancelled at maxBytes, and a false or missing Content-Length cannot let
// an over-cap reply into memory. A real Node fetch against a chunked HTTP response covers the
// browser stream path; fake streams cover cancellation and every rejection.
import fs from 'node:fs';
import http from 'node:http';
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

// A fake Response with a reader that records reads and cancellation.
function streamResponse(chunks, info) {
  const meta = info || {};
  const state = { reads: 0, readerCanceled: false, bodyCanceled: false, done: false };
  const headers = makeHeaders(Object.assign({
    'content-type': 'image/png'
  }, meta.headers || {}));
  let at = 0;
  const reader = {
    read() {
      state.reads++;
      if (state.readerCanceled) return Promise.resolve({ done: true });
      if (at < chunks.length) return Promise.resolve({ done: false, value: chunks[at++] });
      state.done = true;
      return Promise.resolve({ done: true });
    },
    cancel() { state.readerCanceled = true; return Promise.resolve(); }
  };
  const response = {
    ok: meta.status === undefined ? true : meta.status >= 200 && meta.status < 300,
    status: meta.status === undefined ? 200 : meta.status,
    headers,
    body: {
      getReader() { return reader; },
      cancel() { state.bodyCanceled = true; state.readerCanceled = true; return Promise.resolve(); }
    }
  };
  return { response, state };
}

function arrayBufferResponse(buffer, info) {
  const meta = info || {};
  return {
    ok: true,
    status: 200,
    headers: makeHeaders(Object.assign({ 'content-type': 'image/png' }, meta.headers || {})),
    arrayBuffer: () => Promise.resolve(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength))
  };
}

async function expectReject(promise, pattern, label, detail) {
  let error = null;
  try { await promise; } catch (err) { error = err; }
  check(label, !!error && pattern.test(String(error.message || error)), detail || (error && error.message));
}

// --- streaming behaviour ---------------------------------------------------------------
{
  const first = bytes([1, 2, 3, 4]);
  const second = bytes([5, 6, 7, 8]);
  const third = bytes([9, 10, 11, 12]);
  const fourth = bytes([13, 14, 15, 16]);
  const { response, state } = streamResponse([first, second, third, fourth]);
  let seen = null;
  dom.window.fetch = (url, init) => { seen = { url, init }; return Promise.resolve(response); };
  const result = await AD.fetchImage('https://example.test/a.png', { maxBytes: 8 });
  check('a streamed image over maxBytes resolves null', result === null, JSON.stringify(result));
  check('the stream stops at the chunk that crosses the cap', state.reads === 3 && state.readerCanceled && !state.done,
    JSON.stringify(state));
  check('the image fetch sends no cookies', seen && seen.init.credentials === 'omit', JSON.stringify(seen && seen.init));
}

{
  const all = [textBytes('abc'), textBytes('de'), textBytes('f')];
  const { response, state } = streamResponse(all);
  dom.window.fetch = () => Promise.resolve(response);
  const result = await AD.fetchImage('/local.png', { maxBytes: 100 });
  check('a streamed image under the cap resolves its bytes and type',
    !!result && result.mime === 'image/png' && Buffer.from(result.bytes).toString() === 'abcdef' && state.reads === 4,
    JSON.stringify({ result: result && result.mime, state }));
}

{
  // A wrong Content-Length header must not bypass the streaming cap.
  const chunks = [bytes([1, 2, 3, 4]), bytes([5, 6, 7, 8]), bytes([9, 10, 11, 12])];
  const { response, state } = streamResponse(chunks, { headers: { 'content-length': '2' } });
  dom.window.fetch = () => Promise.resolve(response);
  const result = await AD.fetchImage('https://example.test/lying.png', { maxBytes: 8 });
  check('a false Content-Length still hits the stream cap', result === null && state.readerCanceled && state.reads === 3,
    JSON.stringify({ result, state }));
}

{
  // A truthful over-cap Content-Length cancels the body before any reader is opened.
  const { response, state } = streamResponse([bytes([1, 2, 3])], { headers: { 'content-length': '999999' } });
  dom.window.fetch = () => Promise.resolve(response);
  const result = await AD.fetchImage('https://example.test/huge.png', { maxBytes: 8 });
  check('an over-cap Content-Length resolves null without reading', result === null && state.bodyCanceled && state.reads === 0,
    JSON.stringify({ result, state }));
}

{
  const { response, state } = streamResponse([bytes([1, 2, 3]), bytes([4, 5])], { headers: { 'content-type': 'application/json' } });
  dom.window.fetch = () => Promise.resolve(response);
  await expectReject(AD.fetchImage('https://example.test/a.json'), /unsupported image type/,
    'a non-image response rejects and is cancelled');
  check('the rejected non-image body is cancelled', state.bodyCanceled, JSON.stringify(state));
}

{
  const { response } = streamResponse([textBytes('hello')]);
  dom.window.fetch = () => Promise.resolve(response);
  await expectReject(AD.fetchImage('https://example.test/a.jpg', { types: /^image\/jpeg$/i }),
    /unsupported image type/, 'a custom types pattern rejects PNG when it only allows JPEG');
}

{
  const { response } = streamResponse([textBytes('hello')], { headers: { 'content-type': 'image/jpeg' } });
  dom.window.fetch = () => Promise.resolve(response);
  const result = await AD.fetchImage('https://example.test/a.jpg', { types: /^image\/jpeg$/i });
  check('a custom types pattern keeps an allowed JPEG', !!result && result.mime === 'image/jpeg', JSON.stringify(result));
}

{
  const { response } = streamResponse([], { headers: { 'content-type': 'image/png' } });
  dom.window.fetch = () => Promise.resolve(response);
  await expectReject(AD.fetchImage('https://example.test/empty.png'), /empty image/,
    'an empty image response rejects');
}

{
  const { response } = streamResponse([bytes([1])], { status: 404 });
  dom.window.fetch = () => Promise.resolve(response);
  await expectReject(AD.fetchImage('https://example.test/missing.png'), /HTTP 404/,
    'a failed HTTP image response rejects with its status');
}

{
  // Fallback for a response with no stream: arrayBuffer is still capped and checked.
  dom.window.fetch = () => Promise.resolve(arrayBufferResponse(bytes([1, 2, 3, 4, 5, 6])));
  const over = await AD.fetchImage('https://example.test/fallback.png', { maxBytes: 4 });
  check('the arrayBuffer fallback still enforces maxBytes', over === null, JSON.stringify(over));

  dom.window.fetch = () => Promise.resolve(arrayBufferResponse(bytes([1, 2, 3])));
  const under = await AD.fetchImage('https://example.test/fallback.png', { maxBytes: 4 });
  check('the arrayBuffer fallback resolves a small image', !!under && Buffer.from(under.bytes).toString('hex') === '010203',
    JSON.stringify(under && under.mime));
}

{
  let called = false;
  dom.window.fetch = () => { called = true; return Promise.resolve(streamResponse([bytes([1])]).response); };
  await expectReject(AD.fetchImage('javascript:alert(1)'), /unsafe URL/,
    'fetchImage refuses a script URL before calling fetch');
  check('the refused URL never reaches fetch', !called);
}

// --- real Node fetch against a chunked HTTP response ------------------------------------
{
  const body = Buffer.from('01020304050607080910', 'utf8');
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'image/png' });
    // Chunked transfer: no Content-Length header at all.
    res.write(body.subarray(0, 5));
    setTimeout(() => {
      res.write(body.subarray(5, 10));
      setTimeout(() => { res.end(body.subarray(10)); }, 5);
    }, 5);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/chunked.png';
  const realFetch = globalThis.fetch.bind(globalThis);
  dom.window.fetch = (target, init) => realFetch(target, init);
  try {
    const over = await AD.fetchImage(url, { maxBytes: 12 });
    check('a real chunked response over maxBytes resolves null', over === null, JSON.stringify(over));
    const under = await AD.fetchImage(url, { maxBytes: 64 });
    check('a real chunked response under maxBytes resolves its bytes',
      !!under && under.mime === 'image/png' && Buffer.from(under.bytes).equals(body),
      JSON.stringify({ mime: under && under.mime, length: under && under.bytes && under.bytes.length }));
  } finally {
    server.close();
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

console.log(`${ok}/${total} capped fetch checks pass`);
process.exit(ok === total ? 0 : 1);
