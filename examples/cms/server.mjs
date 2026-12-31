// Example CMS host for AuroraDocs: one JSON file per page, holding the HTML and the `cms.*`
// data the plugins keep beside it. No dependencies, Node 22.
//
//   node examples/cms/server.mjs --root ./data --port 8820
//
// Routes: GET /api/pages, GET|PUT|POST /api/pages/:id, GET /api/redirects?format=json|htaccess|nginx,
// POST /api/publish and POST /api/notify. POST /api/publish is for scripts/publish-worker.mjs: it
// marks one scheduled page published, and records its publishId so a repeat after a lost reply is a
// no-op. A page that is not scheduled is refused, so a stale queue cannot publish a draft. The
// newest 500 publish ids are kept, so the file cannot grow without limit. POST /api/notify records a
// noticeId once, so a retry is a no-op; the newest 500 notice ids are kept too. A
// write needs `--token` as `Authorization: Bearer <token>` when that flag is set, and a write
// whose Origin is another site is refused. GET routes stay open.
// This is an example, not a production server: it has no accounts, sessions or rate limits.
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { SECURITY_HEADERS, SITE_CSP } from '../../scripts/security-headers.mjs';
import { sanitize } from '../../server/render.mjs';

const MAX_BODY = 5 * 1024 * 1024, MAX_HTML = 2000000;
// Published site pages can carry inline scripts and styles and https assets (SITE_CSP). Plugins,
// objects and base changes stay blocked. API and JSON responses keep default-src 'none'.
// A repeat after a lost reply arrives soon, so only the newest ids need to be kept.
const MAX_PUBLISH_IDS = 500, MAX_NOTICE_IDS = 500;
/** Limits a test can compare with examples/cms/schema.json. */
export const LIMITS = { html: MAX_HTML, tags: 50, terms: 500 };
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/, SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LOCALE = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/, UNSAFE = ['__proto__', 'constructor', 'prototype'];
const STATUSES = ['draft', 'in-review', 'published', 'scheduled'];
const CMS_KEYS = ['cms.meta', 'cms.workflow', 'cms.slugHistory', 'cms.translations', 'cms.relations', 'cms.taxonomy'];
const META_KEYS = ['slug', 'excerpt', 'canonical', 'socialImage', 'tags'];
const WORKFLOW_KEYS = ['status', 'publishAt', 'reviewer', 'note', 'audit'];
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v, max, min = 0) => typeof v === 'string' && v.length >= min && v.length <= max;
const list = (v, max) => Array.isArray(v) && v.length <= max;
const slug = (v) => str(v, 200) && (v === '' || SLUG.test(v));
const keysOk = (v, allowed) => Object.keys(v).every((k) => allowed.includes(k) && !UNSAFE.includes(k));
const httpUrl = (v) => {
  if (v === '') return true;
  if (!str(v, 500)) return false;
  try { const url = new URL(v); return url.protocol === 'http:' || url.protocol === 'https:'; } catch (e) { return false; }
};
const sitePath = (v) => {
  if (v === '') return true;
  if (!str(v, 500) || /[\s\\"'<>]/.test(v) || v.includes('..') || v.slice(0, 2) === '//') return false;
  return v.charAt(0) === '/' || /^https?:\/\/[^/\s]+/i.test(v);
};
/** Validates one `cms.*` value. Returns '' when it is fine, else a message. */
function checkData(data) {
  if (!isObject(data)) return 'data must be an object';
  for (const key of Object.keys(data)) {
    if (UNSAFE.includes(key)) return 'data has an unsafe key';
    if (!CMS_KEYS.includes(key)) return 'unknown data key: ' + key;
    const v = data[key];
    if (key === 'cms.meta') {
      if (!isObject(v) || !keysOk(v, META_KEYS)) return 'cms.meta must be an object with only the documented fields';
      if (!slug(v.slug)) return 'cms.meta.slug is not a valid slug';
      if (!str(v.excerpt, 500)) return 'cms.meta.excerpt is too long';
      if (!httpUrl(v.canonical) || !httpUrl(v.socialImage)) return 'cms.meta URLs must be absolute http(s) or empty';
      if (!list(v.tags, LIMITS.tags) || v.tags.some((tag) => !str(tag, 64, 1))) return 'cms.meta.tags must be at most ' + LIMITS.tags + ' short strings';
    } else if (key === 'cms.workflow') {
      if (!isObject(v) || !keysOk(v, WORKFLOW_KEYS)) return 'cms.workflow must be an object with only the documented fields';
      if (!STATUSES.includes(v.status)) return 'cms.workflow.status is unknown';
      if (!str(v.publishAt, 40) || !str(v.reviewer, 120) || !str(v.note, 1000)) return 'cms.workflow has a bad field';
      if (!list(v.audit, 50)) return 'cms.workflow.audit must be at most 50 rows';
      for (const row of v.audit) {
        if (!isObject(row) || !keysOk(row, ['at', 'from', 'to', 'note'])) return 'cms.workflow.audit has a bad row';
        if (!str(row.at, 40) || !STATUSES.includes(row.from) || !STATUSES.includes(row.to) || !str(row.note, 500)) return 'cms.workflow.audit has a bad row';
      }
    } else if (key === 'cms.slugHistory') {
      if (!isObject(v) || !keysOk(v, ['current', 'entries'])) return 'cms.slugHistory must be an object with only the documented fields';
      if (!slug(v.current)) return 'cms.slugHistory.current is not a valid slug';
      if (!list(v.entries, 500)) return 'cms.slugHistory.entries must be at most 500 rows';
      for (const row of v.entries) {
        if (!isObject(row) || !keysOk(row, ['from', 'to', 'at'])) return 'cms.slugHistory.entries has a bad row';
        if (!str(row.from, 200) || !SLUG.test(row.from) || !str(row.to, 200) || !SLUG.test(row.to) || !str(row.at, 40)) return 'cms.slugHistory.entries has a bad row';
      }
    } else if (key === 'cms.translations') {
      if (!isObject(v) || !keysOk(v, ['source', 'versions'])) return 'cms.translations must be an object with only the documented fields';
      if (!str(v.source, 32) || !LOCALE.test(v.source)) return 'cms.translations.source is not a language tag';
      if (!list(v.versions, 20)) return 'cms.translations.versions must be at most 20 rows';
      for (const row of v.versions) {
        if (!isObject(row) || !keysOk(row, ['locale', 'id', 'title', 'url'])) return 'cms.translations.versions has a bad row';
        if (!str(row.locale, 32) || !LOCALE.test(row.locale) || !str(row.id, 64) || !str(row.title, 200, 1) || !sitePath(row.url)) return 'cms.translations.versions has a bad row';
      }
    } else if (key === 'cms.relations') {
      if (!list(v, 20)) return 'cms.relations must be an array of at most 20 rows';
      for (const row of v) {
        if (!isObject(row) || !keysOk(row, ['id', 'title', 'path'])) return 'cms.relations has a bad row';
        if (!str(row.id, 64, 1) || !ID.test(row.id) || !str(row.title, 200, 1) || !sitePath(row.path)) return 'cms.relations has a bad row';
      }
    } else {
      if (!isObject(v) || !keysOk(v, ['terms'])) return 'cms.taxonomy must be an object with only terms';
      if (!list(v.terms, LIMITS.terms) || v.terms.some((term) => !str(term, 64, 1))) return 'cms.taxonomy.terms must be at most ' + LIMITS.terms + ' short strings';
    }
  }
  return '';
}
/** Validates the whole request body against the URL id. Returns { error } or { value }. */
function checkPayload(body, id) {
  if (!isObject(body)) return { error: 'body must be a JSON object' };
  const extra = Object.keys(body).filter((k) => ['id', 'html', 'data', 'updatedAt'].indexOf(k) < 0);
  if (extra.length) return { error: 'unknown field: ' + extra[0] };
  if (body.id !== id || !ID.test(id)) return { error: 'id must match the address and use lower-case letters, digits and hyphens' };
  if (!str(body.html, MAX_HTML)) return { error: 'html must be a string of at most 2,000,000 characters' };
  if (body.updatedAt !== undefined && !(str(body.updatedAt, 40) && !Number.isNaN(Date.parse(body.updatedAt)))) return { error: 'updatedAt must be a date-time string' };
  const problem = checkData(body.data);
  if (problem) return { error: problem };
  return { value: { id, html: body.html, data: body.data } };
}
function send(res, status, body, type = 'application/json') {
  const json = type === 'application/json';
  const text = json ? JSON.stringify(body) : String(body);
  res.writeHead(status, {
    'content-type': (json ? 'application/json' : type) + '; charset=utf-8',
    'content-length': Buffer.byteLength(text),
    'content-security-policy': "default-src 'none'",
    ...SECURITY_HEADERS,
    'cache-control': 'no-store'
  });
  res.end(text);
}
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.gif': 'image/gif', '.map': 'application/json; charset=utf-8'
};

/**
 * Serves one file from the site folder. A real CMS serves the editor page and its API from one
 * origin, so the page's save is same-origin and needs no CORS rule. `--site` turns this on.
 */
async function serveSite(req, res, site, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return send(res, 405, { ok: false, error: 'use GET' });
  }
  const segments = pathname.split('/').filter(Boolean);
  let decoded;
  try { decoded = segments.map((part) => decodeURIComponent(part)); }
  catch (e) { return send(res, 400, { ok: false, error: 'bad path' }); }
  // Check the decoded segments, so `%2e%2e` counts as `..` and `%2f` as a separator. Dot files
  // and `node_modules` are refused too, so `--site .` cannot expose `.env`, `.git` or a dependency.
  if (decoded.some((part) => part === '..' || part.startsWith('.') || part === 'node_modules'
    || part.includes('/') || part.includes('\\') || part.includes('\0'))) {
    return send(res, 404, { ok: false, error: 'not found' });
  }
  if (!decoded.length) decoded = ['index.html'];
  if (pathname.endsWith('/')) decoded.push('index.html');
  let base;
  try { base = await fs.realpath(path.resolve(site)); }
  catch (e) { return send(res, 404, { ok: false, error: 'not found' }); }
  const file = path.join(base, ...decoded);
  if (file !== base && !file.startsWith(base + path.sep)) {
    return send(res, 403, { ok: false, error: 'outside the site folder' });
  }
  let real = file;
  let body;
  try {
    real = await fs.realpath(file);
    if (real !== base && !real.startsWith(base + path.sep)) {
      return send(res, 403, { ok: false, error: 'outside the site folder' });
    }
    const stat = await fs.stat(real);
    if (!stat.isFile()) throw Object.assign(new Error('not a file'), { code: 'ENOENT' });
    body = await fs.readFile(real);
  } catch (e) {
    return send(res, 404, { ok: false, error: 'not found' });
  }
  const extension = path.extname(real).toLowerCase();
  res.writeHead(200, {
    'content-type': MIME[extension] || 'application/octet-stream',
    'content-length': body.length,
    ...SECURITY_HEADERS,
    'content-security-policy': extension === '.svg' ? 'sandbox' : (extension === '.html' ? SITE_CSP : "default-src 'none'"),
    'cache-control': 'no-store'
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0, tooLarge = false;
    req.on('data', (chunk) => {
      size += chunk.length;
      // Keep reading (without storing) so the 413 can still reach the client.
      if (size > limit) { tooLarge = true; chunks.length = 0; return; }
      if (!tooLarge) chunks.push(chunk);
    });
    req.on('end', () => tooLarge
      ? reject(Object.assign(new Error('body is too large'), { tooLarge: true }))
      : resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function readBody(req) {
  return readRaw(req, MAX_BODY).then((raw) => raw.toString('utf8'));
}

/** Reads a JSON request body, or sends a 400/413 and resolves null. */
async function jsonBody(req, res) {
  let raw;
  try { raw = await readBody(req); } catch (e) {
    send(res, e.tooLarge ? 413 : 400, { ok: false, error: e.tooLarge ? 'body is larger than 5 MB' : 'could not read the body' });
    return null;
  }
  try { return JSON.parse(raw); } catch (e) {
    send(res, 400, { ok: false, error: 'body is not JSON' });
    return null;
  }
}

/** Writes a JSON file atomically, so a crash cannot leave half a document. */
async function writeJson(file, value) {
  const tmp = file + '.' + process.pid + '.' + Math.random().toString(36).slice(2) + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(value, null, 2) + '\n');
  await fs.rename(tmp, file);
}
/** The editor's default save posts multipart/form-data; cap the raw body before parsing it. */
async function readForm(req) {
  const raw = await readRaw(req, MAX_BODY);
  const request = new Request('http://localhost' + req.url, {
    method: 'POST',
    headers: req.headers,
    body: raw
  });
  return request.formData();
}
async function readStored(dir, id) {
  let raw;
  try { raw = await fs.readFile(path.join(dir, id + '.json'), 'utf8'); }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  try { return JSON.parse(raw); }
  catch (e) {
    const error = new Error('page ' + id + ' is not valid JSON');
    error.corrupt = true;
    throw error;
  }
}

/** The version token the editor sends back as If-Match. */
function etagOf(page) { return '"' + (page && page.updatedAt ? page.updatedAt : '') + '"'; }

/** True when an If-None-Match value names this token, or is '*' for any copy. */
function namesTag(value, etag) {
  return String(value).split(',').some((part) => {
    const tag = part.trim();
    return tag === '*' || tag === etag;
  });
}

/** 304: the stored copy is the one the client holds. A 304 has no body, type or length. */
function notModified(res, page) {
  res.writeHead(304, { etag: etagOf(page) });
  res.end();
}

/** The request's own origin. This example serves plain HTTP, so a TLS proxy needs its own rule. */
function ownOrigin(req) { return 'http://' + (req.headers.host || ''); }

/** True when the write may go ahead; otherwise sends 401 or 403 and returns false. */
function checkAccess(req, res, token) {
  if (token && req.headers.authorization !== 'Bearer ' + token) {
    send(res, 401, { ok: false, error: 'missing or bad token' });
    return false;
  }
  const origin = req.headers.origin;
  if (origin && origin !== ownOrigin(req)) {
    send(res, 403, { ok: false, error: 'cross-origin write refused' });
    return false;
  }
  return true;
}

/** A stale precondition: 412, with the current token so the editor can reload. */
function conflict(res, page) {
  if (page) res.setHeader('ETag', etagOf(page));
  return send(res, 412, {
    ok: false,
    error: 'the page changed since it was loaded',
    updatedAt: page ? page.updatedAt || '' : ''
  });
}

/** True when the write may go ahead; otherwise sends a conflict reply and returns false. */
function checkWrite(req, res, stored, updatedAt) {
  const match = req.headers['if-match'];
  const none = req.headers['if-none-match'];
  if (match && none) {
    send(res, 400, { ok: false, error: 'send If-Match or If-None-Match, not both' });
    return false;
  }
  // Create-only: the editor's save.ifNoneMatch sends '*' for a new page.
  if (none) {
    if (!stored) return true;
    conflict(res, stored);
    return false;
  }
  if (match) {
    if (stored && match === etagOf(stored)) return true;
    conflict(res, stored);
    return false;
  }
  if (!stored) return true;
  if (updatedAt === null) {
    conflict(res, stored);
    return false;
  }
  if (!updatedAt) {
    send(res, 409, { ok: false, error: 'replacing a page needs its updatedAt', updatedAt: stored.updatedAt || '' });
    return false;
  }
  if (updatedAt !== stored.updatedAt) {
    send(res, 409, { ok: false, error: 'the page changed since it was loaded', updatedAt: stored.updatedAt || '' });
    return false;
  }
  return true;
}

async function writePage(res, dir, id, html, data) {
  // Store sanitised HTML so a direct POST/PUT cannot persist active markup. Keep the same bare
  // YouTube embed the editor accepts, so saving from the editor does not remove its video.
  const next = { id, html: sanitize(html, { allowYouTube: true }), data, updatedAt: new Date().toISOString() };
  await writeStored(dir, id, next);
  res.setHeader('ETag', etagOf(next));
  return send(res, 200, { ok: true, page: { id, updatedAt: next.updatedAt } });
}

async function writeStored(dir, id, value) {
  const file = path.join(dir, id + '.json');
  const tmp = file + '.' + process.pid + '.' + Math.random().toString(36).slice(2) + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(value, null, 2));
  await fs.rename(tmp, file);
}

function titleOf(page) {
  const match = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(page.html || '') || /<title[^>]*>([\s\S]*?)<\/title>/i.exec(page.html || '');
  return match ? match[1].replace(/<[^>]+>/g, '').trim().slice(0, 200) || page.id : page.id;
}

/** Every readable page, plus the files that could not be read or parsed. */
async function allPages(dir) {
  let names = [];
  try { names = await fs.readdir(dir); } catch (e) { return { pages: [], skipped: [] }; }
  const pages = [], skipped = [];
  for (const name of names.filter((n) => n.endsWith('.json'))) {
    let page;
    try { page = await readStored(dir, name.slice(0, -5)); }
    catch (e) { skipped.push({ id: name.slice(0, -5), error: e.message }); continue; }
    if (page && typeof page.id === 'string') pages.push(page);
  }
  pages.sort((a, b) => a.id.localeCompare(b.id));
  skipped.sort((a, b) => a.id.localeCompare(b.id));
  return { pages, skipped };
}

function redirectsOf(pages) {
  const seen = new Set(), rows = [];
  for (const page of pages) {
    const history = page.data && page.data['cms.slugHistory'];
    if (!isObject(history) || !Array.isArray(history.entries)) continue;
    for (const row of history.entries) {
      if (!isObject(row) || !str(row.from, 200) || !SLUG.test(row.from) || seen.has(row.from)) continue;
      const to = str(row.to, 200) && SLUG.test(row.to) ? row.to : (slug(history.current) ? history.current : '');
      if (!to || to === row.from) continue;
      seen.add(row.from);
      rows.push({ from: '/' + row.from, to: '/' + to });
    }
  }
  return rows.sort((a, b) => a.from.localeCompare(b.from));
}
function redirectText(rows, format) {
  const escape = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (format === 'htaccess') return rows.map((r) => 'Redirect 301 ' + r.from + ' ' + r.to).join('\n');
  return rows.map((r) => 'rewrite ^' + escape(r.from) + '/?$ ' + r.to + ' permanent;').join('\n');
}

async function handle(req, res, dir, token, root, site) {
  const url = new URL(req.url, 'http://localhost');
  const parts = url.pathname.split('/').filter(Boolean).map((part) => {
    try { return decodeURIComponent(part); } catch (e) { return null; }
  });
  if (parts.includes(null)) return send(res, 400, { ok: false, error: 'bad path' });
  if (parts[0] !== 'api' && site) return serveSite(req, res, site, url.pathname);

  if (parts[0] === 'api' && parts[1] === 'pages' && parts.length === 2) {
    if (req.method !== 'GET') return send(res, 405, { ok: false, error: 'use GET' });
    const all = await allPages(dir);
    return send(res, 200, {
      ok: true,
      skipped: all.skipped,
      pages: all.pages.map((page) => ({
        id: page.id,
        title: titleOf(page),
        slug: (page.data && page.data['cms.meta'] && page.data['cms.meta'].slug) || '',
        status: (page.data && page.data['cms.workflow'] && page.data['cms.workflow'].status) || 'draft',
        updatedAt: page.updatedAt || ''
      }))
    });
  }

  if (parts[0] === 'api' && parts[1] === 'redirects' && parts.length === 2) {
    if (req.method !== 'GET') return send(res, 405, { ok: false, error: 'use GET' });
    const format = url.searchParams.get('format') || 'json';
    if (['json', 'htaccess', 'nginx'].indexOf(format) < 0) return send(res, 400, { ok: false, error: 'format must be json, htaccess or nginx' });
    const rows = redirectsOf((await allPages(dir)).pages);
    return format === 'json' ? send(res, 200, { ok: true, redirects: rows }) : send(res, 200, redirectText(rows, format), 'text/plain');
  }

  // The worker's endpoint: mark one page published. It sends { id, publishedAt, publishId } and
  // expects { ok: true }. A publishId is recorded before the page write, so a repeat after a lost
  // reply returns `duplicate` and adds no second audit row.
  if (parts[0] === 'api' && parts[1] === 'publish' && parts.length === 2) {
    if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'use POST' });
    if (!checkAccess(req, res, token)) return;
    const body = await jsonBody(req, res);
    if (!body) return;
    if (!isObject(body) || !ID.test(body.id) || !str(body.publishedAt, 40)
      || Number.isNaN(Date.parse(body.publishedAt))) {
      return send(res, 400, { ok: false, error: 'id and a date-time publishedAt are required' });
    }
    const publishId = body.publishId === undefined ? '' : body.publishId;
    if (publishId !== '' && !/^[a-z0-9][a-z0-9_@:.+-]{0,199}$/i.test(publishId)) {
      return send(res, 400, { ok: false, error: 'publishId must be a short, safe string' });
    }
    let page;
    try { page = await readStored(dir, body.id); }
    catch (e) { return send(res, 500, { ok: false, error: e.corrupt ? 'the page file is not valid JSON' : 'could not read the page' }); }
    if (!page) return send(res, 404, { ok: false, error: 'no such page' });
    const workflow = page.data && page.data['cms.workflow'];
    if (!isObject(workflow)) return send(res, 409, { ok: false, error: 'the page has no workflow state' });
    const idFile = path.join(root, 'publish-ids.json');
    let ids = {};
    if (publishId) {
      try { ids = JSON.parse(await fs.readFile(idFile, 'utf8')); } catch (e) { ids = {}; }
      if (!isObject(ids)) ids = {};
      // A repeat after a lost reply is answered before the status check: the first call already
      // changed the status to published.
      if (ids[publishId]) return send(res, 200, { ok: true, duplicate: true, publishId });
    }
    // A draft or in-review page is not ready, and a published one needs no second publish.
    if (workflow.status !== 'scheduled') {
      return send(res, 409, { ok: false, error: 'the page is ' + workflow.status + ', not scheduled' });
    }
    if (publishId) {
      ids[publishId] = { id: body.id, at: body.publishedAt };
      // Keep the newest ids in insertion order, so an old entry cannot stop a real retry.
      const keys = Object.keys(ids);
      for (const old of keys.slice(0, Math.max(0, keys.length - MAX_PUBLISH_IDS))) delete ids[old];
      await writeJson(idFile, ids);
    }
    workflow.status = 'published';
    if (Array.isArray(workflow.audit)) {
      workflow.audit.push({ at: body.publishedAt, from: 'scheduled', to: 'published', note: 'published by job' });
      if (workflow.audit.length > 50) workflow.audit = workflow.audit.slice(-50);
    }
    try {
      return await writePage(res, dir, body.id, page.html, page.data);
    } catch (error) {
      // The page was not written, so the id must not block the retry.
      if (publishId) {
        delete ids[publishId];
        await writeJson(idFile, ids).catch(() => {});
      }
      throw error;
    }
  }

  // The dialog's endpoint: record a noticeId once. A retry after a lost reply is a no-op, and the
  // reply says so. The notice may carry full rows (`due`) or only ids, as a large one does.
  if (parts[0] === 'api' && parts[1] === 'notify' && parts.length === 2) {
    if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'use POST' });
    if (!checkAccess(req, res, token)) return;
    const body = await jsonBody(req, res);
    if (!body) return;
    if (!isObject(body) || typeof body.noticeId !== 'string'
      || !/^[a-zA-Z0-9_-]{1,120}$/.test(body.noticeId)) {
      return send(res, 400, { ok: false, error: 'noticeId is required' });
    }
    const rows = Array.isArray(body.due) ? body.due : Array.isArray(body.ids) ? body.ids : null;
    if (!rows || rows.length > 5000) {
      return send(res, 400, { ok: false, error: 'due rows or ids are required, at most 5000' });
    }
    let count = 0;
    for (const row of rows) {
      const id = typeof row === 'string' ? row : row && row.id;
      if (typeof id !== 'string' || !ID.test(id)) return send(res, 400, { ok: false, error: 'every due row needs a page id' });
      count++;
    }
    const file = path.join(root, 'notices.json');
    let notices = {};
    try { notices = JSON.parse(await fs.readFile(file, 'utf8')); } catch (e) { notices = {}; }
    if (!isObject(notices)) notices = {};
    if (notices[body.noticeId]) {
      return send(res, 200, { ok: true, duplicate: true, noticeId: body.noticeId,
        count: notices[body.noticeId].count || count });
    }
    notices[body.noticeId] = { at: new Date().toISOString(), count };
    // Keep the newest ids, as the publish ids do, so the file cannot grow without limit.
    const noticeIds = Object.keys(notices);
    for (const old of noticeIds.slice(0, Math.max(0, noticeIds.length - MAX_NOTICE_IDS))) delete notices[old];
    await writeJson(file, notices);
    return send(res, 200, { ok: true, noticeId: body.noticeId, count });
  }

  if (parts[0] !== 'api' || parts[1] !== 'pages' || parts.length !== 3) return send(res, 404, { ok: false, error: 'not found' });
  const id = parts[2];
  if (!ID.test(id)) return send(res, 400, { ok: false, error: 'bad page id' });
  if (req.method === 'GET') {
    let page;
    try { page = await readStored(dir, id); }
    catch (e) { return send(res, 500, { ok: false, error: e.corrupt ? 'the page file is not valid JSON' : 'could not read the page' }); }
    if (!page) return send(res, 404, { ok: false, error: 'no such page' });
    if (req.headers['if-none-match'] && namesTag(req.headers['if-none-match'], etagOf(page))) {
      return notModified(res, page);
    }
    res.setHeader('ETag', etagOf(page));
    return send(res, 200, { ok: true, page: { id: page.id, html: page.html, data: page.data, updatedAt: page.updatedAt || '' } });
  }
  if (!checkAccess(req, res, token)) return;
  if (req.method === 'POST') {
    if (Number(req.headers['content-length']) > MAX_BODY) {
      return send(res, 413, { ok: false, error: 'body is larger than 5 MB' });
    }
    let form;
    try { form = await readForm(req); }
    catch (e) {
      return send(res, e.tooLarge ? 413 : 400, {
        ok: false, error: e.tooLarge ? 'body is larger than 5 MB' : 'body must be multipart/form-data'
      });
    }
    const html = form.get('content');
    if (typeof html !== 'string') return send(res, 400, { ok: false, error: 'content field is required' });
    let stored;
    try { stored = await readStored(dir, id); }
    catch (e) { return send(res, 500, { ok: false, error: 'the page file is not valid JSON' }); }
    let data = stored && isObject(stored.data) ? stored.data : {};
    const rawData = form.get('data');
    if (typeof rawData === 'string') {
      try { data = JSON.parse(rawData); } catch (e) { return send(res, 400, { ok: false, error: 'data is not JSON' }); }
    }
    const checked = checkPayload({ id, html, data }, id);
    if (checked.error) return send(res, 400, { ok: false, error: checked.error });
    // POST passes null: an existing page needs a token, not an updatedAt stamp.
    if (!checkWrite(req, res, stored, null)) return;
    return writePage(res, dir, id, checked.value.html, checked.value.data);
  }
  if (req.method !== 'PUT') return send(res, 405, { ok: false, error: 'use GET, PUT or POST' });
  let raw;
  try { raw = await readBody(req); } catch (e) {
    return send(res, e.tooLarge ? 413 : 400, { ok: false, error: e.tooLarge ? 'body is larger than 5 MB' : 'could not read the body' });
  }
  let body;
  try { body = JSON.parse(raw); } catch (e) { return send(res, 400, { ok: false, error: 'body is not JSON' }); }
  const checked = checkPayload(body, id);
  if (checked.error) return send(res, 400, { ok: false, error: checked.error });
  let stored;
  try { stored = await readStored(dir, id); }
  catch (e) { return send(res, 500, { ok: false, error: 'the page file is not valid JSON' }); }
  if (!checkWrite(req, res, stored, body.updatedAt)) return;
  return writePage(res, dir, id, checked.value.html, checked.value.data);
}
/** Starts the host. Resolves to { server, url, close }; port 0 picks a free port for a test. */
export async function startServer({ root, port = 8820, host = '127.0.0.1', token = '', site = '' } = {}) {
  if (!root) throw new Error('startServer needs a root folder');
  const dir = path.resolve(root);
  const siteDir = site ? path.resolve(site) : '';
  await fs.mkdir(path.join(dir, 'pages'), { recursive: true });
  const server = http.createServer((req, res) => {
    handle(req, res, path.join(dir, 'pages'), token, dir, siteDir).catch(() => {
      if (!res.headersSent) send(res, 500, { ok: false, error: 'server error' });
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  return { server, url: 'http://' + host + ':' + server.address().port, close: () => new Promise((resolve) => server.close(() => resolve())) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const flag = (name) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : undefined; };
  const root = flag('root');
  if (!root) {
    console.error('Usage: node examples/cms/server.mjs --root DIR [--port 8820] [--host 127.0.0.1] [--token STR] [--site DIR]');
    process.exit(2);
  }
  const token = flag('token') || '';
  const site = flag('site') || '';
  const started = await startServer({ root, port: Number(flag('port') || 8820), host: flag('host') || '127.0.0.1', token, site });
  console.log('CMS host: ' + started.url + '  (root ' + root + ')' + (token ? '  writes need a bearer token' : '  writes need no token'));
  console.log('  GET /api/pages   GET|PUT|POST /api/pages/:id   GET /api/redirects?format=json');
  console.log('  POST /api/publish   POST /api/notify');
  if (site) console.log('  site: ' + started.url + '/examples/cms/save.html  (serving ' + site + ')');
}
