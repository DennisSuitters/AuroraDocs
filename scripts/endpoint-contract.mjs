#!/usr/bin/env node
// Contract test runner for a host's AuroraDocs save, revisions and forms endpoints.
//
// Point it at your own routes:
//   node scripts/endpoint-contract.mjs --base https://docs.example.com \
//     --save-url /api/save --revisions-url /api/revisions --forms-url /api/forms \
//     --csrf <token> --origin https://docs.example.com --json
//
// The checks follow docs/SAVE-ENDPOINTS.md: create/read and ETag preconditions, markup profile
// and metadata version validation, sidecar/checksum and policy version checks when returned,
// body caps, Origin/CSRF refusal, revisions list/get/save/remove, and forms validation, honeypot,
// idempotency, size cap and rate limit when configured.
//
// No extra dependencies are needed; it uses built-in fetch, FormData, crypto and Node 22.
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const VERSION = 1;

const SAVE_HTML = '<p>Contract <strong>test</strong></p><script>alert(1)</script><img src=x onerror=alert(1)>';
const SAVE_UPDATED = '<p>Updated contract</p><img src=x onerror=alert(2)>';
const REVISION_HTML = '<p>Contract revision <em>one</em></p><script>alert(1)</script><img src=x onerror=alert(1)>';
const DEFAULT_FORMS_DATA = Object.freeze({ name: 'Ada', email: 'ada@example.com' });
const DEFAULT_REVISIONS_DATA = '{"cms.title":"Contract test"}';

/** Splits a header-style value ("Name: value") or turns a bare token into a Bearer header. */
export function parseAuthHeaders(values) {
  const headers = {};
  for (const raw of values || []) {
    const item = String(raw || '').trim();
    if (!item) continue;
    const at = item.indexOf(':');
    const name = at > 0 ? item.slice(0, at).trim() : '';
    if (name && /^[A-Za-z0-9-]+$/.test(name)) {
      headers[name] = item.slice(at + 1).trim();
    } else {
      headers.Authorization = 'Bearer ' + item;
    }
  }
  return headers;
}

/** Strips W/ and quotes from an ETag value, as the endpoints do for If-Match. */
export function normaliseEtag(value) {
  return String(value == null ? '' : value).trim().replace(/^W\//i, '').replace(/^"|"$/g, '');
}

export function checksumOf(text) {
  return 'sha256:' + crypto.createHash('sha256').update(String(text), 'utf8').digest('hex');
}

function cleanId(value) {
  return String(value == null ? '' : value)
    .replace(/[^A-Za-z0-9_-]/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36) || ('contract-' + process.pid.toString(36));
}

function withQuery(rawUrl, params) {
  const url = new URL(rawUrl);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  return url.toString();
}

function formOf(fields) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields || {})) {
    if (Array.isArray(value)) {
      for (const item of value) form.append(key, String(item));
    } else if (value !== undefined && value !== null) {
      form.append(key, String(value));
    }
  }
  return form;
}

function urlencodedOf(fields) {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(fields || {})) {
    if (Array.isArray(value)) {
      for (const item of value) body.append(key, String(item));
    } else if (value !== undefined && value !== null) {
      body.append(key, String(value));
    }
  }
  return body;
}

function parseJson(text) {
  try { return JSON.parse(text); } catch (err) { return null; }
}

function createRecorder() {
  const checks = [];
  const add = (section, name, status, detail) => {
    checks.push({
      section,
      name,
      status,
      detail: detail === undefined ? '' : String(detail).slice(0, 600)
    });
  };
  return {
    checks,
    pass(section, name, detail) { add(section, name, 'pass', detail); },
    fail(section, name, detail) { add(section, name, 'fail', detail); },
    skip(section, name, detail) { add(section, name, 'skip', detail); },
    check(section, name, ok, detail) {
      add(section, name, ok ? 'pass' : 'fail', ok ? '' : detail);
    },
    summary() {
      const summary = { pass: 0, fail: 0, skip: 0, total: checks.length };
      for (const item of checks) {
        if (item.status === 'pass') summary.pass++;
        else if (item.status === 'fail') summary.fail++;
        else summary.skip++;
      }
      summary.ok = summary.fail === 0;
      return summary;
    },
    report() {
      return { ok: checks.every((item) => item.status !== 'fail'), summary: this.summary(), checks };
    }
  };
}

function makeRequester(options, rec, section) {
  const timeout = Math.max(250, Number(options.timeout) || 10000);
  const auth = parseAuthHeaders(options.auth || []);
  const origin = options.origin || '';
  const csrfHeader = options.csrfHeader || 'X-Aurora-CSRF';

  async function request(url, init = {}) {
    const headers = Object.assign({}, auth, init.headers || {});
    if (origin && init.origin !== false && !Object.prototype.hasOwnProperty.call(headers, 'Origin')) {
      headers.Origin = origin;
    }
    if (init.csrf && options.csrf) headers[csrfHeader] = options.csrf;
    const response = await fetch(url, {
      method: init.method || 'GET',
      headers,
      body: init.body,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeout)
    });
    const text = await response.text();
    return { response, status: response.status, headers: response.headers, text, json: parseJson(text) };
  }

  function guard(name, fn) {
    return fn().catch((err) => {
      rec.fail(section, name, String(err && err.message ? err.message : err));
      return undefined;
    });
  }

  return { request, guard, auth, origin };
}

function hasUnsafeMarkup(html) {
  return /<\s*\/?\s*(?:script|iframe|object|embed|svg)\b|\son[a-z]+\s*=|javascript\s*:/i.test(String(html || ''));
}

function eTagOf(headers) {
  if (!headers) return '';
  const value = typeof headers.get === 'function' ? headers.get('etag') : headers.etag;
  return value || '';
}

function conflictCurrent(body) {
  return body && typeof body === 'object' && Object.prototype.hasOwnProperty.call(body, 'current')
    ? body.current : undefined;
}

/** Runs the save endpoint contract. `profile: 'basic'` skips ETag/preconditions/markup checks. */
export async function runSaveContract(options) {
  const rec = createRecorder();
  const section = 'save';
  const baseId = cleanId(options.id || ('contract-' + process.pid.toString(36) + '-' + Date.now().toString(36)));
  const saveUrl = options.saveUrl;
  const readUrl = options.saveReadUrl || saveUrl;
  const profile = options.saveProfile || 'full';
  const full = profile !== 'basic';
  const req = makeRequester(options, rec, section);
  const variant = (suffix) => (baseId + '-' + suffix).slice(0, 60);

  if (!saveUrl) {
    rec.skip(section, 'save checks', 'no save URL was provided');
    return rec.report();
  }

  const id = baseId;
  let created = null;
  let read = null;

  await req.guard('create document', async () => {
    const res = await req.request(saveUrl, {
      method: 'POST',
      csrf: true,
      headers: {
        'X-Aurora-Markup': 'html',
        'X-Aurora-Markup-Version': '1'
      },
      body: formOf({ content: SAVE_HTML, id })
    });
    const ok = (res.status === 200 || res.status === 201) && res.json && res.json.ok === true
      && res.json.id === id;
    rec.check(section, 'create saves the document and returns ok', ok,
      'status=' + res.status + ' body=' + res.text.slice(0, 240));
    if (ok) created = res;
  });

  await req.guard('read document', async () => {
    const res = await req.request(withQuery(readUrl, { id }), { csrf: true });
    const json = res.json || {};
    const ok = res.status === 200 && json.ok === true && json.id === id
      && typeof json.html === 'string' && json.html.includes('<strong>test</strong>');
    rec.check(section, 'read returns the saved document', ok,
      'status=' + res.status + ' body=' + res.text.slice(0, 240));
    if (res.status === 200 && json.ok === true) read = { res, json };
  });

  await req.guard('sanitise saved document', async () => {
    if (!read) {
      rec.skip(section, 'server sanitises the saved HTML', 'read did not return a document');
      return;
    }
    const html = String(read.json.html || '');
    rec.check(section, 'server sanitises the saved HTML',
      !hasUnsafeMarkup(html) && html.includes('<strong>test</strong>'),
      html.slice(0, 240));
  });

  await req.guard('checksum and metadata', async () => {
    if (!full) {
      rec.skip(section, 'checksum, ETag and sidecar metadata checks', 'basic save profile');
      return;
    }
    if (!read) {
      rec.skip(section, 'checksum, ETag and sidecar metadata checks', 'read did not return a document');
      return;
    }
    const json = read.json;
    const html = String(json.html || '');
    const expected = checksumOf(html);
    const hasChecksum = typeof json.checksum === 'string' && json.checksum.length > 0;
    rec.check(section, 'read returns a checksum matching the saved HTML',
      hasChecksum && json.checksum === expected, 'checksum=' + json.checksum + ' expected=' + expected);
    if (Object.prototype.hasOwnProperty.call(json, 'checksumValid')) {
      rec.check(section, 'read reports a valid checksum', json.checksumValid === true,
        String(json.checksumValid));
    } else {
      rec.skip(section, 'read reports a valid checksum', 'checksumValid was not returned');
    }
    const etag = eTagOf(read.res.headers);
    rec.check(section, 'read returns an ETag matching the checksum',
      !!etag && normaliseEtag(etag) === (hasChecksum ? json.checksum : expected),
      'ETag=' + etag);
    rec.check(section, 'read returns the stored markup profile', json.markup === 'html',
      'markup=' + json.markup);
    if (Object.prototype.hasOwnProperty.call(json, 'markupVersion')) {
      rec.check(section, 'read returns markup metadata version 1', Number(json.markupVersion) === 1,
        String(json.markupVersion));
    }
    const returnsPolicy = Object.prototype.hasOwnProperty.call(json, 'policyVersion')
      || Object.prototype.hasOwnProperty.call(json, 'policyHash');
    if (returnsPolicy) {
      rec.check(section, 'read returns a non-empty policy version',
        (json.policyVersion === undefined || (typeof json.policyVersion === 'string' && json.policyVersion.length > 0)
          || Number.isFinite(Number(json.policyVersion)) && Number(json.policyVersion) >= 1),
        'policyVersion=' + json.policyVersion);
      if (Object.prototype.hasOwnProperty.call(json, 'policyHash')) {
        rec.check(section, 'read returns a valid policy hash',
          typeof json.policyHash === 'string' && /^(?:sha256:)?[0-9a-f]{64}$/i.test(json.policyHash),
          'policyHash=' + json.policyHash);
      }
      if (Object.prototype.hasOwnProperty.call(json, 'policyVersion')) {
        rec.check(section, 'read returns a policy version', json.policyVersion !== undefined
          && json.policyVersion !== null && String(json.policyVersion).trim() !== '',
          'policyVersion=' + json.policyVersion);
      }
    } else {
      rec.skip(section, 'policy version when returned', 'endpoint does not return policyVersion/policyHash');
    }
  });

  await req.guard('wrong methods', async () => {
    const getNoId = await req.request(saveUrl, { csrf: true });
    rec.check(section, 'GET without an id answers 405', getNoId.status === 405,
      'status=' + getNoId.status);
    const put = await req.request(saveUrl, {
      method: 'PUT',
      csrf: true,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'id=' + encodeURIComponent(variant('put')) + '&content=%3Cp%3Eput%3C%2Fp%3E'
    });
    rec.check(section, 'PUT answers 405', put.status === 405, 'status=' + put.status);
  });

  await req.guard('markup validation', async () => {
    if (!full) {
      rec.skip(section, 'markup profile and metadata version validation', 'basic save profile');
      return;
    }
    const badProfile = await req.request(saveUrl, {
      method: 'POST',
      csrf: true,
      headers: { 'X-Aurora-Markup': 'markdown', 'X-Aurora-Markup-Version': '1' },
      body: formOf({ content: '<p>bad profile</p>', id: variant('badprofile') })
    });
    rec.check(section, 'unknown markup profile answers 400', badProfile.status === 400,
      'status=' + badProfile.status + ' body=' + badProfile.text.slice(0, 160));
    const badVersion = await req.request(saveUrl, {
      method: 'POST',
      csrf: true,
      headers: { 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '2' },
      body: formOf({ content: '<p>bad version</p>', id: variant('badversion') })
    });
    rec.check(section, 'unsupported markup metadata version answers 400', badVersion.status === 400,
      'status=' + badVersion.status + ' body=' + badVersion.text.slice(0, 160));
    const fieldId = variant('field');
    const fieldSave = await req.request(saveUrl, {
      method: 'POST',
      csrf: true,
      body: formOf({ content: '<p>email profile</p>', id: fieldId, markup: 'email' })
    });
    const fieldOk = (fieldSave.status === 200 || fieldSave.status === 201)
      && fieldSave.json && fieldSave.json.ok === true;
    rec.check(section, 'markup profile can be sent as a form field', fieldOk,
      'status=' + fieldSave.status + ' body=' + fieldSave.text.slice(0, 200));
    if (fieldOk) {
      const fieldRead = await req.request(withQuery(readUrl, { id: fieldId }), { csrf: true });
      const json = fieldRead.json || {};
      rec.check(section, 'form-field markup profile is stored and read back',
        fieldRead.status === 200 && json.markup === 'email',
        'status=' + fieldRead.status + ' markup=' + json.markup);
    } else {
      rec.skip(section, 'form-field markup profile is stored and read back', 'form-field save failed');
    }
  });

  await req.guard('preconditions', async () => {
    if (!full) {
      rec.skip(section, 'ETag If-Match / If-None-Match preconditions', 'basic save profile');
      return;
    }
    if (!read) {
      rec.skip(section, 'ETag If-Match / If-None-Match preconditions', 'read did not return a document');
      return;
    }
    const json = read.json;
    const current = json.checksum || normaliseEtag(eTagOf(read.res.headers));
    if (!current) {
      rec.fail(section, 'ETag If-Match / If-None-Match preconditions', 'no checksum or ETag available');
      return;
    }
    const stale = await req.request(saveUrl, {
      method: 'POST',
      csrf: true,
      headers: { 'If-Match': '"sha256:deadbeef"', 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
      body: formOf({ content: '<p>stale write</p>', id })
    });
    rec.check(section, 'stale If-Match answers 412 with the current checksum',
      stale.status === 412 && conflictCurrent(stale.json) === current,
      'status=' + stale.status + ' body=' + stale.text.slice(0, 200));
    const afterStale = await req.request(withQuery(readUrl, { id }), { csrf: true });
    const afterJson = afterStale.json || {};
    rec.check(section, 'a rejected save leaves the stored document unchanged',
      afterStale.status === 200 && afterJson.html === json.html && afterJson.checksum === current,
      'status=' + afterStale.status + ' checksum=' + afterJson.checksum);

    const matched = await req.request(saveUrl, {
      method: 'POST',
      csrf: true,
      headers: { 'If-Match': '"' + current + '"', 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
      body: formOf({ content: SAVE_UPDATED, id })
    });
    const matchedOk = matched.status === 200 && matched.json && matched.json.ok === true
      && (!matched.json.checksum || matched.json.checksum !== current);
    rec.check(section, 'matching If-Match updates the document', matchedOk,
      'status=' + matched.status + ' body=' + matched.text.slice(0, 200));

    const existingNoReplace = await req.request(saveUrl, {
      method: 'POST',
      csrf: true,
      headers: { 'If-None-Match': '*', 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
      body: formOf({ content: '<p>replace?</p>', id })
    });
    rec.check(section, 'If-None-Match: * refuses an existing document with 412',
      existingNoReplace.status === 412, 'status=' + existingNoReplace.status);
    const existingMatchStar = await req.request(saveUrl, {
      method: 'POST',
      csrf: true,
      headers: { 'If-Match': '*', 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
      body: formOf({ content: '<p>star match</p>', id })
    });
    rec.check(section, 'If-Match: * accepts an existing document',
      existingMatchStar.status === 200, 'status=' + existingMatchStar.status);

    const missingId = variant('missing');
    const missingMatch = await req.request(saveUrl, {
      method: 'POST',
      csrf: true,
      headers: { 'If-Match': '*', 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
      body: formOf({ content: '<p>missing</p>', id: missingId })
    });
    rec.check(section, 'If-Match: * refuses a missing document with 412',
      missingMatch.status === 412, 'status=' + missingMatch.status);
    const createOnly = await req.request(saveUrl, {
      method: 'POST',
      csrf: true,
      headers: { 'If-None-Match': '*', 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
      body: formOf({ content: '<p>create only</p>', id: missingId })
    });
    rec.check(section, 'If-None-Match: * creates a missing document',
      createOnly.status === 200 || createOnly.status === 201, 'status=' + createOnly.status);
    const createAgain = await req.request(saveUrl, {
      method: 'POST',
      csrf: true,
      headers: { 'If-None-Match': '*', 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
      body: formOf({ content: '<p>again</p>', id: missingId })
    });
    rec.check(section, 'If-None-Match: * refuses to replace the created document',
      createAgain.status === 412, 'status=' + createAgain.status);
  });

  await req.guard('origin rejection', async () => {
    const res = await req.request(saveUrl, {
      method: 'POST',
      csrf: true,
      origin: false,
      headers: {
        Origin: 'https://contract-invalid.example',
        'X-Aurora-Markup': 'html',
        'X-Aurora-Markup-Version': '1'
      },
      body: formOf({ content: '<p>foreign</p>', id: variant('origin') })
    });
    rec.check(section, 'a foreign Origin is refused with 403', res.status === 403,
      'status=' + res.status + ' body=' + res.text.slice(0, 160));
  });

  await req.guard('csrf rejection', async () => {
    if (!options.csrf) {
      rec.skip(section, 'CSRF and form-field CSRF checks', 'no --csrf token was configured');
      return;
    }
    const missing = await req.request(saveUrl, {
      method: 'POST',
      headers: { 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
      body: formOf({ content: '<p>no csrf</p>', id: variant('nocsrf') })
    });
    rec.check(section, 'a save without the CSRF token answers 403', missing.status === 403,
      'status=' + missing.status + ' body=' + missing.text.slice(0, 160));
    const wrong = await req.request(saveUrl, {
      method: 'POST',
      headers: {
        'X-Aurora-CSRF': 'contract-wrong-token',
        'X-Aurora-Markup': 'html',
        'X-Aurora-Markup-Version': '1'
      },
      body: formOf({ content: '<p>wrong csrf</p>', id: variant('wrongcsrf') })
    });
    rec.check(section, 'a save with the wrong CSRF token answers 403', wrong.status === 403,
      'status=' + wrong.status + ' body=' + wrong.text.slice(0, 160));
  });

  await req.guard('body cap', async () => {
    const size = Math.max(4096, Number(options.oversizeBytes) || (2 * 1024 * 1024 + 1024));
    const res = await req.request(saveUrl, {
      method: 'POST',
      csrf: true,
      headers: { 'X-Aurora-Markup': 'html', 'X-Aurora-Markup-Version': '1' },
      body: formOf({ content: '<p>' + 'x'.repeat(size) + '</p>', id: variant('big') })
    });
    rec.check(section, 'an oversized save is refused with 400 or 413',
      res.status === 413 || res.status === 400,
      'status=' + res.status + ' body=' + res.text.slice(0, 140));
  });

  return rec.report();
}

/** Runs the revisions endpoint contract (list/save/get/remove, auth/Origin/CSRF guards). */
export async function runRevisionsContract(options) {
  const rec = createRecorder();
  const section = 'revisions';
  const req = makeRequester(options, rec, section);
  const url = options.revisionsUrl;
  if (!url) {
    rec.skip(section, 'revisions checks', 'no revisions URL was provided');
    return rec.report();
  }
  const contentId = String(options.revisionsContentId == null ? '1' : options.revisionsContentId);
  const table = String(options.revisionsTable || 'articles');
  const column = String(options.revisionsColumn || 'body');
  const data = options.revisionsData == null ? DEFAULT_REVISIONS_DATA : String(options.revisionsData);
  const label = String(options.revisionsLabel || 'Contract test');
  const author = String(options.revisionsAuthor || 'Contract runner');
  let revisionId = null;

  const post = async (fields, init = {}) => req.request(url, {
    method: 'POST',
    csrf: !!init.csrf,
    headers: init.headers || {},
    body: formOf(Object.assign({ id: contentId, t: table, c: column }, fields))
  });

  await req.guard('revisions wrong method', async () => {
    const res = await req.request(url);
    rec.check(section, 'GET answers 405', res.status === 405, 'status=' + res.status);
  });

  await req.guard('revisions foreign Origin', async () => {
    const res = await post({ a: 'list' }, { headers: { Origin: 'https://contract-invalid.example' } });
    rec.check(section, 'a foreign Origin is refused with 403', res.status === 403,
      'status=' + res.status + ' body=' + res.text.slice(0, 160));
  });

  await req.guard('revisions list', async () => {
    const res = await post({ a: 'list' });
    const ok = res.status === 200 && res.json && res.json.ok === true
      && Array.isArray(res.json.revisions);
    rec.check(section, 'list returns the revision array', ok,
      'status=' + res.status + ' body=' + res.text.slice(0, 220));
  });

  await req.guard('revisions csrf rejection', async () => {
    if (!options.csrf) {
      rec.skip(section, 'CSRF rejection on save', 'no --csrf token was configured');
      return;
    }
    const res = await post({ a: 'save', da: '<p>no csrf</p>', label: 'No CSRF' });
    rec.check(section, 'save without the CSRF token answers 403', res.status === 403,
      'status=' + res.status + ' body=' + res.text.slice(0, 160));
    const wrong = await post({ a: 'save', da: '<p>wrong csrf</p>', label: 'Wrong CSRF' },
      { headers: { 'X-Aurora-CSRF': 'contract-wrong-token' } });
    rec.check(section, 'save with the wrong CSRF token answers 403', wrong.status === 403,
      'status=' + wrong.status + ' body=' + wrong.text.slice(0, 160));
  });

  await req.guard('revisions save', async () => {
    const res = await post({
      a: 'save', da: REVISION_HTML, dd: data, label, author
    }, { csrf: true });
    const json = res.json || {};
    const ok = res.status === 200 && json.ok === true && Number.isInteger(json.id) && json.id > 0
      && Array.isArray(json.revisions) && json.revisions.some((item) => item.id === json.id);
    rec.check(section, 'save returns a new revision id and the updated list', ok,
      'status=' + res.status + ' body=' + res.text.slice(0, 240));
    if (ok) revisionId = json.id;
  });

  await req.guard('revisions get', async () => {
    if (revisionId == null) {
      rec.skip(section, 'get returns sanitised HTML, data, label and author', 'save did not return a revision id');
      return;
    }
    const res = await post({ a: 'get', da: String(revisionId) });
    const json = res.json || {};
    const da = String(json.da || '');
    const ok = res.status === 200 && json.ok === true && json.id === revisionId
      && json.label === label && json.author === author && json.dd === data;
    rec.check(section, 'get returns the saved revision fields', ok,
      'status=' + res.status + ' body=' + res.text.slice(0, 260));
    rec.check(section, 'get returns sanitised HTML',
      res.status === 200 && da.includes('<em>one</em>') && !hasUnsafeMarkup(da),
      da.slice(0, 220));
  });

  await req.guard('revisions remove', async () => {
    if (revisionId == null) {
      rec.skip(section, 'remove deletes the revision', 'save did not return a revision id');
      return;
    }
    const res = await post({ a: 'remove', da: String(revisionId), _csrf: options.csrf || '' });
    const json = res.json || {};
    const ok = res.status === 200 && json.ok === true && json.removed === true
      && Array.isArray(json.revisions) && !json.revisions.some((item) => item.id === revisionId);
    rec.check(section, 'remove deletes the revision using the CSRF form field', ok,
      'status=' + res.status + ' body=' + res.text.slice(0, 240));
    const after = await post({ a: 'list' });
    const afterJson = after.json || {};
    rec.check(section, 'list no longer contains the removed revision',
      after.status === 200 && Array.isArray(afterJson.revisions)
        && !afterJson.revisions.some((item) => item.id === revisionId),
      'status=' + after.status);
  });

  return rec.report();
}

/** Runs the forms endpoint contract. Schema/honeypot/idempotency/rate checks are opt-in. */
export async function runFormsContract(options) {
  const rec = createRecorder();
  const section = 'forms';
  const req = makeRequester(options, rec, section);
  const url = options.formsUrl;
  if (!url) {
    rec.skip(section, 'forms checks', 'no forms URL was provided');
    return rec.report();
  }
  let data = options.formsData && typeof options.formsData === 'object'
    ? options.formsData : Object.assign({}, DEFAULT_FORMS_DATA);
  if (typeof options.formsData === 'string') {
    try {
      const parsed = JSON.parse(options.formsData);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed;
    } catch (err) { /* keep the default data */ }
  }
  let invalid = options.formsInvalid;
  if (typeof invalid === 'string') {
    const parsed = {};
    for (const [key, value] of new URLSearchParams(invalid)) parsed[key] = value;
    invalid = parsed;
  }
  const origin = options.origin || '';

  const postForm = (fields, opts = {}) => {
    const body = urlencodedOf(fields);
    const headers = Object.assign({ 'Content-Type': 'application/x-www-form-urlencoded' }, opts.headers || {});
    if (opts.origin !== undefined) headers.Origin = opts.origin;
    else if (origin && !Object.prototype.hasOwnProperty.call(headers, 'Origin')) headers.Origin = origin;
    if (opts.csrfField && options.csrf) body.set('_csrf', options.csrf);
    return req.request(url, {
      method: 'POST',
      csrf: opts.csrf === true,
      origin: false,
      headers,
      body
    });
  };

  await req.guard('forms wrong method', async () => {
    const res = await req.request(url, { origin: false, headers: origin ? { Origin: origin } : {} });
    rec.check(section, 'GET answers 405', res.status === 405, 'status=' + res.status);
  });

  await req.guard('forms valid submission', async () => {
    const res = await postForm(data, { csrf: true });
    rec.check(section, 'a valid submission is accepted',
      res.status === 200 && res.json && res.json.ok === true,
      'status=' + res.status + ' body=' + res.text.slice(0, 220));
  });

  await req.guard('forms invalid submission', async () => {
    if (!invalid) {
      rec.skip(section, 'invalid schema fields are refused with 400', 'no --forms-invalid body was configured');
      return;
    }
    const res = await postForm(invalid, { csrf: true });
    rec.check(section, 'invalid schema fields are refused with 400',
      res.status === 400 && res.json && res.json.ok !== true,
      'status=' + res.status + ' body=' + res.text.slice(0, 220));
  });

  await req.guard('forms origin rejection', async () => {
    const res = await postForm(data, { csrf: true, origin: 'https://contract-invalid.example' });
    rec.check(section, 'a foreign Origin is refused with 403', res.status === 403,
      'status=' + res.status + ' body=' + res.text.slice(0, 160));
  });

  await req.guard('forms csrf rejection', async () => {
    if (!options.csrf) {
      rec.skip(section, 'CSRF checks', 'no --csrf token was configured');
      return;
    }
    const missing = await postForm(data);
    rec.check(section, 'a submission without the CSRF token answers 403', missing.status === 403,
      'status=' + missing.status + ' body=' + missing.text.slice(0, 160));
    const wrong = await postForm(data, { headers: { 'X-Aurora-CSRF': 'contract-wrong-token' } });
    rec.check(section, 'a submission with the wrong CSRF token answers 403', wrong.status === 403,
      'status=' + wrong.status + ' body=' + wrong.text.slice(0, 160));
    const field = await postForm(data, { csrfField: true });
    rec.check(section, 'the _csrf form field is accepted', field.status === 200,
      'status=' + field.status + ' body=' + field.text.slice(0, 160));
  });

  await req.guard('forms honeypot', async () => {
    if (!options.formsHoneypot) {
      rec.skip(section, 'a filled honeypot is accepted silently', 'use --forms-honeypot when the receiver has one');
      return;
    }
    const res = await postForm(Object.assign({}, data, { _gotcha: 'contract-bot' }), { csrf: true });
    rec.check(section, 'a filled honeypot is accepted silently',
      res.status === 200 && res.json && res.json.ok === true,
      'status=' + res.status + ' body=' + res.text.slice(0, 200));
  });

  await req.guard('forms idempotency', async () => {
    if (!options.formsIdempotency) {
      rec.skip(section, 'a repeated idempotency key is acknowledged as duplicate',
        'use --forms-idempotency when the receiver has it');
      return;
    }
    const key = 'contract-' + process.pid.toString(36) + '-' + crypto.randomBytes(4).toString('hex');
    const first = await postForm(Object.assign({}, data, { _idempotency: key }), { csrf: true });
    const firstJson = first.json || {};
    const second = await postForm(Object.assign({}, data, { _idempotency: key }), { csrf: true });
    const secondJson = second.json || {};
    rec.check(section, 'the first idempotency request is processed normally',
      first.status === 200 && firstJson.ok === true && firstJson.duplicate !== true,
      'status=' + first.status + ' body=' + first.text.slice(0, 180));
    rec.check(section, 'a repeated idempotency key is acknowledged as duplicate',
      second.status === 200 && secondJson.ok === true && secondJson.duplicate === true,
      'status=' + second.status + ' body=' + second.text.slice(0, 180));
  });

  await req.guard('forms size cap', async () => {
    const size = Math.max(1024, Number(options.formsOversizeBytes) || 128 * 1024);
    const res = await postForm(Object.assign({}, data, { _pad: 'x'.repeat(size) }), { csrf: true });
    rec.check(section, 'an oversized submission is refused with 400 or 413',
      res.status === 413 || res.status === 400,
      'status=' + res.status + ' body=' + res.text.slice(0, 140));
  });

  await req.guard('forms rate limit', async () => {
    if (!options.formsRateLimit) {
      rec.skip(section, 'the per-IP rate limit answers 429', 'use --forms-rate-limit to probe it');
      return;
    }
    const attempts = Math.max(2, Number(options.formsRateLimitAttempts) || 60);
    let limited = null;
    let last = null;
    for (let i = 0; i < attempts; i++) {
      const res = await postForm(data, { csrf: true });
      last = res;
      if (res.status === 429) { limited = res; break; }
      if (res.status >= 500) break;
    }
    rec.check(section, 'the per-IP rate limit answers 429', !!limited,
      limited ? 'status=429' : 'no 429 after ' + attempts + ' attempts; last=' + (last ? last.status : 'none'));
  });

  return rec.report();
}

/** Runs every configured section and returns one report. */
export async function runEndpointContract(options) {
  const checks = [];
  const sections = [];
  for (const [key, fn] of [
    ['saveUrl', runSaveContract],
    ['revisionsUrl', runRevisionsContract],
    ['formsUrl', runFormsContract]
  ]) {
    if (!options[key]) continue;
    const report = await fn(options);
    sections.push({ name: fn === runSaveContract ? 'save' : fn === runRevisionsContract ? 'revisions' : 'forms', report });
    checks.push(...report.checks);
  }
  if (!sections.length) {
    const rec = createRecorder();
    rec.fail('config', 'at least one endpoint URL is required', 'pass --save-url, --revisions-url or --forms-url');
    return rec.report();
  }
  const summary = { pass: 0, fail: 0, skip: 0, total: checks.length };
  for (const item of checks) {
    if (item.status === 'pass') summary.pass++;
    else if (item.status === 'fail') summary.fail++;
    else summary.skip++;
  }
  summary.ok = summary.fail === 0;
  return { ok: summary.ok, summary, sections, checks };
}

export function formatReport(report) {
  const lines = [];
  let current = null;
  for (const item of report.checks) {
    if (item.section !== current) {
      current = item.section;
      lines.push('[' + current + ']');
    }
    const label = item.status === 'pass' ? 'PASS' : item.status === 'fail' ? 'FAIL' : 'SKIP';
    lines.push('  ' + label + '  ' + item.name + (item.detail && item.status !== 'pass' ? '  ' + item.detail : ''));
  }
  const summary = report.summary || {};
  lines.push(summary.pass + ' passed, ' + summary.fail + ' failed, ' + summary.skip + ' skipped');
  return lines.join('\n');
}

export function usage() {
  return `Usage: node scripts/endpoint-contract.mjs [options]

Endpoint URLs (at least one; relative paths need --base):
  --save-url URL             save endpoint; POST saves and GET ?id= reads
  --save-read-url URL        separate read endpoint when GET is not on the save URL
  --save-profile full|basic  full adds ETag, preconditions and markup checks (default: full)
  --revisions-url URL        revisions endpoint (POST with id, t, c, a, ...)
  --forms-url URL            forms submission endpoint

Common options:
  --base URL                 base URL for relative endpoint paths
  --origin URL               allowed Origin header (default: endpoint origin)
  --id ID                    base document id for save checks
  --csrf TOKEN               CSRF token (X-Aurora-CSRF header and _csrf form field)
  --auth "Name: value"       extra request header; repeatable (bare value = Authorization Bearer)
  --json                     print one JSON report
  --timeout MS               per-request timeout (default: 10000)
  --oversize-bytes N         save body size for the cap check (default: 2 MB + 1 KB)
  --forms-oversize-bytes N   forms body size for the cap check (default: 128 KB)
  --help                     show this help

Revisions options:
  --revisions-content-id ID  content row id (default: 1)
  --revisions-table NAME     content table (default: articles)
  --revisions-column NAME    content column (default: body)
  --revisions-data JSON      cms.* JSON data stored with the revision (default: {"cms.title":"Contract test"})
  --revisions-label TEXT     revision label (default: Contract test)
  --revisions-author TEXT    revision author (default: Contract runner)

Forms options:
  --forms-data JSON          valid fields (default: {"name":"Ada","email":"ada@example.com"})
  --forms-invalid QUERY      invalid form body expected to answer 400
  --forms-honeypot           also check _gotcha is accepted silently
  --forms-idempotency        also check _idempotency duplicate acknowledgement
  --forms-rate-limit         also send submissions until a 429 is seen
  --forms-rate-limit-attempts N  attempts before failing (default: 60)

Exit codes: 0 when every executed check passes, 1 when a check fails, 2 for invalid arguments.
`;
}

function parseArgs(argv) {
  const options = {
    auth: [], saveProfile: 'full', json: false
  };
  const needs = new Map([
    ['--save-url', 'saveUrl'], ['--save-read-url', 'saveReadUrl'], ['--save-profile', 'saveProfile'],
    ['--revisions-url', 'revisionsUrl'], ['--forms-url', 'formsUrl'], ['--base', 'base'],
    ['--origin', 'origin'], ['--id', 'id'], ['--csrf', 'csrf'], ['--auth', 'auth'],
    ['--timeout', 'timeout'], ['--oversize-bytes', 'oversizeBytes'],
    ['--forms-oversize-bytes', 'formsOversizeBytes'],
    ['--revisions-content-id', 'revisionsContentId'], ['--revisions-table', 'revisionsTable'],
    ['--revisions-column', 'revisionsColumn'], ['--revisions-data', 'revisionsData'],
    ['--revisions-label', 'revisionsLabel'], ['--revisions-author', 'revisionsAuthor'],
    ['--forms-data', 'formsData'], ['--forms-invalid', 'formsInvalid'],
    ['--forms-rate-limit-attempts', 'formsRateLimitAttempts']
  ]);
  const booleans = new Map([
    ['--json', 'json'], ['--forms-honeypot', 'formsHoneypot'],
    ['--forms-idempotency', 'formsIdempotency'], ['--forms-rate-limit', 'formsRateLimit']
  ]);
  for (let i = 0; i < argv.length; i++) {
    let arg = argv[i];
    let inline = null;
    const eq = arg.indexOf('=');
    if (arg.startsWith('--') && eq > 0) {
      inline = arg.slice(eq + 1);
      arg = arg.slice(0, eq);
    }
    if (arg === '--help' || arg === '-h') { options.help = true; continue; }
    if (booleans.has(arg)) {
      options[booleans.get(arg)] = true;
      continue;
    }
    if (!needs.has(arg)) throw new Error('Unknown option: ' + arg);
    const value = inline !== null ? inline : argv[++i];
    if (value === undefined) throw new Error('Missing value for ' + arg);
    const key = needs.get(arg);
    if (key === 'auth') {
      options.auth.push(value);
    } else {
      options[key] = value;
    }
  }
  if (options.help) return options;
  if (options.base) {
    let base;
    try { base = new URL(options.base); } catch (err) { throw new Error('Invalid --base URL: ' + options.base); }
    for (const key of ['saveUrl', 'saveReadUrl', 'revisionsUrl', 'formsUrl']) {
      if (options[key] && !/^https?:\/\//i.test(options[key])) {
        options[key] = new URL(options[key], base).toString();
      }
    }
    if (!options.origin) options.origin = base.origin;
  }
  for (const key of ['saveUrl', 'saveReadUrl', 'revisionsUrl', 'formsUrl']) {
    if (!options[key]) continue;
    let url;
    try { url = new URL(options[key]); } catch (err) { throw new Error('Invalid URL for --' + key.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()) + ': ' + options[key]); }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error('Endpoint URL must use http or https: ' + options[key]);
    }
    options[key] = url.toString();
  }
  if (options.saveProfile !== 'full' && options.saveProfile !== 'basic') {
    throw new Error('--save-profile must be full or basic');
  }
  if (!options.origin) {
    const first = options.saveUrl || options.revisionsUrl || options.formsUrl;
    if (first) options.origin = new URL(first).origin;
  }
  if (options.formsData) {
    try {
      const parsed = JSON.parse(options.formsData);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
      options.formsData = parsed;
    } catch (err) {
      throw new Error('--forms-data must be a JSON object: ' + err.message);
    }
  }
  if (typeof options.formsInvalid === 'string') {
    const parsed = {};
    for (const [key, value] of new URLSearchParams(options.formsInvalid)) parsed[key] = value;
    options.formsInvalid = parsed;
  }
  if (!options.saveUrl && !options.revisionsUrl && !options.formsUrl) {
    throw new Error('At least one of --save-url, --revisions-url or --forms-url is required');
  }
  return options;
}

async function main(argv) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (err) {
    console.error('endpoint-contract: ' + err.message + '\n');
    console.error(usage());
    return 2;
  }
  if (options.help) {
    console.log(usage());
    return 0;
  }
  const report = await runEndpointContract(options);
  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatReport(report));
  }
  return report.ok ? 0 : 1;
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (invokedPath && import.meta.url === invokedPath) {
  main(process.argv.slice(2)).then((code) => process.exit(code)).catch((err) => {
    console.error('endpoint-contract: ' + (err && err.stack ? err.stack : err));
    process.exit(2);
  });
}
